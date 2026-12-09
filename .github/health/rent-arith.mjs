// ㊴ 임대조건 한 줄 산술 — 세대 비고(extra_note)를 줄마다 읽어 셈한다(ℹ️ · 판정하지 않는다 · gate.mjs HARD 밖).
// 2026-11-12 SQL 정규식 판(ops-check.mjs ㊴ 첫 판)을 JS 로 옮겼다(우편함 「코드·운영 — 0장 일곱 …」 2·3 · 역전파 14회차 ② 점검 식 한계 꼴 넷).
//   ⓐ 합 — 비고의 「계약금 N원 · 잔금 M원」 짝마다 N + M 이 deposit · deposit_priority1(두 벌 비고 — 가군·나군) · 짝 바로 앞
//      「임대보증금(계) X원」 가운데 하나와 같으면 맞음(…20822 거짓 양성 · 전세형 「임대보증금 X원(계약금 …)」 꼴).
//   ⓑ 5% — 같은 공고에 계약금 = 계 × 5% 꼴 줄이 있을 때만, 첫 짝 |N − 계 × 5%| ≥ 1,000원(천 원 미만은 LH 가 맞춰 적는다).
//   ⓒ 전환 — 증액 구간(「증액」·「(+)」부터 다음 감액 낱말 · 「;」 · 「/」 앞까지)과 감액 구간에서 한도 L 과 결과 보증금 B 를 따로 읽는다.
//      한도: 「한도(액) L」(「원」 없어도 · 앞 부호 +·-·− 는 떼고 크기만 · 홀로 「-」·「0」·「0원」 = 0) 또는 「(+)L원 →」 꼴 · 결과: 구간 첫 「보증금 B원」.
//      증액 맞음 = 계 + L = B · 감액 맞음 = 계 − L = B(계 = deposit 또는 deposit_priority1). 한도나 결과가 없는 구간은 판정 안 함
//      (「최대 증액 시 보증금 …」·「① 감액 임대보증금 …」처럼 한도 칸 없이 결과만 적힌 꼴 · 「증액 한도 -·감액 …」처럼 결과 없는 꼴).
//   결손 칸 후보(같은 자리 ③): 합 어긋남 ∧ 전환 맞음 → 「계약금·잔금 칸」 · 합 맞음 ∧ 전환 어긋남 → 「전환 결과 칸」.
// 🔵 2026-12-09(우편함 「코드·운영 — 12-09 둘째 묶음」 2 · 조사 회신 4318aaa7e15581c49378 ②·⑦ 2) — 한 벌 파서(점검 · 계산기 재설계가 같이 쓴다):
//   ① 「천원」 단위(…21616 · SH · GH 꼴 — 종전엔 조용히 판정 밖) ② 「전환 보증금 L」 한도(…21616) · 홀로 부호 화살 「증액 + L원 →」
//   ③ ⓓ 월세 축 — 결과 월임대료 R(「월임대료 R원」·「월 R원」)을 「기본 월세 ∓ L × 이율 ÷ 12」와 견준다(증액 −, 감액 +).
//      맞음 = |셈 − R| < 단위(R 끝 두 자리 00 이면 100원 · 아니면 10원 — 원문 표가 10원·100원 내림) · 이율은 정책 행에서 화면 zfConvRates 와 같은 규칙(parseRates)
//      · 한도 L 이 없으면 L = |B − 기본 보증금|(결과 보증금 B 가 있을 때) · 방향 표지 없는 꼴(매입 「임대료→보증금 최대전환시」 · 「최대전환시 보증금 B·월임대료 R」)은
//      B ≥ 기본이면 증액 · 작으면 감액 · 두 벌(deposit·monthly_rent / deposit_priority1·rent_priority1) 중 하나와 맞으면 맞음.
//   보증금 축(ⓒ) 규칙은 그대로다(한도·결과 둘 다 있는 구간만).
const num = s => Number(String(s).replace(/,/g, ''))
// 금액 하나 — 「N원」 · 「N천원」(×1,000)
export const AMT = '([0-9][0-9,]*)\\s*(천\\s*)?원'
export const money = (n, k) => num(n) * (k ? 1000 : 1)
const INC = /증액|\(\+\)/
const DEC = /감액|\(-\)|\(−\)/

