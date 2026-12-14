#!/usr/bin/env python3
"""DB 스키마·함수 변경 — PR 병합 = 적용 (2026-09-30 신설 · 우편함 「운영 — DB 함수·스키마 변경도 PR 병합 = 적용」)

쓰는 법:
  migrate.py check   PR 체크 — 아직 적용 안 된 변경 파일을 **되돌리기 전용** 트랜잭션으로 실제 DB에서 돌린다.
  migrate.py apply   main 병합 뒤 — 아직 적용 안 된 파일을 하나씩, 파일마다 한 트랜잭션으로 적용한다.

규칙(정본은 supabase/migrations/README.md):
  🔴 되돌리기 전용 증명 — check 는 적용 SQL 끝에 결과를 담은 예외를 던져 요청 전체를 롤백시키고(관리 API: 요청 하나 = 트랜잭션 하나),
     전·후 스키마 지문(md5)이 같은지로 「운영 DB가 바뀌지 않았다」를 확인한다. 다르면 실패.
  🔴 한 번만 — 적용 기록은 zipfit_ops.schema_migrations(파일명·sha256). 적용 SQL과 기록 INSERT가 한 트랜잭션이라
     같은 커밋을 다시 돌려도 기록이 있으면 건너뛴다. 기록된 파일이 나중에 바뀌면(sha256 다름) 실패.
  🔴 적용 뒤 대조 — 파일이 건드린 함수마다 DB 정의 md5 = supabase/rpc/<이름>.sql 사본 md5 · ACL·SECURITY DEFINER = 파일 머리의 선언.
비밀값: SUPABASE_ACCESS_TOKEN(기존 Actions Secret) 하나. 어떤 값도 출력하지 않는다.
결과: db-result.json · db-summary.md(작업 요약) · 이슈 알림용 health-result.json/health-summary.md 사본.
"""
import hashlib
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
# 🔵 2026-11-19(우편함 「코드·운영 — 서울 이전 준비 ①」) — 프로젝트 ref 는 supabase/config.toml 의 project_id 한 곳에서 읽는다.
def _project_ref(root):
    m = re.search(r'^project_id\s*=\s*"([a-z0-9]+)"\s*$', open(os.path.join(root, 'supabase', 'config.toml'), encoding='utf-8').read(), re.M)
    if not m:
        raise SystemExit('supabase/config.toml 에 project_id 가 없다')
    return m.group(1)
PROJECT_REF = _project_ref(ROOT)
API = f'https://api.supabase.com/v1/projects/{PROJECT_REF}/database/query'
MIG_DIR = os.path.join(ROOT, 'supabase', 'migrations')
RPC_DIR = os.path.join(ROOT, 'supabase', 'rpc')
INV_DIR = os.path.join(ROOT, 'supabase', 'invariants')


def latest_invariants():
    """현행 불변식 = 가장 큰 번호 파일(supabase/invariants/README — 「최신 번호 파일만 돌린다」).
    🔵 2026-10-13(우편함 「코드 — 카드 머리 세대수」 0장 3) — 파일 이름을 여기 박아 두지 않는다. 새 번호 파일을 더한 PR 이
    그 파일로 바로 검사받는다(종전에는 이 줄을 함께 고쳐야 했다)."""
    vs = []
    for n in os.listdir(INV_DIR):
        m = re.match(r'^v(\d+(?:\.\d+)*)\.sql$', n)
        if m:
            vs.append((tuple(int(x) for x in m.group(1).split('.')), n))
    return os.path.join(INV_DIR, max(vs)[1])


INV_FILE = latest_invariants()
INV_NAME = os.path.basename(INV_FILE)[:-4]
FILE_RE = re.compile(r'^\d{4}-\d{2}-\d{2}_\d{2}_[a-z0-9_]+\.sql$')
LEDGER = 'zipfit_ops.schema_migrations'
ANON_LIMIT_MS = 3000
# 🔵 2026-10-14(우편함 「코드 — 마이그레이션 check에 anon 속도 전후 비율·최상위 노드 …」 1) — 「3초 안」 하나로는 PR #507
#    (get_announcements_deduped 에 SET search_path → 인라인이 막혀 anon 330 → 815ms · 2.5배)이 초록이었다.
#    같은 트랜잭션에서 적용 **전·후** zipfit:anon 질의를 각각 ANON_RUNS 번 재 중앙값을 견준다(첫 번은 캐시가 데워지는 값이라 중앙값이 버린다).
#    실패 = 후/전 > ANON_RATIO_FAIL ∧ 후 − 전 ≥ ANON_DELTA_MIN_MS(작은 질의의 잡음 — 5ms → 9ms 같은 것 — 은 비율만으로 떨어뜨리지 않는다).
#    최상위 노드(EXPLAIN · 실행 안 함)가 Function Scan 이 아니던 것이 Function Scan 이 되면 ⚠️ — SQL 함수가 인라인되지 않게 된 표지다(실패는 아니다).
#    문턱 근거: 같은 정의를 두 번 잰 전후 비율(주석 한 줄 PR)과 #507 꼴 시험 PR 의 비율 — 이 PR 회신 표.
ANON_RUNS = 3
ANON_RATIO_FAIL = 1.5
ANON_DELTA_MIN_MS = 100
CHECK_TAG = 'ZIPFIT_CHECK_RESULT'


# ───────────────────────── 관리 API ─────────────────────────
def query(sql, read_only=False):
    """관리 API 로 SQL 을 보낸다. (http 상태, 본문 텍스트)를 돌려준다 — 400 도 예외로 바꾸지 않는다(check 가 그 메시지를 읽는다)."""
    body = ('set transaction read only;\n' + sql) if read_only else sql
    headers = {'Content-Type': 'application/json'}
    tok = os.environ.get('SUPABASE_ACCESS_TOKEN')
    if tok:
        headers['Authorization'] = 'Bearer ' + tok
    req = urllib.request.Request(API, data=json.dumps({'query': body}).encode('utf-8'), headers=headers, method='POST')
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=150) as r:
                return r.status, r.read().decode('utf-8')
        except urllib.error.HTTPError as e:
            txt = e.read().decode('utf-8', 'replace')
            if e.code in (502, 503, 504) and attempt < 2:
                time.sleep(3 * (attempt + 1))
                continue
            return e.code, txt
        except urllib.error.URLError:
            if attempt < 2:
                time.sleep(3 * (attempt + 1))
                continue
            raise


# 🔴 공개 저장소라 db-apply 이슈 본문·Actions 요약·로그가 모두 공개다(2026-10-18 · 우편함 「G8 확정 고침」 강화 a).
# DB 오류 원문에는 행 값이 실린다 — `DETAIL: Failing row contains (…)` · `Key (열)=(값) already exists` 등.
# 싣기 전에 값 자리만 가린다(오류 종류·제약 이름·열 이름은 남긴다). 자르기 전에 가린다 — 자른 뒤면 값 조각이 남는다.
_ROW_VALUE_RES = (
    (re.compile(r'(Failing row contains ).*?(?=\\n|\n|$)', re.S), r'\1(…값 가림…)'),
    (re.compile(r'(Key \([^)]*\))=\(.*?\)(?= (?:already exists|is not present|is still referenced|conflicts with))'), r'\1=(…값 가림…)'),
    (re.compile(r'(Key \([^)]*\))=\((?!…값 가림…\)).*?(?=\\n|\n|$)', re.S), r'\1=(…값 가림…)'),
)


def redact_db_error(text):
    for rx, rep in _ROW_VALUE_RES:
        text = rx.sub(rep, text)
    return text


def _guard_message(txt):
    try:
        return json.loads(txt).get('message', '') or ''
    except (ValueError, AttributeError):
        return txt or ''


