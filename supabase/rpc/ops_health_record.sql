CREATE OR REPLACE FUNCTION public.ops_health_record(p_result jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- health-ops(.github/health/ops-check.mjs)가 점검 끝에 부른다(2026-10-06 · 우편함 「코드 — 1-B …」 6) — 점검 스크립트의 유일한 DB 쓰기.
-- p_result = {at, run_url, ref, checks:[{id, name, status, value}]} — status 가 warn·fail 인 항목만 ops_health_findings 에 1행씩 넣는다.
-- 🔵 2026-10-06(우편함 「코드 — 1-C …」 3) — 실행마다(통과 포함) ops_health_runs 에 요약 1행(통과·경고·실패·건너뜀 수 · 실패·경고 id · ref · run URL).
--   「발송(ops_dispatch_log)했는데 요약 없음 = 점검 불능(관리 API를 못 썼다)」이 SQL 로 잡힌다.
-- 🔵 2026-10-18(우편함 「코드·운영 — 게이트 재는 장치」 ①) — p_result.kind = 'ops'(기본 · health-ops) | 'screen'(health-screen · screen-check.mjs).
--   두 표의 kind 칸에 그대로 남긴다 — 운영 점검을 읽는 자리(상태판 · ops_gap)는 kind = 'ops' 만 본다 · 런칭 게이트 G1 화면은 kind = 'screen'.
-- 🔵 2026-10-20(우편함 「코드·운영 — 미착수 회차(사용량 소진) 조사 · 점검 불능 분리 …」 ⓓ) — 항목에 blind = true 가 붙으면(점검 불능 —
--   그 항목을 재지 못했다 · 화면·운영 「점검 실행」 runner 가 배포 기다림·관리 API 예외로 끊김 · list_user_fail 로그 조회 실패) ops_health_runs.blind 에 그 id 를 남긴다.
--   failed·warned·ok 는 종전 그대로(그 항목도 ❌·⚠️로 남는다 — 상태판·결과 파일과 같은 뜻) · 게이트 셈(docs/launch-gates.sql)이 blind 를 빼고 센다.
-- 🔵 2026-11-04(우편함 「코드·운영 — 점검 시험 실행(simulate) 표지 …」 1) — p_result.simulate(health-ops·health-screen 수동 입력 simulate 값 · 'none'·빈 값은 NULL)를
--   ops_health_runs.simulate 에 남긴다 — 시험 실행 표지. failed·warned·ok 는 종전 그대로(시험이 실패를 낸 것을 그대로 본다) ·
--   게이트 셈(docs/launch-gates.sql)과 상태판(ops_status_board — 마지막 운영 점검)이 simulate 있는 행을 뺀다.
-- 🔵 2026-12-02(우편함 「코드·운영 — 쉰한째」 1) — ℹ️(status 'info') 항목도 ops_health_findings 에 result 'info' 로 남긴다(claude.ai 가 SQL 로 ℹ️ 값을 다시 잰다).
--   reason = 「이름 — 값」(공백 한 칸으로 · 경고·실패 300자 · ℹ️ 1000자) · ℹ️ 행 보관 7일(실행 1회 약 35행 · 하루 약 50실행 — 경고·실패 30일과 따로).
--   findings 를 읽는 자리(상태판 · 런칭 게이트 · screen_stall)는 result in ('warn', 'fail') 만 센다.
-- 넣기 전에 30일 넘은 행을 두 표에서 지운다(보관 30일 — 별도 cron 없음 · ℹ️ 행은 7일). 넣은 경고·실패 행 수를 돌려준다(ℹ️ 행은 세지 않는다).
declare
  n int;
  v_at timestamptz := coalesce((p_result->>'at')::timestamptz, now());
  v_checks jsonb := coalesce(p_result->'checks', '[]'::jsonb);
  v_kind text := coalesce(nullif(p_result->>'kind', ''), 'ops');
begin
  if v_kind not in ('ops', 'screen') then
    raise exception 'ops_health_record: 모르는 kind %', v_kind;
  end if;
  delete from public.ops_health_findings where run_at < now() - interval '30 days';
  delete from public.ops_health_findings where result = 'info' and run_at < now() - interval '7 days';
  delete from public.ops_health_runs where run_at < now() - interval '30 days';
  insert into public.ops_health_findings (run_at, item, result, reason, run_url, kind)
  select v_at, c->>'id', c->>'status',
         left(regexp_replace(coalesce(c->>'name', '') || ' — ' || coalesce(c->>'value', ''), '\s+', ' ', 'g'), 300),
         p_result->>'run_url', v_kind
    from jsonb_array_elements(v_checks) c
   where c->>'status' in ('warn', 'fail');
  get diagnostics n = row_count;
  insert into public.ops_health_findings (run_at, item, result, reason, run_url, kind)
  select v_at, c->>'id', 'info',
         left(regexp_replace(coalesce(c->>'name', '') || ' — ' || coalesce(c->>'value', ''), '\s+', ' ', 'g'), 1000),
         p_result->>'run_url', v_kind
    from jsonb_array_elements(v_checks) c
   where c->>'status' = 'info';
  insert into public.ops_health_runs (run_at, ref, ok, n_pass, n_warn, n_fail, n_skip, failed, warned, run_url, kind, blind, simulate)
  select v_at, p_result->>'ref',
         count(*) filter (where c->>'status' = 'fail') = 0,
         count(*) filter (where c->>'status' = 'pass'), count(*) filter (where c->>'status' = 'warn'),
         count(*) filter (where c->>'status' = 'fail'), count(*) filter (where c->>'status' = 'skip'),
         coalesce(array_agg(c->>'id') filter (where c->>'status' = 'fail'), '{}'),
         coalesce(array_agg(c->>'id') filter (where c->>'status' = 'warn'), '{}'),
         p_result->>'run_url', v_kind,
         coalesce(array_agg(c->>'id') filter (where c->>'status' in ('warn', 'fail') and c->>'blind' = 'true'), '{}'),
         nullif(nullif(btrim(p_result->>'simulate'), ''), 'none')
    from jsonb_array_elements(v_checks) c;
  return n;
end
$function$
