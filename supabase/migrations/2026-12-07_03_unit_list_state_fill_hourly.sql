-- zipfit:function zipfit_ops.unit_list_state_fill_pending() acl={postgres=X/postgres} secdef=false
-- 「세대 목록 상태」 채움 매시 + 칸 주석 「사슬 값」(2026-12-07 · 우편함 「코드·운영 — 12월 재편 전 성능·전송량 기준선 1회 … + 세대 목록 상태 채움 매시 + 칸 주석 「사슬 값」 확인」 3·4 ·
--   「자동 채움」 회신 ⑦ 1 채택 — 새 분석이 그날 23:43 까지 NULL 로 남던 것을 한 시간 안으로).
--   ① cron zipfit-unit-list-state-fill '43 14 * * *'(매일 KST 23:43) → '43 * * * *'(매시 43분 — 부하 줄 :20~:24 · :50~:54 밖) · 대상 고르기·채움은 그대로(한 번 ≈ 수 초 · 값이 같으면 쓰기 0).
--   ② 함수 머리 주석의 「매일」 → 「매시」(몸 바뀜 0 · 사본 같이) · 함수 설명 같이.
--   ③ announcements.unit_list_state 칸 주석에 「사슬 값」 — 값은 회차 사슬(get_announcement_round_chain_ids) 단위로 사슬 id 모두에 같다 · 세대 행은 원문 ID 에만 있어
--      listed 인 구성원 id 의 자기 세대 행이 0일 수 있다(2026-12-07 실측 listed 2,169행 중 1,643행). 표시층은 「listed 인데 세대 0」을 모순으로 읽지 않는다.
-- 되돌리기: select cron.alter_job((select jobid from cron.job where jobname = 'zipfit-unit-list-state-fill'), schedule := '43 14 * * *'); (주석은 되돌리지 않아도 뜻이 같다)
DO $$ begin
  if not exists (select 1 from cron.job where jobname = 'zipfit-unit-list-state-fill' and schedule = '43 14 * * *' and active) then
    raise exception 'GUARD zipfit-unit-list-state-fill missing or schedule already changed';
  end if;
end $$;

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
$function$;

comment on function zipfit_ops.unit_list_state_fill_pending() is '세대 목록 상태 매시 채움 대상 고르기 + 채움 — cron zipfit-unit-list-state-fill 매시 43분(2026-12-07)';

comment on column public.announcements.unit_list_state is
  '세대 목록 상태 — listed 공개 · per_wave 추후 공개(차수 공지) · at_contract 계약 때 정해짐 · reference 참고 목록 있음 · none 해당 없음(전세임대·보증금 지원) · NULL 미분석 (2026-12-07 안 B) · 사슬 값: 회차 사슬(get_announcement_round_chain_ids) id 모두에 같은 값 — 세대 행은 원문 ID 에만 있어 listed 인 id 의 자기 세대 행이 0일 수 있다(채움 unit_list_state_fill · 매시 43분)';

select cron.alter_job((select jobid from cron.job where jobname = 'zipfit-unit-list-state-fill'), schedule := '43 * * * *');
