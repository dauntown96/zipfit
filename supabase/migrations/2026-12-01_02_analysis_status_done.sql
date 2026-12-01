-- zipfit:function analysis_status_done(text,boolean) acl={postgres=X/postgres,service_role=X/postgres} secdef=false
-- zipfit:function get_revision_analysis_done(text) acl={postgres=X/postgres,service_role=X/postgres,anon=X/postgres,authenticated=X/postgres} secdef=true
-- zipfit:function revision_same_attachments(text) acl={postgres=X/postgres,service_role=X/postgres} secdef=false
-- zipfit:function zipfit_ops.metric_open_by_source() acl={postgres=X/postgres} secdef=false
-- zipfit:function zipfit_ops.metric_analysis_rate() acl={postgres=X/postgres} secdef=false
-- zipfit:function zipfit_ops.metric_coverage_14d() acl={postgres=X/postgres} secdef=false
-- zipfit:function get_announcement_price_summary(text[]) acl={postgres=X/postgres,service_role=X/postgres,anon=X/postgres,authenticated=X/postgres} secdef=true
-- zipfit:function analysis_dispatch_tick(boolean) acl={postgres=X/postgres,service_role=X/postgres} secdef=false
-- zipfit:function attachment_change_candidates() acl={postgres=X/postgres,service_role=X/postgres} secdef=false
-- zipfit:function get_reanalysis_queue() acl={postgres=X/postgres,service_role=X/postgres} secdef=false
-- zipfit:anon select * from get_announcement_price_summary(array(select announcement_id from get_announcements_deduped()))
-- 완료 계열 상태 한 벌(2026-12-01 · 우편함 「코드·운영 — 서른일곱째」 할 일 3 · 백로그 「완료 계열 상태 목록이 여러 곳에 박혀 있다」).
--   ① public.analysis_status_done(status, with_retro default true) — 완료 · 완료(보조 누락) · 완료(판정 대기) (+ 완료(소급)). SQL · IMMUTABLE · 인라인된다.
--   ② 박힌 자리 9 함수(13곳 중 함수 안 11 — 나머지는 ops-check.mjs SQL 글자)를 그 함수로 — 값 목록 그대로라 동작 변화 0(전후 분석률·발송 후보 수 같음을 회신에 잰다).
--      소급 제외 두 자리(get_revision_analysis_done · revision_same_attachments)는 with_retro = false.
--   권한: 새 함수는 PUBLIC·anon·authenticated 닫고 service_role 만(부르는 쪽은 postgres 소유 SECURITY DEFINER 이거나 postgres·service_role 호출).
-- 되돌리기: 아홉 함수를 이전 정의(이 PR 앞 커밋의 supabase/rpc 사본)로 create or replace 뒤 drop function public.analysis_status_done(text, boolean).
CREATE OR REPLACE FUNCTION public.analysis_status_done(p_status text, p_with_retro boolean DEFAULT true)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
AS $function$
-- 🔵 2026-12-01(우편함 「코드·운영 — 서른일곱째」 3 · 백로그 「완료 계열 상태 한 벌」) — 분석 상태가 「완료 계열」인가 한 곳.
--   완료 계열 = 완료 · 완료(보조 누락) · 완료(판정 대기) + p_with_retro 면 완료(소급). 보류(자료 대기) · 실패는 아니다
--   (announcement_analysis_status_check 값 여섯 — 2026-12-01). 새 「완료(…)」 값을 CHECK 에 더하는 회차는 여기 한 줄을 고친다.
--   SQL · IMMUTABLE · search_path 설정 없음 — 부르는 쿼리 안으로 인라인되어(aa.status IN (…) 과 같은 계획) 지표·발송기 속도가 바뀌지 않는다.
--   NULL 상태는 거짓(분석 행 없음 = 완료 아님 — 종전 IN (…) 과 같다).
  SELECT coalesce(p_status IN ('완료', '완료(보조 누락)', '완료(판정 대기)')
                  OR (p_with_retro AND p_status = '완료(소급)'), false)
$function$;
revoke execute on function public.analysis_status_done(text, boolean) from public, anon, authenticated;
grant execute on function public.analysis_status_done(text, boolean) to service_role;
comment on function public.analysis_status_done(text, boolean) is '분석 상태가 완료 계열인가(완료 · 완료(보조 누락) · 완료(판정 대기) + p_with_retro 면 완료(소급)) — 2026-12-01 한 벌';

