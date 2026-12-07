#!/usr/bin/env python3
"""PreToolUse(Bash) 비밀 가드 — 비밀값이 명령줄(ps · 세션 기록)에 실릴 꼴이면 막는다. 2026-12-07 · 우편함 「코드·운영 — … ② 비밀 노출 재발 방지 2차」.

계기: 2026-12-03 분석 5회차에서 curl `-H 'x-cron-secret: …'` 인자가 `ps` 출력에 찍혀 다운님이 재발급했다(CLAUDE.md 「비밀값을 명령줄 인자에 싣지 않는다」).
1차(2026-12-07)는 `scripts/zf-call.py`(비밀을 메모리에만)를 만든 것 · 2차가 이 훅 — 규칙을 글이 아니라 장치로 지킨다.

막는 꼴(하나라도 걸리면 deny · 이유 문구에 값은 싣지 않는다):
  ① 낱말 `decrypted_secret`(Vault 복호 뷰) · `x-cron-secret`(크론 비밀 헤더) — 명령에 이 낱말이 있으면 비밀을 손으로 꺼내거나 싣는 꼴이다.
     예외: 각 조각(; && || | 로 나눈)의 첫 낱말이 grep · rg · git 이거나 `scripts/zf-call.py` 를 부르는 조각(찾기 · 커밋 글 · 도구 자신).
  ② `Authorization: Bearer` 뒤에 리터럴 토큰(16자 넘는 토큰 글자) 또는 명령 치환(`$(…)` · 백틱) 또는 변수(`$X` · `${X}`).
     예외: 리터럴이 role=anon 인 JWT(공개 anon 키 — supabase/public-anon-key.txt) · 치환/변수가 같은 명령에서 public-anon-key.txt 를 읽는 경우.
  ③ 토큰 꼴 리터럴 어디서나: `sk-…`(sk-ant- · sk-proj- 등) · `sbp_…`(Supabase 개인 토큰) · `sb_secret_…` · `ghp_` · `gho_` · `github_pat_` ·
     role=service_role 인 JWT.
통과는 아무것도 내지 않는다(exit 0). 훅이 스스로 죽어도 명령은 간다(exit 0 — rule-check.py 와 같은 축 · 막는 쪽은 회신·리뷰).
시험: python3 .claude/hooks/secret-guard.py --self-test   → 막힘 5 · 통과 5 표
"""
import base64
import json
import re
import sys

MSG = ('비밀 가드(.claude/hooks/secret-guard.py) — 이 명령은 비밀값을 명령줄에 싣는 꼴이다({why}). '
       'Edge Function 은 `python3 scripts/zf-call.py ef <함수> --query \'…\' --secret-from-vault`, '
       '관리 API SQL 은 `python3 scripts/zf-call.py sql 파일.sql` 로 부르라(비밀은 메모리에만 · CLAUDE.md 컨테이너 메모).')

WORDS = re.compile(r'decrypted_secrets?|x-cron-secret', re.I)
BEARER = re.compile(r'Authorization:\s*Bearer\s+(\S+)', re.I)
TOKEN_CHARS = re.compile(r'^[A-Za-z0-9._\-~+/=]{16,}$')
TOKENS = re.compile(r'(?<![A-Za-z0-9_])(sk-[A-Za-z0-9_\-]{20,}|sbp_[A-Za-z0-9]{20,}|sb_secret_[A-Za-z0-9_\-]{10,}|gh[po]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})')
JWT = re.compile(r'eyJ[A-Za-z0-9_\-]{8,}\.(eyJ[A-Za-z0-9_\-]{8,})\.[A-Za-z0-9_\-]{8,}')
EXEMPT_HEAD = {'grep', 'rg', 'git', 'egrep', 'fgrep'}


def jwt_role(payload_b64):
    try:
        pad = '=' * (-len(payload_b64) % 4)
        return json.loads(base64.urlsafe_b64decode(payload_b64 + pad)).get('role')
    except Exception:
        return '?'


def segments(cmd):
    """; && || | 줄바꿈으로 나눈다 — 따옴표 안(grep 정규식의 \\| 등)은 나누지 않는다."""
    out, cur, q, i = [], [], None, 0
    while i < len(cmd):
        c = cmd[i]
        if q:
            if c == '\\' and q == '"' and i + 1 < len(cmd):
                cur.append(cmd[i:i + 2]); i += 2; continue
            if c == q:
                q = None
            cur.append(c)
        elif c in '\'"':
            q = c; cur.append(c)
        elif c == '\\' and i + 1 < len(cmd):
            cur.append(cmd[i:i + 2]); i += 2; continue
        elif c in ';|\n' or cmd.startswith('&&', i):
            out.append(''.join(cur)); cur = []
            i += 2 if cmd.startswith(('&&', '||'), i) else 1
            continue
        else:
            cur.append(c)
        i += 1
    out.append(''.join(cur))
    return [s.strip() for s in out if s.strip()]


