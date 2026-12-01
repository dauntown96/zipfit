// 자동 점검(A 화면 · B 운영) 공통 — Node 20 내장 fetch 만 쓴다(의존성 없음).
// 🔴 DB 는 **읽기만** 한다: 관리 API 로 보내는 모든 SQL 앞에 `set transaction read only;` 를 붙인다
//    (요청 하나 = 트랜잭션 하나라 그 안의 쓰기는 전부 25006 으로 거부된다 — 2026-09-29 실측).
//    🔵 예외 둘: recordFindings 가 경고·실패를 public.ops_health_record(jsonb) 한 함수로만 넘긴다(2026-10-06 · 우편함 「코드 — 1-B …」 6)
//    · recordInstanceMetrics 가 인스턴스 지표 숫자를 zipfit_ops.instance_metrics_record(jsonb) 한 함수로만 넘긴다(2026-10-17 · 「인스턴스 지표 정기 기록」 1).
// 🔴 비밀값은 SUPABASE_ACCESS_TOKEN(기존 Actions Secret) 하나 · 공개 anon 키. 어떤 값도 출력하지 않는다.
import { redactSecrets } from './redact.mjs'
import { writeFileSync, appendFileSync, readFileSync } from 'node:fs'

// 🔵 2026-11-19(우편함 「코드·운영 — 서울 이전 준비 ①」) — 프로젝트 ref 는 supabase/config.toml 의 project_id 한 곳에서 읽는다.
export const PROJECT_REF = (() => {
  const m = readFileSync(new URL('../../supabase/config.toml', import.meta.url), 'utf8').match(/^project_id\s*=\s*"([a-z0-9]+)"\s*$/m)
  if (!m) throw new Error('supabase/config.toml 에 project_id 가 없다')
  return m[1]
})()
export const SUPABASE_URL = `https://${PROJECT_REF}.supabase.co`
// 공개 anon 키 — index.html 과 CLAUDE.md 에 이미 공개된 값이다(비밀 아님).
// 🔵 2026-11-19(우편함 「코드·운영 — 10장」 ②) — supabase/public-anon-key.txt 한 곳에서 읽는다.
export const ANON_KEY = (() => {
  const v = readFileSync(new URL('../../supabase/public-anon-key.txt', import.meta.url), 'utf8').trim()
  if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(v)) throw new Error('supabase/public-anon-key.txt 꼴이 아니다')
  return v
})()
// 🔵 2026-11-03(우편함 「코드·운영 — … health-screen 브랜치 점검 입력(site)」 3) — 화면 점검을 병합 전 브랜치에 돌릴 수 있게
//   환경 SCREEN_SITE(health-screen.yml 입력 site)로 바꾼다. 허용 = 배포본 kkokzip.com · githack 커밋 주소(raw.githack.com ·
//   rawcdn.githack.com 의 /dauntown96/zipfit/ 아래)만 — 그 밖이면 던진다(점검이 아무 데나 열지 않게). 비면 배포본.
export const DEFAULT_SITE = 'https://kkokzip.com/'
export function siteFrom(v) {
  if (!v) return DEFAULT_SITE
  const u = new URL(v)
  // 🔵 2026-11-03 — 브랜치 점검(health-screen 입력 ref)은 러너 안 http://127.0.0.1:8201/ 에서 띄운 그 커밋을 잰다.
  if (u.protocol === 'http:' && u.hostname === '127.0.0.1' && u.port === '8201') return u.toString()
  const ok = u.protocol === 'https:' && (
    u.hostname === 'kkokzip.com' ||
    (['raw.githack.com', 'rawcdn.githack.com'].includes(u.hostname) && u.pathname.startsWith('/dauntown96/zipfit/')))
  if (!ok) throw new Error(`SCREEN_SITE 허용 밖: ${u.hostname}${u.pathname.slice(0, 40)}(kkokzip.com · githack 의 dauntown96/zipfit 만)`)
  return u.toString()
}
export const SITE = siteFrom(process.env.SCREEN_SITE)

export async function sqlRead(query) {
  const token = process.env.SUPABASE_ACCESS_TOKEN
  if (!token) throw new Error('SUPABASE_ACCESS_TOKEN 이 없다')
  const res = await fetch(`https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: 'set transaction read only;\n' + query }),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`관리 API ${res.status}: ${text.slice(0, 300)}`)
  return JSON.parse(text)
}

// 점검 스크립트의 유일한 쓰기 — public.ops_health_record(jsonb) 한 함수만 부른다(경고·실패 1행씩 · 30일 보관 · 2026-10-06 1-B 6).
// payload = { at, run_url, checks:[{id, name, status, value}] } · 넣은 행 수를 돌려준다. 실패하면 던진다(부르는 쪽이 ⚠️ 로 남긴다).
export async function recordFindings(payload) {
  // 🔵 2026-11-24(열아홉째 1) — DB 기록(ops_health_findings)도 가린 글로(redact.mjs).
  return callJsonbFn('public.ops_health_record', JSON.parse(redactSecrets(JSON.stringify(payload))))
}

// 인스턴스 지표 숫자 한 행 — payload = { scraped_at, mem_total, … }(instance.mjs SERIES 의 키 · 숫자만) · 넣은 행 id 를 돌려준다. 실패하면 던진다.
export async function recordInstanceMetrics(payload) {
  return callJsonbFn('zipfit_ops.instance_metrics_record', payload)
}

// 🔵 2026-11-04 — 개수만 넘기는 기록 함수(zipfit_ops.edge_request_daily_record 등)를 같은 길로 부른다 · 함수 이름은 zipfit_ops. 아래 허용 목록만.
const RECORD_FNS = new Set(['zipfit_ops.edge_request_daily_record', 'zipfit_ops.usage_ua_daily_record', 'zipfit_ops.irreplaceable_drop_record'])
export async function callRecord(fn, payload) {
  if (!RECORD_FNS.has(fn)) throw new Error(`기록 함수 허용 밖: ${fn}`)
  return callJsonbFn(fn, payload)
}

async function callJsonbFn(fn, payload) {
  const token = process.env.SUPABASE_ACCESS_TOKEN
  if (!token) throw new Error('SUPABASE_ACCESS_TOKEN 이 없다')
  const json = JSON.stringify(payload)
  let tag = 'zfrec'
  while (json.includes(`$${tag}$`)) tag += 'x'
  const res = await fetch(`https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: `select ${fn}($${tag}$${json}$${tag}$::jsonb) as n;` }),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`관리 API ${res.status}: ${text.slice(0, 300)}`)
  return JSON.parse(text)[0].n
}

