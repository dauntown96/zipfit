# `supabase/rpc/` — DB 함수·트리거 정의 기록

## 🔴 이 파일들은 기록이지 배포 경로가 아니다

여기를 고쳐도 **DB는 바뀌지 않는다.** 이 폴더는 적용 경로가 아니라 사본이다.
DB를 바꾸는 길은 `supabase/migrations/` 적용 파일 + PR 병합 하나다(`CLAUDE.md` 원칙 32 · 2026-09-30 — 병합하면 `db-migrations.yml`이 적용한다).

## 🔴 DB 함수를 고치기 전에 현재 정의를 여기 먼저 커밋한다

그래야 그 변경의 **diff가 git에 남는다.** 고친 뒤에 덤프하면 「변경 전」이 영영 사라진다.
2026-09-05에 함수 4개를 신설·재생성했는데 git에 아무 기록이 없어, 그 회차의 diff는 복원할 수 없다.

## 🔴 정본은 DB다

어긋나면 **DB가 맞고 이 파일이 낡은 것이다.** 이 디렉터리를 정본으로 보고 파일만 고치면
DB가 바뀐 줄 알게 된다 — 안 바뀐다.

## 덤프 방법

`pg_get_functiondef(p.oid)`(함수) / `pg_get_triggerdef(t.oid)`(트리거 바인딩) 출력을
**손으로 옮겨 적지 말고 그대로** 파일에 쓴다. 쓴 뒤 `md5()`로 DB와 되받아 대조한다.

## 파일 구성

- `<함수명>.sql` — `public` 스키마 함수 하나씩(`pg_proc` 한 행 = 한 파일).
- `zipfit_ops/<함수명>.sql` — `zipfit_ops` 스키마 함수(화면 밖 · 관리 API 전용). 이름 키는 `zipfit_ops.<함수명>` 이다 — 마이그레이션 머리 선언도
  `-- zipfit:function zipfit_ops.<함수명>(인자) acl=… secdef=…` 로 쓴다. `migrate.py` 함수 대조와 `health-ops` 「public·zipfit_ops 함수 정의 = 사본」이
  둘 다 본다(2026-10-07 Z-2 9 — 그 전에는 `public` 만 봤다).
- `triggers.sql` — 트리거 **바인딩** 9건(2026-10-09 `pg_trigger` 실측 8 · 2026-11-19 `trg_policy_plain_stale_clear` 더함 · public · 내부 트리거 제외). 바인딩은 테이블에 걸리는 것이라 함수 파일에 넣지 않는다
  (`update_updated_at`은 두 테이블에 걸려 있다).
  🔵 2026-11-30부터 `health-ops` 「트리거 바인딩 = triggers.sql」(`trg_copy` · 멈춤)이 매 회차 `pg_get_triggerdef` 줄과 이 파일 줄을 대조한다 — 트리거를 바꾸는 마이그레이션은 같은 PR에서 이 파일도 고친다(꺼진 트리거도 걸린다).

## ⚠️ 이 덤프는 권한(GRANT)을 담지 않는다

`pg_get_functiondef()`는 함수 정의만 내보내고 **ACL을 출력하지 않는다.** 실측으로 확인했다 —
이 디렉터리의 `.sql` 파일 어디에도 `GRANT`·`REVOKE` 줄이 없다.

🔴 **그래서 권한은 파일을 봐서 알 수 없다.** 누가 어떤 함수를 부를 수 있는지는 DB에서 조회한다.

```sql
select p.proname,
       has_function_privilege('anon',          p.oid, 'EXECUTE') as anon_x,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_x,
       has_function_privilege('service_role',  p.oid, 'EXECUTE') as svc_x,
       array_to_string(p.proacl, ' | ') as acl
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' order by p.proname;
```

⚠️ `proacl`이 NULL이면 「권한 없음」이 아니라 **기본 권한을 그대로 쓴다**는 뜻이다.
**새 함수는 열린 채로 태어난다** — PostgreSQL 전역 기본이 PUBLIC에 EXECUTE를 주기 때문이다(스키마 단위 기본 권한으로는 덜어내지 못한다 · `CLAUDE.md` 원칙 15).
`pg_default_acl`의 `public` 스키마 함수 몫은 2026-10-09 실측으로 `postgres` = `postgres=X · service_role=X`(anon·authenticated는 2026-09-11에 걷음) ·
`supabase_admin` = anon·authenticated에도 `X`(바꿀 수 없다 — `postgres`가 그 역할의 멤버가 아니다). 그래서 만든 자리에서 손으로 `revoke … from public, anon, authenticated` 한다.

## 권한 변경 이력

기록만 한다. 여기를 고쳐도 DB는 바뀌지 않는다 — 위 「배포 경로가 아니다」와 같다.

### 2026-10-08 — 바깥 감시 `ops_uptime_ping()` · `ops_uptime_fill()` · 표 `ops_uptime_log` 신설 (마이그레이션 `2026-10-08_05`)

pg_cron `zipfit-uptime-ping`(10분마다)이 부른다 — 배포 사이트·공개 REST 응답을 `ops_uptime_log` 에 남기고 health-ops `uptime` 이 읽는다. 화면은 부르지 않는다.

- 함수 ACL: `postgres=X/postgres,service_role=X/postgres`(public·anon·authenticated 회수) · `SET search_path TO 'public', 'pg_temp'`(보안 권고 search_path 지적을 새로 만들지 않는다).
- 표: RLS 켬 · 정책 없음 · anon·authenticated 권한 0 · service_role 쓰기 — 보안 권고 「정책 없는 RLS」는 의도(`.github/health/security-allowlist.json`).
- 되돌리기: `select cron.unschedule('zipfit-uptime-ping')` · 두 함수 drop · 표 drop 새 마이그레이션 + 사본 2개 삭제.

### 2026-10-07 — `zipfit_ops.original_lh_id(text)` 신설 · PUBLIC EXECUTE 회수 (마이그레이션 `2026-10-07_03`)

원문 ID 한 정의(Z-2 ① PR-A) — 분석 스킬 규약 29 · 루틴 · 재확인 · 이전 회차가 관리 API(postgres)로 부른다. 화면은 부르지 않는다.

- ACL: `postgres=X/postgres` 뿐(`revoke all … from public`). `zipfit_ops` 스키마 자체가 anon·authenticated 에 USAGE 가 없다.
- 되돌리기: `drop function zipfit_ops.original_lh_id(text)` 새 마이그레이션 + 사본 `zipfit_ops/original_lh_id.sql` 삭제.

### 2026-10-01 — `get_revision_analysis_done(text)` 신설 · anon·authenticated EXECUTE (마이그레이션 `2026-10-01_05`)

화면의 「정정 전 공고 기준」 배너 판정 재료(카드 하나에 참/거짓 하나). `announcement_analysis`를 읽어 `SECURITY DEFINER`다 —
그 표는 anon·authenticated에 SELECT가 없고 열지 않는다(`get_announcement_price_summary.analysis_done`과 같은 판단).

- ACL: `postgres=X/postgres | service_role=X/postgres | anon=X/postgres | authenticated=X/postgres`(PUBLIC 없음) · `search_path=public, pg_temp`.
- 되돌리기: `drop function public.get_revision_analysis_done(text)` 새 마이그레이션 + 사본 삭제(`-- zipfit:dropped`). 화면은 호출이 실패하면 종전 판정으로 떨어진다.

### 2026-09-30 — `get_announcement_price_summary` 재생성(`unit_places jsonb` 추가), 권한은 전과 같게 되돌림

카드 표지 지역의 재료 `unit_places`(이번 회차 세대 행의 「시도 시군구」와 세대 수, 세대 수 내림차순)를 **더하느라**
`RETURNS TABLE`이 바뀌어 한 트랜잭션 안에서 `DROP` → `CREATE` → ACL 복원 → 가드(ACL 문자열 · `SECURITY DEFINER`)로 했다
(다운님 허용 2026-09-30 · 적용 02:22:45Z · 새 정의 md5 `a2554852…` · 변경 전 정의는 커밋 `69657d8`).

- 재생성 전·후 ACL 같음: `postgres=X/postgres | service_role=X/postgres | anon=X/postgres | authenticated=X/postgres`(PUBLIC 없음) · `SECURITY DEFINER` · `search_path=public, pg_temp` 유지.
- 적용 전 롤백 전용 시험: 목록 대표 917건 전부에서 종전 11칸이 전후 한 행도 다르지 않음(양방향 EXCEPT 0).
- 적용 뒤: 공개 REST(anon 키) 200 · 활성 104건 104행 · anon 역할 실행 79~87ms(활성 104) · 53~58ms(한 쪽 20) — 한도 3s.
- 되돌리기: `69657d8`의 이 파일 정의로 같은 방식(DROP → CREATE → 위 ACL)으로 재생성. 화면은 `unit_places`가 없으면 종전 표지로 돌아간다.

### 2026-09-16 — `get_announcement_price_summary` 재생성, 권한은 전과 같게 되돌림

`round_state`·`source_round` 두 컬럼을 **더하느라** `RETURNS TABLE`이 바뀌었다.
🔴 그 경우 `CREATE OR REPLACE`가 거부되므로 `DROP FUNCTION` 후 재생성해야 하고,
**DROP과 함께 ACL이 통째로 사라진다.** 그래서 재생성 직후 손으로 되돌렸다.

재생성 **전** ACL(`proacl`) — 이것이 되돌림 기준이다:

```
postgres=X/postgres | service_role=X/postgres | anon=X/postgres | authenticated=X/postgres
```

```sql
-- 재생성 직후 그 자리에서 (원칙 15 — 새 함수는 만든 자리에서 손으로 닫는다)
revoke execute on function public.get_announcement_price_summary(text[]) from public;
grant  execute on function public.get_announcement_price_summary(text[]) to anon, authenticated, service_role;
```

재생성 **후** ACL — 전과 **같다**(실측으로 대조함):

