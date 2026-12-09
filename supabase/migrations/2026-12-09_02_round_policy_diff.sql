-- zipfit:function get_announcement_round_policy_diff(text) acl={postgres=X/postgres,service_role=X/postgres} secdef=false
-- 회차 카드 한 줄 데이터(2026-12-09 · 우편함 「코드·운영 — 12-09 묶음」 4 · 백로그 3eb8aaa7e15581bfa1f4 · 사용자에게 보이는 변경 0 — 화면이 부르지 않는다).
--   회차 링크 쌍 × 정책 칸 이름마다 앞/뒤 행 수 · content_raw md5 묶음 다름 여부. 읽기만(STABLE) · 실행 권한 postgres · service_role.
-- 되돌리기: drop function public.get_announcement_round_policy_diff(text);

CREATE OR REPLACE FUNCTION public.get_announcement_round_policy_diff(p_announcement_id text DEFAULT NULL::text)
 RETURNS TABLE(earlier_announcement_id text, later_announcement_id text, category text, earlier_rows integer, later_rows integer, differs boolean)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- 회차 링크 쌍의 정책 칸별 「지난 회차 대비 바뀐 곳」 재료(2026-12-09 · 우편함 「코드·운영 — 12-09 묶음」 4 · 백로그 3eb8aaa7e15581bfa1f4).
-- announcement_round_links 의 앞(earlier) ↔ 뒤(later) 쌍마다, 두 공고 중 한쪽에라도 있는 정책 칸 이름(category)마다 한 줄:
--   earlier_rows · later_rows = 그 칸의 정책 행 수 · differs = 두 쪽 content_raw md5 묶음(행 순서와 무관 — md5 를 정렬해 잇는다)이 다름.
--   한쪽에만 있는 칸은 differs = true(행 수 0 쪽이 있다). 판정·문장 0 — 화면(표시층 시안)이 이 재료로 「지난 회차 대비 바뀐 곳」 한 줄을 그린다.
-- p_announcement_id 를 주면 그 공고가 앞이나 뒤인 쌍만 · NULL 이면 링크 전부.
-- 🔴 화면은 아직 부르지 않는다 — 실행 권한은 postgres · service_role 뿐(화면이 쓸 때 anon 을 정한다).
with lk as (
  select r.earlier_announcement_id e, r.later_announcement_id l
    from public.announcement_round_links r
   where p_announcement_id is null or p_announcement_id in (r.earlier_announcement_id, r.later_announcement_id)
),
pc as (
  select lk.e, lk.l, p.announcement_id aid, p.category,
         count(*)::int n, string_agg(md5(coalesce(p.content_raw, '')), ',' order by md5(coalesce(p.content_raw, ''))) h
    from lk join public.announcement_policies p on p.announcement_id in (lk.e, lk.l)
   group by 1, 2, 3, 4
),
cats as (select distinct e, l, category from pc)
select c.e, c.l, c.category,
       coalesce(a.n, 0), coalesce(b.n, 0),
       a.h is distinct from b.h
  from cats c
  left join pc a on a.e = c.e and a.l = c.l and a.category is not distinct from c.category and a.aid = c.e
  left join pc b on b.e = c.e and b.l = c.l and b.category is not distinct from c.category and b.aid = c.l
 order by c.e, c.l, c.category;
$function$;

revoke execute on function public.get_announcement_round_policy_diff(text) from public, anon, authenticated;
grant execute on function public.get_announcement_round_policy_diff(text) to service_role;
