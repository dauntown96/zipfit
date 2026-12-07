# 2026-12-07 — 코드·운영: 세대 목록 상태 자동 채움(기계 규칙 함수 + 매일 cron + ℹ️ 둘)

우편함 「코드·운영 — 세대 목록 상태 자동 채움: 기계 규칙 함수(소급 규칙 그대로) + 분석 완료 뒤 불리게(또는 매일 NULL 채움) + 근거 policy id 끊김 ℹ️ — 화면 0 · 병합까지」. 사용자 화면 0.

## 마이그레이션 `supabase/migrations/2026-12-07_02_unit_list_state_fill.sql`

- `public.unit_list_state_eval(text)` — 회차 사슬(`get_announcement_round_chain_ids`)로 값 넷을 셈만(쓰기 0). 소급(같은 날 `…1201` 이력) 규칙 그대로: 전세임대 → 보증금 지원 문장 → per_wave → listed → reference → at_contract · unit_fixed_at 은 순번 문장이면 계약. 전세임대 판정만 「대표 행 유형」에서 「사슬 행 중 하나라도」로 바뀌었다(대표 없이 아무 id 로 부를 수 있게) — 대조 결과 다른 행 0.
- `public.unit_list_state_fill(text[])` — ids 마다 eval → 사슬 id 전부에 쓴다 · 사슬에 완료 계열 분석이 없으면 건너뜀 · 규칙 밖이면 NULL 넷 · 값이 같으면 쓰지 않음(`is distinct from` — updated_at 흔들림 0) · 같은 사슬 한 번만.
- `zipfit_ops.unit_list_state_fill_pending()` — 대상 = 자기 분석 완료 계열 ∧ NULL · 지난 2일 안 분석·정책·세대·일정·공고 행·회차 링크가 생긴 공고 · 근거 id 끊김 → fill. 최대 1,000.
- pg_cron `zipfit-unit-list-state-fill` `'43 14 * * *'`(KST 23:43). `docs/cron-jobs.sql` 블록 · `EXPECTED_JOBS` 에 더함(39행).
- 권한: eval·fill = postgres · service_role · pending = postgres 만.
- 부르는 자리 = (나) cron. (가) `analysis_queue_finish` 는 발송기 회차만 부른다 — 분석 묶음 세션·정정·재분석은 지나가지 않는다. 발송기 함수(잠금·다음 발송)를 건드리지 않는다.

## 시험(전부 되돌리기 전용 요청 — 마이그레이션 + 시험을 한 트랜잭션에 싣고 끝 예외)

- 멱등: 소급 2,360 id 전부를 80 씩 30 요청으로 `fill` → 쓴 행 0(요청마다 1.8~16.8초).
- 장치: 자기 분석 있는 id 3 · 자기 분석 없는 사슬 구성원 3 을 NULL 로 · 근거 id 하나를 없는 uuid 로 → `fill_pending()` 대상 15 · 씀 4(자기 분석 3 + 끊김 1) · 사슬 구성원 3 은 `fill(그 id)` 로 2행 → 전 행 md5 = 깨기 전(되살아남). 첫 판은 사슬 구성원을 대상으로 못 잡아 「지난 2일 생긴 공고 행 · 회차 링크 양끝」을 대상에 더했다(`created_at` 은 `protect_created_at` 트리거가 막아 시험에서 옮기지 못함 — fill 경로로 대신 확인).
- 소급 뒤 새 분석 0(`analyzed_at` > 소급 시각 0행) — 할 일 4 채울 것 없음.

## 운영 점검 ℹ️ 둘(`.github/health/ops-check.mjs`)

- `unit_policy_dangling` — 근거 id 가 없는 정책 행을 가리키는 행 · 지금 0(채운 행 2,360).
- `unit_state_null_done` — 자기 분석 완료 계열인데 unit_list_state NULL · 지금 0.
- 질의 1.9초(관리 API).
