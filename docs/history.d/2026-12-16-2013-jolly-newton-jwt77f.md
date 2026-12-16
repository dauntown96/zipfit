# 2026-12-16 — 자동 run 705 · GH_930 힐스테이트 구리역(59형) 장기전세 정정 몫

- 깨어남: 발송기 「ZipFit 분석 발송 run 705 · 이번 몫 1건 · 남은 대기 2건 · 사유 grace」 · 루틴 지시 v2.32 · 스킬 analysis v11.16 · reverify v5.15 · record v2.13(착수 때 · 압축 없음) · 우편함 「운영 — 데이터 쓰기」 진행 요청 0장.
- 잡은 몫: `GH_930` · group_key 「힐스테이트구리역(59형)장기전세주택입주자및예비입주자모집 #정정 2026-12-16 18:38」 → reverify 「정정공고」 갈래(감지 루틴 정정 몫).
- 원문: GH가 18:38 KST에 제목에 [정정공고]를 달고 공고문 hwp·pdf를 다시 교체(atchFileSn 1805529 · DtlSn 3·4 「…(주택번호부여)」 → 5·6 「…(주택번호부여)_확인」). fetch-attachment 업로드 둘 다 `uploaded_revised` — `[정정1] …_확인.pdf`(sha256 46c6a7ca35d6ef22 · 17장) · `[정정1] …_확인.hwp`(sha256 636d9d3131cebdec). hwp는 배포용(본문 암호화)이라 PDF만 대조.
- diff: 직전 판(run 699가 맞춘 DtlSn 4 PDF) ↔ 정정본 PDF 단별 추출 줄 단위 diff 1곳(1456줄 중 2줄) — p.8(인쇄 쪽) 「입주자 선정순서」 표에 「당해지역 거주자」 단계가 미성년자녀 단계와 배점 단계 사이에 끼었다(쪽 이미지로 칸 확인).
- DB 데이터 쓰기 1트랜잭션(20:12 KST · 관리 API · 생존 가드 + analysis_write_guard · BEFORE md5·글자 가드 · 되돌리기 시험 20:11 통과 · 저장소 불변식 v3.49 위반 0 → 0):
  - 정책 행 d7ef6eae(선정방법) UPDATE — content_raw 선정순서 줄 「… → 미성년자녀 3명 이상으로 자녀수가 많은자 → 당해지역 거주자 → 배점이 높은자 → 추첨」 · source_file = `[정정1] …_확인.pdf` · 쉽게 쓴 말(요점) 다시 씀 1(plain-check v3 요점 통과).
  - announcement_analysis GH_930 — attachment_reviewed_at = now() · pending_fields 한 줄 덧(batch_label·analyzed_at 그대로).
  - 세대·자격·일정·경로·갤러리 0 · 지운 행 0(감소 장부 해당 없음) · 정책 행 78 → 78.
- 남은 것: `get_revision_analysis_done('GH_930')` 거짓 — GH는 정정해도 같은 ID라 analyzed_at(12-13)이 revised_at(12-16)보다 앞선다. 선례(LH)는 정정본 새 ID에 분석 행을 넣어 참이 됐다. 처음 분석 묶음 값을 덮지 않는 규칙과 부딪혀 analyzed_at을 바꾸지 않고 판정 요청으로 올렸다(같은 시각에 GH_931도 정정됨).
- 분석률 65/65(11:12 UTC) — 분자 불변.
