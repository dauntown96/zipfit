#!/usr/bin/env python3
"""lh-notice-replay — #차수(대상주택 게시) · #마감(선순위 마감) 맞춤 규칙 재생 도구(읽기 · DB 쓰기 0).

2026-12-07 · 우편함 「코드·운영 — ① scripts/lh-notice-replay(읽기 도구) ② 「세대 목록 상태」 칸 설계안 …」 1 ·
근거 = 같은 날 「#차수·#마감 맞춤 규칙 재생 시험」(손 스크립트로 6/6 · 헛맞음 0) → claude.ai 처방 A + 재생 도구 상설화.

무엇을 하나:
  공지(LH 공지 API 15058222 dsList 행)와 대상(카드 · 창)을 모아 순수 함수 lh_notice_pick · lh_cutoff_notice_pick(DB 현행 정의)에
  그대로 넣고 「낱말 걸림 · 맞음 · 헛맞음 · 놓침 · 떨어진 조건」 표를 낸다. 함수는 표를 읽지 않는다(IMMUTABLE) — 운영 표에 쓰는 것 0.

공지 출처(둘 중 하나):
  --from YYYY-MM-DD --to YYYY-MM-DD   API 를 부른다 — 키는 환경 변수 MOLIT_RENT_API_KEY 를 메모리로만(명령줄 · 출력 0 · 오류 문구도 가림)
  --notices 파일.json                  저장해 둔 dsList 행 배열(--save-notices 로 남긴 것)
대상 출처(여럿 겹쳐도 된다 — announcement_id+scope 로 하나로):
  --targets 파일.json                  [{announcement_id, scope_text, post_on, prev_to, win_from, region_office, title_dep, title}]
  --targets-db                         wave_notice_targets(p_now)를 공지 창의 날마다(18시 KST) 불러 모은다 — ⚠️(has_warn)·due 는 보지 않는다(닫히기 전 카드까지)
                                       🔴 apply_end 가 이미 지난 카드 · 둘째 창이 걷힌 카드는 함수가 돌려주지 않는다 → --dump 로 되살린다
  --dump 덤프.dump --ids id,id         zipfit-backup 덤프(pg_dump 17 · pgdumplib)에서 그 공고들의 경로 · 일정 · 세대 행으로 창을 되살린다
                                       (어림: 같은 공고 id 의 경로 행만 · 날짜 순 · 겹치거나 하루 차로 붙으면 한 창 — 정본 묶기는 wave_notice_targets)
기대값(선택):
  --expect 파일.json                   [{kind: wave|cutoff, announcement_id, bbs_sn}] — 있으면 헛맞음(기대 밖 맞음) · 놓침(기대인데 안 맞음)을 센다

출력: 표준 출력에 표(마크다운) · --out 에 JSON(요약 · 맞음 · 공지별 판정). 종료 코드 = 헛맞음 또는 놓침이 있으면 1.
DB 호출은 scripts/zf-call.py 의 관리 API 경로(프록시 주입 인증 · 하위 프로세스 0)를 그대로 쓴다.

  --def-from supabase/rpc              DB 현행 대신 사본 폴더의 정의로 맞춘다(pg_temp 함수 · DO 블록 끝 예외로 되돌림 · DB 쓰기 0)

시험: python3 scripts/lh-notice-replay.test.py          (네트워크 0 — 판정 함수 · 정규식이 DB 정의 사본과 같은가)
      python3 scripts/lh-notice-replay.test.py --live   (관리 API — 2026-12-07 재생 6/6 · 헛맞음 0 재현 · DB 현행 정의)
      python3 scripts/lh-notice-replay.test.py --live --def-from supabase/rpc   (사본 정의로 — db-migrations.yml check 가 맞춤 SQL·이 도구를 바꾼 PR 에서 부른다)
"""
import argparse
import collections
import datetime as dt
import importlib.util
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ENDPOINT = 'https://apis.data.go.kr/B552555/lhNoticeInfo1/getNoticeInfo1'
KEEP = ('AIS_TP_CD_NM', 'BBS_TL', 'DEP_NM', 'BBS_WOU_DTTM', 'LINK_URL', 'BBS_SN')

