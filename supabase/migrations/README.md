# `supabase/migrations/` — DB 스키마·함수 변경은 이 폴더 + PR 병합으로만

> 2026-09-30 신설 (우편함 「운영 — DB 함수·스키마 변경도 PR 병합 = 적용」). 워크플로 `.github/workflows/db-migrations.yml` · 스크립트 `.github/db/migrate.py`.
> 🔴 **병합이 적용이다.** Claude Code는 SQL을 여기 쓰고 PR을 병합할 뿐, 관리 API로 운영 DB에 DDL을 직접 보내지 않는다.
> **데이터 INSERT/UPDATE/DELETE는 대상이 아니다** — 종전대로 관리 API(`CLAUDE.md` 「컨테이너 환경 메모」)로 쓴다.

## 흐름

| 때 | 하는 일 | 실패하면 |
|---|---|---|
| PR (이 폴더·`supabase/rpc/`·`.github/db/`·워크플로가 바뀜) | `migrate.py check` — 아직 적용 안 된 파일을 **되돌리기 전용** 트랜잭션으로 실제 DB에서 돌린다 | PR 체크 빨강 · 🔴 **빨간 체크의 PR은 병합하지 않는다** |
| `main` push (이 폴더가 바뀜) | `migrate.py apply` — 아직 적용 안 된 파일을 하나씩, **파일마다 한 트랜잭션**으로 적용하고 적용 기록을 같은 트랜잭션에 남긴다 | 라벨 `db-apply` 이슈가 열린다(통과하면 스스로 닫힌다) |
| `workflow_dispatch` (main) | `apply` 재실행 — 기록된 파일은 건너뛴다 | 〃 |

### check 가 보는 것 (전부 통과해야 초록)
1. 파일 규칙(아래) 위반 0.
2. 적용 SQL이 끝까지 돈다 — 맨 끝에서 결과를 담은 예외(`ZIPFIT_CHECK_RESULT`)를 일부러 던져 요청 전체를 롤백시킨다(관리 API는 요청 하나 = 트랜잭션 하나, 예외면 400으로 전체 롤백).
3. 🔴 **되돌리기 전용 증명** — 실행 전·후 스키마 지문(`public`·`zipfit_ops`의 함수 정의 md5·ACL·SECURITY DEFINER·설정·설명, 표·열·정책·트리거)이 같다. 다르면 빨강 — 병합하지 말고 먼저 확인한다.
4. 불변식(`supabase/invariants/`의 최신 번호 파일 — 2026-10-13부터 `migrate.py`가 저절로 고른다 · 판 번호를 여기 적지 않는다 — 2026-11-09 「지금 v3.13」으로 낡아 있었다) 위반 수가 적용 전보다 늘지 않는다.
   - 🔵 2026-11-12 — 파일이 둘 이상이면 **파일마다 적용 직후**에도 센다(apply 와 같은 이름 순 · 같은 기준 「직전 파일 뒤 값」). 한 파일에서라도 늘거나 불변식이 돌지 못하면(42P01 등) 빨강 — #981 두 파일이 끝에서는 0이라 초록이었는데 apply 는 첫 파일에서 멈췄다(#982).
