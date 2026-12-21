-- 정정 사슬 안에서는 산물(세대·사진)이 있는 행이 블록이 된다 — 블록 고르기에 바꾸기 단계 하나(하남 장기전세 …21224 2차 정정 블록 세대 0 · 2026-12-21 코드·운영)
-- 우편함 「1216 코드·운영 — DB 함수: 하남 장기전세 2차 정정 블록이 세대 없는 행을 골라 「단지 구분 전 전체」 …」 · 다운님 승인 2026-12-16 16:05 KST(안 A)
-- 되돌리기: 이 파일 앞의 정의(git 이전 판 supabase/rpc/get_announcement_blocks.sql = 2026-12-14_03)를 새 마이그레이션으로 다시 낸다.
-- zipfit:function get_announcement_blocks(text) acl={=X/postgres,postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres} secdef=false
-- zipfit:anon select * from get_announcement_blocks('2015122300021224')
-- zipfit:anon select * from get_announcement_sites('2015122300021224')
-- zipfit:anon select * from get_announcement_blocks('2015122300021192')
-- zipfit:anon select * from get_announcement_blocks('2015122300020726')

CREATE OR REPLACE FUNCTION public.get_announcement_blocks(p_announcement_id text)
 RETURNS TABLE(precise_address text, total_units integer, announcement_id text, source text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- 🔵 2026-10-17(우편함 「코드·운영 — 목록 RPC 가볍게 …」 1) — announcements 행의 묶음 키는 title_dedup_key(저장 생성 칸 = announcement_dedup_key(title))를 읽는다(행마다 함수 호출 없음 · 결과 같음).
-- 🔴 target에서 LIMIT 1을 걷어냈다(2026-09-12) — get_announcement_group_ids와 같은 처리다.
-- announcement_id 단독에는 유니크 제약이 없다(제약은 UNIQUE (source, announcement_id)).
-- 중복이 생기면 LIMIT 1이 둘 중 하나를 조용히 골라 다른 공고의 블록을 돌려준다.
-- 고르는 대신 일치하는 행들의 키를 전부 모아 받는다 — 중복 0건인 지금은 결과가 종전과 같고,
-- 중복이 생기면 그룹이 합집합이 된다. ⚠️ 유니크 제약 신설은 영향이 넓어 여기서 하지 않는다.
-- 🔴 2026-09-30(코드 — 같은 게시물은 LH 카드 한 장) — 그룹 키 = 링크 표에 있는 MYHOME 행이면 LH 행의 제목 키(get_announcement_group_ids 와 같은 규칙).
--   LH 카드의 블록 목록에 붙은 공고문의 단지가 함께 선다.
WITH link_map AS (
  SELECT DISTINCT ON (l.linked_announcement_id)
    l.linked_announcement_id AS aid, lh.title_dedup_key AS lh_key
  FROM public.announcement_post_links l
  JOIN public.announcements lh ON lh.announcement_id = l.lh_announcement_id
  WHERE lh.title IS NOT NULL AND lh.hidden_from_listing IS NOT TRUE
  ORDER BY l.linked_announcement_id, l.lh_announcement_id
),
target AS (
  SELECT DISTINCT COALESCE(lm.lh_key, a.title_dedup_key) AS dedup_key
  FROM announcements a
  LEFT JOIN link_map lm ON lm.aid = a.announcement_id
  WHERE a.announcement_id = p_announcement_id
),
base AS (
  SELECT a.*,
    COALESCE(lm.lh_key, a.title_dedup_key) AS dedup_key,
    trim(regexp_replace(a.precise_address, '\s*\([^)]*\)\s*$', '')) AS addr_core
  FROM announcements a
  LEFT JOIN link_map lm ON lm.aid = a.announcement_id
  WHERE a.title IS NOT NULL
    AND a.hidden_from_listing IS NOT TRUE
),
group_rows AS (
  SELECT b.*
  FROM base b
  WHERE b.dedup_key IN (SELECT dedup_key FROM target)
),
-- ⭐ 2026-07-17 수정: distinct 주소 카운트를 MYHOME 소스 기준으로만 계산.
-- LH의 precise_address는 종종 서술형("OO동·OO동 일원")이라 같은 물리적 단지를
-- MYHOME과 다른 텍스트로 표현하는 경우가 있어(군포대야미 실측 사례), 이를 그대로
-- 카운트에 포함하면 단일 단지가 가짜로 다단지 처리되는 문제가 있었음.
-- MYHOME 주소가 하나도 없는 그룹(레거시/일부 LH전용 케이스 대비)에는 기존 방식(전체 소스 카운트)으로 폴백.
myhome_addr_count AS (
  SELECT count(DISTINCT addr_core) AS n
  FROM group_rows
  WHERE source = 'MYHOME' AND addr_core IS NOT NULL AND addr_core <> ''
),
myhome_has_any AS (
  SELECT count(*) > 0 AS has_any
  FROM group_rows
  WHERE source = 'MYHOME' AND addr_core IS NOT NULL AND addr_core <> ''
),
distinct_addr_count AS (
  SELECT CASE
    WHEN (SELECT has_any FROM myhome_has_any) THEN (SELECT n FROM myhome_addr_count)
    ELSE (SELECT count(DISTINCT addr_core) FROM group_rows WHERE addr_core IS NOT NULL AND addr_core <> '')
  END AS n
),
-- 🔴 2026-12-21(코드·운영 — 하남 장기전세 2차 정정 블록 세대 0) — 정정 사슬 안에서는 산물(세대·사진)이 있는 행이 블록이 된다.
--   아래 multi_default · single_default 는 종전 고르기 그대로이고, 그렇게 고른 행이 MYHOME ∧ 산물 0(housing_units · announcement_extras 둘 다 0)이면
--   같은 addr_core(NULL 아님) 이고 같은 정정 사슬(before_pblanc_id 를 따라 올라간 조상 ↔ 자손 — chain_anc · pblancId 가 다른 행만) 안의 MYHOME 행 가운데
--   산물이 있는 행으로 바꾼다
--   (그 안의 순서는 종전 키 — 정정 전 원공고 뒤로 · created_at 최신 · id 큰 것).
--   계기: 하남 …21224 — 12-16 13:10 2차 정정 21680_* (before 21662 · 세대 0) 이 12-14 키로 블록이 돼 화면이 「단지 구분 전 전체」를 그렸다.
--   세대 3 · 사진 10 은 21662_1 · 21662_2 에 있다(분석 산물은 정정 몫 diff 만 옮기고 행은 v13_keep 규칙대로 남는다).
--   🔴 사슬 밖(지난 회차 · 다른 pblancId 계열) 행으로는 바꾸지 않는다 — 바꿀 후보는 종전 승자의 조상·자손만.
--   고르는 주소(addr_core)는 그대로라 블록 수 = get_announcements_deduped block_count 규칙 불변 · 종전 승자에 산물이 있으면 결과 불변.
my_pb AS (
  SELECT DISTINCT split_part(g.announcement_id, '_', 1) AS pb, NULLIF(g.before_pblanc_id, '') AS parent
  FROM group_rows g
  WHERE g.source = 'MYHOME'
),
chain_anc AS (
  WITH RECURSIVE up(pb, anc, depth) AS (
    SELECT m.pb, m.pb, 0 FROM (SELECT DISTINCT pb FROM my_pb) m
    UNION
    SELECT u.pb, p.parent, u.depth + 1
    FROM up u JOIN my_pb p ON p.pb = u.anc
    WHERE p.parent IS NOT NULL AND u.depth < 20
  )
  SELECT DISTINCT pb, anc FROM up
),
has_goods AS (
  SELECT g.announcement_id,
    (EXISTS (SELECT 1 FROM housing_units h WHERE h.announcement_id = g.announcement_id)
     OR EXISTS (SELECT 1 FROM announcement_extras x WHERE x.announcement_id = g.announcement_id)) AS goods
  FROM group_rows g
  WHERE g.source = 'MYHOME'
),
multi_default AS (
  SELECT DISTINCT ON (g.addr_core)
    g.addr_core AS k_addr,
    COALESCE(
      (SELECT g2.precise_address FROM group_rows g2
       WHERE g2.addr_core = g.addr_core AND g2.precise_address IS NOT NULL
       ORDER BY CASE WHEN g2.source='LH' THEN 0 ELSE 1 END, length(g2.precise_address) DESC, g2.created_at DESC, g2.id DESC LIMIT 1),
      g.precise_address
    ) AS precise_address,
    -- 🔴 2026-09-17 — 고른 행 **자신의** 세대수다. 종전에는 같은 addr_core 의 그룹 전체에서
    --   min(total_units) 을 가져왔는데, group_rows 는 제목 축이라 **지난 회차 행까지 들어온다.**
    --   그래서 블록 머리의 announcement_id·source(라벨) 는 이 행 것인데 세대수만 다른 행 것이
    --   될 수 있었다. 실측(2026-09-17, 모수 get_announcements_deduped() · status<>'접수마감' ·
    --   블록 2개 이상): 블록 154개 중 1개가 그랬다 — 경북서부 김천시 무실7길 38 이 자기 행의
    --   20 대신 지난 회차(2026-07-15) 행의 5 를 보여 줬다.
    -- ⚠️ min 을 쓴 의도는 어디에도 기록돼 있지 않다(코드 주석·docs/history.md·git log·⑩ 모두 0).
    --   짐작되던 「같은 주소의 LH(단지 총세대수)와 MYHOME(모집 세대수) 중 작은 쪽」은 지금 발화하지
    --   않는다 — 같은 addr_core 에 두 소스가 함께 있는 블록이 **0개**다(같은 실측).
    g.total_units,
    g.announcement_id, g.source
  FROM group_rows g, distinct_addr_count c
  WHERE c.n >= 2 AND g.addr_core IS NOT NULL AND g.addr_core <> ''
  ORDER BY g.addr_core,
    CASE WHEN g.source = 'LH' THEN 0 ELSE 1 END,
    -- 🔴 2026-12-14(코드·운영 — 하남 장기전세 세대 표기) — 정정 전 원공고(MYHOME)는 정정본 뒤로.
    --   같은 묶음의 다른 MYHOME 행이 before_pblanc_id 로 이 행의 pblancId(announcement_id 첫 토막)를 지목하면 이 행은 정정 전 원공고다.
    --   정정본과 created_at 이 같으면 아래 id DESC 가 원공고(먼저 넣은 쪽이 아니라 id 큰 쪽)를 골라 세대 0 블록이 섰다
    --   (하남 …21192 — 21661_* 세대 0 · 21662_* 세대 3 · 같은 시각 · 실측 11묶음 33쌍). 정정본이 원공고보다 늦게 수집된 쌍은 0이라
    --   이 키는 동률일 때만 승자를 바꾼다 · 고르는 주소(addr_core)는 그대로라 블록 수 = get_announcements_deduped 블록 수 규칙 불변.
    CASE WHEN g.source = 'MYHOME' AND EXISTS (
      SELECT 1 FROM group_rows o
      WHERE o.source = 'MYHOME' AND o.before_pblanc_id = split_part(g.announcement_id, '_', 1)
        AND split_part(o.announcement_id, '_', 1) <> split_part(g.announcement_id, '_', 1)
    ) THEN 1 ELSE 0 END,
    g.created_at DESC,
    -- 🔴 2026-09-21 — 결정적 꼬리키. created_at 까지 완전히 같은 행이 실재한다
    --   (양산 21282_* · 21283_* 가 2026-09-17 02:10:55.247566+00 로 동일).
    --   그러면 승자가 물리적 행 순서로 갈리고, 수집 크론이 그 행을 UPDATE 할 때마다 바뀐다
    --   — 같은 호출이 물금5를 21282_4 로 돌려줬다가 21283_4 로 돌려줬다(2026-09-21 실측).
    --   id 는 PK 라 동률이 없고, DESC 는 앞의 created_at DESC 와 방향이 같다.
    g.id DESC
),
multi_blocks AS (
  SELECT d.precise_address,
    COALESCE(c.total_units, d.total_units) AS total_units,   -- 바꾼 행 자신의 값(2026-09-17 규칙)
    COALESCE(c.announcement_id, d.announcement_id) AS announcement_id,
    COALESCE(c.source, d.source) AS source
  FROM multi_default d
  LEFT JOIN LATERAL (
    SELECT g.total_units, g.announcement_id, g.source
    FROM group_rows g
    JOIN has_goods hg ON hg.announcement_id = g.announcement_id AND hg.goods
    WHERE d.source = 'MYHOME'
      AND NOT EXISTS (SELECT 1 FROM has_goods dg WHERE dg.announcement_id = d.announcement_id AND dg.goods)
      AND g.source = 'MYHOME' AND g.addr_core = d.k_addr AND g.announcement_id <> d.announcement_id
      AND split_part(g.announcement_id, '_', 1) <> split_part(d.announcement_id, '_', 1)   -- 같은 pblancId(다른 시군 분할 행)는 사슬이 아니다
      AND EXISTS (SELECT 1 FROM chain_anc ca
                  WHERE (ca.pb = split_part(d.announcement_id, '_', 1) AND ca.anc = split_part(g.announcement_id, '_', 1))
                     OR (ca.pb = split_part(g.announcement_id, '_', 1) AND ca.anc = split_part(d.announcement_id, '_', 1)))
    ORDER BY
      CASE WHEN EXISTS (
        SELECT 1 FROM group_rows o
        WHERE o.source = 'MYHOME' AND o.before_pblanc_id = split_part(g.announcement_id, '_', 1)
          AND split_part(o.announcement_id, '_', 1) <> split_part(g.announcement_id, '_', 1)
      ) THEN 1 ELSE 0 END,
      g.created_at DESC, g.id DESC
    LIMIT 1
  ) c ON true
  ORDER BY d.k_addr
),
single_default AS (
  SELECT
    g.addr_core AS k_addr,
    COALESCE(
      (SELECT g2.precise_address FROM group_rows g2
       WHERE g2.precise_address IS NOT NULL
       ORDER BY CASE WHEN g2.source='LH' THEN 0 ELSE 1 END, length(g2.precise_address) DESC, g2.created_at DESC, g2.id DESC LIMIT 1),
      NULL
    ) AS precise_address,
    g.total_units,   -- 🔴 위와 같은 이유. 고른 행 자신의 값이다(2026-09-17).
    g.announcement_id, g.source
  FROM group_rows g, distinct_addr_count c
  WHERE c.n < 2
  ORDER BY CASE WHEN g.source = 'LH' THEN 0 ELSE 1 END,
    CASE WHEN g.source = 'MYHOME' AND EXISTS (   -- 🔴 2026-12-14 위 multi_blocks 와 같은 키(정정 전 원공고는 뒤로)
      SELECT 1 FROM group_rows o
      WHERE o.source = 'MYHOME' AND o.before_pblanc_id = split_part(g.announcement_id, '_', 1)
        AND split_part(o.announcement_id, '_', 1) <> split_part(g.announcement_id, '_', 1)
    ) THEN 1 ELSE 0 END,
    g.created_at DESC, g.id DESC
  LIMIT 1
),
single_repr AS (   -- 🔴 2026-12-21 위 multi_blocks 와 같은 바꾸기(같은 주소 · 같은 정정 사슬 · 산물 있는 MYHOME 행)
  SELECT d.precise_address,
    COALESCE(c.total_units, d.total_units) AS total_units,
    COALESCE(c.announcement_id, d.announcement_id) AS announcement_id,
    COALESCE(c.source, d.source) AS source
  FROM single_default d
  LEFT JOIN LATERAL (
    SELECT g.total_units, g.announcement_id, g.source
    FROM group_rows g
    JOIN has_goods hg ON hg.announcement_id = g.announcement_id AND hg.goods
    WHERE d.source = 'MYHOME'
      AND NOT EXISTS (SELECT 1 FROM has_goods dg WHERE dg.announcement_id = d.announcement_id AND dg.goods)
      AND g.source = 'MYHOME' AND g.addr_core = d.k_addr AND g.announcement_id <> d.announcement_id
      AND split_part(g.announcement_id, '_', 1) <> split_part(d.announcement_id, '_', 1)   -- 같은 pblancId(다른 시군 분할 행)는 사슬이 아니다
      AND EXISTS (SELECT 1 FROM chain_anc ca
                  WHERE (ca.pb = split_part(d.announcement_id, '_', 1) AND ca.anc = split_part(g.announcement_id, '_', 1))
                     OR (ca.pb = split_part(g.announcement_id, '_', 1) AND ca.anc = split_part(d.announcement_id, '_', 1)))
    ORDER BY
      CASE WHEN EXISTS (
        SELECT 1 FROM group_rows o
        WHERE o.source = 'MYHOME' AND o.before_pblanc_id = split_part(g.announcement_id, '_', 1)
          AND split_part(o.announcement_id, '_', 1) <> split_part(g.announcement_id, '_', 1)
      ) THEN 1 ELSE 0 END,
      g.created_at DESC, g.id DESC
    LIMIT 1
  ) c ON true
)
SELECT * FROM multi_blocks
UNION ALL
SELECT * FROM single_repr;
$function$;
