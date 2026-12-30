// instance.mjs 문턱 시험(2026-12-29 · 우편함 「1229 코드·운영 3」 일 3) — node .github/health/instance.test.mjs · 값은 zipfit_ops.instance_metrics_log 실측(MB)
import { judgeInstance, swapinRate, pickMetrics, judgeRestart, BOOT_SERIES, SERIES, SWAPIN_WARN, AVAIL_WARN_MB, AVAIL_SEVERE_MB } from './instance.mjs'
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
// ── DB 다시 켜짐(2026-12-30) — 30분 점검을 차례로 흉내 낸다: 기록된 부팅 시각이 다음 회차의 기준이 된다 ──
const run = rounds => {
  let ref = null; const out = []
  for (const [at, boot, pg] of rounds) {
    out.push(judgeRestart({ ref, boot_time_s: boot == null ? null : Date.parse(boot) / 1000, pg_start: pg, now: at }).status)
    if (boot != null) ref = { scraped_at: at, boot_at: boot }
  }
  return out.join(' ')
}
const A = '2026-11-20T02:39:49Z', A1 = '2026-11-20T02:39:51Z', B = '2026-12-30T01:41:40Z', PA = '2026-11-20T02:40:00Z', PB = '2026-12-30T01:41:53Z'
const at = m => new Date(Date.parse('2026-12-30T01:00:00Z') + m * 60000).toISOString()
t('재부팅 없음 → 경고 0 · 몇 초 흔들려도 0', run([[at(0), A, PA], [at(30), A1, PA], [at(60), A, PA]]) === 'info pass pass')
t('오늘 기록(10:30 → 11:00 KST · 앞 부팅은 CPU 누적으로 셈한 값) → 1번 · 그다음 0', run([['2026-12-30T01:30:09Z', A, PA], ['2026-12-30T01:59:47Z', B, PB], ['2026-12-30T02:29:50Z', B, PB]]) === 'info fail pass')
t('첫 기록은 세지 않음(칸을 더한 뒤 첫 회차)', run([[at(60), B, PB]]) === 'info')
t('못 읽은 회차를 사이에 둔 재부팅도 1번', run([[at(0), A, PA], [at(30), null, PA], [at(60), null, PB], [at(90), B, PB], [at(120), B, PB]]) === 'info info info fail pass')
t('DB 프로그램만 → 1번 · 그다음 0', run([[at(0), A, PA], [at(60), A, PB], [at(90), A, PB]]) === 'info fail pass')
t('지표가 늦어 옛 부팅 시각을 읽은 회차 뒤 — 두 번 알리지 않음', run([[at(0), A, PA], [at(42.5), A, PB], [at(72), B, PB], [at(102), B, PB]]) === 'info fail info pass')
t('계속 못 읽으면 드러남 — 60분 ℹ️ · 90분 ⚠️ · 6시간 ❌ · 기준도 없으면 ⚠️', run([[at(0), A, PA], [at(60), null, PA], [at(90), null, PA], [at(360), null, PA]]) === 'info info warn fail' && run([[at(0), null, PA]]) === 'warn')
const body = 'node_boot_time_seconds{service_type="db"} 1.7985949e+09\nnode_boot_time_seconds{service_type="other"} 5\nnode_memory_MemTotal_bytes{service_type="db"} 2.025402368e+09\n'
t('본문에서 부팅 시각을 고름 · 메모리 항목의 계열 수는 그대로 16', pickMetrics(body, BOOT_SERIES).values.boot_time_s === Date.parse(B) / 1000 && SERIES.length === 16 && !('boot_time_s' in pickMetrics(body).values))
console.log(`instance 시험 ${ok}/${ok + bad}`)
process.exit(bad ? 1 : 0)
