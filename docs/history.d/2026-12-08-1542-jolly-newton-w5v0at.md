# 2026-12-08 — 자동 — run 617 · 정정 몫 충북 음성군 든든전세주택(분양전환형) …21182

- 깨어난 방식: 발송기 호출 run 617(사유 grace · 몫 1 · 남은 대기 0) · 몫 = `2015122300021182`(group_key `… #정정 2026-12-08 15:30` → reverify 「정정공고」 갈래) · 후속 처리 0(우편함 「진행 중」 보기에 「운영 — 데이터 쓰기」 진행 요청 0) · 열린 점검 이슈 0(zipfit · zipfit-backup).
- 지시 판: 루틴 v2.31 · analysis v11.15 · reverify v5.15 · record v2.11(세션 준비 로그 대조) · 스킬 불러옴: 착수 때 · 압축 없음 · 비밀 가드 탐침 막힘(정상).
- 정정 사슬: 원공고 `2015122300021136`(run 524 분석 · 산물 자리 · 정책 86 · 세대 57) → 정정본 `…21182`(LH 공고 페이지 정정사유 칸 「공고문 수정 1페이지(중복신청 불가)1세대 1주택」 — revision_note와 같은 글자).
- 원문: Drive `[임시] 2015122300021182` ensure_folder(새로 만듦) + fetch-attachment upload 2(문지기 경유 · drive.action uploaded) — hwpx fileid 69828317(sha256 9e6e0e5c0b33c684…) · PDF 69828322(sha256 539cd354fe65400d…). 원공고 파일은 run 524 폴더에서.
- diff(원공고 hwpx·PDF ↔ 정정본 hwpx·PDF 줄 단위 · 스크립트): 차이 1줄 — p.1 「• (중복신청 불가)1인 1주택 신청하여야 하며 …」 → 「1세대 1주택」. 그 밖 0줄.
- DB 쓰기(관리 API 한 트랜잭션 · 생존 가드 + analysis_write_guard · 원문 ID·대표·BEFORE md5 가드 · 되돌리기 전용 시험 15:41 → 본 쓰기 15:42 KST · 피할 창 밖): 산물은 `…21136`에 그대로(선례 run 530).
  - announcement_policies `78d24c90`(중복신청 불가 · key_rank 2) — BEFORE md5 716fbece… → AFTER 1e9e19e3… · 「1인 1주택」→「1세대 1주택」 한 곳 · 쉽게 쓴 말(요점) 다시 씀(첫 줄 「1세대 1주택 신청해야 하고 …」).
  - announcement_policies 새 행(category 「정정사유」 · 선례 …21069 꼴) — 정정사유 원문 + 정정 전·정정 공고문 p.1 문장 · 쉽게 쓴 말(요점) 새로 씀.
  - announcement_analysis `…21182` INSERT(완료 · `2026-12-08-자동run617` · drive 폴더) · `…21136` pending 1줄.
  - 세대 · 자격 · 일정 · 경로 · 갤러리 0 · 지운 행 0(감소 장부 해당 없음) · plain-check v3 요점 2/2 통과.
- 검증: 트랜잭션 안 불변식 v3.39 0행 · 정책 행 86 → 87 · 미매핑 0 · `get_revision_analysis_done('…21182')` 참 · anon 목록 RPC 200(1,098행 · 대표 …21182).
- 🅑 분석률(06:42 UTC · supabase/metrics/analysis_rate.sql): 54/54 — 정정 몫이라 분자 불변.
- 코드 변경 0 · 우편함 「자동 — run 617 · 2026-12-08 · 대상 1」.
