// 하루 한 번 항목 — 「오늘(KST) 기록이 없으면 이번 실행에서 센다」(2026-12-29 · 우편함 「1229 코드·운영 3」 일 1).
//   계기: stale_trigger · notion_doc_dates · card_city_gap 은 「UTC 0시 30분 전에 시작한 실행」에서만 돌았다(KST 09:00~09:29).
//     2026-12-29 는 러너를 기다리다 09:33 에 시작해 그날 셋 다 빠졌다(하루 두 번째 실행은 09:55 — 창 밖).
//   규칙: main 실행 ∧ 시험 실행 아님 ∧ KST 9시 뒤 ∧ (주 1회면 그 요일) ∧ 그날 그 항목의 main 기록 0 → 센다.
//     · 기록 = ops_health_findings(ℹ️ 행 보관 7일). 🔴 pass 는 그 표에 남지 않는다 — 여기 올리는 항목은 센 실행에서 언제나 ℹ️(또는 ⚠️·❌)를 내야 한다.
//     · 가지 실행·시험 실행의 기록은 「했다」로 치지 않는다(ops_health_runs 의 ref · simulate 로 가른다).
//     · 못 셈(셈 불능)도 기록이라 그날은 다시 세지 않는다 — 무거운 셈을 30분마다 되풀이하지 않게(종전과 같다).
//     · 기록을 못 읽으면 세지 않고 다음 실행에 맡긴다. 그 항목 id 로 ℹ️를 내면 「했다」가 되므로 따로 daily_once 항목 하나로 알린다.
//   날짜는 DB 시계가 아니라 실행 시작 시각(now — 기록의 run_at)으로 센다: 자정에 걸친 실행이 같은 날 두 번 세지 않게.
//   동시에 도는 실행은 없다(health-ops.yml concurrency). 기록 쓰기가 실패한 날만 다음 실행이 한 번 더 셀 수 있다.
export const DAILY_FROM_KST_HOUR = 9
export const DAILY = {
  stale_trigger: {},
  notion_doc_dates: { weekday: 1 },   // 월요일
  card_city_gap: {},
}

const kst = now => new Date(now.getTime() + 9 * 3600e3)
export const kstDay = now => kst(now).toISOString().slice(0, 10)
const isSim = s => !!s && s !== 'none'

// 이 실행이 하루 한 번 항목을 셀 수 있는 실행인가(기록을 읽기 전에 본다 — 아니면 DB 를 읽지 않는다)
export const dailyOpen = ({ now, ref, simulate }) => ref === 'main' && !isSim(simulate) && kst(now).getUTCHours() >= DAILY_FROM_KST_HOUR

export const dailySql = now => `select coalesce(json_agg(distinct f.item), '[]'::json) j
  from public.ops_health_findings f
 where f.kind = 'ops' and f.item in (${Object.keys(DAILY).map(i => `'${i}'`).join(', ')})
   and f.run_at >= ('${kstDay(now)}'::timestamp at time zone 'Asia/Seoul')
   and exists (select 1 from public.ops_health_runs h
                where h.kind = 'ops' and h.run_at = f.run_at and h.ref = 'main' and h.simulate is null)`

// done = 오늘 기록이 있는 항목 배열 · null = 기록을 못 읽음 → 'run' | 'skip' | 'unread'
export function dailyDecide(item, { now, ref, simulate, done, force = false }) {
  if (force) return 'run'
  if (!dailyOpen({ now, ref, simulate })) return 'skip'
  const wd = DAILY[item].weekday
  if (wd !== undefined && kst(now).getUTCDay() !== wd) return 'skip'
  if (!Array.isArray(done)) return 'unread'
  return done.includes(item) ? 'skip' : 'run'
}
