CREATE OR REPLACE FUNCTION public.analysis_write_guard(p_ids text[], p_run_id bigint DEFAULT NULL::bigint)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_hit text;
begin
  if p_ids is null or cardinality(p_ids) = 0 then
    raise exception 'GUARD analysis_write_guard: 공고 id 가 비었다';
  end if;
  select string_agg(q.announcement_id || ' ' || q.state || ' run ' || coalesce(q.run_id::text, '?'), ' · ' order by q.announcement_id)
    into v_hit
    from public.analysis_dispatch_queue q
   where q.state in ('sent', 'claimed')
     and (p_run_id is null or q.run_id is distinct from p_run_id)
     and (q.announcement_id = any(p_ids)
          or exists (select 1 from public.announcements qa join public.announcements ta on ta.title_dedup_key = qa.title_dedup_key
                      where qa.announcement_id = q.announcement_id and ta.announcement_id = any(p_ids) and qa.title_dedup_key is not null));
  if v_hit is not null then
    raise exception 'GUARD 대기열 몫과 겹침 — 감지 루틴이 실었거나 잡은 공고다(루틴 먼저): %', v_hit;
  end if;
end
$function$
