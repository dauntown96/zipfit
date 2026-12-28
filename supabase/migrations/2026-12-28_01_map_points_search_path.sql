-- 지도 단지 점 함수의 search_path 고정 — 보안 권고 function_search_path_mutable(get_map_complex_points)
-- (우편함 「1228 코드·운영 3 — 운영 묶음 넷」 일 1 · 2026-12-28 코드·운영)
-- 지금: 2026-12-15_04 가 SET 없이 만들어 proconfig 가 비었다. public 함수 90개 중 82개가 쓰는 꼴(search_path = public, pg_temp)로 맞춘다.
-- 몸은 그대로다(표 이름에 이미 public. 이 붙어 있다). SECURITY INVOKER · ACL 도 그대로.
-- 되돌리기 시험(anon · 각 5번): 열린 공고 전체 8.0ms → 8.3ms · 공고 200건 18.3ms → 18.2ms · 결과 md5 같음.
-- SET 이 붙으면 SQL 함수 인라인이 풀려 맨 위 계획이 Function Scan 으로 바뀐다(체크 ⚠️ 표지) — 화면은 인자 하나로 전부 받아 시간 차이가 없었다.
-- 되돌리기: alter function public.get_map_complex_points(text[]) reset search_path; 를 새 마이그레이션으로(사본도 함께).
-- zipfit:function get_map_complex_points(text[]) acl={postgres=X/postgres,service_role=X/postgres,anon=X/postgres,authenticated=X/postgres} secdef=false
-- zipfit:anon select count(*) from get_map_complex_points(array(select announcement_id from housing_units where complex_id is not null group by 1 order by 1 desc limit 200))

set local lock_timeout = '5s';

alter function public.get_map_complex_points(text[]) set search_path = public, pg_temp;
