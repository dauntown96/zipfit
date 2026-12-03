#!/usr/bin/env python3
"""정책 행 ↔ hwpx 원문 표 짝 맞추기 — table_cells 소급 키트의 짝 단계(2026-12-03 · 우편함 「코드·운영 — 쉰여섯째」 3).

조사 회차(우편함 42b8aaa7e15581a1b20c · 조사 세션 scratchpad 의 match.py)와 같은 생각을 저장소에 다시 만든 것이다.
  짝 규칙(쉰여섯째 0장 · (ㄱ)): 정책 행 하나 = 원문 표 하나(격자 통째). 표 밖 각주·안내 줄은 그 행에 섞지 않고 따로 행이 되어 있는 꼴이 표본 둘의 실물이다.
  점수 = 표의 글자 있는 칸 중 「칸 글자(공백 지움)가 정책 행 content_raw(공백 지움)의 부분 문자열」인 비율.
  🔴 짝이 「모든 칸 100%」 ∧ 덮임 검사 통과일 때만 채움 후보다(DB 불변식 public.table_cells_problems 와 같은 판정) — 그 밖은 사람 확인.

쓰임:
  python3 -I scripts/table_cells_match.py <파일.hwpx> <정책행.json>
    정책행.json = [{"id":…, "content_raw":…}, …] (관리 API 읽기 결과 그대로)
  출력(JSON 줄): 정책 행마다 가장 높은 표 번호 · 점수 · 칸 수 · 덮임 · 빠진 칸(앞 5)
읽기만 — 네트워크 0 · DB 0.
"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hwpx_tables import tables, coverage  # noqa: E402

WS = re.compile(r'\s+')


def squash(s):
    return WS.sub('', s or '')


def score(t, raw):
    body = squash(raw)
    filled = [c for c in t['cells'] if squash(c[4])]
    if not filled:
        return 0.0, []
    miss = [c for c in filled if squash(c[4]) not in body]
    return 1 - len(miss) / len(filled), miss


def best(ts, raw):
    out = None
    for i, t in enumerate(ts):
        if len(t['cells']) < 2:
            continue  # 칸 하나짜리 상자(절 제목 등)는 표 짝 후보가 아니다
        s, miss = score(t, raw)
        if out is None or s > out[1] or (s == out[1] and len(t['cells']) > len(ts[out[0]]['cells'])):
            out = (i, s, miss)
    return out


def main(argv):
    if len(argv) < 3:
        print(__doc__)
        return 2
    ts = tables(argv[1])
    rows = json.load(open(argv[2], encoding='utf-8'))
    for r in rows:
        b = best(ts, r['content_raw'])
        if b is None:
            print(json.dumps({'id': r['id'], 'table': None}, ensure_ascii=False))
            continue
        i, s, miss = b
        t = ts[i]
        print(json.dumps({'id': r['id'], 'table': i, 'score': round(s, 4), 'rows': t['rows'], 'cols': t['cols'],
                          'cells': len(t['cells']), 'coverage': coverage(t),
                          'miss': [[c[0], c[1], c[4][:40]] for c in miss[:5]]}, ensure_ascii=False))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