# 🔴 아래 정규식은 supabase/rpc/lh_notice_pick.sql · lh_cutoff_notice_pick.sql 의 사본이다(판정은 SQL 이 한다 — 여기는 「왜 떨어졌나」 설명용).
#    시험이 두 파일에 같은 글자가 있는지 본다 — SQL 을 고치면 여기도 고친다.
WAVE_LIST = '(주택목록|대상주택|공급대상|가능주택)'
WAVE_POST = '(게시|목록)'
WAVE_RANK = r'(1순위\s*\(?\s*일반|2순위)'
WAVE_EX = '(당첨자|선정결과|예비자|연기|접수마감)'
CUT_A = '모집'
CUT_B = '(마감|받지|접수하지)'
CUT_EX = '(당첨자|선정결과|결과|청약률|신청현황|선착순|대상주택|주택목록|공급대상|가능주택|연기)'
SQL_COPIES = {
    'lh_notice_pick.sql': [WAVE_LIST, WAVE_POST, WAVE_RANK, WAVE_EX],
    'lh_cutoff_notice_pick.sql': [CUT_B, CUT_EX],
}


def zf_call():
    spec = importlib.util.spec_from_file_location('zf_call', os.path.join(HERE, 'zf-call.py'))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def sql(query: str):
    zc = zf_call()
    st, b = zc.mgmt_sql(query)
    if st >= 300:
        raise SystemExit(f'관리 API HTTP {st}: {b[:400].decode("utf-8", "replace")}')
    return json.loads(b)


def lit(v) -> str:
    return "'" + json.dumps(v, ensure_ascii=False).replace("'", "''") + "'::jsonb"


# ── 공지 ──────────────────────────────────────────────────────────────
def fetch_notices(d0: str, d1: str):
    key = os.environ.get('MOLIT_RENT_API_KEY')
    if not key:
        raise SystemExit('환경 변수 MOLIT_RENT_API_KEY 없음 — --notices 파일을 쓰거나 키가 있는 환경에서')
    zc = zf_call()
    zc.R.add(key)
    zc.R.add(urllib.parse.quote(key, safe=''))
    out, page = [], 1
    while page <= 20:
        q = urllib.parse.urlencode({'PG_SZ': 100, 'PAGE': page, 'SCH_ST_DT': d0, 'SCH_ED_DT': d1})
        url = f'{ENDPOINT}?serviceKey={key}&{q}'  # 키는 이 문자열(메모리)에만 — 찍지 않는다
        last = ''
        for a in range(6):
            try:
                st, b = zc.request(url, 'GET', {}, None, 30)
                if st != 200:
                    raise RuntimeError(f'HTTP {st}')
                j = json.loads(b)
                break
            except SystemExit as e:  # zf-call.request 의 연결 오류(이미 가린 문구)
                last = str(e)
            except Exception as e:
                last = zc.R.text(f'{type(e).__name__}: {e}')
            time.sleep(2 * 2 ** a)  # apis.data.go.kr 은 절반쯤 끊는다 — 2·4·8·16·32초
        else:
            raise SystemExit(f'공지 API 쪽 {page} 실패: {zc.R.text(last)[:200]}')
        rows = [x for blk in (j if isinstance(j, list) else []) for x in (blk.get('dsList') or [])]
        out += [{k: str(x.get(k) or '').strip() for k in KEEP} for x in rows]
        total = int(rows[0].get('ALL_CNT') or 0) if rows else 0
        if not rows or page * 100 >= total:
            break
        page += 1
    seen, uniq = set(), []
    for n in out:
        if n['BBS_SN'] and n['BBS_SN'] not in seen:
            seen.add(n['BBS_SN'])
            uniq.append(n)
    return uniq


