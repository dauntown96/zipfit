// 끝 날짜가 원문에 없는 모집(「모집 완료시까지」)을 날짜로 닫지 않는 판정 (2026-12-30 · 우편함 「1230 코드·운영 2」).
// 계기: 김제검산1 …19412 — 원문은 「모집 완료시까지」인데 LH 가 칸을 채운 끝 날 12-31 때문에 1월 1일 03:00 수집이 「접수마감」으로 바꾸게 된다.
//   LH 목록 요청은 끝 날이 지난 장기 공고를 돌려주지 않아, 한 번 잘못 닫히면 다음 수집이 되돌리지 못한다.
// 시험: node --experimental-strip-types supabase/functions/collect-announcements/open-end.test.mts

// 🔵 .github/health/deadline-hm.mjs OPEN_END_RE 와 같은 식이다 — 함께 바꾼다(시험이 두 글자를 견준다).
//    「접수마감시까지」는 넣지 않는다 — 끝 날짜를 다른 줄에 적은 공고가 쓰는 말이다(태백궁전 …19307).
export const OPEN_END_RE = '(모집\\s*(완료|마감|종료)|소진)\\s*(시|될?\\s*때)\\s*까지'
const re = new RegExp(OPEN_END_RE)
export const isOpenEndText = (t: string | null | undefined): boolean => re.test(t ?? '')

export type ExpireCand = { id: string; announcement_id: string; apply_end_confirmed: string | null }
export type PageCheck = { source_key: string; page_status: string | null; checked_at: string }

// cands = 끝 날이 지났고 아직 「접수마감」이 아닌 행 · openIds = 경로 표·일정 표 「접수」 글이 끝 날짜 없는 모집인 공고 id
// checks = 그 공고들의 오류 없는 공급기관 페이지 대조(순서 무관).
//   닫음 = 그 밖 전부(종전 그대로) + 끝 날짜 없는 모집 중 ① 원문으로 확정한 끝 날이 있거나 ② 마지막 대조에서 공고 페이지가 「…마감」인 것.
export function splitExpired(cands: ExpireCand[], openIds: Set<string>, checks: PageCheck[]) {
  const last = new Map<string, PageCheck>()
  for (const c of checks) {
    const p = last.get(c.source_key)
    if (!p || Date.parse(c.checked_at) > Date.parse(p.checked_at)) last.set(c.source_key, c)
  }
  const close: string[] = [], kept: string[] = [], closedByPage: string[] = []
  for (const c of cands) {
    if (!openIds.has(c.announcement_id) || c.apply_end_confirmed) { close.push(c.id); continue }
    if (/마감|종료/.test(last.get(c.announcement_id)?.page_status ?? '')) { close.push(c.id); closedByPage.push(c.announcement_id) }
    else kept.push(c.announcement_id)
  }
  return { close, kept, closedByPage }
}

export const chunk = <T>(a: T[], n: number): T[][] => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n))
