// ㊴b 소득기준 표 가구원수 줄 대조(2026-11-19 · 우편함 「코드·운영 — 17장」 · 순위표 12위 · 💡 「공고 소득기준 표 금액을 연도별 기준표와 맞대 …」).
//    근거: 광주도시공사 21482_1 p.4 「6인가구」 두 번 — 일곱째 줄 금액 = 7인 금액 · ⚠️ 행은 run 230 · run 254 선례.
//    정책 행(category ~ 소득 · ⚠️ 밖) 본문의 「N인가구 : 금액 · 금액 …」 · 「N인 금액 금액 …」(칸 띄움) 줄을 읽어 한 행 안에서 둘을 본다:
//      ⓐ 줄 번호 — N 이 1부터 하나씩 늘지 않는다(겹침 · 건너뜀 · 거꾸로)
//      ⓑ 칸 금액 — 같은 칸(k번째 금액)이 가구원수 따라 늘지 않는다(앞 줄보다 작거나 같다 — 칸 수가 같은 이웃 줄끼리만)
//    🔴 연도별 기준표(urban_worker_monthly_income · median_income_monthly)와 맞대는 판은 뺐다(2026-11-19 첫 실측):
//       표에는 최근 판만 있어 옛 해 표로 셈한 공고가 거짓 걸림(…19307 = 2024 도시근로자 · 2인 80% 4,381,602원) — 한 행 안 자기 대조로 바꿨다.
//    셈 밖: 「N인 M명」(가구원수 × 출생자녀 조합 표 — 제천 21477_1) · 10만 원 미만 금액(만원 단위 표).
//    걸린 공고에 「⚠️ … 가구원수 …」 또는 「⚠️ … 소득 …」 정책 행이 이미 있으면 「알고 있음」(ℹ️) · 없고 열린 묶음이면 ⚠️ 후보 · 닫힌 공고는 값만.
// 🔵 2026-12-07(우편함 「코드·운영 — 비밀값을 명령줄에 싣지 않는 조회 도구 …」 덧 ①) — 가구원수 뒤 괄호 덧말(「1인가구(20%p↑) :」 · 「2인가구 (10%p↑) :」)도 줄로 읽는다.
export const LINE = /^\s*(\d)\s*인\s*(?:가구)?\s*(이상)?\s*(?:\([^)\n]*\)\s*)?(?:[:：]\s*|\s+(?=[0-9]))(.+)$/   // 「N인가구 : 금액」 · 「N인 금액 금액 …」(칸 띄움)
const AMT = /([0-9]{1,3}(?:,[0-9]{3}){1,3})(?![0-9,])/g   // 쉼표 든 금액만(「원」 있어도 없어도 · 면적·연도 숫자는 안 셈)
const COMBO = /^\s*\d+\s*명/                                // 「1인 0명 : …」 조합 표

// 🔵 2026-11-22(우편함 「코드·운영 — 넷째 묶음」 B 1) — 한 정책 행 안에 표가 둘(전체 표 + 「1인 가구 : …원 이하」 요약 표)이면
//    머리 줄(「가구원수 :」 · 「구분」 · 「가구구성」 — HEAD)에서 새 표로 끊어 센다. 근거 SH_313610 6e98806e(11-22 claude.ai 판정 오경보 —
//    요약 표 21칸 전부 전체 표와 일치 · 두 표를 한 줄로 이어 세어 9째 줄 「1인」을 겹침으로 셈).
export const HEAD = /^\s*(가구원\s*수|구\s*분|가구\s*구성)\s*[:：|]/
// 🔵 2026-12-07(같은 회차 덧 ①) — 근거 GH_864 둘째 표(출생자녀 있는 가구) 1인 줄 칸이 모두 「-」(원문 그대로 · 해당 없음):
//    ⓒ 금액 없이 「-」 칸만 있는 줄도 줄로 센다(금액 비교는 칸 수가 달라 건너뜀) — 빼면 둘째 표가 2인부터 시작해 거짓 걸림.
//    ⓓ 표 줄이 아닌 「… 가구원수별 …」 소제목 줄(GH_864 「• 2025년 도시근로자 가구원수별 월평균 소득(… 자녀가 있는 가구)」)에서도 새 표로 끊는다
//       — 머리 줄(HEAD)과 같은 몫. 소제목도 머리 줄도 없이 두 표가 이어지면 종전대로 걸린다.
const SUBHEAD = /가구원\s*수\s*별/
const DASH = /(^|[\s:：/·)])[-–—](?=\s|$|[/·])/        // 값 자리 「-」
export function parseTables(text) {
  const tables = [[]]
  for (const raw of String(text || '').split('\n')) {
    if (HEAD.test(raw)) { if (tables[tables.length - 1].length) tables.push([]); continue }
    const m = LINE.exec(raw)
    if (!m && SUBHEAD.test(raw)) { if (tables[tables.length - 1].length) tables.push([]); continue }
    if (!m || COMBO.test(m[3])) continue
    const amts = [...m[3].matchAll(AMT)].map(x => Number(x[1].replace(/,/g, ''))).filter(a => a >= 100000)
    if (!amts.length && !DASH.test(m[3])) continue
    tables[tables.length - 1].push({ n: Number(m[1]), open: !!m[2], amts, line: raw.trim().slice(0, 80) })
  }
  return tables.filter(t => t.length)
}
export function parseLines(text) { return parseTables(text).flat() }

