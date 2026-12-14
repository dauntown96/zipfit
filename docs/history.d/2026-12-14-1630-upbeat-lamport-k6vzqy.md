# 2026-12-14 — 코드·운영 — 단지 좌표 정리: none 옛 시도 기록 · 좌표 없는 세대 단지 3 · 매칭 비교식 btrim

- 데이터 쓰기(관리 API · 한 트랜잭션 · 가드 = 지운 행 5): `complex_geo_attempts` outcome none 옛 기록(keyword·rule_ver NULL · candidates 빈 배열 · 좌표 값 없음) 5행 삭제.
  - 단지 좌표가 이미 있는 9324 · 9325 · 9326의 옛 기록 3행.
  - 옛 기록이 30일 재시도를 막던 8559 · 8999 2행 — 지운 뒤 `complex_geo_complex_targets` 대상 = 8999 · 8559 둘뿐(refill 0) · 다음 채움(기존 cron `zipfit-complex-geo-fill-complex`)이 지금 키워드(시·도+시·군·구+도로명)로 한 번씩 시도.
  - 되돌리기: `docs/rollback/2026-12-14_geo_none_old_attempts.sql`.
- 남은 none 5행 = 단지에 묶이지 않은 세대 주소(부천대장 A5·A6 · 울산태화강변 A-1 · 달성 테크노북로2길 · 제천 청전동) — 그대로.
- 8858(원주태장6): picked 기록의 주소가 다른 단지 5914의 좌표 행에 붙어 있다(같은 주소 두 단지) → 단지 병합 판정 몫 · 멈춤.
- btrim: `complex_geo`·`complex_geo_attempts` 키의 앞뒤 공백 0행(11-22 「51」은 이미 정리됨) · 매칭 함수 비교는 모두 btrim(세대 주소) → 바꿀 것 0.
- 불변식 v3.44 0.
- 우편함: 「코드·운영 — 단지 좌표 정리: none 옛 시도 기록 10 · 좌표 없는 세대 단지 3 · 매칭 비교식 btrim (12-14)」.