// 구간 하나 — 시작 낱말 위치부터 끝 낱말(반대쪽 낱말 · 「;」 · 「/」) 앞까지
function segment(note, startRe, stopRe) {
  const m = startRe.exec(note)
  if (!m) return null
  const rest = note.slice(m.index + m[0].length)
  const stop = rest.search(new RegExp(`${stopRe.source}|;|/`))
  return stop < 0 ? rest : rest.slice(0, stop)
}

export function parseConv(seg) {
  if (seg == null) return null
  let L = null
  const arrow = new RegExp(`^\\s*(?:\\([+\\-−]\\)|[+\\-−])?\\s*${AMT}\\s*→`).exec(seg)
  if (arrow) L = money(arrow[1], arrow[2])
  else {
    // 부호 붙은 한도(「한도액 +7,000,000원」·「-34,000,000원」·「−…」 — …20030 꼴 · 2026-12-02 마흔셋째 1)는 크기만 읽는다 · 홀로 「-」 = 0
    const lim = /한도(?:액)?\s*:?\s*(?:[+\-−]\s*)?([0-9][0-9,]*)(\s*천)?|한도(?:액)?\s*:?\s*-/.exec(seg)
    if (lim) L = lim[1] == null ? 0 : money(lim[1], lim[2])
    else {
      const cv = new RegExp(`전환\\s*보증금\\s*${AMT}`).exec(seg)   // 「전환1(+) 전환 보증금 8,000천원 · 임대보증금 …」(…21616)
      if (cv) L = money(cv[1], cv[2])
    }
  }
  const res = new RegExp(`(?<!전환\\s?)보증금\\s*${AMT}`).exec(seg)
  const rr = new RegExp(`월(?:\\s*임대료)?\\s*:?\\s*${AMT}`).exec(seg)
  const B = res ? money(res[1], res[2]) : null, R = rr ? money(rr[1], rr[2]) : null
  if (L == null && B == null && R == null) return null
  return { L, B, R }
}

// 방향 표지 없는 결과 짝(매입 「임대료→보증금 최대전환시 [군] 임대보증금 B·월임대료 R / [군] …」 · 「최대전환시 — 보증금 B·월임대료 R」)
export function parseDirless(note) {
  const m = /최대\s*전환\s*시?/.exec(note)
  if (!m) return []
  const rest = note.slice(m.index).split(';')[0]
  const re = new RegExp(`(?<!전환\\s?)보증금\\s*${AMT}[^;/]{0,12}?월(?:\\s*임대료)?\\s*:?\\s*${AMT}`, 'g')
  return [...rest.matchAll(re)].map(x => ({ L: null, B: money(x[1], x[2]), R: money(x[3], x[4]) }))
}

// 이율 — 화면 index.html zfConvRates 와 같은 규칙(⚠️ 행 제외 · 방향마다 값이 하나일 때만). rows = [{category, content_raw}, …]
export function parseRates(rows) {
  const up = new Set(), down = new Set()
  for (const p of rows || []) {
    const c = String(p.category || ''), t = String(p.content_raw || '').replace(/\s+/g, ' ')
    if (/^⚠️/.test(c)) continue
    const add = (set, m) => { if (m) set.add(Number(m[1])) }
    add(up, t.match(/보증금으로\s*전환\s*시\s*이율\s*(?:연\s*)?(\d+(?:\.\d+)?)\s*%/))
    add(down, t.match(/월임대료로\s*전환\s*시\s*이율\s*(?:연\s*)?(\d+(?:\.\d+)?)\s*%/))
    add(up, t.match(/\(증액\s*전환이율\)\s*연\s*(\d+(?:\.\d+)?)\s*%/))
    add(down, t.match(/\(감액\s*전환이율\)\s*연\s*(\d+(?:\.\d+)?)\s*%/))
    if (/증액분\s*×/.test(t)) add(up, t.match(/\(전환이율\)\s*연\s*(\d+(?:\.\d+)?)\s*%/))
  }
  return { up: up.size === 1 ? [...up][0] : null, down: down.size === 1 ? [...down][0] : null }
}

