-- 정책 행 「서로 다른 값」 구조값 칸 value_conflict(2026-12-16 · 우편함 「1216 코드·운영 — DB: 정책 행에 「서로 다른 값」 구조값 칸 하나(value_conflict · nullable jsonb · ⚠️ 행만)」 ·
--   다운님 승인 2026-12-16 15:39 「안1 스키마 승인은 네 권장대로」 · 근거 = 분석 묶음 「원문 「서로 다른 값」 ⚠️ 행에 필드 키 + 두 값 남기기(새 공고부터 · 소급 없음)」 0장 안 1).
--   value_conflict jsonb = 원문이 같은 항목을 서로 다르게 적을 때 ⚠️ 정책 행에 남기는 구조값 —
--     {"v":1,"field":"<필드 키>","values":[{"text":"<원문 그대로>","src":"<출처>"},…]}
--     필드 키 목록은 CHECK 로 묶지 않는다(분석 스킬이 정한다 — 예 schedule:접수 · route:place · eligibility:income · unit:address · policy).
--   모양 CHECK = NULL 또는 (category 첫 글자 「⚠」 — plain_not_warning 과 같은 판정 · object · v 1 · field 비지 않은 글자 · values 배열 길이 ≥ 2 ·
--     원소마다 object 이고 text · src 가 비지 않은 글자). 원소 검사는 「조건 맞는 원소 수 = 배열 길이」로 센다(strict + silent jsonpath — 키가 없거나
--     원소가 object 가 아니면 필터가 거짓/알 수 없음이라 세지 않는다 → 수가 모자라 거절) · table_cells 와 같은 strict + silent.
--   기본값 · 트리거 · 색인 0. 기존 행은 모두 NULL(소급 0) — 분석 루틴의 INSERT(칸 목록 지정)는 그대로 돈다.
--   칸 추가는 메타데이터만 바꾼다(기본값 없는 NULL 칸 — 표 다시 쓰기 0): 적용 전후 relfilenode 가 다르면 예외 · 행 수·글 해시가 다르면 예외.
--   CHECK 시험 넷(⚠️ 올바른 꼴 들어감 · 값 하나 거절 · ⚠️ 아닌 행 거절 · text 빈 글자 거절)을 이 파일 안에서 하위 트랜잭션으로 돌리고 되돌린다(남는 쓰기 0).
--   RLS·권한은 표 단위 그대로(칸 단위 GRANT 없음 — anon · authenticated SELECT). 목록 RPC get_announcements_deduped 는 정책 표에서 category·content_raw 만 읽는다.
--   화면(index.html)의 정책 조회는 대부분 select= 로 칸을 적고, 상세 정책 칸 한 곳(select 없음 — 전 칸)만 이 칸을 NULL 로 더 받는다(화면 코드 변경 0).
--   백업: 스키마 이름 대조는 새 이름만 더해져 통과(zipfit-backup scripts/schema_guard.py — 사라진 이름만 실패).
-- 되돌리기: alter table public.announcement_policies drop column value_conflict;
set local lock_timeout = '5s';

DO $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'announcement_policies' and column_name = 'value_conflict') then
    raise exception 'GUARD announcement_policies.value_conflict exists';
  end if;
end $$;

create temp table _ap_before_vc on commit drop as
  select pg_relation_filenode('public.announcement_policies'::regclass) fn, count(*) n,
         md5(string_agg(id::text || '|' || announcement_id || '|' || coalesce(category, '') || '|' || coalesce(content_raw, '') || '|' || coalesce(seq::text, ''), E'\n' order by id)) h
  from public.announcement_policies;

