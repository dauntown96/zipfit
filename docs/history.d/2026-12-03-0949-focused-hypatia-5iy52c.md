# 2026-12-03 — 표시층 병합 재개 2·3: #1420 병합 · 매입임대 ㎡당 판정어 빼기(B′)

우편함 「표시층 — 병합 재개(관찰 12-13 판 · 사용자에게 보이는 병합 마감 12-12 15:00)」(42a8aaa7e155817bb6b5) 할 일 2 · 덧 할 일 4.

- #1420(`claude/admiring-edison-sh7fp9`): #1398 squash(`0683d6a`) 뒤 origin/main 머지가 visual 기준 그림 29장·index.html 에서 squash 자국 충돌 → origin/main 위에 이 가지 자기 몫 diff(「bd09528 → 197586a」 · sw.js 뺌)를 얹어 머지 커밋 `8bd7752`(부모 197586a · origin/main) · 결과 − origin/main diff = 가지 diff · sha1 `da161c67` 둘 다 · cmp 같음 · sw v362 → v363 · 체크 초록 · 원문 단추 = 안 1(다운님 12-02 16:39) · squash 병합 `bdb49c4`.
- B′: `zfRentLineHtml` 판정어 조건에 `tk !== '매입임대'` 한 줄 — 매입임대는 ㎡당 줄을 숫자·비교 중앙값까지만(판정어 0 · 새 낱말 0) · 다른 유형 그대로.
- 전후(화면 함수 `zfRentLineHtml`에 목록 행 1,089 전부 + 가격 요약 RPC anon 응답 · 스냅숏 fresh · 목록 RPC = 운영 anon 응답 캐시): 바뀐 카드 26(전부 매입임대 · 비슷 12 · 높은 편 7 · 낮은 편 7 → 판정어 없음) · 다른 유형 바뀜 0 — 조사 회신(42a8aaa7e155817796c7) 26과 같음. 열림 3(…21074 · …21134 · SH_314150) · 마감 23(조사의 「열림 4」는 스냅숏 is_open 근사 · 여기는 마감일 < 오늘 KST).
- 화면 점검 판정표: `screen-check.mjs`는 ㎡당 판정어 갈래를 보지 않음(정렬 sort_top 만 ㎡당 값을 씀) — 고칠 것 0.
- sw.js `CACHE_NAME` v363 → v364.
