-- saved_announcements 의 anon 표 SELECT 거두기(2026-12-14 · 우편함 「코드·운영 — saved_announcements 권한 확인 (12-14)」 · 다운님 승인 12-14 12:11 KST)
--   조사(같은 페이지): 지금도 막혀 있다 — anon 정책 0 이라 RLS 가 0행으로 거른다(되돌리기 전용 시험 · 공개 키 REST 200 · 0행).
--   이 파일은 두 겹째를 더한다: anon 은 권한 단계에서 거부(REST 401). 화면은 찜 읽기·쓰기 세 곳 모두 로그인 토큰으로만 부른다
--   (index.html zfSavedHeaders(token) — 5868 · 5984 · 6023) · authenticated 권한(SELECT · INSERT · DELETE)과 자기 행 정책 셋은 그대로.
--   되돌리기: 새 마이그레이션에서 `grant select on public.saved_announcements to anon;`
revoke select on public.saved_announcements from anon;
