// corr-split.mjs · parseLhCurrPan 시험(2026-12-30 · 우편함 「1230 코드·운영 5」 일 5) — node --experimental-strip-types .github/health/corr-split.test.mjs
import { judgeCorrSplit, corrSplitSql, LIVE_SRC } from './corr-split.mjs'
import { parseLhCurrPan } from '../../supabase/functions/check-source-pages/parse.ts'
let ok = 0, bad = 0
const t = (name, c) => { if (c) ok++; else { bad++; console.log('✗', name) } }
// 실물 꼴(2026-12-30 …20335 · …19412)
const js = (cur, kd) => `// 정정공고, 취소공고\n\t\t\tvar panId = '2015122300020335';\n\t\t\tvar currPanId = '${cur}';\n\t\t\tvar panKdCd = '01';\n\t\t\tvar currPanKdCd = '${kd}';\nif(currPanKdCd != "01" && panId != currPanId){`
t('정정본 번호', parseLhCurrPan(js('2015122300020985', '02')) === '2015122300020985')
t('정정본 없음 = 빈 글자', parseLhCurrPan(js('', '')) === '')
t('취소공고(03)는 정정본이 아님', parseLhCurrPan(js('2015122300020985', '03')) === '')
t('번호 꼴이 아니면 빈 글자', parseLhCurrPan(js('abc', '02')) === '')
t('변수가 없으면 null', parseLhCurrPan('<html></html>') === null)
t('비교문만 있으면 null', parseLhCurrPan('if(currPanId != ""){ currPanKdCd == "02" }') === null)
const row = (id, curr, k) => ({ id: '20151223000' + id, curr: '20151223000' + curr, k, title: '[정정공고]어느 공고' })
const J = rows => ({ cards: 50, read: 50, rows })
t('갈림 → ⚠️', judgeCorrSplit(J([row(21229, 21233, 'split')])).status === 'warn')
t('갈림 글에 두 번호', judgeCorrSplit(J([row(21229, 21233, 'split')])).value.includes('…21229 → …21233([정정공고]어느 공고)'))
t('손으로 이음 → 통과 · 셈', (r => r.status === 'pass' && r.value.includes('손으로 이음(정정본 행 숨김) 1: …21229 → …21233'))(judgeCorrSplit(J([row(21229, 21233, 'handled')]))))
t('같은 묶음 · 행 없음 → 통과', judgeCorrSplit(J([row(20335, 20985, 'grouped'), row(20336, 20986, 'absent')])).status === 'pass')
t('읽은 카드 0(채우기 전 · 페이지 꼴 바뀜) → ℹ️', judgeCorrSplit({ cards: 50, read: 0, rows: [] }).status === 'info')
t('SQL 은 읽기만 · 기본 재료는 정기 대조', !/\b(insert|update|delete|alter|drop)\b/i.test(corrSplitSql()) && corrSplitSql().includes(LIVE_SRC))
console.log(`정정본 갈림 시험 ${ok}/${ok + bad}`)
process.exit(bad ? 1 : 0)
