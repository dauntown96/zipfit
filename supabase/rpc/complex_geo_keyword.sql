CREATE OR REPLACE FUNCTION public.complex_geo_keyword(p_sido text, p_sgg text, p_road_key text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO ''
AS $function$
-- 단지 단위 juso 검색 키워드의 거울(2026-12-08 · 우편함 「코드·운영 — 12-08 다섯째」 1) — logic.ts keywordOfComplex 와 같은 규칙:
--   road_key 를 공백으로 쪼개 셋 이상이면 첫 낱말(시도 약칭)을 떼고, [시도, 시군구, 도로] 중 빈 것을 빼고 한 칸 띄어 잇는다(앞뒤 공백은 걷음).
--   쓰는 곳 = complex_geo_complex_put(시도 기록 keyword) · complex_geo_complex_targets('none' 재시도 판정). 🔴 logic.ts 를 바꾸면 여기도 같이.
  SELECT array_to_string(array_remove(array[
           nullif(regexp_replace(coalesce(p_sido, ''), '^\s+|\s+$', '', 'g'), ''),
           nullif(regexp_replace(coalesce(p_sgg, ''), '^\s+|\s+$', '', 'g'), ''),
           nullif(CASE WHEN cardinality(x.t) >= 3 THEN array_to_string(x.t[2:], ' ') ELSE array_to_string(x.t, ' ') END, '')], NULL), ' ')
  FROM (SELECT regexp_split_to_array(regexp_replace(coalesce(p_road_key, ''), '^\s+|\s+$', '', 'g'), '\s+') AS t) x
$function$
