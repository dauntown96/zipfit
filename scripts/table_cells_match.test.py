#!/usr/bin/env python3
"""table_cells_match.py 의 네트워크 없는 시험 — python3 -I scripts/table_cells_match.test.py

표본 둘(2026-12-07 · 우편함 「분석 묶음 — table_cells 소급 1단계」 1):
  ① 남는 글자 0 — 병합 칸(rowSpan 2)이 있는 임대조건 꼴 표를 분석처럼 「 / 」로 푼 행 → fill
  ② 섞인 행 — 같은 표 + 표 밖 각주 한 줄이 같은 행에 붙음 → mixed(남는 글자 = 그 각주)
hwpx 는 시험 안에서 임시 파일로 만든다(저장소에 바이너리 0). 표 글자는 지어낸 것이다(원문 아님).
"""
import json
import os
import subprocess
import sys
import tempfile
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import table_cells_match as m  # noqa: E402
from hwpx_tables import tables  # noqa: E402

NS = 'http://www.hancom.co.kr/hwpml/2011/paragraph'
fails = 0


def ok(c, msg):
    global fails
    if not c:
        fails += 1
        print('실패:', msg)


def tc(r, c, text, rs=1, cs=1):
    paras = ''.join(f'<hp:p><hp:run><hp:t>{t}</hp:t></hp:run></hp:p>' for t in text.split('\n'))
    return (f'<hp:tc><hp:subList>{paras}</hp:subList><hp:cellAddr colAddr="{c}" rowAddr="{r}"/>'
            f'<hp:cellSpan colSpan="{cs}" rowSpan="{rs}"/></hp:tc>')


def hwpx(path, tbls):
    body = ''
    for rows, cols, trs in tbls:
        body += f'<hp:p><hp:run><hp:tbl rowCnt="{rows}" colCnt="{cols}">' + ''.join(f'<hp:tr>{"".join(tr)}</hp:tr>' for tr in trs) + '</hp:tbl></hp:run></hp:p>'
    with zipfile.ZipFile(path, 'w') as z:
        z.writestr('Contents/section0.xml', f'<hs:sec xmlns:hs="x" xmlns:hp="{NS}">{body}</hs:sec>')


# 지어낸 임대조건 표 4행×5열 — 단지명·주택형이 (+)·(−) 두 줄에 걸친다(rowSpan 2) · 머리 「보증금」 colSpan 2
RENT = (4, 5, [
    [tc(0, 0, '단지명'), tc(0, 1, '주택형'), tc(0, 2, '보증금', cs=2), tc(0, 4, '월임대료')],
    [tc(1, 2, '계약금'), tc(1, 3, '잔금'), tc(1, 0, '구분', cs=2), tc(1, 4, '(원)')],
    [tc(2, 0, '가나마을', rs=2), tc(2, 1, '29A', rs=2), tc(2, 2, '(+) 1,000,000'), tc(2, 3, '4,000,000'), tc(2, 4, '65,200')],
    [tc(3, 2, '(-) 300,000'), tc(3, 3, '1,200,000'), tc(3, 4, '108,950')],
])
# 칸 하나짜리 상자(절 제목) — 짝 후보에서 빠져야 한다
BOX = (1, 1, [[tc(0, 0, '3. 임대조건')]])

ROW_FILL = ('단지명 / 주택형 / 보증금 / 월임대료\n구분 / 계약금 / 잔금 / (원)\n'
            '가나마을 / 29A / (+) 1,000,000 / 4,000,000 / 65,200\n(-) 300,000 / 1,200,000 / 108,950')
