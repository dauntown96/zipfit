# 2026-12-01 — 코드·운영 서른여덟째: 안양도시공사 첨부 길 조사 · 블록 줄 ↔ 펼친 합 대조 점검 · 화면 점검 detail 고정 표본

우편함 「코드·운영 — 서른여덟째」(4298aaa7e15581108d7bcc719570b930) · 사용자 화면 변경 0 · index.html·sw.js 0.

- 0장 1 안양도시공사(MYHOME 21629_1·_2): MYHOME url 이 청약 사이트 첫 화면(`https://auchome.auc.or.kr`)뿐 · 서버(DB net · 서울) robots 404(규칙 없음) · 첫 화면 200 · 공지 목록 `POST /jsp/guser/notice_list.jsp` 200(128건 · 첫 줄이 이 공고 Noticeid 281) · 상세 `POST /jsp/guser/notice_view.jsp?Noticeid=281` 200(첨부 PDF 1) · 받기 `POST /jsp/admin/fileDownload.jsp` file_id 209 · detail_file_id 466 → 200 `%PDF-1.6`. 받히지만 POST 전용 · 게시글 GET 주소 없음 → 부산·광주 꼴(MYHOME url 이 상세 주소 · GET 받기)에 안 맞아 할 일 1 고침 0(수집 게시판 단계 + fetch-attachment POST 갈래가 필요 — 회신 ②). 컨테이너는 그 호스트가 허용 목록 밖(CONNECT 403).
- 0장 2: `attach0_unanalyzed`(PR #762)가 이미 main — 지금 값 1(21629_1 · 안양도시공사 · 시작 11-30) · 할 일 2 고침 0.
- 할 일 3 `.github/health/block-line.mjs` + screen-check ⑧-2 `block_line`: 열린 다단지 카드를 펴고 블록마다 펼쳐 화면 함수(buildHousingUnitList · zfReserveCommon · zfReserveOnly)로 머리 수 합 → 블록 줄 수와 대조 · 다르면 ⚠️. 로컬(배포본 + 목록 캐시 대역): 카드 29 · 블록 106 · 견줌 97 · 다름 0 / `SIMULATE=block_line` 주입 다름 1.
- 할 일 4 `a11y.mjs` detail-390: 첫 카드 대신 고정 표본 `DETAIL_SAMPLE` …21159(나주용산1 영구임대 · 마감 2027-01-15 · zfOpenNoticeByKey 와 같은 길) · 없으면 첫 카드 대체 + 값 줄에 표시. 두 번 재 같은 카드 · 같은 결과. 군산 상시 …20453 은 기준선 「색 회귀」(div.poi-loading #000000 ❌ — 기준선은 표시층 몫)라 뺌.
- 0장 6: 목록 응답 닫힌 행 1,002/1,088 = JSON 88.0% · 칸별 상위 url 7.0% · title 4.8% · relaxation_detail 4.5% · region_names 3.0%(표만 · 고침 0).
