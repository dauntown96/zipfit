-- GH 마감 공지 ↔ 카드 맞춤 함수(2026-12-02 · 우편함 「코드·운영 — 마흔일곱째」 2) — 읽기만 · 데이터 쓰기 0 · 발송기 갈래 없음.
--   운영 점검 ℹ️ gh_notice_match 가 이 함수 하나를 읽는다(열린 카드 맞음 수 · 카드 · 공지 번호 · 부분 마감 표지).
--   되돌리기: drop function public.gh_notice_card_matches() 새 파일.
-- zipfit:function gh_notice_card_matches() acl={postgres=X/postgres,service_role=X/postgres} secdef=false

CREATE OR REPLACE FUNCTION public.gh_notice_card_matches()
 RETURNS TABLE(announcement_id text, card_title text, card_open boolean, apply_end date, notice_sn integer, notice_title text, posted_on date, partial_tag text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- GH 공지 목록(gh_notice_rows) 마감 안내 ↔ GH 공고 카드 맞춤(2026-12-02 · 우편함 「코드·운영 — 마흔일곱째」 2) — 읽기만 · 데이터 쓰기 0.
--   LH lh_cutoff_notice_pick ⓑ 몸통 길과 같은 꼴: 제목 몸통(공백 뺌)이 같으면 맞음.
--   몸통 = 제목에서 공백 · 앞 꼬리표(「(마감)」 「(1순위마감)」 「(1,2순위마감)」 「[안내]」 …) · 「(NN형 …)」 무리를 빼고,
--          끝의 「모집 · 공고 · (청약)(접수)마감(안내)」를 뗀 것
--          (예 472 「안성공도 참아름 2단지(39형, 49형, 59형) 국민임대주택 예비입주자 모집 접수마감 안내」 = GH_843 「… 예비입주자 모집공고」).
--   공지 조건: 제목에 「마감」 ∧ (당첨자 · 결과 · 연기 · 정정 · 접속) 없음 ∧ 게시일 ≥ 카드 공고일(옛 회차 같은 제목을 맞추지 않는다).
--   partial_tag = 앞 꼬리표가 「(N순위마감)」 「(N,M순위마감)」이면 그 글자(부분 마감 — 표지만 · 다음 순위 접수가 남을 수 있다) · 아니면 null.
--   card_open = 접수 마감일 ≥ 오늘(KST) 또는 마감일 없음 — 운영 점검 ℹ️ 가 열린 카드 맞음 수를 센다(데이터 쓰기 · 발송기 갈래 없음).
with c as (
  select a.announcement_id, a.title, a.apply_end, a.announcement_date,
         (a.apply_end is null or a.apply_end >= (now() at time zone 'Asia/Seoul')::date) as open_,
         regexp_replace(
           regexp_replace(regexp_replace(regexp_replace(a.title, '\s', '', 'g'), '^(\([^)]*마감\)|\[[^]]*\])+', ''), '\([0-9]+형[^)]*\)', '', 'g'),
           '(모집)?(공고)?((청약)?(접수)?마감(안내)?)?$', '') as stem
    from public.announcements a
   where a.source = 'GH' and a.title is not null and a.hidden_from_listing is not true
),
n as (
  select g.sn, g.title, g.posted_on,
         substring(regexp_replace(g.title, '\s', '', 'g') from '^\(([0-9,]+순위마감)\)') as ptag,
         regexp_replace(
           regexp_replace(regexp_replace(regexp_replace(g.title, '\s', '', 'g'), '^(\([^)]*마감\)|\[[^]]*\])+', ''), '\([0-9]+형[^)]*\)', '', 'g'),
           '(모집)?(공고)?((청약)?(접수)?마감(안내)?)?$', '') as stem
    from public.gh_notice_rows g
   where g.title ~ '마감' and g.title !~ '(당첨자|결과|연기|정정|접속)'
)
select c.announcement_id, c.title, c.open_, c.apply_end, n.sn, n.title, n.posted_on, n.ptag
  from c join n on n.stem = c.stem and c.stem <> ''
   and (c.announcement_date is null or n.posted_on >= c.announcement_date)
 order by c.announcement_id, n.sn;
$function$;

revoke execute on function public.gh_notice_card_matches() from public, anon, authenticated;
grant execute on function public.gh_notice_card_matches() to service_role;

-- 시험(파일 안 하위 트랜잭션 — 끝 예외로 모두 되돌림): 열린 GH 카드 하나를 골라
--   (가) 같은 몸통 「(1순위마감)… 청약접수 마감 안내」 공지(오늘 게시) → 맞음 1 · card_open 참 · partial_tag 「1순위마감」
--   (나) 차수만 다른 몸통(「…N+1차…」)·당첨자 발표 공지 → 맞음 0(오탐 0)
--   (다) 같은 몸통이지만 카드 공고일 전 게시 → 맞음 0. 열린 GH 카드가 없으면 알림만.
DO $$
declare v_id text; v_t text; v_d date; a int; p text; o boolean; b int; c int; begin
  begin
    select x.announcement_id, x.title, x.announcement_date into v_id, v_t, v_d from public.announcements x
     where x.source = 'GH' and x.hidden_from_listing is not true and x.apply_end >= (now() at time zone 'Asia/Seoul')::date
       and x.title ~ '모집\s*공고$' order by (x.title ~ '[0-9]+차') desc, x.announcement_id limit 1;
    if v_id is null then raise exception 'ZIPFIT_TEST_ROLLBACK'; end if;
    insert into public.gh_notice_rows (sn, title, posted_on, pinned, has_files, link_url, first_seen_at, last_seen_at)
    values (999901, '(1순위마감)' || regexp_replace(v_t, '\s*공고$', '') || ' 청약접수 마감 안내', (now() at time zone 'Asia/Seoul')::date, false, false, 'https://apply.gh.or.kr/sr/sr7190/selectNoticeDetailView.do?bbsSn=0', now(), now());
    select count(*), max(m.partial_tag), bool_and(m.card_open) into a, p, o from public.gh_notice_card_matches() m where m.announcement_id = v_id and m.notice_sn = 999901;
    insert into public.gh_notice_rows (sn, title, posted_on, pinned, has_files, link_url, first_seen_at, last_seen_at)
    values (999902, '(마감)' || regexp_replace(v_t, '([0-9]+)차', '9\1차') || ' 접수마감 안내', (now() at time zone 'Asia/Seoul')::date, false, false, 'https://apply.gh.or.kr/sr/sr7190/selectNoticeDetailView.do?bbsSn=0', now(), now()),
           (999903, regexp_replace(v_t, '\s*공고$', '') || ' 마감 당첨자 발표', (now() at time zone 'Asia/Seoul')::date, false, false, 'https://apply.gh.or.kr/sr/sr7190/selectNoticeDetailView.do?bbsSn=0', now(), now());
    select count(*) into b from public.gh_notice_card_matches() m where m.announcement_id = v_id and m.notice_sn in (999902, 999903)
       and (v_t ~ '[0-9]+차' or m.notice_sn = 999903);
    insert into public.gh_notice_rows (sn, title, posted_on, pinned, has_files, link_url, first_seen_at, last_seen_at)
    values (999904, '(마감)' || v_t, coalesce(v_d, (now() at time zone 'Asia/Seoul')::date) - 400, false, false, 'https://apply.gh.or.kr/sr/sr7190/selectNoticeDetailView.do?bbsSn=0', now(), now());
    select count(*) into c from public.gh_notice_card_matches() m where m.announcement_id = v_id and m.notice_sn = 999904;
    raise exception 'ZIPFIT_TEST_ROLLBACK';
  exception when raise_exception then
    if sqlerrm <> 'ZIPFIT_TEST_ROLLBACK' then raise; end if;
  end;
  if v_id is null then raise notice '마흔일곱째 2 시험 — 열린 GH 카드 0 · 건너뜀'; return; end if;
  if a <> 1 or p is distinct from '1순위마감' or o is not true or b <> 0 or c <> 0 then
    raise exception 'GUARD 마흔일곱째 2 시험 — 맞음 % (기대 1) · 표지 % · 열림 % · 오탐 % (기대 0) · 옛 게시 % (기대 0) · 카드 %', a, p, o, b, c, v_id;
  end if;
  raise notice '마흔일곱째 2 시험 통과 — 카드 % · 맞음 1(1순위마감 · 열림) · 오탐 0 · 옛 게시 0', v_id;
end $$;
