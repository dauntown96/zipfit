CREATE OR REPLACE FUNCTION public.board_file_gate_done(p_log_id bigint, p_outcome text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- board_file_gate 가 남긴 행의 결과를 적는다(2026-12-09 · 우편함 「코드·운영 — 12-09 일곱째 묶음」 덧 할 일 0) — EF fetch-attachment 가 응답 직전에 부른다.
-- p_outcome = 'ok' 또는 실패 사유(upstream_403 · upstream_429 · html_response · conn_error … — lh_file_gate_done 과 같은 이름).
-- 차단 감지(문지기 대상 행만) — 그 호스트에서 결과가 적힌 최근 허락 3번이 모두 차단 꼴이면 그 자리에서 멈춘다(board_file_host_stop 한 행 · 기록 행 'block_stop').
--   단단한 꼴(upstream_403 · upstream_429 · html_response) 만이면 서로 다른 경로 둘 이상 · 무른 꼴(conn_error · aborted)이 섞이면 서로 다른 경로 셋.
--   🔴 다시 켜기는 사람(board_file_host_stop 행 지움). health-ops board_file_block 이 알린다.
declare
  v_host text; v_gated boolean; v_n int := 3; v_rows int; v_hard int; v_soft int; v_paths int; v_list text;
begin
  update public.board_file_fetch_log
     set outcome = left(coalesce(p_outcome, 'fail'), 60), outcome_at = now()
   where id = p_log_id and allowed and outcome is null
  returning host, gated into v_host, v_gated;
  if v_host is null or not coalesce(v_gated, false) then return; end if;
  if exists (select 1 from public.board_file_host_stop s where s.host = v_host) then return; end if;
  select count(*),
         count(*) filter (where x.outcome ~ '^(upstream_(403|429)|html_response)'),
         count(*) filter (where x.outcome !~ '^(upstream_(403|429)|html_response)' and x.outcome ~ '^(conn_error|aborted)'),
         count(distinct x.path),
         string_agg(x.outcome, ' · ' order by x.outcome_at desc)
    into v_rows, v_hard, v_soft, v_paths, v_list
    from (select l.outcome, l.path, l.outcome_at from public.board_file_fetch_log l
           where l.host = v_host and l.gated and l.allowed and l.outcome is not null
           order by l.outcome_at desc, l.id desc limit v_n) x;
  if v_rows = v_n and v_hard + v_soft = v_n
     and ((v_soft = 0 and v_paths >= 2) or (v_soft > 0 and v_paths >= v_n)) then
    insert into public.board_file_host_stop (host, reason)
    values (v_host, left('차단 감지 — 최근 ' || v_n || '번 연속(' || v_list || ') · 경로 ' || v_paths, 300))
    on conflict (host) do nothing;
    insert into public.board_file_fetch_log (host, path, purpose, gated, allowed, reason)
    values (v_host, null, 'block', true, false, left('block_stop — 최근 ' || v_n || '번 연속 · 경로 ' || v_paths || ' · ' || v_list || ' · 그 자리에서 멈춤(다시 켜기는 사람)', 300));
  end if;
end
$function$
