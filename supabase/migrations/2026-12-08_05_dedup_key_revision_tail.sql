-- 제목 끝 「(정정공고)」·「(재정정공고)」 꼬리를 그룹 키에서 걷는다(2026-12-08 · 우편함 「코드·운영 — 12-08 여섯째」 · 다운님 판정 「합침」 12-08 14:07 · 백로그 4298aaa7e155813da952 · 3c18aaa7e15581118153).
--   계기: 넷째 0장 — 키는 앞머리 괄호만 걷고 끝 꼬리는 걷지 않아 「[정정공고]전주삼천6단지 … 모집(정정공고)」(…20853)가 원 공고(…20508 · MYHOME 20960_1)와 다른 카드였다.
--   마지막 단계(공백·따옴표 걷은 뒤)에서 끝 「(정정공고)」·「(재정정공고)」 하나만 걷는다 — 괄호 없는 「…정정공고」(…20175 · SH_299476 · SH_299479 — 제목 몸통)는 그대로.
--   영향(2026-12-08 15:2x 실측): 키가 바뀌는 행 = …20853 하나(접수마감 · 새 키 = …20508·20960_1 키) · 열린 카드 수 변화 0 · 목록 행 −1.
-- 저장 칸 announcements.title_dedup_key 는 함수가 바뀌어도 저절로 다시 계산되지 않는다 — 키가 바뀌는 행만 title = title UPDATE(아래 DO · 표 다시 쓰기 없음 · 12-01 선례).
-- 🔴 화면 거울 index.html zfDedupKey 는 표시층 몫(이 PR 은 index.html 0) — 같은 꼬리 정규식 한 줄을 다음 표시층 판에서 더한다.
-- 되돌리기: 이전 정의(이 PR 앞 커밋의 supabase/rpc/announcement_dedup_key.sql)로 create or replace → 같은 DO(키가 바뀌는 행만 title = title).
-- zipfit:function announcement_dedup_key(text) acl={=X/postgres,postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres} secdef=false
-- zipfit:anon select count(*) from get_announcements_deduped()
CREATE OR REPLACE FUNCTION public.announcement_dedup_key(p_title text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT regexp_replace(
    regexp_replace(
      regexp_replace(
        regexp_replace(
          regexp_replace(p_title, '^(\s*(\[정정공고\]|\[\s*조기\s*(접수)?\s*마감\s*\]|[\[(]\s*일정\s*(재)?\s*변경\s*[\])]|[\[(]\s*(재)?(수정|정정)[^\])]*[\])]|[\[(]\s*[''‘’`]?\s*(\d{2,4}\s*[-./]\s*)?\d{1,2}\s*[-./]\s*\d{1,2}\s*\.?\s*(재)?(수정|정정)\s*(공고)?\s*[\])])\s*)+', ''),
          '[''‘’`"“”″]', '', 'g'
        ),
        '\s+', '', 'g'
      ),
      '\.{2,}', '.', 'g'
    ),
    '\((재)?정정공고\)$', ''
  )
$function$;

-- 🔴 가드 — 키가 바뀌는 행은 옛 키가 끝 「(재)정정공고)」 꼬리로 끝나는 것뿐 · 5행 넘으면 멈춤 · 다시 계산 뒤 함수와 다른 행 0.
do $$
declare n int;
begin
  if exists (select 1 from public.announcements
              where title_dedup_key is distinct from public.announcement_dedup_key(title)
                and title_dedup_key !~ '\((재)?정정공고\)$') then
    raise exception '끝 정정공고 꼬리 꼴 밖의 행이 키가 바뀐다 — 멈춤';
  end if;
  update public.announcements set title = title
   where title_dedup_key is distinct from public.announcement_dedup_key(title);
  get diagnostics n = row_count;
  if n > 5 then raise exception '키가 바뀌는 행 %(5 넘음) — 멈춤', n; end if;
  if exists (select 1 from public.announcements where title_dedup_key is distinct from public.announcement_dedup_key(title)) then
    raise exception '다시 계산 뒤에도 키가 함수와 다른 행이 남음 — 멈춤';
  end if;
end $$;