def apply_guard_sample(txt):
    """apply 가드 예외 메시지의 「ZIPFIT_APPLY_SAMPLE <json>」 → 표본 목록(없거나 못 읽으면 None)."""
    m = re.search(r'ZIPFIT_APPLY_SAMPLE (\[.*\])', _guard_message(txt), re.S)
    if not m:
        return None
    try:
        return json.loads(m.group(1))
    except ValueError:
        return None


def apply_guard_head(txt):
    """적용 실패 원문에서 표본 꼬리를 뗀다(표본은 따로 한 줄로 싣는다)."""
    return re.sub(r' ZIPFIT_APPLY_SAMPLE \[.*?\](?=\\n|\n|\"|$)', ' (표본은 아래 줄)', txt, flags=re.S)


def read(sql):
    st, txt = query(sql, read_only=True)
    if st not in (200, 201):
        raise RuntimeError(f'읽기 실패 {st}: {redact_db_error(txt)[:400]}')
    return json.loads(txt)


def lit(s):
    return "'" + str(s).replace("'", "''") + "'"


def dq(s, tag):
    """달러 인용 — 본문에 같은 태그가 있으면 멈춘다(주입 방지)."""
    t = f'${tag}$'
    if t in s:
        raise ValueError(f'SQL 안에 예약 태그 {t} 가 있다')
    return f'{t}{s}{t}'


# ───────────────────────── 파일 규칙 ─────────────────────────
DOLLAR_RE = re.compile(r'\$([A-Za-z_][A-Za-z0-9_]*|)\$.*?\$\1\$', re.S)  # 빈 태그($$)도 그룹이 잡혀야 \1 이 맞는다
LINE_COMMENT_RE = re.compile(r'--[^\n]*')
BLOCK_COMMENT_RE = re.compile(r'/\*.*?\*/', re.S)
STRING_RE = re.compile(r"'(?:[^']|'')*'")
FORBIDDEN = [
    (re.compile(r'(^|;)\s*(begin|commit|rollback|end|abort)\s*(transaction|work)?\s*;', re.I | re.M), '트랜잭션 제어(BEGIN·COMMIT·ROLLBACK·END) — 파일마다 한 트랜잭션은 워크플로가 만든다'),
    (re.compile(r'\b(start\s+transaction|savepoint|release\s+savepoint|prepare\s+transaction)\b', re.I), '트랜잭션 제어'),
    (re.compile(r'\bconcurrently\b', re.I), 'CONCURRENTLY — 트랜잭션 안에서 돌 수 없다'),
    (re.compile(r'\bvacuum\b', re.I), 'VACUUM — 트랜잭션 안에서 돌 수 없다'),
    (re.compile(r'\b(set|reset)\s+(local\s+|session\s+)?(role|session\s+authorization)\b', re.I), '역할 바꾸기 — 검사가 쓰는 자리다'),
    (re.compile(r'\bzipfit\.check\b|\bzipfit_ops\.schema_migrations\b', re.I), '적용 기록·검사 자리를 직접 건드림'),
]
# 🔵 2026-10-17(우편함 「코드·운영 — DB 반영 뒤 공개 REST 자동 확인 …」 1) — 역할·DB 단위 설정을 바꾸는 꼴은 ⚠️(실패 아님).
#    PostgREST 는 요청마다 역할 설정을 다시 거는데(값을 소문자로 — 「4MB」→「4mb」→ 22023) 이 체크·apply 는 관리 API 로 돌아 그 길을 타지 않는다.
#    2026-10-17 `alter role anon … set work_mem = '4MB'` 가 check·apply 초록인 채 공개 REST 를 2분 동안 전부 400 으로 만들었다(2026-10-17_08 → _09).
#    그래서 apply 끝의 공개 REST 확인(rest_probe)이 잡는다 — 여기서는 표시만 한다.
ROLE_SETTING_WARN = [
    (re.compile(r'\balter\s+(role|user|group)\b', re.I), 'ALTER ROLE/USER'),
    (re.compile(r'\balter\s+database\b[^;]*\b(set|reset)\b', re.I), 'ALTER DATABASE … SET'),
    (re.compile(r'\bpg_db_role_setting\b', re.I), 'pg_db_role_setting'),
]
# 🔵 2026-12-01(우편함 「코드·운영 — 마흔둘째」 1) — 표 다시 쓰기 DDL 은 ⚠️(실패 아님 · 역할 설정 ⚠️ 와 같은 자리).
#    표를 통째로 다시 쓰는 ALTER 는 배타 잠금을 잡아 그동안 공개 읽기가 막힌다 — 2026-12-01 마흔한째 첫 판 `alter column title_dedup_key set expression`
#    이 되돌리기 전용 check 실행 24.6초 동안 공개 목록 RPC 를 500 으로 만들었다(apply 때는 사용자에게 같은 일). 생성 칸 다시 계산은 바뀌는 행만 UPDATE(README).
#    휘발성 DEFAULT 는 글로 다 가를 수 없어 흔한 함수(now · random · uuid · clock_timestamp · nextval)만 본다. 아직 적용 안 된 파일에만 뜬다(pending).
TABLE_REWRITE_WARN = [
    (re.compile(r'\balter\s+column\s+[^;]*?\bset\s+expression\b', re.I), 'ALTER COLUMN … SET EXPRESSION(생성 칸 다시 계산)'),
    (re.compile(r'\balter\s+column\s+[^;]*?\b(set\s+data\s+)?type\b', re.I), 'ALTER COLUMN … TYPE'),
    (re.compile(r'\badd\s+column\b[^;]*?\bgenerated\s+always\s+as\b[^;]*?\bstored\b', re.I), 'ADD COLUMN … GENERATED … STORED'),
    (re.compile(r'\badd\s+column\b[^;]*?\bdefault\b[^;]*?\b(now|random|gen_random_uuid|uuid_generate_v4|clock_timestamp|statement_timestamp|timeofday|nextval)\s*\(', re.I), 'ADD COLUMN … DEFAULT 휘발성 함수'),
    (re.compile(r'\balter\s+table\b[^;]*?\bset\s+(logged|unlogged|tablespace|access\s+method|without\s+oids)\b', re.I), 'ALTER TABLE … SET LOGGED/UNLOGGED/TABLESPACE/ACCESS METHOD'),
    (re.compile(r'\bcluster\b\s+[a-z_"]', re.I), 'CLUSTER'),
]
# 🔵 2026-10-07(Z-2 9) — 함수 이름 키: public 은 이름 그대로 · zipfit_ops 는 「zipfit_ops.이름」(사본 supabase/rpc/zipfit_ops/<이름>.sql).
TOUCH_RE = re.compile(r'(?<!execute\s)\b(?:function|procedure)\s+(?:if\s+exists\s+)?(?:(public|zipfit_ops)\.)?"?([a-z_][a-z0-9_]*)"?\s*\(', re.I)
DIRECTIVE_FN_RE = re.compile(r'^--\s*zipfit:function\s+(?:public\.)?((?:zipfit_ops\.)?[a-z_][a-z0-9_]*\([^)]*\))\s+acl=(\{[^}]*\}|null)\s+secdef=(true|false)\s*$', re.I | re.M)
DIRECTIVE_DROP_RE = re.compile(r'^--\s*zipfit:dropped\s+(?:public\.)?((?:zipfit_ops\.)?[a-z_][a-z0-9_]*\([^)]*\))\s*$', re.I | re.M)
QNAME_SQL = "case when ns.nspname = 'public' then p.proname else ns.nspname || '.' || p.proname end"   # 위 키와 같은 꼴
DIRECTIVE_ANON_RE = re.compile(r'^--\s*zipfit:anon\s+(.+?)\s*$', re.I | re.M)


def code_only(sql):
    s = DOLLAR_RE.sub(' ', sql)
    s = BLOCK_COMMENT_RE.sub(' ', s)
    s = LINE_COMMENT_RE.sub(' ', s)
    return STRING_RE.sub("''", s)


