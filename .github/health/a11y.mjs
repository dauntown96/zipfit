// 접근성 검사(axe-core) — 화면 점검(A)의 한 항목 · 혼자 돌려 D-3 단계 PR 을 재는 도구(2026-10-12 · 우편함 「코드 — Claude Code 장비 정비」 1).
//   이 파일·기준선만 고친 PR 에도 PR 단계 화면 점검(screen)이 붙는다(health-screen.yml pull_request.paths · 2026-11-17).
// 🔴 읽기만 한다. 여섯 상태(390 추천 첫 화면 · 390 공고 탭 · 390 카드 하나 펼침 · 1280 공고 탭 · 390 공고 탭 어둡게 · 390 매칭 결과)를 열어
//    axe-core 규칙(WCAG 2.0·2.1 A·AA)으로 위반을 세고, 기준선(a11y-baseline.json)과 견준다.
// 🔴 처음엔 경고(⚠️)만 — 기준선보다 늘면 warn · 실패(fail) 승격은 D-3 끝난 뒤 claude.ai 판정(원칙 33 판정표).
//    「늘었다」 = 그 상태에 기준선에 없던 규칙 id 가 생겼거나 · 같은 규칙의 위반 요소 수가 기준선 + max(3, 기준선의 20%)를 넘음
//    (요소 수는 그날 카드 수에 따라 흔들리므로 여유를 둔다).
// 쓰는 법(컨테이너 · D-3 단계 PR 을 잴 때):
//   🔴 playwright 판은 컨테이너에 깔린 Chromium(/opt/pw-browsers)과 맞는 판을 쓴다 — `node -e "console.log(require('playwright/package.json').version)"`(전역)로 본 판을
//      아래 npm i 에 그대로 적는다(다른 판이면 브라우저를 못 찾는다 · `playwright install` 은 하지 않는다 · 2026-12-08 #1477 회신 2 ⑦ 1). 러너는 health-screen.yml 이 고정한 판.
//   mkdir -p /tmp/ax && cd /tmp/ax && npm i playwright@<위 판> @axe-core/playwright@4.13.0 axe-core@4.13.0
//   ln -sfn /tmp/ax/node_modules /home/user/zipfit/.github/health/node_modules     # ESM 은 NODE_PATH 를 안 본다 — 잰 뒤 지운다
//   node /home/user/zipfit/.github/health/a11y.mjs                    # 배포본(kkokzip.com)
//   node /home/user/zipfit/.github/health/a11y.mjs --local            # 저장소 index.html(127.0.0.1 임시 서버 · ?ui=d3 같은 쿼리는 --query)
//   node /home/user/zipfit/.github/health/a11y.mjs --write-baseline   # 기준선을 새로 쓴다(🔴 claude.ai 판정 뒤에만)
//   --mode each                                                        # 종전 방식(상태마다 새 문맥) — 쪽 둘 방식과 견줄 때(2026-11-22)
import fs from 'fs'
import http from 'http'
import path from 'path'
import { fileURLToPath } from 'url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
export const BASELINE_PATH = path.join(HERE, 'a11y-baseline.json')
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']

const waitList = async page => {
  await page.waitForFunction(() => typeof noticeData !== 'undefined' && noticeData.length > 0, null, { timeout: 60000 })
}
const toTab = (page, n) => page.evaluate(n => goMain(n), n)

// detail-390 고정 표본(2026-12-01 서른여덟째 4) — 나주용산1 영구임대 예비입주자(분석 완료 · 블록 1 · 세대 4 · 마감 2027-01-15).
//   고른 까닭: 마감이 먼 분석 끝 대표 중 기준선에 「색 회귀」(❌)를 만들지 않는 카드(2026-12-01 로컬 재측 — 처음 보는 꼴 p.map-src ⚠️ 1 · main 과 같음).
//   군산 상시 …20453(블록 7 · 2027-07-31)은 div.poi-loading 새 글자색(❌ — 기준선은 표시층 몫)이라 뺐다. 2027-01-15 뒤에는 대체(첫 카드)로 돈다 — 그 전에 바꾼다.
export const DETAIL_SAMPLE = '2015122300021159'
export let lastDetailCard = null   // { id, fallback } — 마지막 measure 의 detail-390 이 편 카드(screen-check 가 값 줄에 싣는다)

