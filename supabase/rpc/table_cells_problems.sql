CREATE OR REPLACE FUNCTION public.table_cells_problems(p_cells jsonb, p_raw text)
 RETURNS text[]
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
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
$function$
