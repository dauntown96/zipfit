# 2026-12-16 — DB: 정책 행 「서로 다른 값」 구조값 칸 value_conflict

- 우편함 「1216 코드·운영 — DB: 정책 행에 「서로 다른 값」 구조값 칸 하나(value_conflict · nullable jsonb · ⚠️ 행만)」 · 다운님 승인 2026-12-16 15:39(분석 묶음 0장 안 1).
- `supabase/migrations/2026-12-16_02_policy_value_conflict.sql`: `announcement_policies.value_conflict jsonb`(NULL · 기본값 없음) + CHECK `announcement_policies_value_conflict_shape`(⚠️ 행만 · v 1 · field 글자 · values 2개 이상 · 원소 text·src 글자) + 칸 설명.
- 파일 안 가드: 표 다시 쓰기 0(relfilenode) · 행 수·글 해시 그대로 · 채운 행 0 · CHECK 시험 넷(올바른 꼴 들어감 · 값 하나 / ⚠️ 아닌 행 / text 빈 글자 거절)을 하위 트랜잭션으로 돌리고 되돌림.
- 권한·RLS·화면 코드·분석 스킬·기존 행 변경 0.
- 불변식 새 판 `supabase/invariants/v3.49.sql`: V31 공개 칸 허용 목록 `announcement_policies`에 `value_conflict` 한 줄(첫 check가 V31 위반 2로 빨강 — 같은 PR에서 맞춤).