// 상태 이름 → [화면 너비, 어둡게, 준비 함수]
export const STATES = [
  ['home-390', 390, false, async page => { await toTab(page, 1); await page.waitForTimeout(2500) }],
  ['notices-390', 390, false, async page => { await toTab(page, 2); await page.waitForTimeout(3500) }],
  ['detail-390', 390, false, async page => {
    await toTab(page, 2); await page.waitForTimeout(3500)
    // 🔵 2026-12-01(우편함 「코드·운영 — 서른여덟째」 4 · 판 T ⑦ 1) — 「그날 첫 카드」 대신 고정 표본 카드를 편다.
    //    첫 카드는 새 공고가 들어올 때마다 바뀌어 같은 코드에서도 detail 상태가 처음 보는 꼴을 만났다(판 T PR — 11:30 수집된 MYHOME 21629_1).
    //    표본 = DETAIL_SAMPLE(위 상수 주석). 화면의 zfOpenNoticeByKey 와 같은 길(그 행의 쪽으로 넘겨 toggleDetail).
    //    목록에 없으면(닫힘·숨김) 종전처럼 첫 카드로 재고 lastDetailCard.fallback 에 남긴다 — 그때 이 상수를 「분석 끝 ∧ 마감 먼 열린 대표」로 바꾼다.
    lastDetailCard = await page.evaluate(aid => {
      const pick = () => {
        if (typeof noticeFiltered === 'undefined' || typeof renderNoticeList !== 'function' || typeof zfCardKey !== 'function') return null
        const row = noticeFiltered.find(n => String(n['announcement_id']) === aid)
        if (!row) return null
        noticePage = Math.floor(noticeFiltered.indexOf(row) / noticePageSize) + 1
        renderNoticeList(noticeFiltered, noticeData.length)
        const cardId = 'ncard-' + zfCardKey(aid)
        const el = cardElFor(cardId)
        if (!el) return null
        toggleDetail(cardId, el, 'test'); return { id: aid, fallback: false }
      }
      const got = pick()
      if (got) return got
      const c = [...document.querySelectorAll('.hcard')].find(e => e.offsetParent !== null)
      if (!c) return null
      const id = c.getAttribute('data-card-id') || (c.querySelector('[id^="ncard-"]') || {}).id || c.id
      if (typeof toggleDetail === 'function' && id && typeof cardElFor === 'function') toggleDetail(id, cardElFor(id), 'test')
      else c.click()
      return { id: c.getAttribute('data-announcement-id') || id, fallback: true }
    }, process.env.A11Y_DETAIL_SAMPLE || DETAIL_SAMPLE)
    if (!lastDetailCard) throw new Error('펼칠 카드가 없다')
    await page.waitForTimeout(5000)
  }],
  ['notices-1280', 1280, false, async page => { await toTab(page, 2); await page.waitForTimeout(3500) }],
  ['notices-390-dark', 390, true, async page => { await page.evaluate(() => setTheme('dark', true)); await toTab(page, 2); await page.waitForTimeout(3500) }],
  // 🔵 2026-10-13(우편함 「코드 — 열린 카드 오표시·오답·놓침」 0장 · 원칙 33) — 매칭 결과(추천 탭 ② 주택 매칭 · 지역·유형 고르지 않고 「맞춤 주택 찾기」).
  //    정렬 선택 칸(#matchSortSel)·선택 칩·건수 줄이 이 상태에만 보인다(1회차 실사용에서 critical select-name 이 여기서만 나왔다).
  ['match-390', 390, false, async page => {
    await page.evaluate(() => { goMain(1); goStep(2); return matchHouses() })
    await page.waitForFunction(() => { const r = document.getElementById('match-result'); return r && !r.classList.contains('hidden') && !/찾는 중/.test(r.innerText) }, null, { timeout: 30000 })
    await page.waitForTimeout(2500)
  }],
]

