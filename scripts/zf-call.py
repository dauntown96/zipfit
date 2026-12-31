#!/usr/bin/env python3
"""zf-call — 비밀값을 명령줄에 싣지 않는 조회 도구(관리 API SQL · Edge Function 호출).

2026-12-07 · 우편함 「코드·운영 — 비밀값을 명령줄에 싣지 않는 조회 도구 + CLAUDE.md 한 줄」 · 백로그 42b8aaa7e155810b97c4f45844ef0955.
계기: 2026-12-03 분석 5회차 — scratchpad 도구가 크론 비밀값(Vault cron_secret_v2)을 curl 명령줄 인자(-H 'x-cron-secret: …')로 넘겨
`ps` 출력에 한 번 찍혔다(다운님 같은 날 재발급).

지키는 것(시험: scripts/zf-call.test.py):
  · 비밀값은 프로세스 인자(argv)에 실리지 않는다 — 이 도구는 하위 프로세스(curl 등)를 띄우지 않고 파이썬 urllib 로 직접 부른다.
  · 비밀값은 환경 변수 ZF_CRON_SECRET · 표준 입력 첫 줄(--secret-stdin) · Vault(--secret-from-vault, 관리 API 로 읽어 메모리에만) 중 하나로만 받는다.
    명령줄 인자로 비밀을 받는 옵션은 없다.
  · 요청 헤더를 찍지 않는다 · 응답 몸·오류 문구에 비밀값이 섞여 있으면 「***」로 가린다 · set -x 류 추적 출력 없음.
  · 관리 API 인증은 프록시가 주입한다(토큰 0 · 헤더 0 — CLAUDE.md 컨테이너 메모).

쓰는 법:
  # 관리 API SQL(데이터 쓰기 경로와 같은 엔드포인트 · 파일을 UTF-8 그대로 JSON 에 싣는다 — jq -Rs 금지 규칙과 같은 뜻)
  python3 scripts/zf-call.py sql 경로.sql [--out 결과.json]
  #   재생산 불가 표의 행을 지우는데 의도된 감소 장부 줄이 없으면 끝에 ⚠️ 한 줄(알리기만 · 종료 코드 그대로)

  # Edge Function(기본 POST · x-cron-secret) — 비밀값은 Vault 에서 읽어 메모리에만
  python3 scripts/zf-call.py ef fetch-attachment --query 'mode=upload&announcement_id=…&url=…' --secret-from-vault [--out 응답.json]
  python3 scripts/zf-call.py ef fetch-attachment --query 'mode=fetch&url=…' --body-file 몸.json --secret-from-vault
  ZF_CRON_SECRET=… 은 쓰지 않는다(그 줄 자체가 명령줄에 남는다) — 이미 환경에 있는 값을 쓸 때만 환경 변수 길.

응답 몸은 --out 파일 또는 표준 출력으로, 상태 한 줄(「HTTP 200 · 1234B」)은 표준 오류로 낸다. HTTP 400 이상이면 종료 코드 1.
"""
import argparse
import json
import os
import re
import ssl
import sys
import urllib.error
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
MASK = '***'


def project_ref() -> str:
    env = os.environ.get('ZF_PROJECT_REF')
    if env:
        return env
    with open(os.path.join(HERE, '..', 'supabase', 'config.toml'), encoding='utf-8') as f:
        for line in f:
            if line.strip().startswith('project_id'):
                return line.split('=', 1)[1].strip().strip('"')
    raise SystemExit('project_id 를 supabase/config.toml 에서 못 찾음')