```
postgres=X/postgres | service_role=X/postgres | anon=X/postgres | authenticated=X/postgres
```

⚠️ `anon`이 남아 있어야 한다 — 카드 1층 요약은 로그인 없이도 뜨고 프론트가 anon 키로 부른다.
⚠️ 속성도 함께 확인했다: `STABLE` · `SECURITY INVOKER` · owner `postgres` 전부 전과 같다.

### 2026-09-11 — 쓰기 함수 2개의 EXECUTE를 anon·authenticated에서 회수

`bulk_set_revision_note`·`bump_detail_fetch_fail`은 둘 다 `SECURITY DEFINER`이고 역할 검사가
없어 **RLS를 통과하지 않는다.** 공개된 anon 키로 `/rest/v1/rpc/`를 부르면 앞의 함수는 화면
「정정사유」에 임의 문구를 써 넣을 수 있고, 뒤의 함수는 수집 우선순위를 흔들 수 있었다.

실제 호출자는 `supabase/functions/collect-announcements` 하나뿐이고, 그 EF는
`createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)` 클라이언트로 부른다.

```sql
revoke execute on function public.bulk_set_revision_note(text[], text[]) from public, anon, authenticated;
revoke execute on function public.bump_detail_fetch_fail(text[]) from public, anon, authenticated;
grant  execute on function public.bulk_set_revision_note(text[], text[]) to service_role;
grant  execute on function public.bump_detail_fetch_fail(text[]) to service_role;
```

되돌리기:

```sql
grant execute on function public.bulk_set_revision_note(text[], text[]) to public;
grant execute on function public.bump_detail_fetch_fail(text[]) to public;
```

🔴 **함수 본문은 바꾸지 않았다.** 두 `.sql` 파일은 그대로이고 `pg_get_functiondef` 출력과 여전히 같다.

### 2026-09-11 (2차) — 테이블 쓰기 · 시퀀스 · 기본 권한 회수 + 로그인 읽기 0행 수정

🔴 **실행 전 스냅샷**(되돌리기 근거). public 테이블 16개 중 `eligibility_criteria_bak_20260908`(anon 없음)과
`urban_worker_monthly_income`(`anon=rm`)을 뺀 **14개가 전부** `anon=arwdDxtm` · `authenticated=arwdDxtm`이었고,
시퀀스 7개가 전부 `anon=rwU` · `authenticated=rwU`였다. `postgres` 기본 권한(public)은
테이블 `arwdDxtm` · 함수 `X` · 시퀀스 `rwU`를 anon·authenticated에 주고 있었다.
정책은 `anon can read announcements`(roles=anon) · `anon can read document_templates`(roles=anon)였다.

**실행**

```sql
-- ① 테이블 쓰기 회수 (SELECT는 건드리지 않는다)
revoke insert, update, delete, truncate, references, trigger, maintain on table
  public.announcement_extras, public.announcement_policies, public.announcements,
  public.category_discovery_log, public.collection_run_log, public.data_categories,
  public.document_templates, public.eligibility_criteria, public.housing_units,
  public.rental_housing_history, public.rental_housing_stats, public.saved_announcements,
  public.scoring_criteria, public.user_profiles
from anon, authenticated;
grant insert, delete on table public.saved_announcements to authenticated;   -- 찜하기만 예외
revoke maintain on table public.urban_worker_monthly_income from anon, authenticated;

-- ② 기존 시퀀스 7개
revoke usage, select, update on sequence
  public.announcements_id_seq, public.collection_run_log_id_seq, public.document_templates_id_seq,
  public.rental_housing_history_id_seq, public.rental_housing_stats_id_seq,
  public.saved_announcements_id_seq, public.user_profiles_id_seq
from anon, authenticated;

-- ③ postgres 기본 권한 (public 스키마)
alter default privileges for role postgres in schema public
  revoke insert, update, delete, truncate, references, trigger, maintain on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke execute on functions from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke usage, select, update on sequences from anon, authenticated;

-- ④ 로그인 사용자가 공고를 0행으로 읽던 것 — 정책 이름·조건은 그대로 두고 대상 역할만 넓힌다
alter policy "anon can read announcements"       on public.announcements      to anon, authenticated;
alter policy "anon can read document_templates"  on public.document_templates to anon, authenticated;
```

**되돌리기**

```sql
grant insert, update, delete, truncate, references, trigger, maintain on table
  public.announcement_extras, public.announcement_policies, public.announcements,
  public.category_discovery_log, public.collection_run_log, public.data_categories,
  public.document_templates, public.eligibility_criteria, public.housing_units,
  public.rental_housing_history, public.rental_housing_stats, public.saved_announcements,
  public.scoring_criteria, public.user_profiles
to anon, authenticated;
grant maintain on table public.urban_worker_monthly_income to anon, authenticated;
grant usage, select, update on sequence
  public.announcements_id_seq, public.collection_run_log_id_seq, public.document_templates_id_seq,
  public.rental_housing_history_id_seq, public.rental_housing_stats_id_seq,
  public.saved_announcements_id_seq, public.user_profiles_id_seq
to anon, authenticated;
alter default privileges for role postgres in schema public
  grant insert, update, delete, truncate, references, trigger, maintain on tables to anon, authenticated;
alter default privileges for role postgres in schema public
  grant execute on functions to anon, authenticated;
alter default privileges for role postgres in schema public
  grant usage, select, update on sequences to anon, authenticated;
alter policy "anon can read announcements"       on public.announcements      to anon;
alter policy "anon can read document_templates"  on public.document_templates to anon;
```

🔴 **함수 기본 EXECUTE는 이것으로 닫히지 않는다 — 실측이다.**
위 ③의 함수 줄을 실행한 뒤 시험 함수를 만들어 보면 ACL이 `=X/postgres | postgres=X/postgres | service_role=X/postgres`이고
anon·authenticated EXECUTE가 **여전히 true**다. `=X`가 **PUBLIC** 항목이고 두 역할이 PUBLIC의 일원이기 때문이다.
스키마 단위로 `revoke execute ... from public`을 해도 결과가 같다(둘 다 트랜잭션 안에서 만들고 롤백해 확인했다).
전역(`in schema` 없이) `alter default privileges for role postgres revoke execute on functions from public`만 닫힌다.

⚠️ **그 전역 줄은 실행하지 않았다.** `postgres`가 소유한 확장 세 개의 함수가 전부 PUBLIC EXECUTE에 기대고 있어서다 —
`pgcrypto` 36/36 · `uuid-ossp` 10/10 · `pg_stat_statements` 2/3. 기존 함수는 기본 권한 변경에 영향받지 않지만,
`ALTER EXTENSION ... UPDATE`를 `postgres`로 돌리면 함수가 다시 만들어지면서 PUBLIC EXECUTE 없이 태어난다.

🔵 **그래서 새 RPC는 그 자리에서 손으로 닫는다** — `revoke execute ... from public, anon, authenticated` 뒤 필요한 역할에만 grant.
`CLAUDE.md` 원칙 15에 같은 내용을 적었다.

---

## 스키마 변경 이력 (DDL)

기록만 한다 — 위 「권한 변경 이력」과 같다. 여기를 고쳐도 DB는 바뀌지 않는다.

### 2026-09-12 — `eligibility_criteria_bak_20260908` DROP

2026-09-08 기준값 갱신 전으로 되돌릴 수단으로 만든 스냅샷이다. 그 존재 이유였던
「되돌릴 수단이 없다」는 전제가 같은 날 오판으로 드러났다 — `zipfit-backup`의 자동 덤프가
매일 돌고 09-08자 덤프도 확보돼 있다.

🔴 **이름 대조 체계의 첫 삭제 사례다.** 백업 쪽 `schema_guard`가 이것을 「사라진 이름」으로 읽고
한 회차 실패하며, 승인은 `zipfit-backup` 쪽 짝 문서가 처리한다.

**실행 전 확인** (셋 다 0행이어야 실행한다 — 하나라도 나오면 멈춘다)

```sql
-- (1) 이 테이블을 참조하는 제약
select conrelid::regclass, conname from pg_constraint
where confrelid = 'public.eligibility_criteria_bak_20260908'::regclass;

-- (2) 뷰·머티리얼라이즈드뷰·함수 본문·룰·cron 명령문에 이름이 등장하는지
select 'view' k, viewname from pg_views where schemaname='public' and definition ilike '%eligibility_criteria_bak_20260908%'
union all select 'matview', matviewname from pg_matviews where schemaname='public' and definition ilike '%eligibility_criteria_bak_20260908%'
union all select 'func', p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.prokind in ('f','p') and pg_get_functiondef(p.oid) ilike '%eligibility_criteria_bak_20260908%'
union all select 'cron', jobname from cron.job where command ilike '%eligibility_criteria_bak_20260908%';

-- (3) 원본과 스냅샷의 현재 행 수
select (select count(*) from public.eligibility_criteria) as live,
       (select count(*) from public.eligibility_criteria_bak_20260908) as bak;
```

⚠️ **(2)에서 `pg_get_functiondef(p.oid)`는 `prokind in ('f','p')`로 걸러야 한다** —
집계 함수(`prokind='a'`)에 부르면 `"array_agg" is an aggregate function`으로 쿼리 전체가 죽는다.

**실행** (2026-09-12 01:15 UTC = 10:15 KST)

```sql
DROP TABLE public.eligibility_criteria_bak_20260908;
```

🔴 **`CASCADE`를 붙이지 않는다.** 참조가 있으면 실패해야 한다 — 실행 전 확인과 같은 방어다.

**실행 시점 상태**: 304행 · 컬럼 18 · 트리거 0 · 정책 0 · RLS 켜짐 · ACL은 `postgres`·`service_role`뿐.
`public` 테이블 16 → 15. `eligibility_criteria` 307행 불변.

### 되돌리기

