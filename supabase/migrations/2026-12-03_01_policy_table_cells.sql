-- zipfit:function table_cells_problems(jsonb,text) acl={postgres=X/postgres,service_role=X/postgres} secdef=false
-- 정책 행 원문 표 격자 칸 table_cells(2026-12-03 · 우편함 「코드·운영 — 쉰여섯째」 할 일 1·2 · 다운님 결정 10:34 「(가) table_cells jsonb — 권장대로」 ·
--   근거 = 조사 회신·검증 우편함 42b8aaa7e15581a1b20c(표가 풀린 행 4,284 · 열린 55공고 593행 · hwpx 격자 덮임 구멍 0·겹침 0 · PDF 불가) · 백로그 4298aaa7e15581549a55 ·
--   선행 의견 docs/detail-reading-1.md 4장 ④).
--   table_cells jsonb = 그 정책 행이 옮긴 원문 표 하나의 격자 — {"v":1,"src":"hwpx"|"hwp","rows":R,"cols":C,"cells":[[r,c,rowSpan,colSpan,"글자"],…]}
--     r·c = 0부터(hwpx cellAddr rowAddr·colAddr 그대로) · 글자 = 원문 셀 글자 그대로(추출기 scripts/hwpx_tables.py 출력 · 손으로 옮기지 않음) · PDF 전용은 NULL.
--   짝 규칙(0장 · 표본 둘 실측): 정책 행 하나 = 원문 표 하나 통째(ㄱ) — 그 행 content_raw 에서 칸 글자(되풀이 포함)를 빼면 남는 글자 0 인 행만 채운다.
--     표 밖 글(각주·안내 줄)이 섞인 행은 NULL(표본 밖 …21090 「12. 공통 유의사항」 행 — 표 6×3 + 표 밖 글 489자). 표 둘 이상(ㄷ)·행 범위(ㄴ)는 v 를 올리는 판으로.
--   모양 CHECK = NULL 또는 (v 1 · src hwpx/hwp · rows·cols 정수 1~200 · cells 비지 않은 배열 · 칸마다 [정수 ≥ 0, 정수 ≥ 0, 정수 ≥ 1, 정수 ≥ 1, 글자]).
--   jsonpath 는 strict + silent(lax 는 칸 배열을 한 겹 풀어 .type()·.size() 를 안쪽 값에 걸어 버린다 — 2026-12-03 실측) · 칸 검사 NULL(cells 가 배열 아님)은 거짓으로.
--   덮임·글자 대조는 CHECK 가 아니라 함수 table_cells_problems(jsonb 안을 도는 검사는 제약으로 세우지 않는다) — 쓰기 가드에 걸 수 있게 · 지금은 health-ops ℹ️ 점검만.
--   기본값 · 트리거 · 색인 0. 기존 행은 모두 NULL — 분석 루틴의 INSERT(칸 목록 지정)는 그대로 돈다.
--   칸 추가는 메타데이터만 바꾼다(기본값 없는 NULL 칸 — 표 다시 쓰기 0): 적용 전후 relfilenode 가 다르면 예외(요청서 멈춤 조건을 장치로).
--   RLS·권한은 표 단위 그대로(칸 단위 GRANT 없음). 목록 RPC get_announcements_deduped 는 정책 표에서 category·content_raw 만 읽는다(응답 크기 변화 0).
--   백업: 스키마 이름 대조는 새 이름만 더해져 통과(zipfit-backup scripts/schema_guard.py — 사라진 이름만 실패).
-- 되돌리기: drop function public.table_cells_problems(jsonb, text); alter table public.announcement_policies drop column table_cells;
DO $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'announcement_policies' and column_name = 'table_cells') then
    raise exception 'GUARD announcement_policies.table_cells exists';
  end if;
end $$;

