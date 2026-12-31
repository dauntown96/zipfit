// dispatch-orphan.mjs 시험 — 망 0. node --test .github/health/dispatch-orphan.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { judgeOrphan } from './dispatch-orphan.mjs'

const K = '세종시분양전환형든든전세주택입주자모집공고'
const cand = { id: '2015122300021274', k: K, e: '2027-01-13' }, orig = { id: '2015122300021268', k: K, e: '2027-01-13' }

test('원공고 번호로 산 행이 있으면 누락이 아니다(2026-12-30 19:25 오탐 꼴)', () => assert.deepEqual(judgeOrphan({ cands: [cand], queue: [orig] }), []))
test('제 번호의 산 행이 있으면 누락이 아니다 — 정정·첨부 몫 키여도(종전 그대로)', () =>
  assert.deepEqual(judgeOrphan({ cands: [cand], queue: [{ ...cand, k: `${K} #정정 2026-12-30 18:20` }] }), []))
test('결함: 산 행이 하나도 없으면 누락', () => assert.deepEqual(judgeOrphan({ cands: [cand], queue: [] }), [cand.id]))
test('결함: 마감이 다른 회차의 행은 대신하지 않는다', () => assert.deepEqual(judgeOrphan({ cands: [cand], queue: [{ ...orig, e: '2026-06-10' }] }), [cand.id]))
test('결함: 다른 묶음의 행은 대신하지 않는다', () => assert.deepEqual(judgeOrphan({ cands: [cand], queue: [{ ...orig, k: '다른공고' }] }), [cand.id]))
test('결함: 원공고의 정정·첨부 몫은 일반 몫을 대신하지 않는다', () =>
  assert.deepEqual(judgeOrphan({ cands: [cand], queue: [{ ...orig, k: `${K} #첨부 2026-12-30` }] }), [cand.id]))
test('질의가 꼴을 잃으면 조용히 0 이 되지 않고 던진다', () => assert.throws(() => judgeOrphan(undefined)))
