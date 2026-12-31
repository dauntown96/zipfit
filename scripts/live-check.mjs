// 배포본 확인 — 브라우저 하나 · 화면 하나로 차례차례 본다(2026-12-31 · 우편함 「1231 코드·운영 4」 1).
//
// 왜: 2026-12-31 09:56 KST 한 세션이 배포본 확인용 브라우저를 여럿 함께 띄워 7초 동안 목록 요청 500 이 9건 났고,
//   그때 돌던 화면 점검이 함께 실패했다(이슈 #1780). 배포본을 볼 때는 이것을 쓴다.
//
// 지키는 것
//   ① 이 컨테이너에서 한 번에 하나 — 먼저 도는 것이 있으면 기다린다(기본 10분 · 넘으면 멈춘다).
//      127.0.0.1 의 정한 포트를 잡는 것으로 가른다: 프로세스가 죽으면 커널이 푼다(남은 잠금 파일을 치울 일이 없다).
//      ⚠️ 다른 세션은 다른 컨테이너라 여기서 보이지 않는다.
//   ② 화면 점검(health-screen · PR 점검 포함)이 돌거나 기다리는 중이면 시작하지 않는다. 볼 때마다 다시 묻고, 도중에 시작됐으면 거기서 멈춘다.
//      물어보지 못하면(gh 실패) 도는지 알 수 없으므로 시작하지 않는다.
//   ③ 이용 기록 · 의견 · 프로필 저장 · 계정 삭제는 보내지 않는다. 나머지는 운영 그대로다(대역 없음 — 배포본을 보는 도구다).
//   가지 화면을 그려 볼 때는 이것이 아니라 render-kkokzip-route.mjs · render-list-stub.mjs 를 쓴다.
//
// 명령 줄:
//   node scripts/live-check.mjs --id <공고 id> [--id <id> …] [--width 390] [--dark] [--shot <폴더>] [--wait 600]
//   → 공고마다 한 줄(JSON) { id, opened, errors, http_5xx, shot } · --id 가 없으면 첫 화면 하나를 본다.
//   끝 코드: 0 다 봄 · 1 열리지 않은 것 · 콘솔 오류 · 5xx 가 있음 · 2 인자 잘못 · 3 화면 점검 때문에 안 봄 · 4 앞의 것이 안 끝남
// 다른 것을 볼 때(코드에서):
//   import { withLive } from '/home/user/zipfit/scripts/live-check.mjs'
//   await withLive(async ({ page, open }) => { await open('2015122300020357'); … page.evaluate(…) })   // open 을 차례로 부른다

import { execFile } from 'node:child_process'
import { createServer } from 'node:net'
import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = 'dauntown96/zipfit'
const PORT = 47831
const WRITE_FN = /\/functions\/v1\/(submit-feedback|save-user-profile|delete-account)(\?|$)/   // render-kkokzip-route.mjs 와 같은 셋
const BUSY = ['in_progress', 'queued', 'waiting', 'pending', 'requested']
const sleep = ms => new Promise(r => setTimeout(r, ms))

export class LiveStop extends Error {
  constructor(code, msg) { super(msg); this.code = code }
}

const ghJson = path => new Promise((ok, no) => execFile('gh', ['api', path], { timeout: 30000, maxBuffer: 1 << 26 },
  (e, out) => { if (e) return no(new Error(String(e.message).split('\n')[0].slice(0, 160))); try { ok(JSON.parse(out)) } catch (x) { no(x) } }))

// 최근 화면 점검 실행 가운데 안 끝난 것. get 은 시험에서 바꿔 끼운다.
export async function busyRuns(get = ghJson) {
  const j = await get(`repos/${REPO}/actions/workflows/health-screen.yml/runs?per_page=30`)
  if (!Array.isArray(j?.workflow_runs)) throw new Error('실행 목록이 없다')
  return j.workflow_runs.filter(r => BUSY.includes(r.status)).map(r => ({ id: r.id, event: r.event, status: r.status }))
}

export async function gate(get = ghJson) {
  let runs
  try { runs = await busyRuns(get) } catch (e) { throw new LiveStop(3, `화면 점검이 도는지 확인하지 못해 보지 않는다 — ${e.message}`) }
  if (runs.length) throw new LiveStop(3, `화면 점검이 도는 중이라 보지 않는다 — ${runs.map(r => `run ${r.id}(${r.event} · ${r.status})`).join(', ')}`)
}

// 자리 하나 — 잡으면 놓는 함수를 돌려준다.
export async function takeTurn({ waitS = 600, port = PORT, log = console.error, stepMs = 2000 } = {}) {
  const until = Date.now() + waitS * 1000
  for (let first = true; ; first = false) {
    const srv = createServer(c => c.destroy())
    const err = await new Promise(r => { srv.once('error', r); srv.listen({ port, host: '127.0.0.1', exclusive: true }, () => r(null)) })
    if (!err) { srv.unref(); return () => new Promise(r => srv.close(() => r())) }
    if (err.code !== 'EADDRINUSE') throw err
    if (Date.now() >= until) throw new LiveStop(4, `다른 배포본 확인이 ${waitS}초 안에 끝나지 않아 보지 않는다`)
    if (first) log('다른 배포본 확인이 도는 중 — 끝나기를 기다린다')
    await sleep(Math.min(stepMs, Math.max(1, until - Date.now())))
  }
}

