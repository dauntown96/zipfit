# 2026-12-01 — 조사·의견 📚 사전 8차: winner-date-placeholder dict_n 잎 · 주간 재계산 첫 회 확인

- `docs/dictionary/winner-date-placeholder.sql`이 결과에 `dict_n`(📚 사전 「근거 공고 수」 칸 값)을 직접 낸다 = `lh_w_eq_end`(LH 공고) + `my_groups`(MYHOME 제목 키 묶음 — 시군구로 쪼갠 행 수 `my_placeholder`가 아님) — 바깥 한 겹이 안쪽 결과 j 잎을 다시 쓸 뿐(셈 다시 0 · 서른넷째 5파일과 같은 꼴). 지금 값 15(= 7 + 8).
- `docs/dictionary/recheck-baseline.json`: 이 한 파일만 다시 찍음(`--only winner-date-placeholder --from-run … --write-baseline` — 다른 48파일 기준선은 11-30 16:27 판 그대로 · 머리 시각·main sha만 이번 실행 값). 한 파일 재실행 「같음」.
- 주간 자동 첫 회(화 10:33 KST 예약 · `dictionary-recheck.yml`)는 돌지 않았다 — 저장소 전체 schedule 실행이 11-30 16:03 UTC 뒤로 0. 수동 실행(workflow_dispatch)은 세션에서 막혀, 같은 스크립트를 같은 인자(`--save-run` · 기준선 쓰기 0)로 컨테이너에서 한 번 돌렸다: 12:03~12:08 KST · 49파일 — 같음 12 · 수만 늘어남 35 · 값 흔들림 1 · 줄어듦 1(move-in-date — 열린 카드 수 54→53) · 바뀜 0 · 오류 0 · 502 다시 부르기 0.
- scoring-max-points(사전 칸 82)는 출처를 찾지 못해 SQL을 고치지 않음(안은 우편함 회신 표).
- 우편함 「조사·의견 — 📚 사전 8차」(4298aaa7e15581d2a4b5).
