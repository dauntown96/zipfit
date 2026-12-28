// city-gap.mjs 시험(2026-12-28) — node .github/health/city-gap.test.mjs
import { readFileSync } from 'node:fs'
import { judgeCityGap } from './city-gap.mjs'
import { sidoAliasesOf } from './unit-sigungu.mjs'
let ok = 0, bad = 0
const t = (name, c) => { if (c) ok++; else { bad++; console.log('✗', name) } }
const aliases = sidoAliasesOf(readFileSync(new URL('../../index.html', import.meta.url), 'utf8'))
const J = r => { const j = judgeCityGap({ rows: [{ aid: 'X', text: '', rn: [], up: [], units: [], ...r }], aliases }); return `${j.missing.map(m => m.names)}/${j.filled.map(m => m.names)}/${j.noUnits}` }
const JB = '전북특별자치도'
t('지역에 있는 시 = 깃발 없음', J({ rn: [JB + ' 전주시 완산구'], units: [[JB, '전주시 완산구', JB, '전주시', 4]] }) === '//0')
t('unit_places 가 메운 시 = 메움(화면에 없음 아님)', J({ text: JB, rn: [JB + ' 김제시'], up: [[JB + ' 전주시 덕진구', 3]], units: [[JB, '전주시 덕진구', JB, '전주시', 3]] }) === '/전주시/0')
t('시군구 칸이 비고 주소에만 있는 시 = 화면에도 없음', J({ text: JB, rn: [JB + ' 김제시'], units: [[null, null, JB, '전주시', 3]] }) === '전주시//0')
t('시군구 칸에 줄바꿈이 낀 행(의정부 꼴)', J({ text: '서울 서울특별시', rn: ['서울특별시 강남구'], units: [['서울특별시', '의정\n부시', '경기도', '의정부시', 3]] }) === '의정부시//0')
t('시·도가 다른 같은 이름은 있는 것으로 안 침', J({ rn: ['부산광역시 중구'], units: [[null, null, '대구광역시', '중구', 1]] }) === '중구//0')
t('옛 시·도 이름은 같은 곳', J({ rn: ['전남광주통합특별시 광산구'], units: [['광주광역시', '광산구', '광주광역시', '광산구', 4]] }) === '//0')
t('시·도 없이 시작하는 주소는 이름만', J({ rn: ['서울특별시 동작구'], units: [['서울특별시', '동작구', '동작구', '상도로', 4]] }) === '//0')
t('대표 카드 지역 칸에만 있어도 있는 것', J({ text: '경기도 과천시 주암동', units: [['경기도', null, '경기도', '과천시', 5]] }) === '//0')
t('단층제(세종 읍·면·동) = 셈 밖', J({ text: '세종특별자치시', units: [['세종특별자치시', '조치원읍', '세종특별자치시', '조치원읍', 2]] }) === '//0')
t('세대 행 없는 카드 = 셈 밖', J({ text: JB }) === '//1')
t('늘 ℹ️', judgeCityGap({ rows: [], aliases }).status === 'info')
console.log(`city-gap 시험 ${ok}/${ok + bad}`)
if (bad) process.exit(1)
