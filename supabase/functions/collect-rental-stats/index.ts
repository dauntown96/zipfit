import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.116.0'
import { secretEquals } from '../_shared/secret-eq.ts'

const requireEnv = (key: string): string => {
  const v = Deno.env.get(key)
  if (!v) throw new Error(`필수 환경변수 누락: ${key}`)
  return v
}

// 🔴 셋 다 requireEnv로 읽는다(코딩원칙 16). 2026-09-12까지 `!` 단언이었고, 그중
// ODCLOUD_API_KEY 하나가 **조용히 통과**했다 — 미설정이면 URL에 리터럴 `serviceKey=undefined`가
// 실려 나가고, 비-2xx를 받은 fetchAllPages가 console.error 후 break해서 0건을 수집한 뒤
// 응답이 `success: true, upserted: 0`이 된다. 성공으로 보고되는 실패라 아무도 모른다.
// 앞의 두 개는 createClient가 `supabaseUrl is required.` / `supabaseKey is required.`로
// 부팅에 throw하긴 했으나, 로그에 「필수 환경변수 누락: X」가 남지 않아 원인이 즉시 안 보였다.
const SUPABASE_URL = requireEnv('SUPABASE_URL')
const SUPABASE_SERVICE_KEY = requireEnv('SUPABASE_SERVICE_ROLE_KEY')
const API_KEY = requireEnv('ODCLOUD_API_KEY')
// 🔴 시크릿 게이트 — 값은 CRON_SECRET_V2 하나만 받는다.
// 2026-09-04 교체 완료. 이중 수용(구 CRON_SECRET 병행)은 cron 잡 3개가 신 값으로
// 도는 것을 확인한 뒤 걷어냈다 — 대시보드에서 구 값을 지우기 *전에* 걷어내야 한다.
// requireEnv가 필수 참조라 순서를 뒤집으면 EF가 부팅 즉시 throw하기 때문이다.
// 다음 교체 때도 같은 순서로 한다: 이중 수용 배포 → cron 전환·확인 → 단일 수용 배포 → 구 값 삭제.
const CRON_SECRET = requireEnv('CRON_SECRET_V2')

const matchCronSecret = (req: Request): boolean =>
  secretEquals(req.headers.get('x-cron-secret'), CRON_SECRET)

// 인증만 확인하고 즉시 반환한다(수집·외부 호출 없음). 시크릿에 관한 어떤 값도 담지 않는다.
// 미인증 요청은 이 지점에 도달하지 못하므로(401) 외부에 드러나는 정보가 없고,
// 주기가 긴 EF를 부작용 없이 검증할 유일한 수단이라 교체 후에도 남긴다.
const authcheckResponse = () => new Response(JSON.stringify({ mode: 'authcheck', ok: true }),
  { headers: { 'Content-Type': 'application/json' } })

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY)

