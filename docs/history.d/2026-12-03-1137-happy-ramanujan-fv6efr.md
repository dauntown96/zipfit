# 2026-12-03 — 코드·운영 쉰여섯째 덧: table_cells 시험 채움 스크립트(되돌리기 전용)

- `scripts/table_cells_trial.py` — `<hwpx>:<표 번호>:<정책 행 id>` 묶음으로 되돌리기 전용 SQL 을 찍는다(UPDATE → table_cells_problems 읽기 → 예외로 롤백).
- 적용(#1430 · 0dcbf6a) 뒤 시험: …21063 seq 22635(6x9 · 칸 24) · …21090 seq 25215(26x10 · 칸 161) 둘 다 모양 CHECK 통과 · problems {} · 롤백 뒤 채움 0.
- 목록 RPC anon 응답 전후 2,043,977B 같음 · 칸 56 같음(table_cells 없음).
- 우편함 「코드·운영 — 쉰여섯째」(42b8aaa7-e155-8185-b803-c17722ef03d7).