// 월세 축 한 구간 — 'ok' · 'bad' · 'norate'(이율 못 읽음) · null(판정 재료 없음)
//   pairs = [[기본 보증금, 기본 월세], …](두 벌) · dir = 'up' | 'down' | null(방향 없음 — B 와 기본 보증금으로 정함)
export function monthCheck(seg, dir, pairs, rates) {
  if (!seg || seg.R == null) return null
  let tried = false, norate = false
  for (const [d, r] of pairs) {
    if (r == null) continue
    const L = seg.L ?? (seg.B != null && d != null ? Math.abs(seg.B - d) : null)
    if (L == null) continue
    const dd = dir ?? (seg.B != null && d != null && seg.B < d ? 'down' : 'up')
    const rate = rates?.[dd]
    if (rate == null) { norate = true; continue }
    tried = true
    const exp = dd === 'up' ? r - L * rate / 1200 : r + L * rate / 1200
    const unit = seg.R % 100 === 0 ? 100 : 10
    if (Math.abs(exp - seg.R) < unit) return 'ok'
  }
  return tried ? 'bad' : norate ? 'norate' : null
}

export function parsePairs(note) {
  const out = []
  const re = new RegExp(`계약금\\s*${AMT}[\\s·,/]*잔금\\s*${AMT}`, 'g')
  let m
  while ((m = re.exec(note))) {
    const before = note.slice(Math.max(0, m.index - 40), m.index)
    const stated = [...before.matchAll(new RegExp(`보증금(?:\\s*계)?\\s*${AMT}`, 'g'))].map(x => money(x[1], x[2]))
    out.push({ k: money(m[1], m[2]), j: money(m[3], m[4]), stated: stated.length ? stated[stated.length - 1] : null })
  }
  // 붙어 있지 않은 꼴(계약금 … 다른 글 … 잔금) — 종전 SQL 판처럼 첫 계약금 · 첫 잔금을 한 짝으로
  if (!out.length) {
    const k = new RegExp(`계약금\\s*${AMT}`).exec(note), j = new RegExp(`잔금\\s*${AMT}`).exec(note)
    if (k && j) out.push({ k: money(k[1], k[2]), j: money(j[1], j[2]), stated: null })
  }
  return out
}

