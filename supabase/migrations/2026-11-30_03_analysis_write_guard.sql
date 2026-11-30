-- zipfit:function analysis_write_guard(text[],bigint) acl={postgres=X/postgres,service_role=X/postgres} secdef=false
-- 대화 세션 분석 쓰기 앞 대기열 가드(2026-11-30 · 우편함 「코드·운영 — 스물아홉째」 할 일 2 · 백로그 4248aaa7e15581e48e77
--   「대화 세션이 대기열 sent·claimed 공고를 분석·반영할 수 있다」 — 2026-11-26 서림마을 run 521 claimed 00:29 UTC ↔ D1 산물 00:33:56 UTC).
-- 🔴 대화 세션(분석 묶음 · 운영 데이터 쓰기)은 분석 쓰기 트랜잭션(관리 API 요청 하나)의 맨 앞에서 부른다 — 예외면 그 트랜잭션이 통째로 롤백된다:
--     select public.analysis_write_guard(array['<쓸 공고 id>', …]);
--   쓸 공고(또는 그 공고와 같은 묶음 키 title_dedup_key 인 공고)가 대기열에서 sent·claimed(감지 루틴이 실었거나 잡은 몫)이면 예외.
-- 루틴은 자기 회차 번호를 넘긴다 — 그 회차가 실은·잡은 몫은 통과(다른 회차의 sent·claimed 는 막는다):
--     select public.analysis_write_guard(array[…], <run>);
-- 대기열에 없거나 done·dropped·ready 인 공고는 통과. 쓰기 0(읽기만) · 생존 가드 analysis_run_alive 와 따로다(그쪽은 회수된 회차를 막는다).
-- 되돌리기: drop function public.analysis_write_guard(text[], bigint);
create function public.analysis_write_guard(p_ids text[], p_run_id bigint default null)
 returns void
 language plpgsql
 set search_path to 'public', 'pg_temp'
as $function$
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
$function$;
revoke execute on function public.analysis_write_guard(text[], bigint) from public, anon, authenticated;
grant execute on function public.analysis_write_guard(text[], bigint) to service_role;
comment on function public.analysis_write_guard(text[], bigint) is
  '대화 세션 분석 쓰기 앞 대기열 가드 — 쓰기 트랜잭션 맨 앞에서 select public.analysis_write_guard(array[공고 id…]) · 그 공고(또는 같은 title_dedup_key)가 대기열 sent·claimed 면 예외(루틴 먼저) · 루틴은 둘째 인자에 자기 run 번호 · 2026-11-30 스물아홉째';