// 🔵 2026-11-10(우편함 「코드·운영 — 시각 회귀 장치 … + axe 대비 「미완」 셈」 2) — axe 가 대비를 판정하지 못한 요소(incomplete 의 color-contrast ·
//    배경 그림·겹침·반투명 등)도 센다. 그중 글자색·배경색을 읽어 4.5:1(큰 글자 3:1) 밑으로 계산된 것이 실제 미달이다(2026-11-10 span.zf-rent-basis #777 ·
//    초록 글자 #1D9E75 — 둘 다 violations 가 아니라 incomplete 에 있었다).
//    판정 단위는 노드 수가 아니라 「갈래」 = 요소 꼴(태그.첫 클래스) · 글자색 — 노드 수는 그날 카드 수에 따라 흔들린다. 기준선에 없는 갈래가 생기면 실패(compare).
//    고치는 것은 설계 ④ 색 뜻 표 뒤 표시층 — 그때 갈래가 줄면 기준선을 다시 쓴다.
//    🔵 2026-12-08(우편함 「코드·운영 — 12-08 묶음」 ② 4 · #1477 회신 2 ⑦ 1) — 손 측정(handContrast): axe 가 「미완」으로 둔 노드의 글자색(계산된 color)과
//      조상 바탕(처음 만나는 불투명 background-color · 반투명은 그 위에 겹쳐 셈)으로 대비를 직접 셈한다. 바탕 그림(background-image)·반투명 글자·
//      바탕 있는 ::before/::after 를 만나면 「못 셈」(null). 누름 칸을 넓히는 빈 ::before/::after(content 만 있고 바탕 투명)는 글자 대비와 무관해 건너뛴다.
//      갈래의 hand = 'ok'(노드 전부 기준 이상 — 4.5:1 · 큰 글자 3:1) · 'low'(하나라도 밑) · null(못 셈 섞임).
//      compare: 「처음 보는 요소 꼴」 중 hand 'ok' 는 ⚠️ 대신 값 줄 「손 측정 통과」 셈으로만(기준선 파일·색 회귀 ❌ 규칙은 그대로).
export function contrastKinds (incomplete, colors = {}, hand = {}) {
  const v = (incomplete || []).find(x => x.id === 'color-contrast')
  const kinds = {}
  for (const n of (v && v.nodes) || []) {
    const d = (n.any || []).find(c => c.id === 'color-contrast')?.data || {}
    const html = String(n.html || '')
    const tag = (html.match(/^<([a-z0-9-]+)/i) || [])[1] || '?'
    const cls = (html.match(/class="([^" ]+)/) || [])[1]
    const fg = d.fgColor || colors[(n.target || [])[0]] || '?'
    const k = `${tag}${cls ? '.' + cls : ''}|${String(fg).toLowerCase()}`
    const e = kinds[k] || (kinds[k] = { nodes: 0, ratio: d.contrastRatio ?? null, bg: d.bgColor || null, why: d.messageKey || null })
    e.nodes++
    const h = hand[(n.target || [])[0]]
    const hv = !h || h.ratio == null ? null : h.ratio >= h.need ? 'ok' : 'low'
    e.hand = e.nodes === 1 ? hv : (e.hand === 'low' || hv === 'low') ? 'low' : (e.hand === 'ok' && hv === 'ok') ? 'ok' : null
    if (h && h.ratio != null) e.hand_min = Math.min(e.hand_min ?? Infinity, Math.round(h.ratio * 100) / 100)
  }
  return kinds
}

