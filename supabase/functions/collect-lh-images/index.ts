// LH 단지형 공고 「단지 관련 이미지 정보」 목록 수집 Edge Function (2026-10-02 신설 — 우편함 「코드 — 현장 줄에 요일·제외 조각 · LH 단지 이미지 목록을 DB 표로」 2)
//
// 무엇을 하나: LH 공고 페이지의 이미지 탭(평면도 · 단지조감도 · 단지배치도 · 동호배치도 · 위치도 · 카다로그 · 기타) **파일 목록(메타데이터)**을
//   announcement_complex_images 에 남긴다. 🔴 파일은 받지 않는다 · Drive 를 건드리지 않는다 · announcement_extras 를 쓰지 않는다
//   — 받기·연결은 분석 회차 몫이다(collect-lh-promo 와 같은 역할 나눔). 페이지 구조는 parse.ts 머리.
//
// ⚠️ collect-announcements · collect-lh-promo 와 합치지 말 것 — 두 함수의 시간 예산을 잠식하지 않는다.
//   이 일은 공고 한 건에 페이지 1회(약 180~330KB)뿐이라 목록 추가 호출이 없다.
//
// 대상: LH · 매입임대(「주거복지 - 매입임대」 — 홍보물 표가 맡는다) 밖 · 목록 숨김 아님 · 접수 마감일이 오늘(KST) 이후이거나 없음, 그중
//   ① 새 공고(announcement_complex_image_fetch 에 행 없음) ② 첨부가 바뀐 공고(announcement_attachment_history.seen_at > fetched_at)
//   ③ 지난 시도가 실패하고 6시간이 지난 공고. 한 런은 시간 예산 안에서 앞에서부터 처리하고 남은 것은 다음 런이 이어 받는다.
//
// 모드: collect(기본) · probe(DB 미기록 — ?id=<PAN_ID> 한 건의 파싱 결과를 돌려준다) · mapprobe(DB 미기록 — 지도 블록 글자 꼴 · 좌표 숫자 가림) · authcheck.
//   collect 에 ?id=<PAN_ID>(여러 개는 쉼표)를 주면 대상 조건을 건너뛰고 그 공고만 다시 수집한다(역전파·재시도용).

import { createClient } from 'jsr:@supabase/supabase-js@2.116.0'
import { parseComplexImages, parseMapTabs, type ComplexImage, type MapTab } from './parse.ts'
import { secretEquals } from '../_shared/secret-eq.ts'

const requireEnv = (key: string): string => {
  const v = Deno.env.get(key)
  if (!v) throw new Error(`필수 환경변수 누락: ${key}`)
  return v
}

const SUPABASE_URL              = requireEnv('SUPABASE_URL')
const SUPABASE_SERVICE_ROLE_KEY = requireEnv('SUPABASE_SERVICE_ROLE_KEY')
const CRON_SECRET               = requireEnv('CRON_SECRET_V2')

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

const UA = 'Mozilla/5.0 (compatible; ZipFitBot/1.0; +https://kkokzip.com)'
const EXCLUDED_HOUSING_TYPE = '주거복지 - 매입임대'
const PAGE_TIMEOUT_MS = 30000
const PAGE_DELAY_MS = 500          // 페이지 호출 사이 간격 — 동시 호출하지 않는다
const RUN_BUDGET_MS = 100000       // 새 공고를 시작하지 않는 문턱(150초 wall-clock 한도 안쪽)
const MAX_ANNOUNCEMENTS = 20       // 한 런 상한
const RUN_ERROR_LIMIT = 3          // 한 런에 페이지 오류가 이만큼 나면 런을 멈춘다
const RETRY_AFTER_MS = 6 * 3600 * 1000

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } })

const kstToday = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10)

type Target = { announcement_id: string; url: string | null }

