// 인스턴스 지표 — 관리 API GET /v1/projects/{ref}/analytics/endpoints/metrics(베타 · Prometheus 본문 약 520 KB)에서 숫자만 고른다
// (2026-10-17 · 우편함 「코드·운영 — 인스턴스 지표 정기 기록(관리 API 지표 끝점 · health-ops) · …」 1 · 조사 「인스턴스 지표 경로」 ⓑ 채택).
// 🔴 본문 원문은 로그·결과 파일·이슈·DB 어디에도 남기지 않는다 — 아래 SERIES 의 숫자만 꺼내 zipfit_ops.instance_metrics_record() 로 넘긴다.
//    Auth(GoTrue) 경로별 집계와 그 밖 계열은 읽지 않는다(서비스 db 의 node_* 만).
// 🔴 자격은 기존 Actions Secret SUPABASE_ACCESS_TOKEN 하나(새 비밀 0 · service_role 키 0).
export const METRICS_PATH = '/analytics/endpoints/metrics'

// [저장 키, 계열 이름, 라벨 조건, 합침] — 합침 = CPU 처럼 코어마다 나오는 것을 더한다. 디스크 root = nvme0n1 · data = nvme1n1(조사 실측).
export const SERIES = [
  ['mem_total', 'node_memory_MemTotal_bytes', {}],
  ['mem_available', 'node_memory_MemAvailable_bytes', {}],
  ['swap_total', 'node_memory_SwapTotal_bytes', {}],
  ['swap_free', 'node_memory_SwapFree_bytes', {}],
  ['committed_as', 'node_memory_Committed_AS_bytes', {}],
  ['commit_limit', 'node_memory_CommitLimit_bytes', {}],
  ['pswpin', 'node_vmstat_pswpin', {}],
  ['pswpout', 'node_vmstat_pswpout', {}],
  ['cpu_user_s', 'node_cpu_seconds_total', { mode: 'user' }, 'sum'],
  ['cpu_system_s', 'node_cpu_seconds_total', { mode: 'system' }, 'sum'],
  ['cpu_iowait_s', 'node_cpu_seconds_total', { mode: 'iowait' }, 'sum'],
  ['cpu_idle_s', 'node_cpu_seconds_total', { mode: 'idle' }, 'sum'],
  ['disk_root_read_b', 'node_disk_read_bytes_total', { device: 'nvme0n1' }],
  ['disk_root_written_b', 'node_disk_written_bytes_total', { device: 'nvme0n1' }],
  ['disk_data_read_b', 'node_disk_read_bytes_total', { device: 'nvme1n1' }],
  ['disk_data_written_b', 'node_disk_written_bytes_total', { device: 'nvme1n1' }],
]

