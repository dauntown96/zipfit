-- zipfit:function complex_lh_coords_put(text, jsonb) acl={postgres=X/postgres,service_role=X/postgres} secdef=false
-- zipfit:function complex_geo_complex_put(jsonb) acl={postgres=X/postgres,service_role=X/postgres} secdef=false
-- zipfit:function complex_geo_complex_targets(integer) acl={postgres=X/postgres,service_role=X/postgres} secdef=true
-- zipfit:anon select matched_from, complex_id, lat, lng from public.complex_geo where lat is not null and lng is not null order by id limit 50
--
-- LH 공고 페이지 탭 좌표를 단지 핀 원천으로(2026-12-08 · 우편함 「코드·운영 — 12-08 여덟째」 ① · 다운님 판정 15:34 「지도 좌표는 네 권장대로」).
--   근거: 조사 「LH 공고 페이지 지도 좌표 표본 넓히기」 — 건설형 임대 32/32 공고 · 52/52 탭에 「단지 관련 위치 정보」 lat_N·lng_N · 매입·전세·집주인 0/14.
--
-- ① complex_lh_coords — 탭 하나 = 한 행(공고 · 탭 번호). 원문 값 그대로(탭 이름 · 단지명 · 소재지 · 단지 번호 sbdLgoNo · 위도·경도).
--    🔴 공개 역할 권한 0(anon · authenticated — 원값은 칸째 내주지 않는다 · 일곱째 S1 과 같은 원칙) · RLS 켬 · 정책 0 · 쓰기 service_role(EF collect-lh-images).
-- ② complex_geo.source 에 'lh_page' — juso 좌표가 없는 단지만 핀으로 올린다(도로명 칸은 비어도 된다 — road_needed 를 lh_page 에도 푼다).
--    새 칸 0 · 공개 칸 다섯 그대로(V30).
-- ③ complex_lh_coords_put(p_aid, p_tabs) — EF 가 공고마다 부른다. 탭마다 단지 짝짓기(① 단지 번호 = complexes.lh_sbd_lgo_no · lh_code 별칭
--    → ② complex_road_key(소재지, 공고 시도) = road_key · road 별칭 → ③ 같은 공고 세대 주소(공백 걷은 글자) 같음 — 이름 짝 0).
--    둘 이상 걸리거나 규칙끼리 다른 단지를 가리키면 그 탭은 건너뜀(match_note) · ②③으로 짝이 서면 비어 있는 lh_sbd_lgo_no 를 채운다(lh_code 별칭 한 행 —
--    그 번호가 다른 단지에 있으면 채우지 않고 match_note 'code_conflict').
--    핀: 그 단지 complex_geo 행이 ⓐ 없으면 source lh_page 한 행(matched_from = 'LH 공고 지도 · <단지 번호>') ⓑ juso 행인데 좌표 빈 값이면 그 행 lat·lng ← LH · source lh_page
--    ⓒ lh_page 행이면 새 값 ⓓ 좌표 있는 juso·bldhub·myhome_6a 행 · pending 행이면 그대로(juso 먼저).
-- ④ juso 가 이긴다: complex_geo_complex_targets 는 lh_page 행만 있는 단지도 juso 채움 대상으로 둔다 · refill 은 도로명 칸이 있는 lh_page 행도 다시 본다 ·
--    complex_geo_complex_put 은 juso 가 찾으면 lh_page 행을 juso 값으로 바꾼다(juso 좌표가 비면 LH 좌표는 남긴다).
-- 되돌리기: 함수 셋을 supabase/rpc 직전 사본으로 · update complex_geo 의 lh_page 행 정리 · CHECK 둘 원래대로 · drop table complex_lh_coords.

DO $$ begin
  if to_regclass('public.complex_lh_coords') is not null then raise exception 'GUARD complex_lh_coords 이미 있음'; end if;
  if (select pg_get_constraintdef(oid) from pg_constraint where conrelid = 'public.complex_geo'::regclass and conname = 'complex_geo_source_check')
       <> 'CHECK ((source = ANY (ARRAY[''juso''::text, ''bldhub''::text, ''myhome_6a''::text, ''pending''::text])))' then
    raise exception 'GUARD complex_geo_source_check 가 예상과 다름';
  end if;
  if (select pg_get_constraintdef(oid) from pg_constraint where conrelid = 'public.complex_geo'::regclass and conname = 'complex_geo_road_needed')
       <> 'CHECK (((source = ''pending''::text) OR (road_address IS NOT NULL)))' then
    raise exception 'GUARD complex_geo_road_needed 가 예상과 다름';
  end if;