// 손 측정 — 페이지 안에서 돈다(page.evaluate 에 넘긴다). 선택자 → { ratio, need } · 못 셈이면 ratio null.
export function handContrastInPage (sels) {
  const parse = c => { const m = String(c).match(/[\d.]+/g) || []; return m.length >= 3 ? [+m[0], +m[1], +m[2], m.length > 3 ? +m[3] : 1] : null }
  const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) }
  const over = (top, under) => { const a = top[3]; return [0, 1, 2].map(i => top[i] * a + under[i] * (1 - a)).concat(1) }
  const pseudoBg = e => [':before', ':after'].some(ps => { const st = getComputedStyle(e, ps); if (!st.content || st.content === 'none') return false
    const b = parse(st.backgroundColor); return (b && b[3] > 0) || (st.backgroundImage && st.backgroundImage !== 'none') })
  const one = s => {
    let e = null; try { e = document.querySelector(s) } catch (_) {}
    if (!e) return { ratio: null, need: 4.5, why: '없음' }
    const cs = getComputedStyle(e), fg = parse(cs.color)
    if (!fg || fg[3] < 1) return { ratio: null, need: 4.5, why: '반투명 글자' }
    const px = parseFloat(cs.fontSize) || 16, bold = (parseInt(cs.fontWeight) || 400) >= 700
    const need = (px >= 24 || (bold && px >= 18.66)) ? 3 : 4.5
    const layers = []
    for (let x = e; x; x = x.parentElement) {
      const st = getComputedStyle(x)
      if (st.backgroundImage && st.backgroundImage !== 'none') return { ratio: null, need, why: '바탕 그림' }
      if (pseudoBg(x)) return { ratio: null, need, why: '바탕 있는 ::before/::after' }
      if (parseFloat(st.opacity) < 1) return { ratio: null, need, why: '투명도' }
      const b = parse(st.backgroundColor)
      if (b && b[3] > 0) { layers.push(b); if (b[3] >= 1) break }
    }
    let bg = [255, 255, 255, 1]
    if (layers.length && layers[layers.length - 1][3] >= 1) bg = layers.pop()
    for (let i = layers.length - 1; i >= 0; i--) bg = over(layers[i], bg)
    const L1 = lum(fg), L2 = lum(bg)
    return { ratio: (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05), need }
  }
  return Object.fromEntries(sels.map(s => [s, one(s)]))
}

// 🔵 2026-11-23(우편함 「표시층 — 기술 판 …」 4) — 흐르는 요소(전광판)를 멈춘 꼴로 잰다. 전광판 띠가 흐르는 동안 재면 그 순간 화면 안에 든 항목만
//    axe 가 대비 「미완」으로 세어, 같은 화면이 재는 때마다 갈래가 켜졌다 꺼졌다 했다(11-23 a.zf3-nl — 3.1초 간격 14번 중 2번).
//    화면에 있는 길 그대로: 멈춤 단추와 같은 zf3TogglePause(한 줄 꼴 넘김도 멈춤) → 띠 움직임(Web Animations)을 처음 자리로 되감고 멈춤.
//    화면 함수가 없으면(옛 배포본 · 전광판 없는 상태) 아무것도 안 한다. 사용자 화면은 바꾸지 않는다(점검 브라우저 안에서만).
export async function freezeMarquee (page) {
  await page.evaluate(() => {
    try { if (typeof zf3TogglePause === 'function' && typeof zf3Paused !== 'undefined' && !zf3Paused) zf3TogglePause() } catch (_) {}
    for (const a of (document.getAnimations ? document.getAnimations() : [])) {
      const t = a.effect && a.effect.target
      if (t && t.closest && t.closest('.zf3-mq, .zf3-view, .zf3-track')) { try { a.pause(); a.currentTime = 0 } catch (_) {} }
    }
  }).catch(() => {})
}

