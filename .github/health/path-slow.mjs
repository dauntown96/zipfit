// 점검 「경로 느림」 가름(2026-12-01 · 우편함 「코드·운영 — 서른일곱째」 4 · 판 S 회신 ⑦ 1)
//   2026-12-01 10:00 KST 부터 해외(미국) 러너 → 서울 REST 목록이 느려 health-screen runner 실패(#1379) · health-ops anon_list 30초 끊김(#1380)이 났다.
//   같은 시각 국내 길은 정상이었다(claude.ai 내장 브라우저 1.1초 · edge_logs ICN 목록 origin_time 평균 0.3~0.4초 ↔ ORD 3.6초).
//   그래서 점검이 목록을 못 받거나 느리게 받았을 때, 아래 셋이 **모두** 서면 ❌ 화면·운영 실패가 아니라 ⚠️ 「경로 느림」(점검 불능 갈래)으로 남긴다:
//     ① 해외 길 느림 — 응답이 아예 없거나(끊김 · status 0) 첫 바이트 ≥ 2초 또는 왕복이 한도를 넘음. 서버가 오류를 돌려준 것(5xx 등)은 해당 없음 — 그건 서버 실패다.
//     ② DB 안 탐침 정상 — zipfit_ops.list_rpc_probe_log 가장 최근 기록 35분 안 ∧ 오류 없음 ∧ 3초 미만(함수 자체는 빠르다).
//     ③ 국내 사용자 길 정상 — 관리 API 로그(edge_logs) 지난 60분 colo ICN 의 /rpc/get_announcements_deduped 요청 ≥ 2 ∧ origin_time 평균 ≤ 2초 ∧ 5xx 0.
//   🔴 셋 중 하나라도 못 서거나 못 재면(로그 조회 실패 · ICN 요청 부족 포함) 종전대로 ❌ 다 — 사용자 경로 실패를 ⚠️ 로 낮추지 않는다.
export const TTFB_SLOW_MS = 2000
export const PROBE_MAX_AGE_MIN = 35
export const PROBE_MAX_MS = 3000
export const DOMESTIC_MIN_N = 2
export const DOMESTIC_MAX_AVG_MS = 2000

/** 판정만(순수 함수 — 시험 path-slow.test.mjs). fetch = { status, ttfbMs, ms, limitMs } · probe = { age_min, ms, error } · domestic = { n, avg_ms, err5xx }
 *  돌려줌: { slow: 참이면 ⚠️ 경로 느림, why: 한 줄 } */
export function pathSlowVerdict({ fetch, probe, domestic }) {
  const f = fetch || {}
  const serverAnswered = f.status !== 0 && f.status != null
  if (serverAnswered && f.status !== 200 && f.status !== 206) return { slow: false, why: `서버가 ${f.status} 을 돌려줌 — 경로가 아니라 서버 실패` }
  const overseasSlow = !serverAnswered || (f.ttfbMs != null && f.ttfbMs >= TTFB_SLOW_MS) || (f.limitMs != null && f.ms > f.limitMs)
  if (!overseasSlow) return { slow: false, why: '해외 길 느림 표지 없음(첫 바이트 < 2초 · 한도 안)' }
  const p = probe || null
  const probeOk = !!p && !p.error && p.age_min != null && p.age_min <= PROBE_MAX_AGE_MIN && p.ms != null && p.ms < PROBE_MAX_MS
  if (!probeOk) return { slow: false, why: p ? `DB 안 탐침 정상 아님(${p.error ? '오류 ' + String(p.error).slice(0, 60) : `${Math.round(p.age_min)}분 전 · ${p.ms}ms`})` : 'DB 안 탐침 못 읽음' }
  const d = domestic || null
  const domOk = !!d && !d.err && d.n >= DOMESTIC_MIN_N && d.avg_ms != null && d.avg_ms <= DOMESTIC_MAX_AVG_MS && (d.err5xx || 0) === 0
  if (!domOk) return { slow: false, why: d ? (d.err ? `국내 지표 못 읽음(${String(d.err).slice(0, 60)})` : `국내(ICN) 정상 아님 — 요청 ${d.n} · 평균 ${d.avg_ms}ms · 5xx ${d.err5xx || 0}`) : '국내 지표 없음' }
  return { slow: true, why: `해외 길만 느림 — DB 탐침 ${p.ms}ms(${Math.round(p.age_min)}분 전) · 국내 ICN ${d.n}건 평균 ${d.avg_ms}ms` }
}