def ledger_gaps(sql: str, fn_sql: str) -> list:
    """지우는 줄은 있는데 의도된 감소 장부 줄이 없는 재생산 불가 표들(2026-12-31 · 우편함 「1231 코드·운영 8」 ②).
    표 목록은 운영 점검이 세는 것(irreplaceable_drop_record 사본의 v_tabs)을 읽는다 — 여기 옮겨 적지 않는다."""
    m = re.search(r"v_tabs text\[\] := array\[(.*?)\]", fn_sql, re.S)
    tabs = set(re.findall(r"'(\w+)'", m.group(1))) if m else set()
    if not tabs:
        raise ValueError('표 목록을 못 읽음')
    body = re.sub(r'^\s*--.*$', '', sql, flags=re.M)
    cut = set(re.findall(r'\b(?:delete\s+from|truncate)\s+(?:table\s+)?(?:only\s+)?(?:"?public"?\s*\.\s*)?"?(\w+)', body.lower()))
    led = [x for x in re.split(r'(?=insert\s+into\s+zipfit_ops\.intended_drops\b)', body, flags=re.I)[1:]]
    return sorted(x for x in cut & tabs if not any(f"'{x}'" in b for b in led))


def warn_ledger(sql: str):
    """알리기만 한다 — SQL 을 막거나 고치지 않는다. 되돌리기 전용 시험 때도 알려, 반영 전에 장부 줄을 넣게 한다."""
    try:
        with open(os.path.join(HERE, '..', 'supabase', 'rpc', 'zipfit_ops', 'irreplaceable_drop_record.sql'), encoding='utf-8') as f:
            gaps = ledger_gaps(sql, f.read())
    except (OSError, ValueError) as e:
        print(f'⚠️ 장부 확인을 못 함: {e}', file=sys.stderr)
        return
    if gaps:
        print(f'⚠️ 의도된 감소 장부 줄이 없음: {", ".join(gaps)} — 행 수가 줄면 다음 운영 점검(매시 25·55분)이 irreplaceable_drop 경고를 낸다. '
              '같은 트랜잭션에 insert into zipfit_ops.intended_drops (table_name, expected_drop, round) 한 줄을 넣는다(docs/intended-drops.md).', file=sys.stderr)


def ssl_ctx():
    for k in ('ZF_CA_FILE', 'SSL_CERT_FILE', 'REQUESTS_CA_BUNDLE'):
        p = os.environ.get(k)
        if p and os.path.exists(p):
            return ssl.create_default_context(cafile=p)
    p = '/root/.ccr/ca-bundle.crt'
    return ssl.create_default_context(cafile=p) if os.path.exists(p) else ssl.create_default_context()


class Redactor:
    def __init__(self):
        self.secrets = []

    def add(self, v):
        if v:
            self.secrets.append(v)

    def text(self, s: str) -> str:
        for v in self.secrets:
            s = s.replace(v, MASK)
        return s

    def data(self, b: bytes) -> bytes:
        for v in self.secrets:
            b = b.replace(v.encode('utf-8'), MASK.encode())
        return b


R = Redactor()


def request(url, method='GET', headers=None, body=None, timeout=120):
    """(status, body bytes) — 하위 프로세스 0. 오류 문구는 비밀을 가려 낸다."""
    req = urllib.request.Request(url, data=body, method=method, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=ssl_ctx()) as res:
            return res.status, res.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()
    except Exception as e:  # 연결 오류 — 클래스와 가린 문구만
        raise SystemExit(f'요청 실패: {type(e).__name__}: {R.text(str(e))[:300]}')


def mgmt_sql(query: str):
    base = os.environ.get('ZF_MGMT_BASE', 'https://api.supabase.com/v1')  # 시험용으로만 바꾼다
    url = f'{base}/projects/{project_ref()}/database/query'
    body = json.dumps({'query': query}, ensure_ascii=False).encode('utf-8')
    headers = {'Content-Type': 'application/json'}
    # 컨테이너는 프록시가 인증을 주입한다(토큰 0). Actions 처럼 프록시가 없는 곳은 환경 변수 SUPABASE_ACCESS_TOKEN(Actions Secret)을
    # 헤더로 싣는다 — .github/db/migrate.py query() 와 같은 꼴 · 값은 환경에서 메모리로만(명령줄 0) · 오류 문구에서 가린다.
    tok = os.environ.get('SUPABASE_ACCESS_TOKEN')
    if tok:
        R.add(tok)
        headers['Authorization'] = 'Bearer ' + tok
    return request(url, 'POST', headers, body)


