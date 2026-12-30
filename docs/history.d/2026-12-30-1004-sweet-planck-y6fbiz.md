# 2026-12-30 — 끝 날짜 없는 모집 점검 · 비밀값 표 맞대기 · 게시판 robots 경로 판정 · 재생산 불가 행 수 맞대기

우편함 「1230 코드·운영 1」. 조사와 PR까지 · DB 쓰기 0 · 병합 0 · `index.html`·`sw.js` 변경 0.

- 일 1: `health-ops` 「마감 시각 빠짐」이 원문에 끝 날짜가 없는 모집(「모집 완료 시까지」 꼴)을 매번 ⚠️로 셌다 → `deadline-hm.mjs`로 갈라 ℹ️로 센다. 운영 DB 읽기: 경고 2 → 0 · 끝 날짜 없음 4(…19241 · …19412 · …20453 · …21128).
- 일 2: 만료 표 둘을 이름만으로 맞댐 → `docs/data-sources.md` 「비밀값」 표. 빠진 줄 4. DB 표 줄 넣기는 안만(회신). `docs/network-allowlist.md` 옛 싱가포르 호스트를 걷고 지금 호스트 줄을 더함.
- 일 3: 숨기기 되돌리기는 서버에 이미 있음(`ops_listing_hide` 응답 `id` · `p_release_id`) — 코드 변경 0.
- 일 4: `fetch-attachment` 인자 `robots_strict=1`(경로만 막혀도 받기 전 거절 · 리다이렉트 포함) · `collect-announcements` 게시판 단계가 그 인자로 부르고 `board.robots_blocked`에 남김. 인자 없는 호출은 종전 그대로. 이 단계 네 호스트의 열린 공고 0 — 멈추는 수집 0.
- 일 5: 재생산 불가 23표의 셈(`irreplaceable_counts`)과 `zipfit_20261229.dump`(18:01 UTC) 행 수 차이 0. 12-16~12-29 덤프 14개도 같은 날 셈(약 4분 앞)과 차이 0.
