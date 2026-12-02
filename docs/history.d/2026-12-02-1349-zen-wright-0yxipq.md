# 2026-12-02 — 코드·운영 마흔일곱째: 상태판 screen_stall ref 거름 · GH 마감 공지 ↔ 카드 맞춤 ℹ️ · 발송기 #보조 갈래(꺼짐)

- 우편함 「코드·운영 — 마흔일곱째: 상태판 screen_stall ref 거름 · GH 마감 공지 ↔ 카드 맞춤(ℹ️까지) · 발송기 #보조 갈래(켜기 칸 · 끄기)」.
- 0장 1 — `ops_health_findings` 읽는 자리: 상태판 list_user_fail · attach0(main 실행 run_at 으로 맞춤 · 거름 있음) · screen_stall(거름 없음 → 할 일 1) · `docs/launch-gates.sql` g4 last_human_event_kst(거름 없음 → 할 일 1) · empty_tabs · missing_7d(마흔여섯째에 거름).
- 0장 2 — GH 공지 12행 중 마감 안내 8행(472·471·463·457·452·450·448·447) ↔ GH 카드 4: 맞음 2(472↔GH_843 · 471↔GH_850) · 둘 다 닫힌 카드 · 열린 카드 맞음 0(멈춤 조건 아님) · 450 「26년 1차 청년」은 GH_855 「26년 2차 청년」과 안 맞음(오탐 0) · 부분 마감 표지 457 「1,2순위마감」 · 450 「1순위마감」.
- 0장 3 — 「완료(보조 누락)」 1(닫힌 LH 2015122300019793 · 열린 0) · 이미지 목록 행 0 → 미연결 0.
- 할 일 1 — 마이그레이션 `2026-12-02_07_status_board_screen_stall_main` · `ops_status_board` screen_stall 멈춤 기록·ok_after 를 ref 'main' ∧ simulate 없음 실행만 · 파일 안 시험(가지 실패 · 시험 실패 뒤 전후 같음 · main 대조군만 바뀜 — 옛 함수에 돌리면 GUARD 로 실패함을 먼저 확인). `docs/launch-gates.sql` last_human_event_kst 같은 거름.
- 할 일 2 — 마이그레이션 `2026-12-02_08_gh_notice_card_matches` · 새 함수 `gh_notice_card_matches()`(몸통 맞춤 · 게시일 ≥ 카드 공고일 · partial_tag · card_open · service_role 만) + 운영 점검 ℹ️ `gh_notice_match`(열린 카드 맞음 수 · 전체 맞음 · 표지). 데이터 쓰기 0 · 발송기 갈래 0. 파일 안 시험(같은 몸통 부분 마감 공지 → 맞음 1 · 차수 다름 · 당첨자 · 옛 게시 → 0).
- 할 일 3 — 마이그레이션 `2026-12-02_09_dispatch_supplement` · `analysis_dispatch_config.supplement_enabled boolean not null default false` · `analysis_dispatch_tick` xcand(#보조) · 파일 안 시험(거짓 0 · 참 waiting 1 · 목록을 이은 뒤 dropped). 켜지 않음.
