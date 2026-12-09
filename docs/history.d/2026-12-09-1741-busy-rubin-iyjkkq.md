# 2026-12-09 — 코드·운영 일곱째 묶음: 지방공사 받기 문지기 · robots 사이트 전체 막힘 닫기 · 분할 업로드 MZ 머리 · 단위 시험 CI · 원장 원천 9 덧

우편함 「코드·운영 — 12-09 일곱째 묶음 …」(4318aaa7e1558135a570) — 요청 + 덧(17:24 다운님 결정 「영리 목적 아님 · LH 선례(11-10)대로 진행 · 기관 문의 안 함」) + 덧 2(17:33 다운님 판정 「robots 사이트 전체 막힘 호스트는 자동 받기 닫고 업로드 길」).

- 덧 할 일 0: #1530 이 걷은 받기 길 셋(충북 `www.cbdc.co.kr` · 창원 `www.changwon.go.kr` · 군산 `www.gunsan.go.kr`)을 #1529 줄 그대로 되살림(`_shared/board-hosts.ts` — 16:28 멈춤 주석 → 17:24 다운님 결정). 몰림 막기·차단 감지가 이 셋에 걸리지 않아(LH `lh_file_gate` 는 lhFile.do 만) 같은 꼴을 같은 회차에 더함:
  - DB `supabase/migrations/2026-12-09_04_board_file_gate.sql` — 표 `board_file_fetch_log`(LH 밖 본 받기 길 기록 · robots 판정 칸) · `board_file_host_stop`(차단 감지로 멈춘 호스트 · 다시 켜기는 행 지움) · `board_file_gate` · `board_file_gate_done`(호스트마다 동시 1 · 받기 사이 3000ms · 10분 상한 40 · 최근 허락 3번 차단 꼴이면 멈춤 — `lh_file_gate_done` 과 같은 갈래).
  - EF `fetch-attachment` — LH 밖 호스트 본 받기 길에서 robots.txt 판정(`robotsFor`)을 내고 `board_file_gate` 에 적음 · `gate: true`(위 셋)는 문지기(못 부르면 받지 않음) · 결과는 응답 직전 `board_file_gate_done`.
  - health-ops ❌ `board_file_block`(멈춘 호스트 · gate.mjs HARD 밖 → health-ops-soft).
- 할 일 1·2(덧 2): robots `User-agent: *` `Disallow: /` 호스트 — 제주 `www.jpdc.co.kr` 받기 경로·게시판 파서 `jpdc` 걷음(관측만 · probe 는 robots 단계에서 길 요청 0) · 표에 `robotsSiteBlocked`(제주 · 안산 `www.ansanuc.net` · 세종 `www.sjfmc.or.kr` — 12-09 17:38 컨테이너 재측정). 김제 `www.gimje.go.kr` 는 `Disallow: /board` · `Allow: /` 라 사이트 전체 막힘이 아니어서 넣지 않음. EF 본 받기 길은 실행 때 robots 루트 「/」가 막히면 바깥 요청 전 403 `robots_site_blocked`(기록 행 하나) · 경로 일부 막힘은 기록만. 열린 제주 공고 0(전체 12).
- 덧 2 새 ℹ️ `robots_closed_open` — 그 호스트들의 열린 미분석 공고(첫 값 0) · 사본 목록 `.github/health/robots-closed.mjs`(node 20 이 .ts 를 못 읽음 · 표와 같은지 시험).
- 할 일 3: 분할 업로드(`large=resumable` · zip 풀기 포함) 첫 청크 전 MZ 머리 검사 → 세션 버리고 422 `executable`.
- 할 일 4: `db-migrations.yml` check 에 `scripts/board-hosts.test.mjs`(31) · `probe-pick.test.mts` 를 넣음(node 22 · DB 0).
- 할 일 5: `docs/data-sources.md` 원천 9 머리 · 9c~9h — 경북 이용약관 「서비스에 게재된 자료를 상업적으로 사용할 수 없습니다」 · 광주 「All Rights Reserved.」 · 경남 약관·저작권 쪽 없음 · 제주 「robots 전면 막힘 — 받기 닫음」 · 공공누리 FAQ K3 · K4 · 판단 칸 다운님 결정(17:24) · 덧 2 판정(17:33).
- 할 일 없음으로 남긴 것: collect-announcements 게시판 파서 단계의 robots 판정(사이트 전체 막힘 제주는 파서를 걷어 길 0 · 나머지 파서 호스트(부산 · 광주 · 경북 · 경남)는 판정 없이 그대로).
