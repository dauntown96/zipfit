# 2026-11-30 — 코드·운영 서른째 할 일 3: 정정 몫 첨부 같음(sha) → 세션 없이 끝(발송기)

- 마이그레이션 `2026-11-30_04_revision_same_sha_close.sql` — 새 함수 `revision_same_attachments(text)`(정정본·원공고 첨부 fileid 모두 sha 있음 ∧ 파일 수 같음 ∧ sha 집합 같음 → 원공고 id · EXECUTE postgres·service_role만) + `analysis_dispatch_tick` 고침: 정정 후보(rcand) 중 그 함수가 원공고를 돌려주고 정정본 분석 행이 없는 것(rsame)은 루틴에 싣지 않고 같은 판정에서 ① 정정본 분석 행(원공고 상태·폴더 · pending 원공고 것 + 「YYYY-MM-DD 정정 — 첨부 내용 같음(sha) · 정정사유: <revision_note 원문> · 원공고 … 분석 그대로(세션 없음)」) ② 대기열 행 done(「첨부 같음 — 세션 없음」)을 쓴다. 다운님 판정 11:37 정정 줄이기 안 (다).
- 되돌리기 전용 시험(실물 정정본 …21148 · 원공고 …21110 · 분석·대기열 행을 걷어 정정 후보 상태로): A 원공고 sha 없음 → 종전 길(sent 「정정공고」) · B 모두 같음 → done + 분석 완료 + `get_revision_analysis_done` 참 · C 하나 다름 → 종전 길. 시험 뒤 회차 최대 id 532 그대로.
- 화면: 끝 상태는 지금 정정 몫이 끝난 뒤와 같다(「정정 전 공고 기준」 배너가 내려감) — 루틴 세션을 기다리지 않을 뿐.
- 근거 수(0장 2): 30일 정정 몫 17회 중 sha 있는 5회 모두 「다름」 — 지난 30일에 이 길이 섰을 회차 0(sha 기록 2026-11-22~).
- 0장 2 단계별 시간(세션 기록 셋 · 중앙): 첨부 받기 4.2분 · 대조 3.5분 · DB 쓰기 1.4분 · 이력·PR 1.3분.
- 사본 `supabase/rpc/analysis_dispatch_tick.sql`(이 PR 전 판 = DB `b350fb2e` · 원칙 20) · `supabase/rpc/revision_same_attachments.sql`.
- 우편함 「코드·운영 — 서른째」(4288aaa7e15581d59309) 할 일 3 · 백로그 4288aaa7e15581afb826.
