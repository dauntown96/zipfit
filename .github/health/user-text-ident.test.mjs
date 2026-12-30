// node .github/health/user-text-ident.test.mjs — 셈이 DB 정규식이라 가짜 글을 VALUES 로 보내 센다(읽기만 · 표를 읽지 않음). SUPABASE_ACCESS_TOKEN 이 없으면 건너뛴다.
import { identSql } from './user-text-ident.mjs'
export const CASES = [
  ['링크 속 m_134', '· 전자팸플릿 : https://www.i-sh.co.kr/app/lay2/program/S48T582C583/www/brd/m_134/list.do\n신규공급', 0, 0],
  ['주소 밖 식별자', 'area_sqm 값을 확인', 1, 0],
  ['주소와 식별자가 함께', 'https://apply.lh.or.kr/a_b 참고 · revision_note 있음', 1, 0],
  ['괄호로 닫힌 주소 뒤 식별자', '(https://apply.lh.or.kr)area_sqm', 1, 0],
  ['쉼표 뒤 식별자', 'http://www.jbdc.co.kr,area_sqm', 1, 0],
  ['주소에 붙은 한글 뒤 식별자', 'https://apply.gh.or.kr에서 rent_type', 1, 0],
  ['단독 null', '보증금 null', 0, 1],
  ['주소 속 null', 'https://a.kr/x?y=null 참고', 0, 0],
  ['보통 글', '신청 2026.12.10. 10:00', 0, 0],
]
export const casesSql = () => identSql('values ' + CASES.map(([n, x]) => `('${n}', '${x.replace(/'/g, "''")}')`).join(', '))
export function check(j) {
  let bad = 0
  for (const [n, , i, u] of CASES) { const g = j[n]?.ident === i && j[n]?.nul === u; if (!g) bad++; console.log(`${g ? '✓' : '✗'} ${n} — 식별자 ${j[n]?.ident} · null ${j[n]?.nul}`) }
  return bad
}
if (process.argv[1]?.endsWith('user-text-ident.test.mjs')) {
  if (!process.env.SUPABASE_ACCESS_TOKEN) { console.log('건너뜀 — SUPABASE_ACCESS_TOKEN 없음'); process.exit(0) }
  const { sqlRead } = await import('./lib.mjs')
  const [x] = await sqlRead(casesSql())
  process.exit(check(x.j) ? 1 : 0)
}
