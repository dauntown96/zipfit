CREATE OR REPLACE FUNCTION public.unit_list_state_fill(p_ids text[])
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- 「세대 목록 상태」 채움(2026-12-07) — ids 마다 unit_list_state_eval 을 부르고 그 사슬 id 전부에 값 넷을 쓴다. 쓴 행 수를 돌려준다.
--   사슬에 완료 계열 분석이 없으면 건너뛴다(미분석은 NULL 그대로) · 규칙에 안 걸리면 NULL 넷을 쓴다 · 값이 이미 같으면 쓰지 않는다(updated_at 흔들림 0).
--   같은 사슬은 한 번만 센다(먼저 나온 id 의 사슬에 든 id 는 건너뜀). revised_at 칸은 건드리지 않는다(원칙 10 · set_revised_at 은 is_revised 변화에만).
declare
  v_seen text[] := '{}';
  v_id text;
  r record;
  n integer := 0;
  k integer;
begin
  foreach v_id in array coalesce(p_ids, '{}'::text[]) loop
    continue when v_id is null or v_id = any(v_seen);
    select * into r from public.unit_list_state_eval(v_id);
    v_seen := v_seen || coalesce(r.ids, array[v_id]);
    continue when not coalesce(r.analyzed, false) or r.ids is null;
    update public.announcements a
       set unit_list_state = r.ls, unit_list_policy_id = r.lp, unit_fixed_at = r.fa, unit_fixed_policy_id = r.fp
     where a.announcement_id = any(r.ids)
       and (a.unit_list_state, a.unit_list_policy_id, a.unit_fixed_at, a.unit_fixed_policy_id)
           is distinct from (r.ls, r.lp, r.fa, r.fp);
    get diagnostics k = row_count;
    n := n + k;
  end loop;
  return n;
end
$function$