# ── 대상 ──────────────────────────────────────────────────────────────
def targets_db(d0: str, d1: str):
    """wave_notice_targets 를 날마다 부른다 — 관리 API 응답이 30초에 끊길 수 있어 15일씩 나눈다."""
    out = []
    a = dt.date.fromisoformat(d0)
    end = dt.date.fromisoformat(d1)
    while a <= end:
        b = min(a + dt.timedelta(days=14), end)
        rows = sql(f"""set statement_timeout = '110s';
with d as (select g::timestamp + interval '18 hours' t from generate_series('{a}'::date, '{b}'::date, interval '1 day') g),
w as (select distinct on (w.announcement_id, w.scope_text, w.win) w.*
        from d cross join lateral public.wave_notice_targets(d.t) w order by w.announcement_id, w.scope_text, w.win, d.t)
select coalesce(json_agg(json_build_object('announcement_id', announcement_id, 'scope_text', scope_text, 'post_on', post_on,
  'win_from', win_from, 'region_office', region_office, 'title_dep', title_dep,
  'prev_to', (select max(x.end_date) from public.announcement_apply_routes x where x.announcement_id = any(w.all_ids) and x.end_date < w.win_from),
  'title', (select t.title from public.announcements t where t.announcement_id = w.announcement_id), 'src', 'db')), '[]') j from w""")
        out += rows[0]['j'] or []
        a = b + dt.timedelta(days=1)
    return out


def windows(routes):
    """경로 행 → 창 [(x, y, [phase…])] — 날짜 순 · 겹치거나 하루 차(같은 순위 글자 또는 빈 글자)면 한 창(wave_notice_targets 어림)."""
    rs = sorted((r for r in routes if r['start_date'] and r['end_date']), key=lambda r: (r['start_date'], r['end_date']))
    ws = []
    for r in rs:
        x, y, ph = dt.date.fromisoformat(str(r['start_date'])), dt.date.fromisoformat(str(r['end_date'])), (r.get('phase_text') or '')
        if ws:
            wx, wy, wph = ws[-1]
            if x <= wy or (x <= wy + dt.timedelta(days=1) and (not ph or not wph or ph in wph)):
                ws[-1] = (wx, max(wy, y), wph + ([ph] if ph and ph not in wph else []))
                continue
        ws.append((x, y, [ph] if ph else []))
    return ws


def targets_from_dump(path: str, ids):
    import pgdumplib  # 세션 준비 스크립트가 깐다(.claude/hooks/session-setup.sh)
    d = pgdumplib.load(path)
    want = set(ids)

    def rows(tbl):
        cols = None
        for e in d.entries:
            if e.desc == 'TABLE DATA' and e.namespace == 'public' and e.tag == tbl:
                c = e.copy_stmt
                cols = [x.strip().strip('"') for x in c[c.index('(') + 1:c.index(')')].split(',')]
        if not cols:
            return []
        i = cols.index('announcement_id')
        return [dict(zip(cols, r)) for r in d.table_data('public', tbl) if r[i] in want]

    ann = {r['announcement_id']: r for r in rows('announcements')}
    routes, sched, hu = collections.defaultdict(list), collections.defaultdict(list), collections.defaultdict(collections.Counter)
    for r in rows('announcement_apply_routes'):
        routes[r['announcement_id']].append(r)
    for r in rows('announcement_schedule'):
        if r.get('stage') == '대상주택게시':
            sched[r['announcement_id']].append(r)
    for r in rows('housing_units'):
        if r.get('region_office'):
            hu[r['announcement_id']][r['region_office']] += 1
    out = []
    for aid in ids:
        ws = windows(routes.get(aid, []))
        title = (ann.get(aid) or {}).get('title') or ''
        m = re.search(r'\[([^\]]*지역본부)\]', title)
        ro = sorted(hu[aid].items(), key=lambda kv: (-kv[1], kv[0]))[0][0] if hu[aid] else None
        for i in range(1, len(ws)):
            x, y, phs = ws[i]
            scopes = [s for s in sched.get(aid, []) if (s.get('scope_text') or '') in phs] or [None]
            for s in scopes:
                out.append({'announcement_id': aid, 'scope_text': s and s['scope_text'], 'post_on': s and str(s['start_date']),
                            'prev_to': str(ws[i - 1][1]), 'win_from': str(x), 'region_office': ro,
                            'title_dep': m.group(1) if m else None, 'title': title, 'src': os.path.basename(path)})
    return out


