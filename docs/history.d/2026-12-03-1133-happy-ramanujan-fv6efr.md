# 2026-12-03 — 코드·운영 쉰여섯째: 정책 행 표 격자 칸 table_cells(DDL · 모양 CHECK · 불변식 함수) + 짝 규칙 + 시험 채움(되돌리기 전용)

- 우편함 「코드·운영 — 쉰여섯째」(42b8aaa7-e155-8185-b803-c17722ef03d7) · 근거 조사 42b8aaa7e15581a1b20c · 다운님 결정 10:34 「(가) table_cells jsonb — 권장대로」 · 백로그 4298aaa7e15581549a55.
- 마이그레이션 `supabase/migrations/2026-12-03_01_policy_table_cells.sql`
  - `announcement_policies.table_cells jsonb NULL` + 모양 CHECK `announcement_policies_table_cells_shape`(v 1 · src hwpx/hwp · rows·cols 정수 1~200 · 칸 `[r≥0, c≥0, rowSpan≥1, colSpan≥1, 글자]`) · 기본값·트리거·색인 0.
  - jsonpath 는 strict + silent — lax 는 칸 배열을 한 겹 풀어 `.type()`·`.size()` 를 안쪽 값에 건다(시험에서 모든 칸이 「모양」으로 걸림 · 실측).
  - 함수 `public.table_cells_problems(jsonb, text) → text[]`(service_role 만) — 모양 · 칸 수 > rows×cols · 격자 밖 · 구멍 · 겹침 · 글자 없음(칸 글자 공백 지움 ⊄ content_raw 공백 지움).
  - 적용 전후 relfilenode 같음 · 행 수·md5 같음 · 채움 0 을 파일 안 가드로(요청서 멈춤 조건을 장치로).
- 짝 규칙(0장): (ㄱ) 정책 행 하나 = 원문 표 하나 통째 — 칸 글자(되풀이 포함)를 빼면 남는 글자 0 인 행만 채운다. 표본 …21063 「3. 임대조건」(표 17 · 6×9 · 칸 24 · 병합 15) · …21090 「3. 임대조건」(표 13 · 26×10 · 칸 161 · 병합 70) 둘 다 점수 1.0 · 남는 글자 0. 표 밖 글 섞인 행(…21090 「12. 공통 유의사항」 — 표 6×3 + 489자)은 NULL.
- 추출기 `scripts/hwpx_tables.py`(격자 · 덮임 검사 · table_cells JSON) · 짝 `scripts/table_cells_match.py`. 두 원문 hwpx 표 69·77개 모두 구멍·겹침·격자 밖 0.
- health-ops ℹ️ `table_cells_fill`(채움 수 · 어긋남 행 · HARD 밖).
- 불변식 파일(v3.37) 은 이 PR 에 넣지 않았다 — check 가 적용 전에도 최신 불변식을 돌려 함수가 없으면 실패한다. 적용 뒤 다음 PR 로(회신 ⑧).
- 시험 채움(되돌리기 전용 · 적용 뒤)·PR·병합 결과는 우편함 회신.
