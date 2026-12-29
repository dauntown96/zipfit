// instance.mjs 문턱 시험(2026-12-29 · 우편함 「1229 코드·운영 3」 일 3) — node .github/health/instance.test.mjs · 값은 zipfit_ops.instance_metrics_log 실측(MB)
import { judgeInstance, swapinRate, SWAPIN_WARN, AVAIL_WARN_MB, AVAIL_SEVERE_MB } from './instance.mjs'
let ok = 0, bad = 0
const t = (n, c) => { if (c) ok++; else { bad++; console.log('✗', n) } }
const MB = 1048576
const j = (avail, swap = 0, rate = 0) => judgeInstance({ mem_total: 1900 * MB, mem_available: avail * MB, swap_total: 1024 * MB, swap_free: (1024 - swap) * MB }, rate).status
t('요청 실패가 있던 때 넷은 ⚠️(12-16 15:59 · 12-28 14:59 · 12-29 10:01 · 11:29)', [[319, 284], [345, 252], [298, 436], [310, 307]].every(([a, s]) => j(a, s) === 'warn'))
t('swap 만 512 MB 넘은 아침은 통과(12-20 · 12-28 08:58)', [[577, 533], [562, 512]].every(([a, s]) => j(a, s) === 'pass'))
t('경계 — 가용', j(AVAIL_WARN_MB) === 'pass' && j(AVAIL_WARN_MB - 1) === 'warn' && j(AVAIL_SEVERE_MB) === 'warn' && j(AVAIL_SEVERE_MB - 1) === 'fail')
t('경계 — swapin', j(900, 0, SWAPIN_WARN) === 'pass' && j(900, 0, SWAPIN_WARN + 1) === 'warn' && j(900, 0, 50001) === 'fail')
t('속도 — 30분당 쪽 · 재시작이면 못 잼', swapinRate({ scraped_at: '2026-12-28T07:00:00Z', pswpin: 100 }, { scraped_at: '2026-12-28T08:00:00Z', pswpin: 2100 }) === 1000
  && swapinRate({ scraped_at: '2026-12-28T07:00:00Z', pswpin: 100 }, { scraped_at: '2026-12-28T07:30:00Z', pswpin: 5 }) === null)
console.log(`instance 시험 ${ok}/${ok + bad}`)
process.exit(bad ? 1 : 0)
