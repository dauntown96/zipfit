// node .github/health/trigger-copy.test.mjs — trigger-copy.mjs 판정 시험(DB 호출 0)
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseTriggerCopy, judgeTriggerCopy } from './trigger-copy.mjs'

const A = 'CREATE TRIGGER trg_a BEFORE UPDATE ON public.t FOR EACH ROW EXECUTE FUNCTION f()'
const B = 'CREATE TRIGGER trg_b BEFORE INSERT ON public.u FOR EACH ROW EXECUTE FUNCTION g()'
const row = (def, en = 'O') => ({ name: 'public.x.' + def.split(' ')[2], def, en })
let n = 0
const t = (name, fn) => { fn(); n++; console.log('ok', name) }

t('사본 파싱 — 주석·빈 줄 밖 · 끝 「;」 그대로 받는다', () => {
  assert.deepEqual(parseTriggerCopy(`-- 머리\n\n${A};\n  ${B};\n`), [A + ';', B + ';'])
})
t('같으면 통과(끝 「;」·빈칸 무시)', () => {
  assert.deepEqual(judgeTriggerCopy([row(A), row(B)], [A + ';', ' ' + B + ' ;']).bad, [])
})
t('DB 정의가 다르면 양쪽 한 줄씩 걸린다', () => {
  const j = judgeTriggerCopy([row(A.replace('BEFORE', 'AFTER')), row(B)], [A + ';', B + ';'])
  assert.equal(j.bad.length, 2)
  assert.match(j.bad.join(' '), /≠ 사본/); assert.match(j.bad.join(' '), /DB에 없음/)
})
t('사본 없는 새 트리거', () => {
  const j = judgeTriggerCopy([row(A), row(B)], [A + ';'])
  assert.equal(j.bad.length, 1); assert.match(j.bad[0], /trg_b: DB .* ≠ 사본/)
})
t('트리거 없는 사본(지운 트리거 잔존)', () => {
  const j = judgeTriggerCopy([row(A)], [A + ';', B + ';'])
  assert.deepEqual(j.bad.length, 1); assert.match(j.bad[0], /^trg_b: 사본 .* DB에 없음/)
})
t('꺼진 트리거는 글자가 같아도 걸린다', () => {
  const j = judgeTriggerCopy([row(A, 'D'), row(B)], [A + ';', B + ';'])
  assert.equal(j.bad.length, 1); assert.match(j.bad[0], /꺼짐/)
})
t('사본에 같은 줄 두 번', () => {
  const j = judgeTriggerCopy([row(A)], [A + ';', A + ';'])
  assert.equal(j.bad.length, 1); assert.match(j.bad[0], /두 번/)
})
t('저장소 사본 파일이 읽힌다(9줄 이상)', () => {
  const lines = parseTriggerCopy(readFileSync(new URL('../../supabase/rpc/triggers.sql', import.meta.url), 'utf8'))
  assert.ok(lines.length >= 9, String(lines.length))
})
console.log(`trigger-copy ${n}/${n}`)