// 한 상태를 잰다(페이지는 이미 그 상태) → { rules, contrast_incomplete }
async function axeState (page, AxeBuilder) {
  await freezeMarquee(page)
  const res = await new AxeBuilder({ page }).withTags(TAGS).analyze()
  const rules = {}
  for (const v of res.violations) {
    rules[v.id] = { impact: v.impact, nodes: v.nodes.length, sample: (v.nodes[0]?.target || []).join(' ').slice(0, 90) }
  }
  // 대비 미완 노드의 글자색은 axe 가 데이터로 주지 않는다(pseudoContent 등) — 같은 노드의 계산된 color 를 페이지에서 읽어 갈래 열쇠에 넣는다.
  const ci = (res.incomplete || []).find(x => x.id === 'color-contrast')
  const sels = [...new Set(((ci && ci.nodes) || []).map(n => (n.target || [])[0]).filter(t => typeof t === 'string'))]
  const colors = sels.length ? await page.evaluate(ss => Object.fromEntries(ss.map(s => {
    let c = null
    try { const e = document.querySelector(s); if (e) { const m = getComputedStyle(e).color.match(/\d+(\.\d+)?/g) || []; c = '#' + m.slice(0, 3).map(x => Math.round(+x).toString(16).padStart(2, '0')).join('') } } catch (_) {}
    return [s, c]
  })), sels) : {}
  const hand = sels.length ? await page.evaluate(handContrastInPage, sels).catch(() => ({})) : {}
  return { rules, contrast_incomplete: contrastKinds(res.incomplete, colors, hand) }
}

// 🔵 2026-11-22(우편함 「표시층 — 화면 점검 가볍게」 2) — 여섯 상태를 쪽 둘에서 잰다(종전 상태마다 새 문맥 · 쪽 여섯).
//    390 쪽 하나가 home → notices → match → notices(어둡게) → detail 차례로 상태만 바꾸고, 1280 쪽 하나가 notices-1280 을 잰다.
//    차례는 앞 상태가 뒤 상태에 남기는 것이 없게 골랐다 — 매칭은 추천 탭 안(공고 탭 그대로) · 어둡게는 재고 곧바로 밝게로 되돌림 · 카드 펼침(detail)은 맨 끝.
//    판정 뜻(상태 여섯 · 규칙 · 대상 · 기준선)은 그대로 — 2026-11-22 같은 판에서 종전 방식(mode 'each')과 위반 목록 대조(회신 표).
const SHARED_ORDER = [
  [390, ['home-390', 'notices-390', 'match-390', 'notices-390-dark', 'detail-390']],
  [1280, ['notices-1280']],
]
const byName = Object.fromEntries(STATES.map(s => [s[0], s]))

// browser 하나로 여섯 상태를 잰다 → { state: { rules: { id: { impact, nodes, sample } }, err? } }
//   prepCtx(ctx) — 문맥마다 먼저 걸 것(화면 점검은 목록 RPC 대역을 건다 · 2026-11-22) · mode 'each' = 종전(상태마다 새 문맥)
export async function measure (browser, url, { AxeBuilder, prepCtx = null, mode = 'shared' }) {
  const out = {}
  const open = async (width, dark) => {
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: 'block', locale: 'ko-KR', timezoneId: 'Asia/Seoul', colorScheme: dark ? 'dark' : 'light' })
    // 점검은 운영 이용 기록에 쓰지 않는다(screen-check 와 같은 이유 · 고지 회차 1 · 6)
    await ctx.route(/\/rest\/v1\/usage_events(\?|$)/, r => r.fulfill({ status: 201, body: '' }))
    if (prepCtx) await prepCtx(ctx)
    const page = await ctx.newPage()
    await page.goto(url, { waitUntil: 'networkidle', timeout: 90000 })
    await waitList(page)
    return { ctx, page }
  }
  if (mode === 'each') {
    for (const [name, width, dark, prep] of STATES) {
      let ctx = null
      try {
        const o = await open(width, dark); ctx = o.ctx
        await prep(o.page)
        out[name] = await axeState(o.page, AxeBuilder)
      } catch (e) {
        out[name] = { err: String(e).slice(0, 200) }
      } finally {
        if (ctx) await ctx.close()
      }
    }
    return out
  }
  for (const [width, names] of SHARED_ORDER) {
    let ctx = null, page = null, openErr = null
    try { const o = await open(width, false); ctx = o.ctx; page = o.page } catch (e) { openErr = String(e).slice(0, 200) }
    for (const name of names) {
      if (openErr) { out[name] = { err: openErr }; continue }
      const [, , dark, prep] = byName[name]
      try {
        if (dark) await page.emulateMedia({ colorScheme: 'dark' })
        await prep(page)
        out[name] = await axeState(page, AxeBuilder)
      } catch (e) {
        out[name] = { err: String(e).slice(0, 200) }
      } finally {
        // 어둡게는 그 상태만 — 다음 상태 전에 밝게로 되돌린다
        if (dark) { await page.evaluate(() => setTheme('light', true)).catch(() => {}); await page.emulateMedia({ colorScheme: 'light' }).catch(() => {}) }
      }
    }
    if (ctx) await ctx.close()
  }
  // 결과 차례는 STATES 차례(기준선 파일과 같은 꼴)
  return Object.fromEntries(STATES.map(s => [s[0], out[s[0]]]).filter(([, v]) => v))
}