CREATE OR REPLACE FUNCTION public.get_revision_analysis_done(p_id text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  -- 정정본 분석 여부(2026-10-01) — 화면의 「정정 전 공고 기준」 배너 판정 재료. 정의는 마이그레이션 2026-10-01_05 머리 주석.
  select coalesce((
    select exists (
      select 1
        from public.get_announcement_group_ids(c.announcement_id) g
        join public.announcements m on m.announcement_id = g.announcement_id
        join public.announcement_analysis aa on aa.announcement_id = m.announcement_id
       where m.apply_end is not distinct from c.apply_end
         and (m.is_revised is true or m.announcement_date >= c.announcement_date)
         and public.analysis_status_done(aa.status, false)  -- 소급 제외: 머리 주석
         and aa.analyzed_at >= coalesce(c.revised_at, c.announcement_date::timestamptz))
      from public.announcements c
     where c.announcement_id = p_id and c.is_revised is true), false)
$function$;

CREATE OR REPLACE FUNCTION public.revision_same_attachments(p_rev text)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- 정정본 첨부가 원공고 첨부와 내용이 모두 같은가(2026-11-30 · 우편함 「코드·운영 — 서른째」 3 · 발송기 rsame 가 부른다) — 같으면 원공고 id · 아니면 NULL.
--   원공고 = 같은 묶음(get_announcement_group_ids)의 다른 구성원 중 완료 계열 분석(소급 밖)이 있는 가장 최근 분석 하나.
--   같음 = 두 쪽 첨부 목록(attachment_urls 의 fileid)이 모두 attachment_content_sha 에 sha 가 있고 · 파일 수가 같고 · sha 집합이 같다.
--   fileid 가 없는 첨부(LH 밖 주소 등) · sha 를 모르는 첨부가 하나라도 있으면 NULL(받기 전에는 가릴 수 없다 — 종전 길).
  with o as (
    select g.announcement_id as oid
      from public.get_announcement_group_ids(p_rev) g
      join public.announcement_analysis aa on aa.announcement_id = g.announcement_id
     where g.announcement_id <> p_rev and public.analysis_status_done(aa.status, false)
     order by aa.analyzed_at desc nulls last, g.announcement_id
     limit 1
  ),
  rfl as (
    select substring(e->>'url' from 'fileid=([0-9]+)') as f
      from public.announcements a,
           jsonb_array_elements(case when jsonb_typeof(a.attachment_urls) = 'array' then a.attachment_urls else '[]'::jsonb end) e
     where a.announcement_id = p_rev
  ),
  ofl as (
    select substring(e->>'url' from 'fileid=([0-9]+)') as f
      from o join public.announcements a on a.announcement_id = o.oid,
           jsonb_array_elements(case when jsonb_typeof(a.attachment_urls) = 'array' then a.attachment_urls else '[]'::jsonb end) e
  ),
  rs as (select rfl.f, s.sha256 from rfl left join public.attachment_content_sha s on s.announcement_id = p_rev and s.file_id = rfl.f),
  os as (select ofl.f, s.sha256 from ofl cross join o left join public.attachment_content_sha s on s.announcement_id = o.oid and s.file_id = ofl.f)
  select o.oid from o
   where exists (select 1 from rs) and exists (select 1 from os)
     and not exists (select 1 from rs where rs.f is null or rs.sha256 is null)
     and not exists (select 1 from os where os.f is null or os.sha256 is null)
     and (select count(distinct f) from rs) = (select count(distinct f) from os)
     and (select array_agg(distinct sha256 order by sha256) from rs) = (select array_agg(distinct sha256 order by sha256) from os)
$function$;

CREATE OR REPLACE FUNCTION zipfit_ops.metric_open_by_source()
 RETURNS TABLE(source_group text, denominator bigint, numerator bigint, with_attachments bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- 🔵 2026-10-17(우편함 「코드·운영 — 목록 RPC 가볍게 …」 1) — announcements 행의 묶음 키는 title_dedup_key(저장 생성 칸 = announcement_dedup_key(title))를 읽는다(행마다 함수 호출 없음 · 결과 같음).
-- 🔵 2026-10-17(우편함 「코드·운영 — … 상태판 칸 …」 6 · 다운님 결정 2026-10-02 「분석률 둘을 나란히」) — 열린 카드 기준 분석률(출처별).
--   분모 = 목록에 보이는 열린 대표(get_announcements_deduped · status ≠ 접수마감) 전부(첨부·마감 거리로 거르지 않는다 — 「사용자가 보는 카드」 중 비율).
--   갈래 = 대표 출처: LH · MYHOME 단독(대표가 MYHOME = 같은 묶음에 LH 행이 없다) · SH · 그 밖은 출처 이름 그대로.
--   분자·묶음 규칙(link_map · 같은 회차 = 같은 마감(둘 다 비면 같음) ∨ 링크)은 metric_analysis_rate 와 같다. with_attachments = 분모 중 묶음에 첨부가 있는 수.
with link_map as (
  select distinct on (l.linked_announcement_id)
    l.linked_announcement_id as aid, lh.title_dedup_key as lh_key
  from public.announcement_post_links l
  join public.announcements lh on lh.announcement_id = l.lh_announcement_id
  where lh.title is not null and lh.hidden_from_listing is not true
  order by l.linked_announcement_id, l.lh_announcement_id
),
keyed as materialized (
  select a.announcement_id, a.apply_end, a.attachment_urls,
         coalesce(lm.lh_key, a.title_dedup_key) as k,
         (lm.aid is not null) as linked
  from public.announcements a
  left join link_map lm on lm.aid = a.announcement_id
  where a.title is not null and a.hidden_from_listing is not true
),
reps as (
  select d.announcement_id, d.source, d.apply_end, k.k
  from get_announcements_deduped(null, null, null) d
  join keyed k on k.announcement_id = d.announcement_id
  where d.status <> '접수마감'
),
judged as (
  select r.*,
    (select coalesce(sum(jsonb_array_length(g.attachment_urls)), 0)
       from keyed g where g.k = r.k and jsonb_typeof(g.attachment_urls) = 'array') as attachments,
    exists (select 1 from keyed g
              join public.announcement_analysis aa on aa.announcement_id = g.announcement_id
             where g.k = r.k
               and (g.apply_end is not distinct from r.apply_end or g.linked)
               and public.analysis_status_done(aa.status)) as done
  from reps r
)
select case source when 'MYHOME' then 'MYHOME 단독' else source end as source_group,
       count(*) as denominator, count(*) filter (where done) as numerator,
       count(*) filter (where attachments > 0) as with_attachments
from judged
group by 1
order by 2 desc, 1;
$function$;

CREATE OR REPLACE FUNCTION zipfit_ops.metric_analysis_rate()
 RETURNS TABLE(phase text, denominator bigint, numerator bigint, not_done text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- 🔵 2026-10-29(우편함 「코드·운영 — 런칭 뒤 묶음」 덧 2) — 「오늘」은 KST 날짜(current_date 는 DB TimeZone UTC 라 KST 00~09시에 하루 늦었다).
-- 🔵 2026-10-17(우편함 「코드·운영 — 목록 RPC 가볍게 …」 1) — announcements 행의 묶음 키는 title_dedup_key(저장 생성 칸 = announcement_dedup_key(title))를 읽는다(행마다 함수 호출 없음 · 결과 같음).
-- 🔵 2026-10-17(우편함 「코드·운영 — … 상태판 칸 …」 6) — 분석률 정본(⑨ 6장 · 루틴 분모) 한 정의.
--   supabase/metrics/analysis_rate.sql 첫 문장을 여기로 옮겼다 — 그 파일과 관리자 상태판(ops_status_board)이 이 함수 하나를 부른다(산식 사본 없음).
--   분모 = 대표 ∧ 묶음 첨부 > 0 ∧ apply_end ≥ 오늘+3 · 국면(접수 전 apply_start > 오늘 · 접수 중 그 밖) · 분자 = 같은 묶음 키·같은 회차(같은 마감 · 링크) 완료 계열 분석.
--   🔴 분석 발송기 analysis_dispatch_tick 의 후보가 이 분모 ∧ 미분석과 같은 규칙이다 — 한쪽을 바꾸면 함께 바꾼다(예외 둘은 analysis_rate.sql 머리).
--   옮기며 묶음별 첨부 합(att)·완료 회차(fin)를 대표 키에 한해 한 번씩 모으는 꼴로 바꿨다 — 결과는 종전 문장과 같고(2026-10-17 대조 같음) 1.95초 → 0.35초.
with link_map as (
  select distinct on (l.linked_announcement_id)
    l.linked_announcement_id as aid, lh.title_dedup_key as lh_key
  from public.announcement_post_links l
  join public.announcements lh on lh.announcement_id = l.lh_announcement_id
  where lh.title is not null and lh.hidden_from_listing is not true
  order by l.linked_announcement_id, l.lh_announcement_id
),
keyed as materialized (
  select a.announcement_id, a.apply_end, a.attachment_urls,
         coalesce(lm.lh_key, a.title_dedup_key) as k,
         (lm.aid is not null) as linked
  from public.announcements a
  left join link_map lm on lm.aid = a.announcement_id
  where a.title is not null and a.hidden_from_listing is not true
),
reps as (
  select d.announcement_id, d.apply_start, d.apply_end, k.k,
         case when d.apply_start > (now() at time zone 'Asia/Seoul')::date then '접수 전' else '접수 중' end as phase
  from get_announcements_deduped(null, null, null) d
  join keyed k on k.announcement_id = d.announcement_id
  where d.apply_end >= (now() at time zone 'Asia/Seoul')::date + 3
),
att as materialized (
  select g.k, sum(jsonb_array_length(g.attachment_urls)) as attachments
  from keyed g where jsonb_typeof(g.attachment_urls) = 'array' and g.k in (select r.k from reps r) group by g.k
),
fin as materialized (
  select distinct g.k, g.apply_end, g.linked
  from keyed g join public.announcement_analysis aa on aa.announcement_id = g.announcement_id
  where public.analysis_status_done(aa.status) and g.k in (select r.k from reps r)
),
judged as (
  select r.*, coalesce(a.attachments, 0) as attachments,
    exists (select 1 from fin f where f.k = r.k and (f.apply_end = r.apply_end or f.linked)) as done
  from reps r left join att a on a.k = r.k
)
select phase, count(*) as denominator, count(*) filter (where done) as numerator,
       string_agg(announcement_id, ',' order by announcement_id) filter (where not done) as not_done
from judged
where attachments > 0
group by phase
order by phase desc
$function$;

CREATE OR REPLACE FUNCTION zipfit_ops.metric_coverage_14d()
 RETURNS TABLE(denominator bigint, numerator bigint, with_attachments bigint, not_done text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- 🔵 2026-10-29(우편함 「코드·운영 — 런칭 뒤 묶음」 덧 2) — 「오늘」은 KST 날짜(current_date 는 DB TimeZone UTC 라 KST 00~09시에 하루 늦었다).
-- 🔵 2026-10-17(우편함 「코드·운영 — 목록 RPC 가볍게 …」 1) — announcements 행의 묶음 키는 title_dedup_key(저장 생성 칸 = announcement_dedup_key(title))를 읽는다(행마다 함수 호출 없음 · 결과 같음).
-- 🔵 2026-10-16(우편함 「코드 — 관리자 페이지 (가) 첫 판 …」 2 ⓐ) — 14일 접수분 커버율 한 정의.
--   supabase/metrics/analysis_rate.sql 둘째 문장을 여기로 옮겼다 — 그 파일과 상태판(ops_status_board)이 이 함수 하나를 부른다(산식 사본 없음).
--   열린 대표(get_announcements_deduped · apply_end ≥ 오늘 ∧ apply_start ≤ 오늘+14) 중 같은 묶음 키·같은 회차(같은 마감 · 링크)에 완료 계열 분석이 있는 것.
--   묶음 키(link_map)는 get_announcements_deduped · get_announcement_group_ids · analysis_dispatch_tick 과 같다 — 한쪽을 바꾸면 함께 바꾼다.
with link_map as (
  select distinct on (l.linked_announcement_id)
    l.linked_announcement_id as aid, lh.title_dedup_key as lh_key
  from public.announcement_post_links l
  join public.announcements lh on lh.announcement_id = l.lh_announcement_id
  where lh.title is not null and lh.hidden_from_listing is not true
  order by l.linked_announcement_id, l.lh_announcement_id
),
keyed as materialized (
  select a.announcement_id, a.apply_end, a.attachment_urls,
         coalesce(lm.lh_key, a.title_dedup_key) as k,
         (lm.aid is not null) as linked
  from public.announcements a
  left join link_map lm on lm.aid = a.announcement_id
  where a.title is not null and a.hidden_from_listing is not true
),
reps as (
  select d.announcement_id, d.apply_start, d.apply_end, k.k,
         case when d.apply_start > (now() at time zone 'Asia/Seoul')::date then '접수 전' else '접수 중' end as phase
  from get_announcements_deduped(null, null, null) d
  join keyed k on k.announcement_id = d.announcement_id
  where d.apply_end >= (now() at time zone 'Asia/Seoul')::date and d.apply_start <= (now() at time zone 'Asia/Seoul')::date + 14
),
judged as (
  select r.*,
    (select coalesce(sum(jsonb_array_length(g.attachment_urls)), 0)
       from keyed g where g.k = r.k and jsonb_typeof(g.attachment_urls) = 'array') as attachments,
    exists (select 1 from keyed g
              join public.announcement_analysis aa on aa.announcement_id = g.announcement_id
             where g.k = r.k
               and (g.apply_end = r.apply_end or g.linked)
               and public.analysis_status_done(aa.status)) as done
  from reps r
)
select count(*) as denominator, count(*) filter (where done) as numerator,
       count(*) filter (where attachments > 0) as with_attachments,
       string_agg(announcement_id, ',' order by announcement_id) filter (where not done) as not_done
from judged;
$function$;

CREATE OR REPLACE FUNCTION public.get_announcement_price_summary(p_ids text[])
 RETURNS TABLE(announcement_id text, deposit_min bigint, deposit_max bigint, rent_min bigint, rent_max bigint, area_min numeric, area_max numeric, round_state text, source_round date, analysis_done boolean, has_attachments boolean, unit_places jsonb, rent_per_sqm_med bigint, rent_basis text, rent_basis_label text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- 🔵 2026-10-17(우편함 「코드·운영 — 목록 RPC 가볍게 …」 1) — announcements 행의 묶음 키는 title_dedup_key(저장 생성 칸 = announcement_dedup_key(title))를 읽는다(행마다 함수 호출 없음 · 결과 같음).
  -- 🔴 2026-09-29 코드 회차 2 — SECURITY DEFINER 로 바꿨다. analysis_done 이 announcement_analysis 를 읽는데
  --   그 표는 anon·authenticated 에 SELECT 가 없다(RLS 켜짐 · 정책 0 · 권한 service_role 만). INVOKER 그대로 두면
  --   anon 호출이 permission denied 로 죽는다(2026-09-29 적용 직후 실측 → 즉시 되돌렸다).
  --   그 표를 anon 에 열지 않는다(pending_fields 등 내부 기록). 이 함수가 내보내는 것은 공고마다 참/거짓 하나뿐이고,
  --   나머지 재료(announcements · housing_units)는 SELECT 정책이 이미 `to anon, authenticated : true`라 새로 드러나는 것이 없다
  --   (get_announcement_group_ids 와 같은 판단). search_path 는 정의자 함수라 고정한다.
  -- 🔴 그룹을 get_announcement_group_ids()로 id마다 부르지 않는다(집합으로 한 번에 편다).
  -- 그 함수는 호출마다 announcements를 두 번 훑고 announcement_dedup_key()를 전 행에 건다.
  -- 목록 1회분(840건)을 그렇게 부르면 17.3초였다(2026-09-14 EXPLAIN ANALYZE 실측).
  -- 판정 규칙은 그 함수와 글자 그대로 같다 — dedup_key 일치 · title not null · hidden 아님.
  --
  -- 🔴 round_state·source_round 는 2026-09-16에 **더한** 것이다.
  -- 값(보증금·월세·면적) 계산은 한 글자도 바꾸지 않았다 — 어느 회차에서 온 값인지를
  -- 화면이 말할 수 있게 **이름표만** 붙인다.
  --
  -- 🔴 2026-09-17 개정 — 회차 축을 announcement_date 에서 **회차 날짜**로 옮겼다.
  --   한 행의 회차 날짜 = is_revised 이고 first_announcement_date 가 있으면 그것, 아니면 announcement_date.
  --   LH 목록의 PAN_DT(first_announcement_date)가 정정공고에서도 원공고일을 유지하므로,
  --   같은 회차의 정정끼리는 **하나로 모이고** 회차끼리는 갈린다(2026-09-17 tp=06 300행 실측).
  -- 🔴 그래서 `any_revised and date_kinds >= 2 -> 'unknown'` 선판정을 걷었다. 그것은 「정정이 섞이면
  --   날짜로 회차를 가릴 수 없다」는 사실 때문에 있던 것인데, 회차 날짜로는 가려진다.
  --   실측: 세대정보 있는 활성 그룹에서 'unknown' 15건이 전부 current/past 로 갈렸고
  --   기존 current·past 는 한 건도 뒤집히지 않았다.
  -- ⚠️ 'unknown' 은 **대표행의 회차 날짜 자체가 null 일 때만** 남는다(그때는 비교할 축이 없다).
  -- 🔴 이 규칙은 화면 zfNoticeDate() 와 같은 관문이다. 언어가 달라 코드를 공유할 수 없으므로
  --   **두 판정을 전 그룹으로 대조하는 것**이 이 사본의 검증 방법이다(회차마다 다시 돌린다).
  -- 🔴 2026-09-30(코드 — 같은 게시물은 LH 카드 한 장) — 그룹 키 = 링크 표에 있는 MYHOME 행이면 LH 행의 제목 키
  --   (get_announcement_group_ids 와 같은 규칙). LH 카드 요약에 붙은 공고문의 세대 행이 함께 든다.
  -- 🔵 2026-10-28(우편함 「코드·운영 — 런칭 뒤 첫 주 DB 쪽 묶음」 4 · 백로그 「가격 요약 RPC … 익명 … 배열 길이 상한이 없다」 · G8 발견 4) — 배열 상한 2000.
  --   익명이 부를 수 있는 정의자 함수라 배열 길이에 비례해 CPU 를 쓴다(2026-10-28 anon 실측: 가짜 id 2000 → 0.4초 · 10000 → 1.9초 · 화면 실제 977 → 0.3초).
  --   2000 = 지금 화면이 한 번에 넘기는 최대(목록 대표 전부 · 977)의 약 두 배 — 화면을 고치지 않고 걸 수 있는 값이다. 넘으면 오류(22P02 · 메시지에 「2000개 초과」)로
  --   거절한다 — 잘라서 일부만 돌려주면 화면이 나머지를 「세대정보 없음」으로 읽는다(zfEnsurePriceSummaries). 목록이 2000 에 다가가면 화면 나눠 부르기와 함께 다시 본다.
  --   🔴 SQL 함수라 raise 가 없다 — guard 의 cast 가 넘을 때만 실패한다. 두 가지를 지킨다(2026-10-28 단독 SQL 시험):
  --     ① cast 문자열에 배열 길이를 섞는다 — 상수 문자열이면 계획 단계에서 접혀(constant folding) 넘지 않아도 늘 실패했다.
  --     ② ids 가 guard.over 를 조건에서 읽는다 — 안 읽으면 그 칸 계산이 빠져 넘어도 통과했다(977 · 2000 통과 · 2001 오류 · 0 통과 실측).
  --   (plpgsql 로 바꾸면 계획이 달라진다 — 종전 SQL 함수 그대로 둔다.)
  with guard as (
    select case when coalesce(cardinality(p_ids), 0) > 2000
                then cast('p_ids ' || cardinality(p_ids) || '개 — 2000개 초과 · 나눠 부른다' as integer) end as over
  ),
  ids as (
    select distinct x as aid from unnest(p_ids) x, guard where x is not null and guard.over is null
  ),
  link_map as materialized (
    select distinct on (l.linked_announcement_id)
      l.linked_announcement_id as aid, lh.title_dedup_key as lh_key
    from public.announcement_post_links l
    join public.announcements lh on lh.announcement_id = l.lh_announcement_id
    where lh.title is not null and lh.hidden_from_listing is not true
    order by l.linked_announcement_id, l.lh_announcement_id
  ),
  -- 목록에 실릴 수 있는 전 공고의 dedup_key를 한 번만 만든다
  keyed as materialized (
    select a.announcement_id as gid,
           coalesce(lm.lh_key, a.title_dedup_key) as dedup_key,
           (lm.aid is not null) as linked_in,
           case when coalesce(a.is_revised, false) and a.first_announcement_date is not null
                then a.first_announcement_date
                else a.announcement_date
           end as round_date,
           coalesce(a.is_revised, false) as is_revised,
           -- 🔵 2026-09-29 코드 회차 2 — 아래 flags 의 재료. 값 계산(보증금·월세·면적·회차)은 이 칸들을 읽지 않는다.
           a.apply_end,
           (jsonb_typeof(a.attachment_urls) = 'array' and jsonb_array_length(a.attachment_urls) > 0) as has_att,
           exists (select 1 from public.announcement_analysis aa
                   where aa.announcement_id = a.announcement_id
                     and public.analysis_status_done(aa.status)) as done
    from public.announcements a
    left join link_map lm on lm.aid = a.announcement_id
    where a.title is not null
      and a.hidden_from_listing is not true
  ),
  -- 🔴 대상 행에는 hidden 필터를 걸지 않는다 — get_announcement_group_ids의 target CTE와 같다
  target as (
    select distinct i.aid, coalesce(lm.lh_key, a.title_dedup_key) as dedup_key, a.apply_end
    from ids i
    join public.announcements a on a.announcement_id = i.aid
    left join link_map lm on lm.aid = a.announcement_id
  ),
  meta as (
    select t.aid, k.gid, k.round_date, k.is_revised
    from target t
    join keyed k on k.dedup_key = t.dedup_key
  ),
  own as (
    select m.aid,
           max(m.round_date) filter (where m.gid = m.aid) as own_date,
           count(distinct m.round_date)                   as date_kinds
    from meta m
    group by m.aid
  ),
  -- ① 이번 회차 후보 — roundInfoFor()의 판정과 같다
  -- 🔵 round_date 를 함께 들고 간다(source_round 재료). gid 가 날짜를 결정하므로
  --    UNION 의 행 집합은 달라지지 않는다.
  -- ⚠️ own_date 가 null 이면 `m.round_date = o.own_date` 가 전부 null(거짓)이라 이 CTE 가 비고,
  --    cur_has 도 비어 아래 ③ 이 그룹 전체를 되돌린다 — 그 상태를 'unknown' 이라 부른다.
  cur as (
    select m.aid, m.gid, m.round_date as gdate
    from meta m
    join own o on o.aid = m.aid
    where o.date_kinds < 2
       or m.round_date = o.own_date
  ),
  -- ② 이번 회차에 실제 세대정보가 있는 공고만 추린다
  cur_has as (
    select distinct c.aid
    from cur c
    join public.housing_units h on h.announcement_id = c.gid
  ),
  -- ③ 이번 회차가 비면 그룹 전체로 되돌린다(loadHousingUnits의 거동과 같다)
  pick as (
    select c.aid, c.gid, c.gdate from cur c where c.aid in (select aid from cur_has)
    union
    select m.aid, m.gid, m.round_date from meta m where m.aid not in (select aid from cur_has)
  ),
  -- 🔵 2026-09-29 코드 회차 2 — 카드 상태 두 칸. 그룹은 위 meta 와 같은 축(dedup_key · title not null · hidden 아님).
  --   analysis_done   = 카드(대표)와 **같은 apply_end** 구성원에 완료 계열 분석이 있는가 — get_reanalysis_queue 의
  --                     「같은 회차 완료분 제외」·⑨ 5장 분석률 분자와 같은 축. 카드 apply_end 가 NULL 이면 거짓.
  --   has_attachments = 그룹 구성원 누구든 attachment_urls 에 파일이 하나라도 있는가.
  flags as (
    select t.aid,
           -- 🔵 2026-09-30 — 같은 게시물로 붙은 공고문(linked_in)은 마감일이 달라도 이 카드의 회차다.
           coalesce(bool_or(k.done and (k.apply_end = t.apply_end or k.linked_in)), false) as analysis_done,
           coalesce(bool_or(k.has_att), false)                            as has_attachments
    from target t
    join keyed k on k.dedup_key = t.dedup_key
    group by t.aid
  ),
  -- 🔵 2026-09-30 코드 회차(카드 첫 줄) — 카드 표지 지역의 재료. **이번 회차에 세대정보가 있는 카드만**
  --   (cur_has) 그 세대 행의 (시도, 시군구)를 세대 수와 함께 돌려준다 — [[「시도 시군구」, 세대 수], …] 세대 수 내림차순.
  --   지난 회차로 되돌아간 카드(round_state past·unknown)는 NULL 이다 — 표지는 이번 공고가 어디인지를 말한다.
  --   값 계산(보증금·월세·면적·회차·flags)은 이 CTE 를 읽지 않는다. 시도 옛 이름(광주광역시 등)은 화면이 맞춘다.
  --   🔴 시군구는 수집(announcements.sigungu_nm)에 실재하는 이름만 받는다(같거나 「이름 + 공백」으로 시작) — 옛 분석분
  --      세대 행에 「경기수원시」·「매입다가구(대구수성구)」 같은 값이 있다(2026-09-30 실측 23쌍 중 시도 옛 이름 아닌 것 전부).
  --   🔵 2026-11-04(우편함 「코드·운영 — 가격 요약 RPC known_sg …」 1) — 「○○시 △△구」(마디 둘 · 뒤가 구 하나) 꼴은 앞 「○○시」가 수집 이름에
  --      실재하면(같거나 「○○시 」로 시작) 받는다 — 새 구(화성시 병점구 등)·공고 행에 없는 구(고양시 일산동구 등)가 원문 주소대로 보이게.
  --      옛 쓰레기 값(「경기수원시」·「매입다가구(…)」·「양산」)은 이 꼴도 아니고 앞 마디도 수집 이름에 없어 종전대로 버린다(2026-11-04 전수 17값 중 새로 받는 것 「화성시 병점구」 하나).
  known_sg as materialized (
    select distinct btrim(sigungu_nm) as sg
    from public.announcements
    where nullif(btrim(sigungu_nm), '') is not null and btrim(sigungu_nm) <> '외'
  ),
  places as (
    select p.aid, btrim(h.sido_nm) as sd, btrim(h.sigungu_nm) as sg, count(*) as n
    from pick p
    join cur_has ch on ch.aid = p.aid
    join public.housing_units h on h.announcement_id = p.gid
    where nullif(btrim(h.sido_nm), '') is not null
      and nullif(btrim(h.sigungu_nm), '') is not null
    group by 1, 2, 3
  ),
  places_agg as (
    select pl.aid, jsonb_agg(jsonb_build_array(pl.sd || ' ' || pl.sg, pl.n) order by pl.n desc, pl.sd || ' ' || pl.sg) as unit_places
    from places pl
    where exists (select 1 from known_sg k where k.sg = pl.sg or k.sg like pl.sg || ' %')
       or exists (select 1 from known_sg k
                   where k.sg = substring(pl.sg from '^(\S+시) \S+구$') or k.sg like substring(pl.sg from '^(\S+시) \S+구$') || ' %')
    group by pl.aid
  ),
  -- 🔵 2026-11-02(우편함 「표시층 — ㎡당 월세 중앙값 …」 A) — rent_per_sqm_med = 위 가격 범위와 같은 pick 행의 monthly_rent / area_sqm 중앙값(원 · 반올림).
  --    주 조건 월세만(rent_priority1 은 섞지 않는다) · 월세 0(전세형)·면적 없음은 뺀다 · 영구임대는 「나군」 표기 행만(가군은 몇 값에 모여 위치가 뜻이 없다).
  --    rent_basis = 'primary'(주 조건) · 'na'(영구임대 나군) · 셀 행이 없으면 둘 다 null.
  --    🔵 2026-11-11 — 「나」군 · 「나 군」 꼴도 나군으로 읽는다(「나」와 「군」 사이 공백·낫표·따옴표 2자까지 — 화면 zfGroupTag 의 NA 와 같은 식).
  perm as (
    select t.aid,
           coalesce(mp.std_type, a.housing_type) = '영구임대' as is_perm
    from (select distinct aid from target) t
    join public.announcements a on a.announcement_id = t.aid
    left join public.housing_type_map mp
      on mp.source_table = 'announcements' and mp.source = a.source and mp.housing_type = a.housing_type
  ),
  -- 🔵 2026-11-25(우편함 「코드·운영 — 스물여섯째」 덧 1 할 일 4 · claude.ai 판정 원칙 37 「값은 셈 · 「나군」 이름은 원문 글자가 있을 때만」 · 다운님 16:44 권장 ①) —
  --    영구임대 ㎡당 갈래를 셋으로(차례대로 · 가격 있는 행 = 면적 > 0 ∧ 월세 > 0):
  --      ① 'na'     — 「나군」 글자 행이 있으면 그 행만(종전 그대로) · 이름표 「나군」
  --      ② 'target' — 없고, supply_target 이 둘 이상으로 갈리며 「수급자」 갈래(「수급자」 든 · 「수급자 외」 아님)와 그 밖 갈래가 둘 다 있으면 그 밖 갈래 행만
  --                   · 이름표 = 그 행 supply_target 원문 글자(여럿이면 「 · 」로 · 예 「일반 등」 · 「수급자 외」)
  --      ③ 'all'    — 대상 글자로 안 갈리는 한 등급 공고 → 가격 있는 전 행 · 이름표 NULL
  --    rent_basis 는 ① 'na' · ②③ 'perm'(새 값 — 화면이 'na'에만 「(나군)」을 붙이므로 ②③에 원문에 없는 「(나군)」이 붙지 않게 · 표시층 판 L 이 rent_basis_label 을 읽을 때까지
  --    화면 비교 키는 'perm' 을 따로 세어 표본 5곳 미만이면 ㎡당 줄을 그리지 않는다) · 스냅숏(rent_sqm_quartiles_refresh)은 'perm' 을 'na' 묶음에 넣는다.
  --    영구 아닌 공고는 종전 그대로('primary' · 이름표 NULL).
  pmode as (
    select p.aid,
           case
             when not coalesce(pm.is_perm, false) then 'primary'
             when count(*) filter (where h.area_sqm > 0 and h.monthly_rent > 0
                                     and concat_ws(' ', h.unit_group, h.supply_target, h.unit_type) ~ '나[\s「」『』''"]{0,2}군') > 0 then 'na'
             when count(distinct nullif(btrim(h.supply_target), '')) filter (where h.area_sqm > 0 and h.monthly_rent > 0) >= 2
              and bool_or(coalesce(h.supply_target, '') ~ '수급자' and coalesce(h.supply_target, '') !~ '수급자\s*외') filter (where h.area_sqm > 0 and h.monthly_rent > 0)
              and bool_or(not (coalesce(h.supply_target, '') ~ '수급자' and coalesce(h.supply_target, '') !~ '수급자\s*외')) filter (where h.area_sqm > 0 and h.monthly_rent > 0)
               then 'target'
             else 'all'
           end as mode,
           string_agg(distinct nullif(btrim(h.supply_target), ''), ' · ')
             filter (where h.area_sqm > 0 and h.monthly_rent > 0
                       and not (coalesce(h.supply_target, '') ~ '수급자' and coalesce(h.supply_target, '') !~ '수급자\s*외')) as target_label
    from pick p
    join public.housing_units h on h.announcement_id = p.gid
    left join perm pm on pm.aid = p.aid
    group by p.aid, pm.is_perm
  ),
  agg as (
  select p.aid,
         -- 🔵 2026-09-29 코드 회차 — 세대 하나에 임대조건 두 벌(deposit/monthly_rent + deposit_priority1/rent_priority1)이면
         --    둘째 벌도 min~max에 넣는다. least/greatest는 NULL을 건너뛰므로 한 벌만 있는 행(supply_target 두 행 포함)은 값이 그대로다.
         min(least(h.deposit, h.deposit_priority1))::bigint as deposit_min, max(greatest(h.deposit, h.deposit_priority1))::bigint as deposit_max,
         min(least(h.monthly_rent, h.rent_priority1))::bigint as rent_min, max(greatest(h.monthly_rent, h.rent_priority1))::bigint as rent_max,
         min(h.area_sqm) as area_min, max(h.area_sqm) as area_max,
         -- 🔴 'unknown' 은 이제 **대표행의 회차 날짜가 없을 때 하나뿐**이다(2026-09-17).
         --    종전의 `any_revised and date_kinds >= 2` 는 「정정이 섞이면 날짜로 못 가린다」였는데,
         --    회차 날짜로는 같은 회차의 정정끼리 하나로 모여 가려진다.
         case
           when o.own_date is null  then 'unknown'
           when ch.aid is not null  then 'current'
           else                          'past'
         end as round_state,
         -- 🔵 'past' 일 때만 값이 온 회차를 적는다. 여기 살아남은 p 행은 세대정보가 실제로 붙은
         --    gid 뿐이라(아래 join), 그 최댓값이 곧 「값을 가져온 회차」다.
         case
           when o.own_date is null or ch.aid is not null then null
           else max(p.gdate)
         end as source_round,
         round(percentile_cont(0.5) within group (order by h.monthly_rent::numeric / h.area_sqm)
               filter (where h.area_sqm > 0 and h.monthly_rent > 0
                         and (md.mode in ('primary', 'all')
                              or (md.mode = 'na' and concat_ws(' ', h.unit_group, h.supply_target, h.unit_type) ~ '나[\s「」『』''"]{0,2}군')
                              or (md.mode = 'target' and not (coalesce(h.supply_target, '') ~ '수급자' and coalesce(h.supply_target, '') !~ '수급자\s*외')))))::bigint as rent_per_sqm_med,
         case
           when count(*) filter (where h.area_sqm > 0 and h.monthly_rent > 0
                                   and (md.mode in ('primary', 'all')
                                        or (md.mode = 'na' and concat_ws(' ', h.unit_group, h.supply_target, h.unit_type) ~ '나[\s「」『』''"]{0,2}군')
                                        or (md.mode = 'target' and not (coalesce(h.supply_target, '') ~ '수급자' and coalesce(h.supply_target, '') !~ '수급자\s*외')))) = 0 then null
           when md.mode = 'primary' then 'primary'
           when md.mode = 'na' then 'na'
           else 'perm'
         end as rent_basis,
         case
           when count(*) filter (where h.area_sqm > 0 and h.monthly_rent > 0) = 0 then null
           when md.mode = 'na' then '나군'
           when md.mode = 'target' then max(md.target_label)
           else null
         end as rent_basis_label
  from pick p
  join public.housing_units h on h.announcement_id = p.gid
  join own o on o.aid = p.aid
  left join cur_has ch on ch.aid = p.aid
  left join pmode md on md.aid = p.aid
  group by p.aid, o.own_date, ch.aid, md.mode
  )
  -- 🔴 2026-09-29 코드 회차 2 — 세대정보가 없는 카드도 한 행을 돌려준다(값 칸은 전부 NULL · round_state NULL).
  --   그래야 analysis_done·has_attachments 가 그 카드에 닿는다. 세대정보가 있는 카드의 값 칸은 종전과 한 글자도 같다.
  --   화면은 값 칸이 전부 NULL 인 행을 종전의 「응답에 없음」과 같게 읽는다(zfSummaryLine 이 빈 문자열).
  select t.aid,
         g.deposit_min, g.deposit_max, g.rent_min, g.rent_max, g.area_min, g.area_max,
         g.round_state, g.source_round,
         coalesce(f.analysis_done, false), coalesce(f.has_attachments, false),
         pa.unit_places,
         g.rent_per_sqm_med, g.rent_basis, g.rent_basis_label
  from (select distinct aid from target) t
  left join agg g   on g.aid = t.aid
  left join flags f on f.aid = t.aid
  left join places_agg pa on pa.aid = t.aid;
$function$;

CREATE OR REPLACE FUNCTION public.analysis_dispatch_tick(p_force boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- 🔵 2026-10-29(우편함 「코드·운영 — 런칭 뒤 묶음」 덧 2) — 「오늘」은 KST 날짜(current_date 는 DB TimeZone UTC 라 KST 00~09시에 하루 늦었다).
-- 공고 분석 감지 루틴 발송기 — cron zipfit-analysis-dispatch 가 10분마다 부른다(2026-10-01 운영 회차).
-- ① 보낸 요청의 응답을 정리한다 ② 새 후보를 대기열에 넣고 더는 후보가 아닌 대기를 뺀다 ③ 보낼지 판정해 루틴 API 를 한 번 부른다.
-- 후보 = ⑨ 5-2 분모(대표 ∧ 묶음 첨부 > 0 ∧ apply_end ≥ 오늘+3) ∧ 미분석(같은 회차 또는 링크로 붙은 구성원에 완료 계열 분석 없음).
--   🔴 supabase/metrics/analysis_rate.sql 과 같은 규칙이다 — 묶음 키(link_map)는 get_announcements_deduped · get_announcement_group_ids ·
--   get_reanalysis_queue 와 같다. 한쪽을 바꾸면 함께 바꾼다.
-- 보낼 때 = 스위치 켬 ∧ 도는 회차 없음 ∧ 실을 것(ready) 있음 ∧ (루틴이 되돌린 것 있음 ∨ 마지막 진입 뒤 grace 지남 ∨ 첫 ready 뒤 max_wait 지남).
--   「되돌린 것 있음」으로 바로 보내는 것은 직전에 끝난 회차가 공고를 1건 이상 끝냈을 때만이다(2026-10-01 진전 없는 되돌림).
--   직전 회차가 0건을 끝냈으면 되돌린 공고는 되돌린 때를 진입·ready 시각으로 보고 grace·max_wait 를 다시 따른다
--   (공통 원인 — 인증 · LH 장애 · 열린 이슈 — 으로 아무것도 못 끝낸 회차가 10분마다 다시 발송되지 않게).
--   p_force = true(수동 시험)는 스위치·유예를 건너뛰되 잠금·비밀값은 지킨다.
--   매입(LH 주거복지 - 매입임대)은 홍보물 목록 수집이 끝나야 ready — 밤 수집분은 다음 날 홍보물 수집(KST 09:05~) 뒤에 나간다.
--   연속 3번 실패하면 자동 발송을 멈춘다(수동 p_force 는 된다) — health-ops 가 알린다.
--   끝낸 공고 0건으로 끝난 회차가 연속 3번이어도 같은 취급으로 멈춘다(result stalled) — 회차가 끝낸 수 = 그 run_id 의 done 행 수.
-- 🔴 한 번에 싣는 것은 한 몫(config.batch_size · 기본 1건)뿐이다(2026-10-01 · run 39 — 9건을 한 회차로 보내자 루틴이 하나도 착수 못 했다).
--   몫 순서 = 분석 순서 산식: 접수 전 먼저 · 접수 시작 가까운 순 · (접수 중·상시는 마감 가까운 순) · 같으면 먼저 들어온 순.
--   가장 최근 발송 회차가 끝난(finished) 회차이고 1건 이상 끝냈으면, 그 회차 발송 때 이미 ready 였던 남은 공고를 유예 없이 이어서 보낸다(reason next).
--   가장 최근 회차가 실패(failed)면 이어 보내지 않는다 — 종전 갈래(유예·상한·3회 실패 멈춤)를 그대로 따른다.
--   그 뒤에 들어온 공고는 종전대로 grace·max_wait 를 따른다.
-- ① 응답 정리는 잡힌 뒤에도 한다(2026-10-01 · run 39 — 루틴의 잡기가 cron 정리보다 빨라 http_status·session_url 이 비었다):
--   firing·running·finished(하루 안) 중 http_status 가 빈 run 의 응답을 run 행에 남긴다 · firing·running 에 온 4xx·5xx 는 failed + 대기열 복귀
--   (running 의 상태 없는 응답 — pg_net 시간 초과 등 — 은 잡기가 발송 성공을 증명하므로 실패로 보지 않고 error 만 남긴다).
-- 🔵 후속 처리 요청(2026-10-02 · 우편함 「협의 — 원문 키 사이클 …」 1): analysis_followup_requests 의 대기(waiting)가 있으면
--   분석 몫이 보낼 때가 아니어도 유예 없이 사유 followup 으로 루틴을 부른다(이번 몫 0건 — 루틴은 우편함 진행 요청 후속 처리만 하고 잡기에서 닫힌다).
--   분석 몫을 보낼 때는 대기 요청을 그 회차에 함께 싣는다(루틴이 후속 처리를 먼저 한다 — 따로 부르지 않는다).
--   followup 회차는 「진전」 판정(되돌림 · 이어 보내기 · 연속 0건 멈춤)에서 빠진다 — 분석 몫이 없어서다. 연속 3실패 멈춤 · 스위치 · 잠금은 그대로 따른다.
--   만든 지 60분 넘게 도는 followup 회차는 닫는다(잡힘과 무관 — 2026-10-06 1-B 뒤로는 잡힌 회차도 끝 호출이 없으면 여기서 닫힌다 ·
--   대기열 공고가 없어 이중 쓰기 위험이 없다 · 문구 2026-10-06 1-C ④ — 동작 변경 0).
--   🔵 2026-10-15(우편함 「코드 — … 후속 자동 닫힘 되돌리기 …」 5) — 그 회차에 실린 요청 중 아무도 잡지도 결과를 적지도 않은 것
--   (picked_at · result 둘 다 빔 — run 201 · 요청 #37)은 done 이 아니라 대기(waiting)로 되돌려 같은 판정이 다시 보낸다.
--   되돌림은 요청마다 2번까지(auto_returns) — 셋째로 자동 닫히면 done · result 「실패」(health-ops followup_unreported ⚠️ 가 잡는다).
--   잡힌(picked_at 있음) 요청 · 결과를 적은 요청은 종전대로 done. 분석 몫 대기열(analysis_dispatch_queue)은 건드리지 않는다.
-- 🔵 정정본 후보(2026-10-06 · 우편함 「코드 — Z-1 원문 키 사이클(DB) …」 PR-A A1 · run 119 고령다산2 …20809):
--   같은 제목 키·마감 구성원에 완료 계열 분석이 있어 후보에서 빠지는 대표라도, 그 대표가 정정 행(is_revised)이고
--   정정본 분석이 없으면(get_revision_analysis_done 거짓 — 화면 「정정 전 공고 기준」 배너와 같은 판정) 후보로 올린다.
--   대기열 키 = 묶음 키 || ' #정정 ' || 정정 시각(KST 분) — 원공고의 끝난(done) 행과 겹치지 않고, 다시 정정되면 새 몫이 된다.
--   루틴은 잡은 몫의 group_key 에 ' #정정 ' 이 있으면 신규 분석이 아니라 reverify 스킬 「정정공고」 갈래로 처리한다.
--   🔵 2026-10-16(우편함 「코드 — 정정 몫 누락 …」 · …0877 대구경북 기존주택매입) — 「같은 회차」를 지금 apply_end 하나로만 대조하면
--   분석이 확정창(apply_end_confirmed → 보호 트리거)으로 원공고의 apply_end 를 옮긴 묶음(…0875 10-21 → 11-04)의 정정본(10-21)이 빠졌다.
--   그래서 정정본 후보는 「그 구성원이 이 묶음 키 · 이 마감으로 대기열에서 끝난(done) 행」도 같은 회차로 본다 — 발송 때의 마감이라
--   회차 축(같은 제목 다른 회차는 마감이 달라 잡히지 않는다)은 그대로다. 정정본 후보로 간 공고는 일반 후보(cand)에서 뺀다
--   (cand 는 analysis_rate.sql 과 같은 규칙이라 그대로 둔다 — 종전에는 cand 로 원공고의 done 행과 충돌해 아무 표시 없이 사라졌다).
--   대기열 키 충돌: 더는 후보가 아니라 뺐던(dropped) 행이 다시 후보면 대기(waiting)로 되살린다 · 끝난(done) 행과 충돌하는 후보는
--   health-ops dispatch_orphan ❌(health-ops-soft)가 잡는다.
--   🔵 2026-10-21(우편함 「코드·운영 — …20929 정정본이 분석 대기열에 안 들어갔다 …」) — 정정본 후보의 창은 「apply_end ≥ 오늘」이다
--   (일반 후보는 종전대로 ⑨ 5-2 분모 「≥ 오늘+3」 — reps.in_win). 종전에는 정정본 후보도 reps 의 「≥ 오늘+3」을 거쳐
--   마감 3일 안에 나온 정정(…20929 대구경북 든든전세 분양전환형 — 10-20 정정 · 10-21 마감)이 처음부터 후보가 못 됐다.
--   정정 전 분석이 이미 화면에 열려 있어 마감 날까지 정정본으로 고칠 몫이다 — health-ops revision_gap 과 같은 창(≥ 오늘).
-- 🔵 접수기간 없는 SH 공고(2026-10-12 · 우편함 「코드·운영 — 부산 첨부 등록 · SH 접수기간 없는 열린 공고 대기열 진입」 2):
--   SH 목록에는 접수기간이 없어 apply_end 가 NULL 인 열린 SH 대표가 「apply_end ≥ 오늘+3」과 대기열 PK(apply_end NOT NULL)에서 빠졌다.
--   대표의 apply_end 가 NULL ∧ SH ∧ status 가 접수마감이 아님 ∧ 최근 원문 키 대조(source_page_checks)의 SH 목록 모집상태가 「모집중」이면 후보로 올린다.
--   (SH 목록이 모집상태를 비워 두는 후속 공지 — 접수결과·2순위 안내 — 는 여기서 빠진다.)
--   대기열 키만 가상으로 둔다: group_key = 묶음 키 || ' #접수기간 없음 ' || 공고일 · apply_end = 9999-12-31(몫 순서 맨 뒤).
--   🔴 이 가상 값은 analysis_dispatch_queue 밖으로 나가지 않는다 — announcements · 화면 · RPC 의 날짜는 그대로 NULL 이고,
--   접수기간은 분석이 원문으로 *_confirmed 에 채운다. 채워진 뒤 같은 공고는 같은 공고 ID 의 완료 분석으로 후보에서 빠진다(SH 만의 자기 일치).
-- 🔵 자동 회수(2026-10-15 · 우편함 「코드 — 루틴 자동 회수(안 A …)」 1 · 설계 PR #517 회신 ⓪(b)) — ①-3:
--   running ∧ reason ≠ followup ∧ 잡힘(claimed_at) ∧ 마지막 심장박동(heartbeat_at)이 30분 넘게 조용 ∧ 만든 지 90분 넘은 회차는
--   루틴 세션이 끊긴 것으로 보고 released 로 옮긴다(note 「자동 회수 …」) · 실린 몫 → waiting · returned · 실린 후속 요청 → waiting.
--   그 회차 표지의 분석 행(batch_label 「…자동runN」 또는 실린 몫 공고 ID · 회차 만든 뒤 분석)이 있으면 후속 요청 「run N 마감 정리」를 대기에 넣는다
--   (분석은 커밋됐는데 우편함 회신·이력 PR 이 없는 꼴 — 새 회차가 그 둘만 한다 · 분석 몫은 ② 후보 판정이 완료 분석을 보고 뺀다).
--   겹침 방지: 루틴은 단계 경계마다 analysis_run_heartbeat(N) · 분석 DB 쓰기 트랜잭션 맨 앞에 analysis_run_alive(N)(거짓이면 예외로 롤백 ·
--   참이면 회차 행을 잠가 그 트랜잭션이 끝날 때까지 회수가 기다린다) · released 회차의 analysis_queue_finish 는 쓰기 없이 released 를 돌려준다.
--   ①-3 은 ② 앞이다 — 되돌린 몫이 같은 판정에서 바로 후보 대조(완료 분석이면 dropped)를 거치고, 잠금이 풀렸으니 이번 판정이 새 회차를 보낼 수 있다.
-- 🔵 미착수 회수(2026-10-20 · 우편함 「코드·운영 — 미착수 회차 자동 회수·재발송(안 A) + 잡기 가드 …」 1 · 다운님 안 A 선택) — ①-4:
--   firing·running ∧ reason ≠ followup ∧ 잡기 없음(claimed_at NULL) ∧ 발송 45분 지남 → released(「자동 회수 — 미착수(잡기 없음 N분)」) ·
--   실린 몫 → waiting · returned · 실린 후속 요청 → waiting → 이번(또는 다음) 판정이 다시 보낸다.
--   계기: run 260(2026-10-19) — 세션이 만들어졌으나 첫 턴이 사용량 한도(429)로 끝나고, 창이 다시 열려도 스스로 재개하지 않아 122분 뒤 사람이 깨웠다.
--   잡기 전이라 쓰기가 시작됐을 수 없어 판정 (가)(심장박동 없는 회차는 회수 밖 — 잡은 뒤 오래 도는 회차가 끝내 쓰는 위험)와 겹치지 않는다.
--   헛도는 비용 막기: 직전 미착수 회수 뒤 60분 안에는 거두지 않는다(사용량 창 5시간 안 최대 5번) · 6시간 안 미착수 회수가 6번이면 멈춘다
--   (사용량 창보다 길게 안 뜨면 다른 원인 — health-ops dispatch ❌ 로 사람에게). 늦게 깨어난 옛 세션은 착수 심장박동(alive 거짓)에서 멈추고,
--   잡기 가드(analysis_queue_claim(p_run_id))가 새 회차 몫을 잡지 못하게 한다. 45분: 정상 잡기 대기 p95 3분 · 최대 20분 밑(10-01 뒤 76회차 · 넘은 셋은 102~122분).
-- 🔵 차수 대상주택 공지(2026-11-05 · 우편함 「코드·운영 — 대상주택 공지 감지 구현 …」 1장) — #차수 갈래:
--   wave_notice_targets() 의 due ∧ not has_warn 행(매입 순위별 둘째 이후 창 · 게시 시각 지남 · ⚠️ 차수 행 없음) 중 lh_notice_matches 에 맞은 공지가 있는 (카드, scope) 를
--   대기열 키 = 묶음 키 || ' #차수 ' || scope_text 로 올린다(apply_end = 대표 apply_end · note 에 공지 BBS_SN · 주소 · 후보 수).
--   루틴은 group_key 의 ' #차수 ' 를 보고 신규 분석이 아니라 reverify 스킬 「차수 공지」 갈래로 처리한다(공지 첨부를 다 읽고 ⚠️ 차수 행을 쓴다).
--   🔴 켜기 칸 analysis_dispatch_config.wave_notice_enabled 가 참일 때만 후보가 생긴다(기본 거짓 — 루틴 v2.15 · reverify v5.3 교체 뒤 켠다).
-- 🔵 분석 뒤 첨부 변경(2026-11-21 · 우편함 「코드·운영 — 첫 묶음」 A (가)) — #첨부 갈래(다섯째 후보):
--   attachment_change_candidates() — get_reanalysis_queue() 「분석 뒤 첨부 변경」과 같은 조건 + apply_end ≥ 오늘(KST) — 를
--   대기열 키 = 묶음 키 || ' #첨부 ' || 마지막 첨부 변경 시각(KST 분)으로 올린다(note 에 seen_at). 같은 공고가 일반·정정본·차수 후보면 그쪽이 먼저다.
--   루틴은 group_key 의 ' #첨부 ' 를 보고 신규 분석이 아니라 reverify 「첨부 변경」 갈래로 처리한다 — 바뀐 첨부를 받아 sha 를 대조하고
--   (fileid 만 바뀌고 내용 같으면 attachment_reviewed_at 만 채워 닫는다 · fetch-attachment upload 가 같은 이름·같은 sha 면 skipped_same · 다르면 [정정N] 이름).
--   🔴 sha 는 DB 에 없다(공고문 첨부의 내용 해시를 적는 표 없음) — 거름은 받은 뒤 루틴이 한다.
--   🔴 켜기 칸 analysis_dispatch_config.attachment_change_enabled 가 참일 때만 후보가 생긴다(기본 거짓 — reverify 「첨부 변경」 갈래가 선 뒤 켠다).
--   꺼져 있는 동안 빈틈은 health-ops attachment_review_gap ⚠️ 가 센다.
--   꺼져 있으면 맞은 공지는 lh_notice_matches 에 쌓이기만 하고 대기열 0 · ⚠️ 차수 행이 쓰이면 대상에서 빠져 waiting 몫은 ② 정리가 dropped 로 옮긴다.
-- 🔴 LH 첨부 경로 쓰임 가름(2026-11-05 · 우편함 「코드·운영 — LH 첨부 경로(lhFile.do) 사용 중단 …」 「🔴 요청 고침」 2장 · 다운님 결정) — analysis_dispatch_config.lh_file_mode:
--   'paused' 면 analysis_needs_lh_file(공고, 키) 가 참인 대기 몫(같은 묶음 첨부에 lhFile.do · #차수 몫)은 ready 가 되지 않고, 이미 ready 인 것도 ready_at 을 거둔다 —
--   발송하지 않고 대기열에 둔다(루틴이 원문을 못 받아 반쪽 분석을 남기지 않게). SH · 지방공사 · MYHOME 단독 원문은 그대로 나간다.
--   'essential' 이면 새 공고 몫도 #차수 몫도 그대로 나간다 — 새 공고 첨부는 fetch-attachment 가 lh_file_gate 로 열린 공고 첨부를 파일당 한 번 받고,
--     #차수 몫은 공지 첨부를 문지기가 막고 루틴 v2.16 · reverify v5.4 가 공지 본문으로 처리한다(2026-11-09 · 우편함 「코드·운영 — 발송기 essential #차수 보류 줄 고침 …」 1장 ·
--     2026-11-05 다운님 결정 「중간 길」 — 종전에는 essential 에서도 #차수 몫을 대기로 두었다).
--   'normal' 이면 종전 그대로. 값을 바꾸면 다음 판정에서 ready.
-- 비밀값: Vault zipfit_routine_fire_url · zipfit_routine_fire_token(값은 표·반환에 싣지 않는다).
declare
  cfg public.analysis_dispatch_config%rowtype;
  rr record;
  resp record;
  n_new int := 0; n_drop int := 0; n_ready int := 0; n_resolved int := 0; n_same int := 0;
  w_last timestamptz; r_first timestamptz; any_ret boolean; last_done int; nx_at timestamptz; any_next boolean;
  n_sent int := 0; n_fu int := 0; n_fu_sent int := 0;
  v_reason text; v_url text; v_tok text; v_run bigint; v_rid bigint;
  v_promo_ids text;
  n_reclaim int := 0; v_back text[]; v_has_aa boolean;
begin
  perform pg_advisory_xact_lock(hashtext('zipfit_analysis_dispatch'));
  select * into cfg from public.analysis_dispatch_config where id = 1;

  -- ① 응답 정리(잡힌 뒤 온 응답 포함)
  for rr in select * from public.analysis_dispatch_runs
             where net_request_id is not null and http_status is null
               and (state = 'firing' or (state in ('running', 'finished') and created_at > now() - interval '1 day')) loop
    select status_code, content, timed_out, error_msg into resp from net._http_response where id = rr.net_request_id;
    if found and resp.status_code between 200 and 299 then
      update public.analysis_dispatch_runs
         set state = case when state = 'firing' then 'running' else state end, http_status = resp.status_code,
             session_url = coalesce(session_url, (case when resp.content ~ '^\s*\{' then resp.content::jsonb end)->>'claude_code_session_url')
       where id = rr.id;
      n_resolved := n_resolved + 1;
    elsif (found and rr.state = 'firing') or (found and rr.state = 'running' and resp.status_code >= 400)
          or (not found and rr.state = 'firing' and rr.created_at < now() - interval '15 minutes') then
      update public.analysis_dispatch_runs
         set state = 'failed', http_status = resp.status_code, finished_at = now(),
             error = left(coalesce(resp.error_msg, resp.content, '응답 없음(15분)'), 500)
       where id = rr.id;
      update public.analysis_dispatch_queue
         set state = 'waiting', run_id = null, state_at = now(), note = '발송 실패 run ' || rr.id
       where run_id = rr.id and state in ('sent', 'claimed');
      update public.analysis_followup_requests
         set state = 'waiting', run_id = null, state_at = now(), note = '발송 실패 run ' || rr.id
       where run_id = rr.id and state = 'sent';
      n_resolved := n_resolved + 1;
    elsif found then
      -- 잡힌 뒤(running · 상태 없음)·끝난 뒤(finished · 2xx 아님) 온 응답은 기록만 한다 — 다음 판정이 다시 보지 않게 http_status 를 채운다(없으면 0).
      update public.analysis_dispatch_runs
         set http_status = coalesce(resp.status_code, 0), error = coalesce(error, left(coalesce(resp.error_msg, resp.content), 500))
       where id = rr.id;
      n_resolved := n_resolved + 1;
    end if;
  end loop;

  -- ①-2 만든 지 60분 넘은 followup 회차 닫기(잡힘과 무관 · 후속 전용 — 대기열 공고 없음)
  for rr in select id, claimed_at from public.analysis_dispatch_runs
             where reason = 'followup' and state = 'running' and created_at < now() - interval '60 minutes' loop
    update public.analysis_dispatch_runs
       set state = 'finished', finished_at = now(), finish_note = '후속 전용 — 만든 지 60분 · 자동으로 닫음('
                          || case when rr.claimed_at is null then '잡기 없음' else '잡힌 뒤 끝 호출 없음' end || ')'
     where id = rr.id;
    update public.analysis_followup_requests
       set state = 'waiting', run_id = null, state_at = now(), auto_returns = auto_returns + 1,
           note = 'run ' || rr.id || ' 자동 닫힘(잡기·결과 없음) → 대기로 되돌림 ' || (auto_returns + 1) || '/2'
     where run_id = rr.id and state = 'sent' and picked_at is null and result is null and auto_returns < 2;
    update public.analysis_followup_requests
       set state = 'done', state_at = now(), note = 'run ' || rr.id || ' 자동으로 닫음',
           result = case when picked_at is null and result is null then '실패' else result end,
           result_note = case when picked_at is null and result is null
                              then '후속 전용 회차가 잡기·결과 없이 자동으로 닫힘 — 대기로 2번 되돌린 뒤 세 번째(run ' || rr.id || ') · 사람 손 필요'
                              else result_note end,
           reported_at = case when picked_at is null and result is null then now() else reported_at end
     where run_id = rr.id and state = 'sent';
    n_resolved := n_resolved + 1;
  end loop;

  -- ② 후보 → 대기열
  -- ①-3 자동 회수(2026-10-15) — 루틴 세션이 끊긴 분석 회차(심장박동 30분 없음 ∧ 만든 지 90분)를 released 로 옮기고 실린 몫·후속을 대기로 되돌린다.
  --      🔴 심장박동이 한 번도 없는 회차(heartbeat_at NULL — 루틴 v2.6 까지)는 회수하지 않는다(claude.ai 판정 (가) 2026-10-15):
  --      v2.6 은 심장박동·쓰기 앞 가드를 부르지 않아, 오래 돌다 끝내 쓰는 회차(run 101 233분 · 186 670분)를 거두면 같은 공고를 두 회차가 쓴다.
  --      그런 회차는 종전대로 health-ops stale_lock ❌ + 사람 풀기(analysis_run_release). 루틴 v2.7 이 잡기 직후 심장박동을 부른 회차부터 대상이다.
  for rr in select r.id, r.created_at, r.claimed_at, r.heartbeat_at from public.analysis_dispatch_runs r
             where r.state = 'running' and r.reason <> 'followup' and r.claimed_at is not null
               and r.heartbeat_at is not null and r.heartbeat_at < now() - interval '30 minutes'
               and r.created_at < now() - interval '90 minutes'
             order by r.id for update loop
    update public.analysis_dispatch_runs
       set state = 'released', finished_at = now(),
           finish_note = '자동 회수 — 심장박동 30분 없음(마지막 '
                         || to_char(rr.heartbeat_at at time zone 'Asia/Seoul', 'MM-DD HH24:MI') || ' KST)'
     where id = rr.id and state = 'running';
    with u as (
      update public.analysis_dispatch_queue
         set state = 'waiting', returned = true, run_id = null, state_at = now(), note = '자동 회수 run ' || rr.id
       where run_id = rr.id and state in ('sent', 'claimed')
      returning announcement_id
    )
    select array_agg(announcement_id) into v_back from u;
    update public.analysis_followup_requests
       set state = 'waiting', run_id = null, state_at = now(), note = '자동 회수 run ' || rr.id
     where run_id = rr.id and state = 'sent';
    select exists (select 1 from public.announcement_analysis aa
                    where aa.analyzed_at >= rr.created_at
                      and (aa.batch_label ~ ('자동\s*run\s*' || rr.id || '(\D|$)') or aa.announcement_id = any(coalesce(v_back, '{}'::text[]))))
      into v_has_aa;
    if v_has_aa then
      insert into public.analysis_followup_requests (page_ref, note)
      values ('run ' || rr.id || ' 마감 정리',
              '자동 회수된 run ' || rr.id || ' 에 분석 행이 있다 — 분석하지 말고 그 회차 우편함 페이지 「## 회신」과 이력 PR 만 한다(분석 몫은 완료 분석이라 대기열에서 빠진다)')
      on conflict (page_ref) where state = 'waiting' do nothing;
    end if;
    n_reclaim := n_reclaim + 1;
  end loop;

  -- ①-4 미착수 회수(2026-10-20) — 잡기 없이 45분 넘은 분석 회차(세션이 뜨지 않음 · 사용량 소진이 흔한 원인)를 released 로 옮기고 몫·후속을 대기로 되돌린다.
  --      60분 간격 · 6시간 6번 상한(머리 주석). 한 판정에 한 회차만.
  if not exists (select 1 from public.analysis_dispatch_runs
                  where finish_note like '자동 회수 — 미착수%' and finished_at > now() - interval '60 minutes')
     and (select count(*) from public.analysis_dispatch_runs
           where finish_note like '자동 회수 — 미착수%' and finished_at > now() - interval '6 hours') < 6 then
    for rr in select r.id, r.created_at from public.analysis_dispatch_runs r
               where r.state in ('firing', 'running') and r.reason <> 'followup' and r.claimed_at is null
                 and r.created_at < now() - interval '45 minutes'
               order by r.id limit 1 for update loop
      update public.analysis_dispatch_runs
         set state = 'released', finished_at = now(),
             finish_note = '자동 회수 — 미착수(잡기 없음 ' || round(extract(epoch from now() - rr.created_at) / 60) || '분)'
       where id = rr.id and state in ('firing', 'running') and claimed_at is null;
      continue when not found;
      update public.analysis_dispatch_queue
         set state = 'waiting', returned = true, run_id = null, state_at = now(), note = '자동 회수 run ' || rr.id || '(미착수)'
       where run_id = rr.id and state in ('sent', 'claimed');
      update public.analysis_followup_requests
         set state = 'waiting', run_id = null, state_at = now(), note = '자동 회수 run ' || rr.id || '(미착수)'
       where run_id = rr.id and state = 'sent';
      n_reclaim := n_reclaim + 1;
    end loop;
  end if;

  with link_map as (
    select distinct on (l.linked_announcement_id)
      l.linked_announcement_id as aid, announcement_dedup_key(lh.title) as lh_key
    from public.announcement_post_links l
    join public.announcements lh on lh.announcement_id = l.lh_announcement_id
    where lh.title is not null and lh.hidden_from_listing is not true
    order by l.linked_announcement_id, l.lh_announcement_id
  ),
  keyed as materialized (
    select a.announcement_id, a.apply_end, a.attachment_urls,
           coalesce(lm.lh_key, announcement_dedup_key(a.title)) as k, (lm.aid is not null) as linked,
           -- 🔵 2026-11-25 — 회차 날짜(정정이면 첫 공고일 · 아니면 공고일 — get_announcement_price_summary · 화면 zfNoticeDate 와 같은 축) · rcand 만 읽는다
           case when a.is_revised is true and a.first_announcement_date is not null then a.first_announcement_date else a.announcement_date end as rd
    from public.announcements a
    left join link_map lm on lm.aid = a.announcement_id
    where a.title is not null and a.hidden_from_listing is not true
  ),
  reps as (
    select d.announcement_id, d.title, d.source, d.housing_type, d.apply_start, d.apply_end, d.announcement_date, k.k,
           (d.apply_end is null or d.apply_end >= (now() at time zone 'Asia/Seoul')::date + 3) as in_win
    from get_announcements_deduped() d
    join keyed k on k.announcement_id = d.announcement_id
    where d.apply_end >= (now() at time zone 'Asia/Seoul')::date
       or (d.apply_end is null and d.source = 'SH' and d.status is distinct from '접수마감'
           and (select c.page_status from public.source_page_checks c
                 where c.source = 'SH' and c.card_id = d.announcement_id and c.error is null
                 order by c.checked_at desc limit 1) = '모집중')
  ),
  cand as (
    select r.* from reps r
    where r.in_win
      and (select coalesce(sum(jsonb_array_length(g.attachment_urls)), 0) from keyed g
            where g.k = r.k and jsonb_typeof(g.attachment_urls) = 'array') > 0
      and not exists (select 1 from keyed g
            join public.announcement_analysis aa on aa.announcement_id = g.announcement_id
           where g.k = r.k and (g.apply_end = r.apply_end or g.linked or (r.source = 'SH' and g.announcement_id = r.announcement_id))
             and public.analysis_status_done(aa.status))
  ),
  rcand as (
    select r.announcement_id, r.title, r.source, r.housing_type, r.apply_start, r.apply_end,
           r.k || ' #정정 ' || to_char(a.revised_at at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI') as k
    from reps r
    join public.announcements a on a.announcement_id = r.announcement_id
    where a.is_revised is true and a.revised_at is not null and r.apply_end is not null
      and (select coalesce(sum(jsonb_array_length(g.attachment_urls)), 0) from keyed g
            where g.k = r.k and jsonb_typeof(g.attachment_urls) = 'array') > 0
      and exists (select 1 from keyed g
            join public.announcement_analysis aa on aa.announcement_id = g.announcement_id
           where g.k = r.k
             and (g.apply_end = r.apply_end or g.linked
                  -- 🔵 2026-11-25(우편함 「코드·운영 — 스물다섯째」 3 · 자동 run 516 ⑦ …21135 ← …21036) — 정정이 마감을 바꾸면(12-09 → 12-14)
                  --   원공고의 완료 분석이 「같은 마감」에 안 걸려 정정본이 일반 몫(cand · 신규 분석)으로 갔다. 같은 회차 날짜(rd)인 구성원도 같은 회차로 본다
                  --   (LH PAN_DT 는 정정에서도 원공고일 — 2026-09-17 실측) · 회차 날짜가 다른 같은 제목 다른 회차는 그대로 안 걸린다.
                  or (g.rd is not null and g.rd = (select rk.rd from keyed rk where rk.announcement_id = r.announcement_id))
                  or exists (select 1 from public.analysis_dispatch_queue dq
                              where dq.state = 'done' and dq.group_key = r.k and dq.apply_end = r.apply_end
                                and dq.announcement_id = g.announcement_id))
             and public.analysis_status_done(aa.status))
      and not public.get_revision_analysis_done(r.announcement_id)
  ),
  -- 🔵 2026-11-30(우편함 「코드·운영 — 서른째」 3 · 다운님 판정 11:37 정정 줄이기 안 (다)) — 정정본 첨부 전부의 sha 가 원공고(같은 묶음 · 완료 계열 분석 · 소급 밖)
  --   첨부 sha 와 모두 같으면(revision_same_attachments) 루틴을 부르지 않는다: ① 정정본 분석 행(원공고 상태·폴더 · pending 에 「정정 — 첨부 내용 같음(sha) · 정정사유」)
  --   ② 대기열 행 done(「첨부 같음 — 세션 없음」). get_revision_analysis_done 이 참이 되어 다음 판정부터 정정 몫이 아니다 — 지금 정정 몫이 끝에 하는 쓰기와 같은 끝 상태.
  --   sha 가 없거나 하나라도 다르면 · 정정본에 분석 행이 이미 있으면(보류·실패 등) 종전 길(대기열 → 루틴 reverify 「정정공고」).
  rsame as materialized (
    select x.announcement_id, x.title, x.apply_start, x.apply_end, x.k, s.orig
      from rcand x cross join lateral (select public.revision_same_attachments(x.announcement_id) as orig) s
     where s.orig is not null
       and not exists (select 1 from public.announcement_analysis z where z.announcement_id = x.announcement_id)
  ),
  same_ana as (
    insert into public.announcement_analysis (announcement_id, status, analyzed_at, batch_label, drive_folder_id, pending_fields)
    select r.announcement_id, o.status, now(), to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM-DD') || '-발송기-정정첨부같음', o.drive_folder_id,
           coalesce(o.pending_fields, '{}'::text[])
             || array[to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM-DD') || ' 정정 — 첨부 내용 같음(sha) · 정정사유: '
                      || coalesce(nullif(btrim(a.revision_note), ''), '(정정사유 칸 비어 있음)') || ' · 원공고 ' || r.orig || ' 분석 그대로(세션 없음)']
      from rsame r
      join public.announcement_analysis o on o.announcement_id = r.orig
      join public.announcements a on a.announcement_id = r.announcement_id
    on conflict (announcement_id) do nothing
    returning 1
  ),
  same_q as (
    insert into public.analysis_dispatch_queue (group_key, apply_end, announcement_id, title, apply_start, phase, needs_promo, state, state_at, note)
    select r.k, r.apply_end, r.announcement_id, r.title, r.apply_start,
           case when r.apply_start > (now() at time zone 'Asia/Seoul')::date then '접수 전' else '접수 중' end, false, 'done', now(),
           '첨부 같음 — 세션 없음(발송기 · 원공고 ' || r.orig || ' 첨부 sha 모두 같음)'
      from rsame r
    on conflict (group_key, apply_end) do update
       set state = 'done', state_at = now(), announcement_id = excluded.announcement_id, run_id = null, note = excluded.note
     where public.analysis_dispatch_queue.state in ('waiting', 'dropped')
    returning 1
  ),
  wcand as (
    select r.announcement_id, r.title, r.source, r.housing_type, r.apply_start, r.apply_end,
           r.k || ' #차수 ' || t.scope_text as k,
           (select '공지 ' || string_agg(m.bbs_sn || ' ' || coalesce(m.link_url, ''), ' / ' order by m.bbs_sn) || ' · 후보 ' || max(m.candidates)
              from public.lh_notice_matches m where m.announcement_id = t.announcement_id and m.scope_text = t.scope_text) as wnote
    from public.wave_notice_targets() t
    join reps r on r.announcement_id = t.announcement_id
    where cfg.wave_notice_enabled is true and t.due and not t.has_warn and r.apply_end is not null
      and exists (select 1 from public.lh_notice_matches m where m.announcement_id = t.announcement_id and m.scope_text = t.scope_text)
  ),
  acand as (
    select r.announcement_id, r.title, r.source, r.housing_type, r.apply_start, r.apply_end, x.group_key as k, x.seen_at
    from public.attachment_change_candidates() x
    join reps r on r.announcement_id = x.announcement_id
    where cfg.attachment_change_enabled is true and r.apply_end is not null
      and not exists (select 1 from cand c where c.announcement_id = x.announcement_id)
      and not exists (select 1 from rcand c where c.announcement_id = x.announcement_id)
      and not exists (select 1 from wcand c where c.announcement_id = x.announcement_id)
  ),
  allc as (
    select c.announcement_id, c.title, c.source, c.housing_type, c.apply_start,
           coalesce(c.apply_end, date '9999-12-31') as apply_end,
           case when c.apply_end is null then c.k || ' #접수기간 없음 ' || coalesce(c.announcement_date::text, '공고일 없음') else c.k end as k,
           false as rev, (c.apply_end is null) as noend, false as wave, null::text as wnote, false as att
    from cand c
    where not exists (select 1 from rcand x where x.announcement_id = c.announcement_id)
    union all
    select x.announcement_id, x.title, x.source, x.housing_type, x.apply_start, x.apply_end, x.k, true, false, false, null::text, false from rcand x
     where not exists (select 1 from rsame s where s.announcement_id = x.announcement_id)
    union all
    select w.announcement_id, w.title, w.source, w.housing_type, w.apply_start, w.apply_end, w.k, false, false, true, w.wnote, false from wcand w
    union all
    select t.announcement_id, t.title, t.source, t.housing_type, t.apply_start, t.apply_end, t.k, false, false, false,
           '첨부 변경 ' || to_char(t.seen_at at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI') || ' KST', true from acand t
  ),
  ins as (
    insert into public.analysis_dispatch_queue (group_key, apply_end, announcement_id, title, apply_start, phase, needs_promo, note)
    select distinct on (c.k, c.apply_end) c.k, c.apply_end, c.announcement_id, c.title, c.apply_start,
           case when c.noend then '접수기간 없음' when c.apply_start > (now() at time zone 'Asia/Seoul')::date then '접수 전' else '접수 중' end,
           (c.source = 'LH' and c.housing_type = '주거복지 - 매입임대'),
           case when c.wave then '차수 대상주택 — reverify 스킬 「차수 공지」 갈래 · ' || coalesce(c.wnote, '')
                when c.att then '분석 뒤 첨부 변경 — reverify 스킬 「첨부 변경」 갈래(sha 대조) · ' || coalesce(c.wnote, '')
                when c.rev then '정정본 — reverify 스킬 「정정공고」 갈래'
                when c.noend then '접수기간 없음(SH 목록 모집중) — apply_end 9999-12-31 은 대기열 키 전용 · 접수기간은 원문으로 확정' end
    from allc c
    order by c.k, c.apply_end, c.announcement_id
    on conflict (group_key, apply_end) do update
       set state = 'waiting', announcement_id = excluded.announcement_id, title = excluded.title,
           apply_start = excluded.apply_start, phase = excluded.phase, needs_promo = excluded.needs_promo,
           enqueued_at = now(), ready_at = null, returned = false, run_id = null, state_at = now(),
           note = coalesce(excluded.note || ' · ', '') || '다시 후보 — 뺐던(dropped) 행을 되살림'
     where public.analysis_dispatch_queue.state = 'dropped'
    returning 1
  ),
  drp as (
    update public.analysis_dispatch_queue q
       set state = 'dropped', state_at = now(), note = '더는 후보가 아님(분석됨 · 접수 창 밖 · 대표 바뀜)'
     where q.state = 'waiting'
       and not exists (select 1 from allc c where c.k = q.group_key and c.apply_end = q.apply_end)
       and not exists (select 1 from rsame r where r.k = q.group_key and r.apply_end = q.apply_end)
    returning 1
  )
  select (select count(*) from ins), (select count(*) from drp), (select count(*) from same_q) + 0 * (select count(*) from same_ana) into n_new, n_drop, n_same;

  -- ②-1 LH 첨부 경로 쓰임 가름(2026-11-05 · 2026-11-09 essential 은 거두지 않음 · 2026-11-09 뜻은 lh_file_policy 한 곳) —
  --   analysis_lh_file_hold(공고, 키)(= 정책 hold 'lh_file'(지금 paused) ∧ analysis_needs_lh_file — #차수 몫 포함)가 참인 몫의 ready 를 거둔다(발송 0 · 대기열 그대로)
  update public.analysis_dispatch_queue q
     set ready_at = null
   where q.state = 'waiting' and q.ready_at is not null
     and public.analysis_lh_file_hold(q.announcement_id, q.group_key);

  update public.analysis_dispatch_queue q
     set ready_at = now()
   where q.state = 'waiting' and q.ready_at is null
     and (not q.needs_promo
          or exists (select 1 from public.announcement_promo_fetch f where f.announcement_id = q.announcement_id and f.ok))
     and not public.analysis_lh_file_hold(q.announcement_id, q.group_key);

  -- ②-2 🔵 2026-10-08(표시층 긴급 2 · 4 · 다운님 결정 처방 ⑴) — 매입 홍보물 즉시 수집. 이 실행에서 새로 든(enqueued_at = now()) needs_promo 대기 중
  --   아직 ready 가 아닌 것만 collect-lh-promo 를 한 번 부른다(응답은 기다리지 않는다 · 성공하면 다음 tick 이 위 규칙으로 ready_at 을 세운다).
  --   🔴 soft=1 — 실패해도 announcement_promo_fetch 에 쓰지 않는다. 그래서 정기 cron(:05/:35)이 종전처럼 「새 공고」로 집는다
  --   (실패 6시간 재시도 문턱에 들지 않는다 — 지금보다 늦어지는 길이 없다). 비밀값은 Vault cron_secret_v2(다른 수집 cron 과 같다).
  select string_agg(q.announcement_id, ',' order by q.announcement_id) into v_promo_ids
    from public.analysis_dispatch_queue q
   where q.state = 'waiting' and q.needs_promo and q.ready_at is null and q.enqueued_at = now();
  if v_promo_ids is not null then
    perform net.http_post(
      url := public.ops_project_url() || '/functions/v1/collect-lh-promo?mode=collect&soft=1&id=' || v_promo_ids,  -- 🔵 2026-11-19 주소는 ops_project_url()(서울 이전 준비 ①)
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret',
        (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret_v2')),
      body := '{}'::jsonb,
      timeout_milliseconds := 150000);
  end if;

  -- ③ 보낼지
  if exists (select 1 from public.analysis_dispatch_runs where state in ('firing', 'running')) then
    return jsonb_build_object('result', 'locked', 'new', n_new, 'dropped', n_drop, 'resolved', n_resolved, 'reclaimed', n_reclaim);
  end if;
  select (select count(*) from public.analysis_dispatch_queue q where q.run_id = r.id and q.state = 'done')
    into last_done
    from public.analysis_dispatch_runs r where r.state = 'finished' and r.reason <> 'followup' order by r.id desc limit 1;
  select r.created_at into nx_at
    from public.analysis_dispatch_runs r
   where r.id = (select max(id) from public.analysis_dispatch_runs where reason <> 'followup') and r.state = 'finished'
     and exists (select 1 from public.analysis_dispatch_queue q where q.run_id = r.id and q.state = 'done');
  select count(*) filter (where ready_at is not null),
         max(case when returned and last_done = 0 then greatest(enqueued_at, state_at) else enqueued_at end),
         min(case when returned and last_done = 0 then greatest(ready_at, state_at) else ready_at end),
         bool_or(returned and ready_at is not null and coalesce(last_done, 1) > 0),
         coalesce(bool_or(not returned and ready_at <= nx_at and state_at <= nx_at), false)
    into n_ready, w_last, r_first, any_ret, any_next
    from public.analysis_dispatch_queue where state = 'waiting';
  select count(*) into n_fu from public.analysis_followup_requests where state = 'waiting';
  if n_ready = 0 and n_fu = 0 then
    return jsonb_build_object('result', 'empty', 'new', n_new, 'dropped', n_drop, 'resolved', n_resolved, 'reclaimed', n_reclaim);
  end if;
  if n_ready > 0 then
    v_reason := case when p_force then 'manual'
                     when any_ret then 'returned'
                     when any_next then 'next'
                     when now() - w_last >= cfg.grace then 'grace'
                     when now() - r_first >= cfg.max_wait then 'max_wait' end;
  end if;
  if v_reason is null and n_fu > 0 then
    v_reason := 'followup';
  end if;
  if v_reason is null then
    return jsonb_build_object('result', 'waiting', 'ready', n_ready, 'new', n_new, 'dropped', n_drop, 'reclaimed', n_reclaim,
                              'grace_left_min', round(extract(epoch from cfg.grace - (now() - w_last)) / 60));
  end if;
  if not p_force and not cfg.enabled then
    return jsonb_build_object('result', 'disabled', 'would', v_reason, 'ready', n_ready, 'followups', n_fu, 'new', n_new, 'dropped', n_drop, 'reclaimed', n_reclaim);
  end if;
  if not p_force and (select count(*) = 3 and bool_and(state = 'failed')
                        from (select state from public.analysis_dispatch_runs order by id desc limit 3) z) then
    return jsonb_build_object('result', 'failing', 'would', v_reason, 'ready', n_ready, 'reclaimed', n_reclaim);
  end if;
  if not p_force and (select count(*) = 3 and bool_and(state = 'finished' and done = 0)
                        from (select r.state, (select count(*) from public.analysis_dispatch_queue q
                                                where q.run_id = r.id and q.state = 'done') as done
                                from public.analysis_dispatch_runs r where r.reason <> 'followup' order by r.id desc limit 3) z) then
    return jsonb_build_object('result', 'stalled', 'would', v_reason, 'ready', n_ready, 'reclaimed', n_reclaim);
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'zipfit_routine_fire_url';
  select decrypted_secret into v_tok from vault.decrypted_secrets where name = 'zipfit_routine_fire_token';
  if coalesce(v_url, '') = '' or coalesce(v_tok, '') = '' then
    return jsonb_build_object('result', 'no_secret', 'would', v_reason, 'ready', n_ready, 'reclaimed', n_reclaim);
  end if;

  insert into public.analysis_dispatch_runs (reason, items) values (v_reason, 0) returning id into v_run;
  if v_reason <> 'followup' then
  with pick as (
    select q.group_key, q.apply_end
      from public.analysis_dispatch_queue q
     where q.state = 'waiting' and q.ready_at is not null
     order by (q.apply_start > (now() at time zone 'Asia/Seoul')::date) desc nulls last,
              case when q.apply_start > (now() at time zone 'Asia/Seoul')::date then q.apply_start end,
              q.apply_end, q.enqueued_at, q.announcement_id
     limit greatest(coalesce(cfg.batch_size, 1), 1)
  )
  update public.analysis_dispatch_queue q
     set state = 'sent', run_id = v_run, returned = false, state_at = now()
    from pick
   where q.group_key = pick.group_key and q.apply_end = pick.apply_end;
  get diagnostics n_sent = row_count;
  end if;
  update public.analysis_dispatch_runs set items = n_sent where id = v_run;
  update public.analysis_followup_requests
     set state = 'sent', run_id = v_run, state_at = now()
   where state = 'waiting';
  get diagnostics n_fu_sent = row_count;
  v_rid := net.http_post(
    url := v_url,
    body := jsonb_build_object('text', format('ZipFit 분석 발송 run %s · 이번 몫 %s건 · 남은 대기 %s건 · 사유 %s', v_run, n_sent, n_ready - n_sent, v_reason)
                                       || case when v_reason = 'followup' then format(' — 분석 몫 없음 · 우편함 후속 처리 요청 %s건만', n_fu_sent)
                                               when n_fu_sent > 0 then format(' · 우편함 후속 처리 요청 %s건(먼저)', n_fu_sent) else '' end),
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_tok,
                                  'anthropic-beta', 'experimental-cc-routine-2026-04-01', 'anthropic-version', '2023-06-01'),
    timeout_milliseconds := 30000);
  update public.analysis_dispatch_runs set net_request_id = v_rid where id = v_run;
  return jsonb_build_object('result', 'fired', 'run', v_run, 'reason', v_reason, 'items', n_sent, 'left', n_ready - n_sent,
                            'followups', n_fu_sent, 'new', n_new, 'dropped', n_drop, 'reclaimed', n_reclaim);
end
$function$;

CREATE OR REPLACE FUNCTION public.attachment_change_candidates()
 RETURNS TABLE(announcement_id text, group_key text, apply_end date, seen_at timestamp with time zone, analyzed_at timestamp with time zone, reviewed_at timestamp with time zone)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- 🔵 2026-11-21(우편함 「코드·운영 — 첫 묶음」 A (가)(나)) — 분석 뒤 첨부 변경이 있는 열린 공고.
--   조건 = 완료 계열 분석 ∧ attachment_change_pending(공고, greatest(analyzed_at, attachment_reviewed_at)) + apply_end ≥ 오늘(KST).
--   🔵 2026-11-22(우편함 「코드 — 첨부 변경 갈래 켜기」 1) — 판정은 attachment_change_pending() 한 벌(get_reanalysis_queue() 둘째 갈래와 같은 함수를 부른다 ·
--      「새 fileid · 내용 같음」 거름도 그 안 — 넷째 묶음 A). 이 함수가 더하는 것은 apply_end ≥ 오늘(KST)과 group_key 뿐이다.
--   group_key = 묶음 키(링크 표 ∪ 제목 키 — analysis_dispatch_tick 의 keyed 와 같은 규칙) || ' #첨부 ' || 마지막 변경 시각(KST 분) — 다시 바뀌면 새 몫.
--   쓰는 곳: analysis_dispatch_tick 다섯째 후보(acand · 켜기 칸 attachment_change_enabled) · health-ops attachment_review_gap(대기열에 없는 수).
WITH link_map AS (
  SELECT DISTINCT ON (l.linked_announcement_id)
    l.linked_announcement_id AS aid, announcement_dedup_key(lh.title) AS lh_key
  FROM public.announcement_post_links l
  JOIN public.announcements lh ON lh.announcement_id = l.lh_announcement_id
  WHERE lh.title IS NOT NULL AND lh.hidden_from_listing IS NOT TRUE
  ORDER BY l.linked_announcement_id, l.lh_announcement_id
),
x AS (
  SELECT a.announcement_id, a.apply_end, aa.analyzed_at, aa.attachment_reviewed_at,
         COALESCE(lm.lh_key, announcement_dedup_key(a.title)) AS k,
         (SELECT max(h.seen_at) FROM public.announcement_attachment_history h
           WHERE h.announcement_id = aa.announcement_id
             AND h.seen_at > greatest(aa.analyzed_at, aa.attachment_reviewed_at)
             AND h.files IS NOT NULL
             AND jsonb_typeof(h.files) = 'array'
             AND jsonb_array_length(h.files) > 0) AS seen_at
  FROM public.announcement_analysis aa
  JOIN public.announcements a ON a.announcement_id = aa.announcement_id
  LEFT JOIN link_map lm ON lm.aid = a.announcement_id
  WHERE public.analysis_status_done(aa.status)
    AND a.title IS NOT NULL AND a.hidden_from_listing IS NOT TRUE
    AND a.apply_end >= (now() AT TIME ZONE 'Asia/Seoul')::date
    AND public.attachment_change_pending(aa.announcement_id, greatest(aa.analyzed_at, aa.attachment_reviewed_at))
)
SELECT x.announcement_id,
       x.k || ' #첨부 ' || to_char(x.seen_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD HH24:MI'),
       x.apply_end, x.seen_at, x.analyzed_at, x.attachment_reviewed_at
FROM x
WHERE x.seen_at IS NOT NULL
ORDER BY x.apply_end, x.announcement_id;
$function$;

CREATE OR REPLACE FUNCTION public.get_reanalysis_queue()
 RETURNS TABLE(announcement_id text, source text, title text, announcement_date date, is_revised boolean, revision_note text, group_child_count bigint, donor_announcement_ids text[], queue_reason text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- 🔵 2026-10-17(우편함 「코드·운영 — 목록 RPC 가볍게 …」 1) — announcements 행의 묶음 키는 title_dedup_key(저장 생성 칸 = announcement_dedup_key(title))를 읽는다(행마다 함수 호출 없음 · 결과 같음).
-- (e) 선별 재분석 큐 — 「winner 자식 0 + 그룹 자식 >0」인 대표행 목록.
-- 🔴 winner 산출을 재현하지 않는다. get_announcements_deduped()를 그대로 호출해 재사용한다.
-- 🔴 분류·우선순위 점수를 만들지 않는다(사유 텍스트는 원문 그대로 반환하고, 순서는 호출 측이 정한다).
-- 🔴 2026-10-01(코드 — 분석률 셈 · 재분석 큐에 링크 표) — 묶음 = 제목 키 ∪ 같은 게시물 링크 표. 링크 표에 있는 MYHOME 행은
--   LH 행의 제목 키를 쓴다(get_announcements_deduped · get_announcement_group_ids 의 link_map 과 같은 규칙 — 함께 바꾼다).
--   붙은 MYHOME 행은 같은 게시물(링크 규칙 v2 = 같은 날짜 ∧ panId)이라 **마감일이 달라도 같은 회차**로 센다
--   (아산 …0726 · 대구연호 …0855 — 공고문마다 접수일이 다르다). 그래서 붙은 공고문만 완료여도 그 게시물은 큐에 오르지 않는다.
WITH link_map AS (
  SELECT DISTINCT ON (l.linked_announcement_id)
    l.linked_announcement_id AS aid, lh.title_dedup_key AS lh_key
  FROM public.announcement_post_links l
  JOIN public.announcements lh ON lh.announcement_id = l.lh_announcement_id
  WHERE lh.title IS NOT NULL AND lh.hidden_from_listing IS NOT TRUE
  ORDER BY l.linked_announcement_id, l.lh_announcement_id
),
winner AS (
  SELECT d.announcement_id, d.source, d.title, d.announcement_date,
         d.is_revised, d.revision_note, d.apply_end,
         COALESCE(lm.lh_key, announcement_dedup_key(d.title)) AS dedup_key
  FROM get_announcements_deduped(NULL, NULL, NULL) d
  LEFT JOIN link_map lm ON lm.aid = d.announcement_id
),
child_counts AS (
  SELECT c.announcement_id, sum(c.n)::bigint AS n
  FROM (
    SELECT announcement_id, count(*) AS n FROM eligibility_criteria   GROUP BY announcement_id
    UNION ALL
    SELECT announcement_id, count(*) AS n FROM announcement_policies  GROUP BY announcement_id
    UNION ALL
    SELECT announcement_id, count(*) AS n FROM housing_units          GROUP BY announcement_id
  ) c
  GROUP BY c.announcement_id
),
group_rows AS (
  SELECT a.announcement_id,
         COALESCE(lm.lh_key, a.title_dedup_key) AS dedup_key,
         COALESCE(cc.n, 0) AS child_count
  FROM announcements a
  LEFT JOIN link_map lm ON lm.aid = a.announcement_id
  LEFT JOIN child_counts cc ON cc.announcement_id = a.announcement_id
  WHERE a.title IS NOT NULL
    AND a.hidden_from_listing IS NOT TRUE
),
grp AS (
  SELECT dedup_key,
         sum(child_count)::bigint AS group_child_count,
         array_agg(announcement_id ORDER BY child_count DESC, announcement_id)
           FILTER (WHERE child_count > 0) AS donors
  FROM group_rows
  GROUP BY dedup_key
)
SELECT w.announcement_id, w.source, w.title, w.announcement_date,
       w.is_revised, w.revision_note,
       g.group_child_count, g.donors,
       '대표 산물 없음'::text AS queue_reason
FROM winner w
JOIN grp g ON g.dedup_key = w.dedup_key
LEFT JOIN child_counts cw ON cw.announcement_id = w.announcement_id
WHERE COALESCE(cw.n, 0) = 0
  AND g.group_child_count > 0
  -- 🔴 2026-09-23(B24) — 같은 회차 완료분 제외. 대표와 같은 apply_end 의 구성원이 완료 계열
  --   분석을 가졌으면 그 회차는 이미 분석된 것이라 큐에 올리지 않는다(⑨ 5장 분석률 산식과 같은 축).
  --   대표 apply_end 가 NULL 이면 = 가 성립하지 않아 종전대로 큐에 남는다.
  AND NOT EXISTS (
    SELECT 1
    FROM announcements m
    JOIN announcement_analysis aa ON aa.announcement_id = m.announcement_id
    LEFT JOIN link_map ml ON ml.aid = m.announcement_id
    WHERE m.title IS NOT NULL
      AND m.hidden_from_listing IS NOT TRUE
      AND COALESCE(ml.lh_key, m.title_dedup_key) = w.dedup_key
      AND (m.apply_end = w.apply_end OR ml.aid IS NOT NULL)
      AND public.analysis_status_done(aa.status)
  )
-- 🔵 2026-09-29 코드 회차 2 — 둘째 갈래 「분석 뒤 첨부 변경」: 완료 계열로 닫힌 공고인데 analyzed_at 뒤에
--   첨부 목록이 바뀐 것(announcement_attachment_history 에 그 뒤 행이 있다). 대표 여부와 무관하게 분석된 그 ID 를 올린다.
--   🔴 analyzed_at 은 처음 분석한 묶음 시각이다(재확인이 덮지 않는다 — 스킬 v9.3). 그래서 재확인 뒤에도 이 줄은 남는다 —
--   재확인이 끝난 공고를 걷는 축은 아직 없다(pending_fields 의 날짜 줄로 사람이 가린다).
--   group_child_count·donor_announcement_ids 는 이 갈래에서 NULL 이다(정렬에서 첫 갈래보다 앞에 온다 — DESC 는 NULL 먼저).
UNION ALL
SELECT a.announcement_id, a.source, a.title, a.announcement_date,
       a.is_revised, a.revision_note,
       NULL::bigint, NULL::text[],
       '분석 뒤 첨부 변경'::text
FROM announcement_analysis aa
JOIN announcements a ON a.announcement_id = aa.announcement_id
WHERE public.analysis_status_done(aa.status)
  -- 🔵 2026-11-22(우편함 「코드 — 첨부 변경 갈래 켜기」 1) — 판정은 attachment_change_pending() 한 벌(attachment_change_candidates() 와 같은 함수):
  --   analyzed_at·attachment_reviewed_at 뒤 이력(첫 채움 거름 — C-1 · 재확인 뒤 이력만 — C-2) ∧ 「새 fileid · 내용 같음」 아님(넷째 묶음 A sha 표).
  --   이 갈래는 apply_end 를 보지 않는다(닫힌 공고도 올린다 — 종전 그대로).
  AND public.attachment_change_pending(aa.announcement_id, greatest(aa.analyzed_at, aa.attachment_reviewed_at))
ORDER BY 7 DESC, 1;
$function$;
