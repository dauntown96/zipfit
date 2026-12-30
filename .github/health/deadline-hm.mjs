// 마감 시각 재료 없음(deadline_hm_missing) 판정(2026-11-04 신설 · 2026-12-30 파일로 뗌 — 우편함 「1230 코드·운영 1」 일 1).
// 🔵 원문이 끝 날짜를 적지 않은 공고(「모집 완료시까지」·「모집 마감 시까지」)는 그날 끝나는 접수 행이 없는 것이 맞다 — 빠진 재료가 아니라 ℹ️로 따로 센다.
//    그 공고의 apply_end 는 LH 가 칸을 채우려고 넣은 날이다(전주평화 …19241 12-31 · 군산 …20453 2027-07-31).
// 시험: node .github/health/deadline-hm.test.mjs

// 경로 표 · 일정 표 「접수」 행의 period_text 에서 「끝 = 모집이 찰 때」를 읽는 식(Postgres 정규식 · JS 와 뜻이 같다).
//    「접수마감시까지」는 넣지 않는다 — 접수 끝 날짜를 다른 줄에 적은 공고가 쓰는 말이다(태백궁전 …19307 「접수마감시까지」 · 끝 12-31 이 원문에 있다).
export const OPEN_END_RE = '(모집\\s*(완료|마감|종료)|소진)\\s*(시|될?\\s*때)\\s*까지'

const top = (a, k = 5) => a.slice(0, k).join(', ') + (a.length > k ? ` 외 ${a.length - k}` : '')
const list = a => `${a.length}${a.length ? ': ' + top(a) : ''}`

// none = 그날 끝나는 행이 없는 카드 · open_end = 원문에 끝 날짜가 없는 열린 카드 전부(마감이 멀어도) · notime · cards · no_jeopsu 는 ops-check ㉓ⓐ 그대로.
export function judgeDeadlineHm({ none, open_end, notime, cards, no_jeopsu }) {
  const open = new Set(open_end)
  const missing = none.filter(id => !open.has(id))
  return { status: missing.length + no_jeopsu.length ? 'warn' : 'pass',
    value: [`오늘·내일 마감 ${cards} 중 그날 끝나는 경로·접수 행 없음 ${list(missing)}`,
      `ℹ️ 원문에 끝 날짜 없음(모집 완료 시까지) ${list(open_end)}`,
      `ℹ️ 행은 있는데 원문 시각 없음 ${list(notime)}`,
      `열린 분석 완료 ∧ 일정 행 있음 ∧ 접수 행 없음 ∧ 경로 표 0 = ${list(no_jeopsu)}`].join(' · ') }
}
