-- zipfit:function complex_geo_rule_ver() acl={postgres=X/postgres,service_role=X/postgres} secdef=false
-- zipfit:function complex_geo_keyword(text,text,text) acl={postgres=X/postgres,service_role=X/postgres} secdef=false
-- zipfit:function complex_geo_targets(integer) acl={postgres=X/postgres,service_role=X/postgres} secdef=false
-- zipfit:function complex_geo_complex_targets(integer) acl={postgres=X/postgres,service_role=X/postgres} secdef=true
-- zipfit:function complex_geo_put(jsonb) acl={postgres=X/postgres,service_role=X/postgres} secdef=false
-- zipfit:function complex_geo_complex_put(jsonb) acl={postgres=X/postgres,service_role=X/postgres} secdef=false
-- zipfit:function complex_link_announcements(text[]) acl={postgres=X/postgres,service_role=X/postgres} secdef=false
-- zipfit:function zipfit_ops.complex_link_pending() acl={postgres=X/postgres} secdef=false
-- 단지 좌표 시도 기록 칸 · 매칭 원문 비교 btrim(2026-12-08 · 우편함 「코드·운영 — 12-08 다섯째」 1·2 · 둘째 회신 ② 제안 + ⑦1).
--   ① complex_geo_attempts 에 keyword · rule_ver 칸(NULL 허용 · 기본값 없음 — 표 다시 쓰기 없음).
--   ② complex_geo_rule_ver()(규칙 판 한 곳) · complex_geo_keyword()(logic.ts keywordOfComplex 거울).
--   ③ 대상 함수 둘: 'none' 은 기록 keyword·rule_ver 가 지금과 같을 때만 30일(칸 NULL 옛 행은 종전대로) · 결과에 rule_ver.
--   ④ put 둘: keyword·rule_ver 기록 · 키 = btrim(주소) · 세대 행 비교 btrim.
--   ⑤ 매칭 원문 비교를 「matched_from = btrim(세대 주소)」로(complex_link_announcements · 대상 둘 · zipfit_ops.complex_link_pending) — 저장 키는 다듬어 둔다:
--      ⑥ complex_geo · complex_geo_attempts 의 matched_from 앞뒤 공백 51 + 51행 btrim(같은 키 중복이 생기면 예외 → 전체 롤백). 세대 행 주소(원문)는 그대로.
-- 되돌리기: 이전 정의(git show 93e67bc:supabase/rpc/<이름>.sql)로 create · drop function complex_geo_rule_ver() · complex_geo_keyword(text,text,text) ·
--   alter table complex_geo_attempts drop column keyword, drop column rule_ver · 다듬은 키는 그대로 두어도 btrim 비교가 같은 결과(옛 정의는 원문 비교라 42행 잇기 빠짐 — 되돌릴 때 함께 볼 것).
alter table public.complex_geo_attempts add column keyword text, add column rule_ver text;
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
$function$;
revoke execute on function public.complex_geo_rule_ver() from public, anon, authenticated;
grant execute on function public.complex_geo_rule_ver() to service_role;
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
$function$;
revoke execute on function public.complex_geo_keyword(text, text, text) from public, anon, authenticated;
grant execute on function public.complex_geo_keyword(text, text, text) to service_role;
CREATE OR REPLACE FUNCTION public.complex_geo_targets(p_limit integer DEFAULT 6)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  -- 단지 도로명·좌표 자동 채움 대상(2026-11-17 · 우편함 「코드·운영 — 2장 …」 본 2) — EF complex-geo-fill 이 런마다 부른다.
  -- 대상 = 세대 행 주소(원문 그대로) 중 complex_id 빈칸 ∧ 숫자 있음 ∧ 도로명 키 NULL(잇기 함수와 같은 시도 — 세대 행 · 없으면 공고) ∧ complex_geo 에 없음
  --   ∧ 시도 기록이 막지 않음(picked · multi(사람 판정) 는 다시 안 함 · none 은 30일 · error 는 50분 뒤 다시).
  -- 🔵 2026-12-08(우편함 「코드·운영 — 12-08 다섯째」 1·2) — 원소마다 rule_ver · 세대 주소 비교는 btrim(세대 주소) = matched_from.
  -- 반환 [{address, names(세대 building_name · 공고 제목 — 여러 결과 고르기 재료), ann_ids}] · 오래된 주소부터 p_limit(1~20).
  select coalesce(jsonb_agg(jsonb_build_object('address', t.address, 'names', t.names, 'ann_ids', t.ann_ids, 'rule_ver', public.complex_geo_rule_ver()) order by t.first_at, t.address), '[]'::jsonb)
    from (select h.address, min(h.created_at) as first_at,
                 array_remove(array_agg(distinct nullif(btrim(h.building_name), '')), null)
                   || array_remove(array_agg(distinct nullif(btrim(a.title), '')), null) as names,
                 array_agg(distinct h.announcement_id) as ann_ids
            from public.housing_units h
            left join lateral (select a1.sido_nm, a1.title from public.announcements a1 where a1.announcement_id = h.announcement_id
                                order by a1.source limit 1) a on true
           where h.complex_id is null and h.address ~ '[0-9]'
             and public.complex_road_key(h.address, coalesce(h.sido_nm, a.sido_nm)) is null
             and not exists (select 1 from public.complex_geo g where g.matched_from = btrim(h.address))
             and not exists (select 1 from public.complex_geo_attempts t where t.matched_from = btrim(h.address)
                               and (t.outcome in ('picked', 'multi')
                                    -- 🔵 2026-12-08(다섯째 1) — 'none' 은 규칙 판이 지금과 같을 때만 30일(주소 단위 키워드는 주소에서만 나와 판으로 갈음 · 칸 NULL 옛 행은 종전대로).
                                    or (t.outcome = 'none' and t.tried_at > now() - interval '30 days'
                                        and (t.rule_ver is null or t.rule_ver = public.complex_geo_rule_ver()))
                                    or (t.outcome = 'error' and t.tried_at > now() - interval '50 minutes')))
           group by h.address
           order by min(h.created_at), h.address
           limit greatest(1, least(coalesce(p_limit, 6), 20))) t
