# 2026-12-16 — 자동 run 706 · GH_931 e편한세상초지역센트럴포레(59형) 장기전세 정정 몫

- 깨어남: 발송기 「ZipFit 분석 발송 run 706 · 이번 몫 1건 · 남은 대기 1건 · 사유 returned」 · 루틴 지시 v2.32 · 스킬 analysis v11.16 · reverify v5.15 · record v2.13(착수 때 · 압축 없음) · 우편함 「운영 — 데이터 쓰기」 진행 요청 0장.
- 잡은 몫: `GH_931` · group_key 「e편한세상초지역센트럴포레(59형)장기전세주택예비입주자모집 #정정 2026-12-16 18:38」 → reverify 「정정공고」 갈래(감지 루틴 정정 몫).
- 원문: GH가 18:38 KST에 제목에 [정정공고]를 달고 공고문 hwp·pdf를 다시 교체(atchFileSn 1806348 · DtlSn 3·4 「…(주택번호부여)」 → 5·6 「…(주택번호부여)_확인」). fetch-attachment 업로드 둘 다 `uploaded_revised` — `[정정1] …_확인.pdf`(sha256 e84ce8b23ce5a125 · 16장) · `[정정1] …_확인.hwp`(sha256 8dd85e5b66c1fb48). 직전 판 PDF(DtlSn 4)는 문지기 fetch로 다시 받아 sha d0da46f2bd17cc2a(run 700 기록과 같음). hwp는 배포용(본문 암호화)이라 PDF만 대조.
- diff: 직전 판 ↔ 정정본 PDF 반쪽(단)별 추출 1,388줄 = 1,388줄 · 차이 1곳(2줄) — p.8(인쇄 쪽 · 물리 p.4 오른쪽) 「입주자 선정순서」 표에 「당해지역 거주자」 단계가 미성년자녀 단계와 배점 단계 사이에 끼었다(쪽 이미지로 칸 확인). 같은 시각 GH_930(run 705)과 같은 고침.
- DB 데이터 쓰기 1트랜잭션(20:25 KST · 관리 API · 생존 가드 + analysis_write_guard + 원문 ID·대표 다시 확인 + BEFORE md5 1606d31c… 가드 · 되돌리기 시험 20:19 통과 · 저장소 불변식 v3.49 위반 0 → 0):
  - 정책 행 827a737c(선정방법) UPDATE — content_raw 선정순서 줄 「… → 미성년자녀 3명 이상으로 자녀수가 많은자 → 당해지역 거주자 → 배점이 높은자 → 추첨」(AFTER md5 06b1dcd4… = GH_930 d7ef6eae와 같음) · source_file = `[정정1] …_확인.pdf` · 쉽게 쓴 말(요점) 다시 씀 1(plain-check v3 요점 통과).
  - announcement_analysis GH_931 — attachment_reviewed_at = now() · pending_fields 한 줄 덧(batch_label·analyzed_at 그대로).
  - 세대·자격·일정·경로·갤러리 0 · 지운 행 0(감소 장부 해당 없음) · 정책 행 74 → 74.
- 남은 것: `get_revision_analysis_done('GH_931')` 거짓 — GH_930과 같은 까닭(같은 ID 정정 · analyzed_at 12-13 < revised_at 12-16). run 705가 올린 판정 요청을 따른다(analyzed_at 덮지 않음).
- 분석률 65/65(20:25 KST) — 분자 불변.
