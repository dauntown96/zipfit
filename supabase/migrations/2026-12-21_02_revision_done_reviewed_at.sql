-- 정정본 분석 판정이 정정 확인 시각(attachment_reviewed_at)도 인정 — 같은 ID 정정(GH_930·931)의 거짓 「정정 전 공고 기준」 배너 · dispatch_orphan(2026-12-21 코드·운영)
-- 우편함 「1221 코드·운영 — DB 함수: GH 같은 ID 정정(GH_930·931)이 「정정 반영됨」으로 안 잡혀 …」 · 다운님 승인 2026-12-21 09:26 KST(권장 ①)
-- 정의(2026-10-01_05 머리 주석을 이어 씀 — 적용된 파일은 고치지 않으므로 여기 적는다):
--   참 = 카드가 정정 행이고, 같은 그룹 · 같은 마감(apply_end)의 정정 행(정정 표시 또는 카드 공고일 이후 행)에 완료 계열 분석(소급 제외)이 있으며,
--        그 분석의 「정정 반영 시각」 = greatest(analyzed_at, attachment_reviewed_at) 이 카드의 정정 시각(revised_at — 없으면 공고일) 이후다.
--   🔵 바꾼 까닭: 같은 ID 로 정정되는 공급기관(GH)은 분석 행이 하나뿐이고, 재확인·정정 몫은 analyzed_at·batch_label 을 덮지 않는다(analysis 「공고 상태 5종」)
--      — 정정 diff 를 다 반영해도 analyzed_at 이 정정 전이라 거짓으로 남았다(GH_930·931 · run 705·706 — attachment_reviewed_at 만 채움).
--      LH 는 정정본이 새 ID 라 새 분석 행(analyzed_at)으로 참이 된다(변화 없음).
--   🔵 같은 꼴 greatest(analyzed_at, attachment_reviewed_at) 을 attachment_change_pending · get_reanalysis_queue 「분석 뒤 첨부 변경」 · attachment_change_candidates 가 이미 쓴다.
--   ⚠️ attachment_reviewed_at 을 채우는 길(reverify 「첨부 변경」 · 「정정공고」)은 둘 다 바뀐 첨부를 대조·반영한 뒤 채운다 — 「내용 같음(sha)」이면 반영할 diff 가 없어
--      채우기만 한다(발송기 rsame 「정정 첨부 sha 모두 같음 → 정정본 분석 그대로」와 같은 판단) · #첨부 후보(acand)는 정정 몫(rcand)이 있는 공고를 빼므로 정정 전에 이 칸이 정정을 닫지 않는다.
--   대조(되돌리기 전용 · 2026-12-21 09:43 KST): is_revised 789행 — 참 215 → 217 · 바뀐 것 = GH_930 · GH_931(거짓 → 참) · 참 → 거짓 0.
-- 되돌리기: 이 파일 앞의 정의(git 이전 판 supabase/rpc/get_revision_analysis_done.sql)를 새 마이그레이션으로 다시 낸다.
-- zipfit:function get_revision_analysis_done(text) acl={postgres=X/postgres,service_role=X/postgres,anon=X/postgres,authenticated=X/postgres} secdef=true
-- zipfit:anon select get_revision_analysis_done('GH_930')
-- zipfit:anon select get_revision_analysis_done('2015122300020779')
-- zipfit:anon select get_revision_analysis_done('2015122300020783')

CREATE OR REPLACE FUNCTION public.get_revision_analysis_done(p_id text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  -- 정정본 분석 여부(2026-10-01) — 화면의 「정정 전 공고 기준」 배너 판정 재료. 정의는 마이그레이션 2026-10-01_05 머리 주석
  --   + 2026-12-21_02 머리 주석(정정 반영 시각 = greatest(analyzed_at, attachment_reviewed_at) — 같은 ID 정정(GH) · 재확인은 analyzed_at 을 덮지 않는다).
  select coalesce((
    select exists (
      select 1
        from public.get_announcement_group_ids(c.announcement_id) g
        join public.announcements m on m.announcement_id = g.announcement_id
        join public.announcement_analysis aa on aa.announcement_id = m.announcement_id
       where m.apply_end is not distinct from c.apply_end
         and (m.is_revised is true or m.announcement_date >= c.announcement_date)
         and public.analysis_status_done(aa.status, false)  -- 소급 제외: 머리 주석
         and greatest(aa.analyzed_at, aa.attachment_reviewed_at) >= coalesce(c.revised_at, c.announcement_date::timestamptz))
      from public.announcements c
     where c.announcement_id = p_id and c.is_revised is true), false)
$function$
;
