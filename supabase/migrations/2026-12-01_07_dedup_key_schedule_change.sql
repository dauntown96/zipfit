-- 제목 머리 「(일정 변경)」 괄호를 그룹 키에서 걷는다(2026-12-01 · 우편함 「코드·운영 — 마흔한째」 할 일 1 · 백로그 4298aaa7e155813da952).
--   계기: SH_314111 「(일정 변경)성동구 마장 행복마을 … 일정 변경 공고」 키가 「(일정변경)…」 머리 괄호로 남아 운영 점검 dedup_key_paren ⚠️(12-01 09:25부터).
--   머리 반복 자리에 「괄호 · 일정 · (재)? · 변경 · 괄호」 꼴 하나를 더한다(종전 정정·수정·날짜 정정 괄호와 같은 자리).
--   ⚠️ 이 줄로 원 공고 SH_309073 「… 추가 입주자 모집 공고」 와 묶이지는 않는다 — 제목 몸통(「일정 변경 공고」 ↔ 「추가 입주자 모집 공고」)이 달라서다(잇는 안은 회신 ⑦).
--   영향(2026-12-01 실측 · 키가 머리 괄호로 시작하는 행 1): 키가 바뀌는 행 = SH_314111 하나(접수마감) · 열린 카드 수 변화 0.
-- 저장 칸 announcements.title_dedup_key 는 함수가 바뀌어도 저절로 다시 계산되지 않는다 — 키가 바뀌는 행만 title = title UPDATE 로 다시 계산한다(아래 DO · 표 다시 쓰기 없음).
-- 🔴 화면 거울 index.html zfDedupKey 는 표시층 몫(이 PR 은 index.html 0) — 같은 정규식 한 줄을 다음 표시층 판에서 더한다.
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
          regexp_replace(p_title, '^(\s*(\[정정공고\]|\[\s*조기\s*(접수)?\s*마감\s*\]|[\[(]\s*일정\s*(재)?\s*변경\s*[\])]|[\[(]\s*(재)?(수정|정정)[^\])]*[\])]|[\[(]\s*[''‘’`]?\s*(\d{2,4}\s*[-./]\s*)?\d{1,2}\s*[-./]\s*\d{1,2}\s*\.?\s*(재)?(수정|정정)\s*(공고)?\s*[\])])\s*)+', ''),
          '[''‘’`"“”″]', '', 'g'
        ),
        '\s+', '', 'g'
      ),
      '\.{2,}', '.', 'g'
    )
$function$;

-- 🔴 가드 — 키가 바뀌는 행은 옛 키가 머리 「(일정 (재)변경)」 괄호로 시작하는 것뿐이어야 한다(아니면 적용 전체를 되돌린다).
-- 🔴 저장 칸은 표를 다시 쓰지 않고 키가 바뀌는 행만 고친다(ALTER … SET EXPRESSION 은 announcements 를 통째로 다시 쓰며 배타 잠금 —
--    PR check 되돌리기 전용 실행 24.6초 동안 공개 목록 RPC 가 500 · 같은 시각 PR screen 첫 열기 실패). 함수 본문을 바꿔도 저장된 생성 칸은 그대로이므로
--    새 함수로 키가 달라지는 행만 title = title UPDATE 로 다시 계산한다(그 행만 잠금 · 생성 칸은 UPDATE 때 새 함수로 계산).
do $$
declare n int;
begin
  if exists (select 1 from public.announcements
              where title_dedup_key is distinct from public.announcement_dedup_key(title)
                and title_dedup_key !~ '^[\[(]\s*일정\s*(재)?\s*변경\s*[\])]') then
    raise exception '일정 변경 괄호 꼴 밖의 행이 키가 바뀐다 — 멈춤';
  end if;
  update public.announcements set title = title
   where title_dedup_key is distinct from public.announcement_dedup_key(title);
  get diagnostics n = row_count;
  if n > 5 then raise exception '키가 바뀌는 행 %(5 넘음) — 멈춤', n; end if;
  if exists (select 1 from public.announcements where title_dedup_key is distinct from public.announcement_dedup_key(title)) then
    raise exception '다시 계산 뒤에도 키가 함수와 다른 행이 남음 — 멈춤';
  end if;
end $$;
