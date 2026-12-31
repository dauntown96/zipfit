// live-check.mjs 시험 — 운영 · GitHub 를 부르지 않는다(실행 목록과 브라우저는 가짜 · 포트만 진짜).
//   node scripts/live-check.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { withLive, takeTurn, gate, cardOpened, tidy } from './live-check.mjs'

const SELF = fileURLToPath(new URL('./live-check.mjs', import.meta.url))
const runs = (...s) => async () => ({ workflow_runs: s.map((status, i) => ({ id: i + 1, event: 'push', status })) })
const idle = runs('completed', 'completed')
let port = 47900
// 가짜 브라우저 — 켜진 수와 함께 켜진 수의 최댓값을 센다.
const fake = () => {
  const s = { on: 0, max: 0, launched: 0 }
  const page = { on() {}, async goto() {}, async waitForFunction() {}, async waitForLoadState() {} }
  s.launch = async () => { s.launched++; s.max = Math.max(s.max, ++s.on); return { newContext: async () => ({ route: async () => {}, newPage: async () => page }), close: async () => { s.on-- } } }
  return s
}

test('둘을 함께 부르면 둘째가 기다린다 — 브라우저는 한 번에 하나', async () => {
  const p = port++, b = fake(), order = []
  const one = n => withLive(async ({ open }) => { order.push(n + ' 시작'); await open('1'); await new Promise(r => setTimeout(r, 150)); order.push(n + ' 끝') }, { port: p, get: idle, launch: b.launch })
  await Promise.all([one('가'), one('나')])
  assert.equal(b.max, 1)
  assert.equal(b.launched, 2)
  assert.equal(order[0].split(' ')[0], order[1].split(' ')[0])
})
test('앞의 것이 안 끝나면 정한 시간 뒤 멈춘다(끝 코드 4)', async () => {
  const p = port++, release = await takeTurn({ port: p })
  const b = fake()
  await assert.rejects(withLive(async () => {}, { port: p, waitS: 0.1, get: idle, launch: b.launch }), e => e.code === 4)
  assert.equal(b.launched, 0)
  await release()
  await (await takeTurn({ port: p, waitS: 0 }))()
})
test('다른 프로세스가 잡고 있어도 기다리고, 그 프로세스가 죽으면 자리가 풀린다', async () => {
  const p = port++
  const c = spawn(process.execPath, ['--input-type=module', '-e', `import { takeTurn } from ${JSON.stringify(SELF)}; await takeTurn({ port: ${p} }); console.log('잡음'); setInterval(() => {}, 1000)`])
  await once(c.stdout, 'data')
  await assert.rejects(takeTurn({ port: p, waitS: 0.1, log() {} }), e => e.code === 4)
  c.kill('SIGKILL'); await once(c, 'exit')
  await (await takeTurn({ port: p, waitS: 5, stepMs: 50, log() {} }))()
})
for (const st of ['in_progress', 'queued', 'waiting']) test(`화면 점검이 ${st} 이면 브라우저를 켜지 않는다(끝 코드 3 · 까닭)`, async () => {
  const b = fake()
  await assert.rejects(withLive(async () => {}, { port: port++, get: runs('completed', st), launch: b.launch }), e => e.code === 3 && /run 2\(push/.test(e.message))
  assert.equal(b.launched, 0)
})
test('물어보지 못하면 시작하지 않는다', async () => {
  await assert.rejects(gate(async () => { throw new Error('HTTP 502') }), e => e.code === 3 && /502/.test(e.message))
  await assert.rejects(gate(async () => ({ message: 'Not Found' })), e => e.code === 3)
})
test('보는 도중 화면 점검이 시작되면 다음 것을 열지 않고 멈춘다 · 브라우저와 자리는 놓는다', async () => {
  const p = port++, b = fake(), done = []
  let n = 0
  const get = () => (n++ ? runs('in_progress') : idle)()
  await assert.rejects(withLive(async ({ open }) => { for (const id of ['1', '2']) { await open(id); done.push(id) } }, { port: p, get, launch: b.launch }), e => e.code === 3)
  assert.deepEqual(done, ['1'])
  assert.equal(b.on, 0)
  await (await takeTurn({ port: p, waitS: 0 }))()
})
test('열림 판정 — 카드 id 꼴이 공고 id 와 달라도 · 대표로 옮겨 열려도 참 · 접힘 · 없는 공고는 거짓', () => {
  const at = (n, cards) => {
    globalThis.location = { search: n ? '?n=' + n : '' }
    globalThis.document = { querySelectorAll: () => cards.map(c => ({ dataset: { announcementId: c.id, cardId: 'k' + c.id } })), getElementById: k => ({ style: { display: cards.find(c => 'k' + c.id === k).open ? 'block' : 'none' } }) }
  }
  try {
    at('SH_1', [{ id: 'SH_1', open: true }]); assert.equal(cardOpened('SH_1'), true)
    at('SH_1', [{ id: 'SH_1', open: false }]); assert.equal(cardOpened('SH_1'), false)
    at('R', [{ id: 'R', open: true }]); assert.equal(cardOpened('OLD'), true)
    at('X', [{ id: 'A', open: true }]); assert.equal(cardOpened('X'), false)
    at('', [{ id: 'A', open: true }]); assert.equal(cardOpened('X'), false)
  } finally { delete globalThis.location; delete globalThis.document }
})
test('오류 글에 주소의 물음표 뒤(좌표)가 남지 않는다', () => {
  assert.equal(tidy("Access to 'https://a.kr/b.json?x=1.5&y=2.5' from origin 'https://c.kr' blocked"), "Access to 'https://a.kr/b.json?…' from origin 'https://c.kr' blocked")
})
