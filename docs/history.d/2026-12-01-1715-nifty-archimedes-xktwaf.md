# 2026-12-01 — 코드·운영 마흔둘째: 표 다시 쓰기 DDL ⚠️ · 화면 점검 push 에서 접근성·블록 줄 빼기 · 처음 보는 공급기관 ℹ️

우편함 「코드·운영 — 마흔둘째」(마흔한째 SET EXPRESSION 사고 후속).

1. `supabase/migrations/README.md` 파일 규칙에 「표를 통째로 다시 쓰는 DDL을 쓰지 않는다 — 생성 칸 다시 계산은 바뀌는 행만 UPDATE」 한 줄. `.github/db/migrate.py` `TABLE_REWRITE_WARN` — 아직 적용 안 된 파일에서 `ALTER COLUMN … SET EXPRESSION` · `… TYPE` · `ADD COLUMN … GENERATED … STORED` · 휘발성 함수 `DEFAULT` 칸 추가 · `SET LOGGED/UNLOGGED/TABLESPACE/ACCESS METHOD` · `CLUSTER`를 찾으면 ⚠️(실패 아님 · 역할 설정 ⚠️와 같은 자리). 적용된 파일 중 그 꼴 = 2(2026-10-17_07 GENERATED STORED · 2026-10-22_01 SET EXPRESSION) — 적용된 파일은 다시 안 뜬다.
2. 화면 점검 접근성(a11y)·블록 줄(block_line)을 push(병합 뒤 배포본) 실행에서 뺀다 — ⏭ 한 줄 · 매일(pg_cron dispatch)·수동·화면 파일 PR 실행에서는 그대로(`SCREEN_EVENT` · `HEAVY_ON`).
3. 운영 점검 ℹ️ `new_supply_org` — supply_org 가 알려진 목록(`KNOWN_SUPPLY_ORGS` · 2026-12-01 DB distinct 22종) 밖이면 기관 이름·행 수. 지금 0 · 목록에서 군산시를 빼고 돌리면 ℹ️ 「군산시 1행」.
4. 트리거 정의 사본 대조는 스물여덟째(#1338 `trg_copy`)에 이미 있다 — 지금 9개 같음 · 사본 한 줄을 BEFORE→AFTER 로 바꿔 판정하면 2건 빨강.
