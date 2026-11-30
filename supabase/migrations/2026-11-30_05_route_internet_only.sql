-- 접수 경로 값 「인터넷」(모바일 불가) 더하기(2026-11-30 · 우편함 「코드·운영 — 서른둘째」 1 · 다운님 판정 13:40 「권장대로」 = 서른한째 안 표 1 ①).
--   「인터넷」 = 원문이 모바일 청약·신청 불가를 밝힌 인터넷(PC) 접수만. 그 밖의 온라인 접수는 종전 「인터넷·모바일」 그대로.
--   계기: GH_855(열림)·GH_850 원문 「인터넷 접수 …(※모바일 청약 불가)」 · 「인터넷(PC) 청약신청 방법 : 모바일 신청 불가」인데 값이 「인터넷·모바일」뿐이라 카드에 「인터넷·모바일」로 보였다(백로그 40f8aaa7e15581ec9e27).
--   이 파일은 제약만 넓힌다(기존 행 영향 0 · 화면은 새 값을 그 글자대로 그린다). 5행 고침은 병합·적용 뒤 데이터 쓰기(관리 API · analysis_write_guard 먼저).
-- 되돌리기: 「인터넷」 행을 「인터넷·모바일」로 되돌린 뒤 CHECK 를 2026-11-05_03 의 다섯 값으로.
alter table public.announcement_apply_routes drop constraint announcement_apply_routes_route_check;
alter table public.announcement_apply_routes add constraint announcement_apply_routes_route_check
  check (route = any (array['인터넷·모바일'::text, '인터넷'::text, '현장'::text, '전체'::text, '우편'::text, '이메일'::text]));
