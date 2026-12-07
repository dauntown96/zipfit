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
                · 남는 글자 수(left_n) · 남는 글자 앞 80자(left) · 갈래(verdict)
  🔵 남는 글자(2026-12-07 · 우편함 「분석 묶음 — table_cells 소급 1단계」 1):
    정책 행 content_raw(공백 지움)에서 짝 표의 글자 있는 칸 글자(공백 지움)가 나오는 자리를 **모두**(되풀이 포함 —
    가로 표 레코드 꼴은 머리 칸 이름이 줄마다 되풀이된다) 지운 뒤 남는 글자. 우리가 표를 풀 때 넣는 이음표
    SEP(아래)는 남는 글자에서 뺀다 — 칸 글자 안의 같은 기호는 칸과 함께 이미 지워졌으므로 남은 것은 이음표다.
    갈래: fill = 점수 1 ∧ 덮임 (0,0,0) ∧ 남는 글자 0(채움 후보) · mixed = 점수 1 ∧ 남는 글자 있음(섞인 행 — NULL)
          · partial = 점수 1 미만 · bad_grid = 점수 1 ∧ 남는 글자 0 인데 덮임 실패 · none = 짝 표 없음.
    ⚠️ 한 글자 칸(「-」·「1」 등)도 나오는 자리를 모두 지우므로, 남는 글자 0 은 「표 밖 글이 없다」의 필요조건이지
       칸 배열이 맞다는 증명은 아니다 — 배열은 덮임 검사 · DB 불변식(public.table_cells_problems)이 본다.
읽기만 — 네트워크 0 · DB 0.
"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hwpx_tables import tables, coverage  # noqa: E402

WS = re.compile(r'\s+')
# 표를 한 줄로 풀 때 분석이 넣는 이음표(공백은 squash 가 이미 지운다):
#   「:」 — 「칸 : 값」(세로 표 · 레코드 꼴)
#   「/」 — 「값 / 값」(가로 표 한 줄)
#   「·」 — 「칸 : 값 · 칸 : 값」(한 칸 안 여러 값 · 블록 레코드 — 2026-12-07 열린 후보 행 실측: …21116 seq 40147 · GH_864 seq 42443)
# 늘릴 때는 실물(소급 대상 행)에서 이음표로만 쓰인 것을 확인한 뒤에 — 칸 글자 아닌 원문 글을 이음표로 잘못 빼면 섞인 행이 채움 후보로 샌다.
# (칸 글자 안의 같은 기호는 칸과 함께 이미 지워진다 — 여기서 빼는 것은 칸 자리 밖에 남은 기호뿐이다.)
SEP = frozenset(':/·')


def squash(s):
    return WS.sub('', s or '')


def score(t, raw):
    body = squash(raw)
    filled = [c for c in t['cells'] if squash(c[4])]
    if not filled:
        return 0.0, []
    miss = [c for c in filled if squash(c[4]) not in body]
    return 1 - len(miss) / len(filled), miss


def leftover(t, raw):
    """(남는 글자 수, 남는 글자) — 칸 글자가 나오는 자리를 모두 지운 뒤 SEP 를 뺀 글자(공백 지움 기준)."""
    body = squash(raw)
    hit = bytearray(len(body))
    for c in t['cells']:
        k = squash(c[4])
        if not k:
            continue
        i = body.find(k)
        while i >= 0:
            hit[i:i + len(k)] = b'\x01' * len(k)
            i = body.find(k, i + 1)
    left = ''.join(ch for ch, h in zip(body, hit) if not h and ch not in SEP)
    return len(left), left


def verdict(s, cov, left_n):
    if s < 1:
        return 'partial'
    if left_n:
        return 'mixed'
    return 'fill' if tuple(cov) == (0, 0, 0) else 'bad_grid'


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
            print(json.dumps({'id': r['id'], 'table': None, 'verdict': 'none'}, ensure_ascii=False))
            continue
        i, s, miss = b
        t = ts[i]
        cov = coverage(t)
        left_n, left = leftover(t, r['content_raw'])
        print(json.dumps({'id': r['id'], 'table': i, 'score': round(s, 4), 'rows': t['rows'], 'cols': t['cols'],
                          'cells': len(t['cells']), 'coverage': cov,
                          'miss': [[c[0], c[1], c[4][:40]] for c in miss[:5]],
                          'left_n': left_n, 'left': left[:80], 'verdict': verdict(s, cov, left_n)}, ensure_ascii=False))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
