CREATE OR REPLACE FUNCTION zipfit_ops.unit_list_state_fill_pending()
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- 「세대 목록 상태」 매시 채움(2026-12-07) — pg_cron zipfit-unit-list-state-fill(매시 43분 · 2026-12-07_03 에서 매일 KST 23:43 → 매시)이 부른다.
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
$function$
