CREATE OR REPLACE FUNCTION public.revision_same_attachments(p_rev text)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- 정정본 첨부가 원공고 첨부와 내용이 모두 같은가(2026-11-30 · 우편함 「코드·운영 — 서른째」 3 · 발송기 rsame 가 부른다) — 같으면 원공고 id · 아니면 NULL.
--   원공고 = 같은 묶음(get_announcement_group_ids)의 다른 구성원 중 완료 계열 분석(소급 밖)이 있는 가장 최근 분석 하나.
--   같음 = 두 쪽 첨부 목록(attachment_urls 의 fileid)이 모두 attachment_content_sha 에 sha 가 있고 · 파일 수가 같고 · sha 집합이 같다.
--   fileid 가 없는 첨부(LH 밖 주소 등) · sha 를 모르는 첨부가 하나라도 있으면 NULL(받기 전에는 가릴 수 없다 — 종전 길).
  with o as (
    select g.announcement_id as oid
      from public.get_announcement_group_ids(p_rev) g
      join public.announcement_analysis aa on aa.announcement_id = g.announcement_id
     where g.announcement_id <> p_rev and public.analysis_status_done(aa.status, false)
     order by aa.analyzed_at desc nulls last, g.announcement_id
     limit 1
  ),
  rfl as (
    select substring(e->>'url' from 'fileid=([0-9]+)') as f
      from public.announcements a,
           jsonb_array_elements(case when jsonb_typeof(a.attachment_urls) = 'array' then a.attachment_urls else '[]'::jsonb end) e
     where a.announcement_id = p_rev
  ),
  ofl as (
    select substring(e->>'url' from 'fileid=([0-9]+)') as f
      from o join public.announcements a on a.announcement_id = o.oid,
           jsonb_array_elements(case when jsonb_typeof(a.attachment_urls) = 'array' then a.attachment_urls else '[]'::jsonb end) e
  ),
  rs as (select rfl.f, s.sha256 from rfl left join public.attachment_content_sha s on s.announcement_id = p_rev and s.file_id = rfl.f),
  os as (select ofl.f, s.sha256 from ofl cross join o left join public.attachment_content_sha s on s.announcement_id = o.oid and s.file_id = ofl.f)
  select o.oid from o
   where exists (select 1 from rs) and exists (select 1 from os)
     and not exists (select 1 from rs where rs.f is null or rs.sha256 is null)
     and not exists (select 1 from os where os.f is null or os.sha256 is null)
     and (select count(distinct f) from rs) = (select count(distinct f) from os)
     and (select array_agg(distinct sha256 order by sha256) from rs) = (select array_agg(distinct sha256 order by sha256) from os)
$function$
