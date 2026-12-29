// node .github/health/lh-end-early.test.mjs (실패하면 종료 코드 1)
import { judgeLhEndEarly } from './lh-end-early.mjs'
const now = { id: '2015122300021128', l: '2026-12-10', d: '2026-12-31', e: '2026-12-31', c: null }
const other = { id: '2015122300029999', l: '2027-01-05', d: '2027-01-08', e: '2027-01-08', c: null }
const cases = [
  ['지금 값', [now], 'info', /원문 확인함.*…21128/],
  ['상세 마감이 달라짐', [{ ...now, d: '2027-01-15', e: '2027-01-15' }], 'warn', /^…21128 목록 12-10 · 상세 01-15/],
  ['목록 마감이 달라짐', [{ ...now, l: '2026-12-20' }], 'warn', /^…21128 목록 12-20/],
  ['카드 마감이 상세와 다름', [{ ...now, e: '2026-12-10' }], 'warn', /카드 12-10/],
  ['다른 공고가 섬', [now, other], 'warn', /^…29999.*원문 확인함.*…21128/],
  ['없음', [], 'pass', /^0$/],
]
let bad = 0
for (const [n, rows, st, re] of cases) { const j = judgeLhEndEarly(rows), g = j.status === st && re.test(j.value); if (!g) bad++; console.log(`${g ? '✓' : '✗'} ${n} — ${j.status} · ${j.value}`) }
process.exit(bad ? 1 : 0)
