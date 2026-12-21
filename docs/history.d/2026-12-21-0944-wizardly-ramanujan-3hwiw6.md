# 2026-12-21 — DB 함수: 정정본 분석 판정이 정정 확인 시각(attachment_reviewed_at)도 인정(GH_930·931)

- 우편함 「1221 코드·운영 — DB 함수: GH 같은 ID 정정(GH_930·931)이 「정정 반영됨」으로 안 잡혀 …」 · 다운님 승인 2026-12-21 09:26 KST(권장 ①) · 착수 09:46 KST.
- 고친 것: `get_revision_analysis_done` 시각 비교 `aa.analyzed_at` → `greatest(aa.analyzed_at, aa.attachment_reviewed_at)` (마이그레이션 `2026-12-21_02_revision_done_reviewed_at.sql` · 반환형·인자·ACL·SECURITY DEFINER 그대로). 적용된 2026-10-01_05 파일은 고칠 수 없어(apply sha 대조) 정의 주석을 새 파일 머리에 이어 씀.
- 되돌리기 전용 대조(2026-12-21 09:43 KST): is_revised 789행 — 참 215 → 217 · 바뀐 것 GH_930 · GH_931(거짓 → 참) · 참 → 거짓 0.
- `.github/health/ops-check.mjs` 의 `revision_gap` · `dispatch_orphan` 은 이 함수를 그대로 부른다(거울 식 아님) — 손댈 것 없음. 발송기 `analysis_dispatch_tick` rcand 도 함수를 부른다.
- attachment_reviewed_at 을 채우는 길: reverify 「첨부 변경(#첨부)」(바뀐 첨부 diff 반영 뒤 · 내용 같음이면 채우기만) · 「정정공고(#정정)」(run 705·706). #첨부 후보는 정정 몫이 있는 공고를 뺀다(acand ∌ rcand).
