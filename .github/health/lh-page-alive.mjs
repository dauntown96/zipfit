// (53) 닫힌 LH 공고 페이지 생존 표본(2026-12-03 · 우편함 「코드·운영 — 쉰다섯째」 5 · 백로그 4218aaa7e15581c39038 · ℹ️ 셈만 · HARD 밖).
//    근거: 2026-11-24 닫힌 LH 794쪽 전수 GET — 200 794 · 사라짐 0(docs/history.d/2026-11-24-1248-nifty-ptolemy-1ow6ov.md). 갤러리·첨부 링크가
//    LH 공고 페이지에 기대므로 「닫힌 페이지가 계속 살아 있나」를 하루 한 번 표본으로 본다.
//    언제: main 실행 ∧ KST 10시 뒤 ∧ 오늘(KST) 이 항목 기록(ops_health_findings) 0 — 그 실행에서만 잰다 · 나머지 실행은 항목을 내지 않는다.
//    무엇을: 목록에 보이는(hidden 밖) 닫힌 LH 행(마감 < 오늘 KST · 공고 페이지 url selectWrtancInfo.do · 취소공고 뺌) 중
//      md5(공고 id || 오늘) 순 앞 SAMPLE 개 — 날마다 다른 표본. 공고 페이지만 GET(하나씩 · 사이 GAP_MS · UA ZipFitBot) · 🔴 lhFile.do 0.
//    살아 있음 = HTTP 200 ∧ 「공고상태」 값이 있다(check-source-pages parseLhPage 의 bbsV_data 와 같은 자리).
//      없는 panId 도 200 으로 같은 틀을 돌려주되 공고상태·공고일 칸이 빈다(2026-12-03 실측 — panId 2015122399999999).
//    비-2xx 두 번 잇따르면 멈춘다(막힘). 판정 0 — ℹ️ 숫자만.
export const SAMPLE = 6
export const GAP_MS = 4000
export const UA = 'Mozilla/5.0 (compatible; ZipFitBot/1.0; +https://kkokzip.com)'

export const sampleSql = (n = SAMPLE) => `with d as (select (now() at time zone 'Asia/Seoul')::date t)
select json_build_object(
  'done', (select count(*) from public.ops_health_findings f, d
            where f.item = 'lh_closed_page_alive' and f.run_at >= (d.t::timestamp at time zone 'Asia/Seoul')),
  'closed', (select count(*) from public.announcements a, d where a.source = 'LH' and a.hidden_from_listing is not true and a.apply_end < d.t),
  'pick', (select coalesce(json_agg(json_build_object('id', x.announcement_id, 'url', x.url)), '[]'::json) from (
            select a.announcement_id, a.url from public.announcements a, d
             where a.source = 'LH' and a.hidden_from_listing is not true and a.apply_end < d.t
               and a.url ~ '^https://apply\\.lh\\.or\\.kr/.*selectWrtancInfo\\.do' and coalesce(a.title, '') !~ '^\\s*\\[\\s*취소'
             order by md5(a.announcement_id || d.t::text) limit ${Number(n)}) x)) j`

// 공고상태 값(없으면 null) — 살아 있는 쪽의 표지.
export function pageStatus(html) {
  const bbs = String(html || '').match(/<ul class="bbsV_data">([\s\S]*?)<\/ul>/)
  if (!bbs) return null
  const st = bbs[1].match(/<strong>\s*공고상태\s*<\/strong>\s*<span[^>]*>([^<]*)<\/span>/)
  const v = st ? st[1].replace(/\s+/g, ' ').trim() : ''
  return v || null
}

// results = [{ id, http, status }] (http = 숫자 또는 오류 글 · status = pageStatus 결과) · stopped = 멈춘 까닭(없으면 null)
export function judgeAlive({ closed, results, stopped }) {
  const alive = results.filter(r => r.http === 200 && r.status)
  const gone = results.filter(r => r.http === 200 && !r.status)
  const blocked = results.filter(r => r.http !== 200)
  const tail = a => a.map(r => '…' + String(r.id).slice(-5) + (r.http === 200 ? '' : `(${r.http})`)).join(', ')
  const value = `살아 있음 ${alive.length}/${results.length}(닫힌 LH ${closed} 중 표본)` +
    (gone.length ? ` · 사라짐 ${gone.length}: ${tail(gone)}` : '') +
    (blocked.length ? ` · 막힘 ${blocked.length}: ${tail(blocked)}` : '') +
    (stopped ? ` · 멈춤: ${stopped}` : '')
  const rule = `ℹ️ 숫자만(판정 0 · 안 멈춤) — 하루 한 번(main · KST 10시 뒤 첫 실행) 닫힌 LH 공고 페이지 표본 ${SAMPLE}쪽 GET(사이 ${GAP_MS / 1000}초 · lhFile.do 0) · 살아 있음 = 200 ∧ 공고상태 값 있음 · 기준선 2026-11-24 전수 794/794`
  return { value, rule, alive: alive.length, gone: gone.length, blocked: blocked.length }
}

export async function measure(picks, { fetchImpl = fetch, gap = GAP_MS, sleep = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
  const results = []
  let bad = 0, stopped = null
  for (const [i, p] of picks.entries()) {
    if (i) await sleep(gap)
    let http, status = null
    try {
      const ctl = new AbortController()
      const timer = setTimeout(() => ctl.abort(), 20000)
      try {
        const r = await fetchImpl(p.url, { headers: { 'User-Agent': UA }, signal: ctl.signal })
        http = r.status
        if (r.ok) status = pageStatus(await r.text())
      } finally { clearTimeout(timer) }
    } catch (e) { http = String(e && e.name || e).slice(0, 40) }
    results.push({ id: p.id, http, status })
    if (http !== 200) { if (++bad >= 2) { stopped = '비-200 두 번 잇따름'; break } } else bad = 0
  }
  return { results, stopped }
}
