// lh-page-alive.mjs 시험(2026-12-03 · 쉰다섯째 5) — node .github/health/lh-page-alive.test.mjs
import { pageStatus, judgeAlive, measure } from './lh-page-alive.mjs'
let ok = 0, bad = 0
const t = (name, c) => { if (c) ok++; else { bad++; console.log('✗', name) } }
const live = '<ul class="bbsV_data"><li><strong>공고상태</strong><span class="x">접수마감</span></li><li><strong>공고일</strong><span>2026.11.18</span></li></ul>'
const gone = '<ul class="bbsV_data"><li><strong>공고상태</strong><span class="x"></span></li><li><strong>공고일</strong><span></span></li></ul>'
t('살아 있는 쪽 — 공고상태 값', pageStatus(live) === '접수마감')
t('없는 panId — 같은 틀 · 빈 값 = null', pageStatus(gone) === null)
t('틀 없음 = null', pageStatus('<html></html>') === null)
const res = (s, body) => ({ status: s, ok: s >= 200 && s < 300, text: async () => body })
const seq = [res(200, live), res(200, gone), res(503, ''), res(200, live)]
const m = await measure([1, 2, 3, 4].map(i => ({ id: '00000' + i, url: 'u' + i })), { fetchImpl: async () => seq.shift(), sleep: async () => {} })
t('넷 다 잰다(비-200 한 번은 멈추지 않음)', m.results.length === 4 && !m.stopped)
const j = judgeAlive({ closed: 1196, ...m })
t('셈 — 살아 2 · 사라짐 1 · 막힘 1', j.alive === 2 && j.gone === 1 && j.blocked === 1)
t('값 글', j.value.startsWith('살아 있음 2/4(닫힌 LH 1196 중 표본) · 사라짐 1: …00002 · 막힘 1: …00003(503)'))
const m2 = await measure([1, 2, 3].map(i => ({ id: 'x' + i, url: 'u' })), { fetchImpl: async () => res(403, ''), sleep: async () => {} })
t('비-200 두 번 잇따르면 멈춤', m2.results.length === 2 && m2.stopped === '비-200 두 번 잇따름')
const m3 = await measure([{ id: 'e1', url: 'u' }], { fetchImpl: async () => { throw new TypeError('fetch failed') }, sleep: async () => {} })
t('예외는 막힘으로', m3.results[0].http === 'TypeError')
console.log(`lh-page-alive: 통과 ${ok} · 실패 ${bad}`)
if (bad) process.exit(1)
