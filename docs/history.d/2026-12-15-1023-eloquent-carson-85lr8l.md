# 2026-12-15 — 분석 묶음 열넷째 남은 일(…20722 보조 자료 20건 + 판정 셋)

우편함 「분석 묶음 — 열넷째 남은 일(…20722 보조 자료 20건 + 판정 셋) · 보유주택목록 2건 채우기 (12-15)」 1부. 2부(announcement_holdings)는 표·DDL PR이 아직 없어 시작하지 않음.

- …20722 보조 자료: `collect-lh-promo` collect `?id=` 로 홍보물 목록 20행을 `announcement_promo_files`에 남김(마감 공고라 정기 수집 밖이었음).
  - 세대 행이 있는 주택 4곳의 파일 4건 중 3건을 문지기 `fetch-attachment` upload로 Drive `[임시] 2015122300020722`에 올려 `announcement_extras` 3행 연결 —
    해오름-2 주택사진(photo · 1쪽) · 정우빌B 주택사진(photo · 1쪽) · 나래지움A 평면도(floorplan · JPG). `unit_key` = 건물 머리 키 · `image_link` · `source_url` · `content_sha256`.
  - 진주금산면(드림빌) 내부사진은 hwp(2019) — 썸네일 불가라 받지 않음. 나머지 16건은 세대 행 0인 주택 9곳 — 받지 않음. 상태는 「완료(보조 누락)」 유지.
  - lhFile.do 직접 호출 0(문지기 3회 · 모드 normal).
- 판정 (1) …20808 행 1097: 끝 줄 「★ 계약금 … ★ 잔금 …」(xlsx 문장)을 떼어 새 정책 행(source_file = 공급주택목록 xlsx · 원문 두 칸 그대로 두 줄 · 요점 plain-check v3 통과)으로. 1097은 hwpx 일곱 줄로. 정책 30 → 31(다운님 선택 2026-12-15).
- 판정 (2) …20722 region · (3) 창원 building_name: 원문 표기 그대로 두는 판정 — 변경 0행.
- 검사: 불변식 v3.44 [] (커밋 전 되돌리기 시험 · 커밋 뒤) · 깨진 글자 0 · 미매핑 category 0 · 분석률 54/59(열린 공고 · 분자 불변 — 대상 공고 모두 마감).
- DB 데이터 쓰기 1건(관리 API · analysis_write_guard). DDL 0 · EF 0 · 코드 0.