async function chromiumOf() {
  try { return (await import('playwright')).chromium } catch { return (await import('node:module')).createRequire(import.meta.url)('playwright').chromium }
}

// 오류 글에서 주소의 물음표 뒤를 지운다 — 카카오 요청 주소에 좌표가 실린다(좌표는 로그에 남기지 않는다). 자르기보다 먼저 한다.
export const tidy = x => String(x).replace(/(https?:\/\/[^\s'"?]+)\?[^\s'"]*/g, '$1?…').slice(0, 160)

// 그 공고의 카드가 펼쳐졌나(화면 안에서 돈다). 카드 id 는 공고 id 를 바꿔 만든 것이라(SH_… 는 글자가 다르다) data-announcement-id 로 찾는다.
// 묶음 구성원 id 로 열면 화면이 대표 카드를 펴고 주소의 ?n= 을 대표로 고친다 — 그래서 지금 주소의 id 도 받는다. 없는 id 면 화면이 ?n= 을 걷으므로 거짓이다.
export function cardOpened(id) {
  const now = new URLSearchParams(location.search).get('n')
  return !!now && [...document.querySelectorAll('[data-announcement-id][data-card-id]')].some(el => {
    if (el.dataset.announcementId !== id && el.dataset.announcementId !== now) return false
    const det = document.getElementById(el.dataset.cardId)
    return !!det && det.style.display === 'block'
  })
}

export async function withLive(fn, { site = 'https://kkokzip.com/', width = 390, dark = false, waitS = 600, get = ghJson, port = PORT, launch } = {}) {
  const release = await takeTurn({ waitS, port })
  let browser
  try {
    await gate(get)      // 자리를 잡은 뒤에 묻는다 — 기다리는 동안 점검이 시작됐을 수 있다
    browser = await (launch || (async () => (await chromiumOf()).launch()))()
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: 'block', locale: 'ko-KR', timezoneId: 'Asia/Seoul', colorScheme: dark ? 'dark' : 'light' })
    await ctx.route(/\/rest\/v1\/usage_events(\?|$)/, r => r.fulfill({ status: 201, body: '' }))
    await ctx.route(WRITE_FN, r => r.fulfill({ status: 403, contentType: 'application/json', body: '{"error":"live_check_blocked"}' }))
    const page = await ctx.newPage()
    const seen = { errors: [], http_5xx: [] }
    page.on('pageerror', e => seen.errors.push(tidy(e)))
    page.on('console', m => { if (m.type() === 'error') seen.errors.push(tidy(m.text())) })
    page.on('response', r => { if (r.status() >= 500) seen.http_5xx.push(`${r.status()} ${new URL(r.url()).pathname}`) })
    let opens = 0
    // 공고 하나(또는 첫 화면)를 열고 그동안의 오류를 돌려준다.
    const open = async id => {
      if (opens++) await gate(get)
      seen.errors.length = seen.http_5xx.length = 0
      const u = new URL(site)
      if (id) u.searchParams.set('n', id)
      await page.goto(u.href, { waitUntil: 'domcontentloaded', timeout: 90000 })
      let opened = await page.waitForFunction(() => typeof noticeData !== 'undefined' && noticeData.length > 0, null, { timeout: 60000 }).then(() => true, () => false)
      if (opened && id) opened = await page.waitForFunction(cardOpened, id, { timeout: 60000 }).then(() => true, () => false)
      await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {})
      return { id: id || null, opened, errors: [...seen.errors], http_5xx: [...seen.http_5xx] }
    }
    return await fn({ page, open })
  } finally {
    if (browser) await browser.close().catch(() => {})
    await release()
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const o = { ids: [] }
  const argv = process.argv.slice(2)
  const need = i => { if (argv[i] == null || argv[i].startsWith('--')) { console.error(`${argv[i - 1]} 뒤에 값이 필요하다`); process.exit(2) } return argv[i] }
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i]
    if (k === '--dark') o.dark = true
    else if (k === '--id') { const v = need(++i); if (!/^[\w가-힣.-]+$/.test(v)) { console.error('--id 는 공고 id 하나다'); process.exit(2) } o.ids.push(v) }
    else if (k === '--shot') o.shot = resolve(need(++i))
    else if (k === '--width' || k === '--wait') { const v = Number(need(++i)); if (!(v >= 0)) { console.error(`${k} 는 수다`); process.exit(2) } o[k.slice(2)] = v }
    else { console.error(`모르는 인자 ${k}`); process.exit(2) }
  }
  try {
    let bad = 0
    await withLive(async ({ page, open }) => {
      if (o.shot) mkdirSync(o.shot, { recursive: true })
      for (const id of o.ids.length ? o.ids : [null]) {
        const r = await open(id)
        if (o.shot) { r.shot = join(o.shot, `${id || 'first'}-${o.width || 390}${o.dark ? '-dark' : ''}.png`); await page.screenshot({ path: r.shot }) }
        if (!r.opened || r.errors.length || r.http_5xx.length) bad++
        console.log(JSON.stringify(r))
      }
    }, { width: o.width || 390, dark: !!o.dark, waitS: o.wait ?? 600 })
    process.exitCode = bad ? 1 : 0
  } catch (e) {
    console.error(e.message)
    process.exitCode = e instanceof LiveStop ? e.code : 1
  }
}
