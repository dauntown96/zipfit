// node .github/health/host-probe.test.mjs (실패하면 종료 코드 1)
import { judgeHostProbe } from './host-probe.mjs'
const T = '2026-12-29'
const ok = h => ({ host: h, http: 200, harvested: true, robots: '허용', detail_status: 200, file_status: 200 })
const un = h => ({ host: h, http: 200, harvested: true, robots: '미측정' })
const f403 = h => ({ ...ok(h), detail_status: 403, file_status: null })
const wait = h => ({ host: h, harvested: false })
const four = [f403('happydorm'), un('gmcc'), un('ih'), un('jbdc')]
const hp = (rows, prev, run = T) => ({ run_date: run, rows, prev_date: prev && '2026-12-28', prev_rows: prev || [] })
const cases = [
  ['직전과 같은 네 곳(지금 값)', hp([...four, ok('a')], [...four, ok('a')]), 'info', /직전\(2026-12-28\)과 같음/],
  ['새 호스트가 안 열림', hp([...four, un('ansan')], [...four, ok('ansan')]), 'warn', /새로 ansan\(robots 미측정\)/],
  ['까닭이 바뀜', hp([un('happydorm'), ...four.slice(1)], four), 'warn', /happydorm\(상세 403 → robots 미측정\)/],
  ['하나가 풀림', hp([ok('happydorm'), ...four.slice(1)], four), 'warn', /풀림 happydorm/],
  ['같은 수 · 다른 호스트', hp([...four.slice(1), ok('happydorm'), un('ansan')], [...four, ok('ansan')]), 'warn', /새로 ansan.*풀림 happydorm/],
  ['모두 열림', hp([ok('a')], four), 'pass', /안 열림 0/],
  ['직전 회차 없음', hp(four, null), 'warn', /견줄 직전 회차 없음/],
  ['거두기 전은 풀림이 아님', hp([wait('happydorm'), ...four.slice(1)], four), 'info', /거두기 전 1/],
  ['같아도 회차가 멈춤', hp(four, four, '2026-12-26'), 'warn', /최근 회차 3일 전/],
  ['robots 막힘은 셈 밖', hp([{ host: 'b', harvested: true, robots: '막힘' }], four), 'pass', /robots 막힘\(길 요청 0\) 1: b/],
  ['기록 없음', { run_date: null, rows: [] }, 'info', /기록 없음/],
]
let bad = 0
for (const [n, d, st, re] of cases) { const j = judgeHostProbe(d, T), g = j.status === st && re.test(j.value); if (!g) bad++; console.log(`${g ? '✓' : '✗'} ${n} — ${j.status} · ${j.value}`) }
process.exit(bad ? 1 : 0)
