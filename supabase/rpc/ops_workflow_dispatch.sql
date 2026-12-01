CREATE OR REPLACE FUNCTION public.ops_workflow_dispatch(p_workflow text)
 RETURNS bigint
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- GitHub schedule 만 믿던 주간 워크플로를 pg_cron 에서 workflow_dispatch 로 부른다(2026-12-01 · 우편함 「코드·운영 — 서른아홉째」 1).
--   계기: 저장소 전체 schedule 이벤트가 11-30 16:03 UTC 뒤로 0 — dictionary-recheck 첫 예약(12-01 화 10:33 KST)이 안 돌았다(사전 8차 표 1).
--   ops_health_dispatch · ops_screen_dispatch 와 같은 길 — 토큰 Vault github_actions_dispatch_token(같은 토큰 · Actions 읽기·쓰기) · 값은 표·반환에 싣지 않는다.
--   🔴 허용 목록 밖 워크플로는 부르지 않는다(예외). 입력 trigger=pg_cron — 워크플로 머리 gate 가 「오늘(KST) 이미 돈 실행」이면 건너뛴다(GitHub schedule 은 예비).
--   요청 id 를 ops_dispatch_log(target = 워크플로 파일 이름)에 남긴다.
declare
  v_tok text; v_id bigint;
begin
  if p_workflow not in ('dictionary-recheck.yml', 'dict-gap.yml') then
    raise exception 'ops_workflow_dispatch: 허용 밖 워크플로 %', p_workflow;
  end if;
  perform public.ops_dispatch_log_fill();
  select decrypted_secret into v_tok from vault.decrypted_secrets where name = 'github_actions_dispatch_token';
  if coalesce(v_tok, '') = '' then
    raise exception 'Vault github_actions_dispatch_token 없음';
  end if;
  v_id := net.http_post(
    url := 'https://api.github.com/repos/dauntown96/zipfit/actions/workflows/' || p_workflow || '/dispatches',
    body := jsonb_build_object('ref', 'main', 'inputs', jsonb_build_object('trigger', 'pg_cron')),
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_tok, 'Accept', 'application/vnd.github+json',
                                  'X-GitHub-Api-Version', '2022-11-28', 'User-Agent', 'zipfit-pg-cron', 'Content-Type', 'application/json'),
    timeout_milliseconds := 30000);
  insert into public.ops_dispatch_log (target, net_request_id) values (p_workflow, v_id);
  return v_id;
end
$function$
