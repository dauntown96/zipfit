// node .github/health/sort-top.test.mjs — 정렬 위 10장 판정 시험(가짜 값)
import { judgeSortTop } from './sort-top.mjs'
let ok = 0, bad = 0
const t = (name, c) => { if (c) ok++; else { bad++; console.log('✗', name) } }
const rows = new Map([
  ['a', { deposit_min: 100, rent_min: 5, area_max: 30, rent_per_sqm_med: 3000, round_state: 'current' }],
  ['b', { deposit_min: 50, rent_min: 9, area_max: 59, rent_per_sqm_med: 2000, round_state: 'past' }],
  ['c', { deposit_min: null, rent_min: 0, area_max: 46, rent_per_sqm_med: 1000, round_state: 'current' }],
  ['d', { deposit_min: 50, rent_min: null, area_max: null, rent_per_sqm_med: null, round_state: 'current' }],
])
const set = ['a', 'b', 'c', 'd']
const right = {
  'deposit-asc': { set, top: ['d', 'b', 'a', 'c'] },   // 50 50 100 빈 — 동률(d·b)은 차례 무관
  'rent-asc': { set, top: ['c', 'a', 'b', 'd'] },      // 0 5 9 빈 — 0 은 값
  'area-desc': { set, top: ['b', 'c', 'a', 'd'] },
  'sqm-asc': { set, top: ['c', 'a', 'b', 'd'] },       // b 는 past → 빈 값(뒤)
}
t('맞는 차례 → 어긋남 0', judgeSortTop(right, rows).bad.length === 0)
t('동률 차례가 달라도 통과', judgeSortTop({ ...right, 'deposit-asc': { set, top: ['b', 'd', 'a', 'c'] } }, rows).bad.length === 0)
t('빈 값이 앞이면 실패', judgeSortTop({ ...right, 'deposit-asc': { set, top: ['c', 'b', 'd', 'a'] } }, rows).bad.length === 1)
t('0 을 빈 값으로 보면 실패', judgeSortTop({ ...right, 'rent-asc': { set, top: ['a', 'b', 'c', 'd'] } }, rows).bad.length === 1)
t('past ㎡당을 앞에 세우면 실패', judgeSortTop({ ...right, 'sqm-asc': { set, top: ['b', 'c', 'a', 'd'] } }, rows).bad.length === 1)
t('화면 값 없음 → 실패', judgeSortTop({ 'deposit-asc': right['deposit-asc'] }, rows).bad.length === 3)
// 🔵 2026-12-31 — 분석 전 새 회차 카드(12-30 …21245)는 가격 요약에 지난 회차 값이 붙어 있어도 화면이 뒤로 보낸다
const rows2 = new Map([...rows, ['new', { deposit_min: 10, rent_min: 1, area_max: 84.9945, rent_per_sqm_med: 1, round_state: 'past' }]])
const set2 = [...set, 'new'], pend = new Set(['new'])
const late = Object.fromEntries(Object.entries(right).map(([o, g]) => [o, { set: set2, top: [...g.top, 'new'] }]))
const front = { ...late, 'area-desc': { set: set2, top: ['new', 'b', 'c', 'a', 'd'] } }
t('「분석 중」이 뒤에 있으면 통과(오탐 꼴)', judgeSortTop(late, rows2, pend).bad.length === 0)
t('그 규칙을 빼면 옛 오탐이 되살아난다', judgeSortTop(late, rows2).bad.some(x => x.includes('84.9945')))
t('「분석 중」을 앞에 세우면 실패(결함)', judgeSortTop(front, rows2, pend).bad.length === 1)
t('분석 끝난 카드를 「분석 중」처럼 뒤로 보내면 실패(결함)', judgeSortTop({ ...right, 'area-desc': { set, top: ['c', 'a', 'd', 'b'] } }, rows, new Set()).bad.length === 1)
t('「분석 중」이 있어도 나머지 차례가 틀리면 실패(결함)', judgeSortTop({ ...late, 'deposit-asc': { set: set2, top: ['a', 'b', 'd', 'c', 'new'] } }, rows2, pend).bad.length === 1)
const many = Array.from({ length: 12 }, (_, i) => `m${i}`), rowsM = new Map(many.map((id, i) => [id, { deposit_min: i }]))
const seq = [...many.slice(2), 'm0', 'm1']
t('「분석 중」끼리도 고른 차례 · 위 10장 자르기는 뒤로 보낸 다음', judgeSortTop({ 'deposit-asc': { set: seq, top: seq.slice(0, 10) } }, rowsM, new Set(['m0', 'm1'])).bad.length === 3)
console.log(`정렬 위 10장 시험 ${ok}/${ok + bad}`)
process.exit(bad ? 1 : 0)
