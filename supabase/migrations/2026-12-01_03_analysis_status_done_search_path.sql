-- zipfit:function analysis_status_done(text,boolean) acl={postgres=X/postgres,service_role=X/postgres} secdef=false
-- zipfit:anon select * from get_announcement_price_summary(array(select announcement_id from get_announcements_deduped()))
-- analysis_status_done search_path 고정(2026-12-01 · 우편함 「코드·운영 — 서른아홉째」 할 일 2 · 운영 점검 sec_advisor ⚠️
--   function_search_path_mutable_public_analysis_status_done). 몸은 글자 비교뿐(표·함수 참조 0)이라 search_path = '' 로 뜻이 같다.
--   권한·인자·반환 그대로(create or replace). 되돌리기: 이전 정의(이 PR 앞 커밋의 supabase/rpc/analysis_status_done.sql)로 create or replace.
CREATE OR REPLACE FUNCTION public.analysis_status_done(p_status text, p_with_retro boolean DEFAULT true)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO ''
AS $function$
-- 🔵 2026-12-01(우편함 「코드·운영 — 서른일곱째」 3 · 백로그 「완료 계열 상태 한 벌」) — 분석 상태가 「완료 계열」인가 한 곳.
--   완료 계열 = 완료 · 완료(보조 누락) · 완료(판정 대기) + p_with_retro 면 완료(소급). 보류(자료 대기) · 실패는 아니다
--   (announcement_analysis_status_check 값 여섯 — 2026-12-01). 새 「완료(…)」 값을 CHECK 에 더하는 회차는 여기 한 줄을 고친다.
--   SQL · IMMUTABLE · 🔵 2026-12-01(서른아홉째 2) search_path = ''(보안 진단 function_search_path_mutable — 표·함수를 부르지 않는 몸이라 뜻 변화 0).
--   설정이 붙어 인라인되지 않는다(행마다 함수 호출) — 그 값 차이는 PR check anon 줄(가격 요약)과 회신 지표 시간으로 잰다.
--   NULL 상태는 거짓(분석 행 없음 = 완료 아님 — 종전 IN (…) 과 같다).
  SELECT coalesce(p_status IN ('완료', '완료(보조 누락)', '완료(판정 대기)')
                  OR (p_with_retro AND p_status = '완료(소급)'), false)
$function$;