🔴 **`DROP TABLE`에 대응하는 한 줄짜리 SQL은 없다.** 복구 수단이 셋 있고, 셋 다 DB 밖에 있다.

1. 🔴 **`zipfit-backup`의 일일 덤프** — 2026-09-08(스냅샷 생성) 이후 ~ 2026-09-12(삭제) 사이의
   어느 회차든 이 테이블을 담고 있다. 그 덤프에서 `eligibility_criteria_bak_20260908` 블록만 꺼내
   `psql`로 되먹인다. **이것이 정규 경로다.**
2. **현행 `eligibility_criteria`와의 차이로 재구성** — 스냅샷은 기준값 갱신 **전** 상태이므로,
   09-08 갱신분을 되짚으면 근사할 수 있다. ⚠️ 근사일 뿐 동일 복원이 아니다.
3. **빈 껍데기가 필요할 뿐이면** 아래로 만든다(데이터는 들어오지 않는다).

```sql
create table public.eligibility_criteria_bak_20260908 (
  id uuid, region text, housing_type text, supply_form text, rank integer,
  income_pct numeric, income_pct_dual_income numeric, asset_limit bigint, car_limit bigint,
  source_announcement_id text, created_at timestamp with time zone, announcement_id text,
  subscription_months_required integer, subscription_payments_required integer,
  income_limit_exempt boolean, asset_limit_exempt boolean,
  verification_requirements jsonb, eligibility_schema_type text
);
alter table public.eligibility_criteria_bak_20260908 enable row level security;
revoke all on table public.eligibility_criteria_bak_20260908 from anon, authenticated;
```

⚠️ **행 수가 원본과 다르다** — 삭제 시점에 원본 307 · 스냅샷 304였다. 09-08 이후 원본에 3행이
늘었다는 뜻이며, **이 삭제는 그 3행과 무관하다.** 복구할 때 307행을 기대하지 않는다.

### 2026-09-14 — `usage_events` 신설 (사용 로그)

측정 장치가 하나도 없어 「아무도 안 쓴다」와 「쓰는지 모른다」가 구분되지 않던 것을 메운다.
🔴 **이 회차는 그릇만 만든다 — 화면에서 보내는 코드는 0이다.**

🔴 **다른 테이블과 정반대다: 화면(`anon`)이 직접 INSERT한다.** 그래서 이 표만 규칙이 다르고,
다른 데서 이 모양을 흉내 내면 안 된다.

**실행**

```sql
create table public.usage_events (
  id              bigint generated always as identity primary key,
  event           text        not null,
  occurred_at     timestamptz not null default now(),
  session_id      text        not null,
  user_id         uuid                 default auth.uid(),
  announcement_id text,
  props           jsonb       not null default '{}'::jsonb,
  constraint usage_events_event_check check (event in (
    'page_view','notice_open','notice_save','notice_unsave','search',
    'filter_apply','diagnosis_start','diagnosis_complete','recommend_click','attachment_open')),
  constraint usage_events_session_id_check      check (char_length(session_id) between 8 and 64),
  constraint usage_events_announcement_id_check check (announcement_id is null or char_length(announcement_id) <= 64),
  constraint usage_events_props_size_check      check (char_length(props::text) <= 2048)
);

revoke all on table public.usage_events from anon, authenticated, public;
grant insert (event, session_id, announcement_id, props)
  on table public.usage_events to anon, authenticated;

alter table public.usage_events enable row level security;
create policy "anon can insert usage_events" on public.usage_events
  for insert to anon, authenticated
  with check (user_id is not distinct from auth.uid());

create index idx_usage_events_occurred_at       on public.usage_events (occurred_at);
create index idx_usage_events_event_occurred_at on public.usage_events (event, occurred_at);
```

(`COMMENT` 5건은 생략했다 — Supabase 마이그레이션 `create_usage_events`에 전문이 있다.)

#### 🔴 권한을 컬럼 단위로 열었다 — 이 표의 핵심이다

`grant insert`에 **컬럼 목록이 붙어 있다.** 그래서 화면은 `event`·`session_id`·`announcement_id`·`props`
네 개만 값을 정할 수 있고, 나머지 셋은 **손댈 수 없다.**

| 컬럼 | 화면이 정하나 | 누가 정하나 |
|---|---|---|
| `id` | ❌ | identity(시퀀스 권한 없이도 채워진다 — 찜하기 선례와 같다) |
| `occurred_at` | ❌ | 서버 `now()`. 클라이언트 시계가 끼어들지 못한다 |
| `user_id` | ❌ | `auth.uid()` 기본값. **위조가 구조적으로 불가능하다** |
| `event`·`session_id`·`announcement_id`·`props` | ✅ | 화면 |

⚠️ **그래서 `relacl`에는 `anon`이 아예 없다.** 권한은 `pg_attribute.attacl`에 있다
(`anon=a/postgres`). 테이블 ACL만 보면 「anon 권한 0」으로 보이니 **컬럼 ACL을 함께 조회한다.**

```sql
select a.attname, coalesce(array_to_string(a.attacl,' | '),'(없음)')
from pg_attribute a where a.attrelid='public.usage_events'::regclass and a.attnum>0
order by a.attnum;
```

#### 🔴 이 신설은 불변식 V1에 **안 잡힌다** — 불변식 쪽이 낡았다

V1이 `has_table_privilege(…,'INSERT')`를 쓰는데 **이 함수는 컬럼 단위 GRANT를 보지 못한다.**
2026-09-14 실측: `has_table_privilege('anon','public.usage_events','INSERT')` = **false**,
`has_any_column_privilege(…)` = **true**.

🔴 **즉 누구든 컬럼 단위로 쓰기를 열면 V1은 조용하다.** 이 표만의 문제가 아니라 검사 자체의 구멍이다.
고치는 법 — 컬럼 단위로 줄 수 있는 권한만 함수를 바꾼다(`DELETE`·`TRUNCATE`는 컬럼 권한이 없어
`has_any_column_privilege`가 `unrecognized privilege type`으로 죽는다):

```sql
case when priv in ('INSERT','UPDATE','REFERENCES')
     then has_any_column_privilege(role, tbl, priv)
     else has_table_privilege(role, tbl, priv) end
```

원본 SQL은 claude.ai가 갖고 있어 여기서 고치지 않았다. 허용목록에 더할 문구는 두 줄이다.

```
usage_events / anon          INSERT  (컬럼 단위: event, session_id, announcement_id, props)
usage_events / authenticated INSERT  (컬럼 단위: event, session_id, announcement_id, props)
```

#### 사건 종류를 늘릴 때

```sql
alter table public.usage_events
  drop constraint usage_events_event_check,
  add  constraint usage_events_event_check check (event in ( …기존 + 신규… )) not valid;
```

🔴 **`NOT VALID`를 붙인다** — 기존 행을 다시 훑지 않아 표가 커진 뒤에도 즉시 끝난다(새 행은 그대로 검사된다).
🔴 **화면보다 DB를 먼저 고친다.** 제약이 송신보다 앞서야 새 사건이 버려지지 않는다.

#### 되돌리기

```sql
drop table public.usage_events;
```

정책·인덱스·시퀀스가 함께 사라진다. 🔴 **`CASCADE`를 붙이지 않는다** — 참조가 생겼으면 실패해야 한다.
⚠️ 되돌리면 그때까지 쌓인 로그도 함께 사라진다(백업 덤프 말고는 복구 수단이 없다).

### 2026-09-14 (2차) — `user_profiles.usage_log_consent` 추가 (이용 기록 선택 동의)

이용 기록에 **회원 식별자를 붙여도 되는지**에 대한 선택 동의. 처리방침 「서비스 이용 기록」 절과 짝이다.

**실행**

```sql
alter table public.user_profiles
  add column usage_log_consent boolean not null default false;
```

(`COMMENT` 1건은 생략했다 — Supabase 마이그레이션 `add_usage_log_consent_to_user_profiles`에 전문이 있다.)

#### 🔴 기본값이 `false`인 이유 — 그리고 NULL을 안 쓴 이유

「동의함」을 기본으로 두면 **선택 동의의 뜻이 사라진다.** 선례도 같다 — `marketing_alert`가 `default false`다.

`NULL`을 허용해 「아직 묻지 않았다 / 거절했다 / 동의했다」 셋으로 가르는 방법도 있었고 **쓰지 않았다.**
동작이 갈리지 않기 때문이다 — 「묻지 않았다」와 「거절했다」는 둘 다 *`user_id`를 붙이지 않는다*로 똑같이 끝난다.
반면 3상태는 송신 코드에 `NULL`이 참으로 평가되는지를 매번 따지게 만든다.
🔴 **동의 플래그에서는 애매함을 없애는 쪽이 「물어봤는지」를 기록하는 것보다 값지다.**

`NOT NULL`이라 기존 행도 즉시 `false`로 채워진다(PG11+라 테이블 재작성 없음). 그 값은 실제와도 맞는다 —
2026-09-14 현재 **아무도 동의한 적이 없고 송신 코드도 없다.**

⚠️ 나중에 「묻지 않았다」를 따로 세야 하면 그때 `NULL`을 허용하면 된다(되돌림이 `ALTER COLUMN DROP NOT NULL` 한 줄).

#### 권한

컬럼 ACL을 따로 만들지 않았다 — `user_profiles`의 테이블 SELECT 권한(`anon=r`·`authenticated=r`)이 그대로 덮고,
쓰기는 종전대로 `save-user-profile` EF(service_role)만 한다. **불변식 위반은 늘지 않는다**(실측).

#### 🔴 아직 이 컬럼을 바꿀 화면이 없다 — EF가 막고 있다

`save-user-profile`이 **하드코딩 허용목록**(`FIELD_MAP`)으로만 쓰고, `SELECT` 컬럼 목록도 하드코딩이다.
목록에 없는 키는 `if (key in body)` 루프에서 **조용히 버려지고 EF는 `success: true`를 돌려준다.**

