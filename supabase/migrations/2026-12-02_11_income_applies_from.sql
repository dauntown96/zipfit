-- 소득 밑값 표 「적용 시작일」 칸(2026-12-02 · 우편함 「코드·운영 — 쉰셋째」 1).
--   median_income_monthly · urban_worker_monthly_income 에 applies_from date(nullable · 기본값 없음 — 표 다시 쓰기 0 · 메타데이터만).
--   뜻: 그 행을 화면·셈이 쓰기 시작해도 되는 날(KST). NULL = 원문에 시작일이 없다(종전 규칙 — 도시근로자 로더는 가장 큰 통계 연도).
--   채움: 기준 중위소득 = 보건복지부 고시 연도 1월 1일(고시 「○○년 기준」 = 그해 1월 1일부터 적용 · 화면 loadMedianIncome 「올해(KST) 이하」 규칙과 같은 날) ·
--         도시근로자 = NULL(통계 연도 → 적용 시작일을 정할 원문이 없다 — 우편함 「코드·운영 — 스물넷째」 0장 3 · 원문에 없는 날을 만들지 않는다).
--   되돌리기: alter table … drop column applies_from(두 표).

alter table public.median_income_monthly add column if not exists applies_from date;
alter table public.urban_worker_monthly_income add column if not exists applies_from date;
comment on column public.median_income_monthly.applies_from is '적용 시작일(KST) — 고시 「○○년 기준」 = 그해 1월 1일 · 2026-12-02 쉰셋째';
comment on column public.urban_worker_monthly_income.applies_from is '적용 시작일(KST) — NULL = 원문에 시작일 없음(통계 연도만) · 2026-12-02 쉰셋째';

update public.median_income_monthly set applies_from = make_date(standard_year, 1, 1) where applies_from is null;

-- 시험(되돌리기 없이 읽기만): 중위소득 행 전부 applies_from = 그해 1월 1일 · 도시근로자 행 전부 NULL.
DO $$
declare a int; b int; c int; d int; begin
  select count(*), count(*) filter (where applies_from = make_date(standard_year, 1, 1)) into a, b from public.median_income_monthly;
  select count(*), count(*) filter (where applies_from is null) into c, d from public.urban_worker_monthly_income;
  if a = 0 or a <> b or c <> d then
    raise exception 'GUARD 쉰셋째 1 — 중위 % 중 1월 1일 % · 도시근로자 % 중 NULL %', a, b, c, d;
  end if;
  raise notice '쉰셋째 1 통과 — 중위 % 행 1월 1일 · 도시근로자 % 행 NULL', a, c;
end $$;
