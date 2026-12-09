# 2026-12-09 — 코드·운영 일곱째 묶음 뒤따름: 보안 권고 허용 목록에 새 내부 표 둘

- #1536 병합(17:44 KST · 29f56ad) 뒤 첫 health-ops(17:55 실행 48265445885)가 보안 권고 ⚠️ 를 하나 늘림(경고 4 → 5): `rls_enabled_no_policy_public_board_file_fetch_log` · `…_board_file_host_stop`(INFO).
- 두 표는 RLS 켬 · 정책 0 · anon·authenticated 권한 0 — service_role(EF fetch-attachment · DB 함수 board_file_gate·board_file_gate_done)과 운영 점검만 쓰고 읽는 것이 의도(원칙 15 · `lh_file_fetch_log`·`lh_file_host_stop` 과 같은 꼴).
- `.github/health/security-allowlist.json` 에 intended 두 줄을 더함. DB 변경 0 · 화면 파일 0.
- 우편함 「코드·운영 — 12-09 일곱째 묶음 …」(4318aaa7e1558135a570) 판정 기준 공통 「운영 점검 ⚠️ 늘어남 0」을 맞추는 몫.
