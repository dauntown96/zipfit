-- 정정 전 원공고(MYHOME)를 목록 대표 주소·일정(best_location · best_schedule)과 단지 고르기(site_pick)에서 뒤로 — 정렬 키 하나 더함
-- (우편함 「코드·운영 — 집계 셋 원공고 키: 정정 공고가 원공고를 앞서게 (12-14)」 · 백로그 4368aaa7e15581c996d5 · 2026-12-14 코드·운영)
-- 적용 전 대조(읽기만 · 두 정의를 SELECT 로 나란히): 목록 1109행 diff 0 · 단지(block_count ≥ 2 카드 162) 633행 diff 0.
-- 되돌리기: 이 파일 앞의 정의(git 이전 판 supabase/rpc/ 두 파일)를 새 마이그레이션으로 다시 낸다.
-- zipfit:function get_announcements_deduped(text, text, text) acl={=X/postgres,postgres=X/postgres,service_role=X/postgres,anon=X/postgres,authenticated=X/postgres} secdef=false
-- zipfit:function get_announcement_sites(text) acl={postgres=X/postgres,service_role=X/postgres,anon=X/postgres,authenticated=X/postgres} secdef=false
-- zipfit:anon select count(*) from get_announcements_deduped()
-- zipfit:anon select * from get_announcement_sites('2015122300021192')

CREATE OR REPLACE FUNCTION public.get_announcements_deduped(p_region text DEFAULT NULL::text, p_type text DEFAULT NULL::text, p_status text DEFAULT NULL::text)
 RETURNS TABLE(source text, announcement_id text, title text, region text, region_top text, sido_nm text, sigungu_nm text, housing_type text, supply_org text, announcement_date date, apply_start date, apply_end date, status text, url text, is_revised boolean, area_min numeric, area_max numeric, rent_min integer, deposit_min bigint, total_units integer, move_in_date text, created_at timestamp with time zone, mymy_applicable boolean, supply_form text, application_method text, recruit_multiplier text, pair_announcement_key text, precise_address text, is_relaxed_recruitment boolean, relaxation_detail text, selection_method text, contract_before_verification boolean, rent_exemption_until date, rent_exemption_note text, revision_note text, revised_at timestamp with time zone, special_notes jsonb, revised_at_source text, first_seen_at timestamp with time zone, doc_submit_announce_date date, doc_submit_start date, doc_submit_end date, winner_announce_date date, contract_start date, contract_end date, building_name text, attachment_urls jsonb, has_cancel_notice boolean, region_names text[], block_count integer, first_announcement_date date, schedule_varies boolean, apply_end_confirmed date, apply_period_check boolean, revision_seen_date date, recheck_pending text, analysis_done boolean)
 LANGUAGE sql
 STABLE
