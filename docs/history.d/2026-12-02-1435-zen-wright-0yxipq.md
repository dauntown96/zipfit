# 2026-12-02 — 코드·운영 쉰째: 분석 국면 D 셈 운영 점검 ℹ️ 둘(rent_verdict_gap · round_gap_open)

- 우편함 「코드·운영 — 쉰째: 분석 국면 D 셈을 운영 점검 ℹ️로(㎡당 판정어 문턱 8 못 받는 열린 카드 · 채울 수 있는 묶음 · 지난 회차 빈칸 MYHOME 쌍둥이 덮음)」.
- `rent_verdict_gap` ℹ️ — 문턱은 `index.html` `ZF_RENT_SMALL_N`을 읽는다(사본 0 · 못 읽으면 ⚠️ 점검 불능). 묶음 = 스냅숏 `zipfit_ops.rent_sqm_quartiles` 시·도 행 n_open > 0 ∧ n < 문턱. 후보 = 마감 1년 안 닫힌 목록 대표 중 같은 제목 키 ∧ 같은 마감 구성원에 완료 계열 분석 없음 ∧ 묶음 첨부 > 0 ∧ 취소공고 아님 · 유형·시·도는 스냅숏 셈 `rent_sqm_quartiles_refresh`와 같은 규칙(`housing_type_map` std_type · 옛 시·도 이름 → 지금 이름). 12-02 14:3x 실측: 문턱 8 · 묶음 16 · 채울 수 있음 8(모자란 합 26) · 전체 모자란 합 63 — claude.ai 셈(16 · 8 · 26)과 같음. DB 시간 약 550ms(첫 판 3.25초 → 제목 키를 한 번만 묶어 셈).
- `round_gap_open` ℹ️ — `announcement_round_links` 앞 → 뒤(뒤 회차 마감 ≥ 오늘 KST ∧ 숨김 아님) 중 앞 회차 미분석. 덮임 = 자신 · 같은 마감 ∧ 같은 제목 키 구성원 완료 계열(소급 포함) · MYHOME 은 url panId 의 LH 행. 실측: 이어진 앞 회차 13 · 미분석 1(…19890 → …21145) · 19371_1·_2 는 …19101 로 덮임. DB 시간 약 13ms(첫 판 2.4초 — 목록 함수·OR 안 제목 키 셈을 걷음).
- `health-ops.yml` simulate 선택지 둘(`rent_verdict_gap` · `round_gap_open` — 가짜 한 줄 · ℹ️ 그대로).
