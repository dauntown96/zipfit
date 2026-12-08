CREATE OR REPLACE FUNCTION public.listing_analysis_done_ids()
 RETURNS TABLE(announcement_id text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- 🔵 2026-12-08(우편함 「코드·운영 — 12-08 넷째(목록 RPC 단독 · 원칙 29)」 ②) — 완료 계열 분석(analysis_status_done)이 있는 공고 id 만.
--   목록 RPC get_announcements_deduped 가 한 번(MATERIALIZED) 불러 칸 analysis_done 을 만든다. 분석 표는 anon·authenticated GRANT 0 이라
--   id 만 내는 SECURITY DEFINER 하나를 둔다(상태 글자 · pending_fields · 메모는 내지 않는다 — listing_pending_rechecks() 와 같은 판단).
  SELECT DISTINCT aa.announcement_id
  FROM public.announcement_analysis aa
  WHERE public.analysis_status_done(aa.status);
$function$
