-- zipfit:function complex_road_key(text, text) acl={postgres=X/postgres,service_role=X/postgres} secdef=false
-- zipfit:function complex_geo_complex_targets(integer) acl={postgres=X/postgres,service_role=X/postgres} secdef=true
-- 단지 좌표 갈래 A·C 고침(2026-12-08 · 우편함 「코드·운영 — 12-08 둘째 묶음」 3).
--   A: complex_geo_complex_targets — 시군구 빈 단지는 대상에서 미룬다(키워드에 시군구가 없어 정확 0 → 'none' 30일).
--   C: complex_road_key — 「개포로 109길5」 · 「인동 16길 48-1」 띄어쓰기 꼴을 바로 읽는다(hu·공고 주소 5,135 중 키 5 바뀜).
--   저장된 complexes.road_key · 별칭 4단지(8979·8982·8983·8984)는 병합 뒤 데이터 회차로 새 키에 맞춘다 · 9316 은 새 키가 9222 와 같아 병합 판정 몫.
-- 되돌리기: supabase/rpc 의 이 직전 사본 정의로 CREATE OR REPLACE(새 마이그레이션).
CREATE OR REPLACE FUNCTION public.complex_road_key(p_address text, p_sido text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  -- 단지 키의 도로명 별칭(2026-11-11 · 우편함 「코드·운영 — 단지 키 DDL …」 5 · 조사 「단지 키 설계」 권장안).
  -- 「<시도> <도로명><번길> <건물번호>」 — 시도만 짧은 이름으로 맞추고 시군구 글자는 넣지 않는다(시도 없음 · 행정 재편 표기 차이에 흔들리지 않게).
  --   시도 = 주소 첫 토큰이 시도면 그것, 아니면 p_sido(housing_units.sido_nm · announcements.sido_nm). 둘 다 못 정하면 NULL.
  --   광주·전남은 「전남광주」 하나로 둔다(전남광주통합특별시 — 옛 표기 행과 새 표기 행이 같은 키가 되게).
  --   「광주시」 첫 토큰은 경기 광주시와 겹쳐 시도로 읽지 않는다(p_sido 로 정한다).
  -- 도로명 = 「…로」·「…길」(+ 「N번길」) 다음 칸의 건물번호(N 또는 N-N). 지번 주소(「…동 295-1」)는 도로명이 없어 NULL.
  -- 소급 채움 · 수집 · 불변식이 같은 함수를 쓴다. 2026-11-11 hu 9,812행 중 9,448행 키 · 서로 다른 키 2,893 · 같은 키 다른 시군구 0.
  with a as (select regexp_replace(btrim(coalesce(p_address, '')), '\s+', ' ', 'g') as s),
  n as (select a.s,
               case when x.t in ('서울특별시', '서울시', '서울') then '서울'
                    when x.t in ('부산광역시', '부산시', '부산') then '부산'
                    when x.t in ('대구광역시', '대구시', '대구') then '대구'
                    when x.t in ('인천광역시', '인천시', '인천') then '인천'
                    when x.t in ('광주광역시', '광주', '전라남도', '전남', '전남광주통합특별시', '전남광주') then '전남광주'
                    when x.t in ('대전광역시', '대전시', '대전') then '대전'
                    when x.t in ('울산광역시', '울산시', '울산') then '울산'
                    when x.t in ('세종특별자치시', '세종시', '세종') then '세종'
                    when x.t in ('경기도', '경기') then '경기'
                    when x.t in ('강원특별자치도', '강원도', '강원') then '강원'
                    when x.t in ('충청북도', '충북') then '충북'
                    when x.t in ('충청남도', '충남') then '충남'
                    when x.t in ('전북특별자치도', '전라북도', '전북') then '전북'
                    when x.t in ('경상북도', '경북') then '경북'
                    when x.t in ('경상남도', '경남') then '경남'
                    when x.t in ('제주특별자치도', '제주도', '제주') then '제주'
               end as sido, x.k
          from a cross join lateral (values (split_part(a.s, ' ', 1), 1), (btrim(coalesce(p_sido, '')), 2)) x(t, k)),
  sd as (select (select n.sido from n where n.sido is not null order by n.k limit 1) as sido),
  -- 🔵 2026-11-11(단지 키 2차 1) — 띄어 쓴 꼴(종전 규칙 · 그대로 먼저)이 안 맞을 때만 붙여 쓴 꼴(「주공길24」·「올림픽로79길36」)을 본다.
  --    붙여 쓴 꼴은 번호 뒤에 한글이 오면 받지 않는다(「을지로3가」 같은 동 이름을 번호로 읽지 않게). 종전 키는 한 행도 바뀌지 않는다(hu·공고·홍보물 주소 11,890 대조).
  -- 🔵 2026-12-08(우편함 「코드·운영 — 12-08 둘째 묶음」 3 C) — 원문 띄어쓰기 두 꼴을 바로 읽는다(원문 글자는 그대로 · 키만):
  --    ㉠ 「개포로 109길5」(도로명 뒤 띄우고 번길에 건물번호를 붙임) — 종전엔 「개포로 109」로 읽었다 → 맨 앞에 본다(번길 뒤 숫자 · 그 뒤 숫자·한글·- 아님).
  --    ㉡ 「인동 16길 48-1」(도로명을 「인동」·「16길」로 띄움) — 종전엔 도로명이 「16길」만 남았다 → 도로명이 숫자+길·로뿐이면 바로 앞 한글 낱말을 붙인다.
  --    hu·공고 주소 5,135 대조: 바뀐 키 5(모두 위 두 꼴) · 나머지 그대로.
  rd as (select coalesce(regexp_match((select s from a), '([가-힣A-Za-z0-9]*[가-힣A-Za-z](?:로|길))\s([0-9]+번?(?:길|로))([0-9]+(?:-[0-9]+)?)(?:[^0-9가-힣-]|$)'),
                        regexp_match((select s from a), '([가-힣A-Za-z0-9]+(?:로|길))\s?((?:[0-9]+번?(?:길|로))?)\s([0-9]+(?:-[0-9]+)?)(?:[^0-9-]|$)'),
                        regexp_match((select s from a), '([가-힣A-Za-z0-9]+(?:로|길))((?:[0-9]+번?(?:길|로))?)([0-9]+(?:-[0-9]+)?)(?:[^0-9가-힣-]|$)')) as m0),
  rf as (select case when rd.m0 is not null and rd.m0[1] ~ '^[0-9]+번?(?:길|로)$' and rd.m0[2] = ''
                     then coalesce(regexp_match((select s from a), '(?:^|\s)([가-힣]+)\s(' || rd.m0[1] || ')\s(' || replace(rd.m0[3], '-', '\-') || ')(?:[^0-9-]|$)'), rd.m0)
                     else rd.m0 end as m0 from rd),
  m as (select case when rf.m0[1] !~ '(?:로|길)$' then array[rf.m0[1] || rf.m0[2], '', rf.m0[3]] else rf.m0 end as m from rf)
  select case when m.m is null or sd.sido is null then null
              else sd.sido || ' ' || m.m[1] || m.m[2] || ' ' || m.m[3] end
    from sd, m
$function$;

CREATE OR REPLACE FUNCTION public.complex_geo_complex_targets(p_limit integer DEFAULT 20)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  -- 단지 좌표 전 단지 채움 대상(2026-11-22 · 우편함 「코드·운영 — 셋째 묶음」 A) — EF complex-geo-fill ?mode=complex 가 런마다 부른다.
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
                                  and not exists (select 1 from public.complex_geo g2 where g2.matched_from = h.address)
                                group by h.address order by count(*) desc, h.address limit 1) a
           cross join lateral (select exists (select 1 from public.housing_units h2 join public.announcements an on an.announcement_id = h2.announcement_id
                                               where h2.complex_id = c.id and an.apply_end >= (now() at time zone 'Asia/Seoul')::date) as open_) o
          where ok.mem_ok and c.road_key is not null
            -- 🔵 2026-12-08(우편함 「코드·운영 — 12-08 둘째 묶음」 3 A) — 시군구가 빈 단지는 미룬다(키워드에 시군구가 없으면 logic.ts isExact 가 정확 0 → 'none' 30일 막힘 · 12-08 갈래 A 10).
            --    complex_sigungu_fill 이 채운 뒤 대상이 된다.
            and nullif(btrim(c.sigungu_nm), '') is not null
            and not exists (select 1 from public.complex_geo g where g.complex_id = c.id)
            and not exists (select 1 from public.complex_geo_attempts t where t.matched_from = a.address
                              and (t.outcome in ('picked', 'multi')
                                   or (t.outcome = 'none' and t.tried_at > now() - interval '30 days')
                                   or (t.outcome = 'error' and t.tried_at > now() - interval '50 minutes')))
          order by o.open_ desc, c.id desc limit greatest(0, (select n from lim) - (select count(*) from rf)))
  select jsonb_build_object(
    'mem_ok', (select mem_ok from ok), 'mem_available_mb', (select mb from ok),
    'refill', coalesce((select jsonb_agg(to_jsonb(rf) order by rf.id) from rf), '[]'::jsonb),
    'complexes', coalesce((select jsonb_agg(jsonb_build_object('complex_id', cx.id, 'address', cx.address, 'sido_nm', cx.sido_nm, 'sigungu_nm', cx.sigungu_nm,
                                    'road_key', cx.road_key,
                                    'names', array_remove(array[nullif(btrim(cx.display_name), '')]
                                               || array(select distinct nullif(btrim(h.building_name), '') from public.housing_units h where h.complex_id = cx.id), null))
                                  order by cx.open_ desc, cx.id desc) from cx), '[]'::jsonb))
$function$;
