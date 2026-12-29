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
