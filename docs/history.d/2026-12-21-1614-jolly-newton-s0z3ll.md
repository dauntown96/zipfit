# 2026-12-21 — 자동 run 800 · 경남 신혼·신생아매입Ⅰ 4차 정정 몫(…21231 · 공급주택목록 임대조건)

- 깨어남: 발송기 run 800(사유 next · 몫 1건) · 루틴 지시 v2.32 · 스킬 analysis v11.16 · reverify v5.15 · record v2.13(착수 때 · 압축 없음) · 우편함 「운영 — 데이터 쓰기」 진행 요청 0장 · 비밀 가드 탐침 막힘(정상).
- 잡은 몫: `2015122300021231` · group_key `[경남지역본부]26년4차신혼·신생아매입임대Ⅰ예비입주자모집공고 #정정 2026-12-21 15:50` → reverify 「정정공고」 갈래(감지 루틴 정정 몫). 정정 전 분석 = `2015122300021217`(run 792 · 완료 · 산물 자리). LH 정정사유(revision_note) 「공급주택목록 임대조건 정정」.
- diff(문지기 경유 fetch · sha 대조): 첨부 5개 중 공급주택목록 xlsx만 바뀜 — 옛 fileid 69968847(sha 330a743e…) → 새 70050978(sha d742de75… · 「…공급주택목록(정정).xlsx」). 공고문 hwpx(58b049ae…)·PDF(e246a91d…)·목록요약 hwpx(e56f7029…)·QnA(946e5d77…)는 sha 같음. 목록 시트 142줄 중 5줄(순번 83~87 · 양산 조은빌 A동 403 · B동 402 · 도담빌 301·302·303)의 「그 외(소득70%이하)」 월임대료 칸만 바뀜(정정 전에는 수급자 칸과 같은 값).
- DB 데이터 쓰기 1트랜잭션(16:13 KST · 관리 API · 생존 가드 + analysis_write_guard + 원문 ID·대표 다시 확인 + BEFORE 값 가드 · 되돌리기 시험 16:13 통과 · 저장소 불변식 v3.50 위반 0 → 0):
  - 세대 5행(…21217) monthly_rent 137640→197200 · 148020→213710 · 147490→212150 · 147410→212070 · 147490→212150 · source_file 「(경남지역본부)26-4차신혼·신생아매입임대Ⅰ공급주택목록(정정).xlsx」 · deposit·*_priority1 그대로.
  - announcements 정정본 그룹 새 행 6(…21231 · 21691_*)에 mymy_applicable true · pair_announcement_key gyeongnam_20261217_sinhonsingenga(공고문 sha 같음 — 정정 전 행과 같은 값 · 그룹 12/12).
  - announcement_analysis …21231 「완료」 신규(batch 2026-12-21-자동run800 · Drive [임시] 2015122300021231) · …21217 pending_fields 한 줄 + attachment_reviewed_at(batch_label·analyzed_at 그대로).
  - 정책·자격·일정·경로·갤러리 0 · 지운 행 0(감소 장부 해당 없음) · 쉽게 쓴 말 해당 없음(정책 행 고침 0).
- 검증: get_revision_analysis_done(…21231) = true · complex_link_announcements 변경 0 · 분석률 57/56(07:14 UTC · 미완 …21233) — 분자 불변(정정 몫).
- Drive: [임시] 2015122300021231 새 폴더 + 새 첨부 5개 업로드(uploaded · sha 일치).