// 🔵 문턱(2026-11-04 · 우편함 「코드·운영 — swap 처방 …」 2 · 조사 「DB 인스턴스 swap 증가」 처방 2 채택) — 판정 축은 swap 「양」이 아니라
//    ① swapin 속도(직전 기록 대비 pswpin 증가 · 30분당 쪽 수 · 4 KB 쪽) ② 가용 메모리(MemAvailable) 하한이다.
//    근거 = zipfit_ops.instance_metrics_log 시계열(조사 회신 1절 · 2026-11-04 재집계):
//      Nano(10-18~21) — 가용 최소 82~117 MB · 평균 132~144 MB · swapin 30분당 중앙 9만~11만 · 최대 52만~91만 쪽 · 탐침 p50 1.25초(성능에 닿던 꼴)
//      Small(10-23~11-04) — 가용 최소 690 MB(10-29) · 평균 979~1,079 MB · swapin 30분당 최대 1,870 쪽(11-02) · 탐침 p50 0.40~0.47초
//    ⚠️ = swapin > 5,000 쪽/30분(≈ 20 MB · 지금 최대의 약 2.7배 · Nano 중앙의 약 1/18) ∨ 가용 < 400 MB(지금 최소 690의 약 0.6배)
//    「Nano 꼴」 = swapin > 50,000 쪽/30분 ∨ 가용 < 200 MB → ❌ 안 멈춤(2026-11-04 우편함 「코드·운영 — 가격 요약 RPC known_sg …」 4 · gate.mjs HARD 밖 → 라벨 health-ops-soft ·
//    ops_health_runs.ok=false · 게이트 셈 real_fail_7d 에 든다 — 사용자가 느리게 겪는 상태라서). 그 사이(⚠️ 문턱 넘음)는 ⚠️.
//    swap 사용량·commit 비율은 값 문구에 그대로 보이되 판정에서 뺀다(swap 은 낮 봉우리마다 계단으로 올라 내려오지 않는 래칫이라 「양」은 성능과 상관이 약하다 —
//    탐침 지연과 상관 0.22 · commit 은 Small 이후 내내 1.04~1.24배라 매 회차 ⚠️ 였다).
//    🔵 2026-12-29 다시 봄(우편함 「1229 코드·운영 3」 일 3) — 값 그대로 둔다. 문턱은 이 네 줄이 전부다(「swap 512 MB」는 코드에 없는 어림이었다).
//      12-16~29 기록 644행에 대어 본 울린 횟수 · 요청 실패(5xx)가 있던 때 넷(12-16 16:08 · 12-28 14:3x · 12-29 09:52~10:0x · 12-29 11:21) 중 30분 안 표본이 울린 수:
//        가용 250 밑 1회 ∨ 400 밑 2회 연속 = 2번(하루) · 0/4   |  300 ∨ 400×2 = 4번(사흘) · 1/4
//        350 ∨ 400×2 = 8번(사흘) · 4/4                         |  400 밑 1회(지금) = 10번(사흘) · 4/4
//        swap 양 512 MB 넘음 = 3번(12-20·12-28 아침은 가용 560 MB 넘는 거짓 경보) · 0/4   |  swapin 5,000쪽 = 0번(최대 4,738)
//      좁힌 안은 실패한 때를 놓치거나(250·300) 겨우 두 번 덜 울린다(350). 실패는 12-16 하나만 「사람」으로 적혔고(그때 셈은 도구도 사람으로 쳤다) 나머지는 자동 브라우저다.
export const SWAPIN_WARN = 5000        // 쪽/30분
export const SWAPIN_SEVERE = 50000
export const AVAIL_WARN_MB = 400
export const AVAIL_SEVERE_MB = 200
// 직전 기록과의 간격이 이 범위 밖이면(첫 기록 · 재시작 · 끊김) swapin 속도를 판정하지 않는다(가용 하한만 본다).
const RATE_GAP_MIN_S = 60, RATE_GAP_MAX_S = 7200

// prev = 직전 기록 { scraped_at, pswpin } · now = 이번 고른 값 + scraped_at → 30분당 쪽 수 또는 null(재지 못함)
export function swapinRate(prev, cur) {
  if (!prev || prev.pswpin == null || cur.pswpin == null || !prev.scraped_at || !cur.scraped_at) return null
  const dt = (new Date(cur.scraped_at) - new Date(prev.scraped_at)) / 1000
  if (!(dt >= RATE_GAP_MIN_S && dt <= RATE_GAP_MAX_S)) return null
  const d = Number(cur.pswpin) - Number(prev.pswpin)
  if (d < 0) return null      // 카운터가 0부터 다시(재시작)
  return d * 1800 / dt
}

const LINE_RE = /^([a-zA-Z_:][a-zA-Z0-9_:]*)(?:\{([^}]*)\})?\s+(\S+)/
const LABEL_RE = /([a-zA-Z_][a-zA-Z0-9_]*)="((?:[^"\\]|\\.)*)"/g

