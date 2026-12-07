-- zipfit:function unit_list_state_eval(text) acl={postgres=X/postgres,service_role=X/postgres} secdef=false
-- zipfit:function unit_list_state_fill(text[]) acl={postgres=X/postgres,service_role=X/postgres} secdef=false
-- zipfit:function zipfit_ops.unit_list_state_fill_pending() acl={postgres=X/postgres} secdef=false
-- 「세대 목록 상태」 자동 채움(2026-12-07 · 우편함 「코드·운영 — 세대 목록 상태 자동 채움: 기계 규칙 함수(소급 규칙 그대로) + 분석 완료 뒤 불리게(또는 매일 NULL 채움) + 근거 policy id 끊김 ℹ️」).
--   칸 넷(2026-12-07_01 · 안 B)을 소급 때 쓴 기계 규칙 그대로 채우는 장치 — 분석 스킬·루틴 글을 바꾸지 않고 돈다.
--   ① public.unit_list_state_eval(id) — 그 id 의 회차 사슬(get_announcement_round_chain_ids)로 값 넷을 셈만(쓰기 0).
--   ② public.unit_list_state_fill(ids) — ids 마다 ①을 부르고 사슬 id 전부에 쓴다. 사슬에 완료 계열 분석이 없으면 건너뜀 · 값이 이미 같으면 쓰지 않음(updated_at 흔들림 0).
--   ③ zipfit_ops.unit_list_state_fill_pending() — 대상(완료 계열 ∧ NULL · 지난 2일 안 분석·정책·세대·일정·공고 행·회차 링크가 생긴 공고 · 근거 id 끊김)을 골라 ②.
--   ④ pg_cron zipfit-unit-list-state-fill '43 14 * * *'(KST 23:43 — 하루 분석이 끝난 뒤 · 부하 줄 :20~:24·:50~:54 밖). 시크릿 없음 · 바깥 호출 0.
--   부르는 자리를 analysis_queue_finish(가)가 아니라 cron(나)으로 둔 까닭: 발송기 밖 분석(분석 묶음 세션 · 정정 · 재분석)은 finish 를 부르지 않는다 —
--   cron 은 길을 가리지 않고 「완료인데 NULL」·「바뀐 것」을 본다. 발송기 함수(잠금 · 다음 발송)를 건드리지 않는다.
-- 되돌리기: select cron.unschedule('zipfit-unit-list-state-fill');
--   drop function zipfit_ops.unit_list_state_fill_pending(), public.unit_list_state_fill(text[]), public.unit_list_state_eval(text);
DO $$ begin
  if exists (select 1 from cron.job where jobname = 'zipfit-unit-list-state-fill') then raise exception 'GUARD job exists'; end if;
end $$;

CREATE OR REPLACE FUNCTION public.unit_list_state_eval(p_id text)
 RETURNS TABLE(ids text[], analyzed boolean, ls text, lp uuid, fa text, fp uuid)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- 「세대 목록 상태」 기계 규칙(2026-12-07 · 소급 규칙 그대로 — 우편함 「… 안 B DDL … 소급」 회신 ②) — 셈만, 쓰기 0.