ROW_MIXED = ROW_FILL + '\n※ 계약 때 한 번에 냅니다.'
# 각주 안에 칸 글자(「보증금」)가 들면 그 자리도 지워진다 — 나오는 자리를 모두 지우는 규칙(되풀이 머리 칸 때문) · 그래도 나머지가 남아 mixed
ROW_MIXED2 = ROW_FILL + '\n※ 보증금은 계약 때 냅니다.'
# 레코드 꼴(머리 칸 이름이 줄마다 되풀이 · 「 : 」·「 · 」 이음표) — 되풀이도 남는 글자가 아니다
REC = (2, 2, [[tc(0, 0, '공종'), tc(0, 1, '시공업체')], [tc(1, 0, '건축'), tc(1, 1, '가나건설\n다라건설')]])
ROW_REC = '공종 : 건축 · 시공업체 : 가나건설 다라건설\n공종 : 건축 / 시공업체 : 가나건설\n다라건설'

with tempfile.TemporaryDirectory() as d:
    p = os.path.join(d, 't.hwpx')
    hwpx(p, [BOX, RENT, REC])
    ts = tables(p)
    ok(len(ts) == 3 and ts[1]['rows'] == 4 and len(ts[1]['cells']) == 16, f'표 셋 · 임대조건 칸 16 — {[len(t["cells"]) for t in ts]}')

    # ① 남는 글자 0 → fill
    i, s, miss = m.best(ts, ROW_FILL)
    n, left = m.leftover(ts[i], ROW_FILL)
    ok(i == 1 and s == 1 and not miss, f'① 짝 = 표 1 · 점수 1 — {i} {s} {miss}')
    ok(n == 0 and left == '', f'① 남는 글자 0 — {n} {left!r}')
    ok(m.verdict(s, m.coverage(ts[i]), n) == 'fill', '① 갈래 fill')

    # ② 섞인 행 → mixed · 남는 글자 = 각주(공백 지움 · 이음표 뺌)
    i, s, miss = m.best(ts, ROW_MIXED)
    n, left = m.leftover(ts[i], ROW_MIXED)
    ok(i == 1 and s == 1, f'② 짝 = 표 1 · 점수 1 — {i} {s}')
    ok(left == '※계약때한번에냅니다.' and n == len(left), f'② 남는 글자 = 각주 — {n} {left!r}')
    ok(m.leftover(ts[1], ROW_MIXED2)[1] == '※은계약때냅니다.', f'② 각주 안 칸 글자도 지워짐 — {m.leftover(ts[1], ROW_MIXED2)}')
    ok(m.verdict(s, m.coverage(ts[i]), n) == 'mixed', '② 갈래 mixed')

    # ③ 되풀이 · 「:」「·」 이음표는 남는 글자가 아니다(칸 글자 안 줄바꿈은 squash 로 붙는다)
    i, s, _ = m.best(ts, ROW_REC)
    ok(i == 2 and s == 1 and m.leftover(ts[i], ROW_REC) == (0, ''), f'③ 레코드 꼴 남는 글자 0 — {i} {s} {m.leftover(ts[i], ROW_REC)}')

    # ④ 점수 1 미만 → partial · 덮임 실패 → bad_grid
    ok(m.verdict(0.9, (0, 0, 0), 0) == 'partial', '④ partial')
    ok(m.verdict(1.0, (1, 0, 0), 0) == 'bad_grid', '④ bad_grid')

    # ⑤ 명령줄 끝까지 — JSON 줄에 left_n · left · verdict
    j = os.path.join(d, 'rows.json')
    json.dump([{'id': 'a', 'content_raw': ROW_FILL}, {'id': 'b', 'content_raw': ROW_MIXED}], open(j, 'w', encoding='utf-8'), ensure_ascii=False)
    out = subprocess.run([sys.executable, '-I', os.path.join(HERE, 'table_cells_match.py'), p, j], capture_output=True, text=True, check=True).stdout
    got = {x['id']: x for x in map(json.loads, out.splitlines())}
    ok(got['a']['verdict'] == 'fill' and got['a']['left_n'] == 0, f'⑤ a — {got["a"]}')
    ok(got['b']['verdict'] == 'mixed' and got['b']['left'] == '※계약때한번에냅니다.', f'⑤ b — {got["b"]}')

print('통과' if not fails else f'실패 {fails}')
sys.exit(1 if fails else 0)
