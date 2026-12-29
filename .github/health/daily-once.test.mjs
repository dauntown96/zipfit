// daily-once.mjs 시험(2026-12-29 · 우편함 「1229 코드·운영 3」 일 1) — node .github/health/daily-once.test.mjs
import { readFileSync } from 'node:fs'
import { DAILY, dailyDecide, dailyOpen, dailySql, kstDay } from './daily-once.mjs'
let ok = 0, bad = 0
const t = (n, c) => { if (c) ok++; else { bad++; console.log('✗', n) } }
const K = s => new Date(s + '+09:00')
const main = { ref: 'main', simulate: 'none' }

// 하루 실행들을 차례로 돌려 센 시각을 낸다(기록 = 센 항목이 그날 기록에 더해짐). lost = 기록을 못 읽는 실행 번호들.
function day(item, times, { lost = [], ctx = main } = {}) {
  const rec = [], ran = []
  times.forEach((s, i) => {
    const now = K(s)
    const done = lost.includes(i) ? null : rec.filter(r => r.d === kstDay(now)).map(r => r.item)
    if (dailyDecide(item, { ...ctx, now, done }) === 'run') { ran.push(s.slice(5)); rec.push({ d: kstDay(now), item }) }
  })
  return ran.join(' ')
}
const D = '2026-12-29T'
t('평소 — 09:25 한 번', day('card_city_gap', [D + '08:55', D + '09:25', D + '09:55', D + '10:25', D + '23:55']) === '12-29T09:25')
t('12-29 꼴 — 09:33 에 늦게 시작해도 한 번', day('card_city_gap', [D + '08:55', D + '09:33', D + '09:55', D + '10:25']) === '12-29T09:33')
t('09시대 실행이 통째로 없으면 13:25 에 한 번', day('stale_trigger', [D + '08:55', D + '13:25', D + '13:55']) === '12-29T13:25')
t('이튿날은 다시 한 번', day('stale_trigger', [D + '09:25', D + '23:55', '2026-12-30T00:25', '2026-12-30T09:25', '2026-12-30T09:55']) === '12-29T09:25 12-30T09:25')
t('기록 못 읽음 — 그 실행은 안 세고 다음 실행이 센다(두 번 아님)', day('card_city_gap', [D + '09:25', D + '09:55', D + '10:25'], { lost: [0] }) === '12-29T09:55')
t('센 뒤 기록 못 읽음 — 다시 세지 않는다', day('card_city_gap', [D + '09:25', D + '09:55', D + '10:25'], { lost: [1] }) === '12-29T09:25')
t('기록 못 읽음 = unread', dailyDecide('card_city_gap', { ...main, now: K(D + '09:25'), done: null }) === 'unread')
t('월요일 항목 — 화요일(12-29)은 안 센다', day('notion_doc_dates', [D + '09:25', D + '09:55']) === '')
t('월요일 항목 — 월요일(12-28) 늦은 시작도 한 번', day('notion_doc_dates', ['2026-12-28T09:41', '2026-12-28T09:55']) === '12-28T09:41')
t('월요일 항목 — 화요일엔 기록을 못 읽어도 unread 아님', dailyDecide('notion_doc_dates', { ...main, now: K(D + '09:25'), done: null }) === 'skip')
t('가지 실행은 안 센다', day('card_city_gap', [D + '09:25'], { ctx: { ref: 'claude/x', simulate: 'none' } }) === '')
t('시험 실행은 안 센다', day('card_city_gap', [D + '09:25'], { ctx: { ref: 'main', simulate: 'gap' } }) === '')
t('강제(FORCE)는 시각·가지와 무관', dailyDecide('card_city_gap', { ref: 'claude/x', now: K(D + '03:00'), done: null, force: true }) === 'run')
t('KST 9시 앞·가지는 기록을 읽지 않는다', !dailyOpen({ ...main, now: K(D + '08:59') }) && !dailyOpen({ ref: 'x', now: K(D + '09:25') }) && dailyOpen({ ...main, now: K(D + '09:00') }))
t('질의 — 실행 시작 시각의 KST 날 · 항목 전부 · main 기록만', (q => q.includes("'2026-12-29'::timestamp") && Object.keys(DAILY).every(i => q.includes(`'${i}'`)) && q.includes("h.ref = 'main'") && q.includes('h.simulate is null'))(dailySql(K(D + '23:58'))))
// 같은 시각 조건이 점검기에 다시 들어오지 않게 · pass 는 기록에 안 남으므로 하루 한 번 항목은 pass 를 내지 않는다
const src = readFileSync(new URL('./ops-check.mjs', import.meta.url), 'utf8')
t('점검기에 「UTC 0시 30분 전」 창 0', !/hourUtc === 0 && minuteUtc < 30/.test(src))
t('하루 한 번 항목이 pass 를 내는 자리 0', Object.keys(DAILY).every(i => !src.split('\n').some(l => l.includes(`add('${i}'`) && l.includes("'pass'")))
  && !readFileSync(new URL('./city-gap.mjs', import.meta.url), 'utf8').includes("'pass'"))
console.log(`daily-once 시험 ${ok}/${ok + bad}`)
process.exit(bad ? 1 : 0)