def seg_exempt(seg):
    head = re.sub(r'^(\w+=\S*\s+)*', '', seg).split()
    if not head:
        return True
    if head[0].split('/')[-1] in EXEMPT_HEAD:
        return True
    return 'scripts/zf-call.py' in seg or 'zf-call.py' in head[:3]


def why_blocked(cmd):
    # ③ 토큰 꼴 리터럴(어디서나)
    if TOKENS.search(cmd):
        return '토큰 꼴 리터럴(sk- · sbp_ · sb_secret_ · ghp_ 류)'
    for m in JWT.finditer(cmd):
        role = jwt_role(m.group(1))
        if role != 'anon':
            return f'JWT 리터럴(role={role})'
    # ② Authorization: Bearer 뒤
    anon_src = 'public-anon-key.txt' in cmd
    for m in BEARER.finditer(cmd):
        v = m.group(1).strip('\'"')
        if v.startswith('$(') or v.startswith('`') or v.startswith('$'):
            if not anon_src:
                return 'Authorization: Bearer 뒤 명령 치환·변수(공개 anon 키 파일이 아닌 것)'
            continue
        if JWT.fullmatch(v) or JWT.match(v):
            continue   # role 은 ③에서 봤다 — 여기 오면 anon
        if TOKEN_CHARS.match(v):
            return 'Authorization: Bearer 뒤 리터럴 토큰'
    # ① 낱말
    for seg in segments(cmd):
        if WORDS.search(seg) and not seg_exempt(seg):
            return '낱말 decrypted_secret · x-cron-secret'
    return None


def self_test():
    anon = open(__file__.rsplit('/.claude/', 1)[0] + '/supabase/public-anon-key.txt', encoding='utf-8').read().strip()
    fake_sr = 'eyJhbGciOiJIUzI1NiJ9.' + base64.urlsafe_b64encode(json.dumps({'role': 'service_role'}).encode()).decode().rstrip('=') + '.c2lnbmF0dXJlLXRlc3Q'
    cases = [
        ('막힘', "curl -s -H 'x-cron-secret: abc123' https://example.supabase.co/functions/v1/fetch-attachment"),
        ('막힘', "python3 -c \"q='select decrypted_secret from vault.decrypted_secrets'\" | curl -X POST --data-binary @- https://api.supabase.com/x"),
        ('막힘', 'curl -H "Authorization: Bearer $(cat ~/.token)" https://api.example.com/v1'),
        ('막힘', 'export K=sk-' + 'ant-api03-' + 'A' * 30 + ' && echo ok'),
        ('막힘', f'curl -H "Authorization: Bearer {fake_sr}" https://example.supabase.co/rest/v1/x'),
        ('통과', "python3 scripts/zf-call.py ef fetch-attachment --query 'mode=ensure_folder&announcement_id=1' --secret-from-vault"),
        ('통과', 'python3 scripts/zf-call.py sql /tmp/q.sql'),
        ('통과', f'curl -s -H "apikey: {anon}" -H "Authorization: Bearer {anon}" https://neuaeexdxfkkcvyzsicb.supabase.co/rest/v1/rpc/get_announcements_deduped'),
        ('통과', 'K=$(cat supabase/public-anon-key.txt) && curl -s -H "apikey: $K" -H "Authorization: Bearer $K" https://neuaeexdxfkkcvyzsicb.supabase.co/rest/v1/announcements?limit=1'),
        ('통과', "grep -rn 'x-cron-secret\\|decrypted_secret' supabase/functions scripts | head"),
    ]
    ok = 0
    for want, cmd in cases:
        w = why_blocked(cmd)
        got = '막힘' if w else '통과'
        ok += got == want
        shown = cmd.replace(anon, '<anon 키>').replace(fake_sr, '<가짜 service_role JWT>')
        print(f'{"✅" if got == want else "❌"} 기대 {want} · 결과 {got}{" (" + w + ")" if w else ""} · {shown[:110]}')
    print(f'{ok}/{len(cases)}')
    return ok == len(cases)


def main():
    if len(sys.argv) > 1 and sys.argv[1] == '--self-test':
        sys.exit(0 if self_test() else 1)
    try:
        data = json.load(sys.stdin)
        cmd = (data.get('tool_input') or {}).get('command') or ''
        why = why_blocked(cmd)
    except Exception:
        sys.exit(0)
    if why:
        print(json.dumps({'hookSpecificOutput': {'hookEventName': 'PreToolUse', 'permissionDecision': 'deny',
                                                  'permissionDecisionReason': MSG.format(why=why)}}, ensure_ascii=False))
    sys.exit(0)


if __name__ == '__main__':
    main()
