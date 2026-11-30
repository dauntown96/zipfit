-- 정책 행 원문 절 경로 칸 둘 section_path · depth(2026-11-30 · 우편함 「코드·운영 — 스물아홉째」 할 일 1 · 다운님 판정 10:54 「D3 안 (가)」 ·
--   백로그 「공고 분석 로드맵 — 국면 D」 4238aaa7e155813cafcb · 근거 의견 = 판 J 회신 ⑦ 1 · docs/detail-reading-1.md 4장).
--   section_path text  = 그 행이 선 원문 절 제목 경로 — 위층부터 원문 글자 그대로 「 › 」(U+203A 앞뒤 빈칸)로 잇는다(예 「4. 신청자격 › ■ 소득 및 자산보유 기준」) ·
--                        못 찾으면 NULL(추측 0). 구분 글자 근거: 2026-11-30 11:2x 정책 행 17,681 중 category·content_raw 에 「›」 0행 · 「>」 535 · 「/」 6,013행.
--   depth smallint     = 그 행이 선 원문 층(1 = 큰 절) · 1~9 또는 NULL.
--   기본값 · 트리거 · 색인 0(쓰는 화면이 아직 없음). 기존 행은 모두 NULL — 분석 루틴의 INSERT(칸 목록 지정)는 그대로 돈다.
--   RLS·권한은 표 단위 그대로(칸 단위 GRANT 없음) — 화면의 「select 없음」 조회(index.html 정책 목록)는 칸 둘(NULL)을 더 받을 뿐 렌더는 칸 이름으로 읽는다.
--   이 표를 통째로 읽는 뷰·함수 0(0장 1 — 뷰 policy_category_unmapped 는 category·announcement_id·created_at 만 · 함수 여섯은 칸을 골라 읽음).
--   백업: 재생산 불가 표(데이터 담음) — 스키마 이름 대조에 COLUMN 추가 두 줄.
-- 되돌리기: alter table public.announcement_policies drop column depth, drop column section_path;
DO $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'announcement_policies'
               and column_name in ('section_path', 'depth')) then
    raise exception 'GUARD announcement_policies.section_path/depth exists';
  end if;
end $$;

create temp table _ap_before on commit drop as
  select count(*) n, md5(string_agg(id::text || '|' || announcement_id || '|' || coalesce(category, '') || '|' || coalesce(content_raw, '') || '|' || coalesce(seq::text, ''), E'\n' order by id)) h
  from public.announcement_policies;

alter table public.announcement_policies
  add column section_path text,
  add column depth smallint constraint announcement_policies_depth_range check (depth between 1 and 9);

comment on column public.announcement_policies.section_path is
  '원문 절 제목 경로 — 위층부터 원문 글자 그대로 「 › 」로 잇는다 · 못 찾으면 NULL(추측 0) · 2026-11-30 스물아홉째(D3 안 가)';
comment on column public.announcement_policies.depth is
  '그 행이 선 원문 층(1 = 큰 절) · 1~9 또는 NULL · 2026-11-30 스물아홉째(D3 안 가)';

DO $$ declare b record; a record; nn bigint; begin
  select * into b from _ap_before;
  select count(*) n, md5(string_agg(id::text || '|' || announcement_id || '|' || coalesce(category, '') || '|' || coalesce(content_raw, '') || '|' || coalesce(seq::text, ''), E'\n' order by id)) h
    into a from public.announcement_policies;
  select count(*) into nn from public.announcement_policies where section_path is not null or depth is not null;
  if a.n <> b.n or a.h <> b.h or nn <> 0 then
    raise exception 'GUARD after: rows % → % · md5 % → % · non-null %', b.n, a.n, b.h, a.h, nn;
  end if;
end $$;