end $$;

create table public.complex_lh_coords (
  announcement_id text not null,
  tab_no int not null,
  tab_name text,
  complex_name text,
  page_address text,
  sbd_lgo_no text,
  lat double precision,
  lng double precision,
  complex_id bigint references public.complexes(id) on delete set null,
  matched_by text check (matched_by in ('lh_code', 'road_key', 'unit_address')),
  match_note text,
  seen_at timestamptz not null default now(),
  primary key (announcement_id, tab_no),
  constraint complex_lh_coords_xy_pair check ((lat is null) = (lng is null)),
  constraint complex_lh_coords_korea check (lat is null or (lat between 33 and 39 and lng between 124 and 132))
);
comment on table public.complex_lh_coords is 'LH 공고 페이지 「단지 관련 위치 정보」 탭 좌표 원값(2026-12-08 여덟째 ①) — 공개 역할 권한 0 · 쓰기 EF collect-lh-images(complex_lh_coords_put)';
create index complex_lh_coords_complex_id_idx on public.complex_lh_coords (complex_id) where complex_id is not null;
alter table public.complex_lh_coords enable row level security;
revoke all on table public.complex_lh_coords from public, anon, authenticated;
grant select, insert, update, delete on table public.complex_lh_coords to service_role;

alter table public.complex_geo drop constraint complex_geo_source_check;
alter table public.complex_geo add constraint complex_geo_source_check check (source = any (array['juso', 'bldhub', 'myhome_6a', 'pending', 'lh_page']));
alter table public.complex_geo drop constraint complex_geo_road_needed;
alter table public.complex_geo add constraint complex_geo_road_needed check (source in ('pending', 'lh_page') or road_address is not null);

