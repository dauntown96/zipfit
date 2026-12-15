# 2026-12-15 — 자동 — run 678 · SH 동작구 신혼부부(수요자맞춤형) 잔여세대 — 보류(공고문 스캔본)

- 회차: 감지 루틴 run 678(발송기 호출 · 사유 grace · 이번 몫 1 · 남은 대기 0) · 루틴 지시 v2.32 · 스킬 analysis v11.16 · reverify v5.15 · record v2.13 · 후속 처리 0(우편함에 진행 요청 「운영 — 데이터 쓰기」 없음) · 열린 이슈 #1603(health-screen — 착수를 막지 않음) · 비밀 가드 탐침 막힘(정상)
- 대상: SH_314821 「동작구 신혼부부(수요자맞춤형)주택 잔여세대 입주자 모집 공고」(SH · 공고 2026-12-14 · 원문 ID NULL → 그룹 대표 = 자신) → 상태 「보류(자료 대기)」 · batch_label 2026-12-15-자동run678
- 원문: SH 첨부 3을 fetch-attachment로 Drive `[임시] SH_314821`(ensure_folder · 새 폴더)에 올림 — 모두 uploaded: 공고문 PDF 27쪽(sha 9af48141…) · 제출서류 양식 hwpx(89a70829… · 서식) · 평면도 PDF 2쪽(bc500c4b…). SH 공고 페이지 보이는 글자 읽음
- 보류 사유: 공고문 PDF 27쪽이 전부 스캔 JPEG(1405×993 · 120ppi · 90° 돌아감)이라 글자층이 없고(pdfplumber·pdftotext 0자), hwp·hwpx 판본도 없다 — 스킬 「구조 추출 전부 실패 → 보류(자료 대기) · 쓰지 않음」. 쪽 이미지를 눈으로 읽어 원문 문장 그대로 옮기는 방법은 선례가 없어 루틴이 정하지 않았다(claude.ai 판정 몫)
- SH 페이지 값(pending_fields에만): 접수기간 2026.12.21.(월) ~ 2027.01.04.(월) 등기우편 · 2개소 4세대 · 당첨자 발표 2027.03.15.(월) 17시 이후 — 카드 apply_start·apply_end NULL 그대로
- DB: announcement_analysis 1행만(생존 가드 · analysis_write_guard 통과 · 09:25 KST) · 산물 4표 0행 · 일정·경로 0
- 분석률(supabase/metrics/analysis_rate.sql · 00:21 UTC): 54/54 — 분자 불변(이 공고는 apply 날짜가 NULL이라 분모 밖)
- 코드 변경 0 · DDL 0