// rows = [[announcement_id, deposit, deposit_priority1, extra_note, monthly_rent, rent_priority1], …] · rates = { 공고 id: {up, down} }(없으면 월세 축 「이율 못 읽음」)
export function rentArith(rows, rates = {}) {
  const per = [], mon = []
  let thousandOut = 0, thousandRows = 0
  for (const [a, d, d1, note, r, r1] of rows) {
    const n = note || ''
    const pairs = parsePairs(n)
    const incSeg = parseConv(segment(n, INC, DEC)), decSeg = parseConv(segment(n, DEC, INC))
    const dirless = !incSeg && !decSeg ? parseDirless(n) : []
    const ths = /[0-9]\s*천\s*원/.test(n)
    if (ths) { thousandRows++; if (!pairs.length && !incSeg && !decSeg && !dirless.length) thousandOut++ }
    // ⓓ 월세 축
    const bp = [[d, r], [d1, r1]].filter(([x, y]) => x != null || y != null).map(([x, y]) => [x == null ? null : Number(x), y == null ? null : Number(y)])
    const segs = [[incSeg, 'up'], [decSeg, 'down'], ...dirless.map(x => [x, null])]
    const ms = segs.map(([sg, dir]) => monthCheck(sg, dir, bp, rates[a])).filter(v => v != null)
    if (ms.length) mon.push({ a, ok: ms.filter(v => v === 'ok').length, bad: ms.filter(v => v === 'bad').length, norate: ms.filter(v => v === 'norate').length })
    if (!pairs.length) continue
    const bases = [d, d1].filter(v => v != null).map(Number)
    const pairOk = p => [...bases, p.stated].includes(p.k + p.j)
    const sumBad = !pairs.every(pairOk)
    const p0 = pairs[0]
    const base0 = [...bases, p0.stated].find(v => v === p0.k + p0.j) ?? Number(d)
    const pctBad = Math.abs(p0.k - base0 * 0.05) >= 1000
    // ⓒ 보증금 축 — 한도·결과 둘 다 있는 구간만(종전 규칙)
    const inc = incSeg && incSeg.L != null && incSeg.B != null ? incSeg : null
    const dec = decSeg && decSeg.L != null && decSeg.B != null ? decSeg : null
    const incOk = inc ? bases.some(b => b + inc.L === inc.B) : null
    const decOk = dec ? bases.some(b => b - dec.L === dec.B) : null
    const convOk = incOk == null && decOk == null ? null : (incOk ?? true) && (decOk ?? true)
    per.push({ a, sumBad, pctBad, convOk })
  }
  const any5 = new Map()
  for (const r of per) if (!r.pctBad) any5.set(r.a, true)
  const ids = f => [...new Set(per.filter(f).map(r => r.a))].sort()
  const conv = per.filter(r => r.convOk != null)
  const sum = k => mon.reduce((t, x) => t + x[k], 0)
  return {
    rows: per.length,
    sum_bad: per.filter(r => r.sumBad).length,
    pct_bad: per.filter(r => any5.get(r.a) && r.pctBad && !r.sumBad).length,
    sb_conv_ok: per.filter(r => r.sumBad && r.convOk === true).length,
    sb_no_conv: per.filter(r => r.sumBad && r.convOk == null).length,
    sb_neither: per.filter(r => r.sumBad && r.convOk === false).length,
    conv_n: conv.length,
    conv_bad: conv.filter(r => !r.convOk).length,
    conv_bad_ann: ids(r => r.convOk === false).length,
    // 결손 칸 후보(③) — 공고 목록
    cand_kj: ids(r => r.sumBad && r.convOk === true),            // 계·전환 맞음 → 계약금·잔금 칸
    cand_conv: ids(r => !r.sumBad && r.convOk === false),        // 계·계약금 맞음 → 전환 결과 칸
    cand_conv_rows: per.filter(r => !r.sumBad && r.convOk === false).length,
    ann: ids(r => r.sumBad || (any5.get(r.a) && r.pctBad)),
    conv_ids: ids(r => r.convOk === false),
    // ⓓ 월세 축(구간 단위)
    mon_rows: mon.length,
    mon_ok: sum('ok'),
    mon_bad: sum('bad'),
    mon_norate: sum('norate'),
    mon_ids: [...new Set(mon.filter(x => x.bad).map(x => x.a))].sort(),
    thousand_rows: thousandRows,
    thousand_out: thousandOut,
  }
}

