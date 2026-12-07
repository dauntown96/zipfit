-- zipfit:function unit_list_state_eval(text) acl={postgres=X/postgres,service_role=X/postgres} secdef=false
-- 「세대 목록 상태」 규칙 한 줄(2026-12-07 · 우편함 「코드·운영 — ① 세대 목록 상태 규칙: 「무작위 추첨으로 선정된 동·호」면 unit_fixed_at NULL …」 1).
--   순번 근거 문장(unit_fixed_policy_id)에 「당첨자는 무작위 추첨으로 선정된 동·호의 주택을 계약체결」이 있으면 동·호는 계약 날 고르는 것이 아니다
--   → unit_fixed_at · unit_fixed_policy_id = NULL. unit_list_state · unit_list_policy_id 는 그대로. 다른 규칙은 한 글자도 다르지 않다.
--   값 채움은 병합 뒤 관리 API 데이터 쓰기 public.unit_list_state_fill(그 67행의 id) — 매시 cron 은 「바뀐 행」만 보므로 이 규칙 변경을 스스로 잡지 않는다.
-- 되돌리기: 2026-12-07_02 의 unit_list_state_eval 정의로 CREATE OR REPLACE(새 마이그레이션) 뒤 같은 id 로 fill.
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
--   2026-12-07(우편함 「코드·운영 — ① 세대 목록 상태 규칙: 「무작위 추첨으로 선정된 동·호」…」 1): 순번 근거 행에 「무작위 추첨으로 선정된 동·호」가 있으면
--     fa · fp = NULL(동·호는 계약 때 고르는 것이 아니라 추첨으로 정해진다 — 언제 정해지는지 원문이 말하지 않는다) · ls · lp 는 그대로.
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
g as (
  select f.*, coalesce((select pp.c ~ '무작위\s*추첨으로\s*선정된\s*동\s*[·ㆍ.,]?\s*호' from pp where pp.id = f.seq), false) rnd from f
),
v as (
  select f.*,
    case when f.jeonse or f.dep is not null then 'none'
         when f.hu > 0 and f.wave then 'per_wave'
         when f.hu > 0 then 'listed'
         when f.ref is not null then 'reference'
         when f.seq is not null then 'at_contract' end s
  from g f
)
select v.ids, v.ana, v.s,
  case when v.jeonse then null when v.s = 'none' then v.dep when v.s = 'reference' then v.ref when v.s = 'at_contract' then v.seq end,
  case when v.s is null or v.s = 'none' then null when v.seq is not null and v.rnd then null when v.seq is not null then '계약' when v.s = 'reference' then null else '공고' end,
  case when v.s is null or v.s = 'none' then null when v.seq is not null and v.rnd then null when v.seq is not null then v.seq end
from v
$function$;

comment on function public.unit_list_state_eval(text) is '세대 목록 상태 기계 규칙 — 사슬 값 넷 셈만(2026-12-07 · 소급 규칙 그대로 · 같은 날 무작위 동·호 추첨이면 unit_fixed_at NULL)';