/** 한 줄 — 목록 내려받기 시간·속도. x = anonRpc 결과(ttfbMs · ms · bytes) 또는 화면 응답에서 잰 같은 꼴. */
export function fetchLine(x) {
  if (!x) return '목록 받기 — 못 잼'
  if (!x.status) return `목록 받기 — 응답 없음(${x.ms}ms 뒤 끊김)`
  const kb = x.bytes != null ? Math.round(x.bytes / 1024) : null
  const sec = x.ms && x.ttfbMs != null ? Math.max(1, x.ms - x.ttfbMs) / 1000 : null
  return `목록 받기 — 첫 바이트 ${x.ttfbMs ?? '?'}ms · 전체 ${x.ms}ms${kb != null ? ` · ${kb.toLocaleString()} KB(풀어 쓴 크기)` : ''}${kb != null && sec ? ` · ${Math.round(kb / sec).toLocaleString()} KB/s` : ''}`
}

export function domesticLine(d) {
  if (!d) return '국내(ICN) — 못 잼'
  if (d.err) return `국내(ICN) — 못 읽음(${String(d.err).slice(0, 80)})`
  return `국내(ICN) 지난 60분 목록 ${d.n}건 · origin 평균 ${d.avg_ms ?? '-'}ms · 5xx ${d.err5xx || 0}`
}

/** 근거 모으기 — DB 안 탐침(관리 API SQL · 읽기만) · 국내 지표(관리 API 로그 edge_logs). 실패는 그 칸에 err 로 싣는다(던지지 않는다). */
export async function pathEvidence({ sqlRead, projectRef, token = process.env.SUPABASE_ACCESS_TOKEN, now = new Date() }) {
  let probe = null, domestic = null
  try {
    const [r] = await sqlRead(`select extract(epoch from now() - at) / 60 as age_min, ms, error from zipfit_ops.list_rpc_probe_log order by at desc limit 1`)
    probe = r ? { age_min: Number(r.age_min), ms: r.ms == null ? null : Number(r.ms), error: r.error || null } : null
  } catch (e) { probe = { error: '탐침 기록 못 읽음: ' + String(e).slice(0, 80) } }
  try {
    if (!token) throw new Error('SUPABASE_ACCESS_TOKEN 이 없다')
    const sql = `select count() n, round(avg(toFloat64OrZero(log_attributes['response.origin_time']))) avg_ms,
      countIf(toInt32OrZero(log_attributes['response.status_code']) >= 500) err5xx
      from logs where source = 'edge_logs' and event_message like '%/rpc/get_announcements_deduped%' and log_attributes['request.cf.colo'] = 'ICN'`
    const iso = d => d.toISOString().replace(/\.\d+Z$/, '.000Z')
    const q = new URLSearchParams({ sql, iso_timestamp_start: iso(new Date(now.getTime() - 3600e3)), iso_timestamp_end: iso(now) })
    const res = await fetch(`https://api.supabase.com/v1/projects/${projectRef}/analytics/endpoints/logs?${q}`, { headers: { Authorization: `Bearer ${token}` } })
    const text = await res.text()
    if (!res.ok) throw new Error(`관리 API ${res.status}: ${text.slice(0, 120)}`)
    const body = JSON.parse(text)
    if (body.error) throw new Error(String(body.error).slice(0, 120))
    const r = (body.result || [])[0] || {}
    domestic = { n: Number(r.n ?? 0), avg_ms: r.avg_ms == null || Number(r.n ?? 0) === 0 ? null : Number(r.avg_ms), err5xx: Number(r.err5xx ?? 0) }
  } catch (e) { domestic = { err: String(e).slice(0, 160) } }
  return { probe, domestic }
}
