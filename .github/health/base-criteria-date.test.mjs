// node .github/health/base-criteria-date.test.mjs — 판정(가짜 값만 · DB 0)
import { majorityChange, judgeBaseDate } from './base-criteria-date.mjs'
let ok = 0, bad = 0
const t = (n, c) => { if (c) ok++; else { bad++; console.log('✗', n) } }
const m = (d, v, k = 3) => Array.from({ length: k }, (_, i) => [`${d}-${String(10 + i).padStart(2, '0')}`, v])
// 06월 337 → 07월부터 345: 바뀐 첫 공고일 = 07-10
const ch = [...m('2026-06', 337), ...m('2026-07', 345), ...m('2026-08', 345)]
t('바뀐 달 첫 공고일', majorityChange(ch).c === '2026-07-10' && majorityChange(ch).w === 345)
// 한 건뿐인 달(옛 금액)은 다수값 바뀜으로 읽지 않는다
const thin = [...m('2026-06', 345), ['2026-07-01', 337], ...m('2026-08', 345)]
t('얇은 달 무시', majorityChange(thin).c === '2026-06-10')
// 셈한 달 내내 같은 값이면 모든 달에서 첫 공고일(공고 적던 달 포함)
const same = [['2026-05-01', 345], ...m('2026-09', 345)]
t('바뀜 없음 → 첫 공고일', majorityChange(same).c === '2026-05-01')
t('공고 0 → null', majorityChange([]) === null)
const j = { base: [{ id: 'a', h: '국민임대', s: '일반', v: 345, d: '2026-07-01' }, { id: 'b', h: '영구임대', s: '일반', v: 245, d: '2026-06-01' }, { id: 'c', h: '분양', s: '일반', v: 500, d: null }],
  ann: { a: ch, b: [...m('2026-05', 245), ...m('2026-06', 245)] } }
const r = judgeBaseDate(j)
t('적용일 07-01 < 바뀐 날 07-10 → 경고 1', r.status === 'warn' && r.n === 1 && /국민임대\/일반/.test(r.value))
t('적용일 없음 · 공고 0 표기', /적용일 없음 분양\/일반/.test(r.value) && /공고 0 분양\/일반/.test(r.value))
j.base[0].d = '2026-07-10'
t('같은 날이면 통과', judgeBaseDate(j).status === 'pass')
console.log(`base-criteria-date: ${ok} 통과 · ${bad} 실패`)
if (bad) process.exit(1)
