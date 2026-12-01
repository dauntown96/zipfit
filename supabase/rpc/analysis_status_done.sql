CREATE OR REPLACE FUNCTION public.analysis_status_done(p_status text, p_with_retro boolean DEFAULT true)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
AS $function$
-- 🔵 2026-12-01(우편함 「코드·운영 — 서른일곱째」 3 · 백로그 「완료 계열 상태 한 벌」) — 분석 상태가 「완료 계열」인가 한 곳.
--   완료 계열 = 완료 · 완료(보조 누락) · 완료(판정 대기) + p_with_retro 면 완료(소급). 보류(자료 대기) · 실패는 아니다
--   (announcement_analysis_status_check 값 여섯 — 2026-12-01). 새 「완료(…)」 값을 CHECK 에 더하는 회차는 여기 한 줄을 고친다.
--   SQL · IMMUTABLE · search_path 설정 없음 — 부르는 쿼리 안으로 인라인되어(aa.status IN (…) 과 같은 계획) 지표·발송기 속도가 바뀌지 않는다.
--   NULL 상태는 거짓(분석 행 없음 = 완료 아님 — 종전 IN (…) 과 같다).
  SELECT coalesce(p_status IN ('완료', '완료(보조 누락)', '완료(판정 대기)')
                  OR (p_with_retro AND p_status = '완료(소급)'), false)
$function$
