# 2026-12-14 — 1214 코드·운영 세션 후속(LH 문지기 해제 · run 624 홍보물 이음)

- 다운님 승인(10:11 KST 「문지기 풀기는 네 권장대로」) 뒤 10:12 KST `analysis_dispatch_config` lh_file_mode paused → normal · lh_file_block_at null(데이터 쓰기 한 줄 · 사유 칸에 해제 기록).
- 하남 정정 둘: …21201 하남풍산3 정정 10:16 run 671 → done · …21192 하남 장기전세 정정 run 672로 잡힘(10:28). 운영 점검 3858(10:25 KST) 실패 0 → #1550 10:29 KST 자동 닫힘.
- run 624(…21186 대전충남 청년 매입) 홍보물 남은 96건: 812동 평면도 fileid 2033649·2033650·2033652는 보내지 않음 · 나머지 93건 fetch-attachment 문지기 경유(uploaded 57 · skipped_identical 29 · uploaded_revised 6 · html_response 1 = 2033651 같은 812동 평면도 — 맨 끝에 보내 연속 아님 · 문지기 normal 유지) · lh_file_busy 대기 5번(10분 상한).
- zip 9개는 `unzip_drive`로 Drive 안에서 풀어 사진 10장(LH 다시 부르기 0) · 1쪽 PDF 7개는 쪽 그림을 봐 「도면.pdf」만 floorplan, 나머지 photo.
- 갤러리 +74행(photo 73 · floorplan 1 · 같은 건물 같은 그림 19건은 한 행) → 132 · 되돌리기 전용 시험 뒤 본 쓰기 10:41 KST · 불변식 v3.41 0행 · `announcement_analysis` 완료(보조 누락) → 완료(pending_fields 한 줄 · batch_label 그대로).
- 코드 변경 0 · DDL 0 · 우편함 「코드·운영 — 1214 코드·운영 세션」 · 「자동 — run 624」.
