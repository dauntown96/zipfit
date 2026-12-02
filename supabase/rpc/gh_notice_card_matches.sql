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
$function$