async function pickTargets(forceIds: string[]): Promise<Target[]> {
  if (forceIds.length) {
    const { data, error } = await supabase.from('announcements')
      .select('announcement_id, url').eq('source', 'LH').in('announcement_id', forceIds)
    if (error) throw new Error(`대상 조회: ${error.message}`)
    return (data ?? []) as Target[]
  }
  const { data: anns, error } = await supabase.from('announcements')
    .select('announcement_id, url')
    .eq('source', 'LH').neq('housing_type', EXCLUDED_HOUSING_TYPE)
    .not('hidden_from_listing', 'is', true)
    .or(`apply_end.is.null,apply_end.gte.${kstToday()}`)
  if (error) throw new Error(`대상 조회: ${error.message}`)
  const ids = (anns ?? []).map(a => a.announcement_id as string)
  if (!ids.length) return []
  const { data: done, error: e2 } = await supabase.from('announcement_complex_image_fetch')
    .select('announcement_id, fetched_at, ok').in('announcement_id', ids)
  if (e2) throw new Error(`수집 이력 조회: ${e2.message}`)
  const { data: hist, error: e3 } = await supabase.from('announcement_attachment_history')
    .select('announcement_id, seen_at').in('announcement_id', ids)
  if (e3) throw new Error(`첨부 이력 조회: ${e3.message}`)
  const lastSeen = new Map<string, number>()
  for (const h of hist ?? []) {
    const t = Date.parse(h.seen_at as string)
    lastSeen.set(h.announcement_id as string, Math.max(lastSeen.get(h.announcement_id as string) ?? 0, t))
  }
  const doneMap = new Map((done ?? []).map(d => [d.announcement_id as string, d]))
  const fresh: Target[] = [], changed: Target[] = [], retry: Target[] = []
  for (const a of (anns ?? []) as Target[]) {
    const d = doneMap.get(a.announcement_id)
    if (!d) { fresh.push(a); continue }
    const at = Date.parse(d.fetched_at as string)
    if ((lastSeen.get(a.announcement_id) ?? 0) > at) changed.push(a)
    else if (!d.ok && Date.now() - at > RETRY_AFTER_MS) retry.push(a)
  }
  const byId = (x: Target, y: Target) => x.announcement_id.localeCompare(y.announcement_id)
  return [...fresh.sort(byId), ...changed.sort(byId), ...retry.sort(byId)]
}

function pageUrlOf(t: Target): string {
  // 수집이 채운 url 을 쓰되 LH 공고 페이지가 아니면 panId 로 다시 만든다(유형 코드는 페이지가 panId 로 찾는다).
  try {
    const u = new URL(t.url ?? '')
    if (u.hostname === 'apply.lh.or.kr' && u.pathname.endsWith('/selectWrtancInfo.do')) return u.toString()
  } catch { /* 아래로 */ }
  return `https://apply.lh.or.kr/lhapply/apply/wt/wrtanc/selectWrtancInfo.do?panId=${encodeURIComponent(t.announcement_id)}&ccrCnntSysDsCd=03&uppAisTpCd=06&mi=1026`
}

type OneResult = { files: ComplexImage[]; mapTabs: MapTab[]; pageStatus: number; pageBytes: number }

async function fetchOne(t: Target): Promise<OneResult> {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), PAGE_TIMEOUT_MS)
  let html = '', pageStatus = 0
  try {
    const res = await fetch(pageUrlOf(t), { headers: { 'User-Agent': UA }, signal: ctl.signal })
    pageStatus = res.status
    html = await res.text()
  } finally {
    clearTimeout(timer)
  }
  if (pageStatus !== 200) throw new Error(`페이지 HTTP ${pageStatus}`)
  const r = parseComplexImages(html)
  if (!r.pageOk) throw new Error('공고 페이지 꼴이 아니다')
  // 🔴 이미지 영역이 있는데 평면도 스크립트 줄이 없으면 페이지 꼴이 바뀐 것이다 — 「0장」으로 쓰지 않고 실패로 남긴다(2026-10-02 대상 38쪽 전부 이 줄이 있었다).
  // 🔵 2026-10-12 — 영역 표지가 하나도 없고 이 공고의 panId 가 실린 공고 페이지면 「이미지 영역 없음」(전세임대 등) — 0장 성공으로 쓴다.
  if (!r.floorplanLine) {
    if (r.imageArea) throw new Error('wrtancFloorplan 줄이 없다 — 페이지 꼴 바뀜')
    if (!html.includes(t.announcement_id)) throw new Error('이미지 영역도 이 공고 panId 도 없다 — 페이지 꼴 바뀜')
  }
  return { files: r.files, mapTabs: parseMapTabs(html), pageStatus, pageBytes: html.length }
}