// 🔴 예외 문자열에는 키 든 요청 URL이 그대로 실린다(Deno fetch 네트워크 오류 문구). 로그와 응답 —
// 응답은 pg_net 응답 표(net._http_response)에 남는다 — 에 싣기 전에 가린다(2026-10-18 · 우편함 「G8 확정 고침」).
const secretVariants = (v: string): string[] => {
  const out = new Set<string>([v])
  try { out.add(encodeURIComponent(v)) } catch { /* 무시 */ }
  try { out.add(decodeURIComponent(v)) } catch { /* 무시 */ }
  return [...out].filter(s => s.length >= 8)
}
const KNOWN_SECRETS = [...secretVariants(API_KEY), ...secretVariants(CRON_SECRET)]
const scrubSecrets = (text: string): string => {
  let out = text.replace(/(serviceKey|ServiceKey)=[^&\s"'<]*/g, '$1=***')
  for (const s of KNOWN_SECRETS) out = out.split(s).join('***')
  return out
}

// 5개 API 엔드포인트
const APIS = [
  { name: '영구임대', path: '/15084928/v1/uddi:c9e71f1d-583e-442f-be76-eabcf906de9d', updated: '2026-05-14' },
  { name: '행복주택', path: '/15084930/v1/uddi:3b58c31a-5326-42ea-86ff-c20f76a0f084', updated: '2026-05-14' },
  { name: '장기전세', path: '/15084929/v1/uddi:40e59900-e957-485b-84aa-b6b969c08eb0', updated: '2026-05-14' },
  { name: '50년임대', path: '/15084925/v1/uddi:8a83a554-025d-4d9d-9ead-974ceb24d356', updated: '2026-05-14' },
  { name: '국민임대', path: '/15084926/v1/uddi:bc7f22b9-b711-4a07-9de3-f0668c1d64c6', updated: '2026-05-13' },
]

const BASE_URL = 'https://api.odcloud.kr/api'
const SOURCE_UPDATED_AT = '2026-05-14' // 가장 최근 업데이트 날짜

async function fetchAllPages(path: string): Promise<any[]> {
  const results: any[] = []
  let page = 1
  const perPage = 1000

  while (true) {
    const url = `${BASE_URL}${path}?page=${page}&perPage=${perPage}&serviceKey=${API_KEY}`
    const res = await fetch(url)
    if (!res.ok) {
      console.error(`API 오류: ${path} page=${page} status=${res.status}`)
      break
    }
    const json = await res.json()
    const data = json.data ?? []
    results.push(...data)

    if (results.length >= json.totalCount) break
    page++
  }

  return results
}

// 🔵 2026-12-08(우편함 「코드·운영 — 12-08 다섯째」 4) — 변동 기록을 다시 잇는다.
//   그 전에는 이 함수가 정의만 있고 호출문이 0이었다(파일이 09-02 저장소에 들어올 때 이미 · rental_housing_history 406행이 전부 2026-06-29 8분 구간).
//   충돌 키(단지명,형명,source_updated_at)의 셋째가 상수라 매주 같은 행이 제자리에서 교체된다 — 그래서 「교체 전 값 대 새 값」 비교가 성립한다
//   (2026-09-12 조사 ⑭ⓒ: 상수를 동적으로 바꾸면 스냅샷마다 새 행이 쌓여 이 표가 필요 없어진다 — 둘은 대안이다. 이번엔 상수를 그대로 두고 이것을 살린다).
//   행마다 부르지 않는다 — 실행마다 그 source_updated_at 의 기존 행(id·키·감시 칸)을 한 번 읽어 두고(1000행씩), upsert 직전 배치마다 메모리에서 비교한다.
//   새 행(기존 없음)은 기록하지 않는다(stat_id 외래 키 · 비교할 앞 값 없음). 기록 실패는 로그만 — 수집은 그대로 간다.
const WATCH_FIELDS = ['임대보증금', '월임대료', '전환보증금', '세대수'] as const
type Existing = { id: number; 단지명: string; 형명: string } & Record<(typeof WATCH_FIELDS)[number], number | null>

async function loadExisting(): Promise<Map<string, Existing>> {
  const out = new Map<string, Existing>()
  for (let from = 0; from < 100000; from += 1000) {
    const { data, error } = await supabase.from('rental_housing_stats')
      .select('id,단지명,형명,' + WATCH_FIELDS.join(','))
      .eq('source_updated_at', SOURCE_UPDATED_AT)
      .order('id').range(from, from + 999)
    if (error) { console.error('기존 행 읽기 오류:', JSON.stringify(error)); break }
    for (const r of (data ?? []) as unknown as Existing[]) out.set(`${r.단지명}||${r.형명}`, r)
    if (!data || data.length < 1000) break
  }
  return out
}

async function detectAndRecordChanges(existing: Map<string, Existing>, payload: Record<string, unknown>[]): Promise<number> {
  const changes = []
  const now = new Date().toISOString()
  for (const incoming of payload) {
    const prev = existing.get(`${incoming['단지명']}||${incoming['형명']}`)
    if (!prev) continue
    for (const field of WATCH_FIELDS) {
      const oldVal = String(prev[field] ?? '')
      const newVal = String(incoming[field] ?? '')
      if (oldVal !== newVal) {
        changes.push({ stat_id: prev.id, 단지명: prev.단지명, 형명: prev.형명, field_name: field, old_value: oldVal, new_value: newVal, detected_at: now })
      }
    }
    // 같은 실행 안에서 같은 키가 다른 임대 종류로 또 오면(upsert 가 같은 행을 다시 덮는다) 방금 값과 비교하게 둔다.
    for (const field of WATCH_FIELDS) (prev as Record<string, unknown>)[field] = incoming[field] ?? null
  }
  for (let i = 0; i < changes.length; i += 500) {
    const { error } = await supabase.from('rental_housing_history').insert(changes.slice(i, i + 500))
    if (error) { console.error('history insert 오류:', JSON.stringify(error)); return i }
  }
  return changes.length
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,x-cron-secret',
  }})
  if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405 })
  if (!matchCronSecret(req)) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 })
  }
  if (new URL(req.url).searchParams.get('mode') === 'authcheck') return authcheckResponse()

  try {
    // body에서 target 읽기 (없으면 전체)
    let target: string | null = null
    try {
      const body = await req.json()
      target = body.target ?? null
    } catch {}

    const apisToRun = target
      ? APIS.filter(a => a.name === target)
      : APIS

    console.log(`실행 대상: ${apisToRun.map(a => a.name).join(', ')}`)

    let totalUpserted = 0
    let totalChanges = 0
    const existing = await loadExisting()
    console.log(`기존 행(${SOURCE_UPDATED_AT}): ${existing.size}건`)

    for (const api of apisToRun) {
      console.log(`수집 시작: ${api.name}`)
      const rows = await fetchAllPages(api.path)
      console.log(`${api.name} API 수집: ${rows.length}건`)

      // 같은 단지명+형명 중복 제거 (API 데이터 자체 중복 방어)
      const seen = new Set<string>()
      const dedupedRows = rows.filter(row => {
        const key = `${row['단지명']}||${row['형명']}`
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
      console.log(`${api.name} 중복 제거: ${rows.length}건 → ${dedupedRows.length}건`)

      const BATCH = 500
      for (let i = 0; i < dedupedRows.length; i += BATCH) {
        const batch = dedupedRows.slice(i, i + BATCH)
        const payload = batch.map(row => ({
          임대종류: api.name,
          광역시도: row['광역시도'] ?? '',
          시군구: row['시군구'] ?? '',
          도로명주소: row['도로명주소'] ?? '',
          단지명: row['단지명'] ?? '',
          형명: row['형명'] ?? '',
          세대수: row['세대수'] ?? null,
          주택유형: row['주택유형'] ?? '',
          임대사업자: row['임대사업자'] ?? '',
          준공일자: row['준공일자'] ?? '',
          건물형태: row['건물형태'] ?? '',
          난방방식: row['난방방식'] ?? '',
          공급면적_전용: row['공급면적(전용)'] ?? '',
          공급면적_공용: row['공급면적(공용)'] ?? '',
          임대보증금: row['임대보증금'] ?? null,
          월임대료: row['월임대료'] ?? null,
          전환보증금: row['전환보증금'] ?? null,
          source_updated_at: SOURCE_UPDATED_AT,
          collected_at: new Date().toISOString(),
        }))

        totalChanges += await detectAndRecordChanges(existing, payload)

        const { error } = await supabase
          .from('rental_housing_stats')
          .upsert(payload, {
            onConflict: '단지명,형명,source_updated_at',
            ignoreDuplicates: false
          })

        if (error) {
          console.error(`upsert 오류:`, JSON.stringify(error))
        } else {
          totalUpserted += batch.length
        }
      }
      console.log(`${api.name} 완료: ${dedupedRows.length}건`)
    }

    return new Response(JSON.stringify({
      success: true,
      target: target ?? 'ALL',
      upserted: totalUpserted,
      changes: totalChanges,
      message: `수집 완료: ${totalUpserted}건 upsert · 변동 ${totalChanges}칸`
    }), { headers: { 'Content-Type': 'application/json' } })

  } catch (e) {
    console.error('오류:', scrubSecrets(String(e)))
    return new Response(JSON.stringify({
      success: false,
      error: scrubSecrets(String(e))
    }), { status: 500, headers: { 'Content-Type': 'application/json' } })
  }
})
