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
$function$
