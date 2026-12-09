#!/usr/bin/env python3
"""cell_edge_check.py 의 네트워크 없는 시험 — python3 -I scripts/cell_edge_check.test.py

classify(정책 행, 쪽, 좁은 줄, 덧붙은 글자)만 본다(PDF 0). 글자는 지어낸 것이다(원문 아님).
  ① 칸 끝 「/」 앞에서 끝 글자가 빠짐 → missing
  ② 같은 자리에 끝 글자가 있음 → ok
  ③ 글 끝에서 빠짐 → missing
  ④ 뒤에 다른 글자가 이어짐(칸 끝 아님) → None
  ⑤ 끝 글자가 이음표 뒤 다음 줄 첫 글자로 있음 → ok
  ⑥ 줄 끝이 4글자 미만 → None
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cell_edge_check as m  # noqa: E402

fails = 0


def ok(c, msg):
    global fails
    if not c:
        fails += 1
        print('실패:', msg)


rows = [{'id': 'r1', 'content_raw': '가구원수별 가구당 / 평균소득 70% 이하'}]
k, ids = m.classify(rows, 1, '도시근로자 가구원수별 가구당', ' 월')
ok(k == 'missing' and ids == ['r1'], f'① missing 이어야 함: {k} {ids}')

rows = [{'id': 'r1', 'content_raw': '가구원수별 가구당 월 / 평균소득 70% 이하'}]
k, ids = m.classify(rows, 1, '도시근로자 가구원수별 가구당', ' 월')
ok(k == 'ok' and ids == [], f'② ok 이어야 함: {k} {ids}')

rows = [{'id': 'r2', 'content_raw': '첫 줄\n무주택 세대구성원 전'}]
k, ids = m.classify(rows, 1, '무주택 세대구성원 전', '부')
ok(k == 'missing' and ids == ['r2'], f'③ 글 끝 missing 이어야 함: {k} {ids}')

rows = [{'id': 'r3', 'content_raw': '가구원수별 가구당 소득을 본다'}]
k, ids = m.classify(rows, 1, '도시근로자 가구원수별 가구당', ' 월')
ok(k is None, f'④ None 이어야 함: {k}')

rows = [{'id': 'r4', 'content_raw': '부대복리시설 등이 원활히 운 / 영될 수 있도록'}]
k, ids = m.classify(rows, 1, '리시설 등이 원활히 운', '영')
ok(k == 'ok', f'⑤ 다음 줄로 넘어간 끝 글자는 ok 이어야 함: {k} {ids}')

rows = [{'id': 'r5', 'content_raw': '101 / 호 / 102'}]
k, ids = m.classify(rows, 1, '호', ')')
ok(k is None, f'⑥ 짧은 줄 끝은 None 이어야 함: {k}')

print('통과' if fails == 0 else f'실패 {fails}')
sys.exit(1 if fails else 0)
