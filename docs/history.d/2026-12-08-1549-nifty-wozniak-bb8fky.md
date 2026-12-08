# 2026-12-08 — 코드·운영 12-08 여덟째 A1: LH 지도 블록 꼴 보기(mapprobe) · list_folder 범위 한 줄

- 우편함 「코드·운영 — 12-08 여덟째」 ① 0장 · ⑧.
- collect-lh-images `mode=mapprobe&id=` — LH 공고 페이지 「단지 관련 위치 정보」의 탭별 좌표 변수·단지 번호·소재지 글자 꼴을 앞뒤 글자로 돌려준다(DB 미기록 · 좌표처럼 보이는 숫자는 「##.#」로 가림). 세션이 LH 페이지를 직접 부르지 않고 파서를 쓰기 위한 0장 도구.
- fetch-attachment `list_folder` 응답에 `scope: 'drive.file'` · `scope_note`(앱이 만든 파일만 — 손으로 올린 파일은 목록에 없다) — 범위 넓히기 0.
