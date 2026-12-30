// render-list-stub.mjs 「다른 공개 읽기」 대역 시험(2026-12-29 · 우편함 「1229 코드·운영 2」 일 2) — 망·브라우저 0(가짜 page).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readKeyOf, stubListRpc, stubSummary } from './render-list-stub.mjs'

const B = 'https://x.supabase.co/rest/v1/'
const H = { apikey: 'A', authorization: 'Bearer A' }

test('공개 읽기만 키가 선다', () => {
  assert.equal(readKeyOf('GET', B + 'housing_units?select=id', H).name, 'housing_units')
  assert.equal(readKeyOf('POST', B + 'rpc/get_announcement_sites', H, '{"b":1,"a":2}').key, readKeyOf('POST', B + 'rpc/get_announcement_sites', H, '{"a":2,"b":1}').key)
  assert.notEqual(readKeyOf('GET', B + 'housing_units?select=id', H).key, readKeyOf('GET', B + 'housing_units?select=id', { ...H, range: '1000-1999' }).key)
})
test('로그인 · 쓰기 · 개인 표 · get_ 밖 함수 · EF 는 null', () => {
  assert.equal(readKeyOf('GET', B + 'housing_units?select=id', { apikey: 'A', authorization: 'Bearer 사용자' }), null)
  assert.equal(readKeyOf('GET', B + 'housing_units?select=id', {}), null)
  for (const m of ['POST', 'PATCH', 'DELETE']) assert.equal(readKeyOf(m, B + 'housing_units', H, '{}'), null)
  for (const t of ['usage_events', 'saved_announcements', 'user_profiles', 'user_feedback']) assert.equal(readKeyOf('GET', B + t, H), null)
  assert.equal(readKeyOf('POST', B + 'rpc/set_something', H, '{}'), null)
  assert.equal(readKeyOf('GET', 'https://x.supabase.co/functions/v1/save-user-profile', H), null)
})

// 가짜 page: 나중에 건 route 가 먼저 받는다(Playwright 와 같음). 운영 = up(url) 이 돌려주는 것.
function fakePage(up) {
  const routes = [], sent = []
  const send = async (url, { method = 'GET', headers = H, body = null } = {}) => {
    let out = null
    const real = async () => { sent.push(url); out = up(url); return out }
    const request = { method: () => method, url: () => url, headers: () => headers, postData: () => body,
      response: async () => { while (!out) await new Promise(r => setTimeout(r, 1)); return { status: () => out.status, allHeaders: async () => out.headers || {}, body: async () => Buffer.from(out.body) } } }
    const hit = routes.filter(([p]) => p instanceof RegExp ? p.test(url) : url.includes('get_announcements_deduped')).map(([, h]) => h).reverse()
    const run = async i => {
      if (i >= hit.length) return real()
      await hit[i]({ request: () => request, fulfill: async r => { out = { ...r, fulfilled: true } }, continue: real, fallback: () => run(i + 1) })
    }
    await run(0)
    await new Promise(r => setTimeout(r, 10))
    return out
  }
  return { route: async (p, h) => { routes.push([p, h]) }, send, sent }
}
const dir = () => mkdtempSync(join(tmpdir(), 'zf-stub-'))
const ok = body => () => ({ status: 200, headers: { 'content-range': '0-0/*', 'set-cookie': 'x' }, body })

test('두 번째부터 받아 둔 응답 · 받은 시각이 남는다', async () => {
  const p = fakePage(ok('[{"id":1}]')), info = await stubListRpc(p, { dir: dir() })
  await p.send(B + 'housing_units?select=id')
  const r = await p.send(B + 'housing_units?select=id')
  assert.equal(p.sent.length, 1); assert.equal(r.body, '[{"id":1}]'); assert.deepEqual(r.headers, { 'content-range': '0-0/*' })
  assert.equal(info.reads.hits, 1); assert.ok(info.reads.oldest); assert.match(stubSummary(info), /받은 시각 \d\d:\d\d/)
})
test('오래됐으면 다시 받는다(maxAgeMin 0)', async () => {
  const d = dir(), p = fakePage(ok('[]'))
  await stubListRpc(p, { dir: d, maxAgeMin: 0 })
  await p.send(B + 'housing_units'); await p.send(B + 'housing_units')
  assert.equal(p.sent.length, 2)
})
test('실패 응답은 받아 두지 않는다', async () => {
  const p = fakePage(() => ({ status: 500, body: '{}' })), info = await stubListRpc(p, { dir: dir() })
  await p.send(B + 'housing_units'); assert.equal((await p.send(B + 'housing_units')).status, 500)
  assert.equal(p.sent.length, 2); assert.equal(info.reads.hits, 0)
})
test('좌표가 든 응답은 파일로 쓰지 않는다', async () => {
  const d = dir(), p = fakePage(ok('[{"lat":1.5,"lng":2.5}]'))
  await stubListRpc(p, { dir: d })
  await p.send(B + 'complex_geo?select=lat,lng'); await p.send(B + 'complex_geo?select=lat,lng')
  assert.equal(p.sent.length, 1)
  assert.deepEqual(readdirSync(join(d, 'zf-read-cache')), [])
  const q = fakePage(ok('[{"y":1.5}]'))   // 칸 이름을 바꿔 불러도 좌표 자리는 메모리에만
  await stubListRpc(q, { dir: d }); await q.send(B + 'complex_geo?select=y:lat')
  assert.deepEqual(readdirSync(join(d, 'zf-read-cache')), [])
})
test('끄는 값 — reads:false 는 곁 읽기 운영 · ZIPFIT_RENDER_LIVE=1 은 목록까지 운영 · 이용 기록은 늘 막음', async () => {
  const p = fakePage(ok('[]')), info = await stubListRpc(p, { dir: dir(), reads: false })
  await p.send(B + 'housing_units'); await p.send(B + 'housing_units')
  assert.equal(p.sent.length, 2); assert.equal(info.reads, undefined)
  process.env.ZIPFIT_RENDER_LIVE = '1'
  try {
    const q = fakePage(ok('[]')), i2 = await stubListRpc(q, { dir: dir() })
    for (let n = 0; n < 2; n++) { await q.send(B + 'housing_units'); await q.send(B + 'rpc/get_announcements_deduped', { method: 'POST', body: '{}' }) }
    assert.equal(q.sent.length, 4); assert.match(stubSummary(i2), /운영 값/)
    assert.equal((await q.send(B + 'usage_events', { method: 'POST', body: '{}' })).status, 201); assert.equal(q.sent.length, 4)
  } finally { delete process.env.ZIPFIT_RENDER_LIVE }
})