// text = 지표 본문 → { values: {키: 수}, missing: [키] } · 서비스 db(service_type="db") 줄만 본다.
export function pickMetrics(text, series = SERIES) {
  const want = new Map()
  for (const [, metric] of series) want.set(metric, [])
  for (const line of text.split('\n')) {
    if (!line || line[0] === '#') continue
    const m = LINE_RE.exec(line)
    if (!m || !want.has(m[1])) continue
    const labels = {}
    for (const l of (m[2] || '').matchAll(LABEL_RE)) labels[l[1]] = l[2]
    if (labels.service_type !== 'db') continue
    const v = Number(m[3])
    if (Number.isFinite(v)) want.get(m[1]).push([labels, v])
  }
  const values = {}, missing = []
  for (const [key, metric, cond, agg] of series) {
    const hit = want.get(metric).filter(([labels]) => Object.entries(cond).every(([k, v]) => labels[k] === v))
    if (!hit.length) { missing.push(key); continue }
    values[key] = agg === 'sum' ? hit.reduce((s, [, v]) => s + v, 0) : hit[0][1]
  }
  return { values, missing }
}

const MB = b => Math.round(b / 1048576)
// v = pickMetrics().values · rate = swapinRate() 결과(쪽/30분 또는 null) → { status: fail|warn|pass, value, rule, severe }
export function judgeInstance(v, rate = null) {
  const swapUsed = v.swap_total != null && v.swap_free != null ? v.swap_total - v.swap_free : null
  const swapRatio = swapUsed != null && v.swap_total > 0 ? swapUsed / v.swap_total : null
  const commitRatio = v.committed_as != null && v.commit_limit > 0 ? v.committed_as / v.commit_limit : null
  const availMb = v.mem_available != null ? v.mem_available / 1048576 : null
  const severe = (rate != null && rate > SWAPIN_SEVERE) || (availMb != null && availMb < AVAIL_SEVERE_MB)
  const warn = severe || (rate != null && rate > SWAPIN_WARN) || (availMb != null && availMb < AVAIL_WARN_MB)
  const parts = []
  if (severe) parts.push('Nano 꼴')
  if (v.mem_total != null) parts.push(`메모리 가용 ${MB(v.mem_available ?? 0)}/${MB(v.mem_total)} MB`)
  parts.push(rate != null ? `swapin ${Math.round(rate).toLocaleString('en-US')}쪽/30분` : 'swapin 속도 못 잼(직전 기록 없음·간격 밖·재시작)')
  if (swapUsed != null) parts.push(`swap 사용 ${MB(swapUsed)}/${MB(v.swap_total)} MB(${Math.round(swapRatio * 100)}% · 판정 밖)`)
  if (commitRatio != null) parts.push(`commit ${(v.committed_as / 1073741824).toFixed(2)}/${(v.commit_limit / 1073741824).toFixed(2)} GB(${commitRatio.toFixed(2)}배 · 판정 밖)`)
  return {
    status: severe ? 'fail' : warn ? 'warn' : 'pass',
    severe,
    value: parts.join(' · '),
    rule: `swapin ≤ ${SWAPIN_WARN.toLocaleString('en-US')}쪽/30분 ∧ 가용 ≥ ${AVAIL_WARN_MB} MB — 넘으면 ⚠️ · ${SWAPIN_SEVERE.toLocaleString('en-US')}쪽 넘음 ∨ ${AVAIL_SEVERE_MB} MB 밑 = Nano 꼴 ❌(안 멈춤 · health-ops-soft) · swap 양·commit 은 판정 밖(2026-11-04) · 숫자는 zipfit_ops.instance_metrics_log`,
  }
}

