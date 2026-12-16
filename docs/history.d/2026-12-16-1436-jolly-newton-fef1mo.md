# 2026-12-16 — 자동 run 699 — 첨부 변경 몫 GH_930 힐스테이트 구리역(59형) 장기전세

- 깨어난 방식: 발송기 호출 run 699(이번 몫 1 · 사유 next) · 루틴 지시 v2.32 · 스킬 analysis v11.16 · reverify v5.15 · record v2.13
- 후속 처리: 우편함 「운영 — 데이터 쓰기」 진행 요청 0
- 잡은 몫: GH_930 · group_key `…#첨부 2026-12-16 12:38` → reverify 「감지 루틴의 첨부 변경 몫」 절
- 바뀐 첨부: GH가 공고문 hwp·pdf를 교체 — 옛 `…(주택번호부여)_확인.hwp/.pdf`(atchFileSn 1805529 · DtlSn 1·2 · 424,960B / 1,032,465B · pdf sha 23f39af77f3041ab) → 새 `…(주택번호부여).hwp/.pdf`(DtlSn 3·4 · 425,984B / 1,032,462B · hwp sha 8d0c7171fb90f7e0 · pdf sha 031e69aa29742774). fetch-attachment `mode=upload` 둘 다 `drive.action` = uploaded(이름이 달라 정정 이름 아님) · Drive 폴더 1gcZqioN40jRkcweH9PNnhMIhMOkJIha6
- diff: 옛·새 PDF를 문지기 fetch로 받아 pdfplumber 단별 추출(17장 · 1,456줄 = 1,456줄) → 차이 1줄 = p.8 「■ 선정방법 (전용면적 50㎡ 미만 주택)」 → 「■ 선정방법 (전용면적 50㎡ 이상 주택)」. hwp는 배포용(본문 암호화)이라 PDF로만 대조.
- 고친 것(한 트랜잭션 · 14:36 KST): 정책 행 d7ef6eae(선정방법) content_raw 첫 줄 · section_path · source_file(새 파일 이름) · 쉽게 쓴 말은 같은 요점이 새 원문으로 plain-check v3 요점 통과 → content_plain_at 갱신 / ⚠️ 「선정방법 적용 주택 면적」 행 fbdba43c 걷음(원문 오기를 공급기관이 고침 · 일정·경로·분류 딸림 0) + zipfit_ops.intended_drops(announcement_policies 1) / announcement_analysis attachment_reviewed_at = now() · pending_fields 한 줄(batch_label·analyzed_at 그대로)
- 정책 행 79 → 78 · 되돌리기 전용 시험에서 저장소 불변식 v3.48 위반 0(시험 전 기준선도 0)
- 검증: attachment_change_candidates()에서 GH_930 빠짐 · `50㎡ 미만` 남은 정책 행 0 · 분석률 64/64(14:36 KST)
- 관찰: public.attachment_content_sha에 GH_930 행 0(GH 첨부는 sha 표에 안 적히는 듯 — 회신 ②)
