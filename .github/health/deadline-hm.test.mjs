// node .github/health/deadline-hm.test.mjs (실패하면 종료 코드 1)
import { OPEN_END_RE, judgeDeadlineHm } from './deadline-hm.mjs'
let bad = 0
const ok = (n, g) => { if (!g) bad++; console.log(`${g ? '✓' : '✗'} ${n}`) }
const re = new RegExp(OPEN_END_RE)
// 원문 글 그대로(운영 경로 표 2026-12-30)
for (const t of ['매월 1일 ~ 10일 모집완료시까지 10:00~16:00 (점심시간 12:00~13:00 제외)', '‘26.12.10. ~ 모집 마감 시까지 매주 월요일에서 목요일',
  '모집 완료시까지 09:30~17:30', '2026.08.12(수)10:00 ~모집완료시까지']) ok('끝 날짜 없음: ' + t.slice(0, 30), re.test(t))
for (const t of ['2026.02.13.(금) ~ 2026.12.31.(목) (10:00 ~ 15:00)', '2026.12.07.(월) ~ 2027.05.31.(월) 까지 수시접수', '(2026.02.13.(금)부터 ~ 접수마감시까지)']) ok('끝 날짜 있음: ' + t.slice(0, 30), !re.test(t))
const base = { none: [], open_end: [], notime: [], cards: 20, no_jeopsu: [] }
const j = o => judgeDeadlineHm({ ...base, ...o })
ok('모두 원문에 끝 없음 → pass', j({ none: ['a', 'b'], open_end: ['a', 'b', 'c'] }).status === 'pass')
ok('끝 없음 카드는 값에 남는다', /끝 날짜 없음\(모집 완료 시까지\) 3: a, b, c/.test(j({ none: ['a'], open_end: ['a', 'b', 'c'] }).value))
ok('섞이면 진짜 빠진 것만 ⚠️', (r => r.status === 'warn' && /접수 행 없음 1: x/.test(r.value))(j({ none: ['a', 'x'], open_end: ['a'] })))
ok('접수 행 없는 분석 완료 카드 → ⚠️', j({ no_jeopsu: ['y'] }).status === 'warn')
ok('없음 → pass', j({}).status === 'pass')
process.exit(bad ? 1 : 0)