// 기준선과 견준다 → { status: 'pass'|'warn'|'fail', value, increased: [...] }
// 🔴 2026-10-13(우편함 「코드 — 카드 머리 세대수」 0장 1 · claude.ai 판정 「critical 승격」) — critical 이 하나라도 있으면 fail 이다
//    (런칭 조건 ① 잣대 · 배포 v201 다섯 상태 위반 0 에서 승격). 그 밖의 늘어남·못 잰 상태는 종전대로 경고다.
export function compare (got, baseline) {
  if (!baseline) return { status: 'warn', value: '기준선 파일 없음', increased: [] }
  const inc = [], errs = []
  let total = 0
  for (const [st, r] of Object.entries(got)) {
    if (r.err) { errs.push(`${st}: ${r.err.slice(0, 80)}`); continue }
    const base = (baseline.states || {})[st]?.rules || {}
    for (const [id, v] of Object.entries(r.rules)) {
      total += v.nodes
      const b = base[id]
      if (!b) inc.push(`${st} 새 규칙 ${id}(${v.impact} · ${v.nodes} · ${v.sample})`)
      else if (v.nodes > b.nodes + Math.max(3, Math.ceil(b.nodes * 0.2))) inc.push(`${st} ${id} ${b.nodes}→${v.nodes}`)
    }
  }
  // 대비 「미완」 갈래 — 기준선(states[st].contrast_incomplete)에 없는 갈래 = 실패 · 기준선에 그 칸 자체가 없으면 경고(아직 안 잼)
  //    · 기준선에 있는 요소 꼴(태그.클래스)인데 글자색이 새로우면 = 색 회귀 → 실패(그 요소의 색이 바뀌었다 — 데이터와 무관하게 정해진다)
  //    · 요소 꼴 자체가 처음이면 → 경고(그날 카드 구성에 따라 처음 나타날 수 있다 — 새 화면이면 기준선을 다시 쓴다)
  const newKinds = [], newTags = [], noBase = [], handOk = []
  let ciTotal = 0
  const allBase = Object.values(baseline.states || {}).map(x => x.contrast_incomplete || {})
  const baseTags = new Set(allBase.flatMap(x => Object.keys(x).map(k => k.split('|')[0])))
  const baseKeys = new Set(allBase.flatMap(x => Object.keys(x)))
  for (const [st, r] of Object.entries(got)) {
    if (r.err || !r.contrast_incomplete) continue
    const bk = (baseline.states || {})[st]?.contrast_incomplete
    for (const [k, v] of Object.entries(r.contrast_incomplete)) {
      ciTotal += v.nodes
      if (!bk) { noBase.push(st); continue }
      if (baseKeys.has(k)) continue   // 다른 상태에서라도 아는 갈래면 같은 것
      if (baseTags.has(k.split('|')[0])) newKinds.push(`${st} ${k}(${v.nodes})`)
      else if (v.hand === 'ok') handOk.push(`${st} ${k}(${v.nodes} · 손 ${v.hand_min})`)
      else newTags.push(`${st} ${k}(${v.nodes}${v.hand === 'low' ? ' · 손 측정 미달 ' + v.hand_min : ''})`)
    }
  }
  const rulesNow = new Set(Object.values(got).flatMap(r => Object.keys(r.rules || {})))
  // 🔵 2026-10-12(우편함 「표시층 — 런칭 전 남은 화면 일」 2) — critical 은 규칙·상태까지 줄에 적는다(런칭 조건 ① 잣대 · 결과물 파일을 열지 않고 로그에서 확인)
  const crit = Object.entries(got).flatMap(([st, r]) => Object.entries(r.rules || {}).filter(([, v]) => v.impact === 'critical').map(([id, v]) => `${id} ${v.nodes}(${st})`))
  const kindsNow = new Set(Object.values(got).flatMap(r => Object.keys(r.contrast_incomplete || {})))
  const head = `위반 규칙 ${rulesNow.size}종 · 요소 ${total} · critical ${crit.length ? crit.join(', ') : '0'} · 대비 미완 갈래 ${kindsNow.size}(요소 ${ciTotal})`
    + (handOk.length ? ` · 처음 보는 꼴 손 측정 통과 ${handOk.length}(${handOk.slice(0, 2).join(' / ')})` : '')
  if (crit.length) return { status: 'fail', value: `${head} · critical 은 실패`, increased: inc }
  if (newKinds.length) return { status: 'fail', value: `${head} · 대비 미완 색 회귀(아는 요소에 새 글자색) ${newKinds.length}: ${newKinds.slice(0, 4).join(' / ')}`, increased: inc.concat(newKinds) }
  if (noBase.length) inc.push(`대비 미완 기준선 없음(${[...new Set(noBase)].join(', ')})`)
  if (newTags.length) inc.push(`대비 미완 처음 보는 요소 꼴 ${newTags.length}: ${newTags.slice(0, 3).join(' / ')}`)
  if (errs.length) return { status: 'warn', value: `${head} · 못 잰 상태 ${errs.length}: ${errs.join(' / ')}`, increased: inc }
  if (inc.length) return { status: 'warn', value: `${head} · 기준선보다 늚 ${inc.length}: ${inc.slice(0, 4).join(' / ')}`, increased: inc }
  return { status: 'pass', value: `${head} · 기준선 이내`, increased: [] }
}