def parse(path):
    name = os.path.basename(path)
    raw = open(path, encoding='utf-8').read()
    errs = []
    if not FILE_RE.match(name):
        errs.append(f'파일 이름이 규칙(YYYY-MM-DD_NN_소문자_이름.sql) 밖이다: {name}')
    code = code_only(raw)
    for rx, why in FORBIDDEN:
        if rx.search(code):
            errs.append(f'{name}: {why}')
    if not code.strip().rstrip().endswith(';'):
        errs.append(f'{name}: 마지막 문장이 ; 로 끝나지 않는다')
    touched = sorted({(m.group(1).lower() + '.' if (m.group(1) or '').lower() == 'zipfit_ops' else '') + m.group(2).lower() for m in TOUCH_RE.finditer(code)})
    fns = {}
    for sig, acl, sd in DIRECTIVE_FN_RE.findall(raw):
        sig = re.sub(r'\s+', '', sig).lower()
        fns[sig] = {'acl': None if acl.lower() == 'null' else acl, 'secdef': sd.lower() == 'true'}
    dropped = {re.sub(r'\s+', '', s).lower() for s in DIRECTIVE_DROP_RE.findall(raw)}
    declared = {s.split('(')[0] for s in list(fns) + list(dropped)}
    # 🔵 2026-10-07 — 선언 없는 함수 손대기는 **아직 적용 안 된 파일**에서만 위반이다(split_pending 뒤 pending_errors 가 더한다).
    #   적용된 파일은 고칠 수 없다(sha256) — zipfit_ops 를 키로 세기 전에 적용된 2026-10-07_03 이 선언 없이 zipfit_ops 함수를 만들었다.
    undeclared = [f'{name}: 함수 {t} 를 건드리는데 머리에 「-- zipfit:function {t}(인자) acl={{…}} secdef=true|false」 선언이 없다'
                  for t in touched if t not in declared]
    anon = DIRECTIVE_ANON_RE.findall(raw)
    warns = [f'{name}: {what} — 역할·DB 설정은 PostgREST 가 요청마다 다시 걸어 이 체크(관리 API)로 재지 못한다 · 적용 뒤 공개 REST 확인이 잡는다'
             f' · 값은 단위 없는 수로(예 work_mem = 4096)'
             for rx, what in ROLE_SETTING_WARN if rx.search(code)]
    warns += [f'{name}: {what} — 표를 통째로 다시 쓰며 배타 잠금(그동안 공개 읽기 막힘 · 2026-12-01 공개 목록 500 24.6초) · 생성 칸이면 바뀌는 행만 UPDATE(supabase/migrations/README.md)'
              for rx, what in TABLE_REWRITE_WARN if rx.search(code)]
    return {'name': name, 'path': path, 'sql': raw, 'sha256': hashlib.sha256(raw.encode('utf-8')).hexdigest(),
            'touched': touched, 'functions': fns, 'dropped': sorted(dropped), 'anon': anon, 'errors': errs, 'undeclared': undeclared,
            'warnings': warns}


def pending_errors(pending):
    return [e for f in pending for e in f['undeclared']]


def rpc_path(fname):
    if fname.startswith('zipfit_ops.'):
        return os.path.join(RPC_DIR, 'zipfit_ops', fname.split('.', 1)[1] + '.sql')
    return os.path.join(RPC_DIR, fname + '.sql')


def rpc_md5(fname):
    p = rpc_path(fname)
    if not os.path.exists(p):
        return None
    s = open(p, encoding='utf-8').read()
    return {hashlib.md5(s.encode('utf-8')).hexdigest(), hashlib.md5(s.rstrip('\n').encode('utf-8')).hexdigest()}


def invariants_sql():
    q = open(INV_FILE, encoding='utf-8').read().strip()
    q = q.rstrip(';').strip()
    return q


def inv_base_count(inv):
    """적용 전 불변식 위반 수(기준값). → (수, 덧붙일 말)
    🔵 2026-10-13(0장 3 ② · to_regclass 가드) — 새 표와 그 표를 읽는 불변식을 한 PR 로 올리면, 적용 **전** 운영 DB 에는
    그 표가 없어 기준값 측정이 42P01(relation does not exist)로 죽었다. 그때는 기준값을 0 으로 둔다 — 적용 뒤(같은
    트랜잭션 안)에는 표가 있으므로 그 검사도 0 이어야 통과한다. 다른 오류는 종전대로 그대로 올린다."""
    try:
        return read(f'select count(*)::int as n from ({inv}) x')[0]['n'], ''
    except RuntimeError as e:
        if '42P01' not in str(e):
            raise
        return 0, f'적용 전 DB 에 없는 표를 읽어 기준값 0 으로 둠(42P01 · {str(e)[:160]})'


def changed_invariants():
    """이 PR 이 바꾼 supabase/invariants/*.sql — BASE_SHA(워크플로가 넘긴다)가 없으면 빈 목록."""
    base = os.environ.get('BASE_SHA', '')
    if not base:
        return []
    try:
        out = subprocess.run(['git', 'diff', '--name-only', f'{base}...HEAD', '--', 'supabase/invariants/'],
                             cwd=ROOT, capture_output=True, text=True, timeout=30).stdout
    except Exception:
        return []
    return [l for l in out.split() if l.endswith('.sql')]


# ───────────────────────── 지문·기록 ─────────────────────────
SNAPSHOT_SQL = r"""
with s as (select oid, nspname from pg_namespace where nspname in ('public','zipfit_ops'))
select md5(coalesce((select string_agg(x, E'\n' order by x) from (
  select 'N|'||s.nspname||'|'||coalesce(n.nspacl::text,'') x from s join pg_namespace n on n.oid=s.oid
  union all
  select 'F|'||s.nspname||'|'||p.oid::regprocedure::text||'|'||md5(pg_get_functiondef(p.oid))||'|'||coalesce(p.proacl::text,'')||'|'||p.prosecdef::text||'|'||coalesce(p.proconfig::text,'')||'|'||coalesce(obj_description(p.oid,'pg_proc'),'')
    from pg_proc p join s on s.oid=p.pronamespace where p.prokind in ('f','p')
  union all
  select 'R|'||s.nspname||'|'||c.relname||'|'||c.relkind::text||'|'||coalesce(c.relacl::text,'')||'|'||c.relrowsecurity::text||'|'||coalesce(obj_description(c.oid,'pg_class'),'')
    from pg_class c join s on s.oid=c.relnamespace
  union all
  select 'A|'||s.nspname||'|'||c.relname||'|'||a.attname||'|'||format_type(a.atttypid,a.atttypmod)||'|'||a.attnotnull::text||'|'||coalesce(pg_get_expr(d.adbin,d.adrelid),'')||'|'||coalesce(a.attacl::text,'')
    from pg_attribute a join pg_class c on c.oid=a.attrelid join s on s.oid=c.relnamespace
    left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
    where a.attnum>0 and not a.attisdropped
  union all
  select 'P|'||schemaname||'|'||tablename||'|'||policyname||'|'||permissive||'|'||roles::text||'|'||cmd||'|'||coalesce(qual,'')||'|'||coalesce(with_check,'')
    from pg_policies where schemaname in ('public','zipfit_ops')
  union all
  select 'T|'||s.nspname||'|'||t.tgname||'|'||pg_get_triggerdef(t.oid)
    from pg_trigger t join pg_class c on c.oid=t.tgrelid join s on s.oid=c.relnamespace where not t.tgisinternal
) z), '')) as fp
"""


def fingerprint():
    return read(SNAPSHOT_SQL)[0]['fp']


