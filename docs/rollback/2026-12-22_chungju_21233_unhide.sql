-- 되돌리기 — 2026-12-22 충주 정정본 …21233 목록 숨김(우편함 「1222 코드·운영 — 충주 매입임대 정정본 …」)
--   쓴 것: announcements.hidden_from_listing false → true 한 행(source LH · 2015122300021233). 이 파일을 관리 API 로 보내면 카드 둘인 앞 상태로 돌아간다.
update public.announcements set hidden_from_listing = false
 where source = 'LH' and announcement_id = '2015122300021233' and hidden_from_listing is true;
