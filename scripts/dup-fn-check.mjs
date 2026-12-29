// index.html 전역 함수 이름 겹침 검사(2026-12-29 · 우편함 「1229 코드·운영」 일 2)
//   왜: zfPolTableHtml 이 두 번 선언돼(#1477 · #1620) 뒤의 것이 앞의 것을 조용히 덮었다 — 오류 없이 13일 동안 원문 표 칸이 비어 보였다(#1716 으로 고침).
//       <script> 가 여럿이어도 전역 자리는 하나라 다른 <script> 끼리도 겹친다.
//   무엇: 인라인 <script> 마다 줄 머리의 「function 이름」을 모아, 전역(맨 바깥)에 선 선언이 둘 이상인 이름을 낸다.
//       함수 안에 든 같은 이름(지역 함수)은 세지 않는다 — 전역인지는 V8 이 가른다(다른 선언의 이름을 바꾼 뒤 「let 이름」을 덧붙여
//       「already been declared」가 나면 전역). 코드는 컴파일만 하고 실행하지 않는다.
//   쓰는 법: node scripts/dup-fn-check.mjs [파일 — 기본 index.html]   ·   git show <ref>:index.html | node scripts/dup-fn-check.mjs -
//   결과: 겹침 0 이면 종료 0 · 있으면 이름과 줄 번호를 내고 종료 1 · 함수를 하나도 못 찾으면 종료 1(검사가 눈먼 것).
import { readFileSync } from 'node:fs'
import { Script } from 'node:vm'
import { pathToFileURL } from 'node:url'

const DECL = /^([ \t]*(?:async[ \t]+)?function[ \t]*\*?[ \t]*)([A-Za-z_$][\w$]*)/gm

// html → { total: 줄 머리 함수 선언 수, dups: [{ name, lines: [줄 번호] }] }
export function dupFunctions(html) {
  const decls = new Map()
  let total = 0
  for (const s of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/\bsrc\s*=/i.test(s[1]) || /type\s*=\s*["']?(module|application\/|text\/template)/i.test(s[1])) continue
    const body = s[2], base = s.index + s[0].indexOf('>') + 1
    for (const m of body.matchAll(DECL)) {
      total++
      const at = m.index + m[1].length
      if (!decls.has(m[2])) decls.set(m[2], [])
      decls.get(m[2]).push({ body, at, pos: base + at })
    }
  }
  const dups = []
  for (const [name, list] of decls) {
    if (list.length < 2) continue
    const top = list.filter(d => isGlobal(name, d, list))
    if (top.length > 1) dups.push({ name, lines: top.map(d => html.slice(0, d.pos).split('\n').length) })
  }
  return { total, dups }
}

function isGlobal(name, d, list) {
  // 같은 <script> 안의 다른 선언은 이름을 바꿔 이 선언 하나만 남긴다(뒤에서부터 — 앞자리가 밀리지 않게)
  let src = d.body
  for (const o of list.filter(o => o.body === d.body && o.at !== d.at).sort((a, b) => b.at - a.at)) {
    src = src.slice(0, o.at) + '__dup_' + o.at + src.slice(o.at + name.length)
  }
  try { new Script(`${src}\n;let ${name};`); return false } catch (e) {
    if (String(e.message).includes(`'${name}' has already been declared`)) return true
    throw new Error(`${name} — 스크립트를 못 읽음: ${e.message}`)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const f = process.argv[2] || 'index.html'
  const { total, dups } = dupFunctions(readFileSync(f === '-' ? 0 : f, 'utf8'))
  if (!total) { console.log('✗ 함수 선언을 하나도 못 찾음 — 검사가 파일을 못 읽었다'); process.exit(1) }
  for (const d of dups) console.log(`✗ ${d.name} — 전역 선언 ${d.lines.length}번(${d.lines.map(l => l + '줄').join(' · ')}) · 뒤의 것이 앞의 것을 덮는다. 한쪽 이름을 바꾼다`)
  if (dups.length) process.exit(1)
  console.log(`전역 함수 이름 겹침 0(선언 ${total}개)`)
}
