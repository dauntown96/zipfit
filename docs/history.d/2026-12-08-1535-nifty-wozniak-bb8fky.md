# 2026-12-08 — 코드·운영 12-08 일곱째: 보안 감사 후속(complex_geo 칸 권한 · 효력 0 정책 · EF 비밀 상수 시간 비교)

- 우편함 「코드·운영 — 12-08 일곱째(보안 감사 후속 · 화면 0)」.
- S1: `complex_geo` 공개 역할(anon·authenticated) 표 SELECT 회수 → 칸 수준 GRANT 다섯(id · matched_from · complex_id · lat · lng — 화면 zfComplexGeoGet 이 쓰는 칸). 좌표제공 원값 ent_x · ent_y 공개 차단. 불변식 v3.40 V30(공개 역할이 다섯 칸 밖 SELECT 면 위반 — 적용 전 30 → 0).
  - 되돌리기 시험: anon 으로 화면 질의 3,439행(= postgres 좌표 행 수) · ent_x 는 permission denied.
- S5: 효력 0 정책 다섯 DROP — rental_housing_stats INSERT·UPDATE(service_only) · rental_housing_history INSERT(service_only) · category_discovery_log · data_categories SELECT(public · 공개 권한 0). usage_events anon INSERT 정책은 효력 있음(칸 INSERT 넷 · 화면 zfLog)이라 남김. 보안 권고 rls_enabled_no_policy 둘을 허용 목록(intended)에.
- S4: EF 12개의 비밀 머리 `===`/`!==` 비교 → `_shared/secret-eq.ts` secretEquals(길이 차이도 섞는 XOR · 기대값 빈 문자열이면 false) + 단위 시험.
- 0장: announcements.deposit_max — 채움 0/4,028 · 쓰는 코드 0 · 읽는 코드 0(목록 RPC 내부 a.* 통과뿐 · 화면 deposit_max 는 get_announcement_price_summary 의 세대 집계 칸).
