// 지방공사 호스트 매일 관측 판정(2026-11-21 신설 · 2026-12-29 파일로 뗌 — 우편함 「1229 코드·운영 7」 일 2).
// 🔵 안 열린 호스트와 까닭이 직전 회차와 똑같으면 ℹ️, 하나라도 달라지면(늘거나 · 줄거나 · 까닭이 바뀌면) ⚠️ — 같은 네 곳이 날마다 ⚠️로 서서 새 문제를 가렸다.
//    직전 회차가 없으면 견줄 것이 없으니 종전대로 ⚠️. 최근 회차가 1일 넘게 앞이면 목록과 상관없이 ⚠️. ❌는 없다(gate.mjs HARD 밖 · 바깥 기관 축).
//    「거두기 전」(KST 10:07~10:37)인 호스트는 아직 모르므로 「풀림」으로 세지 않는다.
// hp = { run_date, rows, prev_date, prev_rows } — ops-check.mjs 의 host_probe SQL. 시험: node .github/health/host-probe.test.mjs
const isBlocked = r => r.harvested && r.robots === '막힘'
const isBad = r => r.harvested && r.robots !== '막힘' && (r.robots === '미측정' || r.lost || r.timed_out || r.http !== 200 || r.detail_error || (r.detail_status ?? 0) >= 400 || r.file_error || (r.file_status ?? 0) >= 400 || r.file_exec)
const why = r => r.robots === '미측정' ? 'robots 미측정' : r.file_exec ? '첨부가 실행 파일' : r.lost ? '응답 없음' : r.timed_out ? '시간 초과' : r.http !== 200 ? `EF ${r.http}` : r.detail_error ? r.detail_error : (r.detail_status ?? 0) >= 400 ? `상세 ${r.detail_status}` : r.file_error ? `첨부 ${r.file_error}` : `첨부 ${r.file_status}`

export function judgeHostProbe(hp, today) {
  const rows = hp?.rows || []
  if (!hp?.run_date) return { status: 'info', value: '기록 없음(첫 회차 전)' }
  const age = Math.round((Date.parse(today) - Date.parse(hp.run_date)) / 864e5)
  const stale = age > 1
  const blocked = rows.filter(isBlocked), bad = rows.filter(isBad), pending = rows.filter(r => !r.harvested)
  const now = new Map(bad.map(r => [r.host, why(r)]))
  const wait = new Set(pending.map(r => r.host))
  const prev = hp.prev_date ? new Map((hp.prev_rows || []).filter(isBad).map(r => [r.host, why(r)])) : null
  const added = prev ? [...now].filter(([h, w]) => prev.get(h) !== w).map(([h, w]) => prev.has(h) ? `${h}(${prev.get(h)} → ${w})` : `${h}(${w})`) : []
  const gone = prev ? [...prev.keys()].filter(h => !now.has(h) && !wait.has(h)) : []
  const changed = !prev || added.length > 0 || gone.length > 0
  const status = stale ? 'warn' : !bad.length ? 'pass' : changed ? 'warn' : 'info'
  const diff = !bad.length ? '' : !prev ? ' · 견줄 직전 회차 없음'
    : changed ? ` · 직전(${hp.prev_date})과 다름${added.length ? ` · 새로 ${added.join(', ')}` : ''}${gone.length ? ` · 풀림 ${gone.join(', ')}` : ''}`
      : ` · 직전(${hp.prev_date})과 같음`
  return { status, value: `${hp.run_date} · 관측 ${rows.length} · 열림 ${rows.length - bad.length - pending.length - blocked.length} · 안 열림 ${bad.length}${blocked.length ? ` · robots 막힘(길 요청 0) ${blocked.length}: ${blocked.map(r => r.host).join(', ')}` : ''}${bad.length ? ': ' + bad.slice(0, 6).map(r => `${r.host}(${why(r)})`).join(', ') : ''}${diff}${pending.length ? ` · 거두기 전 ${pending.length}` : ''}${stale ? ` · ⚠️ 최근 회차 ${age}일 전` : ''}` }
}
