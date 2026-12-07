# 2026-12-07 — 코드·운영: 「세대 목록 상태」 안 B DDL + 재생을 맞춤 SQL PR check 로 + 문지기 LH 경로 밖 거절 확인

우편함 「코드·운영 — 「세대 목록 상태」 안 B DDL(unit_list_state · unit_fixed_at · 근거 policy id 둘) + 소급 … — 화면 0 · 병합까지」. 사용자 화면 0.

## 1. DDL — `supabase/migrations/2026-12-07_01_unit_list_state.sql`

- `announcements` 에 칸 넷: `unit_list_state`(listed · per_wave · at_contract · reference · none · NULL=미분석 — check) · `unit_list_policy_id` uuid · `unit_fixed_at`(공고 · 계약 · NULL — check) · `unit_fixed_policy_id` uuid. 칸마다 주석.
- 외래 키 없음(재분석이 정책 행을 지우고 다시 쓰는 길을 막지 않게). 기본값 없는 NULL 칸이라 표 다시 쓰기 0 — 적용 전후 relfilenode · 행 수 가드.
- 권한: 표 단위 `anon=r` 그대로라 화면이 새 칸을 읽을 수 있다. 목록 RPC 반환형은 그대로.
- 소급(데이터 쓰기)은 적용 뒤 관리 API 로 — 별도 이력 파일.

## 2. 재생을 PR check 로

- `scripts/lh-notice-replay.py --def-from supabase/rpc` — 사본 정의를 `pg_temp.zf_replay_*` 함수로 만들어 부르고 DO 블록 끝 예외로 되돌린다(DB 쓰기 0 · 남는 함수 0 실측).
- `.github/workflows/db-migrations.yml` check 에 「맞춤 규칙 재생」 단계 — `lh_notice_pick.sql` · `lh_cutoff_notice_pick.sql` 사본 · 재생 도구 · 고정 자료 · `zf-call.py` 를 바꾼 PR 만 DB 를 부른다.
- `scripts/zf-call.py` — 환경 변수 `SUPABASE_ACCESS_TOKEN` 이 있으면(Actions) 관리 API 헤더로 싣는다(`migrate.py` 와 같은 꼴 · 출력 가림). 컨테이너는 종전대로 프록시 주입.
- 시험: 사본 정의 20/20 · DB 현행 20/20 · 일부러 망친 사본(「모집」→「모집XX」) 18/20(#마감 놓침 3 — 빨강이 서는지 확인) · zf-call 17/17.

## 3. 문지기 확인(run 614 · 코드 변경 0)

- 함수 로그(`function_edge_logs`): `lhapplyFIX` 든 fetch-attachment 호출 34건 — 11:17:32 ~ 11:18:36 KST · 전부 `mode=upload` · 전부 403.
- 코드: `rejectReason` 이 받기 전에 경로를 본다(apply.lh.or.kr 허용 = `/lhapply/` · `/upload/Files/` 접두) — `/lhapplyFIX` 는 `/lhapply/` 로 시작하지 않아 403 「허용되지 않은 path」 · `host_probe` 대상에 LH 없음.
- 같은 URL 로 한 번 다시 불러 응답 확인: 403 `허용되지 않은 path: apply.lh.or.kr/lhapplyFIX`. → LH 로 나간 요청 0. EF 고침 없음.