# 🔵 2026-12-09(우편함 「코드·운영 — 12-09 둘째 묶음」 1 · 백업 승인 회신 ⑦ 1 · zipfit-backup #54 꼴) — 사라질 이름을 PR 요약에 미리 찍는다.
#    zipfit-backup schema_guard(scripts/schema_objects.py)가 덤프에서 뽑는 이름과 같은 표기(종류 머리 + 이름)로 적용 전·후를 견준다:
#    POLICY `<스키마>.<표>.<정책>` · FUNCTION `<스키마>.<함수>`(인자 없이 — 겹이름 하나가 남으면 사라짐 아님) · TRIGGER `<이름>` ·
#    TABLE `<스키마>.<표>`(relkind r·p — 덤프의 CREATE TABLE) · COLUMN `<스키마>.<표>.<칸>`(표째 사라지면 칸은 따로 적지 않는다 — schema_guard 와 같다).
#    스키마 = public · zipfit_ops(덤프 둘). 🔴 찍기만 한다 — apply 동작·판정은 바뀌지 않는다(⚠️ · 실패 아님). 문자열을 그대로 backup.yml allow_removed 에 넣는다.
NAMES_SQL = r"""(select coalesce(array_agg(x order by x), '{}'::text[]) from (
  select 'POLICY ' || schemaname || '.' || tablename || '.' || policyname x from pg_policies where schemaname in ('public','zipfit_ops')
  union
  select 'FUNCTION ' || n.nspname || '.' || p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public','zipfit_ops') and p.prokind = 'f'
     and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
  union
  select 'TRIGGER ' || t.tgname from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace
   where n.nspname in ('public','zipfit_ops') and not t.tgisinternal
  union
  select 'TABLE ' || n.nspname || '.' || c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname in ('public','zipfit_ops') and c.relkind in ('r','p')
  union
  select 'COLUMN ' || n.nspname || '.' || c.relname || '.' || a.attname from pg_attribute a join pg_class c on c.oid = a.attrelid
    join pg_namespace n on n.oid = c.relnamespace
   where n.nspname in ('public','zipfit_ops') and c.relkind in ('r','p') and a.attnum > 0 and not a.attisdropped
) z)"""


def prune_columns(gone):
    """사라진 이름 → schema_guard 가 「사라짐」으로 적을 이름(표가 통째로 사라지면 그 칸은 따로 적지 않는다)."""
    tables = {g[len('TABLE '):] for g in gone if g.startswith('TABLE ')}
    return sorted(g for g in gone if not (g.startswith('COLUMN ') and g[len('COLUMN '):].rsplit('.', 1)[0] in tables))


def removed_lines(res):
    """check 결과의 names_net · names_steps → PR 요약 줄. 사라지는 이름이 없으면 줄 0."""
    if 'names_net' not in res:
        return []
    net = prune_columns(res['names_net'])
    per = [(stp['file'], prune_columns(stp['gone'])) for stp in res.get('names_steps') or [] if stp['gone']]
    out = []
    if net:
        out.append(f'- ⚠️ **병합하면 백업 스키마 대조(zipfit-backup schema_guard)가 사라짐으로 잡을 이름 {len(net)}** — 병합한 날(UTC) 18:00 정기 백업 전에 '
                   'zipfit-backup Actions *Supabase Backup* → *Run workflow* 의 `allow_removed` 에 아래 한 줄을 그대로 넣어 승인 실행(안 하면 그날 백업이 실패한다 — #54):')
        out += ['', '```', ', '.join(net), '```']
    for name, g in per:
        if [x for x in g if x not in net]:
            out.append(f'- ℹ️ `{name}` 이 걷는 이름 {len(g)}(뒤 파일이 되살려 전체로는 사라지지 않는 것 포함): ' + ', '.join(f'`{x}`' for x in g))
        elif len(per) > 1:
            out.append(f'- ℹ️ `{name}` 이 걷는 이름 {len(g)}')
    return out


# 적용 기록 자리 — 따로 파일을 두지 않고 check·apply 트랜잭션 맨 앞에서 매번 만든다(있으면 그대로).
# 🔴 public 밖(zipfit_ops)에 둔다 — zipfit-backup 의 덤프(--schema=public)·schema_guard 가 보지 않고, REST 로도 노출되지 않는다.
BOOTSTRAP_SQL = f"""create schema if not exists zipfit_ops;
revoke all on schema zipfit_ops from public, anon, authenticated;
create table if not exists {LEDGER} (
  filename text primary key,
  sha256 text not null,
  applied_at timestamptz not null default now(),
  git_commit text,
  run_url text
);
alter table {LEDGER} enable row level security;
revoke all on {LEDGER} from public, anon, authenticated;
"""


def ledger_safe():
    exists = read(f"select to_regclass('{LEDGER}') is not null as e")[0]['e']
    if not exists:
        return {}
    rows = read(f"select filename, sha256, applied_at from {LEDGER} order by filename")
    return {r['filename']: r for r in rows}


def functions_info(names):
    if not names:
        return {}
    arr = 'array[' + ','.join(lit(n) for n in names) + ']::text[]'
    rows = read(f"""select {QNAME_SQL} as name, p.oid::regprocedure::text as sig, md5(pg_get_functiondef(p.oid)) as md5,
        p.proacl::text as acl, p.prosecdef as secdef
      from pg_proc p join pg_namespace ns on ns.oid=p.pronamespace
      where ns.nspname in ('public','zipfit_ops') and {QNAME_SQL} = any({arr}) order by 2""")
    out = {}
    for r in rows:
        out.setdefault(r['name'], []).append(r)
    return out


# ───────────────────────── 대조 ─────────────────────────
def compare_functions(files, info):
    """info: {이름: [{sig, md5, acl, secdef, def?}]} — 파일 선언·rpc 사본과 대조해 (행 목록, 실패 수)를 돌려준다."""
    rows, fails = [], 0
    want = {}
    dropped = set()
    for f in files:
        want.update(f['functions'])
        dropped.update(f['dropped'])
    names = sorted({s.split('(')[0] for s in list(want) + list(dropped)})
    for n in names:
        got = info.get(n, [])
        rp = rpc_md5(n)
        if len(got) > 1:
            rows.append((n, '❌', f'같은 이름 함수가 {len(got)}개 — rpc/<이름>.sql 한 파일로 대조할 수 없다'))
            fails += 1
            continue
        if not got:
            sig_dropped = any(s.split('(')[0] == n for s in dropped)
            if sig_dropped and rp is None:
                rows.append((n, '✅', '지웠다 · rpc 사본도 없다'))
            else:
                rows.append((n, '❌', '함수가 없다' + (' — rpc 사본은 남아 있다(지웠으면 사본도 지운다)' if rp else '')))
                fails += 1
            continue
        g = got[0]
        sig = re.sub(r'\s+', '', g['sig']).lower().replace('public.', '')
        problems = []
        if rp is None:
            problems.append(f'{os.path.relpath(rpc_path(n), ROOT)} 이 없다(새 함수면 적용 뒤 정의를 사본으로 둔다)')
        elif g['md5'] not in rp:
            problems.append(f'DB 정의 md5 {g["md5"][:8]}… ≠ rpc 사본')
        w = want.get(sig)
        if w is None:
            problems.append(f'선언된 인자 목록과 DB 시그니처 {g["sig"]} 가 다르다')
        else:
            if (w['acl'] or None) != (g['acl'] or None):
                problems.append(f'ACL {g["acl"]} ≠ 선언 {w["acl"]}')
            if w['secdef'] != g['secdef']:
                problems.append(f'SECURITY DEFINER {g["secdef"]} ≠ 선언 {w["secdef"]}')
        if problems:
            fails += 1
            rows.append((n, '❌', ' · '.join(problems)))
        else:
            rows.append((n, '✅', f'md5 {g["md5"][:8]}… = rpc 사본 · ACL·SECURITY DEFINER = 선언'))
    return rows, fails, names


