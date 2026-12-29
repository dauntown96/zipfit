// LH 목록 마감 < 상세 청약 마감 판정(2026-11-12 신설 · 2026-12-29 파일로 뗌 — 우편함 「1229 코드·운영 7」 일 2).
// 🔵 원문으로 확인한 공고는 「목록 · 상세 · 카드」 세 날짜가 확인한 때와 똑같을 때만 ℹ️. 셋 중 하나라도 달라지거나 다른 공고가 서면 ⚠️.
//    더하는 법: 공고문·LH 상세를 읽고 어느 날짜가 맞는지 확인한 뒤 한 줄(근거를 주석으로). 마감이 지난 공고는 SQL 이 뺀다 — 그때 줄을 지워도 된다.
// 시험: node .github/health/lh-end-early.test.mjs
export const CONFIRMED = [
  // 완주삼례 A-1 행복주택 — 공고문 12쪽 「'26.12.10. ~ 모집 마감 시까지 매주 월요일에서 목요일」 동호지정·계약. 목록 12-10 은 첫날이고 상세 12-31 이 맞다(2026-12-29 확인).
  { id: '2015122300021128', l: '2026-12-10', d: '2026-12-31', e: '2026-12-31' },
]
const day = v => String(v).slice(0, 10)
const same = (r, k) => String(r.id) === k.id && day(r.l) === k.l && day(r.d) === k.d && day(r.e) === k.e

export function judgeLhEndEarly(rows, confirmed = CONFIRMED) {
  const known = rows.filter(r => confirmed.some(k => same(r, k))), fresh = rows.filter(r => !known.includes(r))
  const fmt = r => `…${String(r.id).slice(-5)} 목록 ${day(r.l).slice(5)} · 상세 ${day(r.d).slice(5)} → 카드 ${day(r.e).slice(5)}${r.c ? '(확정)' : ''}`
  if (!rows.length) return { status: 'pass', value: '0' }
  return { status: fresh.length ? 'warn' : 'info',
    value: [fresh.map(fmt).join(' / '), known.length ? `원문 확인함(상세가 맞음) ${known.map(fmt).join(' / ')}` : ''].filter(Boolean).join(' · ') }
}
