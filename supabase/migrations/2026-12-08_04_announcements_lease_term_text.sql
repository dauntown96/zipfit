-- LH 상세 「임대기간」 원문 칸(2026-12-08 · 우편함 「코드·운영 — 12-08 다섯째」 덧 ⑥).
--   lease_term_text text — LH 상세 API(공고상세조회) dsEtcInfo 첫 원소의 LSTR_CTS 를 앞뒤 공백만 걷어 그대로. NULL = 상세에 칸 없음·빈 값·아직 상세 안 받음.
--   채우는 쪽: collect-announcements(다음 PR — 이 칸이 먼저 있어야 상세 upsert 가 실패하지 않는다 · 함수가 먼저 배포되면 상세 행 쓰기 전부 실패).
--   읽는 쪽: 아직 없음(목록 RPC get_announcements_deduped 반환형 그대로 · anon 한도 재측정 0).
--   칸 추가는 메타데이터만 바꾼다(기본값 없는 NULL 칸 — 표 다시 쓰기 0): 적용 전후 relfilenode 가 다르면 예외.
--   RLS·권한은 표 단위 그대로. 백업 스키마 이름 대조는 새 이름만 더해져 통과.
-- 되돌리기: alter table public.announcements drop column lease_term_text;
DO $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'announcements'
              and column_name = 'lease_term_text') then
    raise exception 'GUARD announcements.lease_term_text exists';
  end if;
end $$;

create temp table _ann_before_lt on commit drop as
  select pg_relation_filenode('public.announcements'::regclass) fn, count(*) n from public.announcements;

alter table public.announcements add column lease_term_text text;

comment on column public.announcements.lease_term_text is
  'LH 상세 dsEtcInfo[0].LSTR_CTS(임대기간) 원문 — 앞뒤 공백만 걷음 · collect-announcements 가 상세를 받을 때마다 덮어씀 · NULL 칸 없음 (2026-12-08)';

DO $$ declare b record; a_fn oid; a_n bigint; begin
  select * into b from _ann_before_lt;
  select pg_relation_filenode('public.announcements'::regclass), count(*) into a_fn, a_n from public.announcements;
  if a_fn <> b.fn then raise exception 'GUARD announcements rewritten (filenode % -> %)', b.fn, a_fn; end if;
  if a_n <> b.n then raise exception 'GUARD announcements row count % -> %', b.n, a_n; end if;
end $$;
