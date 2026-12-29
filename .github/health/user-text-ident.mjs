// 사용자 글 칸 속 영문 식별자 셈(2026-11-12 신설 · 2026-12-29 파일로 뗌 — 우편함 「1229 코드·운영 8」 일 2). 판정은 ops-check.mjs user_text_ident.
// 🔵 세기 전에 웹 주소를 걷는다 — SH_315686 의 「…/www/brd/m_134/list.do」가 DB 칸 이름 꼴로 걸렸다.
//    주소는 주소에 쓰는 영문·숫자·기호까지만 걷는다: 뒤에 붙은 닫는 괄호 · 쉼표 · 한글부터는 본문이라 남긴다(「(https://…)에서」 꼴이 많다).
// 시험: node .github/health/user-text-ident.test.mjs(DB 읽기 권한이 있을 때 가짜 글로 센다)
export const identSql = src => `with t(src, txt) as (${src}),
    u as (select src, regexp_replace(txt, 'https?://[A-Za-z0-9._~:/?#@!$&*+=%-]+', ' ', 'gi') txt from t)
  select json_object_agg(src, json_build_object('ident', ni, 'nul', nn)) j from (
    select src, count(*) filter (where txt ~ '\\m[a-z]+_[a-z_0-9]+\\M') ni,
                count(*) filter (where txt ~* '(^|[^a-z_])null($|[^a-z_])') nn from u group by src) y`

export const USER_TEXT_IDENT_SQL = identSql(`
      select 'unit', extra_note from public.housing_units where extra_note is not null
      union all select 'policy', content_raw from public.announcement_policies where content_raw is not null
      union all select 'elig', manual_check_note from public.eligibility_criteria where manual_check_note is not null
      union all select 'elig', age_exception_note from public.eligibility_criteria where age_exception_note is not null`)
