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
