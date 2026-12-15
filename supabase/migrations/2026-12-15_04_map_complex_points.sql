-- 공고 탭 지도 확대 3단계 단지 점 재료를 DB 함수 하나로(필요한 칸만 · 단지 하나 = 한 행)
-- (우편함 「코드·운영 — 판 D 지도 단지 점 자료를 DB 함수로」 · 백로그 4378aaa7e15581168fa6 · 2026-12-15 코드·운영)
-- 지금: 화면이 housing_units(세대 행마다 한 줄 · 120개씩) → complex_geo(150개씩) 를 차례로 받는다 — 열린 공고 58건에 본문 64.2KB(세대 40.1 + 좌표 24.1) · 전송 10.9KB.
-- 이 함수: 넘긴 공고 id 의 (단지 · 좌표 · 공고 id 배열) — 적용 전 롤백 시험(anon) 단지 351 · 쌍 354 = 지금 화면과 같다 · 11ms.
-- 화면이 부르는 것은 적용 뒤 별도 PR(원칙 13 「새 DB 함수를 부르는 화면은 DB PR 병합·적용 뒤」).
-- 되돌리기: drop function public.get_map_complex_points(text[]) 를 새 마이그레이션으로(부르는 화면을 먼저 되돌린 뒤).
-- zipfit:function get_map_complex_points(text[]) acl={postgres=X/postgres,service_role=X/postgres,anon=X/postgres,authenticated=X/postgres} secdef=false
-- zipfit:anon select count(*) from get_map_complex_points(array(select announcement_id from housing_units where complex_id is not null group by 1 order by 1 desc limit 200))

set local lock_timeout = '5s';

CREATE OR REPLACE FUNCTION public.get_map_complex_points(p_ids text[])
 RETURNS TABLE(c bigint, lat double precision, lng double precision, a text[])
 LANGUAGE sql
 STABLE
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
;

revoke all on function public.get_map_complex_points(text[]) from public, anon, authenticated;
grant execute on function public.get_map_complex_points(text[]) to service_role;
grant execute on function public.get_map_complex_points(text[]) to anon;
grant execute on function public.get_map_complex_points(text[]) to authenticated;
