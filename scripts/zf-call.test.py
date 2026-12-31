#!/usr/bin/env python3
"""zf-call.py 시험 — 가짜 비밀값이 ps(모든 프로세스 cmdline) · 표준 출력 · 표준 오류에 0회인지 본다.

python3 scripts/zf-call.test.py   (네트워크 0 · 127.0.0.1 시험 서버만)
"""
import http.server
import json
import os
import subprocess
import sys
import threading
import time

HERE = os.path.dirname(os.path.abspath(__file__))
TOOL = os.path.join(HERE, 'zf-call.py')
FAKE = 'FAKE-cron-secret-' + os.urandom(6).hex()
seen = {'header': 0, 'vault': 0}
ok = bad = 0


def t(name, cond):
    global ok, bad
    if cond:
        ok += 1
    else:
        bad += 1
        print('✗', name)


class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _send(self, code, body):
        b = body.encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Length', str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_POST(self):
        n = int(self.headers.get('Content-Length') or 0)
        raw = self.rfile.read(n) if n else b''
        if self.path.startswith('/v1/projects/'):  # 가짜 관리 API — Vault 읽기
            seen['vault'] += 1
            self._send(201, json.dumps([{'v': FAKE}]))
            return
        got = self.headers.get('x-cron-secret')
        if got == FAKE:
            seen['header'] += 1
        time.sleep(1.0)  # 그사이 ps 를 훑는다
        # 일부러 비밀을 몸에 되돌려 가림을 시험한다
        self._send(200 if got == FAKE else 401, json.dumps({'echo': got, 'path': self.path, 'body': raw.decode('utf-8', 'replace')}))


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H)
port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{port}'


def cmdlines():
    out = []
    for pid in os.listdir('/proc'):
        if pid.isdigit():
            try:
                with open(f'/proc/{pid}/cmdline', 'rb') as f:
                    out.append(f.read())
            except OSError:
                pass
    return b'\n'.join(out)


def run(args, env_extra=None, stdin=None):
    env = dict(os.environ, NO_PROXY='127.0.0.1,localhost', no_proxy='127.0.0.1,localhost',
               ZF_MGMT_BASE=f'{base}/v1', ZF_PROJECT_REF='testref')
    env.pop('ZF_CRON_SECRET', None)
    env.update(env_extra or {})
    p = subprocess.Popen([sys.executable, TOOL] + args, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                         stderr=subprocess.PIPE, env=env)
    if stdin is not None:
        p.stdin.write(stdin.encode())
    p.stdin.close()
    hits = 0
    while p.poll() is None:  # 도는 동안 ps 훑기
        hits += cmdlines().count(FAKE.encode())
        time.sleep(0.05)
    out, err = p.stdout.read(), p.stderr.read()
    return p.returncode, out, err, hits


def clean(name, r):
    rc, out, err, hits = r
    t(f'{name}: ps 0회', hits == 0)
    t(f'{name}: 표준 출력 0회', FAKE.encode() not in out)
    t(f'{name}: 표준 오류 0회', FAKE.encode() not in err)


body = os.path.join(HERE, '..', '.zf-call-test-body.json')
# 1) 표준 입력 길
h0 = seen['header']
r = run(['ef', 'fetch-attachment', '--base', base, '--query', 'mode=list&x=1', '--secret-stdin'], stdin=FAKE + '\n')
clean('표준 입력', r)
t('표준 입력: 헤더 도착 · 200 · 몸 가림', seen['header'] == h0 + 1 and r[0] == 0 and b'***' in r[1] and b'HTTP 200' in r[2])
# 2) 환경 변수 길 + 몸 파일
with open(body, 'w') as f:
    f.write('{"k": 1}')
try:
    h0 = seen['header']
    r = run(['ef', 'fetch-attachment', '--base', base, '--body-file', body], env_extra={'ZF_CRON_SECRET': FAKE})
    clean('환경 변수', r)
    t('환경 변수: 헤더 도착 · 몸 전달', seen['header'] == h0 + 1 and b'\\"k\\": 1' in r[1])
finally:
    os.remove(body)
