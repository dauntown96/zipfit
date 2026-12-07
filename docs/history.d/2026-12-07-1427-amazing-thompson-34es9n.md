# 2026-12-07 — 코드·운영: 12월 재편 전 성능·전송량 기준선(v370 · Slow 4G · 세 번) + 세대 목록 상태 채움 매시 + 칸 주석 「사슬 값」

우편함 「코드·운영 — 12월 재편 전 성능·전송량 기준선 1회(배포본 v370 · 첫 화면·공고 탭·상세 · 390 느린 망) + 세대 목록 상태 채움 매시 + 칸 주석 「사슬 값」 확인 — 화면 0 · 병합까지」. 사용자 화면 0.

## 1. 기준선 — `docs/perf-baseline-2026-12.md`

- `scripts/perf-baseline.mjs`(고침 0) × 3 · chrome-devtools-mcp 1.10.1 · 390×844 · Slow 4G · 상세 …21145(서울가좌,휘경 행복주택).
- 중앙값: 첫 화면 LCP 8,888 ms · CLS 0.09 · 60요청 · 1,501,979 B / 공고 탭 INP 13 ms · 네트워크 0 / 상세 INP 53 ms · 59요청 · 569,839 B.
- 2026-11 판(v341) 대비 첫 방문 전송량 −25%(2,005,947 → 1,501,979 B) — `index.html` 두 번째 받기(456 KB)가 세 trace 모두 0.
- `.mcp.json` 은 만들지 않았다(스크립트가 MCP 클라이언트로 직접 부른다 — 2026-11 판과 같음).

## 2. AgentShield 읽기 전용 스캔 1회

- `ecc-agentshield@1.6.0` `scan -p zipfit -f json`(고침·LLM·sandbox·injection 끔 · 설치 `--ignore-scripts`). 등급 C(65) · 58건(critical 9 · high 15 · medium 26 · low 8). 2026-11 판 C(64) · 60건.
- critical: 「Hardcoded JWT」(CLAUDE.md — 공개 anon 키 · 일부러 적은 값) · 프롬프트 방어 문구 없음 8(CLAUDE.md · 보조 에이전트 셋). high: 같은 꼴 12 · 「환경 탐색 지시」(CLAUDE.md) · 훅 2(`session-setup.sh` 출력 버림 · pip 설치). 결과 요약은 회신에만.

## 3·4. 마이그레이션 `supabase/migrations/2026-12-07_03_unit_list_state_fill_hourly.sql`

- cron `zipfit-unit-list-state-fill` `'43 14 * * *'` → `'43 * * * *'`(매시 43분) — `cron.alter_job` · 가드(옛 식 ∧ active).
- `zipfit_ops.unit_list_state_fill_pending()` 머리 주석 「매일」 → 「매시」(사본 같이 · 몸 같음) · 함수 설명 · `EXPECTED_JOBS` 주석 · `docs/cron-jobs.sql` 블록 · ℹ️ 두 줄 규칙 글.
- 칸 주석: `announcements.unit_list_state` 에 「사슬 값」이 없었다 → 한 줄 더함(사슬 id 모두에 같은 값 · 세대 행은 원문 ID 에만 · listed 2,169행 중 자기 세대 행 0인 행 1,643).
- 되돌리기 전용 시험: 정의 md5 = 사본 `58834694…` · ACL `{postgres=X/postgres}` · 식 `43 * * * *` active · 실 호출 대상 11 · 씀 0.
