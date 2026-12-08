# 2026-12-08 — 코드·운영 12-08 둘째 묶음(단지 좌표 갈래 A·B·C · 사전 SQL 셋 · ㊸ 대표 축)

우편함 「코드·운영 — 12-08 둘째 묶음」(화면 0).

- 갈래 A — `complex_geo_complex_targets`: 시군구 없는 단지(키워드가 시도 + 도로명뿐이라 juso가 결과를 못 고르던 10단지)를 대상에서 뺀다(`complex_sigungu_fill`이 시군구를 채우면 다시 대상).
- 갈래 B — EF `complex-geo-fill` `isExact`: juso 시군구 「천안시 서북구」 ↔ 원 주소 「천안시」(구 없음)를 받는다(원 주소에 다른 구가 있으면 그대로 거름) · 시험 4 더함.
- 갈래 C — `complex_road_key`: 「도로명 N 길 번호」(띄어쓴 「N 길」)를 「도로명N길 번호」로 · 앞 낱말 없는 「N번길」은 바로 앞 낱말을 도로명으로 붙인다. 운영 세대·공고 주소 전수 대조로 바뀌는 키 표는 회신에.
- 할 일 2('none'을 키워드 바뀌면 다시 시도): `complex_geo_attempts`에 키워드 칸이 없어 멈춤 · 칸 더하는 안을 회신 ②로.
- 사전 SQL: `scoring-max-points.sql` 새 잎 `rows_wide`(정규식 「N점 / : ▶」 + table_cells 항목 칸 오른쪽 숫자) · `rent-per-sqm.sql` 새 잎 `by_std_ann_med`(유형별 공고별 중앙값의 중앙값) — 종전 잎 그대로.
- ㊸ 값 끝에 「대표 축 n(같은 회차 · 열린 m)」.
- `CLAUDE.md` secret-guard 줄 — 두 저장소 세션은 Default setup script가 사용자 설정에 건다(2026-12-08 get_environment 실측).
- 데이터 조사(쓰기 전): 공백 51행 btrim은 42행이 원문 세대 주소와 어긋나 멈춤 · 9068↔9069(장안벛꽃로 오탈자)는 단지 병합이라 표까지 · 고아 10은 세대 0 · 공고 잇기 1~3 표.
