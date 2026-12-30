// income-table.mjs 시험(2026-11-19 · 17장) — node .github/health/income-table.test.mjs
import { parseLines, checkRow, judgeIncome } from './income-table.mjs'
let ok = 0, bad = 0
const t = (name, c) => { if (c) ok++; else { bad++; console.log('✗', name) } }
// 광주 21482_1 p.4 꼴(6인 두 번 — 일곱째 줄 = 7인 금액)
const gwangju = `1인가구 : 2,669,354원 이하 · 3,432,027원 이하 · 4,576,036원 이하
2인가구 : 3,519,762원 이하 · 4,693,016원 이하 · 6,452,897원 이하
3인가구 : 4,084,215원 이하 · 5,717,900원 이하 · 8,168,429원 이하
4인가구 : 4,401,101원 이하 · 6,161,541원 이하 · 8,802,202원 이하
5인가구 : 4,663,493원 이하 · 6,528,890원 이하 · 9,326,985원 이하
6인가구 : 4,953,132원 이하 · 6,934,384원 이하 · 9,906,263원 이하
6인가구 : 5,242,771원 이하 · 7,339,879원 이하 · 10,485,541원 이하`
const L = parseLines(gwangju)
t('줄 일곱', L.length === 7)
t('첫 줄 금액 셋', L[0].amts.length === 3 && L[0].amts[0] === 2669354)
const c = checkRow(gwangju)
t('ⓐ 일곱째 줄 6인', c.seq.length === 1 && /7째 줄 6인/.test(c.seq[0]))
t('ⓑ 금액은 늘어남 — 걸림 0', c.amt.length === 0)
const fixed = gwangju.replace(/\n6인가구 : 5,242,771/, '\n7인가구 : 5,242,771')
t('바로잡은 꼴은 0', checkRow(fixed).seq.length === 0 && checkRow(fixed).amt.length === 0)
// 옛 해 표(…19307 꼴 · 괄호 금액 · 「원」 칸 밖)는 걸리지 않는다
const old = `1인 : 90% (3,238,348)원 · 150% ( 5,397,246 )원 이하
2인 : 80% (4,381,602)원 · 150% ( 8,215,505 )원 이하
3인 : 70% (5,338,881)원 · 150% ( 11,440,460 )원 이하`
t('옛 해 표 0', checkRow(old).seq.length === 0 && checkRow(old).amt.length === 0)
// 칸이 바뀐(3인 금액이 2인보다 작음) 꼴은 ⓑ
const swap = old.replace('5,338,881', '4,000,000')
t('ⓑ 3인 첫 칸 걸림', checkRow(swap).amt.length === 1 && /^3인 1째 칸 4,000,000/.test(checkRow(swap).amt[0]))
// 제천 21477_1 꼴(가구원수 × 출생자녀 조합 · 만원 단위)은 셈 밖
const combo = `1인 0명 : 120% / 10,800 / 25,100 / 34,500
2인 0명 : 110% / 10,800 / 25,100 / 34,500
2인 1명 : 120% / 11,900 / 27,600 / 37,900`
t('조합 표 줄 0', parseLines(combo).length === 0)
t('만원 단위 줄 0', parseLines('1인 10,800 25,100\n2인 11,900 27,600').length === 0)
t('「3인 이상」 끝 줄은 줄 번호로만', checkRow('1인 : 3,813,363원\n2인 : 5,866,640원\n3인 이상 : 8,168,429원').seq.length === 0)
t('줄 하나면 안 봄', checkRow('1인가구 : 3,813,363원').lines === 1)
const j = judgeIncome({ rows: [{ a: 'A', id: 'x', raw: gwangju, open: true, warned: true }, { a: 'B', id: 'y', raw: gwangju, open: true, warned: false }, { a: 'C', id: 'z', raw: fixed, open: true, warned: false }, { a: 'D', raw: gwangju, open: false, warned: false }] })
t('후보 1 · 알고 있음 1 · 닫힌 1 → ⚠️', j.status === 'warn' && j.hits.length === 3 && /후보 1/.test(j.value) && /알고 있음 1/.test(j.value) && /닫힌·⚠️ 없음 1/.test(j.value))
t('후보 0 → ℹ️', judgeIncome({ rows: [{ a: 'A', raw: gwangju, open: true, warned: true }] }).status === 'info')
// SH_313610 꼴(2026-11-22 · 넷째 묶음 B 1) — 전체 표(1~8인) + 「가구원수 :」 머리 줄 + 요약 표(1~7인) → 표 둘로 끊어 걸림 0
const two = gwangju.replace(/^/, `1인 : 50% 1,906,682 · 60% 2,288,018
2인 : 50% 2,933,135 · 60% 3,519,762
3인 : 50% 4,084,215 · 60% 4,901,057
가구원수 : 월평균 소득 50%(1인 가구 70%, 2인 가구 60%) · 월평균 소득 70%
`).replace(/\n6인가구 : 5,242,771/, '\n7인가구 : 5,242,771')
const c2 = checkRow(two)
t('SH_313610 꼴 표 둘 · 걸림 0', c2.tables === 2 && c2.seq.length === 0 && c2.amt.length === 0)
// 머리 줄 없이 두 표가 이어지면 종전대로 걸린다(끊는 것은 머리 줄에서만)
const noHead = two.replace(/^가구원수 :.*\n/m, '')
t('머리 줄 없으면 걸림', checkRow(noHead).seq.length > 0)
// 둘째 표 안의 겹침은 「표2」 표지로 걸린다
const bad2 = two.replace(/\n7인가구 : 5,242,771/, '\n6인가구 : 5,242,771')
t('둘째 표 겹침 걸림', checkRow(bad2).seq.some(x => /^표2 7째 줄 6인/.test(x)))
// GH_864 꼴(2026-12-07 · 덧 ①) — 괄호 덧말 줄 · 소제목 「• … 가구원수별 …」 · 둘째 표 1인 줄 칸이 모두 「-」 → 표 둘 · 걸림 0
const gh864 = `• 2025년 도시근로자 가구원수 별 월평균 소득(자녀가 없는 가구)
1인가구(20%p↑) : (70%) 3,432,027원 이하 / (100%) 4,576,036원 이하
2인가구(10%p↑) : (70%) 4,693,016원 이하 / (100%) 6,452,897원 이하
3인가구 : (70%) 5,717,900원 이하 / (100%) 8,168,429원 이하
• 2025년 도시근로자 가구원수별 월평균 소득(자녀가 있는 가구)
1인가구 (20%p↑) : 자녀 1명(+10%) (70%) - / (100%) - · 자녀 2명(+20%) (70%) - / (100%) -
2인가구 (10%p↑) : 자녀 1명(+10%) (70%) 5,279,643원 이하 / (100%) 7,039,524원 이하 · 자녀 2명(+20%) (70%) - / (100%) -
3인가구 : 자녀 1명(+10%) (70%) 6,534,743원 이하 / (100%) 8,985,272원 이하 · 자녀 2명(+20%) (70%) 7,351,586원 이하 / (100%) 9,802,115원 이하`
const g = checkRow(gh864)
t('GH_864 꼴 표 둘 · 줄 여섯 · 걸림 0', g.tables === 2 && g.lines === 6 && g.seq.length === 0 && g.amt.length === 0)
t('「-」 줄은 금액 0으로 셈', parseLines(gh864)[3].n === 1 && parseLines(gh864)[3].amts.length === 0)
t('「-」 줄을 빼면(둘째 표 2인부터) 걸림', checkRow(gh864.replace(/^1인가구 \(20%p↑\).*\n/m, '')).seq.some(x => /^표2 1째 줄 2인/.test(x)))
t('금액도 「-」도 없는 줄은 안 셈', parseLines('1인가구 : 해당 없음\n2인가구 : 3,519,762원').length === 1)
// SH_315160 꼴(2026-12-29) — 표가 모두 2인부터(정책 행 둘 · 표 넷) → 정보
const from2 = `구분 : 가구원수별 가구당 월평균 소득의 120%
2인 가구 : 7,039,524원 이하
3인 가구 : 9,802,115원 이하
4인 가구 : 10,562,642원 이하
구분 : (맞벌이인 경우) 가구원수별 가구당 월평균 소득의 180%
2인 가구 : 10,559,286원 이하
3인 가구 : 14,703,172원 이하
4인 가구 : 15,843,964원 이하`
const from1 = from2.replace(/2인 가구 : 7,039,524/, '1인 가구 : 4,576,036원 이하\n2인 가구 : 7,039,524')
const row = (raw, x) => ({ a: 'S', id: 'r', raw, open: true, warned: false, one: false, ...x })
const two2 = judgeIncome({ rows: [row(from2), row(from2)] })
t('표가 모두 2인부터 → ℹ️ · 공고 이름이 보임', two2.status === 'info' && two2.hits.length === 0 && /2인부터인 표\(정보\) 1: S/.test(two2.value))
t('다른 표는 1인부터 → 1인 줄이 빠진 표는 ⚠️', judgeIncome({ rows: [row(from1)] }).status === 'warn')
t('같은 공고의 다른 정책 행이 1인부터 → ⚠️', judgeIncome({ rows: [row(from2), row('1인 가구 : 3,813,363원\n2인 가구 : 5,866,270원')] }).status === 'warn')
t('모두 2인부터여도 글에 「1인 가구」가 있으면 ⚠️', judgeIncome({ rows: [row(from2, { one: true })] }).status === 'warn')
t('2인부터인데 3인이 빠짐 → ⚠️', judgeIncome({ rows: [row(from2.replace(/\n3인 가구 : 9.*/, ''))] }).status === 'warn')
t('3인부터 시작 → ⚠️', judgeIncome({ rows: [row(from2.replace(/2인 가구 .*\n/g, ''))] }).status === 'warn')
t('2인부터여도 금액이 안 늘면 ⚠️', judgeIncome({ rows: [row(from2.replace('9,802,115', '6,000,000'))] }).status === 'warn')
t('다른 공고는 그대로 ⚠️', judgeIncome({ rows: [row(from2), row(gwangju, { a: 'B' })] }).status === 'warn')
console.log(`income-table 시험 ${ok}/${ok + bad}`)
process.exit(bad ? 1 : 0)
