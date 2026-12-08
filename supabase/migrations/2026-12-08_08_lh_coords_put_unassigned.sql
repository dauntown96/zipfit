-- zipfit:function complex_lh_coords_put(text, jsonb) acl={postgres=X/postgres,service_role=X/postgres} secdef=false
--
-- complex_lh_coords_put 고침(2026-12-08 · 우편함 「코드·운영 — 12-08 여덟째」 ① 덧) — 짝 없는 탭(v_cid 빈 값)이 짝 선 탭보다 먼저 오면
--   번호 채움 조건의 v_cx.lh_sbd_lgo_no 가 「record "v_cx" is not assigned yet」(55000)로 함수 전체를 실패시켰다(EF 는 경고만 — 그 공고 탭 좌표가 갱신 안 됨).
--   첫 적재 37공고는 통과했으나 다시 걷기(#1508 뒤)에서 …21116 이 걸렸고, 롤백 시험에서 짝 없는 탭이 있는 넷(…21116 · …21058 · …21137 · …19308) 모두 재현.
--   고침: 그 값을 탭마다 비우는 글자 변수 v_cx_sbd 로 읽는다(짝 선 탭에서만 채움). 다른 줄 0 · 반환 꼴 · 권한 그대로.
-- 되돌리기: supabase/rpc 직전 사본(2026-12-08_07)으로 CREATE OR REPLACE.

DO $$ begin
  if position('v_cx.lh_sbd_lgo_no is null then' in (select prosrc from pg_proc where oid = 'public.complex_lh_coords_put(text, jsonb)'::regprocedure)) = 0 then
    raise exception 'GUARD complex_lh_coords_put 이 예상과 다름(07 판 아님)';
  end if;
end $$;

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
  v_sbd text; v_addr text; v_lat double precision; v_lng double precision; v_cx record; v_cx_sbd text; g record; n int;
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
    v_cid := null; v_by := null; v_note := null; v_cx_sbd := null;  -- 🔴 v_cx 는 짝 선 탭에서만 채워진다 — 아래 번호 채움은 v_cx_sbd 로 읽는다(2026-12-08 덧)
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
      v_cx_sbd := v_cx.lh_sbd_lgo_no;
      if v_cx.kind <> 'build' then v_note := 'not_build'; v_cid := null; v_by := null;
      elsif v_sbd is not null and v_cx.lh_sbd_lgo_no is not null and v_cx.lh_sbd_lgo_no <> v_sbd then v_note := 'code_differs'; v_cid := null; v_by := null;
      end if;
    end if;
    -- 번호 채움(②③으로 짝이 선 경우)
    if v_cid is not null and v_by in ('road_key', 'unit_address') and v_sbd ~ '^[A-Z][0-9]{5}$' and v_cx_sbd is null then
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
