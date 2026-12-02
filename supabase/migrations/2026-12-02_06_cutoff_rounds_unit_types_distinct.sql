-- zipfit:function get_announcement_cutoff_rounds(text[]) acl={postgres=X/postgres,service_role=X/postgres,anon=X/postgres,authenticated=X/postgres} secdef=true
-- zipfit:anon select count(*) from get_announcement_cutoff_rounds((select array_agg(announcement_id) from (select announcement_id from get_announcements_deduped(null,null,null) where apply_end >= current_date) x))
-- 커트라인 RPC unit_types 겹침 빼기(2026-12-02 · 우편함 「코드·운영 — 마흔다섯째」 4 · 마흔넷째 검증 덧).
-- 합친 배열의 같은 값을 처음 나온 자리 하나만(순서 유지 distinct) — 화면 ● 는 집합 · 대표 고르기는 앞에서부터라 글자 변화 0
-- (화면 함수 대역 전후 · 12-02 12시대 열린 카드 33 · 168행 — 바뀐 카드 0 · 겹친 배열 22행 → 0).
-- 되돌리기: supabase/rpc/get_announcement_cutoff_rounds.sql 이전 커밋 판으로 새 파일.

CREATE OR REPLACE FUNCTION public.get_announcement_cutoff_rounds(p_ids text[])
 RETURNS TABLE(announcement_id text, complex_name text, unit_types text[], rcr_pan_dt date, ltst_nm text, rqs_tp_nm text, spl_tp_nm text, spl_rmno integer, rqpr_cnt integer, competition_ratio numeric, cutoff_text text, cutoff_state text, via text, history jsonb, building_name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  -- 🔵 2026-11-05(우편함 「표시층 — 커트라인 시안 A」) — 카드 「지난 회차」 줄·상세 표의 재료.
  --   lh_cutoff_scores 는 RLS 켬 · 정책 0 · anon 권한 0 그대로 둔다 — 이 함수가 화면에 필요한 칸만 돌려준다
  --   (gmy_stnd_desc · rfe_stnd_desc · pan_nm · 수집 시각은 내보내지 않는다). cutoff_text 는 수집기가 거른 글(표 CHECK 셋)뿐이다.
  -- 🔵 2026-11-05(우편함 「표시층 — 「얼마·될까」 상세 묶음」 1·2) — 길 둘의 합 + 같은 주택형 지난 신청 수 추이.
  --   via 'name'  = 이 공고 묶음(title_dedup_key)의 세대 행 단지명 ↔ sbd_lgo_nm(공백 무시 · 같음) ∧ 세대 행 시군구 ↔ sgg_nm(공백 무시 · 같음).
  --   via 'chain' = 회차 사슬(get_announcement_round_chain_ids 와 같은 규칙 — 묶음 키 = 같은 게시물 링크면 LH 제목 키 · 아니면 title_dedup_key ·
  --                 회차 링크를 방향 없이 6단계까지)로 이은 다른 묶음(hop ≥ 1)의 pan_id 행 중 이 카드 단지와 같은 단지만 —
  --                 🔴 그 함수를 카드마다 부르지 않고 집합으로 한 번 편다(카드마다 부르면 열린 카드 125개가 anon 3초를 넘었다 · 2026-11-05 실측).
  --                 같은 단지 =
  --                 단지 키 = 공백·「-」를 빼고 「블럭」→「블록」 · 한쪽이 다른 쪽과 같거나 그 앞머리이고 바로 뒤가 숫자가 아님
  --                 (「화성동탄2A82블록」 ↔ 「화성동탄2A82블록(28단지)(행복)」 · 「A5」 ↔ 「A53」은 다름) ∧ 시군구는 둘 다 있을 때만 한쪽이 다른 쪽 앞머리.
  --   via 'code'  = 🔵 2026-11-17(우편함 「코드·운영 — 4장 …」 본 1 3) 세 번째 길 — 세대 행 complex_id → complexes.lh_sbd_lgo_no = sbd_lgo_no.
  --                 이름 길·사슬 길이 그 카드 단지(bkey)에 후보를 하나도 못 낸 때만 쓴다(있던 행은 그대로 · 빈 자리만 채움 — 증평송산 1·2·3 「증평송산1」 ↔ 「증평송산 1단지」).
  --   세 길 공통: 카드 유형(housing_type)이 spl_tp_nm 을 품음 ∧ 이 공고의 회차 날짜(first_announcement_date, 없으면 announcement_date)보다 앞선 rcr_pan_dt.
  --   카드 단지마다 두 길의 후보 중 가장 최근 한 회차(rcr_pan_dt → pan_id → sbd_lgo_no 큰 쪽) — 두 길이 같은 회차면 via 'name'.
  --   history = 같은 단지 번호(sbd_lgo_no) · 같은 주택형(ltst_nm 글자 그대로) · 같은 신청유형의 고른 회차까지(포함) 회차별 신청 수
  --             [{d: rcr_pan_dt, n: rqpr_cnt, s: spl_rmno}] 오래된 것부터 — 같은 날 행이 여럿(pan_id 다름)이면 pan_id 큰 한 행(합하지 않는다 · 정정 겹셈 방지).
  --             s(그 회차 공급 수)는 2026-11-12(우편함 「코드·운영 — …21026 마감 원인·고침 + 커트라인 공급 이력」 1) — n 과 같은 행의 칸이다.
  --   주택형 맞춤·대표 고르기는 화면(zfCutoff*)이 unit_types 로 한다.
  -- 배열 상한 2000 — get_announcement_price_summary 와 같은 꼴(SQL 함수라 cast 로 넘을 때만 실패시킨다).
  with recursive guard as (
    select case when coalesce(cardinality(p_ids), 0) > 2000
                then cast('p_ids ' || cardinality(p_ids) || '개 — 2000개 초과 · 나눠 부른다' as integer) end as over
  ),
  ids as (
    select distinct x as aid from unnest(p_ids) x, guard where x is not null and guard.over is null
  ),
  ann as (
    select i.aid, a.housing_type, a.title_dedup_key, coalesce(a.first_announcement_date, a.announcement_date) as adate
    from ids i join public.announcements a on a.announcement_id = i.aid
    where a.housing_type is not null and coalesce(a.first_announcement_date, a.announcement_date) is not null
  ),
  units as (
    select an.aid, h.building_name, coalesce(h.sigungu_nm, '') as sgg, h.unit_type, h.seq, cc.lh_sbd_lgo_no as lh
    from ann an
    join public.announcements s on s.title_dedup_key = an.title_dedup_key and s.hidden_from_listing is not true
    join public.housing_units h on h.announcement_id = s.announcement_id
    left join public.complexes cc on cc.id = h.complex_id
    where coalesce(h.building_name, '') <> ''
  ),
  cx as (
    select aid,
           regexp_replace(building_name, '\s', '', 'g') as bkey,
           replace(regexp_replace(building_name, '[\s-]', '', 'g'), '블럭', '블록') as ckey,
           max(regexp_replace(sgg, '\s', '', 'g')) as skey,
           array_remove(array_agg(unit_type order by seq), null) as unit_types,
           array_remove(array_agg(distinct lh), null) as codes,
           min(trim(building_name)) as bname
    from units group by 1, 2, 3
  ),
  by_name as (
    select an.aid, cx.bkey, cx.unit_types, c.*, 'name'::text as via
    from ann an
    join cx on cx.aid = an.aid and cx.skey <> ''
    join public.lh_cutoff_scores c
      on regexp_replace(c.sbd_lgo_nm, '\s', '', 'g') = cx.bkey
     and regexp_replace(coalesce(c.sgg_nm, ''), '\s', '', 'g') = cx.skey
     and position(c.spl_tp_nm in an.housing_type) > 0
     and c.rcr_pan_dt < an.adate
  ),
  link_map as materialized (
    select distinct on (l.linked_announcement_id) l.linked_announcement_id as lid, lh.title_dedup_key as lh_key
    from public.announcement_post_links l
    join public.announcements lh on lh.announcement_id = l.lh_announcement_id
    where lh.title is not null and lh.hidden_from_listing is not true
    order by l.linked_announcement_id, l.lh_announcement_id
  ),
  keyed as materialized (
    select a.announcement_id as kid, (a.title is not null and a.hidden_from_listing is not true) as member,
           coalesce(lm.lh_key, a.title_dedup_key) as gkey
    from public.announcements a left join link_map lm on lm.lid = a.announcement_id
  ),
  walk(aid, gkey, hop) as (
    select an.aid, k.gkey, 0 from ann an join keyed k on k.kid = an.aid
    union
    select w.aid, k2.gkey, w.hop + 1
    from walk w
    join keyed k1 on k1.gkey = w.gkey and k1.member
    join public.announcement_round_links l on k1.kid in (l.earlier_announcement_id, l.later_announcement_id)
    join keyed k2 on k2.kid = case when l.earlier_announcement_id = k1.kid then l.later_announcement_id else l.earlier_announcement_id end
    where w.hop < 6
  ),
  chain as (
    select distinct w.aid, k.kid as pid
    from walk w join keyed k on k.gkey = w.gkey and k.member
    where w.hop >= 1 and not exists (select 1 from walk w0 where w0.aid = w.aid and w0.hop = 0 and w0.gkey = w.gkey)
  ),
  by_chain as (
    select an.aid, cx.bkey, cx.unit_types, c.*, 'chain'::text as via
    from ann an
    join chain on chain.aid = an.aid
    join public.lh_cutoff_scores c on c.pan_id = chain.pid
    join cx on cx.aid = an.aid
    cross join lateral (select replace(regexp_replace(c.sbd_lgo_nm, '[\s-]', '', 'g'), '블럭', '블록') as k,
                               regexp_replace(coalesce(c.sgg_nm, ''), '\s', '', 'g') as s) n
    where position(c.spl_tp_nm in an.housing_type) > 0
      and c.rcr_pan_dt < an.adate
      and (n.k = cx.ckey
           or (n.k like cx.ckey || '%' and substr(n.k, length(cx.ckey) + 1, 1) !~ '[0-9]')
           or (cx.ckey like n.k || '%' and substr(cx.ckey, length(n.k) + 1, 1) !~ '[0-9]'))
      and (n.s = '' or cx.skey = '' or n.s like cx.skey || '%' or cx.skey like n.s || '%')
  ),
  by_code as (
    select an.aid, cx.bkey, cx.unit_types, c.*, 'code'::text as via
    from ann an
    join cx on cx.aid = an.aid and cardinality(cx.codes) > 0
    join public.lh_cutoff_scores c on c.sbd_lgo_no = any(cx.codes)
    where position(c.spl_tp_nm in an.housing_type) > 0
      and c.rcr_pan_dt < an.adate
      and not exists (select 1 from by_name x where x.aid = an.aid and x.bkey = cx.bkey)
      and not exists (select 1 from by_chain x where x.aid = an.aid and x.bkey = cx.bkey)
  ),
  cand as (
    select * from by_name
    union all
    select b.* from by_chain b
    where not exists (select 1 from by_name x where x.aid = b.aid and x.bkey = b.bkey and x.pan_id = b.pan_id and x.sbd_lgo_no = b.sbd_lgo_no
                        and x.ltst_nm = b.ltst_nm and x.rqs_tp_nm = b.rqs_tp_nm)
    union all
    select * from by_code
  ),
  m as (
    select cand.*, dense_rank() over (partition by cand.aid, cand.bkey order by cand.rcr_pan_dt desc, cand.pan_id desc, cand.sbd_lgo_no desc) as rk
    from cand
  ),
  -- 🔵 2026-12-02(우편함 「코드·운영 — 마흔넷째」 8 · 백로그 커트라인 RPC 사본 · 다운님 승인 2026-12-02 10:49 권장 ①) — 같은 LH 행(lh_cutoff_scores 기본 키
  --   pan_id · sbd_lgo_no · ltst_nm · rqs_tp_nm)이 한 카드에서 세대 행 단지명 둘(「구미구평」 ↔ 「구미구평(4개동)」 · 「옹진백령 공공실버주택」 ↔ 「…(101동)」)로
  --   두 번 나오던 꼴(12-02 열린 카드 12쌍 · 4카드)을 하나만 남긴다. 남길 쪽 = 길 name → chain → code · 짧은 단지 키(동 수 꼬리 없는 이름 = 단지 칩 site_label) · 키 글자 순.
  --   남는 행 unit_types = 남는 쪽 주택형 + 지운 사본들의 주택형 중 없는 것(사본 순서 · 그 안 세대 순서) — 화면 ● 가 RPC 동률 순서(어느 사본이 첫 행인가)에 기대지 않게.
  pick1 as (
    select m.*, row_number() over (partition by m.aid, m.pan_id, m.sbd_lgo_no, m.ltst_nm, m.rqs_tp_nm
                                   order by case m.via when 'name' then 0 when 'chain' then 1 else 2 end, length(m.bkey), m.bkey) as cp
    from m where m.rk = 1
  ),
  pick as (
    -- 🔵 2026-12-02(마흔다섯째 4) — 합친 배열의 같은 값은 처음 나온 자리 하나만(순서 유지 distinct · …21055 「26(A)」×2 · …21133 「26」×2).
    --   화면 ● 는 집합(zfUnitKey)이고 대표 고르기(zfCutoffPick)는 앞에서부터 첫 맞음이라 첫 자리를 지키면 글자 변화 0.
    select k.*,
           array(select z.t from unnest(k.unit_types || coalesce(array(
             select u.t from (
               select x.t, min(o.cp) as ocp, min(x.i) as oi
               from pick1 o cross join lateral unnest(o.unit_types) with ordinality x(t, i)
               where o.aid = k.aid and o.pan_id = k.pan_id and o.sbd_lgo_no = k.sbd_lgo_no and o.ltst_nm = k.ltst_nm and o.rqs_tp_nm = k.rqs_tp_nm
                 and o.cp > 1 and x.t is not null and not (x.t = any (k.unit_types))
               group by x.t) u
             order by u.ocp, u.oi), '{}'::text[])) with ordinality z(t, i)
                 where z.t is not null group by z.t order by min(z.i)) as ut
    from pick1 k where k.cp = 1
  ),
  hist as (
    select p.aid, p.bkey, p.ltst_nm, p.rqs_tp_nm,
           jsonb_agg(jsonb_build_object('d', h.rcr_pan_dt, 'n', h.rqpr_cnt, 's', h.spl_rmno) order by h.rcr_pan_dt) as history
    from (select distinct aid, bkey, sbd_lgo_no, ltst_nm, rqs_tp_nm, rcr_pan_dt from pick) p
    join (
      -- 한 번 훑어 단지·주택형·신청유형·날짜마다 pan_id 큰 한 행(표에 sbd_lgo_no 색인이 없어 행마다 찾으면 표를 행 수만큼 훑는다)
      select distinct on (s.sbd_lgo_no, s.ltst_nm, s.rqs_tp_nm, s.rcr_pan_dt) s.sbd_lgo_no, s.ltst_nm, s.rqs_tp_nm, s.rcr_pan_dt, s.rqpr_cnt, s.spl_rmno
      from public.lh_cutoff_scores s
      where s.sbd_lgo_no in (select pk.sbd_lgo_no from pick pk)
      order by s.sbd_lgo_no, s.ltst_nm, s.rqs_tp_nm, s.rcr_pan_dt, s.pan_id desc
    ) h on h.sbd_lgo_no = p.sbd_lgo_no and h.ltst_nm = p.ltst_nm and h.rqs_tp_nm = p.rqs_tp_nm and h.rcr_pan_dt <= p.rcr_pan_dt
    group by 1, 2, 3, 4
  )
  -- 🔵 2026-12-01(우편함 「코드·운영 — 서른아홉째」 5 · 판 U ⑦ 2) — 끝 칸 building_name = 그 행이 이어진 카드 세대 행 단지명(앞뒤 공백 뗀 것 · cx.bname).
  --   단지 모양 카드의 블록 site_label(get_announcement_sites)은 바로 이 값이라 화면은 이름 맞추기 없이 같음으로 잇는다
  --   (…21034 complex_name 「김해진영 휴먼시아 6단지」(LH 이름) ↔ 블록 「김해진영6」 = building_name). 블록 모양 카드는 블록 site_label 이 비어 견주지 않는다.
  --   요청은 site_label 이었으나 get_announcement_sites 를 여기서 부르면 anon 0.67 → 1.18초(1.76배 · PR check 빨강 — 2026-12-01)라 같은 값을 내는 세대 단지명으로 했다.
  select p.aid, p.sbd_lgo_nm, p.ut, p.rcr_pan_dt, p.ltst_nm, p.rqs_tp_nm, p.spl_tp_nm, p.spl_rmno, p.rqpr_cnt,
         p.competition_ratio, p.cutoff_text, p.cutoff_state, p.via, hist.history,
         (select min(x.bname) from cx x where x.aid = p.aid and x.bkey = p.bkey) as building_name
  from pick p
  left join hist on hist.aid = p.aid and hist.bkey = p.bkey and hist.ltst_nm = p.ltst_nm and hist.rqs_tp_nm = p.rqs_tp_nm
  order by p.aid, p.sbd_lgo_nm, p.ltst_nm, p.rqs_tp_nm, p.pan_id, p.sbd_lgo_no
$function$;