AS $function$
-- 🔵 2026-12-08(우편함 「코드·운영 — 12-08 넷째(목록 RPC 단독 · 원칙 29)」 ② · 백로그 41d8 판 F #16 · 4218 analysis_pending) — 칸 analysis_done 하나를 끝에 더한다(행 집합·다른 칸은 그대로).
--   뜻은 get_announcement_price_summary 의 analysis_done 과 글자 그대로 같다 — 카드 묶음(dedup_key) 구성원 중 대표와 **같은 apply_end** 이거나 같은 게시물로 붙은(linked_in)
--   행에 완료 계열 분석(analysis_status_done)이 있으면 참 · 아니면 거짓(대표 apply_end NULL 이면 붙은 행만 셈). 분석 표는 anon GRANT 0 — 완료 공고 id 만 내는
--   SECURITY DEFINER listing_analysis_done_ids() 를 한 번(MATERIALIZED) 부른다. 화면 정렬이 이 칸을 읽는 것은 다운님 판정 뒤 표시층 판(이 회차는 칸만).
-- 🔵 2026-11-23(우편함 「코드·운영 — 열넷째 묶음(단독 · 원칙 29)」) — 칸 recheck_pending 하나를 끝에 더한다(행 집합·다른 칸은 그대로).
--   카드 묶음(dedup_key)의 어느 구성원이든 분석 대기열(analysis_dispatch_queue)에 **끝나지 않은**(state ∉ done·dropped) 재확인 몫이 있으면
--   그 갈래 글자('정정' · '첨부' · '차수' — 둘 이상이면 쉼표 · 가나다 순), 없으면 NULL. 「정정본이 반영되기 전 카드가 아무 표시 없이 정정 전 내용을 보인다」의 재료.
--   대기열 표는 anon·authenticated GRANT 0 — 몫 목록(공고 id · 갈래)만 내는 SECURITY DEFINER listing_pending_rechecks() 를 한 번(MATERIALIZED) 부른다.
--   대표를 정정이 바꿔도(마감·대표 id) 몫의 공고 id 는 같은 묶음에 남는다 — 그래서 키 글자가 아니라 구성원 id 로 맞춘다. 화면이 읽는 것은 다음 표시층 판.
-- 🔵 2026-10-18(우편함 「코드·운영 — 목록 RPC 응답에서 화면이 안 쓰는 칸 걷기」) — 화면·점검·다른 DB 함수가 읽지 않는 출력 칸 9개를 뺐다
--   (id · status_normalized · rent_max · deposit_max · target_type · heating_type · updated_at · subscription_months_required ·
--   subscription_payments_required — 행 집합·남는 칸 값은 그대로 · 표 칸은 그대로). 다시 읽게 하려면 출력 칸을 되돌리는 마이그레이션이 먼저다.
--   같은 날 2칸 더(우편함 「코드·운영 — 목록 RPC 남은 2칸 걷기 …」 — housing_change_allowed · last_seen_at · 화면 매핑 줄은 표시층 PR #612가 먼저 걷었다).
-- 🔵 2026-10-17(우편함 「코드·운영 — 목록 RPC 가볍게 …」 1) — announcements 행의 묶음 키는 title_dedup_key(저장 생성 칸 = announcement_dedup_key(title))를 읽는다(행마다 함수 호출 없음 · 결과 같음).
-- 🔴 2026-10-14(코드 — LH 카드 발표일 A 후속) — search_path 는 SET 절이 아니라 본문 스키마 이름으로 고정한다(public.announcements ·
--   public.announcement_dedup_key — 나머지 표는 이미 public. · 연산자·내장 함수는 pg_catalog 가 먼저 찾힌다).
--   SET 절이 붙은 SQL 함수는 인라인되지 않아 anon 실행이 약 330ms → 약 815ms 로 늘었다(2026-10-14 실측 · Function Scan) — 그래서 뺐다.
--   보안 점검 function_search_path_mutable 은 SET 절만 보므로 이 함수 항목이 다시 선다(알고 둔 것).
-- 🔴 2026-09-30(코드 — 같은 게시물은 LH 카드 한 장) — 같은 게시물 링크 표(announcement_post_links · 규칙 v2 = 같은 날짜 ∧ panId)에
--   있는 MYHOME 행은 **제목 키 대신 LH 행의 제목 키**를 쓴다 → LH 카드 그룹에 붙는다(목록에 따로 서지 않는다).
--   🔴 링크 표에 없는 행은 그대로다 — 같은 panId 라도 다른 회차(천안쌍용5-2 · 김제·정읍)는 표에 없어 붙지 않는다.
--   LH 행이 목록에 없으면(hidden · 제목 없음) 붙이지 않는다 — MYHOME 카드가 종전대로 선다.
--   ⚠️ 같은 규칙이 get_announcement_group_ids · get_announcement_blocks · get_announcement_price_summary 에 있다 — 함께 바꾼다.
--   붙은 행(linked_in)은 대표·주소·일정 폴백을 고를 때 맨 뒤다 — LH 카드의 대표·제목·시군구는 종전 그대로이고,
--   더해지는 것은 region_names · block_count · 단지명 셈(complex_name) · 그룹 산물이다.
WITH link_map AS MATERIALIZED (
  SELECT DISTINCT ON (l.linked_announcement_id)
    l.linked_announcement_id AS aid, lh.title_dedup_key AS lh_key
  FROM public.announcement_post_links l
  JOIN public.announcements lh ON lh.announcement_id = l.lh_announcement_id
  WHERE lh.title IS NOT NULL AND lh.hidden_from_listing IS NOT TRUE
  ORDER BY l.linked_announcement_id, l.lh_announcement_id
),
raw_base AS (
  SELECT a.*,
    COALESCE(lm.lh_key, a.title_dedup_key) AS title_key,
    (lm.aid IS NOT NULL) AS linked_in,
    CASE WHEN source = 'MYHOME' THEN split_part(announcement_id, '_', 1) ELSE NULL END AS own_pblanc_id,
    -- 회차 날짜 — 정정이면 첫 공고일, 아니면 공고일(get_announcement_price_summary·화면 zfNoticeDate 와 같은 규칙)
    CASE WHEN is_revised AND first_announcement_date IS NOT NULL THEN first_announcement_date ELSE announcement_date END AS round_date
  FROM public.announcements a
  LEFT JOIN link_map lm ON lm.aid = a.announcement_id
  WHERE title IS NOT NULL
    AND hidden_from_listing IS NOT TRUE
    -- 🔵 2026-10-16(우편함 「코드 — 관리자 페이지 (가) 첫 판 …」 4) — 관리자가 숨긴 묶음(제목 키)을 뺀다. 행 칸(hidden_from_listing)과 달리
    --   묶음 단위라 같은 키의 LH·MYHOME 행·나중에 들어오는 같은 제목 행이 함께 빠지고, SH 수집 upsert 가 덮어쓰지 못한다.
    --   키 목록은 SECURITY DEFINER listing_hidden_keys() 가 한 번(InitPlan) 준다 — 기록 표는 GRANT 0. 반환형·다른 칸은 그대로다.
    --   대표 모수를 이 RPC 로 받는 발송기 후보 · 분석률 · 재분석 큐 · 원문 키 대조 대상이 함께 따라 뺀다.
    AND NOT (COALESCE(lm.lh_key, a.title_dedup_key) = ANY ((SELECT public.listing_hidden_keys())::text[]))
    -- 🔴 2026-09-28(B53) — 비주택 유형을 목록에서 뺀다. 거주자 모집이 아니다(가정어린이집 운영예정자
    --   모집 …020085 · …020812). 수집은 그대로다 — 행은 남고 목록·그룹 대표에만 안 선다.
    --   ⚠️ 분석률·재분석 큐가 이 RPC 를 모수로 쓰므로 같은 제외가 저절로 따라간다.
    -- 🔴 2026-09-28(B59) — 유형 목록을 하드코딩에서 표준 조회로 옮겼다(B57 ③ 설계안).
    --   housing_type_map → housing_type_std.is_housing = false 인 (source, housing_type) 만 뺀다.
    --   지금 비주택은 LH 「임대주택 - 가정어린이집」 하나라 결과 집합은 종전과 같다(전후 대표 ID 집합 diff 0).
    --   ⚠️ 매핑이 없는 새 housing_type 은 이 조건에 안 걸려 목록에 남는다(모르는 것을 숨기지 않는다).
    AND NOT EXISTS (SELECT 1 FROM public.housing_type_map m JOIN public.housing_type_std s ON s.name = m.std_type
                    WHERE m.source_table = 'announcements' AND m.source = a.source
                      AND m.housing_type = a.housing_type AND NOT s.is_housing)
),
superseded_pblanc_ids AS (
  SELECT DISTINCT before_pblanc_id AS pblanc_id
  FROM public.announcements
  WHERE before_pblanc_id IS NOT NULL AND before_pblanc_id <> ''
),
-- 🔴 2026-09-25(B26 · P1) — 열린 지난 회차를 목록에 되살린다.
--   제목 키(title_key)만으로 묶으면 그룹당 최신 회차 한 행만 남아, 같은 제목의 새 회차가 올라오는 순간
--   아직 접수 전·중인 앞 회차가 목록에서 사라졌다(군산나운4 …020801 접수 9/29 ← …020822 접수 10/6).
--   그래서 「제목 그룹의 대표와 회차 날짜·apply_end 가 둘 다 다르고, LH 행 status 가 공고중·접수중인 회차」만
--   dedup_key 에 '#회차날짜' 꼬리를 붙여 따로 떼어 낸다. 같은 회차 날짜의 MYHOME 짝도 함께 떨어진다.
--   🔵 앞 회차가 접수마감이 되면 조건이 풀려 저절로 원래 그룹으로 돌아간다.
--   ⚠️ title_winner 의 ORDER BY 는 아래 winner CTE 와 **같아야 한다**(대표를 두 번 고르는 셈이다).
--   🔵 2026-09-25(B30) — 떼어진 회차도 cancel_keys 와 맞는다(dedup_key 가 아니라 title_key 로 짝짓는다).
title_winner AS (
  SELECT DISTINCT ON (r.title_key) r.title_key, r.round_date, r.apply_end
  FROM raw_base r
  ORDER BY r.title_key,
    r.linked_in,
    r.announcement_date DESC NULLS LAST,
    CASE WHEN r.own_pblanc_id IN (SELECT pblanc_id FROM superseded_pblanc_ids) THEN 1 ELSE 0 END,
    CASE WHEN r.is_revised THEN 0 ELSE 1 END,
    CASE r.source WHEN 'LH' THEN 1 WHEN 'MYHOME' THEN 2 ELSE 3 END,
    r.created_at DESC,
    r.id ASC
),
open_past_rounds AS (
  SELECT DISTINCT r.title_key, r.round_date
  FROM raw_base r
  JOIN title_winner tw ON tw.title_key = r.title_key
  WHERE r.source = 'LH'
    AND r.status IN ('공고중', '접수중')
    AND r.round_date IS NOT NULL
    AND r.round_date IS DISTINCT FROM tw.round_date
    AND r.apply_end IS DISTINCT FROM tw.apply_end
),
base AS (
  SELECT r.*,
    CASE WHEN o.round_date IS NOT NULL THEN r.title_key || '#' || o.round_date::text ELSE r.title_key END AS dedup_key
  FROM raw_base r
  LEFT JOIN open_past_rounds o ON o.title_key = r.title_key AND o.round_date = r.round_date
),
best_location AS (
  SELECT DISTINCT ON (dedup_key)
    dedup_key,
    sido_nm AS best_sido,
    sigungu_nm AS best_sigungu,
    precise_address AS best_precise
  FROM base
  ORDER BY dedup_key,
    linked_in,
    (precise_address IS NULL),
    (sigungu_nm IS NULL),
    (sido_nm IS NULL),
    -- 🔵 2026-12-14(우편함 「코드·운영 — 집계 셋 원공고 키 …」 · 백로그 4368aaa7e15581c996d5) — 정정 전 원공고(MYHOME before_pblanc_id 로 가리켜진 행)를 뒤로.
    --   원공고 id 가 정정본보다 큰 쌍이 62/62라 created_at·id 꼬리키로는 원공고가 이길 수 있다(winner · get_announcement_blocks 와 같은 키).
    CASE WHEN own_pblanc_id IN (SELECT pblanc_id FROM superseded_pblanc_ids) THEN 1 ELSE 0 END,
    created_at DESC,
    -- 🔴 2026-09-21 — 결정적 꼬리키. 같은 dedup_key 안에 created_at 까지 같은 행이 실재해
    --   (양산 21282_* · 21283_*) 대표 주소가 물리적 행 순서로 갈렸다. 실측: 주소가 서로 다른
    --   동률 그룹 137개(dedup_key 115개). 아래 winner CTE 가 이미 쓰는 것과 같은 컬럼이다.
    id DESC
),
first_seen AS (
  -- 🔵 2026-09-30 — 붙은 행(linked_in)은 세지 않는다 — LH 카드의 처음 본 시각은 종전 그대로다.
  -- 🔵 2026-10-18 — 그룹 last_seen_at(max)은 읽는 자리가 없어 출력 칸과 함께 걷었다(표 칸 announcements.last_seen_at 은 그대로).
  SELECT dedup_key,
    COALESCE(min(created_at) FILTER (WHERE NOT linked_in), min(created_at)) AS first_seen_at
  FROM base
  GROUP BY dedup_key
),
-- 🔴 그룹이 걸친 시군구 전부 (2026-09-16 신설). 대표행의 sigungu_nm 하나로는
-- 「경기북부 7개 시군」 같은 공고가 한 곳으로만 잡혀 나머지 시군 사용자가 못 찾는다.
-- 🔴 파생을 저장하지 않고 조회 시점에 계산한다 — 원천(형제 행)이 이미 여기 있으므로
-- 사본을 만들면 갈릴 자리만 생긴다. base 를 한 번 더 GROUP BY 할 뿐이라
-- best_schedule·first_seen 과 같은 비용이다.
-- 제외: sigungu_nm NULL · '외'(지역본부명 오인 잔존분) · sido_nm NULL.
-- 🔴 시·도와 짝지어 담는다 — 「군위군」이 대구인지 경북인지 갈리지 않으면 안 된다.
-- 「시 구」 두 마디(부천시 소사구)는 첫 마디(부천시)도 함께 담아 시 단위로 찾는 사용자를 잡는다.
-- 🔵 2026-10-17(우편함 「코드·운영 — … 형제 없는 LH 카드 시·군·구 …」 4) — 그룹의 어느 행에도 시·군·구가 없으면(형제 MYHOME 없는 LH 단독 ·
--   LH 원본 sigungu_nm NULL — 여러 구 공고) 그 그룹 행들의 세대 행(housing_units) 주소 앞머리 「시도 시군구 [구]」로 채운다(…0911 창원 행복 —
--   노산·가포1 = 창원시 마산합포구 · 석동 = 창원시 진해구 → 지도 「경남(시군구 미상)」). 원문(공고문 세대 표)을 읽은 분석 산물이라 출처는 공고문이다.
--   🔴 형제 행 시·군·구가 하나라도 있는 그룹은 건드리지 않는다(종전 그대로) · 시·도는 행 값이 먼저(주소 시·도가 다르면 그 행은 쓰지 않는다).
--   🔴 저장하지 않고 조회 때 계산한다(region_set 과 같은 이유 — 수집이 덮어쓰는 칸에 쓰지 않는다).
unit_region AS (
  SELECT b.dedup_key, COALESCE(b.sido_nm, m[1]) AS sido, m[2] AS si, m[3] AS gu,
         m[2] || COALESCE(' ' || m[3], '') AS sgg
  FROM base b
  JOIN public.housing_units h ON h.announcement_id = b.announcement_id
  CROSS JOIN LATERAL regexp_match(h.address, '^(\S+[도시])\s+(\S+[시군구])(?:\s+(\S+구)(?=\s|$))?') m
  WHERE NOT EXISTS (SELECT 1 FROM base b2
                     WHERE b2.dedup_key = b.dedup_key AND b2.sido_nm IS NOT NULL AND b2.sigungu_nm IS NOT NULL AND b2.sigungu_nm <> '외')
    AND (b.sido_nm IS NULL OR b.sido_nm = m[1])
),
unit_best AS (
  SELECT dedup_key, min(sgg) AS best_sigungu FROM unit_region GROUP BY dedup_key
),
region_set AS (
  SELECT dedup_key, array_agg(DISTINCT nm ORDER BY nm) AS region_names
  FROM (
    SELECT b.dedup_key, b.sido_nm || ' ' || b.sigungu_nm AS nm
    FROM base b
    WHERE b.sido_nm IS NOT NULL AND b.sigungu_nm IS NOT NULL AND b.sigungu_nm <> '외'
    UNION
    SELECT b.dedup_key, b.sido_nm || ' ' || split_part(b.sigungu_nm, ' ', 1)
    FROM base b
    WHERE b.sido_nm IS NOT NULL AND b.sigungu_nm IS NOT NULL AND b.sigungu_nm <> '외'
      AND b.sigungu_nm LIKE '% %'
    UNION
    SELECT ur.dedup_key, ur.sido || ' ' || ur.sgg FROM unit_region ur
    UNION
    SELECT ur.dedup_key, ur.sido || ' ' || ur.si FROM unit_region ur WHERE ur.gu IS NOT NULL
  ) rn
  GROUP BY dedup_key
),
-- 🔵 2026-10-18(우편함 「코드·운영 — N21: 전국 모집 전세임대 넷 …」) — 원문이 공급 지역을 「전국」이라 적은 묶음은 대표 시도를 「전국」으로 둔다
--   → 어느 지역 거름에도 함께 뜬다(아래 WHERE · 화면 zfIsNationwide 의 종전 「전국」 장치 그대로).
--   근거는 그 묶음 행의 분석 정책 행(공고문 원문)뿐이다: 항목 「사업대상지역」·「공급지역」 ∧ 본문 「사업대상지역 : 전국」 꼴(괄호 덧말 허용).
--   🔴 유형(전세임대 등)으로 추정하지 않는다 · 수집 칸(region·sido_nm)에 쓰지 않고 조회 때 계산한다(수집이 덮어쓰지 않게 — region_set 과 같은 이유).
--   계기: LH 수집값 「서울특별시 외」(대표 시도 서울) · 형제 MYHOME 시도별 행 16개가 모두 시·군·구 없음이라 region_set 이 비어 서울 밖 거름에 안 걸렸다.
nationwide_set AS (
  SELECT DISTINCT b.dedup_key
  FROM base b
  JOIN public.announcement_policies p ON p.announcement_id = b.announcement_id
  WHERE p.category IN ('사업대상지역', '공급지역')
    AND p.content_raw ~ '^\s*(사업대상지역|공급지역)\s*(\([^)]*\))?\s*:\s*전국\s*$'
),
-- 🔴 그 공고의 단지(블록) 수 (2026-09-16 신설). get_announcement_blocks 의 세는 규칙을
-- 그대로 옮긴 것이다 — 괄호 꼬리를 뗀 precise_address(addr_core)의 distinct 수이고,
-- MYHOME 주소가 하나라도 있으면 MYHOME 기준, 없으면 전체 소스 기준으로 센다.
-- ⚠️ 규칙이 갈리면 화면의 블록 섹션과 카드 표지가 어긋난다. 2026-09-16 활성 113건 전수에서
-- get_announcement_blocks 의 반환 행 수와 113/113 일치를 확인하고 넣었다.
block_count_addr AS (
  SELECT dedup_key,
    CASE WHEN count(*) FILTER (WHERE source = 'MYHOME' AND addr_core <> '') > 0
         THEN count(DISTINCT addr_core) FILTER (WHERE source = 'MYHOME' AND addr_core <> '')
         ELSE count(DISTINCT addr_core) FILTER (WHERE addr_core <> '')
    END AS n
  FROM (
    SELECT dedup_key, source,
      COALESCE(trim(regexp_replace(precise_address, '\s*\([^)]*\)\s*$', '')), '') AS addr_core
    FROM base
  ) ac
  GROUP BY dedup_key
),
-- 🔴 2026-10-06(Z-1 PR-B ②) — get_announcement_sites 의 「단지 모양」 거울. 그 함수가 단지 모양이면 블록 수 = 단지명 수다.
--   단지 모양 = 블록 ≥ 2 ∧ 블록 행·MYHOME 행에 세대 0 ∧ 그룹 세대 단지명(building_name 앞뒤 공백 뗀 것) ≥ 2.
--   「블록 행」은 블록 RPC 고르기의 근사 — MYHOME 주소가 있는 그룹이면 그 주소 코어를 가진 행(LH 행이 같은 주소면 그 행이 블록이다),
--   없으면 주소 코어가 있는 행 전부. ⚠️ 규칙이 갈리면 카드 1층 단지 수와 상세 블록 수가 어긋난다 — 바꾸면 전 카드 대조를 다시 한다.
--   MATERIALIZED: 세대 표를 한 번만 묶는다(대표마다 다시 돌지 않게 — H1 · 2026-10-01 null 인자 교훈).
site_shape AS MATERIALIZED (
  SELECT ac.dedup_key,
    count(DISTINCT NULLIF(btrim(h.building_name), '')) AS n_site,
    bool_or(ac.source = 'MYHOME'
            OR (ac.has_my AND ac.addr_core <> '' AND ac.addr_core = ANY (ac.my_cores))
            OR (NOT ac.has_my AND ac.addr_core <> '')) AS hu_on_block
  FROM (
    SELECT b.dedup_key, b.announcement_id, b.source,
      COALESCE(trim(regexp_replace(b.precise_address, '\s*\([^)]*\)\s*$', '')), '') AS addr_core,
      m.my_cores, COALESCE(cardinality(m.my_cores), 0) > 0 AS has_my
    FROM base b
    LEFT JOIN (
      SELECT dedup_key, array_agg(DISTINCT trim(regexp_replace(precise_address, '\s*\([^)]*\)\s*$', ''))) AS my_cores
      FROM base
      WHERE source = 'MYHOME' AND COALESCE(trim(regexp_replace(precise_address, '\s*\([^)]*\)\s*$', '')), '') <> ''
      GROUP BY dedup_key
    ) m ON m.dedup_key = b.dedup_key
  ) ac
  JOIN public.housing_units h ON h.announcement_id = ac.announcement_id
  GROUP BY ac.dedup_key
),
-- 취소공고를 원공고 그룹에 연결한다 (2026-09-12 신설).
-- 🔴 dedup 키는 그대로 둔다 — `[취소공고]` 접두를 announcement_dedup_key가 걷어내지 않으므로
-- 취소공고는 원공고와 별개 그룹으로 남는다(838그룹 재편을 2건과 바꾸지 않는다).
-- 대신 「그 별개 그룹이 존재하는가」만 계산해 원공고 대표행에 플래그로 붙인다.
-- 🔴 제목 문자열이 아니라 dedup 키를 쓴다 — 접두 제거·따옴표 제거·공백 제거·연속 마침표
-- 축약이 전부 announcement_dedup_key 안에 있어서, 그 함수가 바뀌면 이 매칭도 따라온다.
-- `[취소공고]`에는 공백·따옴표·마침표가 없어 정규화를 거쳐도 접두 6글자가 그대로 남는다.
-- ⚠️ 소스를 조건에 넣지 않는다 — 표본 2건이 전부 LH일 뿐 LH 전용이라는 근거가 없다.
-- ⚠️ 취소행 자체는 여전히 자기 그룹으로 조회된다. 숨기지 않는다.
-- 🔴 2026-09-25(B30) — 회차 조건을 더했다: 제목 키 + 접수 마감일(apply_end).
--   제목 키만 보면 그룹 대표(최신 회차)에 배지가 붙어, 취소되지 않은 다음 회차가 취소된 것처럼 보였다
--   (태백철암1 9/14 회차 · 청주지북A4 6/5 회차 — 둘 다 취소 대상은 앞 회차였다).
--   취소공고 2건 모두 대상 회차와 apply_end 가 같다(태백 10/14 · 청주 5/29). 공고일은 청주에서 갈린다(취소 5/21 ↔ 대상 5/15).
--   한쪽 apply_end 가 NULL 이면 종전처럼 제목만 본다.
--   dedup_key 대신 title_key 를 써서 P1 으로 떼어진 회차('#회차날짜' 꼬리)도 배지를 받는다.
--   ⚠️ 화면 zfPairedCancelIds · zfCheckDedupMirror 가 같은 규칙의 거울이다 — 함께 바꾼다.
-- 🔴 2026-09-25(H1) — MATERIALIZED: 한 번만 계산한다. 인라인되면 아래 has_cancel_notice EXISTS 가
--   대표행마다 base 전체(3,066행)를 다시 훑는 상관 서브쿼리가 되어(loops=906) anon statement_timeout 3s 를 넘었다.
cancel_keys AS MATERIALIZED (
  SELECT DISTINCT substr(title_key, 7) AS orig_title_key, apply_end AS cancel_apply_end
  FROM base
  WHERE substr(title_key, 1, 6) = '[취소공고]'
    AND length(title_key) > 6
),
winner AS (
  SELECT DISTINCT ON (b.dedup_key) b.*
  FROM base b
  ORDER BY b.dedup_key,
    b.linked_in,
    b.announcement_date DESC NULLS LAST,
    CASE WHEN b.own_pblanc_id IN (SELECT pblanc_id FROM superseded_pblanc_ids) THEN 1 ELSE 0 END,
    CASE WHEN b.is_revised THEN 0 ELSE 1 END,
    CASE b.source WHEN 'LH' THEN 1 WHEN 'MYHOME' THEN 2 ELSE 3 END,
    b.created_at DESC,
    b.id ASC
),
-- 🔴 2026-10-14(코드 — 표지 일정 칸이 다른 회차 형제에서 채워지는 문제) — 대표(winner)와 **같은 회차**인 형제에서만 채운다.
--   같은 회차 = 대표 자신 ∨ 같은 apply_end ∨ 같은 회차 날짜(round_date) ∨ (대표가 LH ∧ MYHOME 형제 url 의 panId = 대표 announcement_id).
--   앞 둘은 open_past_rounds 가 회차를 떼는 조건(회차 날짜·apply_end 둘 다 다름)의 반대다 — 그 조건으로 떼지지 않은 지난 회차(접수마감)가
--   대표 그룹에 남아 일정 칸을 채우던 것을 막는다.
--   계기: 김제하동 …20908(접수 10-20~21) 자기 발표일 NULL — 같은 회차 MYHOME 21402_1 이 들어오기 전(2026-10-14 10:10~13:30 KST) 표지가
--   지난 회차 MYHOME 21167_1(접수 09-15~17)의 발표일 11-30 을 냈다. 새 회차 LH 행이 MYHOME 짝보다 먼저 들어오는 회차마다 되풀이된다.
--   한 기준만 쓰면 같은 회차 값을 잃는다(2026-10-14 실측 · 형제에서 채운 칸 763): apply_end 만 → 9카드 21칸(LH·MYHOME 마감일 1~2일 차) ·
--   회차 날짜만 → 14카드 16칸(공고일 차) · 넷의 합이면 걸러지는 칸은 다른 게시물(panId)·다른 회차 날짜·다른 마감일인 …20176 apply_start 1칸뿐.
--   panId 는 대표가 LH 일 때만 본다 — MYHOME url panId 는 앞 회차 LH 를 가리킬 수 있어(21197 → …20344) MYHOME 대표에서 거꾸로 따라가면
--   지난 회차 값이 다시 들어온다. LH 대표 쪽은 그룹 안 MYHOME 이 대표보다 늦지 않으므로(대표 = 공고일 최신) 그 함정이 없다.
--   winner 를 쓰므로 이 CTE 는 winner 뒤에 둔다(종전에는 first_seen 앞).
-- 🔴 2026-09-25(B26) — 결정적 꼬리키 id DESC 를 더했다. 같은 dedup_key 안에 created_at 이 같은 행
--   (MYHOME 다블록 한 배치)이 실재해, 어느 형제의 값이 뽑히는지가 실행 계획에 따라 갈렸다 — P1 로 계획이
--   바뀌자 접수마감 카드들의 building_name 이 다른 블록 이름으로 바뀐 것으로 드러났다. 종전 정의도 같은
--   데이터에서 계획에 따라 다른 값을 냈다(2026-09-25 실측) — 되돌아갈 「종전 값」이 고정돼 있지 않았다.
--   방향은 best_location 과 같은 id DESC 다 — 표지의 주소(best_precise)와 건물명이 같은 블록 행에서 온다
--   (건물명이 2종 이상인 146그룹 중 id DESC 142 · id ASC 29).
-- 🔵 2026-09-30 — 붙은 공고문(linked_in)의 일정은 LH 카드 일정의 폴백으로 쓰지 않는다 — 공고문마다 일정이 다르다(아산 신창·인주 ↔ 탕정2).
--   공고문별 접수기간은 화면이 링크 표로 따로 받는다.
-- 🔵 2026-12-14 — 같은 회차 형제 중 정정 전 원공고(MYHOME)는 뒤로(best_location 과 같은 키 · 백로그 4368aaa7e15581c996d5).
best_schedule AS (
  SELECT b.dedup_key,
    (array_agg(b.apply_start ORDER BY CASE WHEN b.own_pblanc_id IN (SELECT pblanc_id FROM superseded_pblanc_ids) THEN 1 ELSE 0 END, b.created_at DESC, b.id DESC) FILTER (WHERE b.apply_start IS NOT NULL AND NOT b.linked_in))[1] AS best_apply_start,
    (array_agg(b.doc_submit_announce_date ORDER BY CASE WHEN b.own_pblanc_id IN (SELECT pblanc_id FROM superseded_pblanc_ids) THEN 1 ELSE 0 END, b.created_at DESC, b.id DESC) FILTER (WHERE b.doc_submit_announce_date IS NOT NULL AND NOT b.linked_in))[1] AS best_doc_submit_announce_date,
    (array_agg(b.doc_submit_start ORDER BY CASE WHEN b.own_pblanc_id IN (SELECT pblanc_id FROM superseded_pblanc_ids) THEN 1 ELSE 0 END, b.created_at DESC, b.id DESC) FILTER (WHERE b.doc_submit_start IS NOT NULL AND NOT b.linked_in))[1] AS best_doc_submit_start,
    (array_agg(b.doc_submit_end ORDER BY CASE WHEN b.own_pblanc_id IN (SELECT pblanc_id FROM superseded_pblanc_ids) THEN 1 ELSE 0 END, b.created_at DESC, b.id DESC) FILTER (WHERE b.doc_submit_end IS NOT NULL AND NOT b.linked_in))[1] AS best_doc_submit_end,
    (array_agg(b.winner_announce_date ORDER BY CASE WHEN b.own_pblanc_id IN (SELECT pblanc_id FROM superseded_pblanc_ids) THEN 1 ELSE 0 END, b.created_at DESC, b.id DESC) FILTER (WHERE b.winner_announce_date IS NOT NULL AND NOT b.linked_in))[1] AS best_winner_announce_date,
    (array_agg(b.contract_start ORDER BY CASE WHEN b.own_pblanc_id IN (SELECT pblanc_id FROM superseded_pblanc_ids) THEN 1 ELSE 0 END, b.created_at DESC, b.id DESC) FILTER (WHERE b.contract_start IS NOT NULL AND NOT b.linked_in))[1] AS best_contract_start,
    (array_agg(b.contract_end ORDER BY CASE WHEN b.own_pblanc_id IN (SELECT pblanc_id FROM superseded_pblanc_ids) THEN 1 ELSE 0 END, b.created_at DESC, b.id DESC) FILTER (WHERE b.contract_end IS NOT NULL AND NOT b.linked_in))[1] AS best_contract_end,
    (array_agg(b.building_name ORDER BY CASE WHEN b.own_pblanc_id IN (SELECT pblanc_id FROM superseded_pblanc_ids) THEN 1 ELSE 0 END, b.created_at DESC, b.id DESC) FILTER (WHERE b.building_name IS NOT NULL AND NOT b.linked_in))[1] AS best_building_name
  FROM base b
  JOIN winner w ON w.dedup_key = b.dedup_key
  WHERE b.announcement_id = w.announcement_id
     OR b.apply_end IS NOT DISTINCT FROM w.apply_end
     OR b.round_date IS NOT DISTINCT FROM w.round_date
     OR (w.source = 'LH' AND b.source = 'MYHOME' AND substring(b.url from 'panId=([0-9]+)') = w.announcement_id)
  GROUP BY b.dedup_key
),
-- 🔴 2026-10-07(Z-2 ① PR-A) — 단지 수는 **이번 회차** 세대 행의 단지명으로 센다(get_announcement_sites ⑴ 회차 거름의 거울).
--   이번 회차 = 대표(winner) 행 자신 ∨ 대표와 같은 apply_end ∨ 같은 게시물 링크로 붙은 행(same_round_units 와 같은 규칙 + 대표 자신).
--   모양 판정(hu_on_block)은 site_shape 그대로 그룹 전체로 본다. 지금(이전 전) 942장 block_count 불변(대조 2026-10-07).
--   MATERIALIZED: 세대 표를 한 번만 묶는다(site_shape 와 같은 까닭).
site_round AS MATERIALIZED (
  SELECT w.dedup_key, count(DISTINCT NULLIF(btrim(h.building_name), '')) AS n_site
  FROM winner w
  JOIN base b ON b.dedup_key = w.dedup_key
             AND (b.announcement_id = w.announcement_id OR b.apply_end = w.apply_end OR b.linked_in)
  JOIN public.housing_units h ON h.announcement_id = b.announcement_id
  GROUP BY w.dedup_key
),
block_count AS (
  SELECT a.dedup_key,
    CASE WHEN a.n >= 2 AND sr.n_site >= 2 AND NOT ss.hu_on_block THEN sr.n_site ELSE a.n END AS n
  FROM block_count_addr a
  LEFT JOIN site_shape ss ON ss.dedup_key = a.dedup_key
  LEFT JOIN site_round sr ON sr.dedup_key = a.dedup_key
),
-- 🔴 2026-09-29(코드 회차 3) — LH 다단지 카드의 단지명 「A 외 N개 단지」를 **같은 회차 세대 행**으로 다시 센다.
--   EF 가 붙인 접미(dsSbd 수)는 원문이 모집하지 않는 단지까지 셀 수 있다 — 보성·순천·광양 …0667 은 「보성운곡 국민임대 외 4개 단지」
--   (5)인데 같은 회차 세대 행은 4단지이고 보성운곡은 그 안에 없다 · 목포·무안·영암·완도 …0734 는 7 대 6.
--   대상: 대표가 LH ∧ 대표 building_name 에 그 접미가 있음 ∧ 대표와 **같은 apply_end** 의 그룹 구성원에 세대 행이 있음.
--   🔴 같은 회차만 센다 — 그룹의 옛 회차 세대 행까지 세면 원주무실 …0783 (3 → 7)·구미구평 …0709 (5 → 10)처럼 부푼다.
--   ⚠️ 「완료 계열 분석이 있다」를 announcement_analysis 로 직접 보지 않는다 — 이 함수는 INVOKER 이고 그 표는 anon 에
--      SELECT 가 없다(2026-09-29 요약 함수 장애와 같은 자리). 세대 행은 분석 반영으로만 생기므로 그것을 재료로 쓴다
--      (2026-09-29 실측: 접미 카드 중 같은 회차 세대 행이 있는 것은 전부 같은 회차 완료 계열 분석이 있다).
--   단지 키 = 건물 머리 키(화면 zfBuildingKeyOf 와 같은 식: building_name, 없으면 address)에서 꼬리 「(N개동)」·「(…, N개동)」만 뗀 것.
--   🔴 괄호 꼬리를 통째로 떼지 않는다 — 제주 일도·삼도 …0804 의 「(H-1BL)」·「(H-2BL)」은 서로 다른 단지다(떼면 3 → 2).
--   바꾸는 것은 **센 수가 2 이상이고, 접미의 수와 다르거나 대표 이름이 단지 키에 없을 때**다 — 둘 다 맞으면 EF 이름을 그대로 둔다(대조군 불변).
--   대표 이름 A: 종전 이름(접미를 뗀 것)이 같은 회차 단지 키와 공백 무시 부분 일치하면 그대로 · 아니면 대표 주소(region)의
--   시군구에 있는 단지 · 그래도 없으면 구성원 ID 순 첫 단지. 형식 「A 외 N개 단지」는 종전과 같다.
--   지역(region_names)·block_count 는 바꾸지 않는다 — 두 카드 모두 같은 회차 세대 행의 구성원 지역과 이미 같다(2026-09-29 대조).
same_round_units AS (
  SELECT w.dedup_key, w.building_name AS w_building_name, w.region AS w_region,
    b.announcement_id AS gid, b.sido_nm, b.sigungu_nm,
    regexp_replace(COALESCE(NULLIF(btrim(h.building_name), ''), h.address), '\s*\(([^()]*,\s*)?\d+개동\)\s*$', '') AS unit_key
  FROM winner w
  -- 🔵 2026-09-30 — 같은 게시물로 붙은 공고문(linked_in)은 접수 마감일이 달라도 같은 회차다(링크 규칙이 같은 날짜를 요구한다).
  JOIN base b ON b.dedup_key = w.dedup_key AND (b.apply_end = w.apply_end OR b.linked_in)
  JOIN public.housing_units h ON h.announcement_id = b.announcement_id
  WHERE w.source = 'LH'
    AND w.building_name ~ '\s외\s+\d+개\s*단지\s*$'
),
same_round_complex AS (
  SELECT dedup_key,
    max(w_building_name) AS w_building_name,
    regexp_replace(max(w_building_name), '\s외\s+\d+개\s*단지\s*$', '') AS old_lead,
    count(DISTINCT unit_key) AS n,
    bool_or(position(regexp_replace(unit_key, '\s', '', 'g') IN regexp_replace(regexp_replace(w_building_name, '\s외\s+\d+개\s*단지\s*$', ''), '\s', '', 'g')) > 0
         OR position(regexp_replace(regexp_replace(w_building_name, '\s외\s+\d+개\s*단지\s*$', ''), '\s', '', 'g') IN regexp_replace(unit_key, '\s', '', 'g')) > 0
         -- 🔵 2026-09-29(매입 홍보물 회차 3) — 종전 이름 첫 한글 덩어리(2자 이상)가 단지 키에 들어 있어도 같은 단지로 본다.
         --   EF 이름과 세대 행 이름은 같은 단지를 다르게 적는다: 「원주무실(7) 국민임대」↔「원주무실7」 · 「아산탕정2-A7BL」↔「아산탕정LH7단지」
         --   · 「경산하양 A-3블록 행복주택」↔「경산하양3」 · 「인천서창 14BL」↔「인천서창 14단지」 · 「효자5국민임대 B1블록」↔「전주효자5」.
         OR position(substring(w_building_name FROM '[가-힣]{2,}') IN regexp_replace(unit_key, '\s', '', 'g')) > 0) AS lead_found,
    (array_agg(unit_key ORDER BY (w_region LIKE sido_nm || ' ' || sigungu_nm || ' %') IS NOT TRUE, gid, unit_key))[1] AS fallback_lead
  FROM same_round_units
  WHERE unit_key IS NOT NULL AND unit_key <> ''
  GROUP BY dedup_key
),
-- 🔴 2026-10-01(운영 — null 인자 근본) — MATERIALIZED 로 한 번만 계산한다. 인자를 상수로 못 받는 호출(PostgREST 가 null 을 명시해 보낸 경우)은
--   일반 계획이 되어 마지막 WHERE 의 OR 조건 때문에 대표 행 추정이 1로 떨어지고, 이 CTE(같은 회차 세대 행 다시 세기)를 대표마다
--   다시 돌렸다(925회 × 4.9ms = anon 3초 초과 500). 행·값은 그대로다 — 계산 횟수만 한 번으로 묶는다.
complex_name AS MATERIALIZED (
  SELECT dedup_key,
    CASE WHEN lead_found THEN old_lead ELSE fallback_lead END || ' 외 ' || (n - 1) || '개 단지' AS building_name
  FROM same_round_complex
  WHERE n >= 2
    AND (n <> substring(w_building_name FROM '\s외\s+(\d+)개\s*단지\s*$')::int + 1
         -- 🔵 2026-09-29(매입 홍보물 회차 3) — 수가 같아도 대표 이름이 같은 회차 단지 키에 없으면 고른다(군산 …0663).
         OR NOT lead_found)
),
analysis_done_ids AS MATERIALIZED (
  SELECT d.announcement_id FROM public.listing_analysis_done_ids() d
),
analysis_done_set AS (
  SELECT DISTINCT b.dedup_key
  FROM base b
  JOIN winner w ON w.dedup_key = b.dedup_key
  JOIN analysis_done_ids d ON d.announcement_id = b.announcement_id
  WHERE b.apply_end = w.apply_end OR b.linked_in
),
recheck_pending AS MATERIALIZED (
  SELECT b.dedup_key, string_agg(DISTINCT p.branch, ',' ORDER BY p.branch) AS branches
  FROM public.listing_pending_rechecks() p
  JOIN base b ON b.announcement_id = p.announcement_id
  GROUP BY b.dedup_key
)
SELECT
  w.source, w.announcement_id, w.title, w.region,
  CASE
    WHEN nw.dedup_key IS NOT NULL THEN '전국'
    WHEN bl.best_sido IS NOT NULL THEN bl.best_sido
    WHEN w.region = '서울' THEN '서울특별시'
    ELSE COALESCE(SUBSTRING(w.region FROM '^\S+?[시도]'), SPLIT_PART(w.region, ' ', 1))
  END AS region_top,
  bl.best_sido AS sido_nm,
  COALESCE(bl.best_sigungu, ub.best_sigungu) AS sigungu_nm,
  w.housing_type, w.supply_org, w.announcement_date,
  COALESCE(w.apply_start, bs.best_apply_start) AS apply_start,
  w.apply_end,
  w.status,
  w.url, w.is_revised,
  w.area_min, w.area_max, w.rent_min,
  w.deposit_min, w.total_units,
  w.move_in_date,
  w.created_at,
  w.mymy_applicable, w.supply_form, w.application_method,
  w.recruit_multiplier, w.pair_announcement_key,
  COALESCE(w.precise_address, bl.best_precise) AS precise_address,
  w.is_relaxed_recruitment, w.relaxation_detail, w.selection_method,
  w.contract_before_verification, w.rent_exemption_until, w.rent_exemption_note,
  w.revision_note, w.revised_at, w.special_notes, w.revised_at_source,
  fs.first_seen_at,
  COALESCE(w.doc_submit_announce_date, bs.best_doc_submit_announce_date) AS doc_submit_announce_date,
  COALESCE(w.doc_submit_start, bs.best_doc_submit_start) AS doc_submit_start,
  COALESCE(w.doc_submit_end, bs.best_doc_submit_end) AS doc_submit_end,
  -- 🔴 2026-10-14(코드 — LH 카드 발표일 A) — LH 카드의 발표일은 LH 원문이 먼저다. LH 상세 일정이 한 벌로 들어온 LH 대표
  --   (schedule_varies = false)인데 자기 발표일이 비었으면 LH 가 날짜를 주지 않은 것으로 보고 형제(MYHOME) 값으로 채우지 않는다
  --   (화면 「원문 확인」 — 틀린 날짜를 보이느니 맞는 날짜를 잠시 숨긴다 · …20768 은 공고문 「개별 통보」인데 형제 12-31).
  --   대가: …20880 은 공고문의 10-28 을 잠시 잃는다 — 일정 표 발표 단계 값이 먼저인 판(v10.0 뒤)에서 되살린다.
  --   상세가 없을 때(NULL · 목록만)와 다단지(true)는 종전대로 같은 회차 형제 값. 서류·계약 칸은 같은 조건에서 형제가 채운 칸이 0이라 걸지 않았다.
  CASE WHEN w.source = 'LH' AND w.schedule_varies IS FALSE AND w.winner_announce_date IS NULL THEN NULL
       ELSE COALESCE(w.winner_announce_date, bs.best_winner_announce_date) END AS winner_announce_date,
  COALESCE(w.contract_start, bs.best_contract_start) AS contract_start,
  COALESCE(w.contract_end, bs.best_contract_end) AS contract_end,
  -- 🔴 2026-09-29(코드 회차 3) — 같은 회차 세대 행으로 다시 센 단지명이 있으면 그것(complex_name 주석).
  COALESCE(cn.building_name, w.building_name, bs.best_building_name) AS building_name,
  -- 🔵 2026-12-01(우편함 「코드·운영 — 서른일곱째」 1 · 목록 응답 가볍게 안 ① · 다운님 승인 2026-12-01 09:22) — 닫힌 행(서버 status 「접수마감」 ∧
  --   마감 없음·지남(KST))은 첨부 목록을 싣지 않는다(NULL · 반환형·칸 순서 그대로). 화면은 상세를 펼칠 때만 announcements 에서 받는다(판 S #1378 zfFetchAttachments).
  --   서버 접수마감이어도 마감이 오늘 이후인 행(화면-열린 · 순위별 창 사이 등)은 종전대로 싣는다. 화면 밖 소비자는 모두 announcements 를 직접 읽는다(0장 1 grep).
  CASE WHEN w.status = '접수마감' AND (w.apply_end IS NULL OR w.apply_end < (now() AT TIME ZONE 'Asia/Seoul')::date)
       THEN NULL ELSE w.attachment_urls END AS attachment_urls,
  EXISTS (SELECT 1 FROM cancel_keys ck
          WHERE ck.orig_title_key = w.title_key
            AND (ck.cancel_apply_end IS NULL OR w.apply_end IS NULL OR ck.cancel_apply_end = w.apply_end)) AS has_cancel_notice,
  rs.region_names,
  CASE WHEN bc.n >= 2 THEN bc.n ELSE 1 END AS block_count,
  -- 🔴 2026-09-17 추가한 둘. 대표행(winner) 값을 그대로 낸다 — 형제 행에서 끌어오지
  -- 않는다(best_* 계열과 다르다). 회차 축은 이번에 바꾸지 않으므로 화면이 읽기만 한다.
  w.first_announcement_date,
  w.schedule_varies,
  -- 🔴 2026-09-28(B59) 추가한 둘 — 대표행(winner) 값만 본다. 기존 칸·행 집합은 그대로다(칸 추가뿐, 숨기지 않는다).
  --   apply_end_confirmed : 원문으로 확정한 접수 마감일(B53 칸). 있으면 apply_end 도 이미 이 값이다(보호 트리거).
  --   apply_period_check  : 「접수기간 확인 필요」 — MYHOME 대표 ∧ 공급기관이 LH 아님 ∧ 확정값 없음
  --                          ∧ (공사 신뢰 check ∨ apply_end = winner_announce_date). 대표가 LH 행이면 판정하지 않는다.
  --   ⚠️ supply_org 가 NULL 인 MYHOME 행은 공사를 모르므로 판정하지 않는다(false).
  w.apply_end_confirmed,
  (w.source = 'MYHOME' AND w.supply_org IS NOT NULL AND w.supply_org <> 'LH'
   AND w.apply_start_confirmed IS NULL AND w.apply_end_confirmed IS NULL
   AND (pt.period_trust = 'check' OR w.apply_end = w.winner_announce_date)) IS TRUE AS apply_period_check,
  -- 🔵 2026-10-16(우편함 「코드 — 관측 정정일 …(…0877)」) 칸 추가뿐 — 행 집합·다른 칸은 그대로다.
  --   관측 정정일 = LH 가 정정 게시일을 따로 주지 않은 정정 대표(announcement_date = first_announcement_date — LH 는 정정 게시 시각을
  --   PAN_NT_ST_DT 한 칸에만 주고 그것을 원공고일로 둘 수 있다 · …0877 10-06)의 「우리가 정정 행을 처음 본 날」(created_at 의 KST 날짜).
  --   🔴 원공고를 먼저 본 경우만 — 같은 묶음 · 같은 원공고일(first_announcement_date)의 다른 LH 행(붙은 행 제외)을 5분 넘게 먼저 봤을 때.
  --   (수집 주기는 10분 — 같은 수집 회차에 함께 들어온 원공고·정정은 거른다: …19312 장기 창 첫 수집 10-11 은 원공고 …19308 과 같은 순간이다.)
  --   「비정정 행」으로 걸지 않는다 — 정정본이 들어오면 원공고 행도 is_revised 가 참이 된다(…0875).
  --   원공고일보다 뒤인 날만 낸다(같은 날 정정 …20920 은 NULL — 표지·자리가 그대로다). 화면 정정일 순서: 사용자 확인 → LH 게시일 → 이것.
  CASE WHEN w.source = 'LH' AND w.is_revised IS TRUE AND w.first_announcement_date IS NOT NULL
        AND w.announcement_date = w.first_announcement_date
        AND (w.created_at AT TIME ZONE 'Asia/Seoul')::date > w.first_announcement_date
        AND EXISTS (SELECT 1 FROM base o
                     WHERE o.dedup_key = w.dedup_key AND o.source = 'LH' AND NOT o.linked_in
                       AND o.announcement_id <> w.announcement_id
                       AND o.first_announcement_date = w.first_announcement_date
                       AND o.created_at < w.created_at - interval '5 minutes')
       THEN (w.created_at AT TIME ZONE 'Asia/Seoul')::date END AS revision_seen_date,
  rp.branches AS recheck_pending,
  (ad.dedup_key IS NOT NULL) AS analysis_done
FROM winner w
JOIN best_location bl ON bl.dedup_key = w.dedup_key
JOIN best_schedule bs ON bs.dedup_key = w.dedup_key
JOIN first_seen fs ON fs.dedup_key = w.dedup_key
LEFT JOIN region_set rs ON rs.dedup_key = w.dedup_key
LEFT JOIN nationwide_set nw ON nw.dedup_key = w.dedup_key
LEFT JOIN unit_best ub ON ub.dedup_key = w.dedup_key
LEFT JOIN block_count bc ON bc.dedup_key = w.dedup_key
LEFT JOIN complex_name cn ON cn.dedup_key = w.dedup_key
LEFT JOIN public.supply_org_period_trust pt ON pt.supply_org = w.supply_org
LEFT JOIN recheck_pending rp ON rp.dedup_key = w.dedup_key
LEFT JOIN analysis_done_set ad ON ad.dedup_key = w.dedup_key
-- 🔵 2026-12-02(쉰한째 2) — p_type 거름이 잴 글자: 공급유형 마지막 「 - 」 뒤 하위 유형이 유형 낱말을 품으면 그 글자만(화면 classifyNoticeType — 하위 유형 먼저) ·
--   아니면 공급유형 + 제목 전체(종전). 출력 칸 아님(거름에만 쓴다).
CROSS JOIN LATERAL (SELECT CASE
    WHEN coalesce(w.housing_type, '') LIKE '% - %'
     AND (regexp_replace(w.housing_type, '^.* - ', '') ~ '(토지|상가|점포|매입임대|전세임대|전세주택|행복주택|영구임대|국민임대|공공임대)'
          OR (regexp_replace(w.housing_type, '^.* - ', '') LIKE '%분양%' AND regexp_replace(w.housing_type, '^.* - ', '') NOT LIKE '%분양전환%'))
    THEN regexp_replace(w.housing_type, '^.* - ', '')
    ELSE coalesce(w.housing_type, '') || ' ' || coalesce(w.title, '') END AS t) x
WHERE (
    p_region IS NULL
    OR bl.best_sido = p_region
    OR CASE
         WHEN w.region = '서울' THEN '서울특별시'
         ELSE COALESCE(SUBSTRING(w.region FROM '^\S+?[시도]'), SPLIT_PART(w.region, ' ', 1))
       END = p_region
    -- 🔵 2026-09-30(표시층·필터) — 실제 전국 모집(시도 「전국」)은 어느 지역 필터에도 함께 뜬다.
    --   지역이 있는데 LH 지역본부 칸이 「전국」이던 공고는 수집 매핑(sidoOfNationwide)·데이터 정정으로 제 시도를 갖는다.
    OR COALESCE(bl.best_sido, CASE
         WHEN w.region = '서울' THEN '서울특별시'
         ELSE COALESCE(SUBSTRING(w.region FROM '^\S+?[시도]'), SPLIT_PART(w.region, ' ', 1))
       END) = '전국'
    -- 🔵 2026-09-30(코드 — 여러 시도) — 여러 시도에 걸친 공고(대구경북·대전충남·인천/부천·부산울산)는
    --   걸친 시도 전부의 지역 필터에 뜬다. 재료는 region_names(「시도 시군구」 — 그룹 형제 행)의 시도 마디다.
    --   대표 시도(region_top·sido_nm)와 카드 첫 줄은 그대로 — 행 집합만 넓어진다.
    OR EXISTS (SELECT 1 FROM unnest(rs.region_names) rn WHERE split_part(rn, ' ', 1) = p_region)
    -- 🔵 2026-10-18(N21) — 원문 「사업대상지역 : 전국」 묶음(nationwide_set — 위 CTE 주석).
    OR nw.dedup_key IS NOT NULL
  )
  AND (
    p_type IS NULL
    -- 🔵 2026-12-02(우편함 「코드·운영 — 쉰한째」 2 · 표시층 #1417 회신 ②) — 화면 classifyNoticeType 과 같은 순서: 공급유형의 마지막 「 - 」 뒤 하위 유형 글자를
    --   먼저 재고(「공공분양 - 행복주택(신혼희망)」 → 행복주택 · 종전엔 「분양」이 먼저 걸려 분양주택), 거기서 「기타」면 공급유형 + 제목 전체로 잰다.
    --   부르는 쪽은 지금 운영 점검 탐침뿐(화면은 2026-12-02 #1417 뒤 p_type 을 안 보냄) — 인자는 옛 캐시 화면 호출이 404 나지 않게 그대로 둔다.
    --   (부속 질의 없이 한 식으로 — 첫 판은 행마다 부속 질의라 anon 「행복주택」 497 → 777ms로 check 가 막았다.)
    OR CASE
         WHEN x.t LIKE '%토지%' THEN '토지'
         WHEN x.t LIKE '%상가%' OR x.t LIKE '%점포%' THEN '상가'
         WHEN x.t LIKE '%분양%' AND x.t NOT LIKE '%분양전환%' THEN '분양주택'
         WHEN x.t LIKE '%매입임대%' OR x.t LIKE '%전세임대%' OR x.t LIKE '%전세주택%' THEN '매입·전세임대'
         WHEN x.t LIKE '%행복주택%' THEN '행복주택'
         WHEN x.t LIKE '%영구임대%' THEN '영구임대'
         WHEN x.t LIKE '%국민임대%' THEN '국민임대'
         WHEN x.t LIKE '%공공임대%' THEN '공공임대'
         ELSE '기타'
       END = p_type
  )
  AND (
    p_status IS NULL
    OR (p_status = '정정공고' AND w.is_revised = true)
    OR (p_status <> '정정공고' AND w.status = p_status)
  );
$function$
;

CREATE OR REPLACE FUNCTION public.get_announcement_sites(p_announcement_id text)
 RETURNS TABLE(precise_address text, total_units integer, announcement_id text, source text, site_label text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- 🔴 2026-10-06(Z-1 PR-B ① — 우편함 「코드 — Z-1 원문 키 사이클」 (나) 세 걸음) — 카드 상세의 단지(블록) 목록을 두 모양으로 돌려준다.
--   ⓐ 블록 모양(지금 전부) — get_announcement_blocks 행 그대로 + site_label NULL. 블록 ID(MYHOME 분할 행)마다 산물이 산다.
--   ⓑ 단지 모양(Z — 산물이 원문 ID 하나에 산다) — 블록이 둘 이상 ∧ 블록 ID·MYHOME 행에 세대 행이 하나도 없음 ∧ 그룹 세대 행의
--      단지명(building_name 앞뒤 공백 뗀 것)이 둘 이상 → 단지명마다 한 행: announcement_id = 그 세대 행이 사는 원문 ID ·
--      site_label = 단지명. 화면은 (announcement_id, site_label) 으로 세대·이미지·모집 합·칩을 가른다.
--   🔴 하나의 공고는 두 모양 중 하나만 — 블록 ID 나 MYHOME 행(지난 회차의 분할 행 포함)에 세대 행이 하나라도 있으면 ⓐ 다(섞지 않는다).
--   ⓑ 의 주소·세대수: 단지 세대 행 주소(가장 많은 것)의 괄호 꼬리 뗀 값이 블록 주소(같은 규칙)와 같거나 앞 마디(시도)만 다르면 그 블록의
--      precise_address·total_units·source(머리 문구 「공급/모집 N세대」 접두가 종전과 같게 — source 는 그 세대수의 출처다) ·
--      없으면 세대 행 주소 · 세대수 NULL · 세대 행이 사는 행의 source.
--   ⓑ 의 원문 ID 가 여럿(정정본·지난 회차)에 같은 단지명이 있으면 한 행 — get_announcement_blocks 의 대표 고르기와 같은 순서
--      (LH 먼저 · created_at 최신 · id 큰 것).
--   ⚠️ 이 모양 판정은 get_announcements_deduped 의 block_count 가 거울로 따른다 — 함께 바꾼다.
-- 🔴 2026-10-07(Z-2 ① PR-A — 우편함 「코드 — Z-2 …」 2) 두 가지를 더했다. 지금(이전 전) 화면은 그대로다(942장 대조).
--   ⑴ 회차 거름 — 단지(ⓑ의 행)는 **이번 회차** 세대 행에서만 고른다: 세대 행이 사는 행이 p 자신 ∨ p 와 같은 apply_end
--      ∨ 같은 게시물 링크로 붙은 행(목록 RPC same_round_units 와 같은 회차 규칙 + p 자신). 그룹에 회차가 둘 이상이면 지난 회차
--      단지(이름 꼬리 「(N개동)」이 달라 따로 섰다 — 구미구평 …0709 5 → 10)가 이번 카드에 서지 않는다(원주 …0783 은 6 → 3이 된다 — ② 이전 뒤).
--      🔴 모양 판정의 「블록 ID·MYHOME 행 세대 0」은 거르지 않은 그룹 전체로 본다 — 지난 회차 산물이 아직 분할 행에 있으면 ⓐ 그대로(섞지 않는다).
--      ⚠️ 단지명 정규화(끝 괄호 떼기)는 하지 않는다 — 제주 …0804 「(H-1BL)」·「(H-2BL)」은 서로 다른 단지다.
--   ⑵ 주소 대조 넓힘 — 종전 규칙(같음 · 앞 마디만 다름)이 먼저이고, 안 맞을 때만 정규화 주소(괄호 꼬리 · 쉼표 뒤 · 공백을 걷고
--      시도 줄임말 7개를 푼 것)의 같음·꼬리 일치(6자 이상) → 도로명+번호 키 같음 순으로 찾는다
--      (「초지2로42」 · 「논현로 81, 논현LH4단지」 · 「53-18,53-20」 · 「경북 …」 · 「원주시 남원로 52」 ↔ 「원주시 흥업면 남원로 52」).
WITH tgt AS (
  SELECT (SELECT a.apply_end FROM public.announcements a WHERE a.announcement_id = p_announcement_id
          ORDER BY CASE WHEN a.source = 'LH' THEN 0 ELSE 1 END, a.created_at DESC, a.id DESC LIMIT 1) AS apply_end
),
blk0 AS (
  SELECT b.precise_address, b.total_units, b.announcement_id, b.source, b.ord,
    trim(regexp_replace(b.precise_address, '\s*\([^)]*\)\s*$', '')) AS addr_core
  FROM public.get_announcement_blocks(p_announcement_id) WITH ORDINALITY AS b(precise_address, total_units, announcement_id, source, ord)
),
blk AS (
  SELECT b.*, n.nz, regexp_replace(COALESCE(substring(n.c FROM '[가-힣0-9]+(?:로|길)\s*[0-9]+(?:-[0-9]+)?'), ''), '\s+', '', 'g') AS road
  FROM blk0 b
  CROSS JOIN LATERAL (SELECT split_part(COALESCE(b.addr_core, ''), ',', 1) AS c) c0
  CROSS JOIN LATERAL (
    SELECT c0.c,
      regexp_replace(CASE split_part(c0.c, ' ', 1)
          WHEN '경북' THEN '경상북도' WHEN '경남' THEN '경상남도' WHEN '전북' THEN '전북특별자치도' WHEN '전남' THEN '전라남도'
          WHEN '충북' THEN '충청북도' WHEN '충남' THEN '충청남도' WHEN '강원' THEN '강원특별자치도' ELSE split_part(c0.c, ' ', 1) END
        || substr(c0.c, length(split_part(c0.c, ' ', 1)) + 1), '\s+', '', 'g') AS nz
  ) n
),
hu_all AS (
  SELECT h.announcement_id, btrim(h.building_name) AS site,
    trim(regexp_replace(h.address, '\s*\([^)]*\)\s*$', '')) AS addr_core, a.source, a.apply_end
  FROM public.housing_units h
  JOIN public.announcements a ON a.announcement_id = h.announcement_id
  WHERE h.announcement_id IN (SELECT g.announcement_id FROM public.get_announcement_group_ids(p_announcement_id) g)
),
hu AS (
  SELECT hu_all.announcement_id, hu_all.site, hu_all.addr_core, hu_all.source
  FROM hu_all, tgt
  WHERE hu_all.announcement_id = p_announcement_id
     OR hu_all.apply_end = tgt.apply_end
     OR EXISTS (SELECT 1 FROM public.announcement_post_links l
                JOIN public.announcements lh ON lh.announcement_id = l.lh_announcement_id
                WHERE l.linked_announcement_id = hu_all.announcement_id
                  AND lh.title IS NOT NULL AND lh.hidden_from_listing IS NOT TRUE)
),
shape AS (
  SELECT (SELECT count(*) FROM blk) >= 2
     AND NOT EXISTS (SELECT 1 FROM hu_all WHERE hu_all.announcement_id IN (SELECT blk.announcement_id FROM blk) OR hu_all.source = 'MYHOME')
     AND (SELECT count(DISTINCT hu.site) FROM hu WHERE hu.site <> '') >= 2 AS is_site
),
site_pick AS (
  SELECT DISTINCT ON (hu.site) hu.site, hu.announcement_id, hu.source
  FROM hu
  JOIN public.announcements a ON a.announcement_id = hu.announcement_id
  WHERE hu.site <> ''
  ORDER BY hu.site, CASE WHEN hu.source = 'LH' THEN 0 ELSE 1 END,
    -- 🔵 2026-12-14(우편함 「코드·운영 — 집계 셋 원공고 키 …」) — 정정 전 원공고(MYHOME)를 뒤로 — get_announcement_blocks 와 같은 키.
    CASE WHEN hu.source = 'MYHOME' AND EXISTS (
      SELECT 1 FROM public.announcements o
      WHERE o.source = 'MYHOME' AND o.before_pblanc_id = split_part(hu.announcement_id, '_', 1)
        AND split_part(o.announcement_id, '_', 1) <> split_part(hu.announcement_id, '_', 1)
    ) THEN 1 ELSE 0 END,
    a.created_at DESC, a.id DESC
),
site_addr AS (
  SELECT hu.site, hu.announcement_id, mode() WITHIN GROUP (ORDER BY hu.addr_core) AS addr_core
  FROM hu
  WHERE hu.site <> '' AND hu.addr_core <> ''
  GROUP BY hu.site, hu.announcement_id
),
site_key AS (
  SELECT sa.site, sa.announcement_id, sa.addr_core, n.nz,
    regexp_replace(COALESCE(substring(n.c FROM '[가-힣0-9]+(?:로|길)\s*[0-9]+(?:-[0-9]+)?'), ''), '\s+', '', 'g') AS road
  FROM site_addr sa
  CROSS JOIN LATERAL (SELECT split_part(sa.addr_core, ',', 1) AS c) c0
  CROSS JOIN LATERAL (
    SELECT c0.c,
      regexp_replace(CASE split_part(c0.c, ' ', 1)
          WHEN '경북' THEN '경상북도' WHEN '경남' THEN '경상남도' WHEN '전북' THEN '전북특별자치도' WHEN '전남' THEN '전라남도'
          WHEN '충북' THEN '충청북도' WHEN '충남' THEN '충청남도' WHEN '강원' THEN '강원특별자치도' ELSE split_part(c0.c, ' ', 1) END
        || substr(c0.c, length(split_part(c0.c, ' ', 1)) + 1), '\s+', '', 'g') AS nz
  ) n
),
sites AS (
  SELECT sp.site, sp.announcement_id, sp.source, sa.addr_core,
    bm.precise_address AS blk_address, bm.total_units AS blk_units, bm.source AS blk_source
  FROM site_pick sp
  LEFT JOIN site_key sa ON sa.site = sp.site AND sa.announcement_id = sp.announcement_id
  LEFT JOIN LATERAL (
    SELECT b.precise_address, b.total_units, b.source FROM blk b
    CROSS JOIN LATERAL (SELECT (b.addr_core = sa.addr_core OR b.addr_core LIKE '% ' || sa.addr_core OR sa.addr_core LIKE '% ' || b.addr_core) IS TRUE AS old_hit) o
    WHERE o.old_hit
       OR (b.nz <> '' AND b.nz = sa.nz)
       OR (length(sa.nz) >= 6 AND length(b.nz) >= 6 AND (right(b.nz, length(sa.nz)) = sa.nz OR right(sa.nz, length(b.nz)) = b.nz))
       OR (b.road <> '' AND b.road = sa.road)
    ORDER BY (b.addr_core = sa.addr_core) IS TRUE DESC, o.old_hit DESC,
      CASE WHEN o.old_hit THEN 0 WHEN b.nz = sa.nz THEN 1
           WHEN right(b.nz, length(sa.nz)) = sa.nz OR right(sa.nz, length(b.nz)) = b.nz THEN 2 ELSE 3 END,
      b.ord
    LIMIT 1
  ) bm ON true
)
SELECT r.precise_address, r.total_units, r.announcement_id, r.source, r.site_label
FROM (
  SELECT b.precise_address, b.total_units, b.announcement_id, b.source, NULL::text AS site_label, b.ord AS k1, ''::text AS k2, ''::text AS k3
  FROM blk b, shape
  WHERE NOT shape.is_site
  UNION ALL
  SELECT COALESCE(s.blk_address, s.addr_core), s.blk_units, s.announcement_id, COALESCE(s.blk_source, s.source), s.site,
    0::bigint, COALESCE(s.blk_address, s.addr_core, ''), s.site
  FROM sites s, shape
  WHERE shape.is_site
) r
ORDER BY r.k1, r.k2, r.k3;
$function$
;
