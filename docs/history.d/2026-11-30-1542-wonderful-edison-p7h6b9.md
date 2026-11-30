# 2026-11-30 — 코드·운영 서른넷째: 사전 dict_n 잎 5파일 · 빠른 502 다시 부르기 · 주 1회 자동 재계산(dictionary-recheck.yml)

- `docs/dictionary/` 5파일이 결과에 `dict_n`(📚 사전 「근거 공고 수」 칸 값)을 직접 낸다 — 바깥 한 겹이 안쪽 결과 j 잎을 다시 쓸 뿐(셈 다시 0): max-stay-happy-newlywed = 무자녀10자녀14 · max-stay-happy-youth = 청년10 + 합산10 · purchase-general-rank = ug_hu · conversion-rate-sh = rates 중 SH(서울주택도시개발공사) 줄 수 · local-corp-period-trust = rows[*].checked 합. winner-date-placeholder · scoring-max-points · rental-type-definitions 는 그대로.
- `scripts/dictionary-recheck.py`: 사전 칸 키 열이 `dict_n` 잎을 먼저 읽는다(없으면 DICT_KEY) · 1초 안 HTTP 502는 30초 쉬고 한 번 더 · 두 번째도 502면 「오류(502)」(종전엔 모든 502가 「시간 초과」) · 느린 502는 종전대로 「시간 초과」. 시험 `scripts/dictionary-recheck.test.py` 6/6.
- 재계산 한 번(15:3x~16:0x KST · 기준선 쓰기 0): 49파일 — 같음 44 · 수만 늘어남 5(그 5파일 모두 새 잎 `dict_n` 하나뿐 · 다른 잎 전후 같음) · 오류·시간 초과 0. dict_n = 60 · 50 · 9 · 4 · 15.
- `.github/workflows/dictionary-recheck.yml`(새): 화 10:33 KST(01:33 UTC) + 수동 · `--save-run`만(기준선 쓰기 0 · 덤프 대조 뺌) · 파일 하나라도 「값·결론이 바뀜」·「줄어듦」·「오류」·「시간 초과」면 라벨 `dictionary-recheck` 이슈(열려 있으면 댓글 · 다음 실행 0이면 닫음) · 비밀값 SUPABASE_ACCESS_TOKEN 하나 · 25분. 라벨이 health-ops-soft 가 아닌 까닭 — `.github/health/issue.sh`가 그 라벨의 열린 이슈를 라벨로만 찾아 30분마다 닫거나 댓글을 단다.
- 우편함 「코드·운영 — 서른넷째」(4288aaa7e15581b6a451) 1~3 · 사전 7차 ⑦·표 3 · 💡 41c8aaa7e15581508158.