--   사슬 = get_announcement_round_chain_ids(p_id) · 사실은 사슬 전체에서 본다(세대 행 수 · 일정 「대상주택게시」 · 유형 · 정책 문장 셋).
--   analyzed = 사슬에 완료 계열 분석(analysis_status_done 소급 포함)이 있나 — 거짓이면 부르는 쪽이 쓰지 않는다.
--   ls(unit_list_state) 처음 걸리는 것: 전세임대(사슬 행 housing_type) → none · 「실주택을 공급하지 않고」 → none(그 행) ·
--     세대 행 > 0 ∧ 대상주택게시 → per_wave · 세대 행 > 0 → listed · 「관리 중인 주택(붙임」 → reference(그 행) ·
--     「주택은 계약체결 당일 정해」/「순번에 따라 희망하는 주택을 지정」 → at_contract(그 행) · 어느 것도 아니면 NULL.
--   fa(unit_fixed_at): ls 가 none·NULL 이면 NULL · 순번 문장 있으면 계약(그 행) · reference 면 NULL · 나머지 공고.
--   근거 행 = 그 문장이 든 정책 행 중 seq 앞(NULL 뒤) · id 순 첫 행 · ⚠️ 머리 분류 행은 뺀다.
with ch as (
  select array_agg(distinct c.announcement_id order by c.announcement_id) ids from public.get_announcement_round_chain_ids(p_id) c
),
pp as (
  select p.id, p.seq, p.content_raw c from ch join public.announcement_policies p on p.announcement_id = any(ch.ids) and p.category not like '⚠️%'
),
f as (
  select ch.ids,
    exists (select 1 from public.announcement_analysis a where a.announcement_id = any(ch.ids) and public.analysis_status_done(a.status, true)) ana,
    exists (select 1 from public.announcements a where a.announcement_id = any(ch.ids) and a.housing_type like '%전세임대%') jeonse,
    (select count(*) from public.housing_units h where h.announcement_id = any(ch.ids)) hu,
    exists (select 1 from public.announcement_schedule s where s.announcement_id = any(ch.ids) and s.stage = '대상주택게시') wave,
    (select pp.id from pp where pp.c ~ '관리\s*중인\s*주택\s*\(\s*붙임' order by pp.seq nulls last, pp.id limit 1) ref,
    (select pp.id from pp where pp.c ~ '실주택을\s*공급하지\s*않고' order by pp.seq nulls last, pp.id limit 1) dep,
    (select pp.id from pp where pp.c ~ '(주택은\s*계약체결\s*당일\s*정해|순번에\s*따라\s*희망하는\s*주택을\s*지정)' order by pp.seq nulls last, pp.id limit 1) seq
  from ch
),
v as (
  select f.*,
    case when f.jeonse or f.dep is not null then 'none'
         when f.hu > 0 and f.wave then 'per_wave'
         when f.hu > 0 then 'listed'
         when f.ref is not null then 'reference'
         when f.seq is not null then 'at_contract' end s
  from f
)
select v.ids, v.ana, v.s,
  case when v.jeonse then null when v.s = 'none' then v.dep when v.s = 'reference' then v.ref when v.s = 'at_contract' then v.seq end,
  case when v.s is null or v.s = 'none' then null when v.seq is not null then '계약' when v.s = 'reference' then null else '공고' end,
  case when v.s is null or v.s = 'none' then null when v.seq is not null then v.seq end
from v
$function$;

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
$function$;

CREATE OR REPLACE FUNCTION zipfit_ops.unit_list_state_fill_pending()
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- 「세대 목록 상태」 매일 채움(2026-12-07) — pg_cron zipfit-unit-list-state-fill(KST 23:43)이 부른다.
--   대상(최대 1,000 · 이름 순) = ① 자기 분석이 완료 계열인데 unit_list_state NULL ② 지난 2일 안에 분석(analyzed_at)·정책 행·세대 행·일정 행이 생긴 공고
--   (재분석·정정 — 하루 한 번이 한 번 빠져도 잡힌다) · 지난 2일 안에 생긴 공고 행·회차 링크 양끝(분석된 사슬에 새로 든 행 — 자기 분석 행이 없어 ①에 안 걸린다) ③ 근거 id(unit_list_policy_id · unit_fixed_policy_id)가 없는 정책 행을 가리키는 공고.
--   쓰기는 unit_list_state_fill 규칙 그대로(값이 같으면 0). 대상 0 이면 채움을 부르지 않는다.
declare ids text[]; n integer := 0;
begin
  ids := array(select distinct x from (
      select a.announcement_id x from public.announcement_analysis aa join public.announcements a using (announcement_id)
       where public.analysis_status_done(aa.status, true) and a.unit_list_state is null
      union
      select aa.announcement_id from public.announcement_analysis aa where aa.analyzed_at > now() - interval '2 days'
      union
      select p.announcement_id from public.announcement_policies p where p.created_at > now() - interval '2 days'
      union
      select h.announcement_id from public.housing_units h where h.created_at > now() - interval '2 days'
      union
      select s.announcement_id from public.announcement_schedule s where s.created_at > now() - interval '2 days'
      union
      select a.announcement_id from public.announcements a where a.created_at > now() - interval '2 days'
      union
      select unnest(array[l.earlier_announcement_id, l.later_announcement_id]) from public.announcement_round_links l where l.created_at > now() - interval '2 days'
      union
      select a.announcement_id from public.announcements a
       where (a.unit_list_policy_id is not null and not exists (select 1 from public.announcement_policies p where p.id = a.unit_list_policy_id))
          or (a.unit_fixed_policy_id is not null and not exists (select 1 from public.announcement_policies p where p.id = a.unit_fixed_policy_id))
    ) z where x is not null order by 1 limit 1000);
  if cardinality(ids) > 0 then
    n := public.unit_list_state_fill(ids);
  end if;
  return jsonb_build_object('targets', cardinality(ids), 'written', n);
end
$function$;

revoke all on function public.unit_list_state_eval(text) from public, anon, authenticated;
revoke all on function public.unit_list_state_fill(text[]) from public, anon, authenticated;
revoke all on function zipfit_ops.unit_list_state_fill_pending() from public, anon, authenticated, service_role;
grant execute on function public.unit_list_state_eval(text) to service_role;
grant execute on function public.unit_list_state_fill(text[]) to service_role;

comment on function public.unit_list_state_eval(text) is '세대 목록 상태 기계 규칙 — 사슬 값 넷 셈만(2026-12-07 · 소급 규칙 그대로)';
comment on function public.unit_list_state_fill(text[]) is '세대 목록 상태 채움 — 완료 계열 사슬만 · 값이 같으면 쓰지 않음 · 쓴 행 수(2026-12-07)';
comment on function zipfit_ops.unit_list_state_fill_pending() is '세대 목록 상태 매일 채움 대상 고르기 + 채움 — cron zipfit-unit-list-state-fill(2026-12-07)';

select cron.schedule('zipfit-unit-list-state-fill', '43 14 * * *', $cmd$select zipfit_ops.unit_list_state_fill_pending()$cmd$);