🔴 **그래서 체크박스만 먼저 붙이면 「켜짐 → 저장됐다고 표시 → 새로고침하면 꺼짐」이 된다.**
동의 기록이 거짓이 되는 형태라 **이 회차에서는 화면을 붙이지 않았다.** 붙이려면 EF에 두 줄이 먼저 들어가야 한다.

```ts
// ① FIELD_MAP 에
usageLogConsent: { col: 'usage_log_consent', conv: toBool },
// ② GET 이 돌려주는 SELECT 컬럼 목록에
'usage_log_consent',
```

⚠️ EF는 직접 배포하지 않는다 — `supabase/functions/**`를 고친 PR을 병합하면 `deploy-functions.yml`이 배포한다(`CLAUDE.md` 원칙 31 · 2026-09-29).

#### 되돌리기

```sql
alter table public.user_profiles drop column usage_log_consent;
```

⚠️ 그때까지 기록된 동의 여부가 함께 사라진다.

### 2026-09-25 (B28) — `announcement_extras.unit_key` · `unit_key_source` 추가 (사진·평면도 ↔ 세대 행 묶음)

사진·평면도 한 행이 **어느 세대 행 묶음의 자료인지**를 저장한다. 그 전에는 잇는 키가 컬럼에도 코드에도 없었다(B25 조사 3).

**실행** (마이그레이션 `b28_extras_unit_key` · `b28_extras_unit_key_comment_composite`)

```sql
alter table public.announcement_extras
  add column unit_key text,
  add column unit_key_source text
    constraint announcement_extras_unit_key_source_chk
    check (unit_key_source in ('string_match','supply_list','image_link')),
  add constraint announcement_extras_unit_key_pair_chk
    check ((unit_key is null) = (unit_key_source is null));
```

(`COMMENT` 2건은 생략했다 — 마이그레이션에 전문이 있다.)

#### 값 규약

| 공고 | `unit_key` | 예 |
|---|---|---|
| 매입임대(건물 단위) | 건물 머리 키 `coalesce(nullif(btrim(building_name),''), address, '주소 정보 없음')` — 렌더러 `groupHousingUnits`와 같은 식 | `강남개포동(T&K개포)` |
| 단지형(주택형 단위) | `건물 머리 키 \|\| '::' \|\| coalesce(unit_group, unit_type)` | `아산탕정LH7단지::37B` |
| 카드 단위 자료 · 아직 못 이은 행 | `NULL` | 팸플릿 · 조감도 · 배치도 |

- `unit_key_source`: `string_match`(캡션 문자열 대조로 채움) · `supply_list`(공급주택목록·모집표로 확인) · `image_link`(이미지 연결 때 기록).
- 🔴 **주택형에 건물을 붙인 이유** — 아산 `…020726`은 「46형」이 배방15단지의 `unit_group`이면서 신창소화마을의 `unit_type`이다. 이름만으로는 1:1이 서지 않는다.

#### 백필 (같은 날, 한 트랜잭션씩)

- 매입임대 `photo`·`floorplan` 1,040행 중 한 건물로 좁혀지는 **815행**(B25 조사 3 ② 규칙 그대로 — 캡션 뒤쪽을 뗀 값 = 정규화한 `building_name`, 또는 ⊂ 정규화한 `address`).
- 단지형 `floorplan`에서 캡션의 주택형 토큰이 하나이고 같은 ID에서 **(건물, 주택형) 한 쌍**에만 맞는 **218행**.
  - 처음엔 주택형만으로 223행을 채웠다가, 두 건물에 걸린 5행을 `NULL`로 되돌리고 나머지를 `건물::주택형`으로 고쳤다.
- 🔴 B27의 죽은 210행(7/15 회차 17공고)은 채우지 않았다.
- 전부 `string_match`. 앞의 8개 컬럼 md5 `92d5f573…` 불변 · 행 수 2,016 불변.

#### 권한

컬럼 ACL을 따로 만들지 않았다 — 테이블 SELECT(`anon=r`·`authenticated=r`)가 그대로 덮는다. 쓰기는 service_role뿐이다.

#### 되돌리기

```sql
alter table public.announcement_extras
  drop constraint announcement_extras_unit_key_pair_chk,
  drop column unit_key_source,
  drop column unit_key;
```

⚠️ 채운 1,033행의 연결이 함께 사라진다. 화면은 키가 없으면 종전 갤러리로 돌아간다(대역 실측으로 확인).

### 2026-09-28 (B57) — 기반 공사: 표 7 · `housing_units` 칸 2 · 뷰 1

실행한 DDL 전문은 [`../ddl/2026-09-28_b57.sql`](../ddl/2026-09-28_b57.sql). 🔴 **기존 행의 값은 한 칸도 바꾸지 않았다** — 새 표·새 칸에만 썼다. 함수·트리거 변경 0. 화면(`index.html`)은 아직 아무것도 읽지 않는다.

| 항목 | 객체 | 적재 | 가드(한 트랜잭션 안) |
|---|---|---|---|
| ① 정책 분류 | `policy_classes`(standard 38 = B52 37분류 + 「정정 내용」 · user 9 = 화면 칩) · `policy_category_classes`(category 문자열 → 분류) · `policy_row_classes`(행 단위 덮어쓰기) · 뷰 `policy_category_unmapped` | 47 · 1,648(standard 730 + user 918) · 25(정책 10행) | category 730종 전부 standard 정확히 1 · user ≤ 2 · ⚠️·정정 내용·기타는 user 0 · 적재 뒤 DB 값 = 생성본(글자 단위 대조) |
| ② 사실 칸 | `housing_units.extracted_facts jsonb` · `extracted_by text`(짝 CHECK) | 608행(`B57-facts-v1`) | `extra_note` md5 `f822ed12…` 전후 불변 · 모든 `text` 조각이 그 행 `extra_note`의 부분 문자열 |
| ③ 유형 표준 | `housing_type_std`(13) · `housing_type_map`(`announcements` LH 11·MYHOME 10·SH 12 · `eligibility_criteria` 31 · `scoring_criteria` 2 = 66) | 13 · 66 | 세 표의 값 전부 매핑(미매핑 0) |
| ④ 게시물 링크 | `announcement_post_links` | 6(규칙 `B57-link-v1` — DDL 파일의 INSERT … SELECT 가 곧 규칙) | 기대 6쌍과 일치 |
| ⑤ 경로별 일정 | `announcement_apply_routes` | 21행 · 7공고(`B57-routes-v1`) | `*_text` 칸 전부 그 정책 행 `content_raw`의 부분 문자열 · 정책 category 가 모집일정 계열 |

