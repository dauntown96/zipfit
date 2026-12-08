CREATE OR REPLACE FUNCTION public.complex_geo_rule_ver()
 RETURNS text
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO ''
AS $function$
-- 단지 좌표 채움 규칙 판(2026-12-08 · 우편함 「코드·운영 — 12-08 다섯째」 1) — 대상 함수(complex_geo_targets · complex_geo_complex_targets)가 결과에 싣고
--   EF complex-geo-fill 이 put 으로 되돌려 시도 기록(complex_geo_attempts.rule_ver)에 남긴다. 'none' 은 기록 판 = 이 값일 때만 30일 막는다.
--   🔴 판을 올리는 때: 키워드·정확 판정(supabase/functions/complex-geo-fill/logic.ts)이나 대상·도로명 키(complex_road_key) 규칙을 바꿔
--      예전 'none' 이 다른 결과를 낼 수 있을 때 — 이 함수를 새 날짜로 바꾸는 마이그레이션을 같은 PR 에 둔다.
  SELECT '2026-12-08'::text
$function$
