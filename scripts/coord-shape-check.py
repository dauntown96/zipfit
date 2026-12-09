#!/usr/bin/env python3
"""좌표 꼴 숫자 셈 — 저장소에 올린 시험 자료(.json · .json.gz)에 좌표 칸 값이 남았는지 본다.

2026-12-09(우편함 「코드·운영 — 12-09 다섯째 묶음」 6 · 셋째 회신 ⑦ 1) — juso 좌표(좌표제공 API 원천 — complex_geo.lat·lng·ent_x·ent_y)는
파일·커밋에 적지 않는다(CLAUDE.md 컨테이너 메모). 종전에 그것을 막는 장치는 시각 고정본(visual.mjs 견주기) 하나뿐이었다.

보는 것: git 이 추적하는 *.json · *.json.gz(geo/ 행정 경계 — 공개 경계 다각형 · 좌표 칸 이름 없음 — 는 뺀다).
  JSON 을 풀어 객체를 다 돌고, 문자열 값이 JSON 이면(고정본 응답 본문 `b`) 그것도 푼다.
  칸 이름이 lat · lng · lon · latitude · longitude · ent_x · ent_y · entX · entY 이고 값이 수(또는 수 글자)인 것을 센다.
  `_geo_fake: true` 가 달린 객체(visual-geo.mjs 가 sha1 로 만든 가짜 점)와 그 아래는 셈 밖이다.
쓰는 법: python3 scripts/coord-shape-check.py [파일 …]   # 없으면 git ls-files 전부 · 0 이면 통과(종료 0) · 아니면 「파일 — 칸 N」 줄과 종료 1
         python3 scripts/coord-shape-check.py --self-test  # 가짜 좌표를 넣으면 실패하는지
🔴 값은 찍지 않는다 — 파일 이름 · 칸 이름 · 개수만.
"""
import gzip
import json
import subprocess
import sys

KEYS = {'lat', 'lng', 'lon', 'latitude', 'longitude', 'ent_x', 'ent_y', 'entx', 'enty'}


def _is_num(v):
    if isinstance(v, bool):
        return False
    if isinstance(v, (int, float)):
        return True
    if isinstance(v, str):
        try:
            float(v.strip())
            return v.strip() != ''
        except ValueError:
            return False
    return False


def count(v, out):
    if isinstance(v, dict):
        if v.get('_geo_fake') is True:
            return
        for k, x in v.items():
            if k.lower() in KEYS and _is_num(x):
                out[k.lower()] = out.get(k.lower(), 0) + 1
            else:
                count(x, out)
    elif isinstance(v, list):
        for x in v:
            count(x, out)
    elif isinstance(v, str):
        s = v.lstrip()
        if s[:1] in ('{', '[') and any(f'"{k}"' in v for k in ('lat', 'lng', 'ent_x', 'ent_y', 'latitude', 'longitude', 'entX', 'entY', 'lon')):
            try:
                count(json.loads(v), out)
            except ValueError:
                pass


def load(path):
    raw = open(path, 'rb').read()
    if path.endswith('.gz'):
        raw = gzip.decompress(raw)
    return json.loads(raw.decode('utf-8'))


def targets():
    out = subprocess.run(['git', 'ls-files', '*.json', '*.json.gz'], capture_output=True, text=True, check=True).stdout.split()
    return [f for f in out if not f.startswith('geo/')]


def check(files):
    bad = 0
    for f in files:
        try:
            v = load(f)
        except Exception as e:  # 읽지 못하면 실패로 본다(셈을 못 했다)
            print(f'✗ {f} — 읽지 못함({type(e).__name__})')
            bad += 1
            continue
        c = {}
        count(v, c)
        if c:
            print(f'✗ {f} — 좌표 꼴 칸 ' + ' · '.join(f'{k} {n}' for k, n in sorted(c.items())))
            bad += 1
    return bad


def self_test():
    import os
    import tempfile
    d = tempfile.mkdtemp()
    cases = [
        ('real.json', {'rows': [{'complex_id': 'a', 'lat': 37.1, 'lng': 127.1}]}, True),
        ('str.json', {'lat': '37.5'}, True),
        ('ent.json.gz', {'entries': {'k': {'u': '/rest/v1/complex_geo?x', 'b': json.dumps([{'ent_x': 950000.1, 'ent_y': 1950000.2}])}}}, True),
        ('fake.json.gz', {'entries': {'k': {'u': '/rest/v1/complex_geo?x', '_geo_fake': True, 'b': json.dumps([{'lat': 36.0, 'lng': 127.5}])}}}, False),
        ('null.json', {'lat': None, 'lng': None}, False),
        ('plain.json', {'name': '공고', 'n': 3}, False),
    ]
    fail = 0
    for name, obj, want_bad in cases:
        p = os.path.join(d, name)
        data = json.dumps(obj).encode()
        open(p, 'wb').write(gzip.compress(data) if name.endswith('.gz') else data)
        c = {}
        count(load(p), c)
        ok = bool(c) == want_bad
        fail += not ok
        print(f"{'✓' if ok else '✗'} {name} — {'잡음' if c else '0'}")
    print('모두 통과' if not fail else f'실패 {fail}')
    return 1 if fail else 0


if __name__ == '__main__':
    if '--self-test' in sys.argv:
        sys.exit(self_test())
    files = [a for a in sys.argv[1:] if not a.startswith('-')] or targets()
    sys.exit(1 if check(files) else 0)
