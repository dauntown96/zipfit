# 2026-11-30 — 코드·운영 서른다섯째: 사전 재계산 기준선 다시 찍기(dict_n 포함) · CLAUDE.md 원칙 22 이슈 라벨 사본에 dictionary-recheck

- 재계산 한 번(`--save-run` · 16:0x~16:2x KST · main 537b5ca): 49파일 — 같음 44 · 수만 늘어남 5. 그 5파일 모두 새 잎 `dict_n` 하나뿐(다른 잎 전후 같음) — max-stay-happy-newlywed 60 · max-stay-happy-youth 50 · purchase-general-rank 9 · conversion-rate-sh 4 · local-corp-period-trust 15. 오류·시간 초과 0. 멈춤 조건(dict_n 다름 · 다른 값 바뀜) 해당 없음.
- `docs/dictionary/recheck-baseline.json`을 그 실행 결과로 다시 씀(`--from-run … --write-baseline` · DB 재실행 0). 전후 대조: result 차이 = 5파일 `dict_n` 잎 추가뿐 · sha256 바뀐 파일 = 같은 5파일(서른넷째 바깥 한 겹) · 나머지는 seconds·ran_at·generated_at·main_sha.
- 새 기준선으로 한 번 더(16:2x~16:3x KST): 49파일 같음 49.
- `CLAUDE.md` 원칙 22 ② 이슈 라벨 사본 = ⑦ 4장 ②: `zipfit` health-ops · health-ops-soft · health-screen · db-apply · dictionary-recheck / `zipfit-backup` backup-failure.
- 우편함 「코드·운영 — 서른다섯째」(4288aaa7e15581e5b0bd).