// 🔵 2026-11-10 — opts.count: Prefer: count=exact 를 실어 content-range 의 전체 행 수(total)를 함께 돌려준다(응답이 상한에서 잘렸는지 본다 · 잘리면 206).
export async function anonRpc(fn, body, timeoutMs = 30000, opts = {}) {
  const t0 = Date.now()
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), timeoutMs)
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST', signal: ctl.signal,
      headers: { apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}`, 'Content-Type': 'application/json', ...(opts.count ? { Prefer: 'count=exact' } : {}) },
      body: JSON.stringify(body ?? {}),
    })
    const ttfbMs = Date.now() - t0   // 🔵 2026-12-01(서른일곱째 4) — 머리가 온 때(첫 바이트 근사) · 경로 느림 가름(path-slow.mjs)이 읽는다
    const text = await res.text()
    let data = null
    try { data = JSON.parse(text) } catch { /* 본문이 JSON 이 아니면 null */ }
    const m = /\/(\d+)\s*$/.exec(res.headers.get('content-range') || '')
    return { status: res.status, ms: Date.now() - t0, ttfbMs, bytes: Buffer.byteLength(text), data, total: m ? Number(m[1]) : null, snippet: res.ok ? '' : text.slice(0, 200) }
  } catch (e) {
    return { status: 0, ms: Date.now() - t0, data: null, snippet: String(e).slice(0, 200) }
  } finally {
    clearTimeout(timer)
  }
}

// 결과를 세 곳에 남긴다 — ① 파일(Actions 아티팩트로 올린다 · claude.ai 가 커넥터로 받는다)
// ② 작업 요약(사람이 보는 표) ③ 로그 한 줄(HEALTH_RESULT_JSON= — 로그만 읽을 때).
export function report(kind, title, checks, extra = {}) {
  const failed = checks.filter(c => c.status === 'fail')
  // 🔵 2026-10-03 — warn(⚠️)은 알리기만 한다: 결과 파일·요약에 남고 ok 를 깨지 않는다(이슈를 열지 않는다).
  const warned = checks.filter(c => c.status === 'warn')
  const result = {
    kind, title, at: new Date().toISOString(),
    ok: failed.length === 0,
    failed: failed.map(c => c.id),
    warned: warned.map(c => c.id),
    checks, ...extra,
    run_url: process.env.GITHUB_SERVER_URL && process.env.GITHUB_RUN_ID
      ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` : null,
  }
  // 🔵 2026-11-24(우편함 「코드·운영 — 열아홉째」 1) — 비밀값 가림(redact.mjs): 결과 파일·요약·로그·작업 요약 모두 가린 뒤 글이다(공개 저장소 이슈 #1277).
  const safe = JSON.parse(redactSecrets(JSON.stringify(result)))
  Object.assign(result, safe); checks = safe.checks
  writeFileSync('health-result.json', JSON.stringify(result, null, 2))
  const cell = v => String(v ?? '').replace(/\u001b\[[0-9;]*m/g, '').replace(/\s*\n\s*/g, ' ').replace(/\|/g, '/').slice(0, 400)
  const icon = s => (s === 'pass' ? '✅' : s === 'fail' ? '❌' : s === 'skip' ? '⏭' : s === 'warn' ? '⚠️' : 'ℹ️')
  const head = (result.ok ? '통과' : `실패 ${failed.length}`) + (warned.length ? ` · 경고 ${warned.length}` : '')
  // 🔵 2026-10-15(관문 항목별 4) — ops 는 실패마다 gate(hard 🛑 멈춤 · soft 안 멈춤 · blind 점검 불능)를 단다(ops-check · gate.mjs).
  const gateLine = extra.failed_hard ? [`멈춤(🛑 health-ops) ${extra.failed_hard.length} · 안 멈춤(health-ops-soft) ${(extra.failed_soft || []).length}`, ''] : []
  const lines = [`## ${title} — ${head}`, '', ...gateLine,
    '| | 점검 | 값 | 기준 |', '|---|---|---|---|',
    ...checks.map(c => `| ${icon(c.status)}${c.gate === 'hard' ? ' 🛑' : ''}${c.axis ? ' ' + c.axis : ''} | ${c.name} | ${cell(c.value)} | ${cell(c.rule)} |`)]
  const md = lines.join('\n') + '\n'
  writeFileSync('health-summary.md', md)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md)
  console.log(md)
  console.log('HEALTH_RESULT_JSON=' + JSON.stringify({ kind, ok: result.ok, failed: result.failed, warned: result.warned, at: result.at }))
  return result
}