export function checkRow(text) {
  const tables = parseTables(text)
  const seq = [], amt = []
  let lines = 0
  tables.forEach((t, ti) => {
    lines += t.length
    if (t.length < 2) return
    const tag = tables.length > 1 ? `표${ti + 1} ` : ''
    t.forEach((l, i) => { if (l.n !== i + 1) seq.push(`${tag}${i + 1}째 줄 ${l.n}인`) })
    for (let i = 1; i < t.length; i++) {
      const a = t[i - 1], b = t[i]
      if (a.amts.length !== b.amts.length) continue
      const k = b.amts.findIndex((x, j) => x <= a.amts[j])
      if (k >= 0) amt.push(`${tag}${b.n}인 ${k + 1}째 칸 ${b.amts[k].toLocaleString('en-US')} ≤ 앞 줄 ${a.amts[k].toLocaleString('en-US')}`)
    }
  })
  return { lines, tables: tables.length, seq, amt }
}

export const INCOME_ROWS_SQL = `
select json_build_object(
  'rows', (select coalesce(json_agg(json_build_object('a', p.announcement_id, 'id', left(p.id::text, 8), 'raw', p.content_raw,
        'open', exists (select 1 from public.announcements x join public.announcements y on y.title_dedup_key = x.title_dedup_key
                        where x.announcement_id = p.announcement_id and y.apply_end >= (now() at time zone 'Asia/Seoul')::date),
        'warned', exists (select 1 from public.announcement_policies w where w.announcement_id = p.announcement_id
                        and w.category ~ '^⚠' and w.category ~ '가구원수|소득'))), '[]'::json)
     from public.announcement_policies p
     where p.category ~ '소득' and p.category !~ '^⚠' and p.content_raw ~ '(^|\\n)\\s*[0-9]\\s*인\\s*(가구)?\\s*(이상)?\\s*([:：]|\\s)\\s*[^\\n]*[0-9]{1,3},[0-9]{3}')) j`

export function judgeIncome(j) {
  const hits = []
  let seen = 0
  for (const r of j.rows || []) {
    const c = checkRow(r.raw)
    if (c.lines < 2) continue
    seen++
    if (c.seq.length || c.amt.length) hits.push({ a: r.a, id: r.id, open: r.open, warned: r.warned, why: [...c.seq, ...c.amt].slice(0, 3).join(' · ') })
  }
  const cand = hits.filter(h => h.open && !h.warned)
  const known = hits.filter(h => h.warned)
  const rule = '0 — 정책 행(category ~ 소득 · ⚠️ 밖) 「N인가구 : 금액」·「N인 금액 …」 줄에서 ⓐ N 이 1부터 하나씩 안 늚 ⓑ 같은 칸 금액이 가구원수 따라 안 늚 — 열린 묶음 ∧ 그 공고에 ⚠️(가구원수·소득) 행 없음이면 ⚠️(안 멈춤) · ⚠️ 행 있음 = 알고 있음 ℹ️ · 닫힌 공고는 값만 · 「N인 M명」 조합 표 · 만원 단위 표는 셈 밖'
  const fmt = xs => xs.slice(0, 4).map(h => `${h.a}(${h.why})`).join(' / ')
  const value = `${cand.length ? '후보 ' + cand.length + ': ' + fmt(cand) + ' · ' : ''}알고 있음 ${known.length}${known.length ? '(' + fmt(known) + ')' : ''} · 닫힌·⚠️ 없음 ${hits.length - cand.length - known.length} · 본 행 ${seen}`
  return { status: cand.length ? 'warn' : 'info', value, rule, hits }
}