def merge_targets(*lists):
    seen, out = set(), []
    for t in (x for l in lists for x in l):
        k = (t['announcement_id'], t.get('scope_text'), t.get('win_from'))
        if k not in seen:
            seen.add(k)
            out.append(t)
    return out


# ── 맞춤(DB 순수 함수) · 판정 ──────────────────────────────────────────
PICKS = ('lh_notice_pick', 'lh_cutoff_notice_pick')


def run_picks(targets, notices, def_from=None):
    """def_from 이 없으면 DB 현행 정의(public.*)를 부른다.
    def_from = 사본 폴더(supabase/rpc) — 그 사본 정의를 pg_temp 함수로 만들어 부르고, DO 블록 끝 예외로 요청 전체를 되돌린다(만든 함수도 사라짐 · DB 쓰기 0).
    맞춤 SQL 을 바꾸는 PR 의 check 가 「병합 뒤 적용될 정의」로 고정 자료를 재생하는 길(2026-12-07 · 우편함 「… 재생 --live 를 맞춤 SQL PR check 로 …」 3)."""
    if not def_from:
        r = sql(f"""select json_build_object(
 'wave', (select coalesce(json_agg(p), '[]') from public.lh_notice_pick({lit(targets)}, {lit(notices)}) p),
 'cutoff', (select coalesce(json_agg(p), '[]') from public.lh_cutoff_notice_pick({lit(targets)}, {lit(notices)}) p)) r""")
        return r[0]['r']
    defs = []
    for f in PICKS:
        body = open(os.path.join(def_from, f + '.sql'), encoding='utf-8').read()
        head = f'CREATE OR REPLACE FUNCTION public.{f}('
        if head not in body or '$zfdef$' in body:
            raise SystemExit(f'{f}.sql 사본 머리를 못 찾음(또는 $zfdef$ 글자) — 재생 정의를 만들 수 없다')
        defs.append(body.replace(head, f'CREATE OR REPLACE FUNCTION pg_temp.zf_replay_{f}(', 1))
    q = 'do $zfdo$ declare r text; begin\n' + ''.join(f'execute $zfdef${d}$zfdef$;\n' for d in defs) + f"""
select json_build_object(
 'wave', (select coalesce(json_agg(p), '[]') from pg_temp.zf_replay_lh_notice_pick({lit(targets)}, {lit(notices)}) p),
 'cutoff', (select coalesce(json_agg(p), '[]') from pg_temp.zf_replay_lh_cutoff_notice_pick({lit(targets)}, {lit(notices)}) p))::text into r;
raise exception 'ZF_REPLAY %', r;
end $zfdo$;"""
    st, b = zf_call().mgmt_sql(q)
    msg = b.decode('utf-8', 'replace')
    try:
        msg = json.loads(msg).get('message', msg)
    except Exception:
        pass
    i = msg.find('ZF_REPLAY ')
    if st < 400 or i < 0:
        raise SystemExit(f'재생 정의 실행이 예상과 다름(HTTP {st}): {msg[:400]}')
    obj, _ = json.JSONDecoder().raw_decode(msg[i + len('ZF_REPLAY '):])
    return obj


def pd_of(n):
    s = (n.get('BBS_WOU_DTTM') or '')[:10]
    return dt.date.fromisoformat(s.replace('.', '-')) if re.match(r'^\d{4}\.\d{2}\.\d{2}$', s) else None


