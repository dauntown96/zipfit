#!/usr/bin/env python3
"""table_cells 시험 채움 SQL(되돌리기 전용) — 정책 행에 hwpx 표 격자를 넣어 보고 불변식을 읽은 뒤 예외로 되돌린다
(2026-12-03 · 우편함 「코드·운영 — 쉰여섯째」 3).

쓰임:
  python3 -I scripts/table_cells_trial.py <파일.hwpx>:<표 번호>:<정책 행 id> [...] > trial.sql
  → 관리 API 파일 실행(CLAUDE.md 「DB 쓰기의 기본 경로」)으로 보낸다. 결과는 400 메시지 「RESULT before … after … :: …」로 보이고 쓰기는 남지 않는다.
  표 번호 = scripts/hwpx_tables.py --list 의 번호(짝은 scripts/table_cells_match.py 로 고른다).
  통과 = 행마다 problems {} (모양 CHECK 는 UPDATE 가 통과한 것으로 증명) · 뒤에 채움 수 0 을 따로 읽는다.
읽기만 — 네트워크 0 · DB 0(SQL 을 찍기만 한다).
"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hwpx_tables import tables, as_table_cells  # noqa: E402

UUID = re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')


def main(argv):
    if len(argv) < 2:
        print(__doc__)
        return 2
    ups, ids = [], []
    for arg in argv[1:]:
        path, n, pid = arg.rsplit(':', 2)
        if not UUID.match(pid):
            raise SystemExit(f'정책 행 id 꼴 아님: {pid}')
        body = json.dumps(as_table_cells(tables(path)[int(n)]), ensure_ascii=False)
        if '$tc$' in body:
            raise SystemExit('표 글자에 $tc$ 가 있다 — 구분자를 바꾼다')
        ups.append(f"  update public.announcement_policies set table_cells = $tc${body}$tc$::jsonb where id = '{pid}';")
        ids.append(f"'{pid}'")
    print(f"""set statement_timeout = '60s';
DO $$ declare r text; n0 bigint; n1 bigint; begin
  select count(*) into n0 from public.announcement_policies where table_cells is not null;
{chr(10).join(ups)}
  select count(*) into n1 from public.announcement_policies where table_cells is not null;
  select string_agg(left(id::text, 8) || ' ' || announcement_id || ' seq ' || seq || ' ' || (table_cells ->> 'rows') || 'x' || (table_cells ->> 'cols')
                    || ' 칸 ' || jsonb_array_length(table_cells -> 'cells') || ' problems ' || public.table_cells_problems(table_cells, content_raw)::text, ' | ' order by seq)
    into r from public.announcement_policies where id in ({', '.join(ids)});
  raise exception 'RESULT before % after % :: %', n0, n1, r;
end $$;""")
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
