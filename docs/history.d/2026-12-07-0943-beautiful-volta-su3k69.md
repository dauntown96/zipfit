# 2026-12-07 — 분석 묶음: table_cells 소급 1단계(「남는 글자」 출력 + 열린 후보 행 짝 맞춤 표)

우편함 「분석 묶음 — table_cells 소급 1단계」(42f8aaa7e15581079481) · 백로그 4298aaa7e15581549a55 다음 행동 ③ · DB 쓰기 0 · 화면 0.

## 바꾼 것
- `scripts/table_cells_match.py` — 정책 행마다 `left_n`(남는 글자 수) · `left`(앞 80자) · `verdict`(fill / mixed / partial / bad_grid / none)를 더 찍는다.
  남는 글자 = content_raw(공백 지움)에서 짝 표 칸 글자가 나오는 자리를 모두(되풀이 포함) 지운 뒤 이음표 `: / ·`를 뺀 글자.
  `·`는 열린 후보 행 실측(…21116 seq 40147 · GH_864 seq 42443 — 「칸 : 값 · 칸 : 값」)으로 더했다.
- `scripts/table_cells_match.test.py` — 시험(임시 hwpx 생성 · 지어낸 표): 남는 글자 0(fill) · 섞인 행(mixed) · 레코드 되풀이 · 갈래 · 명령줄 끝까지. `python3 -I scripts/table_cells_match.test.py` → 통과(CI 연결 없음 · 손으로 돈다).

## 열린 후보 행 전수(2026-12-07 09:5x KST)
- 후보 정의 = 조사 회차(42b8aaa7e15581a1b20c) 다섯 갈래 쿼리(가·나1·나2·다·라) ∧ 목록 RPC status 공고중·접수중 → **570행 · 52공고**(열린 공고 55).
- 원문: Drive `drive.usercontent` 받기 40파일(hwpx 32 · hwp 8 — `python-hwpx`로 변환 · 속초청초1 「.hwpx」 이름 파일은 실물 hwp5) · 받기 실패 0.
- 갈래: ⓐ fill 43 · ⓑ mixed 206 · ⓒ partial 63 · ⓓ 원문 hwpx/hwp 없음(pdf·게시글) 258 · 합 570 = 후보 수. bad_grid 0 · none 0.
- ⓐ 43행 격자를 `public.table_cells_problems(격자, content_raw)` SELECT로 읽음(쓰기 0) → 43/43 문제 0.
- ⓑ 206 중 21행은 남는 글자가 「■ 절 제목」뿐(25자 이하).