alter table public.announcement_policies
  add column value_conflict jsonb constraint announcement_policies_value_conflict_shape check (
    value_conflict is null or (
      coalesce(left(category, 1), '') = U&'\26A0'
      and jsonb_typeof(value_conflict) = 'object'
      and coalesce(jsonb_path_exists(value_conflict, 'strict $ ? (@.v == 1 && @.field.type() == "string" && @.field != ""
            && @.values.type() == "array" && @.values.size() >= 2)', '{}', true), false)
      and coalesce(jsonb_array_length(jsonb_path_query_array(value_conflict, 'strict $.values[*] ? (@.type() == "object"
            && @.text.type() == "string" && @.text != "" && @.src.type() == "string" && @.src != "")', '{}', true))
          = jsonb_array_length(value_conflict -> 'values'), false)));

comment on column public.announcement_policies.value_conflict is
  '원문 「서로 다른 값」 구조값 — {"v":1,"field":"<필드 키>","values":[{"text":"<원문 그대로>","src":"<출처>"},…]} · ⚠️ 행만(category 첫 글자 ⚠) · values 2개 이상 · 필드 키는 분석 스킬이 정한다 · 새 공고부터(소급 없음) · 2026-12-16';

-- CHECK 시험 넷 — 하위 트랜잭션(예외 블록)에서 넣고 일부러 예외를 던져 되돌린다. 기대와 다르면 파일 전체 실패.
DO $$
declare
  v_aid text;
  v_res text := '';
  v_case record;
  v_out text;
begin
  select announcement_id into v_aid from public.announcement_policies where left(category, 1) = U&'\26A0' order by id limit 1;
  if v_aid is null then raise exception 'GUARD 시험할 ⚠️ 행 없음'; end if;
  for v_case in
    select * from (values
      (1, '⚠️ 시험', '{"v":1,"field":"schedule:접수","values":[{"text":"가","src":"p.1"},{"text":"나","src":"p.2"}]}'::jsonb, 'accepted'),
      (2, '⚠️ 시험', '{"v":1,"field":"schedule:접수","values":[{"text":"가","src":"p.1"}]}'::jsonb, 'rejected'),
      (3, '시험', '{"v":1,"field":"schedule:접수","values":[{"text":"가","src":"p.1"},{"text":"나","src":"p.2"}]}'::jsonb, 'rejected'),
      (4, '⚠️ 시험', '{"v":1,"field":"schedule:접수","values":[{"text":"","src":"p.1"},{"text":"나","src":"p.2"}]}'::jsonb, 'rejected')
    ) t(k, cat, vc, want)
  loop
    begin
      insert into public.announcement_policies (announcement_id, announcement_label, category, content_raw, source_file, value_conflict)
        values (v_aid, 'value_conflict 시험', v_case.cat, 'value_conflict 시험', 'value_conflict 시험', v_case.vc);
      raise exception 'ZF_VC_ROLLBACK';
    exception
      when check_violation then v_out := 'rejected';
      when raise_exception then
        if sqlerrm = 'ZF_VC_ROLLBACK' then v_out := 'accepted'; else raise; end if;
    end;
    v_res := v_res || format('%s=%s ', v_case.k, v_out);
    if v_out <> v_case.want then raise exception 'GUARD value_conflict CHECK 시험 % 기대 % 실제 %', v_case.k, v_case.want, v_out; end if;
  end loop;
  raise notice 'value_conflict CHECK 시험: %', v_res;
end $$;

DO $$
declare b record; a record;
begin
  select * into b from _ap_before_vc;
  select pg_relation_filenode('public.announcement_policies'::regclass) fn, count(*) n,
         md5(string_agg(id::text || '|' || announcement_id || '|' || coalesce(category, '') || '|' || coalesce(content_raw, '') || '|' || coalesce(seq::text, ''), E'\n' order by id)) h
    into a from public.announcement_policies;
  if a.fn is distinct from b.fn then raise exception 'GUARD 표 다시 쓰기(relfilenode % → %)', b.fn, a.fn; end if;
  if a.n <> b.n or a.h <> b.h then raise exception 'GUARD 행 바뀜(% → %)', b.n, a.n; end if;
  if exists (select 1 from public.announcement_policies where value_conflict is not null) then raise exception 'GUARD value_conflict 채운 행 있음'; end if;
end $$;