$function$;
CREATE OR REPLACE FUNCTION public.complex_geo_complex_targets(p_limit integer DEFAULT 20)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  -- 단지 좌표 전 단지 채움 대상(2026-11-22 · 우편함 「코드·운영 — 셋째 묶음」 A) — EF complex-geo-fill ?mode=complex 가 런마다 부른다.
  -- 🔵 2026-12-08(우편함 「코드·운영 — 12-08 다섯째」 1·2) — 반환에 rule_ver(규칙 판 · complex_geo_rule_ver()) · 세대 주소 비교는 btrim(세대 주소) = matched_from(저장 키는 다듬어 둔다).
  -- 반환 {mem_ok, mem_available_mb, refill[{id, adm_cd, rn_mgt_sn, udrt_yn, buld_mnnm, buld_slno}], complexes[{complex_id, address, sido_nm, sigungu_nm, road_key, names}]}.
  --   mem_ok false(최근 2시간 안 메모리 가용 < 300MB)면 두 목록 모두 빈다 · refill 이 먼저 · 합쳐 p_limit(1~40).
  with m as (select (select l.mem_available from zipfit_ops.instance_metrics_log l where l.at > now() - interval '2 hours' order by l.at desc limit 1) as avail),
  ok as (select coalesce(m.avail >= 300 * 1024 * 1024, true) as mem_ok, round(m.avail / 1048576.0) as mb from m),
  lim as (select greatest(1, least(coalesce(p_limit, 20), 40)) as n),
  rf as (select g.id, g.adm_cd, g.rn_mgt_sn, g.udrt_yn, g.buld_mnnm, g.buld_slno
           from public.complex_geo g, ok
          where ok.mem_ok and g.source = 'juso' and g.lat is null and g.adm_cd ~ '^[0-9]{10}$' and g.rn_mgt_sn is not null and g.buld_mnnm is not null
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
            and not exists (select 1 from public.complex_geo g where g.complex_id = c.id)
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
CREATE OR REPLACE FUNCTION public.complex_geo_put(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- 단지 도로명·좌표 자동 채움 한 주소의 결과를 쓴다(2026-11-17 · 우편함 「코드·운영 — 2장 …」 본 2) — EF complex-geo-fill 이 주소마다 부른다.
-- p = {address, outcome(picked|multi|none|error), candidates, note, row{road_address, adm_cd, rn_mgt_sn, bd_mgt_sn, bd_nm, udrt_yn, buld_mnnm, buld_slno,
--      ent_x, ent_y, lat, lng, source_url, note}}.
--   ① 시도 기록 complex_geo_attempts 한 행(주소마다 하나 · 다시 시도하면 덮고 tries + 1).
--   ② picked 면 complex_geo 한 행(source juso · 있으면 그대로 — 사람·소급 행을 덮지 않는다) · 좌표가 한국 범위(위도 33~39 · 경도 124~132) 밖이면 좌표 칸 비움.
--   ③ 새 행이 생겼으면 그 주소의 세대 행 공고로 complex_link_announcements(둘째 키가 잇는다).
-- 🔵 2026-12-08(우편함 「코드·운영 — 12-08 다섯째」 1·2) — p.keyword · p.rule_ver 를 시도 기록에 남긴다 · 키(matched_from)는 btrim(주소) · 세대 행 비교도 btrim.
-- 🔴 세대 행 주소(원문)는 건드리지 않는다 · 세대 행에 없는 주소는 받지 않는다.
declare
  v_addr text := btrim(p->>'address'); v_out text := p->>'outcome'; v_row jsonb := p->'row'; v_ids text[]; n int := 0; v_link jsonb;
  v_lat double precision; v_lng double precision; v_ok boolean;
begin
  if v_addr is null or v_out is null or v_out not in ('picked', 'multi', 'none', 'error') then raise exception 'complex_geo_put: address · outcome(picked|multi|none|error)'; end if;
  if not exists (select 1 from public.housing_units h where btrim(h.address) = v_addr) then raise exception 'complex_geo_put: 세대 행에 없는 주소'; end if;
  insert into public.complex_geo_attempts (matched_from, outcome, candidates, note, keyword, rule_ver)
  values (v_addr, v_out, p->'candidates', left(p->>'note', 500), nullif(btrim(p->>'keyword'), ''), nullif(btrim(p->>'rule_ver'), ''))
  on conflict (matched_from) do update set outcome = excluded.outcome, candidates = excluded.candidates, note = excluded.note,
                                           keyword = excluded.keyword, rule_ver = excluded.rule_ver,
                                           tries = public.complex_geo_attempts.tries + 1, tried_at = now();
  if v_out = 'picked' then
    if v_row is null or nullif(btrim(v_row->>'road_address'), '') is null then raise exception 'complex_geo_put: picked 인데 road_address 없음'; end if;
    v_lat := (v_row->>'lat')::double precision; v_lng := (v_row->>'lng')::double precision;
    v_ok := v_lat between 33 and 39 and v_lng between 124 and 132;
    insert into public.complex_geo (matched_from, source, road_address, adm_cd, rn_mgt_sn, bd_mgt_sn, bd_nm, udrt_yn, buld_mnnm, buld_slno,
                                    ent_x, ent_y, lat, lng, source_url, note)
    values (v_addr, 'juso', btrim(v_row->>'road_address'), v_row->>'adm_cd', v_row->>'rn_mgt_sn', v_row->>'bd_mgt_sn', nullif(btrim(v_row->>'bd_nm'), ''), v_row->>'udrt_yn',
            (v_row->>'buld_mnnm')::int, (v_row->>'buld_slno')::int,
            case when v_ok then (v_row->>'ent_x')::double precision end, case when v_ok then (v_row->>'ent_y')::double precision end,
            case when v_ok then v_lat end, case when v_ok then v_lng end, v_row->>'source_url', left(v_row->>'note', 500))
    on conflict (matched_from) do nothing;
    get diagnostics n = row_count;
    if n > 0 then
      v_ids := array(select distinct h.announcement_id from public.housing_units h where btrim(h.address) = v_addr and h.announcement_id is not null);
      if cardinality(v_ids) > 0 then v_link := public.complex_link_announcements(v_ids); end if;
    end if;
  end if;
  return jsonb_build_object('outcome', v_out, 'geo_inserted', n, 'link', v_link);
end
$function$;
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
           lat = case when v_out = 'picked' and v_ok then v_lat end, lng = case when v_out = 'picked' and v_ok then v_lng end,
           source_url = case when v_out = 'picked' and v_ok and coalesce(g.source_url, '') !~ 'addrCoordApi'
                             then concat_ws(' · ', g.source_url, 'https://business.juso.go.kr/addrlink/addrCoordApi.do') else g.source_url end,
           note = left(concat_ws(' · ', g.note, p->>'note'), 500), checked_at = now()
     where g.id = (p->>'id')::bigint and g.source = 'juso' and g.lat is null;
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
    insert into public.complex_geo (matched_from, complex_id, source, road_address, adm_cd, rn_mgt_sn, bd_mgt_sn, bd_nm, udrt_yn, buld_mnnm, buld_slno,
                                    ent_x, ent_y, lat, lng, source_url, note)
    values (v_addr, v_cid, 'juso', btrim(v_row->>'road_address'), v_row->>'adm_cd', v_row->>'rn_mgt_sn', v_row->>'bd_mgt_sn', nullif(btrim(v_row->>'bd_nm'), ''),
            v_row->>'udrt_yn', (v_row->>'buld_mnnm')::int, (v_row->>'buld_slno')::int,
            case when v_ok then (v_row->>'ent_x')::double precision end, case when v_ok then (v_row->>'ent_y')::double precision end,
            case when v_ok then v_lat end, case when v_ok then v_lng end, v_row->>'source_url', left(v_row->>'note', 500))
    on conflict do nothing;
    get diagnostics n = row_count;
  end if;
  return jsonb_build_object('kind', 'complex', 'outcome', v_out, 'geo_inserted', n, 'xy', n > 0 and v_ok);
end
$function$;
CREATE OR REPLACE FUNCTION public.complex_link_announcements(p_ids text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- 단지 잇기(2026-11-11 · 우편함 「코드·운영 — 단지 키 2차 …」 2) — 수집이 새 공고 확정분을 채운다. 부르는 곳: EF collect-announcements(LH 상세 upsert 뒤 · precise_address)
--   · EF collect-lh-images(단지 그림 upsert 뒤 · sbd_lgo_no). 원문 값만 쓴다(원칙 30) — 표시 이름(display_name)은 비워 둔다(세대 행이 생기면 분석·소급이 채운다).
-- ① 도로명: complex_road_key(precise_address, sido_nm) 가 있으면 그 road 별칭의 단지에 잇는다 · 없으면 단지를 새로 만들고 road 별칭(added_by collect) ·
--    같은 키의 단지가 다른 kind(매입 ↔ 건설)면 잇지 않는다(보류 수만 센다). 전세임대는 단지를 만들지 않는다.
-- ② LH 코드: 건설형 공고에서 코드(단지 그림 · 커트라인 pan_id)가 하나이고 아직 별칭이 없으며 그 공고 도로명 키(건설형 세대 행 · 없으면 precise_address)가
--    하나일 때만 lh_code 별칭(1차 규칙). 이름으로는 잇지 않는다.
-- 🔵 2026-11-12(우편함 「코드·운영 — 단지 키 3차 + …」 1 · 단지 키 2차 ⑦ 1·2 판정) — 셋을 더한다:
-- ③ 이름: 단지를 새로 만들 때 · 이은 단지의 display_name 이 비었을 때 공고 building_name(MYHOME hsmpNm · 원문 단지명)으로 채운다(원문 값 · 덮어쓰지 않음).
-- ④ 코드 고르기: 공고 하나에 코드가 여럿이라 ②가 못 붙인 코드 — 커트라인 행 sbd_lgo_nm(LH 단지 이름 원문)으로 같은 공고 세대 행 building_name 을
--    글자 그대로 앞머리 일치(building_name like sbd_lgo_nm || '%')로 고르고, 고른 세대 행의 도로명 키가 하나 ∧ 그 키의 건설형 단지가 있으면 lh_code 별칭.
--    이름으로 단지를 합치지 않는다 — 같은 공고 안에서 코드를 고르는 데만 쓴다(다른 공고·다른 단지로 넘어가지 않음).
-- ⑤ 세대 행: 이 공고 세대 행 중 complex_id 가 비고 도로명 키가 있는 행을 그 키의 단지에 잇는다(같은 kind 만 · 없으면 1차 규칙대로 단지 + road 별칭 —
--    display_name = 그 세대 행 building_name). 분석이 세대 행을 쓴 뒤 이 함수를 다시 부르면 채워진다(스킬 v11.6 전까지 코드·운영 회차가 소급으로 부른다).
-- 🔵 2026-11-17(우편함 「코드·운영 — 2장 …」 본 1 · #1030 둘째 키 승인) — ⑤의 둘째 키: 세대 행 주소의 도로명 키가 NULL(지번 꼴 · 시도 없음)이고
--    그 주소(원문 그대로)가 complex_geo.matched_from 과 같으면 complex_road_key(complex_geo.road_address) 로 잇는다(source pending · 도로명 없는 행은 잇지 않음).
--    새 단지를 만들면 road 별칭 출처 = complex_geo.road_address · 이은 단지가 아직 어느 complex_geo 행에도 없으면 그 행 complex_id 를 채운다(단지 하나에 한 행).
-- 🔵 2026-11-17(우편함 「코드·운영 — 4장 …」 본 2 · 3장 ② 승인) — 단지를 새로 만들 때 complexes.sido_nm = 주소 첫 토큰이 시도 이름이면 그 토큰(원문 그대로)
--    → 아니면 세대 sido_nm → 아니면 공고 sido_nm(① precise_address 는 그 주소 첫 토큰 → 공고 sido_nm). 경산 셋이 LH 공고 행 시도(지역본부 「대구광역시」)로 든 꼴(3장).
--    「광주시」는 경기 광주시와 겹쳐 시도로 읽지 않는다(complex_road_key 와 같다). 기존 단지는 건드리지 않는다.
-- 동시 호출은 권고 잠금으로 한 줄로 세운다. 반환: {ids, link, new_complex, code, hold, name, code_pick, unit, unit_geo, geo_cid}
declare
  r record; v_kind text; v_rk text; v_cid bigint; v_ckind text; v_codes text[]; v_keys text[];
  n_link int := 0; n_new int := 0; n_code int := 0; n_hold int := 0; n int;
  n_name int := 0; n_pick int := 0; n_unit int := 0; cr record; u record; n_ugeo int := 0; n_gcid int := 0;
begin
  if p_ids is null or cardinality(p_ids) = 0 then return jsonb_build_object('ids', 0); end if;
  if cardinality(p_ids) > 2000 then p_ids := p_ids[1:2000]; end if;
  perform pg_advisory_xact_lock(hashtext('zipfit.complex_link'));
  for r in select distinct on (a.announcement_id) a.announcement_id, a.precise_address, a.sido_nm, a.sigungu_nm, a.supply_org, a.housing_type, a.housing_type_family,
                  nullif(btrim(a.building_name), '') as building_name
             from public.announcements a where a.announcement_id = any(p_ids) order by a.announcement_id, a.source loop
    v_kind := case when coalesce(r.housing_type, '') ~ '전세임대' then null
                   when coalesce(r.housing_type_family, '') = '매입임대' or coalesce(r.housing_type, '') ~ '매입|집주인' then 'buy'
                   else 'build' end;
    continue when v_kind is null;
    v_rk := public.complex_road_key(r.precise_address, r.sido_nm);
    if v_rk is not null then
      v_cid := null;
      select c.id, c.kind into v_cid, v_ckind from public.complex_aliases ca join public.complexes c on c.id = ca.complex_id
       where ca.alias_type = 'road' and ca.alias_value = v_rk;
      if v_cid is not null and v_ckind <> v_kind then
        n_hold := n_hold + 1; v_cid := null;
      elsif v_cid is null then
        insert into public.complexes (kind, supplier, sido_nm, sigungu_nm, road_key, display_name)
        values (v_kind, r.supply_org,
                case when split_part(regexp_replace(btrim(coalesce(r.precise_address, '')), '\s+', ' ', 'g'), ' ', 1) ~ '^(서울특별시|서울시|서울|부산광역시|부산시|부산|대구광역시|대구시|대구|인천광역시|인천시|인천|광주광역시|광주|전라남도|전남|전남광주통합특별시|전남광주|대전광역시|대전시|대전|울산광역시|울산시|울산|세종특별자치시|세종시|세종|경기도|경기|강원특별자치도|강원도|강원|충청북도|충북|충청남도|충남|전북특별자치도|전라북도|전북|경상북도|경북|경상남도|경남|제주특별자치도|제주도|제주)$'
                     then split_part(regexp_replace(btrim(r.precise_address), '\s+', ' ', 'g'), ' ', 1) else r.sido_nm end,
                r.sigungu_nm, v_rk, r.building_name) returning id into v_cid;
        insert into public.complex_aliases (complex_id, alias_type, alias_value, source, evidence, added_by, confirmed)
        values (v_cid, 'road', v_rk, 'announcements.precise_address', 'complex_road_key(precise_address, sido_nm) · 공고 ' || r.announcement_id, 'collect', 'auto');
        n_new := n_new + 1;
      end if;
      if v_cid is not null then
        insert into public.announcement_complexes (announcement_id, complex_id, source) values (r.announcement_id, v_cid, 'precise_address') on conflict do nothing;
        get diagnostics n = row_count; n_link := n_link + n;
        if r.building_name is not null then
          update public.complexes set display_name = r.building_name where id = v_cid and display_name is null;
          get diagnostics n = row_count; n_name := n_name + n;
        end if;
      end if;
    end if;
    if v_kind = 'build' then
      select array_agg(distinct x.code) into v_codes from (
        select i.sbd_lgo_no as code from public.announcement_complex_images i where i.announcement_id = r.announcement_id
        union select s.sbd_lgo_no from public.lh_cutoff_scores s where s.pan_id = r.announcement_id) x
       where x.code ~ '^[CD][0-9]{5}$';
      if cardinality(v_codes) = 1 and not exists (select 1 from public.complex_aliases ca where ca.alias_type = 'lh_code' and ca.alias_value = v_codes[1]) then
        v_keys := array(select distinct k from (select public.complex_road_key(h.address, coalesce(h.sido_nm, r.sido_nm)) as k from public.housing_units h
                                                where h.announcement_id = r.announcement_id) q where k is not null);
        if cardinality(v_keys) = 0 and v_rk is not null then v_keys := array[v_rk]; end if;
        if cardinality(v_keys) = 1 then
          v_cid := null;
          select c.id into v_cid from public.complex_aliases ca join public.complexes c on c.id = ca.complex_id
           where ca.alias_type = 'road' and ca.alias_value = v_keys[1] and c.kind = 'build';
          if v_cid is not null then
            insert into public.complex_aliases (complex_id, alias_type, alias_value, source, evidence, added_by, confirmed)
            values (v_cid, 'lh_code', v_codes[1], 'announcement_complex_images · lh_cutoff_scores', '공고 하나에 코드 하나 ∧ 그 공고 도로명 키 하나 · 공고 ' || r.announcement_id, 'collect', 'auto')
            on conflict do nothing;
            get diagnostics n = row_count;
            if n > 0 then
              n_code := n_code + 1;
              update public.complexes set lh_sbd_lgo_no = v_codes[1] where id = v_cid and lh_sbd_lgo_no is null;
              insert into public.announcement_complexes (announcement_id, complex_id, source) values (r.announcement_id, v_cid, 'lh_code') on conflict do nothing;
            end if;
          end if;
        end if;
      end if;
      -- ④ 코드 고르기(커트라인 이름 ↔ 같은 공고 세대 건물명 앞머리)
      for cr in select distinct s.sbd_lgo_no as code, s.sbd_lgo_nm as nm from public.lh_cutoff_scores s
                where s.pan_id = r.announcement_id and s.sbd_lgo_no ~ '^[CD][0-9]{5}$' and nullif(btrim(s.sbd_lgo_nm), '') is not null
                  and not exists (select 1 from public.complex_aliases ca where ca.alias_type = 'lh_code' and ca.alias_value = s.sbd_lgo_no) loop
        v_keys := array(select distinct k from (select public.complex_road_key(h.address, coalesce(h.sido_nm, r.sido_nm)) as k from public.housing_units h
                                                where h.announcement_id = r.announcement_id and h.building_name like cr.nm || '%') q where k is not null);
        continue when cardinality(v_keys) <> 1;
        v_cid := null;
        select cc.id into v_cid from public.complex_aliases ca join public.complexes cc on cc.id = ca.complex_id
         where ca.alias_type = 'road' and ca.alias_value = v_keys[1] and cc.kind = 'build';
        continue when v_cid is null;
        insert into public.complex_aliases (complex_id, alias_type, alias_value, source, evidence, added_by, confirmed)
        select v_cid, 'lh_code', cr.code, 'lh_cutoff_scores.sbd_lgo_nm · housing_units.building_name',
               '커트라인 이름 「' || cr.nm || '」 ↔ 같은 공고 세대 건물명 앞머리 · 도로명 키 하나 · 공고 ' || r.announcement_id, 'collect', 'auto'
         where not exists (select 1 from public.complex_aliases ca where ca.alias_type = 'lh_code' and ca.alias_value = cr.code);
        get diagnostics n = row_count;
        if n > 0 then
          n_pick := n_pick + 1;
          update public.complexes set lh_sbd_lgo_no = cr.code where id = v_cid and lh_sbd_lgo_no is null;
          insert into public.announcement_complexes (announcement_id, complex_id, source) values (r.announcement_id, v_cid, 'lh_code') on conflict do nothing;
        end if;
      end loop;
    end if;
    -- ⑤ 세대 행 complex_id(도로명 키 · 같은 kind)
    for u in select q.id, coalesce(q.k1, public.complex_road_key(g.road_address, q.sd)) as k, q.k1 is null and g.id is not null as by_geo, g.id as gid,
                    q.bn, q.sd, q.sg, coalesce(q.tk, q.sd) as csd
               from (select h.id, h.address, public.complex_road_key(h.address, coalesce(h.sido_nm, r.sido_nm)) as k1, nullif(btrim(h.building_name), '') as bn,
                            coalesce(h.sido_nm, r.sido_nm) as sd, coalesce(h.sigungu_nm, r.sigungu_nm) as sg,
                            case when split_part(regexp_replace(btrim(coalesce(h.address, '')), '\s+', ' ', 'g'), ' ', 1) ~ '^(서울특별시|서울시|서울|부산광역시|부산시|부산|대구광역시|대구시|대구|인천광역시|인천시|인천|광주광역시|광주|전라남도|전남|전남광주통합특별시|전남광주|대전광역시|대전시|대전|울산광역시|울산시|울산|세종특별자치시|세종시|세종|경기도|경기|강원특별자치도|강원도|강원|충청북도|충북|충청남도|충남|전북특별자치도|전라북도|전북|경상북도|경북|경상남도|경남|제주특별자치도|제주도|제주)$'
                                 then split_part(regexp_replace(btrim(h.address), '\s+', ' ', 'g'), ' ', 1) end as tk
                       from public.housing_units h where h.announcement_id = r.announcement_id and h.complex_id is null) q
               left join public.complex_geo g on q.k1 is null and g.matched_from = btrim(q.address) and g.source <> 'pending' and g.road_address is not null loop
      continue when u.k is null;
      v_cid := null; v_ckind := null;
      select cc.id, cc.kind into v_cid, v_ckind from public.complex_aliases ca join public.complexes cc on cc.id = ca.complex_id
       where ca.alias_type = 'road' and ca.alias_value = u.k;
      if v_cid is not null and v_ckind <> v_kind then
        n_hold := n_hold + 1; continue;
      elsif v_cid is null then
        insert into public.complexes (kind, supplier, sido_nm, sigungu_nm, road_key, display_name) values (v_kind, r.supply_org, u.csd, u.sg, u.k, u.bn) returning id into v_cid;
        insert into public.complex_aliases (complex_id, alias_type, alias_value, source, evidence, added_by, confirmed)
        values (v_cid, 'road', u.k, case when u.by_geo then 'complex_geo.road_address' else 'housing_units.address' end,
                case when u.by_geo then 'complex_road_key(complex_geo.road_address) · matched_from = 세대 주소 · complex_geo ' || u.gid || ' · 공고 ' || r.announcement_id
                     else 'complex_road_key(address, sido_nm) · 세대 행 · 공고 ' || r.announcement_id end, 'collect', 'auto');
        n_new := n_new + 1;
      end if;
      update public.housing_units set complex_id = v_cid where id = u.id and complex_id is null;
      get diagnostics n = row_count; n_unit := n_unit + n;
      if u.by_geo then
        n_ugeo := n_ugeo + n;
        update public.complex_geo set complex_id = v_cid
         where id = u.gid and complex_id is null and not exists (select 1 from public.complex_geo g2 where g2.complex_id = v_cid);
        get diagnostics n = row_count; n_gcid := n_gcid + n;
      end if;
      insert into public.announcement_complexes (announcement_id, complex_id, source) values (r.announcement_id, v_cid, 'housing_units') on conflict do nothing;
      if u.bn is not null then update public.complexes set display_name = u.bn where id = v_cid and display_name is null; end if;
    end loop;
  end loop;
  return jsonb_build_object('ids', cardinality(p_ids), 'link', n_link, 'new_complex', n_new, 'code', n_code, 'hold', n_hold,
                            'name', n_name, 'code_pick', n_pick, 'unit', n_unit, 'unit_geo', n_ugeo, 'geo_cid', n_gcid);
end
$function$;
CREATE OR REPLACE FUNCTION zipfit_ops.complex_link_pending()
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- 새 분석 공고 단지 잇기(2026-11-12 · 우편함 「코드·운영 — Visual 갱신 뒤 승인 멈춤 안 C 시험 + 새 분석 공고 단지 잇기 자동 호출 …」 2).
--   분석이 세대 행을 쓴 뒤 complex_link_announcements 를 아무도 부르지 않아 새 공고 세대 행 complex_id 가 비었다(…21051 0/2 · run 427).
--   pg_cron zipfit-complex-link-pending 이 매시 부른다: 대상 = ① complex_id 가 비고 도로명 키가 있는 세대 행의 공고 ② 지난 2일 안에 세대 행이 생긴 공고
--   (코드 고르기 · 이름 채움 재료) · 최대 2,000 · 대상 0 이면 잇기 함수를 부르지 않는다. 쓰기는 잇기 함수 규칙 그대로(원문 값만 · 이름으로 합치지 않음).
-- 🔵 2026-11-12(우편함 「코드·운영 — 0장 일곱 …」 5 · #1006 ⑦ 1) — 부를 때마다 결과를 zipfit_ops.complex_link_runs 에 한 행 남긴다(대상 0 포함 ·
--   30일 넘은 행은 같은 자리에서 지운다) — pg_cron 은 반환값을 「1 row」로만 남겨 하루 변경 수를 셀 수 없었다. health-ops ℹ️ complex_link_daily 가 읽는다.
-- 🔵 2026-11-17(우편함 「코드·운영 — 2장 …」 본 1) — 대상 ①에 둘째 키 자리를 더한다: complex_id 가 비고 도로명 키는 NULL 이나
--   주소가 complex_geo.matched_from 과 같은(source pending 밖 · 도로명 있음) 세대 행의 공고.
-- 🔵 2026-11-17(우편함 「코드·운영 — 3장 …」 0장 2) — 대상 ①의 도로명 키 시도가 세대 sido_nm 이 비면 공고 sido_nm(공고 행 source 순 첫 행)으로
--   물러난다(잇기 함수 ⑤와 같은 꼴 — 종전에는 세대 sido 가 빈 행이 2일 뒤 다시 불리지 않았다).
-- 🔵 2026-11-17(우편함 「코드·운영 — 4장 …」 본 1 4) — 부를 때마다 끝에 public.complex_lh_code_fill()(단지 ↔ LH 단지 번호 채움 · 대상 0이면 쓰기 0)을 부르고
--   그 결과를 r 의 lh_fill 칸에 함께 남긴다(새 단지가 생겨도 같은 규칙으로 채워진다).
-- 🔵 2026-11-17(우편함 「코드·운영 — 5장 …」 본 1 4) — 단지 번호 채움 앞에 public.complex_sigungu_fill()(시군구 빈칸 단지 — 세대 주소 · 대상 0이면 쓰기 0)을
--   부르고 결과를 sgg_fill 칸에 남긴다(새 단지가 세대·공고 시군구 빈칸으로 생겨도 같은 규칙으로 채워진다 · 그 뒤 단지 번호 채움이 그 단지도 본다).
declare ids text[]; r jsonb;
begin
  ids := array(select distinct x from (
      select h.announcement_id x from public.housing_units h
        left join lateral (select a.sido_nm from public.announcements a where a.announcement_id = h.announcement_id order by a.source limit 1) an on true
       where h.complex_id is null and h.address is not null
         and (public.complex_road_key(h.address, coalesce(h.sido_nm, an.sido_nm)) is not null
              or exists (select 1 from public.complex_geo g where g.matched_from = btrim(h.address) and g.source <> 'pending' and g.road_address is not null))
      union
      select h.announcement_id from public.housing_units h where h.created_at > now() - interval '2 days') z
    where x is not null order by 1 limit 2000);
  if cardinality(ids) = 0 then r := jsonb_build_object('ids', 0);
  else r := public.complex_link_announcements(ids); end if;
  r := r || jsonb_build_object('sgg_fill', public.complex_sigungu_fill());
  r := r || jsonb_build_object('lh_fill', public.complex_lh_code_fill());
  insert into zipfit_ops.complex_link_runs(result) values (r);
  delete from zipfit_ops.complex_link_runs where at < now() - interval '30 days';
  return r;
end
$function$;
do $$
declare d1 int; d2 int; n1 int; n2 int;
begin
  select count(*) into d1 from (select btrim(matched_from) from public.complex_geo where matched_from is not null group by 1 having count(*) > 1) x;
  select count(*) into d2 from (select btrim(matched_from) from public.complex_geo_attempts group by 1 having count(*) > 1) x;
  if d1 + d2 > 0 then raise exception 'matched_from btrim 뒤 같은 키 중복 (geo %, attempts %)', d1, d2; end if;
  update public.complex_geo set matched_from = btrim(matched_from) where matched_from <> btrim(matched_from);
  get diagnostics n1 = row_count;
  update public.complex_geo_attempts set matched_from = btrim(matched_from) where matched_from <> btrim(matched_from);
  get diagnostics n2 = row_count;
  raise notice 'matched_from btrim: complex_geo %, complex_geo_attempts %', n1, n2;
end $$;
