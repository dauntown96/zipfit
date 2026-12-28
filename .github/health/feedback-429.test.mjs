// 의견 보내기 24시간 응답 셈 시험 — node .github/health/feedback-429.test.mjs
import assert from 'node:assert/strict'
import { FEEDBACK_LOG_SQL, feedbackLine } from './feedback-429.mjs'
const T = [
  ['빈 결과 = 요청 0', () => assert.equal(feedbackLine({ result: [] }), '막힘(429) 0 · 보낸 요청 0')],
  ['429 를 센다', () => assert.equal(feedbackLine({ result: [{ st: 201, n: 20 }, { st: 429, n: 3 }] }), '막힘(429) 3 · 받음(201) 20 · 같은 글(409) 0 · 보낸 요청 23')],
  ['글자 수도 받는다 · 그 밖 상태를 숨기지 않는다', () => assert.equal(feedbackLine({ result: [{ st: '500', n: '2' }, { st: 0, n: 1 }] }), '막힘(429) 0 · 받음(201) 0 · 같은 글(409) 0 · 그 밖 상태 없음: 1 · 500: 2 · 보낸 요청 3')],
  ['오류 응답은 0 이 아니라 던진다', () => { assert.throws(() => feedbackLine({ error: 'x' })); assert.throws(() => feedbackLine(null)); assert.throws(() => feedbackLine({ result: [{ st: 'a', n: 1 }] })) }],
  ['질의는 개수만 돌려준다', () => assert.doesNotMatch(FEEDBACK_LOG_SQL.split('from logs')[0], /event_message|ip|agent/i)],
]
for (const [n, f] of T) { f(); console.log('ok', n) }
console.log(`${T.length}/${T.length}`)
