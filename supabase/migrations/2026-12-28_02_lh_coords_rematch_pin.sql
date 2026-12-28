-- LH 공고 지도 탭 다시 짝짓기에 핀 쓰기를 더함 — 단지가 탭보다 늦게 생기면 짝은 서는데 핀이 영영 없던 자리
-- (우편함 「1228 코드·운영 3 — 운영 묶음 넷」 일 3 · 2026-12-28 코드·운영)
-- 지금: complex_lh_coords_put 은 탭을 받을 때 한 번만 핀을 쓴다. 단지가 그 뒤에 생기면 complex_lh_coords_rematch 가 짝만 맺고 핀은 쓰지 않는다.
-- 걸린 곳(2026-12-28 전수 · 짝 선 탭 129): 단지 1곳 — 과천주암 C2블록(9527 · 열린 공고 …21178 · 탭 16:17 → 단지 16:37 KST, 12-16).
-- 병합 뒤 첫 매시 41분 실행이 그 단지에 lh_page 한 행을 쓴다 → 카드 지도 핀이 LH 좌표 자리로 옮는다(화면 코드는 그대로).
-- 되돌리기: git show <이전 커밋>:supabase/rpc/complex_lh_coords_rematch.sql 을 새 마이그레이션으로 · 쓴 핀은 complex_geo note 의 「짝 뒤 핀」으로 찾는다.
-- zipfit:function complex_lh_coords_rematch() acl={postgres=X/postgres} secdef=false

set local lock_timeout = '5s';

CREATE OR REPLACE FUNCTION public.complex_lh_coords_rematch()
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- LH 공고 페이지 탭 다시 짝짓기(2026-12-15 · 우편함 「코드·운영 — 안 C′ 구현 …」 2·3 · 안 C 0장 표 3).
-- 계기: complex_lh_coords_put 은 탭을 받을 때 한 번만 짝짓는다 — 탭 뒤에 단지가 생기거나 단지 번호가 채워지면 complex_id 가 영영 비었다(12-15 7행 중 6행).
-- 부르는 곳: zipfit_ops.complex_link_pending(매시 · 공고 잇기 앞 — 여기서 채운 코드로 같은 실행의 ⓪ 잇기가 선다).
-- A. complex_id 빈 탭 행마다 put 과 같은 규칙 ①②③(🔴 put 의 짝짓기 블록과 같은 규칙 — 한쪽을 고치면 다른 쪽도):
--   ① 단지 번호(lh_sbd_lgo_no ∪ lh_code 별칭) ② 도로명 키(소재지 · 공고 sido_nm → road_key ∪ road 별칭) ③ 같은 공고 세대 주소(공백 걷음)
--   한 규칙이 단지 둘 이상 · 규칙끼리 다른 단지 · build 아님 · 단지 번호가 다른 번호면 짝 0(행 그대로 · 표지 고치지 않음).
--   ②③으로 짝 ∧ 단지 번호 빈칸 ∧ 그 번호가 다른 단지·별칭에 없음 → lh_code 별칭 + lh_sbd_lgo_no(아니면 match_note code_conflict · 채움 0).
--   짝이 선 행만 complex_id · matched_by · match_note 를 쓴다(seen_at · 좌표 · 원문 칸은 그대로).
-- B. ⑦ 병합(탭): road_key 빈 build 단지에 짝 선 탭들의 도로명 키가 정확히 하나이고 그 키가 어느 단지 road_key·road 별칭에도 없으면
--   그 단지에 road_key 와 road 별칭을 채운다(빈칸일 때만 · 덮어쓰기 0).
-- C. 핀(2026-12-28 · 우편함 「1228 코드·운영 3」 일 3): 짝이 선 좌표 있는 탭의 단지에 complex_geo 행이 하나도 없으면 put 과 같은 lh_page 한 행(가장 최근 탭).
--   계기: 핀은 수집 put 몫이라 두었는데 put 은 그 공고 탭을 다시 받지 않는다 — 단지가 탭보다 늦게 생긴 과천주암 C2(단지 9527)가 짝은 섰으나 핀이 없어
--   카드 지도가 지번 지오코딩 자리(단지에서 약 1km)에 섰다. 있는 행(juso · lh_page · pending)은 건드리지 않는다.
-- 반환 {rows, lh_code, road_key, unit_address, still, code_filled, code_conflict, road_fill, pin_new} — 좌표 값 0.
declare
  t record; m record; v_c1 bigint[]; v_c2 bigint[]; v_c3 bigint[]; v_cid bigint; v_by text; v_note text; v_key text; v_cx record; n int;
  r jsonb := jsonb_build_object('rows', 0, 'lh_code', 0, 'road_key', 0, 'unit_address', 0, 'still', 0, 'code_filled', 0, 'code_conflict', 0, 'road_fill', 0, 'pin_new', 0);
