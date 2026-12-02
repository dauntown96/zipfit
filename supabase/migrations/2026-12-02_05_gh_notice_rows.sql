-- GH 공지사항 목록 표(2026-12-02 · 우편함 「코드·운영 — 마흔다섯째」 2 · 마흔넷째 ⑦ 2).
-- 뜻: collect-gh-announcements(collect)가 런마다 청약센터 공지사항 목록 1쪽(apply.gh.or.kr/sr/sr7190/selectNoticeList.do · robots Allow)을 읽어
--   번호(data-sn)마다 한 행 — 제목 · 게시일 · 고정 공지 · 첨부 그림 유무 · 상세 주소(GET …/selectNoticeDetailView.do?bbsSn=번호).
--   목록만이다 — 선순위·접수 마감 공지를 카드와 맞추는 것은 다음 판(LH lh_cutoff_notice_pick 몸통 길과 같은 꼴).
-- 쓰기: service_role(EF)만 · 화면·anon 0 · 행을 지우지 않는다(내린 공지는 다시 받을 수 없다) · 개인 식별 값 없음(공지 목록 칸뿐).
-- 되돌리기: drop table public.gh_notice_rows; (EF 는 upsert 실패를 런 로그 notice.failed 에만 남기고 수집은 그대로 돈다)
create table public.gh_notice_rows (
  sn            integer primary key,
  title         text not null,
  posted_on     date,
  pinned        boolean not null default false,
  has_files     boolean not null default false,
  link_url      text not null constraint gh_notice_rows_url_check check (link_url like 'https://apply.gh.or.kr/sr/sr7190/selectNoticeDetailView.do?bbsSn=%'),
  first_seen_at timestamptz not null default now(),
  last_seen_at  timestamptz not null default now()
);
comment on table public.gh_notice_rows is
  'GH(경기주택도시공사) 청약센터 공지사항 목록(2026-12-02 · EF collect-gh-announcements collect · 1쪽) · 한 행 = 공지 번호(data-sn) · title 원문 · posted_on 게시일 · pinned 고정 공지 · has_files 첨부 그림 · 목록만(카드 맞춤은 다음 판) · 쓰기는 service_role 만 · 행을 지우지 않는다';
alter table public.gh_notice_rows enable row level security;
revoke all on table public.gh_notice_rows from public, anon, authenticated;
grant select, insert, update, delete on table public.gh_notice_rows to service_role;
