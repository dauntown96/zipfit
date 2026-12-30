// 로컬 렌더용 목록 RPC 대역 — 운영 get_announcements_deduped 를 렌더마다 부르지 않게 한다(2026-10-17 · 우편함 「코드·운영 — 목록 RPC 가볍게 …」 3).
//
// 왜: 2026-10-17 24시간 목록 RPC 자동 브라우저 호출 205건 중 133건이 세션의 로컬 렌더(127.0.0.1:8201·8202)였고 그중 4건이 3초 한도 500이었다.
//   목록 함수는 CPU 에 묶여(동시 4 → 각 1초) 렌더가 몰리면 사람 호출이 함께 느려진다.
// 🔵 2026-10-21(우편함 「코드·운영 — 가리킴 고침·대역 캐시」 ②) — 인자 있는 호출(p_region · p_type · p_status)도 인자별로 캐시한다.
//   지역·유형 칩을 누르는 렌더가 인자마다 운영으로 갔다. 이제 인자 조합마다 첫 호출만 운영으로 가고 30분 안의 같은 인자는 캐시로 돌려준다.
// 규칙(CLAUDE.md 원칙 26): 대역은 fetch/RPC 응답까지만 — 응답은 **운영 anon 응답 그대로**(첫 호출의 요청을 그대로 보내 받은 바이트를 캐시 파일에 둔다) · 화면 매핑은 배포 코드 그대로 거친다.
// 🔴 운영 화면 자체를 재는 것(health-screen · 배포본 실사용 점검)은 이것을 쓰지 않는다 — 그건 측정이다.
//
// 🔴 이용 기록(usage_events) 송신도 여기서 받아 끝낸다(운영 기록에 쓰지 않는다 · 2026-10-20).
// 쓰는 법(Playwright):
//   import { stubListRpc } from '/home/user/zipfit/scripts/render-list-stub.mjs'
//   const info = await stubListRpc(page)          // page.goto 전에 — 목록 POST 를 인자별 캐시로 돌려준다
//   stubListRpc(page, { mutate: (buf, key) => buf })   // 선택 — 돌려주기 직전 응답 바이트를 바꾼다(퍼즈 점검 · 캐시 파일은 깨끗한 원본 그대로)
//   console.log(info)                              // { dir, maxAgeMin, upstream, hits, keys: { '<인자>': { file, fetched, ageMin, bytes, hits } } } — 렌더가 진행되며 채워진다
// 🔵 2026-12-29(우편함 「1229 코드·운영 2」 일 2 · 안 A) — 목록 말고 **다른 공개 읽기도** 받아 둔 응답을 쓴다(기본 켬).
//   왜: 렌더 한 바퀴(첫 화면 → 공고 목록 → 카드 2장)의 요청 가운데 목록은 1~2건뿐이고 나머지 수십 건이 바퀴마다 운영으로 갔다 —
//     30분 자동 브라우저 요청이 1만을 넘으면 DB 가용 메모리가 바닥(중앙 347MB)이었다(12-23~28 실측).
//   무엇을: GET /rest/v1/<표> · POST|GET /rest/v1/rpc/get_* · **anon 으로 부른 것만**(Authorization = apikey). 로그인 요청 · 쓰기 · EF 는 손대지 않는다.
//     개인 표(READ_NEVER)는 anon 이어도 받아 두지 않는다. 200 · 206 만 받아 둔다(실패는 그대로 화면에).
//   🔴 좌표(lat · lng · ent_x)가 든 응답은 파일로 쓰지 않는다 — 그 프로세스 메모리에만(CLAUDE.md juso 좌표 규칙).
//   낡음: maxAgeMin(30분) 지나면 다시 받는다 · 받은 시각은 info.reads.oldest/newest · 한 줄 요약은 stubSummary(info) — 렌더 결과에 함께 찍는다.
//   운영 값 그대로 보기: ZIPFIT_RENDER_LIVE=1(목록까지 전부 운영) · ZIPFIT_RENDER_READS=0 또는 옵션 reads:false(목록만 대역) · maxAgeMin:0(이번에 다시 받음).
//     DB 에 쓴 직후 그 값을 화면에서 볼 때는 ZIPFIT_RENDER_LIVE=1 로 연다.
//   🔴 정기 화면 점검(screen-check · health-screen.yml 의 페르소나 여정)은 reads 끔 — 곁 표는 지금처럼 운영 값을 잰다. 곁 표를 제 route 로 바꾸는 도구(screen-fuzz)도 reads:false
//     (나중에 건 route 가 먼저 받아 그 route 를 가린다).
// 인자 키: 요청 본문 JSON 에서 null 값을 빼고 키를 정렬한 것 — 인자 없음 · {} · 전부 null 은 같은 키 '{}'(화면 zfRpcArgs 와 같은 거름).
// 캐시 자리: 옵션 dir → 환경변수 ZIPFIT_RENDER_CACHE_DIR → 이 세션 scratchpad(/tmp/claude-*/…/<CLAUDE_CODE_SESSION_ID>/scratchpad) → os.tmpdir().
//   파일은 인자 키마다 하나(list-rpc-<md5 앞 12>.json) · 30분 지나면 그 인자의 첫 호출이 한 번 다시 받는다(옵션 maxAgeMin).
// 운영이 200 이 아니면 캐시하지 않고 그 응답을 그대로 화면에 넘긴다(화면의 재시도·실패 처리가 실물대로 돈다).
// 봉합(원칙 26): 캐시는 받은 바이트 그대로라 손으로 옮겨 적은 것이 아니다 — 회신에는 「목록 RPC = 운영 anon 응답 캐시(받은 시각 …)」라고 적는다.

