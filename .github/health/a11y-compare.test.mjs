// a11y.mjs compare · contrastKinds 손 측정 갈래 시험(2026-12-08 · 우편함 「코드·운영 — 12-08 묶음」 ② 4) — node .github/health/a11y-compare.test.mjs
import { compare, contrastKinds } from './a11y.mjs'
let ok = 0, bad = 0
const t = (name, c) => { if (c) ok++; else { bad++; console.log('실패:', name) } }
const node = (cls, sel) => ({ html: `<span class="${cls}">x</span>`, target: [sel], any: [{ id: 'color-contrast', data: { messageKey: 'pseudoContent' } }] })
const inc = [{ id: 'color-contrast', nodes: [node('a', '#a1'), node('a', '#a2'), node('b', '#b1'), node('c', '#c1')] }]
const colors = { '#a1': '#111111', '#a2': '#111111', '#b1': '#222222', '#c1': '#333333' }
const hand = { '#a1': { ratio: 7, need: 4.5 }, '#a2': { ratio: 5, need: 4.5 }, '#b1': { ratio: 3.2, need: 4.5 }, '#c1': { ratio: null, need: 4.5 } }
const k = contrastKinds(inc, colors, hand)
t('둘 다 통과 → ok · 최소 5', k['span.a|#111111'].hand === 'ok' && k['span.a|#111111'].hand_min === 5)
t('미달 → low', k['span.b|#222222'].hand === 'low')
t('못 셈 → null', k['span.c|#333333'].hand === null)
t('손 측정 없으면 null(종전 꼴)', contrastKinds(inc, colors)['span.a|#111111'].hand === null)
const base = { states: { s: { rules: {}, contrast_incomplete: { 'span.z|#000000': { nodes: 1 } } } } }
const c1 = compare({ s: { rules: {}, contrast_incomplete: { 'span.a|#111111': k['span.a|#111111'] } } }, base)
t('처음 보는 꼴 · 손 통과 → 통과 + 값 줄', c1.status === 'pass' && /손 측정 통과 1/.test(c1.value))
const c2 = compare({ s: { rules: {}, contrast_incomplete: { 'span.b|#222222': k['span.b|#222222'] } } }, base)
t('처음 보는 꼴 · 손 미달 → ⚠️ 그대로', c2.status === 'warn' && /손 측정 미달 3\.2/.test(c2.value))
const c3 = compare({ s: { rules: {}, contrast_incomplete: { 'span.c|#333333': k['span.c|#333333'] } } }, base)
t('처음 보는 꼴 · 못 셈 → ⚠️ 그대로(종전)', c3.status === 'warn' && /처음 보는 요소 꼴 1/.test(c3.value))
const c4 = compare({ s: { rules: {}, contrast_incomplete: { 'span.z|#ffffff': { nodes: 1, hand: 'ok' } } } }, base)
t('아는 꼴 새 글자색 → ❌ 그대로(손 통과여도)', c4.status === 'fail')
console.log(`a11y-compare 시험 ${ok} 통과 · ${bad} 실패`)
if (bad) process.exit(1)