CREATE OR REPLACE FUNCTION public.complex_lh_coords_put(p_aid text, p_tabs jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- LH 공고 페이지 탭 좌표를 남기고 단지에 짝짓는다(2026-12-08 · 우편함 「코드·운영 — 12-08 여덟째」 ①) — EF collect-lh-images 가 공고마다 부른다(단지 잇기 뒤).
-- p_tabs = [{tab_no, tab_name, complex_name, page_address, sbd_lgo_no, lat, lng}] (EF parseMapTabs — 원문 그대로 · 좌표는 한국 범위만).
-- 짝짓기(탭마다 · 이름 짝 0):
--   ① 단지 번호: complexes.lh_sbd_lgo_no = sbd_lgo_no ∪ lh_code 별칭
--   ② 도로명 키: complex_road_key(소재지, 공고 sido_nm) = complexes.road_key ∪ road 별칭
--   ③ 공고 안 주소: 같은 공고 세대 행 주소(공백 걷음) = 소재지(공백 걷음)인 행의 complex_id
--   앞 규칙부터 — 한 규칙이 단지 둘 이상이면 'ambiguous' · 걸린 규칙끼리 단지가 다르면 'rule_conflict'(건너뜀) · 단지 kind 가 build 아니면 'not_build'.
-- 번호 채움: ②③으로 짝 ∧ 단지 lh_sbd_lgo_no 빈칸 ∧ 그 번호가 다른 단지·lh_code 별칭에 없음 → lh_code 별칭 + lh_sbd_lgo_no(아니면 'code_conflict' 표 · 채움 0).
--   단지 lh_sbd_lgo_no 가 이미 다른 번호면 'code_differs'(짝은 쓰지 않는다).
-- 핀(좌표 있는 탭 · 짝 선 단지만): complex_geo 그 단지 행이 없으면 lh_page 한 행 · juso 행 좌표 빈 값이면 그 행을 lh_page 로 · lh_page 행이면 새 값 ·
--   좌표 있는 행 · pending 행은 그대로(juso 먼저). 🔴 세대 행 원문 주소 · 공고 행은 건드리지 않는다.
-- 반환 {tabs, xy, matched{lh_code,road_key,unit_address}, skipped{…}, code_filled, code_conflict, pin_new, pin_fill, pin_update, pin_kept} — 좌표 값 0.
declare
  t jsonb; v_sido text; v_n int; v_c1 bigint[]; v_c2 bigint[]; v_c3 bigint[]; v_cid bigint; v_by text; v_note text; v_key text;
  v_sbd text; v_addr text; v_lat double precision; v_lng double precision; v_cx record; g record; n int;
  r jsonb := jsonb_build_object('tabs', 0, 'xy', 0, 'lh_code', 0, 'road_key', 0, 'unit_address', 0, 'none', 0, 'ambiguous', 0, 'rule_conflict', 0,
                                'not_build', 0, 'code_differs', 0, 'code_filled', 0, 'code_conflict', 0, 'pin_new', 0, 'pin_fill', 0, 'pin_update', 0, 'pin_kept', 0);
  bump text;
begin
  if p_aid is null or jsonb_typeof(p_tabs) is distinct from 'array' then raise exception 'complex_lh_coords_put: p_aid · p_tabs(배열)'; end if;
  perform pg_advisory_xact_lock(hashtext('zipfit.complex_link'));
  select a.sido_nm into v_sido from public.announcements a where a.announcement_id = p_aid order by a.source limit 1;
  for t in select x from jsonb_array_elements(p_tabs) x loop
    v_n := (t->>'tab_no')::int;
    continue when v_n is null;
    v_sbd := nullif(btrim(t->>'sbd_lgo_no'), ''); v_addr := nullif(btrim(t->>'page_address'), '');
    v_lat := (t->>'lat')::double precision; v_lng := (t->>'lng')::double precision;
    if not coalesce(v_lat between 33 and 39 and v_lng between 124 and 132, false) then v_lat := null; v_lng := null; end if;
    r := jsonb_set(r, '{tabs}', to_jsonb((r->>'tabs')::int + 1));
    if v_lat is not null then r := jsonb_set(r, '{xy}', to_jsonb((r->>'xy')::int + 1)); end if;
    -- 짝짓기
    v_c1 := case when v_sbd is null then '{}' else array(
              select c.id from public.complexes c where c.lh_sbd_lgo_no = v_sbd
              union select a.complex_id from public.complex_aliases a where a.alias_type = 'lh_code' and a.alias_value = v_sbd) end;
    v_key := public.complex_road_key(v_addr, v_sido);
    v_c2 := case when v_key is null then '{}' else array(
              select c.id from public.complexes c where c.road_key = v_key
              union select a.complex_id from public.complex_aliases a where a.alias_type = 'road' and a.alias_value = v_key) end;
    v_c3 := case when v_addr is null then '{}' else array(
              select distinct h.complex_id from public.housing_units h
               where h.announcement_id = p_aid and h.complex_id is not null
                 and regexp_replace(coalesce(h.address, ''), '\s', '', 'g') = regexp_replace(v_addr, '\s', '', 'g')) end;
    v_cid := null; v_by := null; v_note := null;
    if cardinality(v_c1) > 1 or cardinality(v_c2) > 1 or cardinality(v_c3) > 1 then
      v_note := 'ambiguous';
    elsif cardinality(v_c1) = 1 then v_cid := v_c1[1]; v_by := 'lh_code';
    elsif cardinality(v_c2) = 1 then v_cid := v_c2[1]; v_by := 'road_key';
    elsif cardinality(v_c3) = 1 then v_cid := v_c3[1]; v_by := 'unit_address';
    else v_note := 'none';
    end if;
    if v_cid is not null and ((cardinality(v_c2) = 1 and v_c2[1] <> v_cid) or (cardinality(v_c3) = 1 and v_c3[1] <> v_cid)) then
      v_note := 'rule_conflict'; v_cid := null; v_by := null;
    end if;
    if v_cid is not null then
      select c.id, c.kind, c.lh_sbd_lgo_no into v_cx from public.complexes c where c.id = v_cid;
      if v_cx.kind <> 'build' then v_note := 'not_build'; v_cid := null; v_by := null;
      elsif v_sbd is not null and v_cx.lh_sbd_lgo_no is not null and v_cx.lh_sbd_lgo_no <> v_sbd then v_note := 'code_differs'; v_cid := null; v_by := null;
      end if;
    end if;
    -- 번호 채움(②③으로 짝이 선 경우)
    if v_cid is not null and v_by in ('road_key', 'unit_address') and v_sbd ~ '^[A-Z][0-9]{5}$' and v_cx.lh_sbd_lgo_no is null then
      if exists (select 1 from public.complexes c where c.lh_sbd_lgo_no = v_sbd)
         or exists (select 1 from public.complex_aliases a where a.alias_type = 'lh_code' and a.alias_value = v_sbd) then
        v_note := 'code_conflict'; r := jsonb_set(r, '{code_conflict}', to_jsonb((r->>'code_conflict')::int + 1));
      else
        insert into public.complex_aliases (complex_id, alias_type, alias_value, source, evidence, added_by, confirmed)
        values (v_cid, 'lh_code', v_sbd, 'LH 공고 페이지 sbdLgoNo(단지 관련 위치 정보)',
                '공고 ' || p_aid || ' 탭 ' || v_n || ' · ' || case v_by when 'road_key' then '소재지 도로명 키 = 단지 키' else '소재지 = 같은 공고 세대 주소' end
                || ' · complex_lh_coords_put', 'collect', 'auto');
        update public.complexes set lh_sbd_lgo_no = v_sbd where id = v_cid and lh_sbd_lgo_no is null;
        r := jsonb_set(r, '{code_filled}', to_jsonb((r->>'code_filled')::int + 1));
      end if;
    end if;
    bump := coalesce(v_by, v_note);
    r := jsonb_set(r, array[bump], to_jsonb((r->>bump)::int + 1));
    insert into public.complex_lh_coords (announcement_id, tab_no, tab_name, complex_name, page_address, sbd_lgo_no, lat, lng, complex_id, matched_by, match_note, seen_at)
    values (p_aid, v_n, nullif(btrim(t->>'tab_name'), ''), nullif(btrim(t->>'complex_name'), ''), v_addr, v_sbd, v_lat, v_lng, v_cid, v_by,
            case when v_note = 'code_conflict' then v_note when v_by is null then v_note end, now())
    on conflict (announcement_id, tab_no) do update set tab_name = excluded.tab_name, complex_name = excluded.complex_name, page_address = excluded.page_address,
      sbd_lgo_no = excluded.sbd_lgo_no, lat = excluded.lat, lng = excluded.lng, complex_id = excluded.complex_id, matched_by = excluded.matched_by,
      match_note = excluded.match_note, seen_at = excluded.seen_at;
    -- 핀
    continue when v_cid is null or v_lat is null;
    select gg.id, gg.source, gg.lat is not null as has_xy into g from public.complex_geo gg where gg.complex_id = v_cid;
    if g.id is null then
      insert into public.complex_geo (matched_from, complex_id, source, lat, lng, source_url, note)
      values ('LH 공고 지도 · ' || coalesce(v_sbd, p_aid || ' 탭 ' || v_n), v_cid, 'lh_page', v_lat, v_lng,
              'https://apply.lh.or.kr/lhapply/apply/wt/wrtanc/selectWrtancInfo.do?panId=' || p_aid,
              'LH 공고 페이지 「단지 관련 위치 정보」 탭 ' || v_n || ' · ' || v_by || ' · juso 좌표 없음')
      on conflict do nothing;
      get diagnostics n = row_count;
      r := jsonb_set(r, array[case when n > 0 then 'pin_new' else 'pin_kept' end], to_jsonb((r->>case when n > 0 then 'pin_new' else 'pin_kept' end)::int + 1));
    elsif g.source = 'juso' and not g.has_xy then
      update public.complex_geo set lat = v_lat, lng = v_lng, source = 'lh_page', checked_at = now(),
             note = left(concat_ws(' · ', note, 'juso 좌표 빈 값 → LH 공고 페이지 탭 좌표(공고 ' || p_aid || ' 탭 ' || v_n || ')'), 500)
       where id = g.id;
      r := jsonb_set(r, '{pin_fill}', to_jsonb((r->>'pin_fill')::int + 1));
    elsif g.source = 'lh_page' then
      update public.complex_geo set lat = v_lat, lng = v_lng, checked_at = now() where id = g.id and (lat, lng) is distinct from (v_lat, v_lng);
      get diagnostics n = row_count;
      r := jsonb_set(r, array[case when n > 0 then 'pin_update' else 'pin_kept' end], to_jsonb((r->>case when n > 0 then 'pin_update' else 'pin_kept' end)::int + 1));
    else
      r := jsonb_set(r, '{pin_kept}', to_jsonb((r->>'pin_kept')::int + 1));
    end if;
  end loop;
  return r;
end
$function$;
revoke execute on function public.complex_lh_coords_put(text, jsonb) from public, anon, authenticated;
grant execute on function public.complex_lh_coords_put(text, jsonb) to service_role;

CREATE OR REPLACE FUNCTION public.complex_geo_complex_targets(p_limit integer DEFAULT 20)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  -- 단지 좌표 전 단지 채움 대상(2026-11-22 · 우편함 「코드·운영 — 셋째 묶음」 A) — EF complex-geo-fill ?mode=complex 가 런마다 부른다.
  -- 🔵 2026-12-08(우편함 「코드·운영 — 12-08 다섯째」 1·2) — 반환에 rule_ver(규칙 판 · complex_geo_rule_ver()) · 세대 주소 비교는 btrim(세대 주소) = matched_from(저장 키는 다듬어 둔다).
  -- 🔵 2026-12-08(여덟째 ①) — juso 먼저: lh_page 행(LH 공고 지도 좌표)만 있는 단지도 대상으로 둔다 · refill 은 도로명 칸이 있는 lh_page 행(juso 행이 좌표 빈 값이라 LH 로 채운 것)도 본다.
  -- 반환 {mem_ok, mem_available_mb, refill[{id, adm_cd, rn_mgt_sn, udrt_yn, buld_mnnm, buld_slno}], complexes[{complex_id, address, sido_nm, sigungu_nm, road_key, names}]}.
  --   mem_ok false(최근 2시간 안 메모리 가용 < 300MB)면 두 목록 모두 빈다 · refill 이 먼저 · 합쳐 p_limit(1~40).
  with m as (select (select l.mem_available from zipfit_ops.instance_metrics_log l where l.at > now() - interval '2 hours' order by l.at desc limit 1) as avail),
  ok as (select coalesce(m.avail >= 300 * 1024 * 1024, true) as mem_ok, round(m.avail / 1048576.0) as mb from m),
  lim as (select greatest(1, least(coalesce(p_limit, 20), 40)) as n),
  rf as (select g.id, g.adm_cd, g.rn_mgt_sn, g.udrt_yn, g.buld_mnnm, g.buld_slno
           from public.complex_geo g, ok
          where ok.mem_ok and ((g.source = 'juso' and g.lat is null) or g.source = 'lh_page')
            and g.adm_cd ~ '^[0-9]{10}$' and g.rn_mgt_sn is not null and g.buld_mnnm is not null
            and (g.note !~ '좌표 다시 채움' or g.checked_at < now() - interval '7 days')
          order by g.id limit (select n from lim)),
  -- 🔵 2026-11-25(우편함 「코드·운영 — 스물다섯째」 덧 1 · 할 일 6) — 차례 = 열린 카드 단지 먼저(그 단지 세대 행의 공고 마감 ≥ 오늘 KST) → 새 단지(id 큰 것) 먼저.
  --    종전 id 오름차순이라 새 단지(대개 열린 카드의 것 · id 8089~)가 가장 늦게 채워졌다(11-25 열린 카드 단지 296 중 197 좌표 0). 한도·간격·출구 지역은 그대로.
  cx as (select c.id, c.sido_nm, c.sigungu_nm, c.road_key, c.display_name, a.address, o.open_
           from public.complexes c cross join ok
           cross join lateral (select h.address from public.housing_units h
                                where h.complex_id = c.id and h.address ~ '[0-9]'
                                  and not exists (select 1 from public.complex_geo g2 where g2.matched_from = btrim(h.address))
                                group by h.address order by count(*) desc, h.address limit 1) a
           cross join lateral (select exists (select 1 from public.housing_units h2 join public.announcements an on an.announcement_id = h2.announcement_id
                                               where h2.complex_id = c.id and an.apply_end >= (now() at time zone 'Asia/Seoul')::date) as open_) o
          where ok.mem_ok and c.road_key is not null
            -- 🔵 2026-12-08(우편함 「코드·운영 — 12-08 둘째 묶음」 3 A) — 시군구가 빈 단지는 미룬다(키워드에 시군구가 없으면 logic.ts isExact 가 정확 0 → 'none' 30일 막힘 · 12-08 갈래 A 10).
            --    complex_sigungu_fill 이 채운 뒤 대상이 된다.
            and nullif(btrim(c.sigungu_nm), '') is not null
            and not exists (select 1 from public.complex_geo g where g.complex_id = c.id and g.source <> 'lh_page')
            and not exists (select 1 from public.complex_geo_attempts t where t.matched_from = btrim(a.address)
                              and (t.outcome in ('picked', 'multi')
                                   -- 🔵 2026-12-08(다섯째 1) — 'none' 은 기록 키워드·규칙 판이 지금과 같을 때만 30일 막는다(칸 NULL 인 옛 행은 종전대로).
                                   or (t.outcome = 'none' and t.tried_at > now() - interval '30 days'
                                       and (t.keyword is null or t.keyword = public.complex_geo_keyword(c.sido_nm, c.sigungu_nm, c.road_key))
                                       and (t.rule_ver is null or t.rule_ver = public.complex_geo_rule_ver()))
                                   or (t.outcome = 'error' and t.tried_at > now() - interval '50 minutes')))
          order by o.open_ desc, c.id desc limit greatest(0, (select n from lim) - (select count(*) from rf)))
  select jsonb_build_object(
    'mem_ok', (select mem_ok from ok), 'mem_available_mb', (select mb from ok), 'rule_ver', public.complex_geo_rule_ver(),
    'refill', coalesce((select jsonb_agg(to_jsonb(rf) order by rf.id) from rf), '[]'::jsonb),
    'complexes', coalesce((select jsonb_agg(jsonb_build_object('complex_id', cx.id, 'address', cx.address, 'sido_nm', cx.sido_nm, 'sigungu_nm', cx.sigungu_nm,
                                    'road_key', cx.road_key,
                                    'names', array_remove(array[nullif(btrim(cx.display_name), '')]
                                               || array(select distinct nullif(btrim(h.building_name), '') from public.housing_units h where h.complex_id = cx.id), null))
                                  order by cx.open_ desc, cx.id desc) from cx), '[]'::jsonb))
$function$;
revoke execute on function public.complex_geo_complex_targets(integer) from public, anon, authenticated;
grant execute on function public.complex_geo_complex_targets(integer) to service_role;

CREATE OR REPLACE FUNCTION public.complex_geo_complex_put(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- 단지 좌표 전 단지 채움 한 건의 결과를 쓴다(2026-11-22 · 우편함 「코드·운영 — 셋째 묶음」 A) — EF complex-geo-fill ?mode=complex 가 부른다.
-- p.kind = complex: {complex_id, address, outcome(picked|multi|none|error), candidates, note, row{road_address, adm_cd, rn_mgt_sn, bd_mgt_sn, bd_nm, udrt_yn,
--      buld_mnnm, buld_slno, ent_x, ent_y, lat, lng, source_url, note}}
--   ① 시도 기록 complex_geo_attempts(matched_from = address · 다시 시도하면 덮고 tries + 1)
--   ② picked ∧ complex_road_key(road_address, 단지 시도) = 단지 road_key 면 complex_geo 한 행(complex_id · source juso · 있으면 그대로) —
--      키가 다르면 쓰지 않고 시도 기록을 multi(사람 판정)로 바꾼다 · 좌표는 한국 범위(위도 33~39 · 경도 124~132) 밖이면 비움.
-- p.kind = coord: {id, outcome(picked|none|error), row{ent_x, ent_y, lat, lng}, note} — 좌표 빈 juso 행의 좌표만 채운다(범위 밖이면 비움) · 언제나 checked_at·note 갱신.
-- 🔴 세대 행 주소(원문)는 건드리지 않는다 · 사람·소급 행(좌표 있는 행)을 덮지 않는다.
-- 🔵 2026-12-08(여덟째 ①) — juso 먼저: lh_page 행(LH 공고 지도 좌표 · complex_lh_coords_put)은 juso 가 이긴다.
--    complex picked 이고 그 단지에 lh_page 행이 있으면 그 행을 juso 값으로 바꾼다(juso 좌표가 비면 도로명 칸만 채우고 LH 좌표·source lh_page 는 남김 → refill 대상).
--    coord picked(좌표 있음)면 lh_page 행도 juso 좌표 · source juso 로 · 좌표 못 찾으면 lh_page 행의 LH 좌표는 그대로.
declare
  v_kind text := p->>'kind'; v_out text := p->>'outcome'; v_row jsonb := p->'row'; v_addr text := btrim(p->>'address'); v_cid bigint;
  v_c record; v_kw text; v_lat double precision; v_lng double precision; v_ok boolean; n int := 0; v_key text;
begin
  if v_out is null or v_out not in ('picked', 'multi', 'none', 'error') then raise exception 'complex_geo_complex_put: outcome(picked|multi|none|error)'; end if;
  v_lat := (v_row->>'lat')::double precision; v_lng := (v_row->>'lng')::double precision;
  v_ok := coalesce(v_lat between 33 and 39 and v_lng between 124 and 132, false);
  if v_kind = 'coord' then
    update public.complex_geo g
       set ent_x = case when v_out = 'picked' and v_ok then (v_row->>'ent_x')::double precision end,
           ent_y = case when v_out = 'picked' and v_ok then (v_row->>'ent_y')::double precision end,
           lat = case when v_out = 'picked' and v_ok then v_lat when g.source = 'lh_page' then g.lat end,
           lng = case when v_out = 'picked' and v_ok then v_lng when g.source = 'lh_page' then g.lng end,
           source = case when v_out = 'picked' and v_ok then 'juso' else g.source end,
           source_url = case when v_out = 'picked' and v_ok and coalesce(g.source_url, '') !~ 'addrCoordApi'
                             then concat_ws(' · ', g.source_url, 'https://business.juso.go.kr/addrlink/addrCoordApi.do') else g.source_url end,
           note = left(concat_ws(' · ', g.note, p->>'note'), 500), checked_at = now()
     where g.id = (p->>'id')::bigint and ((g.source = 'juso' and g.lat is null) or g.source = 'lh_page');
    get diagnostics n = row_count;
    return jsonb_build_object('kind', 'coord', 'outcome', v_out, 'updated', n, 'xy', v_out = 'picked' and v_ok and n > 0);
  end if;
  if v_kind is distinct from 'complex' then raise exception 'complex_geo_complex_put: kind(complex|coord)'; end if;
  v_cid := (p->>'complex_id')::bigint;
  select c.id, c.sido_nm, c.sigungu_nm, c.road_key into v_c from public.complexes c where c.id = v_cid;
  if v_c.id is null then raise exception 'complex_geo_complex_put: 없는 단지'; end if;
  if v_addr is null or not exists (select 1 from public.housing_units h where btrim(h.address) = v_addr and h.complex_id = v_cid) then
    raise exception 'complex_geo_complex_put: 그 단지 세대 행에 없는 주소';
  end if;
  if v_out = 'picked' then
    if v_row is null or nullif(btrim(v_row->>'road_address'), '') is null then raise exception 'complex_geo_complex_put: picked 인데 road_address 없음'; end if;
    v_key := public.complex_road_key(btrim(v_row->>'road_address'), v_c.sido_nm);
    if v_key is distinct from v_c.road_key then
      v_out := 'multi';
      p := jsonb_set(p, '{note}', to_jsonb(left(concat_ws(' · ', '도로명 키 다름(juso ' || coalesce(v_key, '없음') || ' ↔ 단지 ' || v_c.road_key || ') — 사람 판정', p->>'note'), 500)));
    end if;
  end if;
  -- 🔵 2026-12-08(다섯째 1) — 시도 기록 키워드 = 대상 함수가 견주는 거울(complex_geo_keyword) · EF 가 보낸 키워드와 다르면 거울 값을 남기고 note 에 적는다
  --    (EF 키워드를 그대로 남기면 거울과 영영 달라 'none' 이 매 런 다시 시도된다).
  v_kw := public.complex_geo_keyword(v_c.sido_nm, v_c.sigungu_nm, v_c.road_key);
  if nullif(btrim(p->>'keyword'), '') is not null and btrim(p->>'keyword') is distinct from v_kw then
    p := jsonb_set(p, '{note}', to_jsonb(left(concat_ws(' · ', p->>'note', '키워드 거울 다름(EF ' || btrim(p->>'keyword') || ')'), 500)));
  end if;
  insert into public.complex_geo_attempts (matched_from, outcome, candidates, note, keyword, rule_ver)
  values (v_addr, v_out, p->'candidates', left(p->>'note', 500), v_kw, nullif(btrim(p->>'rule_ver'), ''))
  on conflict (matched_from) do update set outcome = excluded.outcome, candidates = excluded.candidates, note = excluded.note,
                                           keyword = excluded.keyword, rule_ver = excluded.rule_ver,
                                           tries = public.complex_geo_attempts.tries + 1, tried_at = now();
  if v_out = 'picked' then
    -- 🔵 2026-12-08(여덟째 ①) — 그 단지에 lh_page 행이 있으면 그 행을 juso 로 바꾼다(단지당 한 행 · juso 먼저)
    update public.complex_geo g
       set matched_from = v_addr, road_address = btrim(v_row->>'road_address'), adm_cd = v_row->>'adm_cd', rn_mgt_sn = v_row->>'rn_mgt_sn',
           bd_mgt_sn = v_row->>'bd_mgt_sn', bd_nm = nullif(btrim(v_row->>'bd_nm'), ''), udrt_yn = v_row->>'udrt_yn',
           buld_mnnm = (v_row->>'buld_mnnm')::int, buld_slno = (v_row->>'buld_slno')::int,
           ent_x = case when v_ok then (v_row->>'ent_x')::double precision end, ent_y = case when v_ok then (v_row->>'ent_y')::double precision end,
           lat = case when v_ok then v_lat else g.lat end, lng = case when v_ok then v_lng else g.lng end,
           source = case when v_ok then 'juso' else 'lh_page' end,
           source_url = concat_ws(' · ', v_row->>'source_url', g.source_url),
           note = left(concat_ws(' · ', g.note, case when v_ok then 'juso 가 찾음 → juso 좌표' else 'juso 도로명만(좌표 빈 값) — LH 좌표 유지' end, v_row->>'note'), 500),
           checked_at = now()
     where g.complex_id = v_cid and g.source = 'lh_page'
       and not exists (select 1 from public.complex_geo g2 where g2.matched_from = v_addr);
    get diagnostics n = row_count;
    if n = 0 then
      insert into public.complex_geo (matched_from, complex_id, source, road_address, adm_cd, rn_mgt_sn, bd_mgt_sn, bd_nm, udrt_yn, buld_mnnm, buld_slno,
                                      ent_x, ent_y, lat, lng, source_url, note)
      values (v_addr, v_cid, 'juso', btrim(v_row->>'road_address'), v_row->>'adm_cd', v_row->>'rn_mgt_sn', v_row->>'bd_mgt_sn', nullif(btrim(v_row->>'bd_nm'), ''),
              v_row->>'udrt_yn', (v_row->>'buld_mnnm')::int, (v_row->>'buld_slno')::int,
              case when v_ok then (v_row->>'ent_x')::double precision end, case when v_ok then (v_row->>'ent_y')::double precision end,
              case when v_ok then v_lat end, case when v_ok then v_lng end, v_row->>'source_url', left(v_row->>'note', 500))
      on conflict do nothing;
      get diagnostics n = row_count;
    end if;
  end if;
  return jsonb_build_object('kind', 'complex', 'outcome', v_out, 'geo_inserted', n, 'xy', n > 0 and v_ok);
end
$function$;
revoke execute on function public.complex_geo_complex_put(jsonb) from public, anon, authenticated;
grant execute on function public.complex_geo_complex_put(jsonb) to service_role;

DO $$ begin
  if has_table_privilege('anon', 'public.complex_lh_coords', 'SELECT') or has_any_column_privilege('anon', 'public.complex_lh_coords', 'SELECT')
     or has_any_column_privilege('authenticated', 'public.complex_lh_coords', 'SELECT') then
    raise exception 'GUARD 공개 역할이 complex_lh_coords 를 읽는다';
  end if;
  if has_function_privilege('anon', 'public.complex_lh_coords_put(text, jsonb)', 'EXECUTE') then raise exception 'GUARD anon 이 complex_lh_coords_put 실행'; end if;
end $$;