def kw_class(title: str) -> str:
    """wave | cutoff | excluded(낱말은 걸렸지만 제외 낱말) | none"""
    t = title.strip()
    w = bool(re.search(WAVE_LIST, t) and re.search(WAVE_POST, t) and re.search(WAVE_RANK, t))
    c = bool(re.search(CUT_A, t) and re.search(CUT_B, t))
    if w and not re.search(WAVE_EX, t):
        return 'wave'
    if c and not re.search(CUT_EX, t):
        return 'cutoff'
    return 'excluded' if (w or c) else 'none'


def judge(notices, targets, picks, expect=None):
    """공지별 판정 + 요약. picks = run_picks 결과. expect = [{kind, announcement_id, bbs_sn}] 또는 None."""
    D = lambda s: dt.date.fromisoformat(s) if s else None
    matched = collections.defaultdict(list)  # bbs_sn → [(kind, aid)]
    for k in ('wave', 'cutoff'):
        for p in picks.get(k) or []:
            matched[p['bbs_sn']].append((k, p['announcement_id']))
    rows = []
    for n in notices:
        if n.get('AIS_TP_CD_NM') != '매입임대':
            continue
        cls = kw_class(n.get('BBS_TL') or '')
        dep, pd = (n.get('DEP_NM') or '').strip(), pd_of(n)
        hit = matched.get(n['BBS_SN'], [])
        why = ''
        if not hit and cls in ('wave', 'cutoff'):
            same = [t for t in targets if dep and dep in (t.get('region_office'), t.get('title_dep'))]
            if not same:
                why = '본부(대상 없음)'
            elif cls == 'wave':
                ok = [t for t in same if t.get('scope_text') and t.get('post_on') and pd and abs((pd - D(t['post_on'])).days) <= 1]
                why = '이름 밖 조건(순위 scope)' if ok else '날짜(post_on±1 밖)'
            else:
                ok = [t for t in same if t.get('prev_to') and t.get('win_from') and pd and D(t['prev_to']) <= pd < D(t['win_from'])]
                why = '이름(차수 토막·몸통)' if ok else '날짜(prev_to~win_from 밖)'
        elif cls == 'excluded':
            why = '제외 낱말'
        rows.append({'bbs_sn': n['BBS_SN'], 'posted': str(pd), 'dep': dep, 'title': (n.get('BBS_TL') or '').strip(),
                     'class': cls, 'matched': [f'{k}:{a}' for k, a in hit], 'why': why})
    pairs = {(k, a, sn) for sn, l in matched.items() for k, a in l}
    s = {
        'notices': len(notices), 'purchase': len(rows),
        'kw_wave': sum(r['class'] == 'wave' for r in rows), 'kw_cutoff': sum(r['class'] == 'cutoff' for r in rows),
        'kw_excluded': sum(r['class'] == 'excluded' for r in rows),
        'targets': len(targets), 'matched_wave': len(picks.get('wave') or []), 'matched_cutoff': len(picks.get('cutoff') or []),
        'drops': dict(collections.Counter(r['why'] for r in rows if r['why'])),
    }
    if expect is not None:
        exp = {(e['kind'], e['announcement_id'], e['bbs_sn']) for e in expect}
        s['expected'] = len(exp)
        s['false_match'] = sorted(map(list, pairs - exp))
        s['missed'] = sorted(map(list, exp - pairs))
    return {'summary': s, 'picks': picks, 'rows': rows}