// ── DB 다시 켜짐(2026-12-30 · 우편함 「1230 코드·운영 4」) ──
// 왜: 12-30 10:41:40 KST 에 DB 서버 전체가 정상 종료 없이 다시 켜졌는데 다운님이 화면 빈칸을 보고서야 알았다.
// 무엇과 견주나: ref = 부팅 시각이 남은 마지막 기록 { scraped_at, boot_at } — 못 읽은 회차는 boot_at 이 비어 기준이 되지 않으므로 그 사이의 재부팅도 다음에 잡힌다.
//   서버: 부팅 시각이 ref 보다 BOOT_JITTER_S 넘게 뒤다. 부팅 시각은 「지금 시각 − 켜진 시간」이라 시계 맞춤으로 몇 초 움직일 수 있다(12-30 11:13~11:42 KST 실측 0초).
//   DB 프로그램만: 서버는 그대로인데 pg_postmaster_start_time() 이 ref 를 잰 때보다 뒤다(칸을 더 두지 않는다).
//   한 번만: 알린 회차가 새 부팅 시각을 기록하므로 다음 회차에는 같다. 기록에 실패한 회차는 판정하지 않는다(다음 회차가 알린다).
// 알리는 길: ❌ 안 멈춤(health-ops-soft 이슈 — 열 때 다운님 언급) · 다음 통과 실행이 닫는다. ⚠️ 는 표에만 남아 아무에게도 가지 않는다.
export const BOOT_SERIES = [['boot_time_s', 'node_boot_time_seconds', {}]]
export const BOOT_JITTER_S = 120
export const BOOT_STALE_WARN_MIN = 90      // 30분 점검 세 번
export const BOOT_STALE_FAIL_MIN = 360     // 점검 불능 승격(issue.sh BLIND_HOURS)과 같은 6시간
const kst = t => new Date(new Date(t).getTime() + 9 * 3600e3).toISOString().slice(0, 19).replace('T', ' ')

// ref = { scraped_at, boot_at } | null · boot_time_s = 이번에 읽고 기록한 부팅 시각(초) | null · pg_start = DB 프로그램이 켜진 때 · now
export function judgeRestart({ ref = null, boot_time_s = null, pg_start = null, now }) {
  const rule = `서버 부팅 시각이 직전 기록보다 ${BOOT_JITTER_S}초 넘게 뒤 ∨ DB 프로그램이 직전 기록 뒤에 켜짐 = ❌ 한 번(안 멈춤 · health-ops-soft) · 첫 기록은 기준만 · 못 읽음 ${BOOT_STALE_WARN_MIN}분 ⚠️ · ${BOOT_STALE_FAIL_MIN / 60}시간 ❌ · 이력은 zipfit_ops.instance_metrics_log.boot_at`
  const out = (status, value) => ({ status, value, rule })
  if (boot_time_s == null) {
    if (!ref) return out('warn', '서버 부팅 시각을 못 읽음 · 견줄 기록도 없음(감시가 아직 시작되지 못함)')
    const min = Math.round((new Date(now) - new Date(ref.scraped_at)) / 60000)
    return out(min >= BOOT_STALE_FAIL_MIN ? 'fail' : min >= BOOT_STALE_WARN_MIN ? 'warn' : 'info', `서버 부팅 시각을 못 읽음 · 마지막 기록 ${min}분 전(재부팅으로 세지 않는다)`)
  }
  const boot = boot_time_s * 1000
  if (!ref) return out('info', `첫 기록 — 서버 부팅 ${kst(boot)} KST(다음부터 견준다)`)
  const seen = new Date(ref.scraped_at).getTime()
  if (boot - new Date(ref.boot_at).getTime() > BOOT_JITTER_S * 1000) {
    // 지표가 1분쯤 늦어 앞 회차가 옛 부팅 시각을 읽었으면 그 회차가 이미 「DB 프로그램만」으로 알렸다 — 두 번 알리지 않는다.
    if (boot <= seen) return out('info', `앞 점검이 알린 다시 켜짐은 서버 전체 재부팅이었다 — ${kst(boot)} KST`)
    return out('fail', `DB 서버 전체가 다시 켜짐 — ${kst(boot)} KST(앞 부팅 ${kst(ref.boot_at)})`)
  }
  if (pg_start && new Date(pg_start).getTime() > seen) return out('fail', `DB 프로그램만 다시 켜짐 — ${kst(pg_start)} KST(서버 부팅은 ${kst(boot)} 그대로)`)
  return out('pass', `그대로 — 서버 부팅 ${kst(boot)} KST`)
}
