-- zipfit:function get_reanalysis_queue() acl={postgres=X/postgres,service_role=X/postgres} secdef=false
-- 재분석 큐 11~12초 → 0.5초(2026-12-01 · 우편함 「코드·운영 — 마흔째」 할 일 4 · 서른아홉째 ②). 값 그대로(전후 md5 59a99f2b… 같음 · 3행).
--   까닭(EXPLAIN): get_announcements_deduped() 행 수 어림 37(실제 1,088) → 묶음 집계 grp 를 대표 행마다 다시 돌림(loops 672 · 중간 30만 행).
--   winner · grp 를 MATERIALIZED · 「같은 묶음 완료 계열 분석」 상관 NOT EXISTS 를 한 번 모은 done_keys 로(같은 조건). 반환형·권한 그대로(create or replace).
-- 되돌리기: 이전 정의(이 PR 앞 커밋의 supabase/rpc/get_reanalysis_queue.sql)로 create or replace.
CREATE OR REPLACE FUNCTION public.get_reanalysis_queue()
 RETURNS TABLE(announcement_id text, source text, title text, announcement_date date, is_revised boolean, revision_note text, group_child_count bigint, donor_announcement_ids text[], queue_reason text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- 🔵 2026-10-17(우편함 「코드·운영 — 목록 RPC 가볍게 …」 1) — announcements 행의 묶음 키는 title_dedup_key(저장 생성 칸 = announcement_dedup_key(title))를 읽는다(행마다 함수 호출 없음 · 결과 같음).
-- (e) 선별 재분석 큐 — 「winner 자식 0 + 그룹 자식 >0」인 대표행 목록.
-- 🔴 winner 산출을 재현하지 않는다. get_announcements_deduped()를 그대로 호출해 재사용한다.
-- 🔴 분류·우선순위 점수를 만들지 않는다(사유 텍스트는 원문 그대로 반환하고, 순서는 호출 측이 정한다).
-- 🔴 2026-10-01(코드 — 분석률 셈 · 재분석 큐에 링크 표) — 묶음 = 제목 키 ∪ 같은 게시물 링크 표. 링크 표에 있는 MYHOME 행은
--   LH 행의 제목 키를 쓴다(get_announcements_deduped · get_announcement_group_ids 의 link_map 과 같은 규칙 — 함께 바꾼다).
--   붙은 MYHOME 행은 같은 게시물(링크 규칙 v2 = 같은 날짜 ∧ panId)이라 **마감일이 달라도 같은 회차**로 센다
--   (아산 …0726 · 대구연호 …0855 — 공고문마다 접수일이 다르다). 그래서 붙은 공고문만 완료여도 그 게시물은 큐에 오르지 않는다.
WITH link_map AS (
  SELECT DISTINCT ON (l.linked_announcement_id)
    l.linked_announcement_id AS aid, lh.title_dedup_key AS lh_key
  FROM public.announcement_post_links l
  JOIN public.announcements lh ON lh.announcement_id = l.lh_announcement_id
  WHERE lh.title IS NOT NULL AND lh.hidden_from_listing IS NOT TRUE
  ORDER BY l.linked_announcement_id, l.lh_announcement_id
),
winner AS MATERIALIZED (
  SELECT d.announcement_id, d.source, d.title, d.announcement_date,
         d.is_revised, d.revision_note, d.apply_end,
         COALESCE(lm.lh_key, announcement_dedup_key(d.title)) AS dedup_key
  FROM get_announcements_deduped(NULL, NULL, NULL) d
  LEFT JOIN link_map lm ON lm.aid = d.announcement_id
),
child_counts AS (
  SELECT c.announcement_id, sum(c.n)::bigint AS n
  FROM (
    SELECT announcement_id, count(*) AS n FROM eligibility_criteria   GROUP BY announcement_id
    UNION ALL
    SELECT announcement_id, count(*) AS n FROM announcement_policies  GROUP BY announcement_id
    UNION ALL
    SELECT announcement_id, count(*) AS n FROM housing_units          GROUP BY announcement_id
  ) c
  GROUP BY c.announcement_id
),
group_rows AS (
  SELECT a.announcement_id,
         COALESCE(lm.lh_key, a.title_dedup_key) AS dedup_key,
         COALESCE(cc.n, 0) AS child_count
  FROM announcements a
  LEFT JOIN link_map lm ON lm.aid = a.announcement_id
  LEFT JOIN child_counts cc ON cc.announcement_id = a.announcement_id
  WHERE a.title IS NOT NULL
    AND a.hidden_from_listing IS NOT TRUE
),
-- 🔵 2026-12-01(우편함 「코드·운영 — 마흔째」 4) — 11~12초 → 짧게: 목록 함수 행 수 어림이 37(실제 1,088)이라 grp 집계를 대표 행마다 다시 돌렸다(loops 672 · 중간 30만 행)
--   → winner · grp 를 MATERIALIZED(한 번만) · 아래 done_keys 도 한 번에. 값은 그대로(전후 md5 같음).
--   「같은 묶음에 완료 계열 분석이 있나」를 대표 행마다 다시 훑지 않고 한 번에 모은다(종전 상관 NOT EXISTS — 11~12초).
--   뜻은 그대로: 묶음 키(링크면 LH 제목 키 · 아니면 title_dedup_key) 같음 ∧ (마감 같음 ∨ 링크로 붙은 행) ∧ 완료 계열 분석. 마감·링크 여부를 함께 담아 아래에서 같은 조건으로 거른다.
done_keys AS MATERIALIZED (
  SELECT DISTINCT COALESCE(ml.lh_key, m.title_dedup_key) AS dedup_key, m.apply_end, (ml.aid IS NOT NULL) AS linked
  FROM announcements m
  JOIN announcement_analysis aa ON aa.announcement_id = m.announcement_id
  LEFT JOIN link_map ml ON ml.aid = m.announcement_id
  WHERE m.title IS NOT NULL
    AND m.hidden_from_listing IS NOT TRUE
    AND public.analysis_status_done(aa.status)
),
grp AS MATERIALIZED (
  SELECT dedup_key,
         sum(child_count)::bigint AS group_child_count,
         array_agg(announcement_id ORDER BY child_count DESC, announcement_id)
           FILTER (WHERE child_count > 0) AS donors
  FROM group_rows
  GROUP BY dedup_key
)
SELECT w.announcement_id, w.source, w.title, w.announcement_date,
       w.is_revised, w.revision_note,
       g.group_child_count, g.donors,
       '대표 산물 없음'::text AS queue_reason
FROM winner w
JOIN grp g ON g.dedup_key = w.dedup_key
LEFT JOIN child_counts cw ON cw.announcement_id = w.announcement_id
WHERE COALESCE(cw.n, 0) = 0
  AND g.group_child_count > 0
  -- 🔴 2026-09-23(B24) — 같은 회차 완료분 제외. 대표와 같은 apply_end 의 구성원이 완료 계열
  --   분석을 가졌으면 그 회차는 이미 분석된 것이라 큐에 올리지 않는다(⑨ 5장 분석률 산식과 같은 축).
  --   대표 apply_end 가 NULL 이면 = 가 성립하지 않아 종전대로 큐에 남는다.
  AND NOT EXISTS (
    SELECT 1 FROM done_keys dk
    WHERE dk.dedup_key = w.dedup_key
      AND (dk.apply_end = w.apply_end OR dk.linked)
  )
-- 🔵 2026-09-29 코드 회차 2 — 둘째 갈래 「분석 뒤 첨부 변경」: 완료 계열로 닫힌 공고인데 analyzed_at 뒤에
--   첨부 목록이 바뀐 것(announcement_attachment_history 에 그 뒤 행이 있다). 대표 여부와 무관하게 분석된 그 ID 를 올린다.
--   🔴 analyzed_at 은 처음 분석한 묶음 시각이다(재확인이 덮지 않는다 — 스킬 v9.3). 그래서 재확인 뒤에도 이 줄은 남는다 —
--   재확인이 끝난 공고를 걷는 축은 아직 없다(pending_fields 의 날짜 줄로 사람이 가린다).
--   group_child_count·donor_announcement_ids 는 이 갈래에서 NULL 이다(정렬에서 첫 갈래보다 앞에 온다 — DESC 는 NULL 먼저).
UNION ALL
SELECT a.announcement_id, a.source, a.title, a.announcement_date,
       a.is_revised, a.revision_note,
       NULL::bigint, NULL::text[],
       '분석 뒤 첨부 변경'::text
FROM announcement_analysis aa
JOIN announcements a ON a.announcement_id = aa.announcement_id
WHERE public.analysis_status_done(aa.status)
  -- 🔵 2026-11-22(우편함 「코드 — 첨부 변경 갈래 켜기」 1) — 판정은 attachment_change_pending() 한 벌(attachment_change_candidates() 와 같은 함수):
  --   analyzed_at·attachment_reviewed_at 뒤 이력(첫 채움 거름 — C-1 · 재확인 뒤 이력만 — C-2) ∧ 「새 fileid · 내용 같음」 아님(넷째 묶음 A sha 표).
  --   이 갈래는 apply_end 를 보지 않는다(닫힌 공고도 올린다 — 종전 그대로).
  AND public.attachment_change_pending(aa.announcement_id, greatest(aa.analyzed_at, aa.attachment_reviewed_at))
ORDER BY 7 DESC, 1;
$function$;
