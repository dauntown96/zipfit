# 2026-12-08 — 코드·운영 12-08 여덟째 ①: LH 공고 페이지 탭 좌표를 단지 핀 원천으로(source lh_page)

- 우편함 「코드·운영 — 12-08 여덟째」 ① · 다운님 판정 12-08 15:34 「지도 좌표는 네 권장대로」 · 근거 조사 「LH 공고 페이지 지도 좌표 표본 넓히기」(건설형 임대 32/32 공고 · 52/52 탭).
- 수집: EF collect-lh-images 가 이미 여는 LH 공고 페이지에서 탭마다(같은 N) 단지명 · 소재지 · 숨은 폼 sbdLgoNo · lat_N/lng_N 을 읽는다(`parse.ts` parseMapTabs · 한국 범위 밖 좌표는 버림 · 뒤바뀐 위경도는 바로잡음). 단지 잇기(complex_link_announcements) 뒤에 `complex_lh_coords_put` 을 부른다. probe 응답에 탭 요약(좌표 값 대신 has_xy).
- DB(마이그레이션 2026-12-08_07_lh_page_coords):
  - 새 표 `complex_lh_coords`(공고 · 탭 번호 한 행 · 원문 값 · 공개 역할 권한 0 · RLS 켬 · 정책 0 — 보안 권고 허용 목록에 의도 한 줄).
  - `complex_geo.source` 에 `lh_page` · road_needed 를 lh_page 에도 푼다(새 칸 0 · 공개 칸 다섯 그대로).
  - `complex_lh_coords_put`: 짝짓기 ① 단지 번호(lh_sbd_lgo_no ∪ lh_code 별칭) → ② 도로명 키(road_key ∪ road 별칭) → ③ 같은 공고 세대 주소(공백 걷음) · 이름 짝 0 · 규칙끼리 다르면 rule_conflict · 둘 이상이면 ambiguous(건너뜀). ②③으로 짝이 서면 빈 lh_sbd_lgo_no 를 채움(lh_code 별칭 · 그 번호가 다른 단지에 있으면 code_conflict). 핀은 juso 좌표 없는 단지만(행 없음 → lh_page 새 행 · juso 행 좌표 빈 값 → 그 행을 lh_page 로).
  - juso 먼저: `complex_geo_complex_targets` 는 lh_page 행만 있는 단지도 juso 채움 대상 · refill 은 도로명 칸 있는 lh_page 행도 본다 · `complex_geo_complex_put` 은 juso 가 찾으면 lh_page 행을 juso 로 바꾼다(juso 좌표가 비면 LH 좌표 유지).
- 운영 점검 ㊼ `lh_page_far` — 같은 단지 juso 좌표와 LH 탭 좌표가 300m 넘게 갈리면 ⚠️(값 칸 = 단지 id · 거리만).
- 롤백 전용 시험(가짜 좌표): 9065(juso 좌표 빈 값) → pin_fill · 9069 → 도로명 키 짝 pin_new · 9222 → 단지 번호 짝 pin_new · 5904(juso 있음) → pin_kept · 지번 탭 → none · 범위 밖 좌표 버림 · juso picked(좌표 있음) → lh_page 행이 juso 로 · juso 좌표 빈 값 → LH 좌표 유지 · coord none 이 lh_page 좌표를 지우지 않음 · anon SELECT 0.
- 지번 탭 3(…21116 · …21137 A-1·A-3): complex_aliases alias_type CHECK 에 지번 꼴이 없어 요청서 멈춤 조건대로 단지 행 세우기 0(0장 표만) — 탭 좌표는 complex_lh_coords 에 complex_id 빈 채로 남는다.
- 덧: PR 체크가 `migrate.py` 에서 `TypeError`(적용 전 anon 측정 중앙값 0ms → 비율 None 을 `:.2f` 로 찍음)로 죽었다 — 마이그레이션 결과와 무관(로컬 같은 SQL: 전 1ms · 후 0ms · 불변식 0 → 0). 비율이 없으면 「비율 못 셈(전 0ms)」으로 찍게 한 줄 고침(판정 규칙 그대로).