create temp table _ap_before on commit drop as
  select pg_relation_filenode('public.announcement_policies'::regclass) fn, count(*) n,
         md5(string_agg(id::text || '|' || announcement_id || '|' || coalesce(category, '') || '|' || coalesce(content_raw, '') || '|' || coalesce(seq::text, ''), E'\n' order by id)) h
  from public.announcement_policies;

alter table public.announcement_policies
  add column table_cells jsonb constraint announcement_policies_table_cells_shape check (
    table_cells is null or (
      jsonb_typeof(table_cells) = 'object'
      and jsonb_path_exists(table_cells, 'strict $ ? (@.v == 1 && (@.src == "hwpx" || @.src == "hwp")
            && @.rows.type() == "number" && @.cols.type() == "number" && @.rows >= 1 && @.rows <= 200 && @.cols >= 1 && @.cols <= 200
            && @.rows == @.rows.floor() && @.cols == @.cols.floor() && @.cells.type() == "array" && @.cells.size() >= 1)', '{}', true)
      and coalesce(not jsonb_path_exists(table_cells, 'strict $.cells[*] ? (@.type() != "array" || @.size() != 5
            || @[0].type() != "number" || @[1].type() != "number" || @[2].type() != "number" || @[3].type() != "number" || @[4].type() != "string"
            || @[0] < 0 || @[1] < 0 || @[2] < 1 || @[3] < 1
            || @[0] != @[0].floor() || @[1] != @[1].floor() || @[2] != @[2].floor() || @[3] != @[3].floor())', '{}', true), false)));

comment on column public.announcement_policies.table_cells is
  '원문 표 격자 — {"v":1,"src":"hwpx"|"hwp","rows","cols","cells":[[r,c,rowSpan,colSpan,"글자"],…]} · 원문 셀 글자 그대로(추출기 scripts/hwpx_tables.py — 손으로 옮기지 않음) · 정책 행 하나 = 원문 표 하나(표 밖 글 섞인 행은 NULL) · PDF 전용은 NULL · 검사 table_cells_problems · 2026-12-03 쉰여섯째';

create function public.table_cells_problems(p_cells jsonb, p_raw text)
 returns text[]
 language plpgsql
 immutable
 set search_path to 'pg_catalog', 'pg_temp'
as $function$
declare
  v_ws constant text := '[[:space:]' || chr(160) || chr(12288) || ']+';
  v_rows int;
  v_cols int;
  v_n int;
  v_out text[] := '{}';
  v_outside int;
  v_holes int;
  v_over int;
  v_body text;
  v_miss int;
  v_miss_at text;
begin
  if p_cells is null then
    return v_out;
  end if;
  -- ⓪ 모양 — 칸 CHECK(announcement_policies_table_cells_shape)와 같은 식(CHECK 밖에서 부를 때도 같은 답)
  if not (jsonb_typeof(p_cells) = 'object'
      and jsonb_path_exists(p_cells, 'strict $ ? (@.v == 1 && (@.src == "hwpx" || @.src == "hwp")
            && @.rows.type() == "number" && @.cols.type() == "number" && @.rows >= 1 && @.rows <= 200 && @.cols >= 1 && @.cols <= 200
            && @.rows == @.rows.floor() && @.cols == @.cols.floor() && @.cells.type() == "array" && @.cells.size() >= 1)', '{}', true)
      and coalesce(not jsonb_path_exists(p_cells, 'strict $.cells[*] ? (@.type() != "array" || @.size() != 5
            || @[0].type() != "number" || @[1].type() != "number" || @[2].type() != "number" || @[3].type() != "number" || @[4].type() != "string"
            || @[0] < 0 || @[1] < 0 || @[2] < 1 || @[3] < 1
            || @[0] != @[0].floor() || @[1] != @[1].floor() || @[2] != @[2].floor() || @[3] != @[3].floor())', '{}', true), false)) then
    return array['모양'];
  end if;
  v_rows := (p_cells ->> 'rows')::int;
  v_cols := (p_cells ->> 'cols')::int;
  v_n := jsonb_array_length(p_cells -> 'cells');
  -- ③ 칸 수 ≤ rows×cols
  if v_n > v_rows * v_cols then
    v_out := v_out || ('칸 수 ' || v_n || ' > rows×cols ' || v_rows * v_cols);
  end if;
  -- ① 덮임 — 격자 밖으로 나간 칸 · 구멍 · 겹침(칸마다 정확히 한 번 덮임)
  with c as (
    select (e ->> 0)::int r, (e ->> 1)::int k, (e ->> 2)::int rs, (e ->> 3)::int cs
      from jsonb_array_elements(p_cells -> 'cells') e
  ), inside as (
    select * from c where r + rs <= v_rows and k + cs <= v_cols
  ), cov as (
    select i, j, count(*) n
      from inside, generate_series(inside.r, inside.r + inside.rs - 1) i, generate_series(inside.k, inside.k + inside.cs - 1) j
     group by i, j
  )
  select (select count(*) from c) - (select count(*) from inside),
         v_rows * v_cols - (select count(*) from cov),
         coalesce((select sum(n - 1) from cov where n > 1), 0)
    into v_outside, v_holes, v_over;
  if v_outside > 0 then v_out := v_out || ('격자 밖 칸 ' || v_outside); end if;
  if v_holes > 0 then v_out := v_out || ('구멍 ' || v_holes); end if;
  if v_over > 0 then v_out := v_out || ('겹침 ' || v_over); end if;
  -- ② 칸 글자(공백 지움)가 같은 행 content_raw(공백 지움)의 부분 문자열
  if p_raw is null then
    v_out := v_out || '원문 글 없음'::text;
  else
    v_body := regexp_replace(p_raw, v_ws, '', 'g');
    select count(*), string_agg(x.r || ',' || x.k, ' ' order by x.r, x.k) filter (where x.rn <= 5)
      into v_miss, v_miss_at
      from (select (e ->> 0) r, (e ->> 1) k, row_number() over (order by (e ->> 0)::int, (e ->> 1)::int) rn
              from jsonb_array_elements(p_cells -> 'cells') e
             where regexp_replace(e ->> 4, v_ws, '', 'g') <> ''
               and strpos(v_body, regexp_replace(e ->> 4, v_ws, '', 'g')) = 0) x;
    if v_miss > 0 then
      v_out := v_out || ('글자 없음 ' || v_miss || '(' || v_miss_at || ')');
    end if;
  end if;
  return v_out;
end
$function$;
revoke execute on function public.table_cells_problems(jsonb, text) from public, anon, authenticated;
grant execute on function public.table_cells_problems(jsonb, text) to service_role;
comment on function public.table_cells_problems(jsonb, text) is
  '정책 행 table_cells 검사 — 빈 배열 = 통과 · 모양 · 칸 수 > rows×cols · 격자 밖 칸 · 구멍 · 겹침 · 글자 없음(칸 글자 공백 지움이 content_raw 공백 지움의 부분 문자열 아님) · 쓰기 가드: 쓰기 트랜잭션 끝에서 cardinality(table_cells_problems(table_cells, content_raw)) = 0 확인 · 2026-12-03 쉰여섯째';

DO $$ declare b record; a record; nn bigint; begin
  select * into b from _ap_before;
  select pg_relation_filenode('public.announcement_policies'::regclass) fn, count(*) n,
         md5(string_agg(id::text || '|' || announcement_id || '|' || coalesce(category, '') || '|' || coalesce(content_raw, '') || '|' || coalesce(seq::text, ''), E'\n' order by id)) h
    into a from public.announcement_policies;
  select count(*) into nn from public.announcement_policies where table_cells is not null;
  if a.fn <> b.fn then
    raise exception 'GUARD table rewrite: relfilenode % → %', b.fn, a.fn;
  end if;
  if a.n <> b.n or a.h <> b.h or nn <> 0 then
    raise exception 'GUARD after: rows % → % · md5 % → % · non-null %', b.n, a.n, b.h, a.h, nn;
  end if;
end $$;