- **RLS·권한** — 표 7개 모두 RLS on + `select to anon, authenticated using (true)` 하나 · 쓰기 정책 없음. ACL은 기본 권한대로 `anon=r`·`authenticated=r`(조회로 확인). 뷰 `policy_category_unmapped`는 `security_invoker` · `public, anon, authenticated` 전부 회수(service_role만). 불변식 `supabase/invariants/v3.2.sql` 위반 0.
- **FK** — `policy_row_classes`·`announcement_apply_routes` → `announcement_policies(id) on delete cascade`(정책 행을 지우면 따라 지워진다 — 막지 않는다). `announcements`에는 FK를 걸지 않았다(수집·정리가 행을 지울 때 막지 않도록).
- **새 category** — 분석 회차가 새 이름을 쓰면 `policy_category_unmapped`에 뜬다. `policy_category_classes`에 standard 1 + user 0~2를 넣는다.
- **`zipfit-backup`** — `schema_guard`는 새 이름을 알림으로만 통과시킨다(로컬 사전 실행 exit 0). 판단 매핑 6종은 `IRREPLACEABLE`에 더했다(zipfit-backup PR #17).

#### ③ RPC 하드코딩 이관 — 설계만(실행 안 함)

`get_announcements_deduped.sql:19`의 `housing_type <> ALL (ARRAY['임대주택 - 가정어린이집'])`를 다음으로 바꾸는 안이다. 🔴 목록 RPC라 원칙 29(anon `statement_timeout` · 공개 REST 200)로 재는 **단독 회차**에서 한다.

```sql
AND NOT EXISTS (SELECT 1 FROM public.housing_type_map m JOIN public.housing_type_std s ON s.name = m.std_type
                WHERE m.source_table = 'announcements' AND m.source = a.source
                  AND m.housing_type = a.housing_type AND NOT s.is_housing)
```

- 지금 `비주택`은 LH 「임대주택 - 가정어린이집」 한 값뿐이라 결과 집합은 같다. 달라지는 것은 **새 비주택 유형이 매핑 한 줄로 빠진다**는 것.
- ⚠️ 매핑이 없는 새 `housing_type`은 이 조건에 안 걸려 **목록에 남는다**(모르는 것을 숨기지 않는다).

#### 되돌리기

```sql
drop view  public.policy_category_unmapped;
drop table public.policy_row_classes, public.policy_category_classes, public.policy_classes,
           public.housing_type_map, public.housing_type_std,
           public.announcement_post_links, public.announcement_apply_routes;
alter table public.housing_units drop constraint housing_units_extracted_pair,
                                 drop column extracted_by, drop column extracted_facts;
```

⚠️ 표·칸·정책·함수·트리거 삭제는 `zipfit-backup` `schema_guard`가 **삭제로 읽는다** — 그날 백업을 `allow_removed` 입력으로 승인해야 한다. 🔵 넣을 문자열은 DB check(`db-migrations.yml` `check`)가 PR 요약에 「⚠️ … 사라짐으로 잡을 이름 n」 아래 한 줄로 찍는다(2026-12-09 · `migrate.py` `NAMES_SQL` — 되돌리기 전용 실행 안에서 적용 전·후 이름을 schema_guard 표기로 견준다 · 사라지는 것이 없으면 줄 0) — 그 줄을 그대로 붙여 넣는다.

### 2026-09-28 (B59) — `supply_org_period_trust` 신설 (공사 단위 접수기간 신뢰)

전문·초기 값·되돌리기: `supabase/ddl/2026-09-28_b59.sql`.

- **칸**: `supply_org` PK · `period_trust`(`ok`/`check`) · `checked_posts` · `wrong_posts` · `last_checked_on` · `note` · `recorded_by`.
- **RLS·권한**: RLS on + `anon, authenticated` SELECT 정책 하나(`using (true)`) · 쓰기 정책 없음. ACL은 기본 권한대로 `anon=r`·`authenticated=r`(조회로 확인).
  🔴 **SELECT 정책을 둔 이유**: 이 표를 읽는 `get_announcements_deduped()`가 `SECURITY INVOKER`라 anon이 부른다 — 정책이 없으면 표가 0행으로 보여 판정이 조용히 전부 false가 된다(`CLAUDE.md` 원칙 15). 요청서의 「anon 정책 없음이 기본」과 다르게 둔 자리다.
- **초기 6행**: 경상북도개발공사 `check` 10/10(B56) · `ok` 1/0 다섯(B59 표본 대조). 대조 불가 공사는 행 없음.
- **`zipfit-backup`**: `schema_guard`가 새 표·정책을 「추가」 알림으로 통과시킨다(로컬 모의 실행 exit 0). `backup.yml` env 변경 불필요.

### 2026-09-28 (B61) — `announcement_apply_routes.phase_text` 추가 (순위·차수 이름)

전문·되돌리기: `supabase/ddl/2026-09-28_b61.sql`.

- **칸**: `phase_text text NULL` — 순위·차수 이름(원문 부분 문자열). `route`는 뜻을 그대로 둔다(접수 **경로**). 차수는 경로와 다른 축이라 `route` CHECK를 넓히지도, 단지 칸 `site_text`를 빌리지도 않았다(B59 ⑤ 판정).
- **적재**: 경기북부 `…0713`·경남 `…0706` 각 2행(`route='현장'` · 「1순위 (우선)」·「1순위 (일반) ⋅ 2순위」 · `B61-phase-v1`). 가드 — 기존 21행 md5 불변 · 새 칸 값이 정책 행 부분 문자열 · ACL 불변.
- **권한**: 칸 추가라 테이블 ACL·RLS 정책은 그대로다.
- **`zipfit-backup`**: `schema_guard`가 칸 추가를 「추가」 알림으로 통과시킨다.

### 2026-09-29 (B62) — 뷰 `kukmin_rent_per_sqm_rank` 신설 (국민임대 단지별 ㎡당 월임대료 순위)

전문·되돌리기: `supabase/ddl/2026-09-29_b62.sql`.

- **읽는 것**: `housing_units` × `announcements` × `housing_type_map`(`std_type='국민임대'`) — 셋 다 anon이 이미 읽는 표다.
- **값**: 단지마다 `monthly_rent / area_sqm` 최저값 · 같은 단지가 여러 회차면 `announcement_date` 최댓값 회차. 단지 이름은 세대 머리 키(`building_name` → `address`)에서 끝 괄호 꼬리를 뗀 것(「구미옥계2」 = 「구미옥계2(6개동)」).
- **비교군**: 주소 앞 두 낱말(시·도 약칭 `경북` 등 4개는 정식 이름으로) · 5곳 이상 · `rank × 3 ≤ 비교군 수`면 `is_low`.
- **권한**: `security_invoker=true` · `revoke all … from public, anon, authenticated` 뒤 `grant select … to anon, authenticated`. ACL 조회 `{postgres=arwdDxtm,service_role=arwdDxtm,anon=r,authenticated=r}`.
- **원칙 29**: anon `statement_timeout` 3s 조건 `EXPLAIN ANALYZE` 실행 18ms · 공개 REST(anon 키, `net.http_get`) 200 · `is_low` 39행.
- **`zipfit-backup`**: `schema_guard`는 표·정책·함수·트리거만 대조한다 — 뷰는 대조 대상이 아니라 영향 없음(코드 변경 0).

## 함수 본문 변경 이력

권한·DDL과 달리 이쪽은 **파일 diff가 곧 기록**이다. 아래는 그 diff를 어디서 찾는지와
되돌리는 방법만 적는다.

### 2026-09-12 — `protect_detail_columns()`에 `region` 가드 추가

**무엇을.** 기존 15개 컬럼의 `coalesce(NEW.x, OLD.x)` 뒤에 블록 하나를 더했다.

```sql
IF NEW.region IS NOT NULL AND OLD.region IS NOT NULL
   AND NOT (NEW.region ~ '[0-9]' OR NEW.region ~ '(읍|면|동|리|로|길)')
   AND     (OLD.region ~ '[0-9]' OR OLD.region ~ '(읍|면|동|리|로|길)')
THEN
  NEW.region := OLD.region;
END IF;
```

🔴 **왜 축이 다른가.** 나머지 15개는 NULL로 덮이므로 `coalesce`가 걸린다. `region`은
`mapLHRow`가 `addr ?? (regionRaw || null)`로 만들어 **NULL이 되지 않고 「덜 정확한 값」
(`CNP_CD_NM` 지역본부명)으로 덮인다.** 그래서 「주소형인가」를 묻는 별도 술어가 필요했다.

**막는 방향은 하나뿐이다** — 주소형 → 지역본부명. 아래 셋은 그대로 통과한다.
INSERT(이 트리거는 `BEFORE UPDATE` 전용) · 지역본부명 → 지역본부명 · 주소형 → 주소형.

⚠️ **탈출구 `zipfit.allow_null_clear`가 이 가드도 함께 푼다.** 함수 맨 위에서 통째로
빠져나가는 구조이기 때문이며, 이름과 달리 NULL 소거 전용이 아니다.

**판정식의 근거.** LH가 실제로 보내는 `CNP_CD_NM` 25종(`전국`·`인천광역시 외` 포함)을
전수 대조해 **하나도 주소형으로 갈리지 않는 것**을 확인한 뒤 골랐다(2026-09-12).

**되돌리기.** 한 줄짜리 SQL은 없고, **직전 정의를 그대로 다시 실행하면 된다.**
직전 정의는 커밋 `54ca066` 시점의 `supabase/rpc/protect_detail_columns.sql`이다.

```
git show 54ca066:supabase/rpc/protect_detail_columns.sql
```

그 출력을 그대로 실행한 뒤 `md5(pg_get_functiondef(...))`가
`d1745de8f7153d888fde4450d088290e`인지 대조한다(변경 후는 `4181561ceaa9e0a26acb5b307f480de6`).
🔴 **`DROP TRIGGER`로 되돌리지 말 것** — 그러면 보호 대상 15개까지 함께 풀린다.

---

### 2026-09-12 — 취소공고 플래그 · 두 `target` CTE의 `LIMIT 1` 제거

한 회차에서 함수 **3개**를 손봤다. 같은 회차에 묶은 이유는 `get_announcement_group_ids`와
`get_announcement_blocks`가 **같은 결함을 각자 갖고 있어서** 한쪽만 고치면 조용히 어긋나기
때문이다.

| 함수 | 무엇을 | 변경 전 md5 | 변경 후 md5 |
|---|---|---|---|
| `get_announcements_deduped` | `cancel_keys` CTE + `has_cancel_notice` 컬럼 | `fa999d94a484a548ec50b294b5ab1e48` | `15457abee9717e4104f669d98b2ed7fa` |
| `get_announcement_group_ids` | VOLATILE → STABLE, `target`의 `LIMIT 1` 제거 | `24ddfd7e2a1958e822f1e7842dfaf087` | `32765df988b515646752bbf641bff368` |
| `get_announcement_blocks` | `target`의 `LIMIT 1` 제거 | `9b20f1f693a0a06a1242b87eacdd2008` | `2c4b8ccb19daa37f354c1cf355c15f3d` |

🔴 **`get_announcements_deduped`는 `CREATE OR REPLACE`로 안 됐다.** 반환 컬럼을 더하면
`cannot change return type of existing function`이 난다. `DROP` 뒤 재생성해야 하며, 이번엔
**하나의 `DO` 블록 안에서** 처리했다(단일 문이라 실패하면 통째로 롤백된다).

🔴 **`DROP`은 그 함수의 ACL도 함께 지운다.** 재생성 뒤 아래를 다시 실행해 원래 상태로
되돌렸다 — 재생성 전 `proacl`에 **PUBLIC EXECUTE가 있었고**, 권한을 좁히는 것은 이번
범위가 아니라 그대로 복원했다.

```sql
GRANT EXECUTE ON FUNCTION public.get_announcements_deduped(text, text, text)
  TO postgres, anon, authenticated, service_role;
```

⚠️ **본문을 손으로 옮겨 적지 않았다.** `pg_get_functiondef()`로 읽은 현재 정의를 DB 안에서
`replace()`로 고쳐 `EXECUTE`했고, 앵커가 정확히 1건이 아니면 `RAISE EXCEPTION`으로 멈추게
했다. 그래서 바뀌지 않은 부분은 바이트 단위로 종전과 같다.

**되돌리기.** 세 파일 모두 직전 정의가 커밋 `b1b3f74`에 있다.

```
git show b1b3f74:supabase/rpc/get_announcements_deduped.sql
git show b1b3f74:supabase/rpc/get_announcement_group_ids.sql
git show b1b3f74:supabase/rpc/get_announcement_blocks.sql
```

`get_announcements_deduped`만 되돌릴 때도 **`DROP` 뒤 재생성 + 위 `GRANT`**가 필요하다
(컬럼이 줄어드는 것도 반환 타입 변경이다). 나머지 둘은 그 출력을 그대로 실행하면 된다.
실행 뒤 `md5(pg_get_functiondef(...))`가 위 표의 「변경 전」과 같은지 대조한다.

---

### 2026-09-14 — `get_announcement_price_summary(text[])` 신설 (1층 요약 한 줄)

**새 함수다.** 카드 1층에 보증금·월세·전용면적 한 줄을 붙이려고 만들었다. 재료는
`housing_units`다 — `announcements.deposit_min` 등은 분석분이 전부 NULL이라 쓸 수 없다.

| | |
|---|---|
| 변경 전 md5 | (없음 — 이번에 신설) |
| 변경 후 md5 | `5bc539e6ebab50fd43a1f61f40da9203` |
| 파일 | `get_announcement_price_summary.sql` |
| EXECUTE | `postgres` · `anon` · `authenticated` · `service_role` (PUBLIC 없음 — 만든 자리에서 `revoke … from public, anon, authenticated` 뒤 필요한 역할에만 `grant`) |

🔴 **회차를 가르는 규칙이 프론트와 같아야 한다.** 한 그룹에 07·08·09월 세 회차가 섞여 있는
공고(김제하동)가 있고, 1층에 나가는 값이 지난 회차면 첫 화면부터 틀린다. 그래서 판정을
`index.html`의 두 곳과 **한 글자씩 맞췄다**:

- `roundInfoFor()` — `anyRevised || dates.size < 2`면 회차를 가르지 않고, 아니면 자기 행의
  `announcement_date`가 이번 회차다 → CTE `cur`
- `loadHousingUnits()` — `past.length > 0 && cur.length > 0`일 때만 갈라 보여주고, 이번 회차에
  세대정보가 하나도 없으면 그룹 전체를 쓴다 → CTE `cur_has` · `pick`

⚠️ **이 두 곳을 고치면 이 함수도 같이 고쳐야 한다.** 정본은 화면이고, 어긋나면 카드를 열었을
때의 수치와 1층 요약이 달라진다.

#### 🔴 한 회차 안에서 본문을 두 번 고쳤다 — 두 번째는 성능이다

1. **초판** — 이번 회차만 집계. 김제하동 6행이 세 회차로 갈리는 것을 못 보고 있었다.
2. **2판** — 이번 회차에 `housing_units`가 0행인 공고 2건이 요약에서 통째로 빠졌다(분석분
   10건 중 8건만 나왔다). 카드는 그럴 때 그룹 전체를 보여주므로 같은 폴백(`cur_has`)을 넣었다.
3. **3판(현재)** — 그룹을 `get_announcement_group_ids()`로 id마다 부르던 것을 집합 연산으로
   바꿨다. 🔴 **목록 1회분(842건)에 17.3초가 걸렸다**(EXPLAIN ANALYZE 실측). 그 함수는 호출마다
   `announcements`를 두 번 훑고 `announcement_dedup_key()`를 2,635행 전부에 건다. 집합으로 펴서
   **247.9ms**가 됐고(70배), **결과는 842건 전부 바이트 단위로 같다**(digest
   `3ed8dff6553c4a4a71587ecc66718bd3` 일치, 123행).

⚠️ **원칙 20의 「고치기 전에 덤프」를 이 함수에는 적용할 수 없었다** — 세 판 모두 같은 회차에서
태어났고 `main`에 있던 「변경 전」이 애초에 없다. 대신 위에 세 판의 경위를 남긴다.

**되돌리기.** 이 함수는 이번 회차에 생겼으므로 되돌림은 삭제다.

```sql
DROP FUNCTION public.get_announcement_price_summary(text[]);
```

🔵 **화면은 이 함수가 없어도 깨지지 않는다** — 호출이 실패하면 요약 줄 자리가 비고(캐시를
도로 비워 다음 렌더에서 다시 시도한다) 카드의 나머지는 그대로다.

---

### 2026-09-14 (3차) — `sh_collection_run_log` 신설 (SH 수집 런 로그)

SH 수집 1회 = 1행. 🔴 **지금까지 SH 런의 흔적이 어디에도 남지 않았다** — `collection_run_log`는
컬럼이 `lh_*`·`myhome_*`뿐이고, `cron.job_run_details`는 HTTP 요청이 큐에 들어간 것만 기록하며
(`succeeded` ≠ EF 성공), `net._http_response`는 약 6시간치만 남고, `collect()`의 `errors` 배열은
응답에만 담겨 사라졌다.

| | |
|---|---|
| 컬럼 | `id` · `run_at`(로그를 쓴 시각 = 런의 끝) · `started_at` · `total_pages` · `pages_failed` · `parsed` · `dedup_merged` · `upserted` · `hidden` · `visible` · `duration_ms` · `errors`(jsonb) |
| 인덱스 | `sh_collection_run_log_run_at_idx (run_at desc)` |
| 권한 | 🔴 `postgres` · `service_role`뿐. **`anon`·`authenticated`에 아무 것도 주지 않았다** |
| RLS | 켬 · 정책 0 |
| 보관 | **90일** — pg_cron jobid 16 `zipfit-purge-sh-run-log` `10 15 * * *`(UTC) |

🔵 **`anon` SELECT가 없어서 불변식 V6에 걸리지 않는다.** V6의 조건이 「정책 0 **그리고** anon
SELECT」라 권한을 안 주면 예외 목록에 넣을 필요 자체가 없다(`collection_run_log`가 V6에 걸려 있는
이유는 거기엔 anon SELECT가 있기 때문이다).

#### 🔴 미검출 횟수는 카운터 컬럼 없이 센다

「최근 N런에 안 보인 행」을 구하는 방법으로 셋을 놓고 골랐다.

| 안 | 왜 안 골랐나 / 골랐나 |
|---|---|
| 런마다 **본 ID 목록**을 담는다 | 정확하지만 표가 81×4/일로 커진다 |
| `announcements`에 **행별 카운터** | 🔴 수집이 매 런 건드리는 테이블이라 `region` 열화와 같은 구조가 된다. 보호 장치가 또 필요하다 |
| ✅ **런의 시작 시각과 `updated_at` 비교** | 🔵 **새 컬럼도 ID 목록도 필요 없다.** SH upsert는 목록에서 본 행을 전부 다시 쓰므로 `announcements.updated_at`이 곧 「마지막으로 목록에 보인 시각」이다 |

```sql
with ok_runs as (
  select started_at from public.sh_collection_run_log
  where pages_failed = 0 and errors = '[]'::jsonb and coalesce(upserted,0) > 0
)
select a.announcement_id,
       (select count(*) from ok_runs r where r.started_at > a.updated_at) as 미검출_횟수
from public.announcements a
where a.source = 'SH' and a.status <> '접수마감';
```

🔴 **`run_at`이 아니라 `started_at`으로 비교한다.** `run_at`은 로그를 쓴 시각(런의 끝)이고 그
런에서 본 행들의 `updated_at`은 그보다 **앞선다** — `run_at`으로 비교하면 방금 본 행까지
미검출로 센다. 2026-09-14 첫 런에서 실제로 그렇게 나왔다(81행을 막 upsert한 직후인데 전부 1).
고친 뒤: 떨어져 나간 6행 **2**, 지금 목록에 있는 12행 **0**.

⚠️ **`pages_failed > 0`이거나 `errors`가 비지 않은 런은 제외한다** — 「안 보였다」와 「못 봤다」를
가르기 위해서다. 이게 없으면 수집 장애가 마감으로 둔갑한다.

#### `started_at`은 트리거가 채운다 — EF를 다시 배포하지 않으려고

| 함수 | md5 | 파일 |
|---|---|---|
| `sh_run_log_fill_started_at()` | `d549aa462c2b336691e3b67ca3cc3a59` | `sh_run_log_fill_started_at.sql` |

⚠️ **생성 컬럼(`generated always as`)으로는 못 만든다** — `timestamptz - interval`이 STABLE이지
IMMUTABLE이 아니라 `42P17: generation expression is not immutable`로 거부된다. 그래서
BEFORE INSERT 트리거로 둔다. 🔵 `duration_ms`가 `startedAt`부터의 경과 시간 그대로라 런 시작이
정확히 복원되고, DEFAULT는 BEFORE ROW 트리거보다 먼저 적용되므로 `new.run_at`은 이미 채워져 있다.
🔵 호출자가 `started_at`을 직접 실으면 그 값을 존중한다(나중에 EF가 보내도 덮어쓰지 않는다).

**되돌리기.**

```sql
DROP TABLE public.sh_collection_run_log;              -- 트리거도 함께 사라진다
DROP FUNCTION public.sh_run_log_fill_started_at();
SELECT cron.unschedule('zipfit-purge-sh-run-log');
```

🔵 **EF는 되돌리지 않아도 된다** — `logRun()`이 실패를 삼키므로 표가 없으면 콘솔 에러만 남고
수집은 그대로 돈다.

---

### 2026-09-14 (4차) — SH 자동 마감 규칙 · `collection_run_log` anon SELECT 회수

#### `sh_auto_close_log` 신설 — 왜 표를 만들었나

되돌리기 어려운 UPDATE라 근거가 남아야 한다. 🔴 **「안 만들고 되는 길」을 먼저 봤고, 없었다.**

| 담을 것 | 유도 가능한가 |
|---|---|
| 이전 `status` | 지금은 전부 `'공고중'`이라 유도되지만(SH `mapStatus`가 두 값뿐), **`mapStatus`가 바뀌면 조용히 틀린다.** 유도 가능 ≠ 기록됨 |
| 닫은 시각 | 닫는 UPDATE가 `updated_at`을 밀어 남지만, 그 행이 목록에 다시 나타나면 **덮어써진다** |
| 미검출 횟수 | 🔴 **유도가 불가능하다** — 횟수를 `updated_at`(마지막으로 본 시각)에서 세는데 **닫는 UPDATE 자체가 그 `updated_at`을 파괴한다** |

마지막 하나가 결정적이라 표를 만들었다. 권한은 `postgres`·`service_role`뿐, RLS 켬 · 정책 0 → V6에 안 걸린다.

🔵 **「닫았다 열렸다」가 반복되면 같은 `announcement_id`로 행이 여러 개 쌓인다.** 다시 열린 사실은 따로 쓰지 않는다 — SH 스크랩이 `status`를 되돌리므로 **「close 행이 있는데 `announcements.status`가 다시 `'공고중'`이고 `updated_at > closed_at`」**이면 그 사이에 목록에 다시 나타난 것이다. **쓰기 경로를 늘리지 않고 유도된다.**

#### `sh_close_missing(p_threshold, p_dry_run)` 신설

| | |
|---|---|
| md5 | `e9117ae81a5bb4f2ebd36b2e127043d5` |
| 파일 | `sh_close_missing.sql` |
| EXECUTE | `postgres` · `service_role`뿐 (PUBLIC·anon·authenticated 없음) |
| 🔴 문턱 | **`p_threshold`의 기본값 8이 유일한 자리다.** SH가 하루 4회(00/03/06/09 UTC)라 8회 = 만 2일 |

🔵 **cron 잡은 인자 없이 부르고, 시험은 인자를 넘겨서 한다** — 그래서 시험하려고 문턱을 「임시로 낮췄다 되돌리는」 일이 없다. `p_dry_run=true`면 무엇이 닫힐지만 돌려주고 쓰지 않는다.

#### 🔴 왜 수집 EF가 아니라 pg_cron인가

직전 회차에 **삭제 잡을 수집에 얹지 않은 이유**는 「수집이 멈추면 그것도 멈춘다」였다. 여기는 **반대로 보일 수 있지만 결론은 같다**:

- 미검출 횟수가 **「성공한 런의 수」로 정의**되므로, 수집이 멈추면 `ok_runs`가 안 늘고 **아무것도 안 닫힌다**
- 즉 **안전성을 스케줄러가 아니라 판정식이 준다.** 언제 돌든 결과가 같다
- 그래서 되돌리기가 싼 쪽을 고른다 — `cron.unschedule` 한 줄이면 끝이고, **EF 재배포(2026-08-26 사고 구조)를 한 번 더 타지 않는다**

**pg_cron jobid 17 `zipfit-sh-close-missing` `20 0,3,6,9 * * *`(UTC)** — SH 수집 20분 뒤라 그 회차 런 로그가 이미 쓰여 있다.

#### 2026-09-14 시험 — 닫고 되돌렸다

| 단계 | 결과 |
|---|---|
| 기본 문턱 8로 실제 실행 | **0행** — 아무도 8회에 안 닿았다 |
| 문턱 2 · `p_dry_run=true` | **6행** 표시 · 쓰기 0 |
| 문턱 2 실제 UPDATE(트랜잭션 안) | SH 안마감 **18 → 12** · 마감기록 **6행**(전부 `threshold=2`) |
| `rollback` 뒤 | SH 안마감 **18** · 마감기록 **0행** · 마감 74 — **원상** |
| cron 프로브(1분 주기, 같은 명령) | `succeeded` · `return_message='0 rows'` · 0.004초 → 확인 뒤 `unschedule` |

⚠️ 여기서는 `return_message='0 rows'`가 **뜻이 있다** — 명령이 함수를 직접 `SELECT`하기 때문이다. `net.http_post`를 부르는 수집 잡들의 `'1 row'`와 다르다.

#### `collection_run_log` — anon SELECT 회수

```sql
revoke select on public.collection_run_log from anon, authenticated;
```

🔴 **예외 목록에 넣지 않고 권한을 걷었다.** 예외로 덮으면 다음에 진짜 문제가 생겨도 조용하다.
읽는 곳 확인(2026-09-14): 저장소 전체에서 이 표를 **읽는** 코드 0건, DB 안의 함수·뷰도 0건. 쓰는 곳은
`collect-announcements`의 insert 하나뿐이고 service_role로 돈다. ⚠️ RLS·정책은 안 건드렸다 — 어차피
RLS 켬 + 정책 0이라 anon은 **이미 0행을 보고 있었다**(권한만 남아 있던 것이다).

**되돌리기.**

```sql
SELECT cron.unschedule('zipfit-sh-close-missing');
DROP FUNCTION public.sh_close_missing(integer, boolean);
DROP TABLE public.sh_auto_close_log;
GRANT SELECT ON public.collection_run_log TO anon, authenticated;   -- 되돌릴 이유는 없다
```

⚠️ **이미 닫힌 행은 자동으로 안 열린다.** `sh_auto_close_log`의 `prev_status`로 되돌린다.
🔵 단, 그 공고가 SH 목록에 다시 나타나면 **다음 스크랩이 스스로 연다.**

### 2026-09-23 (B24) — `get_reanalysis_queue()`에 「같은 회차 완료분 제외」 한 줄

**무엇을.** `winner` CTE에 `d.apply_end`를 더하고, 맨 끝 `WHERE`에 `NOT EXISTS` 하나를 더했다 —
대표와 **같은 `apply_end`**의 그룹 구성원(`announcement_dedup_key(title)` 같음 · 숨김 제외)이 완료 계열
`announcement_analysis`(`완료`·`완료(보조 누락)`·`완료(판정 대기)`·`완료(소급)`)를 가지면 큐에서 뺀다.
⑨ 6장 분석률 산식(2026-09-23 개정 — 대표와 같은 `apply_end` 구성원)과 같은 축이다.
대표 `apply_end`가 NULL이면 `=`가 성립하지 않아 종전대로 남는다.

**실측(2026-09-23).** 적용 전 12건(16:03Z) → 적용 후 4건(16:04Z). 빠진 8건은 donor가 전부 같은 회차인
7건과 섞인 1건(양산대석 `…0817`)이고, 지난 회차 donor만 있는 4건(`…0687`·`…0690`·`…0694`·`…0822`)은 그대로다.
ACL(`postgres`·`service_role` EXECUTE)은 `CREATE OR REPLACE`라 그대로다. md5 `bb1c4032…` → `fa40c50b…`.

**되돌리기.** 직전 정의를 그대로 다시 실행한다.

```
git show 1159e0b:supabase/rpc/get_reanalysis_queue.sql
```

### 2026-09-25 (B26 · P1) — `get_announcements_deduped()` 열린 지난 회차 분리 · `best_schedule` 동률 꼬리키

**무엇을 (1) — P1.** `base` 앞에 CTE 셋을 더했다.
- `raw_base`: 종전 `base`에 `title_key`(= `announcement_dedup_key(title)`)와 `round_date`(정정이면 `first_announcement_date`,
  아니면 `announcement_date`)를 더한 것
- `title_winner`: 제목 키마다 대표 한 행(`winner` CTE와 같은 `ORDER BY`)
- `open_past_rounds`: 대표와 `round_date`·`apply_end`가 **둘 다** 다르고 `source='LH'` ∧ `status IN ('공고중','접수중')`인 회차

`base.dedup_key`는 그 회차에 속한 행(같은 `round_date`면 MYHOME 짝 포함)만 `title_key || '#' || round_date`이고 나머지는
종전과 같은 `title_key`다. 뒤의 CTE 7개는 손대지 않았고 그대로 새 키를 따른다. 반환 타입 불변 · ACL 불변.
적용 시점(2026-09-25 03:09Z) 걸린 것은 군산나운4 `…020801`+`21309_1` 한 그룹이다.

**무엇을 (2) — 동률 꼬리키.** `best_schedule`의 `array_agg(… ORDER BY created_at DESC)` 8개에 `id DESC`를 더했다.
`created_at`까지 같은 형제 행(MYHOME 다블록 한 배치)이 있어, 어느 행의 값이 뽑히는지가 실행 계획에 따라 갈렸다.
P1을 넣자 계획이 바뀌어 접수마감 카드들의 `building_name`이 다른 블록 이름으로 바뀌는 것으로 드러났다.
꼬리키가 없는 종전 식을 같은 데이터에 두 번 돌리면 한 번은 `id ASC`와, 한 번은 `id DESC`와 같았다(03:15Z · 03:18Z) —
고정된 「종전 값」은 없었다. 방향은 `best_location`과 같은 `id DESC`다(건물명과 표지 주소가 같은 블록 행에서 온다:
건물명이 2종 이상인 146그룹 중 `id DESC` 142 · `id ASC` 29).

**검증(03:17:52Z, 한 번의 조회).** 「종전 정의 + 같은 꼬리키」를 같은 쿼리 안에서 계산해 새 함수와 대조했다 —
905 → 906, 늘어난 ID는 `…020801` 하나, 나머지 905행은 15개 필드까지 같다(`…020822` 포함) · `has_cancel_notice` 참 2건 불변.
md5 `50a0357c…` → `819f1443…`(= 이 파일).

**되돌리기.** 직전 정의를 그대로 다시 실행한다(반환 타입이 같아 `CREATE OR REPLACE`로 된다).

```
git show d5a6791:supabase/rpc/get_announcements_deduped.sql
```

---

### 2026-09-25 (B30) — `get_announcements_deduped()` 취소공고 배지에 회차 조건(제목 키 + `apply_end`)

**무엇을.** 두 자리만 바꿨다.
- `cancel_keys`: `dedup_key` 대신 `title_key`로 짝을 찾고, 취소공고의 `apply_end`를 함께 담는다(`orig_title_key`·`cancel_apply_end`).
- `has_cancel_notice`: 제목 키가 같고 **`apply_end`가 같을 때만** 참. 어느 한쪽 `apply_end`가 NULL이면 종전처럼 제목만 본다.

`title_key`를 쓰는 까닭은 P1(B26)으로 떼어진 회차(`dedup_key`에 `#회차날짜` 꼬리)도 짝이 되게 하려는 것이다.
반환 타입 불변 · ACL 불변 · 나머지 CTE 불변.

**왜.** 제목 키만 보면 배지가 그룹 대표(최신 회차)에 붙었다. 적용 시점에 참이던 2건(태백철암1 9/14 `21199_1` ·
청주지북A4 6/5 `…020066`)은 둘 다 **다른 회차**였다 — 취소공고 `…020645`(마감 10/14)·`…020011`(마감 5/29)의
대상 회차는 마감일이 같은 앞 회차이고, 그 회차는 목록 대표가 아니다.

**화면 거울.** `index.html`의 `zfPairedCancelIds`(짝 있는 취소행을 목록에서 뺀다) · `zfCheckDedupMirror` ·
`zfResolveSavedCards` · `cancelNoticeBadge`가 같은 규칙(`zfCancelEndMatch`)을 쓴다. 같은 커밋이다 —
배지만 고치면 「배지 없음 + 취소행도 빠짐」으로 취소 사실이 화면에서 사라진다.

**검증(10:07:12Z, 한 번의 조회).** 옛 정의와 새 정의(`pg_temp` 사본)를 같은 쿼리에서 대조 —
행 906 = 906 · ID 집합 차 0 · `has_cancel_notice`를 뺀 전 칸 같음 · `has_cancel_notice` 참 2 → 0.
md5 `819f1443…` → `72da7fa5…`(= 이 파일).

**되돌리기.** 직전 정의를 그대로 다시 실행한다. 🔴 화면(`index.html`)도 함께 되돌려야 거울이 맞는다.

```
git show cab3a16:supabase/rpc/get_announcements_deduped.sql
```

---

### 2026-09-25 (H1) — `get_announcements_deduped()` `cancel_keys`를 `MATERIALIZED`로 (anon statement timeout 긴급 수정)

**무엇을.** `cancel_keys AS (` → `cancel_keys AS MATERIALIZED (` 한 자리와 주석 두 줄. 식·반환 타입·ACL 불변.

**왜.** B30 적용(10:15Z) 뒤 비로그인 목록이 비었다 — `rpc/get_announcements_deduped` HTTP 500, Postgres 로그
`canceling statement due to statement timeout`(10:31Z · 10:32Z · 13:16Z). `anon`의 `statement_timeout`은 **3s**다.
B30이 `has_cancel_notice`를 `title_key`+`apply_end` 조건의 EXISTS로 바꾸자 플래너가 `cancel_keys`를 인라인해,
대표행 906개마다 `base` 3,066행을 다시 훑는 상관 서브쿼리(`loops=906`)가 됐다. 한 번만 계산하면 2행짜리 집합이다.

**검증(13:25Z, postgres · 한 번의 조회).** 옛 정의 ↔ 새 정의(`pg_temp` 사본) 전 칸 `EXCEPT ALL` 양방향 0 ·
906 = 906 · 인자 3종(`'서울특별시'` · `'국민임대'` · `'정정공고'`)도 차 0.
**속도(anon · `statement_timeout='3s'` · 전 컬럼).** 1,842ms → **177ms**, 전 행 md5 `a9799b7c…` 전·후 같음.
`EXPLAIN ANALYZE` 실행 1,734ms(claude.ai 실측) → **155ms**.
**운영.** 공개 REST(anon 키) 200 · 906행 · Edge 500은 적용(13:25:30Z 무렵) 뒤 0(마지막 500 13:21:49Z).
md5 `72da7fa5…` → `b6b88a8a…`(= 이 파일). 마이그레이션 `h1_cancel_keys_materialized`는 라이브 정의가
`72da7fa5`일 때만 그 한 조각을 바꾸도록 가드했다.

**되돌리기.** 직전 정의를 그대로 다시 실행한다(의미가 같아 화면 거울과 무관하다).

```
git show 3e82cb0:supabase/rpc/get_announcements_deduped.sql
```

### 2026-09-28 (B59) — `get_announcements_deduped()` 칸 둘 추가 · 비주택 제외를 표준 조회로

- **바뀐 것**: ① 반환 칸 끝에 `apply_end_confirmed`(date) · `apply_period_check`(boolean) ② `raw_base`의 `housing_type <> ALL (ARRAY['임대주택 - 가정어린이집'])` → `housing_type_map`·`housing_type_std.is_housing = false` `NOT EXISTS`(B57 ③ 설계안) ③ `LEFT JOIN supply_org_period_trust`.
- **반환형이 바뀌어 `DROP FUNCTION` → `CREATE`** 했다. 같은 트랜잭션에서 `anon`·`authenticated`·`service_role` EXECUTE를 다시 줬고 ACL이 종전과 같음을 가드로 확인했다(PUBLIC 포함).
- **검증(한 트랜잭션 안 전후 비교)**: 카드 906 = 906 · 대표 ID 집합 diff 0 · 기존 62칸 값 변화 0(`to_jsonb(new) - 새 칸 = to_jsonb(old)`) · 판정 true 6. anon `statement_timeout` 3s 조건 `EXPLAIN ANALYZE` 전 148~172ms / 후 150~155ms · 공개 REST(anon 키, pg_net 경유) 200 · 906행.
- **md5**: 전 `7b61f7e7…` → 후 `bc563416…`(= 이 파일).
- **되돌리기**: 이 파일의 직전 커밋 정의로 `DROP` → `CREATE` → 세 역할 EXECUTE 재부여. 화면은 새 칸을 읽지 않으므로 되돌려도 화면 영향 0.

### 2026-09-29 (코드 회차 3) — `get_announcements_deduped()` LH 다단지 단지명을 같은 회차 세대 행으로

- **바뀐 것**: CTE 셋(`same_round_units` · `same_round_complex` · `complex_name`) + `building_name` 출력 한 줄(`COALESCE(cn.building_name, …)`) + `LEFT JOIN complex_name`. 반환형·다른 칸은 그대로라 `CREATE OR REPLACE`(ACL 불변 확인).
- **규칙**: 대표 LH ∧ EF 접미 「 외 N개 단지」 ∧ 대표와 같은 `apply_end` 구성원에 세대 행 → 단지 키(건물 머리 키에서 꼬리 「(N개동)」만 뗌)를 세어 **접미 수와 다르고 2 이상일 때만** 「A 외 N-1개 단지」로 바꾼다. A = 종전 이름이 단지 키와 공백 무시 부분 일치하면 그대로 · 아니면 대표 주소 시군구의 단지 · 아니면 구성원 ID 순 첫 단지.
  - 🔴 괄호 꼬리를 통째로 떼지 않는다 — 제주 `…0804` 「(H-1BL)」·「(H-2BL)」이 합쳐져 3 → 2가 됐다(설계 중 실측).
  - ⚠️ 「완료 계열 분석」은 `announcement_analysis`가 anon에 닫혀 있어(INVOKER 함수) 같은 회차 세대 행 존재로 본다 — 접미 카드 중 같은 회차 세대 행이 있는 것은 전부 같은 회차 완료 계열(2026-09-29 실측).
- **결과**: 바뀐 카드 2 — `…0667` 「보성운곡 국민임대 외 4개 단지」 → 「보성회정 외 3개 단지」 · `…0734` 「영암용앙2 외 6개 단지」 → 「영암용앙2 외 5개 단지」. `region_names`·`block_count`는 손대지 않았다(두 카드 모두 같은 회차 구성원 지역과 이미 같다).
- **검증(적용 트랜잭션 안 · anon 역할)**: 911 = 911행 · 두 카드 밖 909행 전 칸 md5 불변 · 두 카드의 다른 칸 불변 · 115ms(anon 3s) · 공개 REST(anon 키, pg_net) 200 · 911행.
- **md5**: 전 `7c2d92c6…` → 후 `107e74df…`(= 이 파일). 적용 2026-09-29 06:11:53 UTC.
- **되돌리기**: 이 파일의 직전 커밋 정의로 `CREATE OR REPLACE`(반환형 같음 — DROP 불필요).

### 2026-09-29 (매입 홍보물 회차 3) — `get_announcements_deduped()` 다단지 대표 이름이 단지 키에 없을 때도 고른다

- **바뀐 것**: `same_round_complex.lead_found`에 한 갈래 — 종전 이름의 첫 한글 덩어리(2자 이상)가 단지 키에 들어 있으면 같은 단지로 본다. `complex_name`의 조건에 `OR NOT lead_found` — 단지 수가 같아도 대표 이름이 같은 회차 단지 키에 없으면 대표를 고른다(고르는 규칙은 코드 회차 3 그대로).
- **먼저 센 것(2026-09-29)**: 공백 무시 부분 일치만으로는 「없음」이 7장(활성 6 · 마감 1)이었고 그중 셋이 대조군(원주무실 · 아산 · 전주완주)이었다 — 같은 단지를 EF 이름과 세대 행 이름이 다르게 적은 것(「원주무실(7) 국민임대」↔「원주무실7」 · 「아산탕정2-A7BL」↔「아산탕정LH7단지」 · 「경산하양 A-3블록」↔「경산하양3」 · 「인천서창 14BL」↔「인천서창 14단지」 · 「효자5국민임대 B1블록」↔「전주효자5」 · 「춘천퇴계(7)」↔「춘천퇴계7」). 첫 한글 덩어리 갈래를 더하면 **활성 0 · 마감 1**(군산 `…0663`).
- **결과**: 바뀐 카드 1 — `…0663`(접수마감) 「군산신역세권 A-3블록 국민임대주택 외 4개 단지」 → 「군산내흥3 외 4개 단지」.
- **검증(적용 트랜잭션 안 · anon)**: 911 = 911행 · 나머지 910행 전 칸 md5 불변 · 대조군 10장(원주무실·구미구평·아산·울산·전주완주·양산·부산금곡·제주 + 코드 회차 3 두 장) 이름 불변 · 121ms(anon 3s) · 공개 REST(anon 키) 200 · 911행.
- **md5**: 전 `107e74df…` → 후 `7a8fc149…`(= 이 파일). 적용 2026-09-29 06:45:45 UTC.
- **되돌리기**: 이 파일의 직전 커밋 정의로 `CREATE OR REPLACE`.
