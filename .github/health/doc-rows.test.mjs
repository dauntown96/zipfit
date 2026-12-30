// doc-rows.mjs 시험 — 망 0 · 화면 규칙은 저장소 index.html 에서 그대로 뗀다. node --test .github/health/doc-rows.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { docRulesOf, judgeDocRows } from './doc-rows.mjs'

const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8')
const R = docRulesOf(html)
const card = (id, cats, o = {}) => ({ id, title: '남원노암 영구임대', e: '2026-12-31', done: true, ends: { [id]: { apply_end: '2026-12-31' } }, rows: cats.map(category => ({ announcement_id: id, category })), ...o })
const kind = (c, none) => Object.entries(judgeDocRows([c], R, none).by).find(([, v]) => v.length)[0]

test('분석이 끝났는데 서류 행이 없으면 경고', () => {
  const j = judgeDocRows([card('A', [])], R)
  assert.equal(j.status, 'warn'); assert.match(j.value, /행 0 = 1: A\(남원노암/)
})
test('서류 행이 있으면 통과', () => assert.equal(judgeDocRows([card('A', ['신청서류'])], R).status, 'pass'))
test('묻는 꼴 · 발표 · ⚠️ 칸만 있으면 서류로 세지 않는다(화면과 같음)', () => assert.equal(kind(card('A', ['서류는 언제 내나요?', '서류제출대상자 발표', '⚠️ 서류 표기 주의'])), 'missing'))
test('관리 탭에만 나오는 칸은 셈만', () => assert.equal(kind(card('A', ['서류제출 방법'])), 'detail'))
test('서류 행이 지난 회차 것뿐이면 따로 센다 · 이번 회차 것이 하나라도 있으면 통과', () => {
  const c = { ...card('A', []), ends: { A: { apply_end: '2026-12-31' }, B: { apply_end: '2026-03-01' } }, rows: [{ announcement_id: 'B', category: '신청서류' }] }
  assert.equal(kind(c), 'old')
  c.rows.push({ announcement_id: 'A', category: '제출서류' }); assert.equal(kind(c), 'ok')
  assert.equal(kind({ ...c, rows: c.rows.slice(0, 1), ends: { ...c.ends, B: { apply_end: null } } }), 'ok')   // 마감을 모르면 이번 회차 쪽(화면과 같음)
})
test('분석 전 · 기관공급 · 확인한 예외는 경고하지 않는다', () => {
  assert.equal(kind(card('A', [], { done: false })), 'pending')
  assert.equal(kind(card('A', [], { title: '기관공급 대상기업 모집' })), 'org')
  assert.equal(kind(card('A', []), [{ id: 'A', why: '시험' }]), 'none')
})
test('화면 규칙을 못 떼면 던진다(조용히 0 이 되지 않게)', () => assert.throws(() => docRulesOf(html.replace('function zfIsDocCategory', 'function zfX')), /못 뗐다/))
