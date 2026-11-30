# 2026-11-30 — 코드·운영 서른째 할 일 4: fetch-attachment GH 단지 이미지 파일 이름 = 탭 이름 + 확장자

- 새 모듈 `supabase/functions/fetch-attachment/gh-image-name.ts`(시험 `gh-image-name.test.mts` 15/15): GH 이미지 받기 주소(`apply-cdn.gh.or.kr` `…/selectAtchImage.do` · `…/selectCtlgFileDown.do`)면 `atchFileSn`(+ `atchFileDtlSn`)로 `gh_complex_images.tab_label`(수집기 탭 목록 · 원문 단추 글자) 하나를 찾아 이름 = 탭 이름 + 받은 형식 확장자(jpeg → .jpg). 부른 쪽 `filename` · Content-Disposition이 있으면 그쪽이 이긴다 · 이름이 하나가 아니거나 못 읽으면 종전 이름(경로 끝).
- `index.ts` 두 자리(보통 올리기 · 분할 올리기)에서 씀 · DB 읽기는 service_role REST 한 번(그 이미지일 때만).
- 계기: GH_844 이미지 셋이 Drive에 모두 「selectAtchImage.do」로 올라감(백로그 4238aaa7e155818dae3d · 화면 캡션은 이미 탭 이름이라 사용자 영향 0).
- 백로그 「GH 단지 이미지 탭 목록」(4228aaa7e1558193a72b)은 이미 있음 — `gh_complex_images`(#1290 · 2026-11-25 · GH_850 7 · GH_844 3) — 고침 0.
- 우편함 「코드·운영 — 서른째」(4288aaa7e15581d59309) 할 일 4.
