# 2026-11-30 — 코드·운영 서른셋째: 불변식 v3.35 — V10a route 허용값 = DB CHECK(글자 목록 걷음) · V10d CHECK 읽기

- `supabase/invariants/v3.35.sql`(현행 · migrate.py 가 가장 큰 번호를 고른다): V10a 의 route 허용값을 글자 다섯('인터넷·모바일','현장','전체','우편','이메일' — v3.19)으로 박지 않고 `announcement_apply_routes_route_check` 정의에서 읽는다(CTE `route_ok` — `pg_get_constraintdef`의 `'…'::text` 값). V10d — 그 제약을 못 읽으면 한 줄 위반(그때 V10a route 대조는 건너뜀).
- 계기: 서른둘째 #1356(CHECK +「인터넷」) 뒤 v3.34 기준선 위반 5 — V10a 「route=인터넷」 GH_850 800·801·802 · GH_855 1162·1163(분석 묶음 D3 2차 회신 ②). 「이메일」은 v3.19 가 목록에 넣어 위반이 아니었다.
- 실행(읽기 전용 · 14:3x KST): v3.34 위반 5(모두 위 V10a) → v3.35 위반 0 — 그 밖 검사 0 → 0(전후 같음).
- 되돌리기 전용 시험(한 요청 · 셋 다 되돌림 · 피할 창 밖 :29): ㄱ 엉터리 값 「팩스」(CHECK 걷고 넣은 뒤 NOT VALID 로 되살림) → V10a 1행 · ㄴ CHECK 에서 「인터넷」 뺌 → V10a 5행 · ㄷ CHECK 없음 → V10d 1행(V10a 0). 시험 뒤 CHECK 여섯 값 그대로.
- `supabase/invariants/README.md` 현행 줄.
- 우편함 「코드·운영 — 서른셋째」(4288aaa7e1558137b9f9) · 서른둘째 ⑦.
