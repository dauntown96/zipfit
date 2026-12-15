# 2026-12-15 — 코드·운영 안 C′ 구현: LH 단지 코드로 공고 잇기 · 빈 탭 매시 다시 짝짓기 · 코드로 단지 세우기 + 병합 · 점검 숫자 둘

우편함 「코드·운영 — 안 C′ 구현 …(12-15)」(안 C 0장 회신 채택). 마이그레이션 `2026-12-15_01_complex_lh_code_link.sql` 하나 · 함수만 깔고 데이터는 매시 41분 `zipfit_ops.complex_link_pending`이 잇는다(소급 쓰기 0).

- `complex_link_announcements` — ⓪ 공고 코드(단지 그림 ∪ 커트라인 pan_id ∪ 공고 페이지 탭)가 이미 lh_code 별칭이면 그 build 단지에 `announcement_complexes`(source lh_code) · ⑥ 도로명 키 없는 건설형 공고 · 코드 하나 · 빈 세대 행 → 그 코드 단지에 잇거나 road_key 비운 단지로 세움(세대 행 없는 공고는 세우지 않음) · ⑦ 병합 — ①⑤가 새 단지를 만들려 할 때 공고 코드 하나의 road_key 빈 단지가 있으면 그 단지에 road 별칭·road_key(빈칸만). 반환에 code_link · code_new · code_unit · merge.
- 새 함수 `complex_lh_coords_rematch()` — 빈 complex_id 탭 행을 put과 같은 ①②③으로 다시 짝짓기(②③ 짝이면 빈 번호 채움 · 핀은 안 씀) + 탭 도로명 키 병합.
- `complex_link_pending` — 맨 앞에 rematch(결과 tab_relink) · 대상 ③(코드 단지 있는데 안 이은 공고).
- health-ops ℹ️ (55) `lh_code_unlinked` — 안 이은 쌍 · 탭 빈 complex_id 행 수 · `complex_link_daily` 변경 수에 새 칸 넷.

되돌리기 전용 시험(관리 API · 09:2x KST): 안 이은 쌍 117 → 0(잇기 121 = 117 + 21173·21192 정정본 넷) · 빈 탭 7 → 1(…21058) · 9396 C02494 · 9397 C01969 · 같은 코드 두 단지 0 · 칸↔별칭 어긋남 0 · 기존 lh_sbd_lgo_no·road_key 바뀐 행 0 · 둘째 실행 변경 0 · 코드로 세운 단지 0 · 병합 0. 같은 실행의 세대 75행 · 새 단지 24는 옛 함수도 그대로 내는 값(분석 묶음 열넷째 새 세대 행 — 이 변경과 무관).
