CREATE OR REPLACE FUNCTION zipfit_ops.rent_public_term_type(p_std text, p_title text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
-- 🔵 2026-12-29(우편함 「1229 코드·운영 4」 일 2 · 다운님 승인 2026-12-29 14:08) — ㎡당 월세를 견줄 때 공공임대를 제목의 연수로 가른다.
--   「공공임대(6·10·50년)」만: 제목에 50년만 있으면 「공공임대(50년)」 · 6년/10년만 있으면 「공공임대(6·10년)」 · 둘 다 있거나 없으면 NULL(견주지 않음). 그 밖 유형도 NULL.
--   연수 앞이 숫자면 세지 않는다(「2010년」의 10년). 화면 index.html zfRentPublicTerm 과 같은 규칙 — 바꾸면 둘 다(scripts/rent-public-term.test.mjs 가 견준다).
  select case
    when p_std is distinct from '공공임대(6·10·50년)' then null
    when p_title ~ '(^|[^0-9])50\s*년' and p_title !~ '(^|[^0-9])(6|10)\s*년' then '공공임대(50년)'
    when p_title ~ '(^|[^0-9])(6|10)\s*년' and p_title !~ '(^|[^0-9])50\s*년' then '공공임대(6·10년)'
  end;
$function$