// 어긋남 공고(합·5%·전환) 중 ⚠️ 「임대조건 표기」 계열 정책 행이 없는 공고(2026-11-12 · 우편함 「코드·운영 — 서울 실행 EF 공용 길 …」 5 · claude.ai 판정).
//   ⚠️ 계열 = category 에 「⚠」 ∧ (category 또는 content_raw 앞 200자에 임대조건 · 임대보증금 · 최대전환 · 전환 · 계약금 · 잔금).
//   같은 공고 id 의 정책 행만 본다(묶음 펼침 없음 — 분석이 그 공고에 ⚠️ 를 단다). 결과 = ⚠️ 없는 공고 id 배열.
export const rentWarnMissingSql = ids => `select coalesce(json_agg(x order by x), '[]'::json) j from unnest(array[${ids.map(i => `'${String(i).replace(/'/g, "''")}'`).join(',') || "''"}]::text[]) x
  where x <> '' and not exists (select 1 from public.announcement_policies p where p.announcement_id = x and p.category ~ '⚠'
    and (p.category ~ '임대조건|임대보증금|최대전환|전환|계약금|잔금' or left(p.content_raw, 200) ~ '임대조건|임대보증금|최대전환|계약금|잔금'))`

// 세대 행 — 계약금·잔금 짝(원·천원) 또는 전환 결과 월임대료가 있는 비고
export const RENT_ARITH_SQL = `select coalesce(json_agg(json_build_array(announcement_id, deposit, deposit_priority1, extra_note, monthly_rent, rent_priority1)), '[]'::json) j
  from public.housing_units where (deposit is not null or monthly_rent is not null) and (
    (extra_note ~ '계약금\\s*[\\d,]+\\s*(천\\s*)?원' and extra_note ~ '잔금\\s*[\\d,]+\\s*(천\\s*)?원')
    or (extra_note ~ '전환|증액|감액' and extra_note ~ '월(\\s*임대료)?\\s*:?\\s*[\\d,]+\\s*원'))`

// 이율 재료 — 전환 비고가 있는 공고의 정책 행 중 이율 문장 꼴만(화면 zfConvRates 와 같은 행을 읽는다)
export const RENT_RATE_SQL = `select coalesce(json_agg(json_build_array(p.announcement_id, p.category, p.content_raw)), '[]'::json) j
  from public.announcement_policies p
  where p.content_raw ~ '전환\\s*시\\s*이율|전환이율'
    and p.announcement_id in (select distinct announcement_id from public.housing_units where extra_note ~ '전환|증액|감액')`

export function ratesByAnn(rows) {
  const g = {}
  for (const [a, category, content_raw] of rows) (g[a] ||= []).push({ category, content_raw })
  return Object.fromEntries(Object.entries(g).map(([a, rs]) => [a, parseRates(rs)]))
}

export function rentArithValue(c) {
  const tail = (a, k = 6) => a.slice(0, k).map(i => '…' + String(i).slice(-5)).join(' · ') + (a.length > k ? ` 외 ${a.length - k}` : '')
  return `${c.rows}행 중 합 어긋남 ${c.sum_bad}(계·전환 맞음 ${c.sb_conv_ok} · 전환 칸 없음 ${c.sb_no_conv} · 둘 다 ${c.sb_neither}) · 5% 어긋남 ${c.pct_bad}`
    + ` · 전환 칸 ${c.conv_n} 중 어긋남 ${c.conv_bad}(${c.conv_bad_ann}공고)`
    + ` · 결손 칸 후보 — 계약금·잔금 칸 ${c.cand_kj.length}공고${c.cand_kj.length ? '(' + tail(c.cand_kj) + ')' : ''}`
    + ` / 전환 결과 칸 ${c.cand_conv_rows}행 · ${c.cand_conv.length}공고${c.cand_conv.length ? '(' + tail(c.cand_conv) + ')' : ''}`
    + ` · 월세 축 ${c.mon_ok + c.mon_bad + c.mon_norate}구간 중 맞음 ${c.mon_ok} · 다름 ${c.mon_bad}(${c.mon_ids.length}공고${c.mon_ids.length ? ' — ' + tail(c.mon_ids) : ''}) · 이율 못 읽음 ${c.mon_norate}`
    + ` · 천원 비고 ${c.thousand_rows}행 중 판정 밖 ${c.thousand_out}`
}

// 🔵 2026-12-09(우편함 「코드·운영 — 12-09 셋째 묶음」 4) — 운영 점검은 두 조회를 한 왕복으로 부른다(j = RENT_ARITH_SQL · jr = RENT_RATE_SQL · 값 바뀜 0).
export const RENT_BOTH_SQL = `select (select j from (${RENT_ARITH_SQL}) a) as j, (select j from (${RENT_RATE_SQL}) b) as jr`
