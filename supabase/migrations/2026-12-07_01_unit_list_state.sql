-- 「세대 목록 상태」 칸 넷(2026-12-07 · 우편함 「코드·운영 — 「세대 목록 상태」 안 B DDL(unit_list_state · unit_fixed_at · 근거 policy id 둘) + 소급 …」 1 ·
--   설계 = 우편함 「코드·운영 — ① scripts/lh-notice-replay ② 「세대 목록 상태」 칸 설계안 …」 ② 안 B · claude.ai 채택).
--   unit_list_state text   — 이 공고의 세대(주택) 목록이 어떤 꼴인가. NULL = 미분석(분석 산물 없음).
--     listed      공개 — 원문에 세대 목록이 있고 들어옴(세대 행 > 0)
--     per_wave    추후 공개 — 다음 순위 대상주택은 공지로 따로 게시(일정 「대상주택게시」)
--     at_contract 계약 때 정해짐 — 공개 목록 없음 · 예비자 순번 · 계약 당일 동호 지정(정책 문장)
--     reference   참고 목록 있음 — 보유 주택 목록을 붙임으로(대상 목록 아님 · 정책 문장 「관리 중인 주택(붙임 참조)」)
--     none        해당 없음 — 집이 정해지지 않는 유형(전세임대 · 보증금 지원 「실주택을 공급하지 않고」)
--   unit_fixed_at text     — 집(동호)이 언제 정해지나. 공고(목록의 집 그대로) · 계약(계약 때 순번으로) · NULL(해당 없음·미분석).
--     「목록은 공개 · 집은 계약 때」 겹침(설계 셈 53 · 열린 6)을 unit_list_state 하나로 뭉개지 않으려고 따로 둔다(안 B).
--   unit_list_policy_id · unit_fixed_policy_id uuid — 그 값의 근거 정책 행(announcement_policies.id). 근거가 세대 행 수·유형·일정 행이면 NULL.
--     외래 키는 걸지 않는다 — 재분석이 정책 행을 지우고 다시 쓰는 길을 막지 않게(가리키는 행이 사라지면 운영 점검 몫 · 후속).
--   채우는 쪽: 분석 스킬(zipfit-notice-analysis v11.15 문장 — claude.ai) · 소급은 이 파일 뒤 데이터 쓰기 회차(관리 API · 분석 완료 계열만).
--   읽는 쪽(다음 표시층 회차): 상세 지도 칸 zfNoListKind 대체 — 목록 RPC(get_announcements_deduped)에는 넣지 않는다(반환형 그대로 · anon 한도 재측정 0).
--   칸 추가는 메타데이터만 바꾼다(기본값 없는 NULL 칸 — 표 다시 쓰기 0): 적용 전후 relfilenode 가 다르면 예외.
--   RLS·권한은 표 단위 그대로(announcements SELECT 정책 · 칸 단위 GRANT 없음 — 화면이 anon 으로 읽을 수 있다).
--   백업: 스키마 이름 대조는 새 이름만 더해져 통과(zipfit-backup scripts/schema_guard.py — 사라진 이름만 실패).
-- 되돌리기: alter table public.announcements drop column unit_list_state, drop column unit_list_policy_id, drop column unit_fixed_at, drop column unit_fixed_policy_id;
DO $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'announcements'
              and column_name in ('unit_list_state', 'unit_list_policy_id', 'unit_fixed_at', 'unit_fixed_policy_id')) then
    raise exception 'GUARD announcements.unit_list_* exists';
  end if;
end $$;

create temp table _ann_before on commit drop as
  select pg_relation_filenode('public.announcements'::regclass) fn, count(*) n from public.announcements;

alter table public.announcements
  add column unit_list_state text constraint announcements_unit_list_state_chk
    check (unit_list_state is null or unit_list_state in ('listed', 'per_wave', 'at_contract', 'reference', 'none')),
  add column unit_list_policy_id uuid,
  add column unit_fixed_at text constraint announcements_unit_fixed_at_chk
    check (unit_fixed_at is null or unit_fixed_at in ('공고', '계약')),
  add column unit_fixed_policy_id uuid;

comment on column public.announcements.unit_list_state is
  '세대 목록 상태 — listed 공개 · per_wave 추후 공개(차수 공지) · at_contract 계약 때 정해짐 · reference 참고 목록 있음 · none 해당 없음(전세임대·보증금 지원) · NULL 미분석 (2026-12-07 안 B)';
comment on column public.announcements.unit_list_policy_id is
  'unit_list_state 의 근거 정책 행 announcement_policies.id — 세대 행 수·유형·일정 행이 근거면 NULL (외래 키 없음)';
comment on column public.announcements.unit_fixed_at is
  '집(동호)이 정해지는 때 — 공고(목록의 집 그대로) · 계약(계약 때 순번으로) · NULL 해당 없음·미분석 (2026-12-07 안 B)';
comment on column public.announcements.unit_fixed_policy_id is
  'unit_fixed_at 의 근거 정책 행 announcement_policies.id — 세대 행 수가 근거면 NULL (외래 키 없음)';

DO $$ declare b record; begin
  select * into b from _ann_before;
  if pg_relation_filenode('public.announcements'::regclass) <> b.fn then
    raise exception 'GUARD announcements 표가 다시 쓰였다(relfilenode %→%)', b.fn, pg_relation_filenode('public.announcements'::regclass);
  end if;
  if (select count(*) from public.announcements) <> b.n then
    raise exception 'GUARD announcements 행 수가 바뀌었다';
  end if;
end $$;