async function saveOne(aid: string, r: OneResult, runAt: string, ms: number) {
  const rows = r.files.map(f => ({ ...f, announcement_id: aid, fetched_at: runAt }))
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await supabase.from('announcement_complex_images')
      .upsert(rows.slice(i, i + 200), { onConflict: 'announcement_id,sbd_lgo_no,file_sn' })
    if (error) throw new Error(`목록 저장: ${error.message}`)
  }
  // 이번 목록에 없는 옛 행을 걷는다(첨부가 바뀐 공고 — 이미지가 빠진 경우).
  const { error: delErr } = await supabase.from('announcement_complex_images')
    .delete().eq('announcement_id', aid).lt('fetched_at', runAt)
  if (delErr) throw new Error(`옛 목록 정리: ${delErr.message}`)
  const { error } = await supabase.from('announcement_complex_image_fetch').upsert({
    announcement_id: aid, fetched_at: runAt, ok: true,
    floorplans: rows.filter(f => f.tab === '평면도').length,
    images: rows.filter(f => f.tab === '이미지').length,
    files_listed: rows.length, duration_ms: ms, error: null,
  }, { onConflict: 'announcement_id' })
  if (error) throw new Error(`수집 이력 저장: ${error.message}`)
  // 🔵 2026-11-11(우편함 「코드·운영 — 단지 키 2차 …」 2) — 받은 단지 코드(sbd_lgo_no)를 단지 키에 잇는다(공고 하나에 코드 하나 ∧ 도로명 키 하나일 때만 —
  //    규칙은 DB 함수 complex_link_announcements 한 곳). 🔴 실패해도 수집 결과는 그대로다(던지지 않는다 · 콘솔 로그만).
  try {
    const { data, error: linkErr } = await supabase.rpc('complex_link_announcements', { p_ids: [aid] })
    if (linkErr) console.warn(`[images] 단지 잇기 실패 ${aid}: ${linkErr.message}`)
    else if (data && ((data as Record<string, number>).code || (data as Record<string, number>).link)) console.log(`[images] 단지 잇기 ${aid} ${JSON.stringify(data)}`)
  } catch (e) { console.warn(`[images] 단지 잇기 예외 ${aid}: ${e instanceof Error ? e.message : e}`) }
  // 🔵 2026-12-08(우편함 「코드·운영 — 12-08 여덟째」 ①) — 「단지 관련 위치 정보」 탭 좌표를 complex_lh_coords 에 남기고 단지에 짝짓는다
  //    (단지 번호 → 도로명 키 → 같은 공고 세대 주소 · 이름 짝 0 · juso 좌표가 없는 단지만 complex_geo source lh_page 핀 — 규칙은 DB 함수 한 곳).
  //    단지 잇기 뒤에 부른다(잇기가 단지를 새로 세울 수 있다). 🔴 실패해도 수집 결과는 그대로(던지지 않는다) · 로그에 좌표 값 0(개수만).
  if (r.mapTabs.length) {
    try {
      const { data, error: geoErr } = await supabase.rpc('complex_lh_coords_put', { p_aid: aid, p_tabs: r.mapTabs })
      if (geoErr) console.warn(`[images] 탭 좌표 실패 ${aid}: ${geoErr.message}`)
      else return data
    } catch (e) { console.warn(`[images] 탭 좌표 예외 ${aid}: ${e instanceof Error ? e.message : e}`) }
  }
  return null
}

async function saveFail(aid: string, msg: string, ms: number) {
  // 🔴 실패면 목록 행은 건드리지 않는다(옛 목록 유지). 이력에만 남기고 6시간 뒤 다시 시도한다.
  await supabase.from('announcement_complex_image_fetch').upsert({
    announcement_id: aid, fetched_at: new Date().toISOString(), ok: false,
    duration_ms: ms, error: msg.slice(0, 500),
  }, { onConflict: 'announcement_id' })
}

async function collect(forceIds: string[]) {
  const startedAt = Date.now()
  const targets = await pickTargets(forceIds)
  let errorCount = 0
  let stoppedBy: string | null = null
  const done: Record<string, unknown>[] = []
  for (const t of targets.slice(0, MAX_ANNOUNCEMENTS)) {
    if (Date.now() - startedAt >= RUN_BUDGET_MS) { stoppedBy = 'budget'; break }
    if (done.length) await sleep(PAGE_DELAY_MS)
    const t0 = Date.now()
    try {
      const r = await fetchOne(t)
      const ms = Date.now() - t0
      const coords = await saveOne(t.announcement_id, r, new Date().toISOString(), ms)
      done.push({ id: t.announcement_id, ok: true, files: r.files.length, map_tabs: r.mapTabs.length, coords, ms })
    } catch (e) {
      const ms = Date.now() - t0
      await saveFail(t.announcement_id, String(e), ms)
      done.push({ id: t.announcement_id, ok: false, error: String(e).slice(0, 200) })
      if (++errorCount >= RUN_ERROR_LIMIT) { stoppedBy = 'page_errors'; break }
    }
  }
  return { targets: targets.length, processed: done.length, stopped_by: stoppedBy, errors: errorCount, duration_ms: Date.now() - startedAt, done }
}

