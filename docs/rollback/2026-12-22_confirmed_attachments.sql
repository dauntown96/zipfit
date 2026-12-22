-- 충주 …21229 첨부·원문 주소 고정 되돌리기 (2026-12-22 · 우편함 「1222 코드·운영 — 충주 카드 …21229의 첨부 둘과 「원문 보기」 링크 …」 안 A)

-- ■ A. 고정만 풀기 — 접수(원문 신청일시 2026-12-29 · 12-30)가 끝난 뒤, 곧 12-31부터. 관리 API(python3 scripts/zf-call.py sql)로 보낸다.
--   첨부·주소는 정정본 값으로 남고, 수집이 이 공고를 다시 받으면 원천(…21229 게시물) 값으로 돌아간다.
update public.announcements set attachment_urls_confirmed = null, url_confirmed = null
 where source = 'LH' and announcement_id = '2015122300021229';

-- ■ B. 쓰기 전 값으로 모두 되돌리기(고정 · 첨부 · 주소 · 정정 사유). 첨부가 바뀌면 이력 한 줄이 생기므로 검토 시각도 같은 트랜잭션에서 지금으로 둔다.
-- begin;
-- update public.announcements set attachment_urls_confirmed = null, url_confirmed = null, revision_note = null,
--   url = 'https://apply.lh.or.kr/lhapply/apply/wt/wrtanc/selectWrtancInfo.do?panId=2015122300021229&ccrCnntSysDsCd=03&uppAisTpCd=06&aisTpCd=07&mi=1026',
--   attachment_urls = (select h.files from public.announcement_attachment_history h where h.announcement_id = '2015122300021229'
--                        and h.files::text like '%70019922%' order by h.id desc limit 1)
--  where source = 'LH' and announcement_id = '2015122300021229';
-- update public.announcement_analysis set attachment_reviewed_at = clock_timestamp() where announcement_id = '2015122300021229';
-- commit;

-- ■ C. 구조 되돌리기 — 🔴 관리 API로 보내지 않는다. 새 마이그레이션 PR로(원칙 32) · 먼저 확정값이 있는 행을 모두 푼다.
--   1) git show 594cd8ec:supabase/rpc/protect_detail_columns.sql 정의로 create or replace + 사본 되돌림
--   2) alter table public.announcements drop column attachment_urls_confirmed, drop column url_confirmed;
--   3) 불변식 V31 목록에서 두 칸을 빼는 새 판 · 병합한 날 백업 allow_removed(check 요약이 줄을 찍는다)