def vault_secret(name: str) -> str:
    if not name.replace('_', '').isalnum():
        raise SystemExit('비밀 이름은 영숫자·밑줄만')
    st, b = mgmt_sql(f"select decrypted_secret as v from vault.decrypted_secrets where name = '{name}'")
    if st >= 300:
        raise SystemExit(f'Vault 읽기 실패: HTTP {st}')  # 몸은 찍지 않는다
    try:
        rows = json.loads(b)
        v = rows[0]['v'] if rows else None
    except Exception:
        v = None
    if not v:
        raise SystemExit(f'Vault 에 {name} 없음(또는 빈 값)')
    return v


def get_secret(a) -> str:
    if a.secret_stdin:
        v = sys.stdin.readline().rstrip('\r\n')
        if not v:
            raise SystemExit('표준 입력 첫 줄이 비었음')
        return v
    if a.secret_from_vault:
        return vault_secret(a.secret_name)
    v = os.environ.get('ZF_CRON_SECRET')
    if v:
        return v
    raise SystemExit('비밀값 출처 없음 — --secret-from-vault · --secret-stdin · 환경 변수 ZF_CRON_SECRET 중 하나')


def emit(status, body: bytes, out):
    body = R.data(body)
    if out:
        with open(out, 'wb') as f:
            f.write(body)
    else:
        sys.stdout.buffer.write(body)
        if body and not body.endswith(b'\n'):
            sys.stdout.buffer.write(b'\n')
        sys.stdout.flush()
    print(f'HTTP {status} · {len(body)}B' + (f' → {out}' if out else ''), file=sys.stderr)
    return 0 if status < 400 else 1


def main(argv=None):
    ap = argparse.ArgumentParser(description='비밀값을 명령줄에 싣지 않는 조회 도구')
    sub = ap.add_subparsers(dest='cmd', required=True)
    s = sub.add_parser('sql', help='관리 API SQL 파일 실행')
    s.add_argument('file')
    s.add_argument('--out')
    e = sub.add_parser('ef', help='Edge Function 호출(x-cron-secret)')
    e.add_argument('function')
    e.add_argument('--query', default='', help="쿼리 문자열(앞 ? 없이) — 비밀을 넣지 않는다")
    e.add_argument('--method', default='POST')
    e.add_argument('--body-file', help='요청 몸 파일(JSON 이면 Content-Type 자동)')
    e.add_argument('--out')
    e.add_argument('--base', help='함수 주소 앞부분(시험용 · 기본 https://<ref>.supabase.co/functions/v1)')
    e.add_argument('--header-name', default='x-cron-secret')
    e.add_argument('--secret-name', default='cron_secret_v2', help='Vault 비밀 이름(값이 아니라 이름)')
    g = e.add_mutually_exclusive_group()
    g.add_argument('--secret-from-vault', action='store_true')
    g.add_argument('--secret-stdin', action='store_true')
    e.add_argument('--timeout', type=int, default=150)
    a = ap.parse_args(argv)

    if a.cmd == 'sql':
        with open(a.file, encoding='utf-8') as f:
            sql = f.read()
        st, b = mgmt_sql(sql)
        rc = emit(st, b, a.out)
        warn_ledger(sql)
        return rc

    secret = get_secret(a)
    R.add(secret)
    if a.query and secret in urllib.parse.unquote(a.query):
        raise SystemExit('쿼리에 비밀값이 들어 있음 — 멈춤')
    base = (a.base or f'https://{project_ref()}.supabase.co/functions/v1').rstrip('/')
    url = f'{base}/{a.function}' + (f'?{a.query}' if a.query else '')
    headers = {a.header_name: secret}
    body = None
    if a.body_file:
        with open(a.body_file, 'rb') as f:
            body = f.read()
        if body.lstrip()[:1] in (b'{', b'['):
            headers['Content-Type'] = 'application/json'
    st, b = request(url, a.method.upper(), headers, body, a.timeout)
    return emit(st, b, a.out)


if __name__ == '__main__':
    sys.exit(main())