def render(res) -> str:
    s = res['summary']
    L = ['| 공지 | 매입임대 | 낱말 #차수 | 낱말 #마감 | 제외 낱말 | 대상 | 맞음 #차수 | 맞음 #마감 |' + (' 기대 | 헛맞음 | 놓침 |' if 'expected' in s else ''),
         '| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |' + (' ---: | ---: | ---: |' if 'expected' in s else ''),
         f"| {s['notices']} | {s['purchase']} | {s['kw_wave']} | {s['kw_cutoff']} | {s['kw_excluded']} | {s['targets']} | {s['matched_wave']} | {s['matched_cutoff']} |"
         + (f" {s['expected']} | {len(s['false_match'])} | {len(s['missed'])} |" if 'expected' in s else ''),
         '', '떨어진 조건: ' + (' · '.join(f'{k} {v}' for k, v in sorted(s['drops'].items())) or '없음'), '',
         '| 게시 | BBS_SN | 담당 | 낱말 | 맞음 | 떨어진 조건 | 제목 |', '| --- | --- | --- | --- | --- | --- | --- |']
    for r in sorted(res['rows'], key=lambda r: (r['posted'], r['bbs_sn'])):
        if r['class'] == 'none' and not r['matched']:
            continue
        L.append(f"| {r['posted']} | {r['bbs_sn']} | {r['dep']} | {r['class']} | {', '.join(m.split(':')[0] + ' …' + m.split(':')[1][-5:] for m in r['matched']) or '—'} | {r['why'] or '—'} | {r['title'][:60].replace('|', '/')} |")
    if s.get('false_match'):
        L.append('\n헛맞음: ' + ', '.join(':'.join(x) for x in s['false_match']))
    if s.get('missed'):
        L.append('\n놓침: ' + ', '.join(':'.join(x) for x in s['missed']))
    return '\n'.join(L)


def main(argv=None):
    ap = argparse.ArgumentParser(description='#차수·#마감 맞춤 규칙 재생(읽기)')
    ap.add_argument('--from', dest='d0')
    ap.add_argument('--to', dest='d1')
    ap.add_argument('--notices')
    ap.add_argument('--save-notices')
    ap.add_argument('--targets', action='append', default=[])
    ap.add_argument('--targets-db', action='store_true')
    ap.add_argument('--dump', action='append', default=[], help='덤프 경로(여럿이면 --ids 와 짝 순서대로)')
    ap.add_argument('--ids', action='append', default=[], help='쉼표로 이은 공고 id — --dump 하나마다 하나')
    ap.add_argument('--expect')
    ap.add_argument('--def-from', help='맞춤 함수 사본 폴더(supabase/rpc) — DB 현행 대신 그 사본 정의로(되돌리기 전용)')
    ap.add_argument('--out')
    a = ap.parse_args(argv)

    if a.notices:
        notices = json.load(open(a.notices, encoding='utf-8'))
    elif a.d0 and a.d1:
        notices = fetch_notices(a.d0, a.d1)
        if a.save_notices:
            json.dump(notices, open(a.save_notices, 'w', encoding='utf-8'), ensure_ascii=False)
    else:
        ap.error('--notices 또는 --from/--to')
    lists = [json.load(open(p, encoding='utf-8')) for p in a.targets]
    if a.targets_db:
        d0 = a.d0 or min(str(pd_of(n)) for n in notices if pd_of(n))
        d1 = a.d1 or max(str(pd_of(n)) for n in notices if pd_of(n))
        lists.append(targets_db(d0, d1))
    if len(a.dump) != len(a.ids):
        ap.error('--dump 와 --ids 는 짝으로')
    for p, ids in zip(a.dump, a.ids):
        lists.append(targets_from_dump(p, [x.strip() for x in ids.split(',') if x.strip()]))
    targets = merge_targets(*lists)
    if not targets:
        ap.error('대상 0 — --targets · --targets-db · --dump 중 하나')
    expect = json.load(open(a.expect, encoding='utf-8')) if a.expect else None
    res = judge(notices, targets, run_picks(targets, notices, a.def_from), expect)
    print(render(res))
    if a.out:
        json.dump(res, open(a.out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    s = res['summary']
    return 1 if (s.get('false_match') or s.get('missed')) else 0


if __name__ == '__main__':
    sys.exit(main())
