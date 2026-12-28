CREATE OR REPLACE FUNCTION public.get_map_complex_points(p_ids text[])
 RETURNS TABLE(c bigint, lat double precision, lng double precision, a text[])
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- 🔵 2026-12-15(우편함 「코드·운영 — 판 D 지도 단지 점 자료를 DB 함수로」 · 백로그 4378aaa7e15581168fa6) — 공고 탭 지도 확대 3단계 단지 점 재료.
--   화면이 넘긴 공고 id(지금 목록에 선 공고 — 화면 거름이 정한다 · 그래서 「열린 공고만」도 목록과 같은 기준이다)의 세대 행 단지 × 단지 좌표 표.
--   단지 하나 = 한 행(c 단지 번호 · lat · lng · a 그 단지를 가진 넘긴 공고 id 배열) — 세대 행마다 한 줄 받던 것(housing_units)과
--   좌표를 따로 받던 것(complex_geo)을 한 번에 · 좌표 없는 단지는 내지 않는다(화면이 그리지 않던 것). 좌표가 여러 행이면 id 가 작은 행(화면 종전 규칙).
--   SECURITY INVOKER — 읽는 표·칸은 anon 이 이미 읽던 것(housing_units 공개 읽기 · complex_geo 칸 GRANT complex_id·lat·lng)뿐 · 권한을 넓히지 않는다.
  with u as (
    select distinct h.announcement_id as a, h.complex_id as c
      from public.housing_units h
     where h.announcement_id = any(p_ids) and h.complex_id is not null),
  g as (
    select distinct on (cg.complex_id) cg.complex_id, cg.lat, cg.lng
      from public.complex_geo cg
     where cg.complex_id in (select u.c from u) and cg.lat is not null and cg.lng is not null
     order by cg.complex_id, cg.id)
  select g.complex_id, g.lat, g.lng, array_agg(u.a order by u.a)
    from g join u on u.c = g.complex_id
   group by g.complex_id, g.lat, g.lng
   order by g.complex_id
$function$
