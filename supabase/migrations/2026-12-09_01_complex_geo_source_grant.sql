-- 상세 지도 출처 줄의 좌표 갈래 칸(2026-12-09 · 우편함 「코드·운영 — 12-09 묶음」 1 · 백로그 4308aaa7e1558156ac96 · 표시층 판 C 0장 2 멈춤 사유).
--   화면 출처 줄은 지금 complex_geo 로 그린 핀이면 늘 「주소 좌표: 주소정보 관리기관(…)」 을 단다 — 그러나 LH 공고 페이지 지도 좌표(source = 'lh_page' ·
--   2026-12-08_07 · 예 단지 9065)도 같은 표에 있어 그 핀에도 행안부 출처가 붙는다. 화면이 갈래를 알 수 있게 source 칸만 공개 SELECT 에 더한다
--   (칸 GRANT +1 · 값 = juso · lh_page · pending — 좌표·주소 원값이 아니다). 좌표제공 원값 ent_x · ent_y 는 그대로 막는다(불변식 v3.41 V30).
--   화면이 이 칸을 읽는 줄은 원칙 13(새 DB 칸을 읽는 화면은 DB PR 병합 뒤 별도 PR)대로 표시층 몫으로 넘긴다 — 이 파일은 권한만.
-- 되돌리기: revoke select (source) on table public.complex_geo from anon, authenticated;  (불변식은 v3.40 으로 — 파일 순서상 v3.41 을 지우는 PR)

DO $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'complex_geo' and column_name = 'source') then
    raise exception 'GUARD complex_geo.source 칸 없음';
  end if;
  if has_column_privilege('anon', 'public.complex_geo', 'ent_x', 'SELECT') or has_column_privilege('anon', 'public.complex_geo', 'ent_y', 'SELECT') then
    raise exception 'GUARD 원값 칸이 이미 공개 — 2026-12-08_06 이 서 있지 않음';
  end if;
end $$;

grant select (source) on table public.complex_geo to anon, authenticated;