import { readFileSync, writeFileSync, renameSync, statSync, existsSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'

const RPC = '/rest/v1/rpc/get_announcements_deduped'

// 이 세션 scratchpad — 하네스가 /tmp/claude-<uid>/<작업 경로 꼴>/<세션 id>/scratchpad 에 만든다. 못 찾으면 null.
function sessionScratchpad() {
  const sid = process.env.CLAUDE_CODE_SESSION_ID
  if (!sid) return null
  try {
    for (const a of readdirSync('/tmp').filter(n => n.startsWith('claude-'))) {
      for (const b of readdirSync(join('/tmp', a))) {
        const p = join('/tmp', a, b, sid, 'scratchpad')
        if (existsSync(p)) return p
      }
    }
  } catch { /* 없으면 아래 기본값 */ }
  return null
}

// 요청 본문 → 인자 키. JSON 이 아니면 null(캐시하지 않고 그대로 보낸다).
export function argKey(body) {
  if (!body) return '{}'
  let o
  try { o = JSON.parse(body) } catch { return null }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null
  const kept = Object.keys(o).filter(k => o[k] != null).sort()
  return JSON.stringify(Object.fromEntries(kept.map(k => [k, o[k]])))
}

// 캐시 파일 자리 — 인자 키(offset 꼬리 포함)마다 하나.
export const listCacheFile = (dir, key) => join(dir, `list-rpc-${createHash('md5').update(key).digest('hex').slice(0, 12)}.json`)
// 요청 → 캐시 키(인자 키 + offset 꼬리) · 캐시하지 않는 요청(POST 아님 · 본문이 JSON 아님)은 null.
export function listKeyOf(req) {
  let key = req.method() === 'POST' ? argKey(req.postData()) : null
  if (key == null) return null
  const q = new URL(req.url()).searchParams, off = q.get('offset'), or = q.get('or')
  // 🔵 2026-12-29 — 첫 화면은 열린 공고 먼저(?or=) 받는다. 전량과 같은 키로 담으면 뒤의 전량 요청이 덜 든 목록을 받는다.
  return key + (or ? ` or=${or}` : '') + (off ? ` offset=${off}` : '')
}
// 🔵 2026-11-22(우편함 「표시층 — 화면 점검 가볍게」 1) — 운영에서 이미 받은 응답을 캐시에 심는다(화면 점검의 측정용 첫 열기가 받은 목록을
//    같은 실행의 다른 문맥이 다시 받지 않게). 받은 바이트 그대로 — 손으로 옮기지 않는다.
export function seedListCache(dir, key, body) {
  mkdirSync(dir, { recursive: true })
  const file = listCacheFile(dir, key)
  writeFileSync(file + '.part', body)
  renameSync(file + '.part', file)
  return file
}

// ── 다른 공개 읽기 대역(2026-12-29) ──
const READ_RE = /\/rest\/v1\/(rpc\/get_[a-z0-9_]+|[a-z0-9_]+)$/
const READ_NEVER = new Set(['usage_events', 'user_feedback', 'user_profiles', 'saved_announcements', 'rpc/get_announcements_deduped'])
const COORD_RE = /"(lat|lng|ent_x|ent_y)"\s*:\s*"?-?\d/
const COORD_SRC = new Set(['complex_geo', 'complex_lh_coords', 'rpc/get_map_complex_points'])   // 좌표를 주는 자리 — 칸 별칭과 상관없이 메모리에만
const KEY_HEADERS = ['accept', 'accept-profile', 'content-profile', 'prefer', 'range', 'range-unit']
const KEEP_HEADERS = ['content-type', 'content-range', 'access-control-expose-headers']

// 요청 → { key, name } · 받아 두지 않을 요청(쓰기 · 로그인 · 개인 표 · get_ 밖 함수)은 null.
export function readKeyOf(method, url, headers = {}, body = null) {
  const u = new URL(url)
  const m = READ_RE.exec(u.pathname)
  if (!m || READ_NEVER.has(m[1])) return null
  if (method !== 'GET' && !(method === 'POST' && m[1].startsWith('rpc/'))) return null
  const apikey = headers.apikey, auth = headers.authorization
  if (!apikey || (auth && auth !== `Bearer ${apikey}`)) return null   // 로그인 토큰이면 그 사람의 응답이다 — 받아 두지 않는다
  let arg = ''
  if (method === 'POST') { arg = argKey(body); if (arg == null) return null }
  return { name: m[1], key: [method, u.host + u.pathname + u.search, arg, ...KEY_HEADERS.map(h => `${h}=${headers[h] || ''}`)].join('\n') }
}
// 🔵 2026-12-30(우편함 「1230 코드·운영 7」 일 1 · 「코드·운영 3」 안 나) — 가 있는 요청의 약속은 **프로세스에서 하나**를 함께 본다.
//    종전에는 화면(page)마다 따로라 여러 화면을 한꺼번에 열면 같은 목록 요청이 화면 수만큼 운영으로 갔다(12-30 10:53:53 목록 16건이 1초 안에 → 500 34건).
//    나눠 쓰는 것은 200·206 뿐이다. 실패면 기다리던 쪽들이 다시 줄을 서서 **한 쪽만** 다시 보낸다(한꺼번에 몰리지 않게).
//    열쇠에 캐시 폴더를 붙인다(폴더가 다르면 다른 대역). 프로세스가 다르면 나누지 못한다 — 받아 둔 파일로만 이어진다.
const listInflight = new Map(), readInflight = new Map()
const readMem = new Map()   // 좌표가 든 응답 — 파일로 쓰지 않는다(이 프로세스 안에서만)
const hhmm = t => new Date(t + 9 * 3600e3).toISOString().slice(11, 16)

// 결과에 붙일 한 줄 — 무엇이 운영에서 오고 무엇이 받아 둔 것인지 · 받은 시각.
export function stubSummary(info) {
  if (info.live) return '대역 끔(ZIPFIT_RENDER_LIVE) — 전부 운영 값'
  const r = info.reads
  const list = `목록 운영 ${info.upstream} · 받아 둔 것 ${info.hits}`
  if (!r) return `${list} · 다른 읽기는 운영 값`
  return `${list} · 다른 읽기 운영 ${r.upstream} · 받아 둔 것 ${r.hits}${r.oldest ? ` · 받은 시각 ${hhmm(r.oldest)}~${hhmm(r.newest)} KST(${info.maxAgeMin}분 지나면 다시 받음)` : ''}`
}

async function stubReads(page, info) {
  const dir = join(info.dir, 'zf-read-cache')
  mkdirSync(dir, { recursive: true })
  for (const f of readdirSync(dir)) {   // 두 시간 넘은 것은 치운다(이 폴더는 이 도구만 쓴다)
    try { if (/^r-[0-9a-f]{16}\.json/.test(f) && Date.now() - statSync(join(dir, f)).mtimeMs > 2 * 3600e3) unlinkSync(join(dir, f)) } catch { /* 다른 렌더가 먼저 치움 */ }
  }
  const reads = info.reads = { upstream: 0, hits: 0, oldest: null, newest: null, kinds: {}, errors: [] }
  const inflight = readInflight
  const fresh = e => e && Date.now() - e.at < info.maxAgeMin * 60000
  const fileOf = key => join(dir, `r-${createHash('md5').update(key).digest('hex').slice(0, 16)}.json`)
  const cached = key => {
    let e = readMem.get(key)
    const file = fileOf(key)
    if (!fresh(e) && existsSync(file)) { try { e = JSON.parse(readFileSync(file, 'utf-8')) } catch { e = null } }
    return fresh(e) ? e : null
  }
  // 처음 보는 요청은 화면이 보낸 그대로 운영으로 가고(route.continue), 브라우저가 받은 응답을 옆에서 담는다.
  //   route.fetch 를 쓰지 않는 까닭: 공고 id 를 길게 늘어놓은 주소는 응답 머리가 Node 한도(16KB)를 넘어 「Header overflow」로 실패했다(2026-12-29 실측 — 카드의 「누가」 줄이 비었다).
  const capture = async (key, name, req) => {
    const res = await req.response()
    if (!res || (res.status() !== 200 && res.status() !== 206)) return null
    const all = await res.allHeaders()
    const e = { at: Date.now(), status: res.status(), headers: Object.fromEntries(KEEP_HEADERS.filter(h => all[h]).map(h => [h, all[h]])), body: (await res.body()).toString('utf-8') }
    if (COORD_SRC.has(name) || COORD_RE.test(e.body)) readMem.set(key, e)
    else { const file = fileOf(key), part = `${file}.${process.pid}.part`; writeFileSync(part, JSON.stringify(e)); renameSync(part, file) }
    return e
  }
  await page.route(/\/rest\/v1\//, async route => {
    const req = route.request()
    const k = readKeyOf(req.method(), req.url(), req.headers(), req.postData())
    if (!k) return route.fallback()
    const kind = reads.kinds[k.name] || (reads.kinds[k.name] = { upstream: 0, hits: 0 })
    const fk = `${dir}\n${k.key}`
    let e = cached(k.key)
    while (!e && inflight.has(fk)) e = await inflight.get(fk) || cached(k.key)   // 같은 요청이 이미 가 있으면(다른 화면 것도) 그 응답을 기다린다 · 실패(null)면 다시 줄을 선다
    if (e) {
      reads.hits++; kind.hits++
      reads.oldest = Math.min(reads.oldest ?? e.at, e.at); reads.newest = Math.max(reads.newest ?? e.at, e.at)
      return route.fulfill({ status: e.status, headers: e.headers, body: e.body }).catch(() => {})   // 쪽이 먼저 닫혔으면 그만
    }
    reads.upstream++; kind.upstream++
    const p = capture(k.key, k.name, req).catch(err => { reads.errors.push(`${k.name}: ${String(err?.message || err).split('\n')[0].slice(0, 140)}`); return null }).finally(() => inflight.delete(fk))
    inflight.set(fk, p)
    p.then(got => {
      if (got) { reads.oldest = Math.min(reads.oldest ?? got.at, got.at); reads.newest = Math.max(reads.newest ?? got.at, got.at) }
    })
    await route.continue().catch(() => {})
  })
}

