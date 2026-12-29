// ㎡당 비교의 공공임대 50년 / 6·10년 가름 — 화면(index.html zfRentPublicTerm · zfRentTypeKey) = DB(zipfit_ops.rent_public_term_type) 인가
//   node scripts/rent-public-term.test.mjs · 2026-12-29(우편함 「1229 코드·운영 4」 일 2)
import { readFileSync } from 'node:fs'
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const html = read('index.html'), sql = read('supabase/rpc/zipfit_ops/rent_public_term_type.sql').replace(/^\s*--.*$/gm, '')
let bad = 0, n = 0
const ok = (name, a, b) => { n++; if (a !== b) { bad++; console.log(`✗ ${name}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`) } }
const src = html.slice(html.indexOf('const ZF_RENT_PUBLIC_STD'), html.indexOf('function zfQuantile('))
if (!src.includes('function zfRentTypeKey')) { console.log('✗ index.html 자리를 못 찾음'); process.exit(1) }
const std = new Map([['LH\u0001임대주택 - 공공임대', '공공임대(6·10·50년)'], ['MYHOME\u000150년임대', '공공임대(6·10·50년)'], ['LH\u0001임대주택 - 국민임대', '국민임대'], ['SH\u0001장기전세', 'SH 고유']])
const { key, term } = Function('zfTypeStd', src + '\nreturn { key: zfRentTypeKey, term: zfRentPublicTerm }')(std)
// ① 정규식 글자·묶음 이름이 두 곳에서 같다
const reJs = [...src.matchAll(/\/(\(\^\|\[\^0-9\]\)[^/]+)\/\.test/g)].map(m => m[1]).sort().join(' ')
const reSql = [...new Set([...sql.matchAll(/~ '([^']+)'/g)].map(m => m[1]))].sort().join(' ')
ok('정규식', reJs, reSql)
for (const x of ['공공임대(6·10·50년)', '공공임대(50년)', '공공임대(6·10년)']) ok('이름 ' + x, src.includes(`'${x}'`) && sql.includes(`'${x}'`), true)
// ② 가름 — 앞 넷은 실제 공고 제목 꼴, 뒤는 못 가르는 꼴
for (const [t, w] of [['동해천곡5단지 50년 공공임대 예비입주자 모집', '공공임대(50년)'], ['문산당동1_(공임50년)예비입주자모집', '공공임대(50년)'],
  ['A1블록 10년 공공임대주택 입주자모집', '공공임대(6·10년)'], ['6년 공공임대주택 예비입주자 모집', '공공임대(6·10년)'],
  ['공공임대 예비입주자 모집공고', ''], ['50년·10년 공공임대 통합 모집', ''], ['2010년 준공 공공임대 모집', ''], ['2050년 공공임대', ''], ['5년 공공임대', ''], ['', ''], [null, '']]) ok(String(t), term(t), w)
// ③ 다른 유형의 키는 제목에 연수가 있어도 그대로 · 영구 나군 꼬리도 그대로
ok('LH 50년', key({ source: 'LH', 공급유형: '임대주택 - 공공임대', 공고명: '문산당동1_(공임50년)예비입주자모집' }, 'primary'), '공공임대(50년)')
ok('LH 연수 없음', key({ source: 'LH', 공급유형: '임대주택 - 공공임대', 공고명: '공공임대 모집' }, 'primary'), '')
ok('마이홈 원값에만 연수', key({ source: 'MYHOME', 공급유형: '50년임대', 공고명: '공공임대 모집' }, 'primary'), '')
ok('국민', key({ source: 'LH', 공급유형: '임대주택 - 국민임대', 공고명: '50년 국민임대' }, 'primary'), '국민임대')
ok('SH 고유', key({ source: 'SH', 공급유형: '장기전세', 공고명: '50년 …' }, 'primary'), 'SH 고유')
ok('영구 나군', key({ source: 'SH', 공급유형: '영구임대', 공고명: '50년 …' }, 'na'), '영구임대\u0001na')
ok('빈 행', key(null, ''), '')
console.log(`공공임대 가름 ${n - bad}/${n}`)
process.exit(bad ? 1 : 0)
