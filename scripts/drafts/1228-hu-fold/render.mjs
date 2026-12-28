// 시안 렌더 + 판정(읽기만) — node render.mjs <공고 id> <안 0|1|2> <폭> <light|dark> <그림 폴더>. 안 0 = 지금 화면(견줌용).
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { routeKkokzip } from '../../render-kkokzip-route.mjs'
import { stubListRpc } from '../../render-list-stub.mjs'
const { chromium } = createRequire(import.meta.url)('playwright')
const [id, v, w, theme, out] = process.argv.slice(2)
const V = Number(v), W = Number(w), dark = theme === 'dark'
const b = await chromium.launch()
const c = await b.newContext({ viewport: { width: W, height: W >= 1200 ? 3600 : 900 }, deviceScaleFactor: 2, serviceWorkers: 'block', locale: 'ko-KR', timezoneId: 'Asia/Seoul', colorScheme: theme })
const p = await c.newPage(), errs = []
p.on('pageerror', e => errs.push(String(e).slice(0, 200)))
await routeKkokzip(p); await stubListRpc(p)
// 세대 응답을 그대로 엿본다 — 판정의 기대값은 화면 함수가 아니라 이 응답에서 센다
const rows = []
p.on('response', async r => { if(/housing_units\?.*order=deposit/.test(r.url()) && r.ok()) try { (await r.json()).forEach(x => { if(!rows.some(y => y.id === x.id)) rows.push(x) }) } catch {} })
if(V) await p.addInitScript(`window.HB_DRAFT=${V};document.addEventListener('DOMContentLoaded',()=>{const s=document.createElement('script');s.textContent=${JSON.stringify(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'overlay.js'), 'utf8'))};document.body.appendChild(s)})`)
await p.goto('https://kkokzip.com/?n=' + id, { waitUntil: 'domcontentloaded', timeout: 60000 })
await p.waitForSelector('.hu-wrap', { state: 'attached', timeout: 45000 })
if(dark) await p.evaluate(() => { document.body.classList.add('theme-dark') })
await p.waitForTimeout(3500)
const el = p.locator('.hu-wrap').first()
const h = () => el.evaluate(e => Math.round(e.getBoundingClientRect().height))
// 화면에 붙어 다니는 줄(아래 탭 · 목록 머리 · 맨 위로)은 긴 그림 가운데를 가리므로 그림에서만 숨긴다
const hide = () => p.evaluate(() => document.querySelectorAll('body *').forEach(e => { if(['fixed', 'sticky'].includes(getComputedStyle(e).position) && !e.closest('.hu-wrap') && !e.querySelector('.hu-wrap')) e.style.setProperty('visibility', 'hidden', 'important') }))
await hide()
const shot = async (loc, name) => { await hide(); if(out) await loc.screenshot({ timeout: 12000, path: join(out, `${id.slice(-5)}-v${V}-${W}-${theme}-${name}.png`) }) }
await el.evaluate(e => { e.open = true })
await p.waitForTimeout(400)
const R = { id, V, W, theme, title: await el.locator('.hu-title').innerText(), h_fold: await h() }
await shot(el, 'fold')
// 건물 모두 보이게(더 보기 끝까지)
for(let i = 0; i < 30 && await el.locator('.hu-more-btn').count(); i++) await el.locator('.hu-more-btn').first().evaluate(x => x.click())
R.h_fold_all = await h(); R.buildings = await el.locator('.hu-list > .hu-group').count()
// 키보드 — 가장 큰 건물 머리에 초점을 두고 Enter 로 펴고 접고, Space 로 편다
const big = await el.evaluate(e => { const n = x => parseInt((x.querySelector('.hb-n,.hu-group-count') || {}).textContent); const g = [...e.querySelectorAll('.hu-list > .hu-group')]; return g.indexOf(g.slice().sort((a, b) => n(b) - n(a))[0]) })
const G = el.locator('.hu-list > .hu-group').nth(big)
if(V){
  const s = G.locator('> summary'), open = () => G.evaluate(e => e.open)
  await s.focus(); await p.keyboard.press('Enter'); const a = await open(); await p.keyboard.press('Enter'); const bb = await open(); await p.keyboard.press('Space'); const cc = await open()
  R.keyboard = a && !bb && cc
} else { R.keyboard = await G.locator('.hu-group-head').evaluate(x => x.tabIndex >= 0); await G.locator('.hu-group-head').evaluate(x => x.click()) }
await p.waitForTimeout(700)
R.h_big = await G.evaluate(e => Math.round(e.getBoundingClientRect().height)); await shot(G, 'big')
// 값 여럿인 건물 하나(값 묶음을 하나 편 꼴)
if(V === 1) await G.locator('.hb-v').first().evaluate(e => { e.open = true }), await shot(G, 'big-v')
// 전부 펼침
await el.evaluate(e => { e.querySelectorAll('.hu-list > .hu-group').forEach(g => { if('open' in g) g.open = true; else { const y = g.querySelector('.hu-group-body'); if(y.style.display !== 'block') g.querySelector('.hu-group-head').click() } }) })
await p.waitForTimeout(700)
if(V === 1) await el.evaluate(e => e.querySelectorAll('.hu-list .hb-v').forEach(d => { d.open = true }))
await p.waitForTimeout(300); R.h_open_all = await h()
if(V) {
  const second = el.locator('.hu-list > .hu-group').nth(await el.evaluate(e => { const g = [...e.querySelectorAll('.hu-list > .hu-group')]; const n = g.map(x => x.querySelectorAll('.hb-v,.hb2-r').length); return n.indexOf(Math.max(...n)) }))
  await shot(second, 'many')
}
R.past = await el.locator(':scope > .hu-past > .hu-past-title').allInnerTexts()
const P = el.locator(':scope > .hu-past').first()
if(await P.count()){
  await P.evaluate(e => { e.open = true }); await p.waitForTimeout(400)
  R.h_past = await P.evaluate(e => Math.round(e.getBoundingClientRect().height)); if(V) await shot(P, 'past')
  await P.evaluate(e => e.querySelectorAll('details').forEach(d => { d.open = true })); await p.waitForTimeout(400)
  R.h_past_all = await P.evaluate(e => Math.round(e.getBoundingClientRect().height))
}
// ── 판정 ──
R.judge = await p.evaluate(({ id, rows, V }) => {
  const N = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim(), wrap = document.querySelector('.hu-wrap'), out = {}, HB_PAST = window.HB_PAST || []
  const T = N(wrap.textContent)
  const mine = rows.filter(r => r.announcement_id === id), won = v => v == null ? '확인 필요' : Number(v).toLocaleString() + '원'
  if(V){
    const seen = {}, want = {}, add = (o, k) => { o[k] = (o[k] || 0) + 1 }
    wrap.querySelectorAll('.hu-list > .hu-group').forEach(g => { const nm = N(g.querySelector('.hb-t').textContent); g.querySelectorAll('.hb-v,.hb2-r').forEach(r => { const pr = N([...r.querySelectorAll(':scope > summary > .hb-l, :scope > .hb2-p > .hb-l')].map(x => { const y = x.cloneNode(true); y.querySelectorAll('.hu-sqm').forEach(z => z.remove()); return y.textContent }).join(' ')), ar = N(r.querySelector('b').textContent); r.querySelectorAll('.hb-ho').forEach(h => add(seen, [nm, ar, pr, N(h.textContent)].join('|'))) }) })
    mine.forEach(u => add(want, [N(u.building_name), '전용 ' + Number(u.area_sqm).toFixed(2) + '㎡', `보증금 ${won(u.deposit)} · 월 ${u.monthly_rent === 0 ? '월세없음' : won(u.monthly_rent)}` + (u.deposit_priority1 != null || u.rent_priority1 != null ? ` 또는 보증금 ${won(u.deposit_priority1)} · 월 ${u.rent_priority1 === 0 ? '월세없음' : won(u.rent_priority1)}` : ''), N(u.floor_info)].join('|')))
    const sum = o => Object.values(o).reduce((a, b) => a + b, 0)
    out.db = mine.length; out.shown = sum(seen); out.sum_n = [...wrap.querySelectorAll('.hu-list [data-n]')].reduce((a, e) => a + Number(e.dataset.n), 0)
    out.missing = Object.keys(want).filter(k => (seen[k] || 0) !== want[k]).slice(0, 3); out.extra = Object.keys(seen).filter(k => !want[k]).slice(0, 3)
    out.value_rows = wrap.querySelectorAll('.hu-list .hb-v,.hu-list .hb2-r').length
    // 칸 대조 — 세대마다 지금 카드(renderHousingUnitRow)가 그리는 글자 조각이 그 건물 안에 다 있는가
    const card = k => { const t = document.createElement('template'); t.innerHTML = renderHousingUnitRow(k); return t.content }
    const tally = {}, lost = {}
    const check = (units, gs) => { const by = new Map(gs.map(g => [N(g.querySelector('.hb-t').textContent), N(g.textContent)])); units.forEach(u => { const c = card(u), tx = by.get(N(u.building_name || u.address)) || ''; const pc = []
      pc.push(['주소', c.querySelector('.hu-addr').firstChild.textContent]); c.querySelectorAll('.hu-addr > .chip').forEach(x => pc.push(['배지(' + x.className.replace(/chip | hu-round-old/g, '') + ')', x.textContent]))
      c.querySelectorAll('.hu-item').forEach(x => { const l = N(x.querySelector('.hu-label').textContent), y = x.querySelector('.hu-value'); if(l === '임대조건') y.innerHTML.split('<br>').forEach((h, i) => { const d = document.createElement('i'); d.innerHTML = h; if(i) pc.push(['임대조건 안내', d.textContent]); else (d.textContent.match(/[\d,]+원|월세없음|확인 필요/g) || []).forEach(z => pc.push(['임대조건 금액', z])) }); else if(l === '보증금' || l === '월임대료') y.textContent.split(' · ').forEach(z => pc.push([l, z])); else pc.push([l, y.textContent]) })
      c.querySelectorAll('.hu-note-badge,.hu-note-long,.hu-note-price').forEach(x => pc.push(['비고', x.textContent])); c.querySelectorAll('.hu-diff-head,.hu-diff-item').forEach(x => pc.push(['다른 회차 대비', x.textContent])); c.querySelectorAll('.zf-maxconv').forEach(x => pc.push(['최대 전환', x.textContent]))
      pc.forEach(([l, t]) => { tally[l] = (tally[l] || 0) + 1; if(!tx.includes(N(t))) (lost[l] = lost[l] || []).push(N(t).slice(0, 60)) }) }) }
    const cache = huUnitsCache[Object.keys(huUnitsCache).find(k => k.includes(zfCardKey(id)))]
    check(cache, [...wrap.querySelectorAll('.hu-list > .hu-group')]); out.fields = tally; out.lost = lost
    wrap.querySelectorAll('.hb-list[data-past]').forEach(l => check(HB_PAST[l.dataset.past], [...l.querySelectorAll(':scope > .hu-group')])); out.lost_with_past = Object.keys(lost).length; out.past_rows = HB_PAST ? HB_PAST.reduce((a, x) => a + x.length, 0) : 0
    out.past_n = [...wrap.querySelectorAll('.hu-past [data-n]')].reduce((a, e) => a + Number(e.dataset.n), 0)
  }
  out.nullMoney = mine.filter(u => u.deposit == null || u.monthly_rent == null).length
  out.nullShown = [...wrap.querySelectorAll('.hu-list > .hu-group > summary .hb-miss')].map(x => x.textContent)
  // 가로 넘침
  const W = document.documentElement.clientWidth; out.overflow_page = document.documentElement.scrollWidth - W
  const wr = wrap.getBoundingClientRect(); out.overflow_el = [...wrap.querySelectorAll('.hu-list *, .hu-past *')].filter(e => e.offsetParent && e.getBoundingClientRect().right > wr.right + 1).length
  // 글자 대비(WCAG AA — 24px·굵은 18.66px 아래는 4.5)
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const rgba = s => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = s; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255] }
  const over = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3])).concat(1)
  const lum = c => { const f = c.slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4 }); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2] }
  const bgOf = e => { const st = []; for(; e; e = e.parentElement){ const c = rgba(getComputedStyle(e).backgroundColor); if(c[3] > 0) st.push(c); if(c[3] === 1) break } return st.reverse().reduce((a, c) => over(c, a), [255, 255, 255, 1]) }
  const bad = {}; let nT = 0, min = 99
  wrap.querySelectorAll('.hu-list *, .hu-past *, .hu-title *').forEach(e => { if(!e.offsetParent || e.disabled || ![...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())) return; const cs = getComputedStyle(e), B = bgOf(e), F = over(rgba(cs.color), B), a = lum(F), b = lum(B), r = (Math.max(a, b) + .05) / (Math.min(a, b) + .05), fs = parseFloat(cs.fontSize), big = fs >= 24 || (fs >= 18.66 && +cs.fontWeight >= 700); nT++; min = Math.min(min, r); if(r < (big ? 3 : 4.5)){ const k = e.tagName + '.' + e.className; bad[k] = Math.min(bad[k] || 99, +r.toFixed(2)) } })
  out.contrast = { texts: nT, min: +min.toFixed(2), bad }
  out.cv2 = wrap.querySelectorAll('.hu-list .zf-cv2-d').length; out.photo = wrap.querySelectorAll('.hu-list .hu-x-chip').length
  return out
}, { id, rows, V })
R.errs = errs
console.log(JSON.stringify(R))
await b.close()