# ───────────────────────── 결과 남기기 ─────────────────────────
def report(kind, title, ok, lines, data):
    md = f'## {title} — {"통과" if ok else "실패"}\n\n' + '\n'.join(lines) + '\n'
    result = dict(data, kind=kind, ok=ok, at=time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
                  run_url=(f"{os.environ['GITHUB_SERVER_URL']}/{os.environ['GITHUB_REPOSITORY']}/actions/runs/{os.environ['GITHUB_RUN_ID']}"
                           if os.environ.get('GITHUB_RUN_ID') else None),
                  failed=[] if ok else ['db-' + kind])
    for f in ('db-result.json', 'health-result.json'):
        json.dump(result, open(f, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
    for f in ('db-summary.md', 'health-summary.md'):
        open(f, 'w', encoding='utf-8').write(md)
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8').write(md)
    print(md)
    print('DB_RESULT_JSON=' + json.dumps({'kind': kind, 'ok': ok}, ensure_ascii=False))
    return 0 if ok else 1


def load_files():
    if not os.path.isdir(MIG_DIR):
        return []
    return [parse(os.path.join(MIG_DIR, n)) for n in sorted(os.listdir(MIG_DIR)) if n.endswith('.sql')]


def split_pending(files, led):
    pending, errs = [], []
    for f in files:
        rec = led.get(f['name'])
        if rec is None:
            pending.append(f)
        elif rec['sha256'] != f['sha256']:
            errs.append(f'{f["name"]}: 이미 적용된 파일이 바뀌었다(기록 sha256 {rec["sha256"][:12]}… ≠ 지금 {f["sha256"][:12]}…) — 적용된 파일은 고치지 말고 새 파일을 더한다')
    return pending, errs


# ───────────────────────── check ─────────────────────────
# 🔵 2026-12-14(우편함 「코드·운영 — V13 예외(run 672) + 💡 권한 점검 2건」 1(가) · 💡 4298aaa7e155813a96e4) — 표 다시 쓰기를 글 꼴(TABLE_REWRITE_WARN)이
#    아니라 **실측**으로도 본다. 되돌리기 전용 트랜잭션 안에서 적용 전·후 pg_class.relfilenode 를 견주면, 표를 통째로 다시 쓴 ALTER(TYPE · SET EXPRESSION ·
#    휘발성 DEFAULT · SET LOGGED …)와 TRUNCATE·CLUSTER 가 글 꼴과 상관없이 잡힌다(정규식이 모르는 꼴 · 함수 안 동적 SQL 포함). 적용 전에 없던 표(새로 만든 표)는 뺀다.
#    판정은 글 꼴 ⚠️ 와 같은 자리 — ⚠️(실패 아님): 배타 잠금 동안 공개 읽기가 막히는 것이 위험이지 다시 쓰기 자체가 틀린 것은 아니다.
RELFILE_SQL = r"""(select coalesce(jsonb_object_agg(n.nspname || '.' || c.relname,
    jsonb_build_object('f', c.relfilenode::text, 'b', pg_total_relation_size(c.oid))), '{}'::jsonb)
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname in ('public','zipfit_ops') and c.relkind in ('r','m'))"""
REWRITTEN_SQL = r"""(select coalesce(jsonb_agg(jsonb_build_object('rel', b.key, 'bytes', (b.value->>'b')::bigint) order by b.key), '[]'::jsonb)
  from jsonb_each(coalesce(nullif(current_setting('zipfit.relfile_before', true), ''), '{}')::jsonb) b
  join (select n.nspname || '.' || c.relname as rel, c.relfilenode::text as f
          from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname in ('public','zipfit_ops') and c.relkind in ('r','m')) a on a.rel = b.key
 where a.f <> b.value->>'f')"""


def rewrite_lines(res, pending):
    """check 결과의 실측 다시 쓰기 목록 → 요약 줄(⚠️ · 실패 아님)."""
    rw = res.get('rewritten')
    if rw is None:
        return []
    if not rw:
        return ['- ✅ 실측 표 다시 쓰기 0 — 적용 전·후 relfilenode 같음(public · zipfit_ops 표·구체화 뷰)']
    text_warned = any('다시 쓰며' in w for f in pending for w in f['warnings'])
    mb = lambda b: f'{b / 1048576:.1f}MB' if b >= 1048576 else f'{b // 1024}KB'
    names = ', '.join(f'`{r["rel"]}`({mb(r["bytes"])})' for r in rw)
    tail = '' if text_warned else ' · 🔎 글 꼴 ⚠️ 없이 실측으로만 잡힘'
    return [f'- ⚠️ 실측 표 다시 쓰기 {len(rw)}표 — {names} · relfilenode 가 바뀜(ALTER 다시 쓰기·TRUNCATE·CLUSTER) · 그동안 배타 잠금으로 공개 읽기 막힘'
            f' — 크기가 크면 바뀌는 행만 UPDATE 하는 꼴로(supabase/migrations/README.md){tail}']


def build_check_sql(pending, inv_base):
    names = sorted({t for f in pending for t in f['touched']} | {s.split('(')[0] for f in pending for s in list(f['functions']) + f['dropped']})
    arr = 'array[' + ','.join(lit(n) for n in names) + ']::text[]'
    inv = invariants_sql()
    parts = []
    parts.append(BOOTSTRAP_SQL)
    parts.append(f"DO $zz_nm0$ begin perform set_config('zipfit.names_before', ({NAMES_SQL})::text, true); end $zz_nm0$;\n")
    parts.append(f"DO $zz_rf0$ begin perform set_config('zipfit.relfile_before', ({RELFILE_SQL})::text, true); end $zz_rf0$;\n")
    anon_all = [q for f in pending for q in f['anon']]
    if anon_all:
        # 적용 **전** — 파일이 새로 만드는 함수·표를 부르는 질의는 전에는 돌지 못한다(오류를 남기고 비율을 재지 않는다).
        parts.append("set local role anon;\nset local statement_timeout = '3s';\n")
        for i, q in enumerate(anon_all):
            parts.append(anon_probe_sql(q, i, 'before'))
        parts.append('reset statement_timeout;\nreset role;\n')
    # 🔵 2026-11-12(우편함 「코드·운영 — …21026 마감 원인·고침 + 커트라인 공급 이력 …」 2 · #982 꼴) — apply 는 파일마다 한 트랜잭션으로
    #    「그 파일 적용 직전 위반 수」를 기준으로 불변식 가드를 건다. check 가 파일을 다 넣은 뒤 한 번만 세면, 끝에서는 맞아도 중간 파일에서
    #    위반이 늘어 apply 가 멈추는 꼴(#981 두 파일 순서 → #982 · #984 로 순서 바꿈)을 못 잡았다. 파일이 둘 이상이면 파일마다
    #    적용 직후 위반 수를 zipfit.inv_steps 에 남기고, cmd_check 가 apply 와 같은 순서(이름 순)·같은 기준(직전 값)으로 견준다.
    multi = len(pending) > 1
    for f in pending:
        parts.append(f'-- ▼ {f["name"]}\n{f["sql"].rstrip()}\n')
        parts.append(f"""DO $zz_nm$ declare prev text[] := coalesce(nullif(current_setting('zipfit.names_prev', true), ''), current_setting('zipfit.names_before'))::text[];
  cur text[] := {NAMES_SQL};
begin
  perform set_config('zipfit.names_steps', (coalesce(nullif(current_setting('zipfit.names_steps', true), ''), '[]')::jsonb
    || jsonb_build_array(jsonb_build_object('file', {lit(f['name'])}, 'gone', to_jsonb(array(select unnest(prev) except select unnest(cur) order by 1))))) ::text, true);
  perform set_config('zipfit.names_prev', cur::text, true);
end $zz_nm$;
""")
        if multi:
            parts.append(f"""DO {dq(f'''
declare n bigint; c jsonb := coalesce(nullif(current_setting('zipfit.inv_steps', true), ''), '[]')::jsonb;
begin
  execute {dq('select count(*) from (' + inv + ') x', 'zz_inv')} into n;
  perform set_config('zipfit.inv_steps', (c || jsonb_build_array(jsonb_build_object('file', {lit(f['name'])}, 'n', n)))::text, true);
exception when others then
  -- apply 라면 이 파일의 가드가 이 오류로 롤백된다(#982 = 42P01). check 는 끝까지 돌려 결과를 모은다.
  perform set_config('zipfit.inv_steps', (c || jsonb_build_array(jsonb_build_object('file', {lit(f['name'])}, 'err', SQLSTATE || ' ' || SQLERRM)))::text, true);
end
''', 'zz_st')};
""")
    parts.append(f"""
DO {dq(f'''
declare n bigint; smp jsonb; fns jsonb;
begin
  execute {dq('select count(*) from (' + inv + ') x', 'zz_inv')} into n;
  execute {dq('select coalesce(jsonb_agg(to_jsonb(y)), ' + "'[]'::jsonb" + ') from (select * from (' + inv + ') x limit 3) y', 'zz_inv2')} into smp;
  select coalesce(jsonb_agg(jsonb_build_object('name',{QNAME_SQL},'sig',p.oid::regprocedure::text,'md5',md5(pg_get_functiondef(p.oid)),
           'acl',p.proacl::text,'secdef',p.prosecdef) order by p.oid::regprocedure::text),'[]'::jsonb)
    into fns
    from pg_proc p join pg_namespace ns on ns.oid=p.pronamespace
   where ns.nspname in ('public','zipfit_ops') and {QNAME_SQL} = any({arr});
  perform set_config('zipfit.check', jsonb_build_object('invariants', n, 'invariants_before', {inv_base}, 'invariants_sample', smp, 'functions', fns)::text, true);
end
''', 'zz_pg')};
""")
    if anon_all:
        # 적용 **뒤** — 종전처럼 오류·3초 초과는 요청 전체를 실패시킨다(결과 표식 없음 → ❌).
        parts.append("set local role anon;\nset local statement_timeout = '3s';\n")
        for i, q in enumerate(anon_all):
            parts.append(anon_probe_sql(q, i, 'after'))
        parts.append('reset statement_timeout;\nreset role;\n')
    parts.append(f"""DO $zz_end$ begin raise exception '{CHECK_TAG} %', (current_setting('zipfit.check')::jsonb
  || jsonb_build_object('rewritten', {REWRITTEN_SQL},
                        'inv_steps', coalesce(nullif(current_setting('zipfit.inv_steps', true), ''), '[]')::jsonb,
                        'anon_before', coalesce(nullif(current_setting('zipfit.anon_before', true), ''), '{{}}')::jsonb,
                        'anon_after', coalesce(nullif(current_setting('zipfit.anon_after', true), ''), '{{}}')::jsonb,
                        'names_net', to_jsonb(array(select unnest(current_setting('zipfit.names_before')::text[])
                                                    except select unnest(coalesce(nullif(current_setting('zipfit.names_prev', true), ''), current_setting('zipfit.names_before'))::text[]) order by 1)),
                        'names_steps', coalesce(nullif(current_setting('zipfit.names_steps', true), ''), '[]')::jsonb))::text; end $zz_end$;
""")
    return '\n'.join(parts), names, anon_all


def anon_probe_sql(q, i, phase):
    """anon 질의 i 를 phase(before|after)에서 ANON_RUNS 번 재고(한 번 = DO 한 문장 — statement_timeout 3s 가 한 번마다 걸린다)
    최상위 노드를 EXPLAIN(실행 안 함)으로 한 번 읽어 GUC zipfit.anon_<phase> 의 {i: {runs, rows, node, err}} 에 모은다.
    before 는 오류를 삼켜 err 로 남긴다(새 함수를 부르는 질의) — after 는 삼키지 않는다(종전 판정 그대로)."""
    g = 'zipfit.anon_' + phase
    k = str(i)
    swallow = phase == 'before'
    out = []
    for r in range(ANON_RUNS):
        tag = f'zz_{phase[0]}{i}_{r}'
        body = f'''
declare t0 timestamptz := clock_timestamp(); n bigint; c jsonb := coalesce(nullif(current_setting({lit(g)}, true), ''), '{{}}')::jsonb; e jsonb;
begin
  e := coalesce(c->{lit(k)}, jsonb_build_object('runs', '[]'::jsonb));
  if e ? 'err' then return; end if;
  execute {dq('select count(*) from (' + q + ') x', tag + 'q')} into n;
  e := jsonb_set(e, '{{runs}}', (e->'runs') || to_jsonb(round(extract(epoch from clock_timestamp()-t0)*1000)));
  e := e || jsonb_build_object('rows', n);
  perform set_config({lit(g)}, jsonb_set(c, array[{lit(k)}], e)::text, true);''' + (f'''
exception when others then
  perform set_config({lit(g)}, jsonb_set(c, array[{lit(k)}], jsonb_build_object('err', SQLERRM))::text, true);''' if swallow else '') + '''
end
'''
        out.append(f'DO {dq(body, tag)};\n')
    tag = f'zz_{phase[0]}{i}_x'
    body = f'''
declare p jsonb; c jsonb := coalesce(nullif(current_setting({lit(g)}, true), ''), '{{}}')::jsonb;
begin
  if c->{lit(k)} ? 'err' then return; end if;
  execute {dq('explain (format json) ' + q, tag + 'q')} into p;
  perform set_config({lit(g)}, jsonb_set(c, array[{lit(k)}], (c->{lit(k)}) || jsonb_build_object('node', p->0->'Plan'->>'Node Type'))::text, true);''' + (f'''
exception when others then
  perform set_config({lit(g)}, jsonb_set(c, array[{lit(k)}], jsonb_build_object('err', SQLERRM))::text, true);''' if swallow else '') + '''
end
'''
    out.append(f'DO {dq(body, tag)};\n')
    return ''.join(out)


def median(xs):
    xs = sorted(xs)
    n = len(xs)
    return None if n == 0 else (xs[n // 2] if n % 2 else (xs[n // 2 - 1] + xs[n // 2]) / 2)


def cmd_check():
    files = load_files()
    lines, data = [], {'files': [f['name'] for f in files]}
    errs = [e for f in files for e in f['errors']]
    led = ledger_safe()
    pending, e2 = split_pending(files, led)
    errs += e2 + pending_errors(pending)
    data['pending'] = [f['name'] for f in pending]
    lines.append(f'- 변경 파일 {len(files)}개 · 적용 기록 {len(led)}개 · **이번에 적용될 것 {len(pending)}개**: ' + (', '.join(f'`{f["name"]}`' for f in pending) or '없음'))
    data['warnings'] = [w for f in pending for w in f['warnings']]
    lines += [f'- ⚠️ {w}' for w in data['warnings']]
    if errs:
        lines += ['', '### 파일 규칙 위반', *[f'- ❌ {e}' for e in errs]]
        return report('check', 'DB 변경 PR 체크', False, lines, data)
    if not pending:
        # 🔵 2026-10-13(0장 3 ①) — 불변식 파일만 바꾼 PR 도 현행 불변식을 읽기 전용으로 한 번 돌린다.
        #    종전에는 「적용할 파일이 없다」로 통과해, 깨진 불변식 파일(42601 등)이 병합 뒤 다음 DB 회차에서야 드러났다.
        #    판정: SQL 이 끝까지 돌고 위반 0 이어야 초록(운영 위반 0 이 현행 규칙 — 새 검사가 이미 위반을 찾으면 데이터부터 본다).
        inv_changed = changed_invariants()
        if inv_changed:
            data['invariants_changed'] = inv_changed
            st, txt = query(f'select count(*)::int as n from ({invariants_sql()}) x', read_only=True)
            if st not in (200, 201):
                lines.append(f'- ❌ 불변식 {INV_NAME} 이 돌지 못했다(HTTP {st}) — 바뀐 파일 {", ".join(inv_changed)}: `{redact_db_error(txt)[:400]}`')
                return report('check', 'DB 변경 PR 체크', False, lines, data)
            n = json.loads(txt)[0]['n']
            data['invariants'] = n
            lines.append(f'- {"✅" if n == 0 else "❌"} 불변식 {INV_NAME} 읽기 전용 실행 — 위반 {n}(바뀐 파일 {", ".join(inv_changed)})')
            return report('check', 'DB 변경 PR 체크', n == 0, lines, data)
        lines.append('- 적용할 파일이 없다 — 통과')
        return report('check', 'DB 변경 PR 체크', True, lines, data)
    inv_base, inv_note = inv_base_count(invariants_sql())
    if inv_note:
        lines.append(f'- ℹ️ {inv_note}')
    fp0 = fingerprint()
    sql, names, anon_all = build_check_sql(pending, inv_base)
    t0 = time.time()
    st, txt = query(sql)
    ms = int((time.time() - t0) * 1000)
    fp1 = fingerprint()
    data.update(fingerprint_before=fp0, fingerprint_after=fp1, http=st, elapsed_ms=ms)
    ok = True
    lines.append(f'- 되돌리기 전용 실행: HTTP {st} · {ms}ms')
    try:
        msg = json.loads(txt).get('message', '')
    except (ValueError, AttributeError):
        msg = txt
    m = re.search(CHECK_TAG + r' (\{[^\n]*\})', msg)
    if st != 400 or not m:
        lines.append(f'- ❌ 적용 SQL이 끝까지 돌지 못했다(결과 표식 없음): `{redact_db_error(txt)[:500]}`')
        ok = False
        res = None
    else:
        res = json.loads(m.group(1))
        rl = removed_lines(res)
        data['removed_names'] = prune_columns(res.pop('names_net', []))
        res.pop('names_steps', None)
        lines += rl
        lines += rewrite_lines(res, pending)
    if fp0 != fp1:
        lines.append(f'- ❌ **운영 DB 지문이 바뀌었다** {fp0[:12]}… → {fp1[:12]}… — 되돌리기 전용이 아니었다. 즉시 확인할 것')
        ok = False
    else:
        lines.append(f'- ✅ 운영 DB 지문 전후 같음 `{fp0[:12]}…` — 체크가 DB를 바꾸지 않았다')
    if res is not None:
        data['check'] = res
        inv_n, inv_b = res['invariants'], res['invariants_before']
        if inv_n > inv_b:
            ok = False
            lines.append(f'- ❌ 불변식 {INV_NAME} 위반 {inv_b} → {inv_n}: `{json.dumps(res["invariants_sample"], ensure_ascii=False)[:400]}`')
        else:
            lines.append(f'- ✅ 불변식 {INV_NAME} 위반 {inv_b} → {inv_n}')
        steps = res.get('inv_steps') or []
        if steps:
            prev, bad = inv_b, []
            for stp in steps:
                if 'err' in stp:
                    bad.append(f'`{stp["file"]}` 불변식이 돌지 못함({redact_db_error(stp["err"])[:160]})')
                    continue
                if stp['n'] > prev:
                    bad.append(f'`{stp["file"]}` {prev} → {stp["n"]}')
                prev = stp['n']
            seq = ' → '.join([str(inv_b)] + [str(x.get('n', '오류')) for x in steps])
            if bad:
                ok = False
                lines.append(f'- ❌ 파일마다(apply 순서) 불변식 {INV_NAME}: {seq} — 늘어난 파일 {", ".join(bad)} · apply 는 그 파일에서 멈춘다(파일 순서·이름을 고친다)')
            else:
                lines.append(f'- ✅ 파일마다(apply 순서) 불변식 {INV_NAME}: {seq}')
        res['anon'] = []
        for i, q in enumerate(anon_all):
            b = (res.get('anon_before') or {}).get(str(i)) or {}
            a = (res.get('anon_after') or {}).get(str(i)) or {}
            am, bm = median(a.get('runs', [])), (None if 'err' in b else median(b.get('runs', [])))
            ratio = (am / bm) if (am is not None and bm) else None
            slow = ratio is not None and ratio > ANON_RATIO_FAIL and am - bm >= ANON_DELTA_MIN_MS
            good = am is not None and am < ANON_LIMIT_MS and not slow
            ok = ok and good
            res['anon'].append({'query': q, 'rows': a.get('rows'), 'ms': am, 'runs': a.get('runs'), 'node': a.get('node'),
                                'before_ms': bm, 'before_runs': b.get('runs'), 'before_node': b.get('node'), 'before_err': b.get('err'),
                                'ratio': None if ratio is None else round(ratio, 2), 'slow': slow})
            runs = lambda xs: '·'.join(str(int(x)) for x in (xs or []))
            after = f'후 {int(am)}ms({runs(a.get("runs"))}) · {a.get("node")}' if am is not None else '후 — 못 잼'
            if bm is None:
                speed = f'{after} · 전 — 못 잼({str(b.get("err", "기록 없음"))[:120]})'
            else:
                speed = f'전 {int(bm)}ms({runs(b.get("runs"))}) · {b.get("node")} → {after} · **{"비율 못 셈(전 0ms)" if ratio is None else f"{ratio:.2f}배"}**'
            lines.append(f'- {"✅" if good else "❌"} anon 역할 {speed} · {a.get("rows")}행 — `{q[:160]}`'
                         f' (한도 {ANON_LIMIT_MS}ms · 실패 = {ANON_RATIO_FAIL}배 넘음 ∧ {ANON_DELTA_MIN_MS}ms 넘게 늘어남 · 중앙값 {ANON_RUNS}회)')
            if b.get('node') and a.get('node') == 'Function Scan' and b.get('node') != 'Function Scan':
                lines.append(f'  - ⚠️ 최상위 노드가 `{b.get("node")}` → `Function Scan` — SQL 함수가 인라인되지 않게 됐다(SET 절 · STRICT · SECURITY DEFINER 등). 속도 비율을 함께 본다')
        if not anon_all:
            lines.append('- ℹ️ anon 확인 줄(`-- zipfit:anon …`) 없음 — 화면이 부르는 함수를 바꿨다면 더한다')
        info = {}
        for r in res['functions']:
            info.setdefault(r['name'], []).append(r)
        rows, fails, _ = compare_functions(pending, info)
        if rows:
            lines += ['', '| 함수 | | 적용 뒤 모습(되돌리기 전용 트랜잭션 안) |', '|---|---|---|', *[f'| `{a}` | {b} | {c} |' for a, b, c in rows]]
        if fails:
            ok = False
    return report('check', 'DB 변경 PR 체크', ok, lines, data)


# ───────────────────────── apply 뒤 공개 REST 확인 ─────────────────────────
# 🔵 2026-10-17(우편함 「코드·운영 — DB 반영 뒤 공개 REST 자동 확인 …」 1 · CLAUDE.md 원칙 29 「적용 뒤에는 공개 REST(anon 키)로 200과 행 수」를 장치로).
#    관리 API 는 PostgREST 를 거치지 않아, PostgREST 가 요청마다 거는 것(역할 설정 등)이 깨져도 apply 가 초록이다(2026-10-17_08 사고).
#    apply 가 끝나면 화면과 같은 길(anon 키 · 공개 REST)로 목록 RPC 를 한 번 부른다 — 200 ∧ 행 수 > 0 이 아니면 실패 → db-apply 이슈.
#    잠깐 끊김(목록 함수 3초 한도 500 등)으로 이슈가 열리지 않게 REST_PROBE_WAIT_S 쉬고 최대 REST_PROBE_TRIES 번 — 한 번이라도 통과면 통과.
#    🔴 anon 키는 공개 키다(index.html · .github/health/lib.mjs 에 이미 있음) — 서비스 키는 쓰지 않는다.
SUPABASE_URL = f'https://{PROJECT_REF}.supabase.co'
# 🔵 2026-11-19(우편함 「코드·운영 — 10장」 ②) — 공개 anon 키는 supabase/public-anon-key.txt 한 곳에서 읽는다.
def _anon_key(root):
    v = open(os.path.join(root, 'supabase', 'public-anon-key.txt'), encoding='utf-8').read().strip()
    if not re.fullmatch(r'[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+', v):
        raise SystemExit('supabase/public-anon-key.txt 꼴이 아니다')
    return v
ANON_KEY = _anon_key(ROOT)
REST_PROBE_PATH = '/rest/v1/rpc/get_announcements_deduped'
REST_PROBE_TRIES = 3
REST_PROBE_WAIT_S = 5


def rest_probe():
    last = {}
    for i in range(REST_PROBE_TRIES):
        time.sleep(REST_PROBE_WAIT_S)
        req = urllib.request.Request(SUPABASE_URL + REST_PROBE_PATH, data=b'{}', method='POST',
                                     headers={'apikey': ANON_KEY, 'Authorization': 'Bearer ' + ANON_KEY, 'Content-Type': 'application/json'})
        t0 = time.time()
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                st, body = r.status, r.read()
        except urllib.error.HTTPError as e:
            st, body = e.code, e.read()
        except urllib.error.URLError as e:
            st, body = None, str(e.reason).encode('utf-8')
        rows = None
        if st == 200:
            try:
                rows = len(json.loads(body))
            except ValueError:
                pass
        last = {'status': st, 'rows': rows, 'ms': int((time.time() - t0) * 1000), 'tries': i + 1,
                'error': None if st == 200 else body[:200].decode('utf-8', 'replace')}
        if st == 200 and rows:
            return dict(last, ok=True)
    return dict(last, ok=False)


def rest_probe_lines(data):
    r = rest_probe()
    data['rest_probe'] = r
    if r['ok']:
        return True, [f'- ✅ 적용 뒤 공개 REST(anon 키) `{REST_PROBE_PATH}` — HTTP {r["status"]} · {r["rows"]}행 · {r["ms"]}ms · {r["tries"]}번째']
    return False, [f'- ❌ **적용 뒤 공개 REST(anon 키) `{REST_PROBE_PATH}` 실패** — {r["tries"]}번 모두: HTTP {r["status"]} · 행 {r["rows"]} · `{r["error"]}`',
                   '  - 사용자 화면(비로그인 목록)이 깨졌을 수 있다. CLAUDE.md 원칙 32 「긴급 되돌리기」 — 전 상태로 되돌리고 같은 SQL을 PR로']


# ───────────────────────── apply ─────────────────────────
def cmd_apply():
    files = load_files()
    lines, data = [], {'files': [f['name'] for f in files], 'applied': [], 'skipped': []}
    errs = [e for f in files for e in f['errors']]
    led = ledger_safe()
    pending, e2 = split_pending(files, led)
    errs += e2 + pending_errors(pending)
    data['skipped'] = [n for n in led if n in {f['name'] for f in files}]
    lines.append(f'- 변경 파일 {len(files)}개 · 이미 적용 {len(data["skipped"])}개(건너뜀) · **적용할 것 {len(pending)}개**')
    if errs:
        lines += ['', '### 파일 규칙 위반 — 아무것도 적용하지 않았다', *[f'- ❌ {e}' for e in errs]]
        return report('apply', 'DB 변경 적용', False, lines, data)
    if not pending:
        lines.append('- 적용할 파일이 없다(같은 커밋 재실행이면 정상)')
        ok, more = rest_probe_lines(data)
        return report('apply', 'DB 변경 적용', ok, lines + more, data)
    commit = os.environ.get('GITHUB_SHA', '')
    run_url = (f"{os.environ.get('GITHUB_SERVER_URL')}/{os.environ.get('GITHUB_REPOSITORY')}/actions/runs/{os.environ.get('GITHUB_RUN_ID')}"
               if os.environ.get('GITHUB_RUN_ID') else '')
    inv = invariants_sql()
    ok = True
    for f in pending:
        inv_base, inv_note = inv_base_count(inv)
        if inv_note:
            lines.append(f'- ℹ️ `{f["name"]}` {inv_note}')
        fp0 = fingerprint()
        guard = f"""
DO {dq(f'''
declare n bigint; smp jsonb;
begin
  execute {dq('select count(*) from (' + inv + ') x', 'zz_inv')} into n;
  if n > {inv_base} then
    -- 🔵 2026-11-17(우편함 「코드·운영 — 운영 장치 넷 …」 4 · #1078) — check 쪽과 같은 꼴로 어느 검사·어느 행인지(앞 3행)를 메시지에 싣는다.
    execute {dq('select coalesce(jsonb_agg(to_jsonb(y)), ' + "'[]'::jsonb" + ') from (select * from (' + inv + ') x limit 3) y', 'zz_inv2')} into smp;
    raise exception 'ZIPFIT_APPLY_GUARD 불변식 {INV_NAME} 위반 % → % ZIPFIT_APPLY_SAMPLE %', {inv_base}, n, smp::text;
  end if;
end
''', 'zz_g')};
"""
        anon = ''
        if f['anon']:
            anon = "set local role anon;\nset local statement_timeout = '3s';\n" + ''.join(
                f"select count(*) from ({q}) zz_x;\n" for q in f['anon']) + 'reset statement_timeout;\nreset role;\n'
        sql = (f'{BOOTSTRAP_SQL}\n-- ▼ {f["name"]}\n{f["sql"].rstrip()}\n{guard}\n{anon}'
               f"insert into {LEDGER}(filename, sha256, git_commit, run_url) values ({lit(f['name'])}, {lit(f['sha256'])}, {lit(commit)}, {lit(run_url)})\n"
               f"returning filename, applied_at;\n")
        st, txt = query(sql)
        if st not in (200, 201):
            ok = False
            lines.append(f'- ❌ `{f["name"]}` 적용 실패(HTTP {st}) — 트랜잭션 전체가 롤백됐다: `{redact_db_error(apply_guard_head(txt))[:500]}`')
            smp = apply_guard_sample(txt)
            if smp is not None:
                # check 쪽(「불변식 … 위반 a → b: `표본`」)과 같은 꼴 — 어느 검사·어느 행인지를 이슈 본문에서 바로 본다.
                lines.append(f'- ❌ 불변식 {INV_NAME} 위반 표본(앞 3행): `{json.dumps(smp, ensure_ascii=False)[:400]}`')
            break
        fp1 = fingerprint()
        info = functions_info(sorted({s.split('(')[0] for s in list(f['functions']) + f['dropped']}))
        rows, fails, _ = compare_functions([f], info)
        data['applied'].append({'file': f['name'], 'fingerprint_before': fp0, 'fingerprint_after': fp1, 'rows': rows})
        lines.append(f'- ✅ `{f["name"]}` 적용 · 기록 `{LEDGER}` · 지문 {fp0[:12]}… → {fp1[:12]}…')
        if rows:
            lines += ['', f'| `{f["name"]}` 함수 | | 적용 뒤 DB(관리 API로 다시 읽음) |', '|---|---|---|', *[f'| `{a}` | {b} | {c} |' for a, b, c in rows], '']
        if fails:
            ok = False
            lines.append(f'- ❌ `{f["name"]}` 적용 뒤 대조 실패 — DB에는 이미 들어갔다. 되돌리기는 README 「긴급 되돌리기」')
            break
    # 적용이 중간에 멈췄어도(앞 파일은 이미 들어갔을 수 있다) 공개 REST 는 본다.
    rest_ok, more = rest_probe_lines(data)
    return report('apply', 'DB 변경 적용', ok and rest_ok, lines + more, data)


if __name__ == '__main__':
    mode = sys.argv[1] if len(sys.argv) > 1 else ''
    if mode == 'check':
        sys.exit(cmd_check())
    if mode == 'apply':
        sys.exit(cmd_apply())
    if mode == 'lint':
        fs = load_files()
        es = [e for f in fs for e in f['errors']]
        print(json.dumps([{k: f[k] for k in ('name', 'touched', 'functions', 'dropped', 'anon', 'errors', 'warnings')} for f in fs], ensure_ascii=False, indent=1))
        sys.exit(1 if es else 0)
    print(__doc__)
    sys.exit(2)
