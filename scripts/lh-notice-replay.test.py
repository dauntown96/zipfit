#!/usr/bin/env python3
"""lh-notice-replay.py 시험.

python3 scripts/lh-notice-replay.test.py          네트워크 0 — 정규식 사본 = DB 정의 사본(supabase/rpc) · 낱말 분류 · 판정(헛맞음·놓침·떨어진 조건) · 창 되살림
python3 scripts/lh-notice-replay.test.py --live   관리 API(프록시 주입 · Actions 는 SUPABASE_ACCESS_TOKEN) — 2026-12-07 재생(공지 26 · 대상 9)을 DB 현행 함수로 다시 돌려 6/6 · 헛맞음 0 · 놓침 0
python3 scripts/lh-notice-replay.test.py --live --def-from supabase/rpc   같은 재생을 사본 정의(pg_temp · 되돌림)로 — 맞춤 SQL 을 바꾸는 PR 의 check
"""
import importlib.util
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('replay', os.path.join(HERE, 'lh-notice-replay.py'))
R = importlib.util.module_from_spec(spec)
spec.loader.exec_module(R)
TD = os.path.join(HERE, 'testdata', 'lh-notice-replay')
N = json.load(open(os.path.join(TD, 'notices-2026-10-20_12-07.json'), encoding='utf-8'))
T = json.load(open(os.path.join(TD, 'targets-2026-10-20_12-07.json'), encoding='utf-8'))
E = json.load(open(os.path.join(TD, 'expect-2026-10-20_12-07.json'), encoding='utf-8'))
ok = bad = 0


def t(name, cond):
    global ok, bad
    if cond:
        ok += 1
    else:
        bad += 1
        print('✗', name)


# 1. 정규식 사본이 DB 정의 사본에 글자 그대로 있다(SQL 을 고치고 여기를 안 고치면 걸린다)
for f, pats in R.SQL_COPIES.items():
    body = open(os.path.join(HERE, '..', 'supabase', 'rpc', f), encoding='utf-8').read()
    for p in pats:
        t(f'{f} 에 {p}', p in body)

# 2. 낱말 분류
t('주택목록 게시 = wave', R.kw_class('[전북지역본부] 2026년 일반 매입임대주택 1순위(일반) 및 2순위 주택목록 게시') == 'wave')
t('모집 마감 = cutoff', R.kw_class('[부산] 2026년 2차 일반 매입임대주택 입주자 모집 마감') == 'cutoff')
t('선착순 접수마감 = excluded', R.kw_class('경기북부 청년 매입임대주택 선착순 예비입주자 모집 접수마감 안내 (김포, 포천)') == 'excluded')
t('당첨자 발표 = none', R.kw_class('[당첨자발표][부산] 2026년 2차 일반 매입임대주택 1순위(우선) 당첨자 및 예비자') == 'none')
t('순위 없는 공급대상 목록 = none(사각 — 2026-12-07 대전충남)', R.kw_class('[대전 유성구, 대덕구] 2026년 6월 일반 매입임대주택 공급대상 목록') == 'none')

# 3. 판정 — 기대 그대로의 맞음이면 헛맞음·놓침 0 · 하나 빼면 놓침 1 · 하나 더하면 헛맞음 1
picks = {'wave': [{'announcement_id': e['announcement_id'], 'bbs_sn': e['bbs_sn']} for e in E if e['kind'] == 'wave'],
         'cutoff': [{'announcement_id': e['announcement_id'], 'bbs_sn': e['bbs_sn']} for e in E if e['kind'] == 'cutoff']}
r = R.judge(N, T, picks, E)['summary']
t(f"고정 자료 셈 26 · wave 3 · cutoff 3 · 제외 1 — {r}", (r['purchase'], r['kw_wave'], r['kw_cutoff'], r['kw_excluded']) == (26, 3, 3, 1))
t('기대 그대로 = 헛맞음 0 · 놓침 0', r['false_match'] == [] and r['missed'] == [])
r2 = R.judge(N, T, {'wave': picks['wave'][1:], 'cutoff': picks['cutoff']}, E)['summary']
t('하나 빠지면 놓침 1 · 떨어진 조건이 적힌다', len(r2['missed']) == 1 and sum(r2['drops'].values()) >= 2)
r3 = R.judge(N, T, {'wave': picks['wave'] + [{'announcement_id': 'X', 'bbs_sn': '9102432433'}], 'cutoff': picks['cutoff']}, E)['summary']
t('기대 밖 맞음 = 헛맞음 1', len(r3['false_match']) == 1)
t('표가 그려진다', '| 26 |' in R.render(R.judge(N, T, picks, E)))

# 4. 창 되살림(덤프 어림) — 겹침·하루 차 같은 순위는 한 창 · 3주 떨어지면 둘
ws = R.windows([{'start_date': '2026-11-10', 'end_date': '2026-11-12', 'phase_text': '1순위 (우선)'},
                {'start_date': '2026-12-07', 'end_date': '2026-12-09', 'phase_text': '1순위 (일반) ⋅ 2순위'}])
t('창 둘', len(ws) == 2 and str(ws[0][1]) == '2026-11-12' and str(ws[1][0]) == '2026-12-07')
ws = R.windows([{'start_date': '2026-11-10', 'end_date': '2026-11-11', 'phase_text': 'A'},
                {'start_date': '2026-11-12', 'end_date': '2026-11-13', 'phase_text': 'A'},
                {'start_date': '2026-11-14', 'end_date': '2026-11-15', 'phase_text': 'B'}])
t('하루 차 같은 순위는 한 창 · 다른 순위는 새 창', len(ws) == 2)

# 5. (선택) 실 DB — 6/6 재현
if '--live' in sys.argv:
    dfrom = sys.argv[sys.argv.index('--def-from') + 1] if '--def-from' in sys.argv else None
    res = R.judge(N, T, R.run_picks(T, N, dfrom), E)
    print('정의:', dfrom or 'DB 현행(public)')
    s = res['summary']
    print(R.render(res))
    t(f"실 DB 6/6 — wave {s['matched_wave']} cutoff {s['matched_cutoff']}", s['matched_wave'] == 3 and s['matched_cutoff'] == 3)
    t('실 DB 헛맞음 0 · 놓침 0', s['false_match'] == [] and s['missed'] == [])

print(f'{ok}/{ok + bad} 통과')
sys.exit(1 if bad else 0)
