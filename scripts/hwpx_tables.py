#!/usr/bin/env python3
"""hwpx 원문 표를 격자로 뽑는다 — 정책 행 table_cells 칸 꼴(2026-12-03 · 우편함 「코드·운영 — 쉰여섯째」 3).

조사 회차(우편함 42b8aaa7e15581a1b20c · 조사 세션 scratchpad 의 hwpx_tables.py)와 같은 길을 저장소에 다시 만든 것이다.
  - 격자 = hp:tbl 의 rowCnt·colCnt + 바로 아래 hp:tr/hp:tc 의 hp:cellAddr(colAddr·rowAddr) · hp:cellSpan(colSpan·rowSpan).
  - 칸 글자 = 그 칸의 hp:t 글자를 원문 그대로(문단 사이 줄바꿈 · hp:lineBreak = 줄바꿈 · hp:tab = 탭) — 🔴 손으로 옮기지 않는다.
    칸 안에 든 표(중첩 표)의 글자는 바깥 칸 글자에서 뺀다(안쪽 표는 따로 하나의 표로 나온다).
    한컴 사용자 영역 글자(U+E000–U+F8FF)는 뺀다 — 분석 스킬의 저장 글자 규칙과 같다(interpretation.md · D3).
  - 덮임 검사 = 칸마다 정확히 한 번 덮임(구멍 0 · 겹침 0 · 격자 밖 0).

쓰임:
  python3 -I scripts/hwpx_tables.py <파일.hwpx> [--list] [--table N] [--json]
    --list      표마다 번호 · rows×cols · 칸 수 · 병합 칸 수 · 덮임 검사 · 첫 칸 글자
    --table N   N번 표(0부터 · 문서 순서)의 table_cells JSON(src hwpx · v 1)
읽기만 — 네트워크 0 · DB 0. 받은 원문은 믿지 않는 자료로 다룬다(XML 파서는 표준 라이브러리 · 외부 엔티티 없음).
"""
import json
import re
import sys
import zipfile
import xml.etree.ElementTree as ET

HP = '{http://www.hancom.co.kr/hwpml/2011/paragraph}'
PUA = re.compile('[-]')


def _sections(z):
    names = sorted((n for n in z.namelist() if re.fullmatch(r'Contents/section\d+\.xml', n)),
                   key=lambda n: int(re.search(r'(\d+)', n.rsplit('/', 1)[1]).group(1)))
    for n in names:
        yield ET.fromstring(z.read(n))


def _text(el):
    """el 아래 글자 — 안쪽 hp:tbl 은 건너뛴다. 문단(hp:p)끼리는 줄바꿈."""
    paras = []

    def walk_p(p):
        out = []

        def walk(e):
            if e.tag == HP + 'tbl':
                return
            if e.tag == HP + 't':
                if e.text:
                    out.append(e.text)
                for c in e:
                    if c.tag == HP + 'lineBreak':
                        out.append('\n')
                    elif c.tag == HP + 'tab':
                        out.append('\t')
                    if c.tail:
                        out.append(c.tail)
                return
            for c in e:
                walk(c)
        walk(p)
        return ''.join(out)

    def collect(e):
        if e.tag == HP + 'tbl':
            return
        if e.tag == HP + 'p':
            paras.append(walk_p(e))
            return
        for c in e:
            collect(c)
    collect(el)
    return PUA.sub('', '\n'.join(paras))


def tables(path):
    """문서 순서대로 표 목록 — 각 표 = {'rows','cols','cells':[[r,c,rs,cs,글자],…]}."""
    out = []
    with zipfile.ZipFile(path) as z:
        for root in _sections(z):
            for tbl in root.iter(HP + 'tbl'):
                rows, cols = int(tbl.get('rowCnt')), int(tbl.get('colCnt'))
                cells = []
                for tr in tbl.findall(HP + 'tr'):
                    for tc in tr.findall(HP + 'tc'):
                        a, s = tc.find(HP + 'cellAddr'), tc.find(HP + 'cellSpan')
                        r, c = int(a.get('rowAddr')), int(a.get('colAddr'))
                        rs = int(s.get('rowSpan')) if s is not None else 1
                        cs = int(s.get('colSpan')) if s is not None else 1
                        sub = tc.find(HP + 'subList')
                        cells.append([r, c, rs, cs, _text(sub if sub is not None else tc)])
                cells.sort(key=lambda x: (x[0], x[1]))
                out.append({'rows': rows, 'cols': cols, 'cells': cells})
    return out


def coverage(t):
    """(구멍, 겹침, 격자 밖) 칸 수 — 셋 다 0 이어야 한다."""
    seen = {}
    outside = 0
    for r, c, rs, cs, _ in t['cells']:
        for i in range(r, r + rs):
            for j in range(c, c + cs):
                if not (0 <= i < t['rows'] and 0 <= j < t['cols']):
                    outside += 1
                    continue
                seen[(i, j)] = seen.get((i, j), 0) + 1
    holes = t['rows'] * t['cols'] - len(seen)
    over = sum(v - 1 for v in seen.values() if v > 1)
    return holes, over, outside


def as_table_cells(t):
    return {'v': 1, 'src': 'hwpx', 'rows': t['rows'], 'cols': t['cols'], 'cells': t['cells']}


def main(argv):
    if len(argv) < 2:
        print(__doc__)
        return 2
    ts = tables(argv[1])
    if '--table' in argv:
        n = int(argv[argv.index('--table') + 1])
        print(json.dumps(as_table_cells(ts[n]), ensure_ascii=False))
        return 0
    for i, t in enumerate(ts):
        h, o, x = coverage(t)
        merged = sum(1 for c in t['cells'] if c[2] > 1 or c[3] > 1)
        first = (t['cells'][0][4] if t['cells'] else '').replace('\n', ' ')[:30]
        print(f"{i}\t{t['rows']}x{t['cols']}\t칸 {len(t['cells'])}\t병합 {merged}\t구멍 {h} 겹침 {o} 밖 {x}\t{first}")
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
