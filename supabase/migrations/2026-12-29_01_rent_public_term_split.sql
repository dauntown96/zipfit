-- zipfit:function zipfit_ops.rent_public_term_type(text, text) acl={postgres=X/postgres} secdef=false
-- zipfit:function zipfit_ops.rent_sqm_quartiles_refresh() acl={postgres=X/postgres} secdef=false
-- zipfit:anon select * from get_rent_per_sqm_quartiles()
-- ㎡당 월세 비교 — 50년 공공임대를 6·10년과 가른다(2026-12-29 · 우편함 「1229 코드·운영 4」 일 2 · 다운님 승인 2026-12-29 14:08 안 「가」).
--   ① 새 함수 zipfit_ops.rent_public_term_type(표준 유형, 제목) ② 채움 함수가 옛 묶음 「공공임대(6·10·50년)」에 더해 「공공임대(50년)」·「공공임대(6·10년)」 행을 쓴다 ③ 한 번 채움.
--   옛 묶음 행을 남기므로 지금 화면은 그대로다. 표 모양·읽기 함수·다른 유형 행은 안 바뀐다.
-- 되돌리기: 채움 함수를 이 PR 앞 커밋의 사본으로 되돌리고 drop function zipfit_ops.rent_public_term_type(text, text); 뒤 select zipfit_ops.rent_sqm_quartiles_refresh();
CREATE OR REPLACE FUNCTION zipfit_ops.rent_public_term_type(p_std text, p_title text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
-- 🔵 2026-12-29(우편함 「1229 코드·운영 4」 일 2 · 다운님 승인 2026-12-29 14:08) — ㎡당 월세를 견줄 때 공공임대를 제목의 연수로 가른다.
--   「공공임대(6·10·50년)」만: 제목에 50년만 있으면 「공공임대(50년)」 · 6년/10년만 있으면 「공공임대(6·10년)」 · 둘 다 있거나 없으면 NULL(견주지 않음). 그 밖 유형도 NULL.
--   연수 앞이 숫자면 세지 않는다(「2010년」의 10년). 화면 index.html zfRentPublicTerm 과 같은 규칙 — 바꾸면 둘 다(scripts/rent-public-term.test.mjs 가 견준다).
  select case
    when p_std is distinct from '공공임대(6·10·50년)' then null
    when p_title ~ '(^|[^0-9])50\s*년' and p_title !~ '(^|[^0-9])(6|10)\s*년' then '공공임대(50년)'
    when p_title ~ '(^|[^0-9])(6|10)\s*년' and p_title !~ '(^|[^0-9])50\s*년' then '공공임대(6·10년)'
  end;
$function$;
revoke all on function zipfit_ops.rent_public_term_type(text, text) from public, anon, authenticated, service_role;
CREATE OR REPLACE FUNCTION zipfit_ops.rent_sqm_quartiles_refresh()
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- 🔵 2026-11-25(우편함 「코드·운영 — 스무째: ㎡당 월세 시·도×유형 사분위 RPC」 · 다운님 판정 2026-11-25 「스냅숏 표 + 30분 cron」) —
--   ㎡당 월세 비교 표본을 시·도 × 표준 유형(영구임대 나군은 나군끼리)마다 사분위로 셈해 zipfit_ops.rent_sqm_quartiles 를 통째로 갈아 끼운다.
--   cron zipfit-rent-sqm-quartiles 가 30분마다(매 시 19·49분) 부른다. 쓴 행 수를 돌려준다.
--   🔴 그 자리에서 셈하지 않는 까닭 — 목록 함수 360ms + 가격 요약(1,003건) 864ms ≈ 1.25초(2026-11-25 실측)를 화면이 열릴 때마다 더 쓰게 된다.
--   표본(공고 하나 = 목록 대표 하나 · 같은 공고 두 번 세지 않음):
--     대표 = get_announcements_deduped() 행 · 마감(apply_end)이 오늘(KST) − 365일 안 · 취소공고(제목 키 머리 「[취소공고]」 — 화면 zfIsCancelRow) 뺌.
--     열림 = 마감 ≥ 오늘(KST) ∧ 제목에 「조기…마감」 없음(G2 식 — 화면 isHiddenAsClosed 의 근사 · 경로 창·LH 상태 판정은 화면에만 있다).
--     닫힘 = 그 밖 ∧ 같은 회차 분석 완료(가격 요약 analysis_done — 완료 계열 · 같은 apply_end 구성원).
--   값 = get_announcement_price_summary() 의 rent_per_sqm_med(이번 회차 round_state 'current' 만 — 화면 zfLoadRentStats 와 같은 거름) · 정의를 다시 짜지 않는다.
--   유형 = housing_type_map(announcements · source · housing_type) std_type, 없으면 원값(화면 zfRentTypeKey) · basis = rent_basis('na' = 영구임대 나군).
--   🔵 2026-12-29(우편함 「1229 코드·운영 4」 일 2) — 「공공임대(6·10·50년)」은 제목의 연수로 「공공임대(50년)」·「공공임대(6·10년)」 묶음을 더 센다(zipfit_ops.rent_public_term_type).
--      옛 묶음 행은 그대로 둔다 — 새 키를 읽는 화면이 나가기 전의 화면이 읽는다. 제목으로 못 가르는 공고는 새 묶음 어디에도 넣지 않는다.
--   시·도 = 대표 sido_nm 첫 마디의 옛 이름을 지금 이름으로(화면 ZF_SIDO_ALIASES · zfCanonSido 거울 — 그 표를 바꾸면 여기도) · NULL 행 = 전국(유형 전체).
--   사분위 = percentile_cont(선형 보간 — 화면 zfQuantile 과 같은 식) · 표본 문턱(5곳)은 화면이 n 으로 건다.
declare
  v_n integer;
begin
  delete from zipfit_ops.rent_sqm_quartiles;
  with d as (select (now() at time zone 'Asia/Seoul')::date as today),
  l as (
    select x.announcement_id, x.source, x.housing_type, x.sido_nm, x.title,
           (x.apply_end >= d.today and x.title not like '%조기%마감%') as is_open
    from public.get_announcements_deduped() x, d
    where x.apply_end >= d.today - 365
      and public.announcement_dedup_key(x.title) not like '[취소공고]%'
  ),
  s as (
    select * from public.get_announcement_price_summary((select array_agg(l.announcement_id) from l))
  ),
  v as (
    select coalesce(m.std_type, nullif(l.housing_type, '')) as type_std,
           case when s.rent_basis = 'perm' then 'na' else s.rent_basis end as basis,   -- 🔵 2026-11-25(스물여섯째 덧 1) — 영구 ②③('perm' — 나군 글자 없는 영구)도 영구 na 묶음에
           nullif(array_to_string(case
             when t.a[1] in ('광주광역시', '전라남도') then array['전남광주통합특별시'] || t.a[2:]
             when t.a[1] = '강원도' then array['강원특별자치도'] || t.a[2:]
             when t.a[1] = '전라북도' then array['전북특별자치도'] || t.a[2:]
             else t.a end, ' '), '') as sido,
           l.is_open, l.title,
           s.rent_per_sqm_med::numeric as val
    from l
    join s on s.announcement_id = l.announcement_id
    left join public.housing_type_map m
      on m.source_table = 'announcements' and m.source = l.source and m.housing_type = l.housing_type
    cross join lateral (select regexp_split_to_array(btrim(coalesce(l.sido_nm, '')), '\s+') as a) t
    where s.round_state = 'current' and s.rent_per_sqm_med is not null and (l.is_open or s.analysis_done)
  )
  insert into zipfit_ops.rent_sqm_quartiles (housing_type_std, basis, sido_nm, n, n_open, n_closed, q1, med, q3)
  select k.type_std, v.basis, v.sido,
         count(*), count(*) filter (where v.is_open), count(*) filter (where not v.is_open),
         percentile_cont(0.25) within group (order by v.val),
         percentile_cont(0.5) within group (order by v.val),
         percentile_cont(0.75) within group (order by v.val)
  from v
  cross join lateral (values (v.type_std), (zipfit_ops.rent_public_term_type(v.type_std, v.title))) k(type_std)
  where k.type_std is not null
  group by grouping sets ((k.type_std, v.basis, v.sido), (k.type_std, v.basis));
  get diagnostics v_n = row_count;
  return v_n;
end
$function$;
select zipfit_ops.rent_sqm_quartiles_refresh();