# 3) Vault 길(가짜 관리 API)
h0, v0 = seen['header'], seen['vault']
r = run(['ef', 'fetch-attachment', '--base', base, '--secret-from-vault'])
clean('Vault', r)
t('Vault: 관리 API 1회 · 헤더 도착', seen['vault'] == v0 + 1 and seen['header'] == h0 + 1)
# 4) 비밀 없음 → 멈춤(요청 0)
h0 = seen['header']
r = run(['ef', 'fetch-attachment', '--base', base])
t('비밀 없음: 종료 · 요청 0', r[0] != 0 and seen['header'] == h0 and '출처 없음' in r[2].decode())
# 5) 쿼리에 비밀이 섞이면 멈춤(요청 0) — 이 시험만 인자에 가짜 값을 일부러 싣는다(ps 셈 밖)
h0 = seen['header']
r = run(['ef', 'fetch-attachment', '--base', base, '--query', 'k=' + FAKE, '--secret-stdin'], stdin=FAKE + '\n')
t('쿼리에 비밀: 멈춤 · 요청 0 · 출력 0', r[0] != 0 and seen['header'] == h0 and FAKE.encode() not in r[1] + r[2])
# 훑기 자체가 잡는지(대조군) — 인자에 실은 이 실행은 ps 에서 보여야 한다
r2 = run(['ef', 'fetch-attachment', '--base', base, '--query', 'k=' + FAKE, '--secret-stdin', '--timeout', '1'], stdin='')
t('대조군: 인자에 실으면 ps 가 잡음', r2[3] > 0)
# 6) 명령줄로 비밀을 받는 옵션은 없다
r = run(['ef', 'fetch-attachment', '--secret', 'x'])
t('--secret 옵션 없음', r[0] == 2)
# 7) 하위 프로세스를 띄우지 않는다(도구 소스에 subprocess · os.system · popen 0)
src = open(TOOL, encoding='utf-8').read()
t('하위 프로세스 0', all(k not in src for k in ('import subprocess', 'os.system', 'popen(')))
# 8) 의도된 감소 장부 — 지우는데 장부 줄이 없으면 알린다(2026-12-31 · 우편함 「1231 코드·운영 8」 ②)
import importlib.util
sp = importlib.util.spec_from_file_location('zfcall', TOOL); zc = importlib.util.module_from_spec(sp); sp.loader.exec_module(zc)
fn = open(os.path.join(HERE, '..', 'supabase', 'rpc', 'zipfit_ops', 'irreplaceable_drop_record.sql'), encoding='utf-8').read()
g = lambda q: zc.ledger_gaps(q, fn)
P = 'announcement_policies'
led = lambda x: f"insert into zipfit_ops.intended_drops (table_name, expected_drop, round) values ('{x}', 3, 'r');"
t('장부 없이 지움 → 알림', g(f'delete from public.{P} where id in (1,2,3);') == [P])
t('DO 블록 안 · 대문자 · 따옴표 이름 · 줄바꿈', g(f'do $$ begin DELETE\n FROM ONLY "public"."{P}" where id = 1; end $$;') == [P])
t('truncate 도 알림', g('truncate table housing_units;') == ['housing_units'])
t('장부 줄이 있으면 조용(앞뒤 무관)', g(f'delete from {P} where id=1;' + led(P)) == [] and g(led(P) + f'delete from {P} where id=1;') == [])
t('다른 표의 장부 줄은 세지 않음', g(f'delete from {P};' + led('housing_units')) == [P])
t('표 둘 중 하나만 적음 → 나머지 알림', g(f'delete from {P}; delete from housing_units;' + led(P)) == ['housing_units'])
t('주석 처리한 장부 줄은 없는 것', g(f'delete from {P};\n  -- ' + led(P)) == [P])
t('읽기 · 고치기 · 넣기 · 셈 밖 표는 조용', g(f"select 1 from {P}; update {P} set seq=1; insert into {P} values (1); delete from analysis_dispatch_queue; delete from {P}_tmp;") == [])
try:
    zc.ledger_gaps('delete from x', 'v_tabs 없음'); t('표 목록을 못 읽으면 예외', False)
except ValueError:
    t('표 목록을 못 읽으면 예외', True)
srv.shutdown()
print(f'zf-call 시험 {ok}/{ok + bad}')
sys.exit(1 if bad else 0)
