# 2026-12-09 — 코드·운영 12-09 셋째 묶음: 시각 고정본 juso 좌표 걷기 · 화면 점검 「대상 표지 없음 n/m」 · anyone-bundle 시험 · 운영 점검 한 왕복 · EF 낡은 주석

우편함 「코드·운영 — 12-09 셋째 묶음 …」(4318aaa7e155815bac8df2923b7eadea). 화면 파일 0 · DB 쓰기 0.

1. 시각 고정본 juso 좌표(기준 위반): `.github/health/visual/fixture.json.gz`의 complex_geo 응답 7항목(좌표 든 행 6) lat·lng를 가짜 점으로 — `.github/health/visual-geo.mjs`(complex_id sha1 → 내륙 상자 · 원래 좌표를 읽지 않음 · ent_x·ent_y는 null) · 항목에 `_geo_fake` 표지. `visual.mjs` `--record`가 새 complex_geo 응답을 같은 함수로 거르고, 견주기·갱신은 표지 없는 complex_geo 항목이 있으면 그리기 전에 멈춘다. 다른 113항목은 그대로(구조 대조). 시험 `visual-geo.test.mjs` 5/5. 저장소 다른 파일 좌표 꼴 0(셈). 옛 고정본은 git 기록 18커밋(2026-11-10~12-09)에 남는다 — 기록 다시 쓰기 0(판단: 「앞으로만 막는다」 — 백업 덤프 좌표 제외와 같은 축).
2. 화면 점검 페르소나 여정 값에 「대상 표지 없음 P1 n/m · P2 · P4」(매칭 결과 중 공급대상 판정값 null) — `scripts/target-persona-check.mjs`(`untagged`) · `.github/health/screen-finish.mjs`(값 한 줄 · 판정 0). 로컬 첫 값 14:4x KST: P1 21/35 · P2 11/24 · P4 31/57.
3. `scripts/anyone-bundle.test.mjs` — `classifyNoticeType`이 부르는 `zfSubType`·`zfClassifyText`를 함께 떠 넣음 → 23/23.
4. 운영 점검 rent_terms_arith — `RENT_BOTH_SQL`(임대조건 행 · 이율 한 왕복 · 결과 md5 두 조회와 같음) · 두 왕복 약 4초 → 1.6초. ops 잡 시간: #1518 전 8회 189~284초 · 뒤 6회 209~346초(13:25 346 외 209~259) — 늘어난 몫은 흔들림 폭 안.
5. `supabase/functions/save-user-profile/index.ts` 31행 주석 「다음 마이그레이션에서 DROP」 → 「2026-11-23 DROP 했다」(칸 없음 실측 0). index.html 2290 줄은 다음 표시층 판.
