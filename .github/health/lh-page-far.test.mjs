// lh-page-far.mjs 시험(2026-12-29) — node .github/health/lh-page-far.test.mjs
import { judgeLhPageFar, FAR_OK } from './lh-page-far.mjs'
let ok = 0, bad = 0
const t = (name, cond) => { if (cond) ok++; else { bad++; console.log('✗ ' + name) } }
const J = rows => judgeLhPageFar(rows)
let r = J([{ id: 5904, m: 1005 }, { id: 9815, m: 770 }, { id: 1, m: 20 }])
t('예외 5904 는 빠지고 9815 만 ⚠️', r.status === 'warn' && r.far.length === 1 && r.far[0].id === 9815 && r.value.startsWith('1단지 — 단지 9815 770m') && r.value.includes('확인한 예외 1: 단지 5904 1005m'))
t('예외만 남으면 통과', J([{ id: 5904, m: 1005 }]).status === 'pass')
t('id 가 글자여도 같다', J([{ id: '5904', m: 1005 }]).status === 'pass')
t('예외 단지도 거리가 바뀌면 다시 ⚠️', J([{ id: 5904, m: 1100 }]).status === 'warn' && J([{ id: 5904, m: 700 }]).status === 'warn')
t('300m 까지는 통과', J([{ id: 7, m: 300 }]).status === 'pass' && J([{ id: 7, m: 301 }]).status === 'warn')
t('빈 표도 통과', J([]).status === 'pass')
t('예외마다 까닭과 거리', [...FAR_OK.values()].every(e => e.m > 300 && e.why.length > 20))
console.log(`lh-page-far 시험 ${ok}/${ok + bad}`)
process.exit(bad ? 1 : 0)