5. `-- zipfit:anon` 줄마다 `anon` 역할 · `statement_timeout = 3s`로 돌려 3초 안에 끝난다.
   - 🔵 2026-10-14 — 같은 트랜잭션에서 **적용 전·후**를 각각 3번 재 중앙값을 견준다: 후/전 > 1.5배 ∧ 100ms 넘게 늘면 실패 · 최상위 노드(EXPLAIN)가 `Function Scan`으로 바뀌면 ⚠️(SQL 함수 인라인이 막힌 표지 — PR #507 `SET search_path` 330 → 815ms가 「3초 안」으로는 초록이었다). 새 함수를 부르는 줄은 전에 돌지 못해 비율 없이 3초만 본다.
6. 파일이 건드린 함수마다: DB 정의 md5 = `supabase/rpc/<이름>.sql` 사본(`zipfit_ops` 함수는 `supabase/rpc/zipfit_ops/<이름>.sql` · 선언은 `zipfit_ops.<이름>(인자)`) · ACL·SECURITY DEFINER = 파일 머리의 선언 · 같은 이름 함수 1개.
- ⚠️(실패 아님 · 2026-10-17) 역할·DB 설정을 바꾸는 꼴(`ALTER ROLE/USER/GROUP` · `ALTER DATABASE … SET` · `pg_db_role_setting`) — PostgREST가 요청마다 다시 거는 설정이라 이 체크(관리 API)로는 재지 못한다. 값은 단위 없는 수로 쓴다(`work_mem = 4096`) — `'4MB'`는 PostgREST가 `4mb`로 걸어 22023이 났다(2026-10-17_08 → _09).
- ⚠️(실패 아님 · 2026-12-09) **사라질 이름** — 되돌리기 전용 실행 안에서 적용 전·후 정책·함수·트리거·표·칸 이름(public · zipfit_ops)을 `zipfit-backup` `schema_guard` 표기(`POLICY public.t.pol` · `FUNCTION public.fn` · `TRIGGER trg` · `TABLE public.t` · `COLUMN public.t.c`)로 견줘, 사라지는 것이 있으면 PR 요약에 개수와 「병합한 날 백업 `allow_removed`에 넣을 한 줄」을 찍는다(표가 사라지면 그 칸은 따로 적지 않는다 · 겹이름 함수는 이름이 하나라도 남으면 사라짐 아님 — schema_guard와 같다). 병합한 날(UTC) 18:00 정기 백업 전에 그 줄로 백업을 승인 실행한다 — 안 하면 그날 백업이 실패한다(#54 · 2026-12-08_06). apply는 바뀌지 않는다.

### apply 가 보는 것
- 적용 기록 `zipfit_ops.schema_migrations`(파일명 · sha256 · 적용 시각 · 커밋 · 실행 URL)에 있는 파일은 건너뛴다 — **같은 커밋을 다시 돌려도 다시 적용되지 않는다.**
- 기록된 파일이 나중에 바뀌면(sha256 다름) 아무것도 적용하지 않고 실패한다 — **적용된 파일은 고치지 않는다. 새 파일을 더한다.**
- 트랜잭션 안에서 불변식 가드(위반 수가 늘면 예외 → 전체 롤백)와 `-- zipfit:anon` 줄(3초)을 함께 돈다.
- 적용 뒤 관리 API로 다시 읽어 check 6번과 같은 대조를 한다. 이미 커밋된 뒤라 실패하면 이슈만 열린다 → 「긴급 되돌리기」.
- 🔵 2026-10-17 — **끝에 공개 REST 확인**: 화면과 같은 길(anon 키 · `POST /rest/v1/rpc/get_announcements_deduped` 인자 없음)로 한 번 — 200 ∧ 행 수 > 0 이 아니면 실패 → `db-apply` 이슈(5초 쉬고 최대 3번 · 한 번이라도 통과면 통과). 적용할 파일이 없는 재실행·중간 실패에도 돈다. 관리 API는 PostgREST를 거치지 않아 역할 설정 같은 것이 깨져도 위 대조가 초록이기 때문이다(`CLAUDE.md` 원칙 29를 장치로).
- 적용 기록 표는 스크립트가 트랜잭션 맨 앞에서 만든다(있으면 그대로). `public` 밖이라 백업 덤프(`--schema=public`)·`schema_guard`·REST에 보이지 않는다.

## 파일 규칙

- 이름: `YYYY-MM-DD_NN_소문자_이름.sql` — apply는 **적용 기록이 없는 파일을 이름 순으로** 적용한다(이미 적용된 파일보다 이름이 앞서도 기록이 없으면 그때 적용된다 — 2026-10-30 #781 `2026-10-29_03`·`_04`가 `2026-10-30_01` 뒤에 적용됨). 🔴 그래서 다른 PR 위에 쌓인 가지의 파일은 **병합 직전 그날 날짜·다음 번호로 이름을 고쳐** 이름 순서 = 적용 순서를 지킨다(아직 적용 안 된 파일만 — 적용된 파일은 고치지 않는다).
- 🔴 **트랜잭션 제어를 쓰지 않는다**(`BEGIN`·`COMMIT`·`ROLLBACK`·`SAVEPOINT` 등) — 쓰면 되돌리기 전용 체크가 성립하지 않는다. 트랜잭션은 워크플로가 만든다.
- 트랜잭션 안에서 못 도는 것 금지: `CONCURRENTLY` · `VACUUM`.
- `set role` · `zipfit.check` · 적용 기록 표를 파일에서 건드리지 않는다(검사가 쓰는 자리).
- 마지막 문장은 `;`로 끝난다.
- 🔴 **함수를 건드리면(`create`·`drop`·`alter`·`comment`·`grant`·`revoke … on function`) 머리에 선언을 둔다** — 없으면 체크가 빨강이다.
  ```sql
  -- zipfit:function get_announcement_blocks(text) acl={=X/postgres,postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres} secdef=false
  -- zipfit:dropped 옛_함수(text)                      -- 지운 함수(rpc 사본도 함께 지운다)
  -- zipfit:anon select * from get_announcement_blocks('2015122300020838')   -- 화면이 부르는 함수면 더한다
  ```
  - 인자는 타입만(`pg_proc`의 `oid::regprocedure` 꼴) · ACL은 적용 뒤 `proacl::text` 그대로(PUBLIC 없음이면 `=X/postgres`가 빠진다) · ACL이 기본값(NULL)이면 `acl=null`.
- 🔴 **함수 정의를 바꾸면 같은 PR에서 `supabase/rpc/<이름>.sql` 사본도 바꾼다** — 사본은 `pg_get_functiondef()` 출력 그대로다(`CLAUDE.md` 원칙 20). 체크가 「적용 뒤 정의 md5 = 사본 md5」를 되돌리기 전용 트랜잭션 안에서 본다. 원칙 20의 「고치기 전 현재 정의를 먼저 커밋」은 그대로다 — 앞 커밋에 옛 정의, 뒤 커밋에 새 정의.
- 설명(`comment on`)은 `pg_get_functiondef()`에 나오지 않는다 — 사본을 바꿀 필요가 없다.
- 🔴 **표를 통째로 다시 쓰는 DDL을 쓰지 않는다 — 생성 칸 다시 계산은 `SET EXPRESSION` 금지, 키가 바뀌는 행만 `UPDATE … SET <원 칸> = <원 칸>`**(2026-12-01 · 우편함 「코드·운영 — 마흔둘째」 1). `ALTER COLUMN … SET EXPRESSION`·`… TYPE`·`ADD COLUMN … GENERATED … STORED`·휘발성 `DEFAULT` 칸 추가·`SET LOGGED/UNLOGGED/TABLESPACE`·`CLUSTER`는 표를 다시 쓰며 배타 잠금을 잡아 그동안 공개 읽기가 막힌다 — 마흔한째 첫 판 `set expression`이 되돌리기 전용 체크 24.6초 동안 공개 목록 RPC를 500으로 만들었다. 체크가 아직 적용 안 된 파일에서 이 꼴을 찾으면 ⚠️(실패 아님 · `.github/db/migrate.py` `TABLE_REWRITE_WARN`) — 꼭 필요하면 요청서에 잠금 시간 실측과 함께 적는다. 🔵 2026-12-14부터 체크가 글 꼴과 따로 **실측**도 한다 — 되돌리기 전용 트랜잭션 안 적용 전·후 `pg_class.relfilenode`가 바뀐 표(public · zipfit_ops 표·구체화 뷰 · TRUNCATE 포함 · 새로 만든 표 제외)를 크기와 함께 ⚠️로 적고, 글 꼴 ⚠️ 없이 실측으로만 잡히면 「🔎 글 꼴 ⚠️ 없이」를 붙인다(`RELFILE_SQL` · 동적 SQL 안 다시 쓰기도 잡힘).

## 🔴 긴급 되돌리기

1. **기본** — 이전 정의로 되돌리는 **새 파일**(`…_NN_revert_<이름>.sql`, 옛 정의는 `git show <커밋>:supabase/rpc/<이름>.sql`)과 사본 되돌림을 한 PR로 → 체크 초록 → 병합 → 적용. 적용된 파일을 지우거나 고치지 않는다.
2. **화면이 멈춘 급한 경우** — 다운님 확인을 받고 관리 API로 1번의 SQL을 직접 보낸다. 그 뒤 **같은 SQL을 1번 경로로 저장소에 올린다**(적용은 한 번 더 돌지만 같은 정의라 결과가 같다) — 저장소와 DB가 갈린 채 두지 않는다.
   - 🔴 적용 직후 공개 REST가 전부 실패하면(사용자 화면이 깨짐 — apply 끝 공개 REST 확인이 ❌) **다운님 확인을 기다리지 않고 전 상태로 되돌린 뒤 사후 보고한다**(다운님 승인 2026-10-17 · `CLAUDE.md` 원칙 32). 되돌림에 새 변경을 섞지 않는다.

## `supabase/ddl/` 과의 관계

`supabase/ddl/`은 2026-09-30 이전 회차가 관리 API로 직접 보낸 SQL의 **기록**이다(배포 경로 아님). 이제부터 스키마·함수 변경은 이 폴더로 온다. 데이터 쓰기 기록은 종전대로 둘 수 있다.
