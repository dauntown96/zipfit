// 「경로 느림」 판정 단위 시험 — node .github/health/path-slow.test.mjs (실패하면 종료 코드 1)
import { pathSlowVerdict, fetchLine } from './path-slow.mjs'

const probeOk = { age_min: 4, ms: 900, error: null }
const domOk = { n: 5, avg_ms: 380, err5xx: 0 }
const cases = [
  // 실패 주입(느린 대역) — 해외만 느림 → ⚠️
  ['끊김(status 0 · 30초) ∧ 탐침 정상 ∧ 국내 정상 → 경로 느림', { fetch: { status: 0, ms: 30004, limitMs: 10000 }, probe: probeOk, domestic: domOk }, true],
  ['200 이지만 첫 바이트 3.6초 · 왕복 12초 → 경로 느림', { fetch: { status: 200, ttfbMs: 3600, ms: 12000, limitMs: 10000 }, probe: probeOk, domestic: domOk }, true],
  // 정상 — 느림 표지 없음
  ['정상(첫 바이트 1.5초 · 2초) → 아님', { fetch: { status: 200, ttfbMs: 1500, ms: 2000, limitMs: 10000 }, probe: probeOk, domestic: domOk }, false],
  // 화면·서버 실패 주입 — ❌ 그대로
  ['서버 500 → 아님(서버 실패)', { fetch: { status: 500, ttfbMs: 3100, ms: 3100, limitMs: 10000 }, probe: probeOk, domestic: domOk }, false],
  ['DB 탐침 3.2초 → 아님(함수 자체가 느림)', { fetch: { status: 0, ms: 30004, limitMs: 10000 }, probe: { age_min: 3, ms: 3200 }, domestic: domOk }, false],
  ['DB 탐침 오류 → 아님', { fetch: { status: 0, ms: 30004, limitMs: 10000 }, probe: { age_min: 3, ms: 100, error: '57014' }, domestic: domOk }, false],
  ['DB 탐침 50분 묵음 → 아님', { fetch: { status: 0, ms: 30004, limitMs: 10000 }, probe: { age_min: 50, ms: 800 }, domestic: domOk }, false],
  // 사용자 경로 실패를 가리지 않는다 — 국내도 느리거나 못 재면 ❌
  ['국내 ICN 평균 4초 → 아님(사용자도 느림)', { fetch: { status: 0, ms: 30004, limitMs: 10000 }, probe: probeOk, domestic: { n: 6, avg_ms: 4000, err5xx: 0 } }, false],
  ['국내 ICN 5xx 1 → 아님', { fetch: { status: 0, ms: 30004, limitMs: 10000 }, probe: probeOk, domestic: { n: 6, avg_ms: 400, err5xx: 1 } }, false],
  ['국내 ICN 요청 1건뿐 → 아님(못 잼)', { fetch: { status: 0, ms: 30004, limitMs: 10000 }, probe: probeOk, domestic: { n: 1, avg_ms: 300, err5xx: 0 } }, false],
  ['국내 로그 조회 실패 → 아님', { fetch: { status: 0, ms: 30004, limitMs: 10000 }, probe: probeOk, domestic: { err: '관리 API 500' } }, false],
  ['근거 없음(null) → 아님', { fetch: { status: 0, ms: 30004, limitMs: 10000 }, probe: null, domestic: null }, false],
]
let bad = 0
for (const [name, input, want] of cases) {
  const v = pathSlowVerdict(input)
  const ok = v.slow === want
  if (!ok) bad++
  console.log(`${ok ? '✅' : '❌'} ${name} — ${v.why}`)
}
const line = fetchLine({ status: 200, ttfbMs: 1780, ms: 2300, bytes: 2367453 })
const lineOk = /첫 바이트 1780ms · 전체 2300ms · 2,312 KB/.test(line)
if (!lineOk) bad++
console.log(`${lineOk ? '✅' : '❌'} fetchLine — ${line}`)
console.log(`${cases.length + 1 - bad}/${cases.length + 1}`)
process.exit(bad ? 1 : 0)