// page 자리에 BrowserContext 를 줘도 된다(같은 route 꼴 — 그 문맥의 모든 쪽에 걸린다).
export async function stubListRpc(page, { dir, maxAgeMin = 30, mutate = null, reads = process.env.ZIPFIT_RENDER_READS !== '0' } = {}) {
  dir = dir || process.env.ZIPFIT_RENDER_CACHE_DIR || sessionScratchpad() || tmpdir()
  mkdirSync(dir, { recursive: true })
  const info = { dir, maxAgeMin, upstream: 0, hits: 0, keys: {} }

  const load = async (key, route) => {
    const file = listCacheFile(dir, key)
    const k = info.keys[key] || (info.keys[key] = { file, fetched: false, ageMin: null, bytes: 0, hits: 0 })
    const ageMin = existsSync(file) ? (Date.now() - statSync(file).mtimeMs) / 60000 : Infinity
    if (ageMin <= maxAgeMin) {
      k.ageMin = Math.round(ageMin)
      return { status: 200, body: readFileSync(file), cached: true }
    }
    // 첫 호출: 화면이 보낸 요청 그대로(같은 anon 헤더 · 같은 본문) 운영으로 — 브라우저 문맥의 망(프록시)을 그대로 쓴다.
    info.upstream++
    const res = await route.fetch({ timeout: 30000 })
    const body = await res.body()
    if (res.status() !== 200 && res.status() !== 206) return { status: res.status(), body, cached: false, headers: res.headers() }
    writeFileSync(file + '.part', body)
    renameSync(file + '.part', file)
    Object.assign(k, { fetched: true, ageMin: 0, bytes: body.length })
    return { status: 200, body, cached: false }
  }

  const live = process.env.ZIPFIT_RENDER_LIVE === '1'
  if (live) info.live = true
  // 다른 읽기를 먼저 건다 — 아래 이용 기록 · 의견 · 목록 route 가 나중이라 먼저 받는다.
  else if (reads) await stubReads(page, info)

  // 🔵 2026-10-20(우편함 「표시층 — S1 첫 묶음」 4 · 백로그 「이용 기록에서 운영·시험 세션을 가를 수 없다」 ③) — 로컬 렌더는 운영 이용 기록(usage_events)에
  //    쓰지 않는다(health-screen 과 같은 꼴 · keepalive 송신도 이 가로챔에 걸린다 — 실측 3/3). 2026-10-20 실측: 이 대역 없이 띄운 세션 렌더가
  //    10분 단위 10 · 27 · 19 세션으로 이용 기록에 남았다(ops 표지 0). 화면 동작은 그대로(송신은 fire-and-forget).
  await page.route(/\/rest\/v1\/usage_events(\?|$)/, r => r.fulfill({ status: 201, body: '' }))
  // 🔵 2026-10-26 — 의견 보내기(user_feedback · 처리방침 새 판)도 같다 — 로컬 렌더의 시험 의견이 운영 표에 남지 않게.
  //    보내는 길은 EF submit-feedback(같은 날 남용 막기) — 옛 REST 주소도 함께 받아 끝낸다.
  await page.route(/\/(rest\/v1\/user_feedback|functions\/v1\/submit-feedback)(\?|$)/, r => r.fulfill({ status: 201, contentType: 'application/json', body: '{"ok":true}' }))
  if (live) return info   // 운영 값 그대로 — 쓰기(이용 기록 · 의견) 막는 것만 남긴다
  await page.route(`**${RPC}*`, async route => {
    const req = route.request()
    // 🔵 2026-11-10 — 화면이 상한(1000행)에서 잘린 목록을 ?offset= 으로 이어 받는다(index.html zfListRpc). 쪽마다 따로 캐시한다(키에 offset 을 붙인다).
    const key = listKeyOf(req)
    if (key == null) return route.continue()
    const fk = `${dir}\n${key}`
    let r = null, shared = false
    while (!r) {
      const wait = listInflight.get(fk)
      if (wait) {   // 같은 목록이 이미 가 있다(다른 화면 것도) — 200 만 나눠 쓴다. 실패면 다시 줄을 서서 한 쪽만 새로 보낸다.
        const got = await wait.catch(() => null)
        if (got && got.status === 200) { r = got; shared = true }
        continue
      }
      const p = load(key, route).finally(() => listInflight.delete(fk))
      listInflight.set(fk, p)
      r = await p
    }
    // 실패는 캐시하지 않는다 — 보낸 쪽이 그대로 받는다(화면 재시도가 실물대로 돈다)
    if (r.status !== 200) return route.fulfill({ status: r.status, headers: r.headers, body: r.body })
    const k = info.keys[key] || (info.keys[key] = { file: listCacheFile(dir, key), fetched: false, ageMin: 0, bytes: 0, hits: 0 })
    if (shared || r.cached) { info.hits++; k.hits++ }
    k.bytes = r.body.length
    // 🔵 2026-11-19(우편함 「코드·운영 — 18장」 2) — 퍼즈 점검(scripts/screen-fuzz.mjs)이 응답을 오염시켜 돌려줄 자리 · 캐시 파일은 그대로(오염본을 남기지 않는다).
    await route.fulfill({ status: 200, contentType: 'application/json; charset=utf-8', body: mutate ? mutate(r.body, key) : r.body })
  })
  return info
}
