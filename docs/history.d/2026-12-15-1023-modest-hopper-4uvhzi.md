# 2026-12-15 — 코드·운영 announcement_holdings 표 신설 DDL + 옛 공고 13건 코드 단지 소급

우편함 「코드·운영 — announcement_holdings 표 신설 DDL PR + 옛 공고 13건 코드 단지 소급 (12-15)」.

1부 — 마이그레이션 `2026-12-15_02_announcement_holdings.sql`: 새 표 `announcement_holdings`(조사 0장-3 설계 안 칸 그대로 · 유일 키 (announcement_id, content_sha256, row_no) · RLS 켬 · 정책 「read announcement_holdings」 anon·authenticated SELECT · 쓰기 service_role). 행 0 — 채우기는 분석 묶음 몫. 기존 표 변경 0. 되돌리기 전용 시험: RLS true · 정책 1 · ACL = complexes 와 같은 꼴 · 행 0.

2부 — 데이터 쓰기(관리 API 한 트랜잭션 · 10:2x KST · 가드: 새 코드 단지 12 ∧ 세대 149 ∧ 도로명 새 단지 0 ∧ 병합 0 ∧ 같은 코드 두 단지 0 ∧ 칸↔별칭 어긋남 0 ∧ 기존 lh_sbd_lgo_no·road_key 바뀜 0 아니면 롤백): `complex_link_announcements` 13공고(…20030 · 20039 · 20054 · 20274 · 20297 · 20360 · 20727 · 20803 · 20905 · 20912 · 20925 · 20936 · 20960) → code_new 12 · code_unit 149 · 단지 3,558 → 3,570 · 세대 complex_id 12,945 → 13,094 · announcement_complexes +13 · road_key 빈 단지 3 → 15. 안 C′ 회신의 「세대 165」는 담양삼만 두 공고를 따로 센 합으로 잘못 적은 값이고 실제 빈 세대 행은 149. 쓰기 뒤 새 코드를 가진 다른 공고 2쌍(…20022 울산태화강변 영구 최초 · …21005 인천계양 A3 가정어린이집 운영예정자)은 다음 매시 안전망 ⓪이 잇는다.