begin
  perform pg_advisory_xact_lock(hashtext('zipfit.complex_link'));
  for t in select c.announcement_id as aid, c.tab_no, nullif(btrim(c.sbd_lgo_no), '') as sbd, nullif(btrim(c.page_address), '') as addr,
                  (select a.sido_nm from public.announcements a where a.announcement_id = c.announcement_id order by a.source limit 1) as sido
             from public.complex_lh_coords c where c.complex_id is null order by 1, 2 limit 2000 loop
    r := jsonb_set(r, '{rows}', to_jsonb((r->>'rows')::int + 1));
    v_c1 := case when t.sbd is null then '{}' else array(
              select c.id from public.complexes c where c.lh_sbd_lgo_no = t.sbd
              union select a.complex_id from public.complex_aliases a where a.alias_type = 'lh_code' and a.alias_value = t.sbd) end;
    v_key := public.complex_road_key(t.addr, t.sido);
    v_c2 := case when v_key is null then '{}' else array(
              select c.id from public.complexes c where c.road_key = v_key
              union select a.complex_id from public.complex_aliases a where a.alias_type = 'road' and a.alias_value = v_key) end;
    v_c3 := case when t.addr is null then '{}' else array(
              select distinct h.complex_id from public.housing_units h
               where h.announcement_id = t.aid and h.complex_id is not null
                 and regexp_replace(coalesce(h.address, ''), '\s', '', 'g') = regexp_replace(t.addr, '\s', '', 'g')) end;
    v_cid := null; v_by := null; v_note := null;
    if cardinality(v_c1) > 1 or cardinality(v_c2) > 1 or cardinality(v_c3) > 1 then null;
    elsif cardinality(v_c1) = 1 then v_cid := v_c1[1]; v_by := 'lh_code';
    elsif cardinality(v_c2) = 1 then v_cid := v_c2[1]; v_by := 'road_key';
    elsif cardinality(v_c3) = 1 then v_cid := v_c3[1]; v_by := 'unit_address';
    end if;
    if v_cid is not null and ((cardinality(v_c2) = 1 and v_c2[1] <> v_cid) or (cardinality(v_c3) = 1 and v_c3[1] <> v_cid)) then v_cid := null; end if;
    if v_cid is not null then
      select c.kind, c.lh_sbd_lgo_no into v_cx from public.complexes c where c.id = v_cid;
      if v_cx.kind <> 'build' or (t.sbd is not null and v_cx.lh_sbd_lgo_no is not null and v_cx.lh_sbd_lgo_no <> t.sbd) then v_cid := null; end if;
    end if;
    if v_cid is null then r := jsonb_set(r, '{still}', to_jsonb((r->>'still')::int + 1)); continue; end if;
    if v_by in ('road_key', 'unit_address') and t.sbd ~ '^[A-Z][0-9]{5}$' and v_cx.lh_sbd_lgo_no is null then
      if exists (select 1 from public.complexes c where c.lh_sbd_lgo_no = t.sbd)
         or exists (select 1 from public.complex_aliases a where a.alias_type = 'lh_code' and a.alias_value = t.sbd) then
        v_note := 'code_conflict'; r := jsonb_set(r, '{code_conflict}', to_jsonb((r->>'code_conflict')::int + 1));
      else
        insert into public.complex_aliases (complex_id, alias_type, alias_value, source, evidence, added_by, confirmed)
        values (v_cid, 'lh_code', t.sbd, 'LH 공고 페이지 sbdLgoNo(단지 관련 위치 정보)',
                '공고 ' || t.aid || ' 탭 ' || t.tab_no || ' · ' || case v_by when 'road_key' then '소재지 도로명 키 = 단지 키' else '소재지 = 같은 공고 세대 주소' end
                || ' · complex_lh_coords_rematch(탭 뒤 단지)', 'collect', 'auto');
        update public.complexes set lh_sbd_lgo_no = t.sbd where id = v_cid and lh_sbd_lgo_no is null;
        r := jsonb_set(r, '{code_filled}', to_jsonb((r->>'code_filled')::int + 1));
      end if;
    end if;
    update public.complex_lh_coords set complex_id = v_cid, matched_by = v_by, match_note = v_note
     where announcement_id = t.aid and tab_no = t.tab_no and complex_id is null;
    r := jsonb_set(r, array[v_by], to_jsonb((r->>v_by)::int + 1));
  end loop;
  -- B. ⑦ 병합(탭 도로명 키 → road_key 빈 코드 단지)
  for m in select q.id, min(q.k) as k from (
             select cc.id, public.complex_road_key(l.page_address,
                      (select a.sido_nm from public.announcements a where a.announcement_id = l.announcement_id order by a.source limit 1)) as k
               from public.complexes cc join public.complex_lh_coords l on l.complex_id = cc.id
              where cc.road_key is null and cc.kind = 'build') q
           where q.k is not null group by q.id having count(distinct q.k) = 1 loop
    continue when exists (select 1 from public.complexes c where c.road_key = m.k)
               or exists (select 1 from public.complex_aliases a where a.alias_type = 'road' and a.alias_value = m.k);
    update public.complexes set road_key = m.k where id = m.id and road_key is null;
    get diagnostics n = row_count;
    continue when n = 0;
    insert into public.complex_aliases (complex_id, alias_type, alias_value, source, evidence, added_by, confirmed)
    values (m.id, 'road', m.k, 'complex_lh_coords.page_address', '짝 선 탭 소재지 도로명 키 하나 · 코드 단지 병합(road_key 빈칸) · complex_lh_coords_rematch', 'collect', 'auto');
    r := jsonb_set(r, '{road_fill}', to_jsonb((r->>'road_fill')::int + 1));
  end loop;
  -- C. 핀(짝은 섰는데 complex_geo 행이 없는 단지)
  insert into public.complex_geo (matched_from, complex_id, source, lat, lng, source_url, note)
  select 'LH 공고 지도 · ' || coalesce(nullif(btrim(q.sbd_lgo_no), ''), q.announcement_id || ' 탭 ' || q.tab_no), q.complex_id, 'lh_page', q.lat, q.lng,
         'https://apply.lh.or.kr/lhapply/apply/wt/wrtanc/selectWrtancInfo.do?panId=' || q.announcement_id,
         'LH 공고 페이지 「단지 관련 위치 정보」 탭 ' || q.tab_no || ' · ' || q.matched_by || ' · juso 좌표 없음 · 짝 뒤 핀(complex_lh_coords_rematch)'
    from (select distinct on (l.complex_id) l.* from public.complex_lh_coords l
           where l.complex_id is not null and l.matched_by is not null and l.lat is not null and l.lng is not null
             and not exists (select 1 from public.complex_geo g where g.complex_id = l.complex_id)
           order by l.complex_id, l.seen_at desc, l.announcement_id desc, l.tab_no) q
  on conflict do nothing;
  get diagnostics n = row_count;
  r := jsonb_set(r, '{pin_new}', to_jsonb(n));
  return r;
end
$function$
;
