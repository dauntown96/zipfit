# 2026-12-09 — 코드·운영 12-09 다섯째 묶음: host_probe robots 먼저 · 실행 파일 거름 · 충북·창원·군산 받기 길 · 표 밖 호스트 ℹ️ · gmcc 재확인 · 좌표 꼴 문서 검사

우편함 「코드·운영 — 12-09 다섯째 묶음: host_probe가 robots 막힌 길을 매일 부르고 세종에서 실행 파일을 받는 것 고침(기준 위반) + …」.

## 1. host_probe 가 robots.txt 를 먼저 읽는다(기준 위반 고침)
- `supabase/functions/fetch-attachment/probe-pick.ts`(새 · 순수 함수): robots 해석(우리 봇 묶음 › `*` · 가장 긴 규칙 · 같은 길이면 Allow · `*`·`$`) · 응답 → 규칙(2xx 텍스트 = 규칙 · HTML = 규칙 0(창원 — 첫 화면으로 돌림) · 4xx = 규칙 0 · 5xx·연결 실패·바깥 리다이렉트 = 미측정).
- `fetch-attachment` host_probe: 길(상세 · 첨부)을 부르기 전에 그 호스트 robots.txt 한 번(같은 실행 6시간 캐시) → 「막힘」·「미측정」이면 길 요청 0 · 응답에 `robots`.
- DB: `supabase/migrations/2026-12-09_03_host_probe_robots.sql` — `zipfit_ops.host_probe_log.robots`(허용 · 막힘 · 미측정 · nullable · 표 다시 쓰기 없음) · `host_probe_tick` 거두기가 그 칸과 result(`robots_note` · `detail_skipped` · `file_skipped` · `file_exec_blocked`)를 적는다.
- 운영 점검 `host_probe`: robots 막힘은 「길 요청 0」으로 따로 셈(안 열림 아님) · 미측정은 안 열림.

## 2. 첨부 고르기 좁힘 · 실행 파일 거름
- probe 첨부 고르기: 종전 「download 꼴 첫 링크」 → 링크 글자·title·주소 또는 바로 앞(같은 줄)의 이름이 hwp · hwpx · pdf · zip 인 것만 · exe · msi · dmg 등 이름은 받기 전에 거름 · 첫 조각 머리가 MZ 면 머리도 싣지 않음(`exec_blocked`).
- 받기 본체(fetch · upload)도: 주소·리다이렉트·Content-Disposition 의 실행 파일 이름은 403/415 · 받은 바이트 머리 MZ 면 422 `executable`(돌려주지도 올리지도 않음). 큰 파일 갈래(resumable)는 이름 거름만.
- 세종 실행 파일 받은 기록: 바이트 저장 0 — `host_probe_log.result.file_head`(머리 8바이트 글자)만 남아 있었다.
- 같은 「download 꼴 첫 링크」 고르기를 쓰던 곳은 probe 하나였다(collect-announcements 게시판 파서는 게시판 첨부 목록 칸만 읽는다).

## 3. 받기 길 셋(경로 접두만 · 파서 없음) — `_shared/board-hosts.ts`
- `www.cbdc.co.kr` `/zboard/read.do` · `/zboard/printFileDown.do`(probe 새로 듦) · `www.changwon.go.kr` `/cwportal/10310/10429/10430.web` · `/cwportal/cmsfile/download.do`(seoulOnly) · `www.gunsan.go.kr` `/main/m140/view/` · `/_cms/board/eFileDownload/`(seoulOnly) — 줄마다 robots 잰 날·결과 주석.
- `scripts/board-hosts.test.mjs`: 셋 대조 + 받기 허용 시험 8(연 길 통과 · 같은 호스트 다른 길 거절) · main 에서 이미 ❌ 이던 「ALLOWED」 대조(2026-11-17 GH 이미지 두 길을 시험에 안 넣음)를 맞춤 → 25/25.

## 4. 표 밖 호스트 ℹ️ — 운영 점검 `board_hosts_outside`
- MYHOME url 호스트(LH·SH·마이홈 밖) ∖ `board-hosts.ts` HOSTS(node 20 이라 TS 를 글자로 읽음). 병합 전 같은 SQL 값으로 셈: auchome.auc.or.kr(2행 · 열린 2) · www.kohom.or.kr(1행 · 열린 0) — cbdc 는 3으로 빠짐.

## 5. gmcc 받기 재확인 — 끊김
- 문지기 fetch 모드(meta=1 · 글 보기 1회): `Connection reset by peer (os error 104)` 502 · host_probe_log 는 2026-11-21 첫 회차부터 매일 `network:TypeError`(33~133ms · ca_client ok). 연결 단계 reset — 중간 인증서 만료가 아님(2027-07-16까지). 2026-11-20 서울 프로젝트 이전 뒤 줄곧. 고치는 것은 이 회차 밖.

## 6. 좌표 꼴 문서 검사
- `scripts/coord-shape-check.py`(새 · `--self-test` 6/6): 추적 중인 *.json · *.json.gz(geo/ 뺌)에서 lat·lng·lon·latitude·longitude·ent_x·ent_y 칸의 수를 셈(문자열 JSON 본문도 풂 · `_geo_fake` 아래 셈 밖 · 값은 찍지 않음) → `scripts/doc-check.sh` ⑥(0 이 아니면 실패). 지금 0 · 가짜 좌표 파일을 넣으면 실패(시험).
