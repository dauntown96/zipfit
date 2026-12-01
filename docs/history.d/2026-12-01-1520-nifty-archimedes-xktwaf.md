# 2026-12-01 — 코드·운영 마흔째: 화면 점검 오래 걸림 까닭 → 목록 기다림 가름·다시 열기 · 봇 커밋 승인 되돌림 끊기 · 주간 발송 감시 · 재분석 큐 0.5초 · backfill 짝 칸

우편함 「코드·운영 — 마흔째」(4298aaa7e15581b5b96efc5b8e9968e3) · 다운님 12-01 14:52 · 사용자 화면 변경 0 · index.html·sw.js 0.

- 0장: 최근 7일 health-screen 92실행(PR 57 · push 20 · 발송 15) — 「점검」 단계 중앙값 PR 193초 · push 204초 · 발송 211초 · 최대 1,083초(18분 감시 시한) · 실패 21(접근성 기준선 8 · 점검 실행 3 · 데이터 판정 7 · 로그인 1) · 다시 돌림 5실행. 18분 둘 — run 46581429941(브랜치 점검 · 첫 goto networkidle 90초 넘음 · 같은 잡 퍼즈 goto 도 90초 넘음 → 같은 쪽 다시 열기 뒤 목록 기다림에 바깥 시한이 없어 진단 evaluate 까지 멈춤) · run 46550835842(해외 경로 느림 — 서른일곱째 가름 전).
- 할 일 1 `screen-check.mjs`: 첫 열기 `load` 60초(바깥 75) · 목록 기다림 60초(바깥 70) · 막히면 **새 문맥**으로 한 번 더 · 두 번 다 막히면 마지막 쪽 상태로 가름 — 쪽 응답 없음 = 점검 불능(blind_reason page_hang · health-screen-blind 이슈 길) · 목록 2xx 인데 빈 화면·목록 오류·요청 안 보냄 = ❌ · 응답 없음 = 경로 느림 가름. `extra.list_wait` 에 시도마다 목록 요청 상태. 시험 입력 empty_list · page_hang. 로컬 주입: 빈 목록 ❌ 124초 · 쪽 멈춤 점검 불능 144초 · 목록 끊김 ⚠️ 경로 느림 128초 · 정상 첫 열기 통과.
- 할 일 2 visual.yml: update 는 기본으로 커밋하지 않음(입력 bot_commit=true 일 때만 옛 길) · `scripts/visual-baseline-pull.sh <run_id>` 가 아티팩트 visual-out 의 기준 그림을 받아 세션이 커밋(봇 커밋 → 체크 「승인 필요」 0) · visual.mjs 실패 안내 문구.
- 할 일 3 ops-check `weekly_dict_recheck` · `weekly_dict_gap`(7일 + 하루 안 204 · 기록 없음은 장치 8일 넘으면 ⚠️).
- 할 일 4 `get_reanalysis_queue` 11.9초 → 0.52초(마이그레이션 `2026-12-01_06` · winner·grp MATERIALIZED · 완료 묶음 키 done_keys · 전후 md5 같음).
- 할 일 5 backfill-kit: extracted_facts 를 쓰는 행은 extracted_by 값 필수(계획 단계 멈춤) · 시험 56/56.
