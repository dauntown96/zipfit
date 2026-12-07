# 2026-12-07 — 분석 묶음: table_cells 소급 2단계(ⓐ 채움 43행 쓰기)

우편함 「분석 묶음 — table_cells 소급 2단계: ⓐ 채움 후보 43행만 table_cells 쓰기(한 트랜잭션 · 쓰기 전 가드 · V28 0)」.

- 다시 뽑기(10:1x KST): 1단계와 같은 후보 SQL·같은 Drive 파일·`scripts/table_cells_match.py` — 후보 570행(1단계와 id·칸 같음) · hwpx 행 content_raw 312행 바뀐 것 0 · 판정 ⓐ 43 · ⓑ 206 · ⓒ 63 · ⓓ 258 — ⓐ 43행 id가 1단계와 같음(차이 0).
- 대기열: `analysis_dispatch_queue` sent·claimed 0(done 259 · dropped 2) · 트랜잭션 맨 앞 `analysis_write_guard(22 공고)` 통과.
- 쓰기: 관리 API 한 요청 = 한 트랜잭션(`scripts/zf-call.py sql`). 쓰기 전 가드 = 43행 모두 존재 ∧ `table_cells IS NULL` ∧ `table_cells_problems(격자, content_raw) = {}` ∧ 전체 채움 0 — 가드 탈락 0. 쓴 뒤 가드 = 채움 43 ∧ V28 위반 0 ∧ 쓴 값 = 준비 값 43.
- 되돌리기 시험 먼저(10:18 KST · `RESULT 채움 43 · V28 위반 0 · 일치 43 (되돌림)` · 뒤 채움 0 확인) → 커밋 10:19 KST(2.6초).
- 결과: `table_cells is not null` 43행 · 22공고 · `src` = `hwp` 5행(hwp → hwpx 변환본에서 뜬 격자 — 원본 형식대로) · `hwpx` 38행 · V28 위반 0 · `content_plain` 그대로(43/43 — 트리거 `trg_policy_plain_stale_clear`는 content_raw 변경에만).
- ⓑ 206 · ⓒ 63 · ⓓ 258(「■ 절 제목만」 21행 포함) NULL 그대로. DDL 0 · 사용자 화면 0.
- 탐침: `list_rpc_probe_log` 10:05 624ms · 10:15 874ms(2초 아래).
