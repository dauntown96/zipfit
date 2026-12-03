# 2026-12-03 — 코드·운영 쉰일곱째: 불변식 v3.37 V28(정책 행 표 격자 table_cells)

- 우편함 「코드·운영 — 쉰일곱째」(42b8aaa7-e155-81ed-a993-dfdd4ca36a0b) · 쉰여섯째 회신 ⑧ 1.
- `supabase/invariants/v3.37.sql` = v3.36 + V28: `table_cells` 채운 행에서 `cardinality(table_cells_problems(table_cells, content_raw)) > 0` 이면 위반. 칸은 `to_jsonb(p) -> 'table_cells'`(V19 꼴). 그 밖 한 글자도 같음 · V26 꺼 둔 채.
- 분석 쓰기 가드(`analysis_write_guard`)에는 걸지 않음 — 소급 회차 뒤 판단.
- 실측: v3.37 전체 위반 0(채움 0) · 되돌리기 전용 시험(…21063 seq 22635 행에 2×1 격자 · 없는 글자) → V28 한 줄 「구멍 1 · 글자 없음 1(0,0)」 · 롤백 뒤 채움 0.
- health-ops ℹ️ `table_cells_fill` 규칙 글·주석에 「불변식 V28(v3.37)과 같은 정의」.
