# 2026-11-30 — 조사·의견: 📚 주거 사전 재계산 5차(비교 축 고침 · 재계산 · 기준선 보류)

- 우편함: 「조사·의견 — 📚 주거 사전 재계산 5차: 기준선 서울로 다시 찍기 · 비교 축 이름 칸 고침 · 행마다 근거 수 표」.
- `scripts/dictionary-recheck.py` 비교 축 고침(4차 회신 ② 가·나): 객체 목록의 이름이 문자열 칸만으로 겹치면 값 꼴 숫자 칸(pct 등)을 이름에 더하고 그 줄이 사라지면 「값·결론이 바뀜」 · 셈 꼴 이름(`with_`·`n_`·`…_n`·`anns`·`rows` — `COUNT_KEY`)은 끝이 rate여도 셈 · `…_ex` 객체 목록은 예시. 시험: 4차 착시 꼴(income-baseline 순서 바뀜 + n 늘어남)이 옛 코드 「값·결론이 바뀜」 → 새 코드 「수만 늘어남」 · `with_rate` +3이 「값 바뀜」 → 「수만 늘어남」 · pct 70→80은 새 코드도 「값·결론이 바뀜」 · 기준선 49파일 자기 비교 같음 49.
- 재계산(서울 `neuaeexdxfkkcvyzsicb` · 읽기만 · 49파일 · 오류 0 · 시간 초과 0 · 11-18 기준선 대비): 값·결론이 바뀜 3(permanent-group-ga-na · permanent-vacancy-wait · rent-per-sqm) · 줄어듦 4(move-in-date · relaxed-recruitment · renewal-eligibility · source-page-diff) · 수만 늘어남 39 · 같음 3.
- 기준선은 찍지 않았다 — 표 (가)가 0이 아니고 relaxed-recruitment 매입임대 1→없음(절반 이하)이 있어 멈춤 조건. 기준선 `project_ref`는 아직 옛 싱가포르(11-18).
- DB 쓰기 0 · 화면·EF·DB 파일 0 · Notion 사전 쓰기 0.