async function probe(id: string) {
  // 🔵 2026-12-08 — 수집이 채운 url(유형 코드 포함)로 연다(panId 만으로는 2.5KB 빈 꼴 — mapProbe 와 같다).
  const { data: a } = await supabase.from('announcements').select('url').eq('source', 'LH').eq('announcement_id', id).maybeSingle()
  const r = await fetchOne({ announcement_id: id, url: (a?.url as string | undefined) ?? null })
  return {
    id, page_status: r.pageStatus, page_bytes: r.pageBytes, files: r.files.length,
    floorplans: r.files.filter(f => f.tab === '평면도').length, sample: r.files.slice(0, 5),
    // 탭 좌표는 값 대신 있음 여부만(좌표 값 출력 0)
    map_tabs: r.mapTabs.map(m => ({ tab_no: m.tab_no, tab_name: m.tab_name, sbd_lgo_no: m.sbd_lgo_no, page_address: m.page_address, has_xy: m.lat != null })),
  }
}

// 🔵 2026-12-08(우편함 「코드·운영 — 12-08 여덟째」 ① 0장) — 지도 블록 꼴 보기(DB 미기록 · 읽기만). 「단지 관련 위치 정보」의 탭별 좌표 변수·단지 번호·소재지가
//    어떤 글자 꼴로 실렸는지 앞뒤 글자를 돌려준다. 🔴 좌표처럼 보이는 숫자(정수 2~3자리 + 소수 4자리 이상)는 「##.#」으로 가려 돌려준다(값 출력 0).
const MAP_PROBE_RE = /lat_\d+|lng_\d+|sbdLgoNo|tagA\d+|wrtancSbdTab|소재지|단지 관련 위치/g
const maskCoord = (s: string) => s.replace(/\d{2,3}\.\d{4,}/g, '##.#')
async function mapProbe(id: string) {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), PAGE_TIMEOUT_MS)
  let html = '', status = 0
  try {
    // 수집과 같은 주소(announcements.url — aisTpCd 가 실려 있어야 건설형 본문이 온다 · 없으면 panId 로 만든 주소)
    const { data } = await supabase.from('announcements').select('url').eq('source', 'LH').eq('announcement_id', id).maybeSingle()
    const res = await fetch(pageUrlOf({ announcement_id: id, url: (data?.url as string | undefined) ?? null }), { headers: { 'User-Agent': UA }, signal: ctl.signal })
    status = res.status; html = await res.text()
  } finally { clearTimeout(timer) }
  const hits: { at: number; key: string; ctx: string }[] = []
  let last = -400
  for (const m of html.matchAll(MAP_PROBE_RE)) {
    const at = m.index ?? 0
    if (at - last < 160) continue
    last = at
    hits.push({ at, key: m[0], ctx: maskCoord(html.slice(Math.max(0, at - 160), at + 200)) })
    if (hits.length >= 80) break
  }
  return { id, page_status: status, page_bytes: html.length, hits }
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  if (!secretEquals(req.headers.get('x-cron-secret'), CRON_SECRET)) return json({ error: 'Unauthorized' }, 401)
  const params = new URL(req.url).searchParams
  const mode = params.get('mode') ?? 'collect'
  if (mode === 'authcheck') return json({ mode, ok: true })
  const ids = (params.get('id') ?? '').split(',').map(s => s.trim()).filter(s => /^\d{10,20}$/.test(s))
  try {
    if (mode === 'probe') {
      if (ids.length !== 1) return json({ error: 'probe 는 ?id= 하나' }, 400)
      return json({ mode, ...(await probe(ids[0])) })
    }
    if (mode === 'mapprobe') {
      if (ids.length !== 1) return json({ error: 'mapprobe 는 ?id= 하나' }, 400)
      return json({ mode, ...(await mapProbe(ids[0])) })
    }
    if (mode === 'collect') return json({ mode, ...(await collect(ids)) })
    return json({ error: `미구현 mode: ${mode}` }, 400)
  } catch (e) {
    return json({ mode, error: String(e) }, 500)
  }
})
