#!/usr/bin/env python3
"""표 칸 오른쪽 끝 글자 결손 검사 — 원문화 행이 칸 끝 글자를 잃었는지 본다(검사만 · 고침 0).

계기: 2026-12-09 분석 묶음 3차·4차 — 2차 원문화(PR #1510) …20401 정책 행 7개에서 표 칸 오른쪽 끝 한 글자가
71곳 빠져 있었다(「전혼자 / 포함)」 → 「전혼자녀 / 포함)」). pdfplumber로 칸을 칸 테두리(bbox) 그대로 잘라
글자를 뽑으면, 테두리에 걸친 마지막 글자가 칸 밖으로 떨어진다.

방법:
  1. 쪽마다 pdfplumber find_tables() 의 칸마다 글자를 두 번 뽑는다 — 칸 그대로(within_bbox) · 오른쪽만 W pt 넓혀.
  2. 두 결과가 다른 줄 = 「끝 글자가 테두리에 걸친 줄」. 넓힌 줄 = 좁은 줄 + 덧붙은 글자(suffix).
  3. 그 공고의 정책 행 content_raw(공백 지움)에서 좁은 줄 끝 조각이 「칸 끝」(이음표 「/」·줄 끝·글 끝) 앞에 있고
     덧붙은 글자가 뒤따르지 않으면 → 결손 후보(missing). 덧붙은 글자가 뒤따르면 ok.
  ⚠️ 넓히면 옆 칸 첫 글자가 딸려 올 수도 있다 — 후보는 쪽 이미지로 확인한 뒤에만 고친다(이 스크립트는 고치지 않는다).

쓰임:
  python3 -I scripts/cell_edge_check.py <공고문.pdf> <정책행.json> [--width 2] [--pages 9,10]
    정책행.json = [{"id":…, "content_raw":…}, …] 또는 관리 API 읽기 결과([{"json_agg":[…]}]) 그대로
  출력(JSON): {"pairs": 테두리에 걸친 줄 수, "missing": [{"id","page","tail","suffix"}…], "ok": n, "unmatched": n}
읽기만 — 네트워크 0 · DB 0.
"""
import json
import re
import sys

WS = re.compile(r'\s+')
TAIL = 8  # 좁은 줄 끝에서 대조에 쓰는 글자 수(공백 지운 뒤)
MIN_TAIL = 4  # 이보다 짧은 줄 끝(「호」 등)은 대조하지 않는다 — 여러 자리에 맞아 거짓 후보가 난다


def squash(s):
    return WS.sub('', s or '')


def edge_pairs(pdf_path, width=2.0, pages=None):
    """(쪽, 좁은 줄, 덧붙은 글자) — 칸을 오른쪽으로 width pt 넓혀 뽑으면 글자가 늘어나는 줄."""
    import pdfplumber
    out = []
    with pdfplumber.open(pdf_path) as pdf:
        for pg in (pages or range(1, len(pdf.pages) + 1)):
            page = pdf.pages[pg - 1]
            for t in page.find_tables():
                for row in t.rows:
                    for c in row.cells:
                        if not c:
                            continue
                        x0, top, x1, bot = c
                        a = page.within_bbox(c).extract_text() or ''
                        b = page.within_bbox((x0, top, min(page.width, x1 + width), bot)).extract_text() or ''
                        if squash(a) == squash(b):
                            continue
                        for u, v in zip(a.split('\n'), b.split('\n')):
                            if squash(u) != squash(v) and v.startswith(u) and squash(u):
                                out.append((pg, u, v[len(u):]))
    return out


def classify(rows, pg, line, suffix):
    """정책 행들에서 이 줄의 칸 끝 자리를 찾아 결손(missing) / 맞음(ok) / 못 찾음(None)을 가른다."""
    tail = squash(line)[-TAIL:]
    suf = squash(suffix)
    if len(tail) < MIN_TAIL or not suf:
        return None, []  # 줄 끝이 너무 짧으면 자리를 가를 수 없다
    missing, ok = [], 0
    for r in rows:
        s = squash((r.get('content_raw') or '').replace('\n', ' / '))  # 줄바꿈도 칸·줄 끝
        for m in re.finditer(re.escape(tail), s):
            rest = s[m.end():]
            if rest.startswith(suf) or rest.startswith('/' + suf):
                ok += 1  # 끝 글자가 그 자리에 있거나 다음 줄 첫 글자로 넘어가 있다(같은 문장이 줄 나눔만 다른 칸)
            elif rest == '' or rest[0] == '/':
                missing.append(r['id'])
    if missing:
        return 'missing', missing
    if ok:
        return 'ok', []
    return None, []


def load_rows(path):
    d = json.load(open(path, encoding='utf-8'))
    if d and isinstance(d, list) and isinstance(d[0], dict) and 'json_agg' in d[0]:
        d = d[0]['json_agg'] or []
    return d


def main(argv):
    if len(argv) < 3:
        print(__doc__)
        return 2
    pdf_path, rows_path = argv[1], argv[2]
    width, pages = 2.0, None
    if '--width' in argv:
        width = float(argv[argv.index('--width') + 1])
    if '--pages' in argv:
        pages = [int(x) for x in argv[argv.index('--pages') + 1].split(',')]
    rows = load_rows(rows_path)
    res = {'pairs': 0, 'missing': [], 'ok': 0, 'unmatched': 0}
    for pg, line, suffix in edge_pairs(pdf_path, width, pages):
        res['pairs'] += 1
        kind, ids = classify(rows, pg, line, suffix)
        if kind == 'missing':
            for i in ids:
                res['missing'].append({'id': i, 'page': pg, 'tail': squash(line)[-TAIL:], 'suffix': squash(suffix)})
        elif kind == 'ok':
            res['ok'] += 1
        else:
            res['unmatched'] += 1
    print(json.dumps(res, ensure_ascii=False))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
