# 2026-12-09 — 코드·운영 12-09 묶음(출처 줄 칸 · 지번 탭 3단지 · MYHOME 시 · 회차 비교 함수 · 문서 두 줄)

우편함 「코드·운영 — 12-09 묶음 …」(4318aaa7e15581799f40) · 앞 회차 「백업 승인 실행(12-08 실패 #54)」 — zipfit-backup run 48193261873 · 커밋 `fae554b` · #54 닫힘.

- 1 출처 줄 칸: `complex_geo.source` 를 anon · authenticated 칸 SELECT 에 더함(마이그레이션 `2026-12-09_01` · 공개 칸 5 → 6) · 불변식 v3.41(V30 허용 칸에 source). 화면 출처 줄(lh_page 갈래)은 원칙 13대로 DB 병합 뒤 표시층 몫.
- 2 지번 탭 3단지(데이터 쓰기 · 관리 API 한 트랜잭션): complexes 9324 고흥도양(C03054) · 9325 의왕월암 A-1(C03031) · 9326 A-3(C03032) — 이름·시도·시군구 = LH 공고 페이지 탭 값 · road_key 없음 · lh_code 별칭 3 · 세대 26행 complex_id(…21116 18 · …21137 8) · announcement_complexes 3 · `complex_lh_coords_put` 재호출로 탭 3 짝(lh_code) · complex_geo lh_page 핀 3.
- 3 MYHOME 시 채움: 열린 MYHOME 시 없는 73행 — 원천 칸(signguNm · fullAdres) 모두 비어 채움 0(전세임대 72 = 시·도 모집 · 집주인 임대 1 = 「[경기남부]」).
- 4 `get_announcement_round_policy_diff(text)` 신설(마이그레이션 `2026-12-09_02` · postgres · service_role 만) — 링크 38 · 쌍 37 · 1,872줄 = 손 SQL(content_raw 배열 대조) 1,872줄 · 어긋남 0 · 다름 1,322.
- 5 `docs/api-expiry.json` · `docs/data-sources.md` juso 두 키 「만료 없음(2026-12-09 다운님 화면 확인 · 구분 운영)」 + `api-expiry.mjs` 「만료 없음」 셈 · `docs/network-allowlist.md` 옛 싱가포르 호스트 줄 걷음.
- 6 마케팅 칸: 이미 2026-11-23 걷힘(`2026-11-23_05` 적용 · EF PR #1242) — 할 일 0.
- 0장: 폐기 토큰은 Actions Secret `SUPABASE_ACCESS_TOKEN` 이 아님(10:25 KST health-ops 관리 API 정상) · 비밀값 목록 API 는 프록시 403 · stale_trigger 첫 값 138/148.
