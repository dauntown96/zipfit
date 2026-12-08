# 2026-12-08 — 코드·운영 12-08 다섯째 PR A: 단지 좌표 시도 기록 칸 · 매칭 원문 btrim · 임대기간 칸

- 우편함 「코드·운영 — 12-08 다섯째」 1·2 · 덧 ⑥(칸만).
- `complex_geo_attempts`에 `keyword` · `rule_ver` 칸. 새 함수 `complex_geo_rule_ver()`(규칙 판 한 곳 — 지금 `2026-12-08`) · `complex_geo_keyword(sido, sgg, road_key)`(logic.ts `keywordOfComplex` 거울 — 단지 300개 대조 300/300 같음).
- 대상 함수 둘(`complex_geo_targets` · `complex_geo_complex_targets`): 'none' 은 기록 keyword·rule_ver 가 지금과 같을 때만 30일 막음(NULL 옛 행은 종전대로) · 결과에 `rule_ver`.
- put 둘: keyword·rule_ver 기록 · 키 = btrim(주소). 단지 put 은 EF 키워드가 거울과 다르면 거울 값을 남기고 note 에 적는다(무한 재시도 막음).
- 매칭 원문 비교를 `matched_from = btrim(세대 주소)`로(`complex_link_announcements` · 대상 둘 · `zipfit_ops.complex_link_pending`) · 저장 키 앞뒤 공백 51 + 51행 btrim(중복 생기면 예외 — 되돌리기 시험 중복 0).
- EF `complex-geo-fill`: 결과에 keyword · rule_ver 실어 put.
- `announcements.lease_term_text` 칸(LH 상세 dsEtcInfo LSTR_CTS 원문) — 채우는 수집 함수 변경은 다음 PR(칸이 먼저 있어야 상세 upsert 가 깨지지 않는다).
- 화면 0.
