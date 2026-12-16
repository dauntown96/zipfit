# 2026-12-16 — 자동 run 700 — 첨부 변경 몫 GH_931 e편한세상초지역센트럴포레(59형) 장기전세

- 깨어난 방식: 발송기 호출 run 700(이번 몫 1 · 사유 next) · 루틴 지시 v2.32 · 스킬 analysis v11.16 · reverify v5.15 · record v2.13
- 후속 처리: 우편함 「운영 — 데이터 쓰기」 진행 요청 0
- 잡은 몫: GH_931 · group_key `…#첨부 2026-12-16 12:38` → reverify 「감지 루틴의 첨부 변경 몫」 절
- 바뀐 첨부: GH가 공고문 hwp·pdf를 교체 — 옛 `…(주택번호부여)_확인.hwp/.pdf`(atchFileSn 1806348 · DtlSn 1·2 · pdf 1,015,396B sha 26f0122a17fe484e) → 새 `…(주택번호부여).hwp/.pdf`(DtlSn 3·4 · hwp 1,708,032B sha a8b7b65abfc6d842 · pdf 1,015,399B sha d0da46f2bd17cc2a). fetch-attachment `mode=upload` 둘 다 `drive.action` = uploaded(이름이 달라 정정 이름 아님) · Drive 폴더 136efLsjck_7HMVLwODIhxIwfjlZronsN
- diff: 옛·새 PDF를 문지기 fetch로 받아 pdfplumber 단별 추출(16장 · 1,382줄 = 1,382줄) → 차이 1줄 = p.8(물리 p.4 오른쪽 단) 「■ 선정방법 (전용면적 50㎡ 미만 주택)」 → 「■ 선정방법 (전용면적 50㎡ 이상 주택)」. hwp는 배포용(본문 암호화)이라 PDF로만 대조. 같은 날 같은 시각 GH_930(run 699)과 같은 고침
- 고친 것(한 트랜잭션 · 14:43 KST): 정책 행 827a737c(선정방법) content_raw 첫 줄 · section_path · source_file(새 파일 이름) · 쉽게 쓴 말은 같은 요점이 새 원문으로 plain-check v3 요점 통과 → content_plain_at 갱신 / ⚠️ 「선정방법 적용 주택 면적」 행 cc8ac548 걷음(원문 오기를 공급기관이 고침 · 일정·경로·분류 딸림 0) + zipfit_ops.intended_drops(announcement_policies 1) / announcement_analysis attachment_reviewed_at = now() · pending_fields 한 줄(batch_label·analyzed_at 그대로)
- 걷은 ⚠️ 행 BEFORE 전문: 「이 공고는 선정방법이 적용되는 주택의 전용면적을 서로 다르게 적고 있습니다. / 어느 쪽이 적용되는지는 주택관리공단(주) 경기주택도시공사 임대주택지원단에 확인하시기 바랍니다. / p.5 「■ 소득 및 자산보유 기준」: - 전용면적 50㎡ 이상 60㎡ 이하 (월평균소득 100%이하까지 신청가능) / p.8 「5. 선정기준」: ■ 선정방법 (전용면적 50㎡ 미만 주택) / p.10 「6. 공급일정」: ■ 인터넷 신청 (전용면적 50㎡ 이상 60㎡ 이하 주택)」(source_page 5)
- 정책 행 75 → 74 · 되돌리기 전용 시험에서 저장소 불변식 v3.48 위반 0
- 검증: attachment_change_candidates()에서 GH_931 빠짐 · `50㎡ 미만` 남은 정책 행 0 · 분석률 64/64(14:43 KST)
- 관찰: public.attachment_content_sha에 GH_931 행 0(GH_930과 같음 — GH 첨부는 sha 표에 안 적히는 듯)