export function loadBaseline () {
  try { return JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8')) } catch (_) { return null }
}

// ── 혼자 돌릴 때 ──
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2)
  const local = argv.includes('--local')
  const qi = argv.indexOf('--query')
  const query = qi >= 0 ? argv[qi + 1] : ''
  const { chromium } = await import('playwright')
  const AxeBuilder = (await import('@axe-core/playwright')).default
  let server = null, url = 'https://kkokzip.com/'
  if (local) {
    const root = path.resolve(HERE, '..', '..')
    server = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html'
      const f = path.join(root, p)
      if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end() }
      const ext = path.extname(f)
      res.writeHead(200, { 'content-type': { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png' }[ext] || 'application/octet-stream' })
      fs.createReadStream(f).pipe(res)
    })
    await new Promise(r => server.listen(0, '127.0.0.1', r))
    url = `http://127.0.0.1:${server.address().port}/`
  }
  url += (query ? (query.startsWith('?') ? query : '?' + query) : '?a11y=' + Date.now())
  const browser = await chromium.launch()
  const mi = argv.indexOf('--mode')
  const got = await measure(browser, url, { AxeBuilder, mode: mi >= 0 ? argv[mi + 1] : 'shared' })
  await browser.close()
  if (server) server.close()
  if (argv.includes('--write-baseline')) {
    fs.writeFileSync(BASELINE_PATH, JSON.stringify({ _at: new Date().toISOString(), _url: url.replace(/\?.*$/, ''), _axe: '4.13.0', _tags: TAGS, states: got }, null, 1) + '\n')
    console.log('기준선을 썼다 →', BASELINE_PATH)
  }
  const c = compare(got, loadBaseline())
  console.log(JSON.stringify({ url, ...c, states: got }, null, 1))
}
