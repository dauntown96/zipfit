// secret-eq.ts 단위 시험 — node --experimental-strip-types supabase/functions/_shared/secret-eq.test.mts
import { secretEquals } from './secret-eq.ts'
let fail = 0
const t = (name: string, got: boolean, want: boolean) => { const ok = got === want; if (!ok) fail++; console.log(`${ok ? '✓' : '✗'} ${name} — ${got}`) }
t('같음', secretEquals('abc123', 'abc123'), true)
t('끝 글자 다름', secretEquals('abc124', 'abc123'), false)
t('짧음(앞자리 같음)', secretEquals('abc', 'abc123'), false)
t('김(앞자리 같음)', secretEquals('abc1234', 'abc123'), false)
t('머리 없음(null)', secretEquals(null, 'abc123'), false)
t('머리 없음(undefined)', secretEquals(undefined, 'abc123'), false)
t('빈 머리', secretEquals('', 'abc123'), false)
t('기대값 빈 문자열이면 늘 false', secretEquals('', ''), false)
t('한글 같음(UTF-8 바이트)', secretEquals('비밀값', '비밀값'), true)
t('한글 다름', secretEquals('비밀갑', '비밀값'), false)
if (fail) { console.log(`실패 ${fail}`); process.exit(1) }
console.log('전부 통과')
