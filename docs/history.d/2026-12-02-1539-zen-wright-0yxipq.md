# 2026-12-02 — 코드·운영 쉰한째: 운영 점검 ℹ️도 ops_health_findings 에 · 목록 함수 p_type 하위 유형 먼저

- 우편함 「코드·운영 — 쉰한째: 운영 점검 ℹ️도 ops_health_findings에 남기기(claude.ai가 SQL로 다시 잴) · 목록 함수 p_type CASE 사본의 분양 오분류」.
- 마이그레이션 `2026-12-02_10_findings_info_ptype_subtype` — ① `ops_health_findings.result` CHECK 에 'info' 상수 추가(제약 바꿔 끼움 · 표 다시 쓰기 0) ② `ops_health_record` — status 'info' 항목도 result 'info' 행(reason 「이름 — 값」 1000자 · ℹ️ 행 보관 7일 · 돌려주는 수는 경고·실패만) ③ `ops_status_board` list_user_fail · attach0 · screen_stall 값 자리에 `result in ('warn','fail')` ④ `get_announcements_deduped` p_type CASE — 마지막 「 - 」 뒤 하위 유형 먼저(화면 classifyNoticeType 순서) · 인자는 그대로(옛 캐시 화면 호출 404 방지 · 지금 부르는 쪽은 운영 점검 탐침 하나).
- `docs/launch-gates.sql` findings 읽는 세 자리(luf_blind · empty_tabs_last · last_human_event_kst)에 `result in ('warn','fail')`.
- ℹ️ 행 수 어림: 운영 점검 실행 1회 ℹ️ 약 35항목(12-02 14:3x 결과 파일) × 하루 약 52실행(main 47) ≈ 1,800행/일 · 7일 보관 ≈ 1.3만 행 · reason 합 실행당 약 4KB.
- p_type 옛 식 ↔ 새 식(12-02 15:4x · 열린 목록 1,089행): 다른 행 28 — 모두 「공공분양(신혼희망) - 행복주택(신혼희망)」(분양주택 → 행복주택 · …21137 포함) · 나머지 같음.
- 파일 안 시험: 가지·시험 실행 ℹ️1·⚠️1 → 돌려준 수 1 · info 1 · warn 1 · main 화면 ℹ️ runner 「마지막 자리」 → screen_stall 그대로 · 하위 유형 행복주택(신혼희망) 분양 0 · 행복 전부.
