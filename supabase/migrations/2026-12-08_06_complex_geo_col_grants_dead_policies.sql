-- 보안 감사 후속(2026-12-08 · 우편함 「코드·운영 — 12-08 일곱째」 S1 · S5 · 화면 0).
--
-- S1 — complex_geo 원값 칸(ent_x · ent_y)을 공개 역할에서 걷는다.
--   행안부 좌표제공 API 원값(UTM-K)은 「좌표·주소 자체를 판매하거나 따로 제공하지 않는」 쓰임 안에서만 쓴다(11-19 물음 · 조사 우편 회신 4).
--   종전: anon · authenticated 에 표 SELECT(전 칸) — has_column_privilege('anon','public.complex_geo','ent_x','SELECT') = true(15:0x 실측).
--   화면(index.html zfComplexGeoGet)이 anon 으로 읽는 칸 = select matched_from,complex_id,lat,lng · 거르기 lat·lng·matched_from·complex_id · 정렬 id
--     → 그 다섯 칸만 칸 수준 GRANT 로 남긴다(표 SELECT 회수). complex_geo 를 읽는 DB 함수 6은 전부 service_role·postgres 전용(anon·authenticated EXECUTE 0)
--     · 점검(ops-check · 불변식)은 관리 API(postgres)로 읽는다 · 백업은 이 표 데이터를 담지 않는다(zipfit-backup data_excluded.py COORD_EXCLUDED).
--   RLS 정책 「read complex_geo」(SELECT · anon,authenticated · true)는 그대로 — 칸 권한이 먼저 걸러 낸다.
--
-- S5 — 효력 0 정책 다섯을 걷는다(RLS 는 켠 채 · 원칙 15).
--   rental_housing_stats 「rental_stats_insert_service_only」(INSERT) · 「rental_stats_update_service_only」(UPDATE)
--   rental_housing_history 「rental_history_insert_service_only」(INSERT)
--     — 셋 다 대상 public · 식 auth.role() = 'service_role'. 공개 역할은 그 표 INSERT·UPDATE 권한이 0(표·칸 둘 다)이라 정책을 탈 일이 없고,
--       쓰는 쪽 EF collect-rental-stats 는 service_role(RLS 우회)이라 정책을 보지 않는다 → 효력 0.
--       (요청서는 INSERT 둘을 짚었다 · UPDATE 도 같은 꼴이라 함께 걷는다 — 회신 ③.) SELECT 정책(read_public)은 anon r 권한과 짝이라 남긴다.
--   category_discovery_log 「public read category_discovery_log」 · data_categories 「public read data_categories」(SELECT · public · true)
--     — 공개 역할 표·칸 SELECT 권한 0 · 화면·EF·점검 참조 0(2026-12-08 grep) → 효력 0. 걷은 뒤 보안 권고 rls_enabled_no_policy 둘이 서므로
--       .github/health/security-allowlist.json 에 의도(intended)로 같은 PR 에서 넣었다.
--   🔵 남긴 것: usage_events 「anon can insert usage_events」 — 효력 있음(anon·authenticated 칸 INSERT 넷 · 화면 zfLog 가 anon 키로 POST).
--
-- 되돌리기: grant select on table public.complex_geo to anon, authenticated;
--           정책 다섯 재생성(정의 — supabase/rpc 밖 · zipfit-backup schema/ 직전 스키마 덤프, 또는 이 파일 머리의 식).

DO $$ begin
  if (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'complex_geo'
        and column_name in ('id', 'matched_from', 'complex_id', 'lat', 'lng', 'ent_x', 'ent_y')) <> 7 then
    raise exception 'GUARD complex_geo 칸이 예상과 다름';
  end if;
  if (select count(*) from pg_policies where schemaname = 'public' and (tablename, policyname) in (
        ('rental_housing_stats', 'rental_stats_insert_service_only'), ('rental_housing_stats', 'rental_stats_update_service_only'),
        ('rental_housing_history', 'rental_history_insert_service_only'),
        ('category_discovery_log', 'public read category_discovery_log'), ('data_categories', 'public read data_categories'))) <> 5 then
    raise exception 'GUARD 걷을 정책 다섯이 그대로가 아님';
  end if;
  -- 효력 0 전제: 공개 역할이 그 표에 쓰기·읽기 권한이 없다
  if has_any_column_privilege('anon', 'public.rental_housing_stats', 'INSERT') or has_any_column_privilege('authenticated', 'public.rental_housing_stats', 'INSERT')
     or has_any_column_privilege('anon', 'public.rental_housing_stats', 'UPDATE') or has_any_column_privilege('authenticated', 'public.rental_housing_stats', 'UPDATE')
     or has_any_column_privilege('anon', 'public.rental_housing_history', 'INSERT') or has_any_column_privilege('authenticated', 'public.rental_housing_history', 'INSERT')
     or has_any_column_privilege('anon', 'public.category_discovery_log', 'SELECT') or has_any_column_privilege('authenticated', 'public.category_discovery_log', 'SELECT')
     or has_any_column_privilege('anon', 'public.data_categories', 'SELECT') or has_any_column_privilege('authenticated', 'public.data_categories', 'SELECT') then
    raise exception 'GUARD 공개 역할 권한이 있어 효력 0 이 아님';
  end if;
end $$;

-- S1
revoke select on table public.complex_geo from anon, authenticated;
grant select (id, matched_from, complex_id, lat, lng) on table public.complex_geo to anon, authenticated;

-- S5
drop policy "rental_stats_insert_service_only" on public.rental_housing_stats;
drop policy "rental_stats_update_service_only" on public.rental_housing_stats;
drop policy "rental_history_insert_service_only" on public.rental_housing_history;
drop policy "public read category_discovery_log" on public.category_discovery_log;
drop policy "public read data_categories" on public.data_categories;

DO $$ begin
  if has_column_privilege('anon', 'public.complex_geo', 'ent_x', 'SELECT') or has_column_privilege('anon', 'public.complex_geo', 'ent_y', 'SELECT')
     or has_column_privilege('authenticated', 'public.complex_geo', 'ent_x', 'SELECT') or has_column_privilege('authenticated', 'public.complex_geo', 'ent_y', 'SELECT') then
    raise exception 'GUARD 걷은 뒤에도 공개 역할이 ent_x·ent_y 를 읽는다';
  end if;
  if not (has_column_privilege('anon', 'public.complex_geo', 'lat', 'SELECT') and has_column_privilege('anon', 'public.complex_geo', 'lng', 'SELECT')
          and has_column_privilege('anon', 'public.complex_geo', 'matched_from', 'SELECT') and has_column_privilege('anon', 'public.complex_geo', 'complex_id', 'SELECT')
          and has_column_privilege('anon', 'public.complex_geo', 'id', 'SELECT')) then
    raise exception 'GUARD 화면이 읽는 칸 권한이 빠짐';
  end if;
end $$;
-- zipfit:anon select matched_from, complex_id, lat, lng from public.complex_geo where lat is not null and lng is not null order by id limit 50