// ── 여러 화면이 한꺼번에(2026-12-30 · 「1230 코드·운영 7」 일 1) — 진짜 브라우저 · 로컬 대역 서버(운영 0).
//    node --test scripts/render-list-stub.test.mjs · Playwright 가 없는 곳(Actions 등)에서는 건너뛴다.
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
let chromium = null
try { ({ chromium } = createRequire(import.meta.url)('playwright')) } catch { /* 없으면 건너뜀 */ }

async function openMany(n, answer, { keys = () => '{}', opts = () => ({}) } = {}) {
  const got = []
  const srv = createServer((q, s) => {
    if (q.method === 'GET' && q.url === '/') return s.end('<!doctype html>')
    let b = ''; q.on('data', c => b += c).on('end', () => { got.push(q.url + ' ' + b); const [status, body] = answer(got.length, q.url, b); setTimeout(() => { s.writeHead(status, { 'content-type': 'application/json' }); s.end(body) }, 150) })
  })
  await new Promise(r => srv.listen(0, '127.0.0.1', r))
  const origin = `http://127.0.0.1:${srv.address().port}`, br = await chromium.launch(), d = dir()
  try {
    const pages = await Promise.all(Array.from({ length: n }, async (_, i) => { const p = await (await br.newContext()).newPage(); const info = await stubListRpc(p, { dir: d, ...opts(i) }); await p.goto(origin + '/'); return { p, info } }))
    const out = await Promise.all(pages.map(({ p }, i) => p.evaluate(async body => {
      const h = { apikey: 'A', authorization: 'Bearer A' }
      const [a, b] = await Promise.all([fetch('/rest/v1/rpc/get_announcements_deduped', { method: 'POST', headers: h, body }), fetch('/rest/v1/housing_units?select=id', { headers: h })])
      return { list: [a.status, await a.text()], read: [b.status, await b.text()] }
    }, keys(i))))
    return { out, list: got.filter(g => g.includes('get_announcements_deduped')).length, read: got.filter(g => g.includes('housing_units')).length, infos: pages.map(x => x.info) }
  } finally { await br.close(); srv.close() }
}
const real = { skip: chromium ? false : 'Playwright 없음' }

test('화면 여덟을 한꺼번에 열어도 같은 요청은 한 번 · 받은 글자가 같다', real, async () => {
  const x = await openMany(8, (n, url) => [200, JSON.stringify([{ id: 1, t: '가나다', url }])])
  assert.equal(x.list, 1); assert.equal(x.read, 1)
  for (const o of x.out) { assert.deepEqual(o, x.out[0]); assert.equal(o.list[0], 200) }
  assert.equal(x.infos.reduce((a, i) => a + i.upstream, 0), 1); assert.equal(x.infos.reduce((a, i) => a + i.hits, 0), 7)
})
test('첫 답이 실패면 그 화면만 실패를 받고 · 나머지는 한 번 다시 받은 답을 나눠 쓴다', real, async () => {
  const seen = {}
  const x = await openMany(6, (_, url) => { seen[url] = (seen[url] || 0) + 1; return seen[url] === 1 ? [500, '{}'] : [200, '[{"id":1}]'] })
  assert.equal(x.list, 2); assert.equal(x.read, 2)
  for (const k of ['list', 'read']) assert.deepEqual(x.out.map(o => o[k][0]).sort(), [200, 200, 200, 200, 200, 500])
})
test('인자가 다르면 나누지 않는다 · 응답 바꾸기(mutate)는 그 화면에만', real, async () => {
  const x = await openMany(4, (_, u, b) => [200, JSON.stringify([b])], { keys: i => i < 2 ? '{}' : '{"p_region":"서울"}', opts: i => i === 0 ? { mutate: () => Buffer.from('"바꿈"') } : {} })
  assert.equal(x.list, 2)
  assert.equal(x.out[0].list[1], '"바꿈"'); assert.equal(x.out[1].list[1], '["{}"]'); assert.equal(x.out[2].list[1], x.out[3].list[1])
})
