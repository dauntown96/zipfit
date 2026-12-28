#!/usr/bin/env bash
# 세션 시작 때 공고 분석·덤프 조사에 쓰는 파이썬 패키지를 버전 고정으로 맞춘다(2026-10-12 · 우편함 「코드 — Claude Code 장비 정비」 2).
# 왜: 컨테이너 이미지마다 있는 것이 달랐다 — 2026-09-22엔 pdfplumber 없음 · 2026-10-12엔 pdfplumber 있음·pgdumplib 없음·python-hwpx 없음.
#     「있다/없다」를 CLAUDE.md에 적어 두면 다음 컨테이너에서 틀린다(원칙 28) — 그래서 적지 않고 여기서 맞춘다.
# 🔴 이미 있으면 몇 초 안에 끝난다(import 만 해 보고 빠진 것만 설치) · 실패해도 세션을 막지 않는다(언제나 exit 0).
# 🔴 두 저장소가 함께 붙은 세션(루틴 포함)에서는 저장소 .claude/settings.json 의 SessionStart 훅이 돌지 않는다(Claude Code 문서 ·
#    2026-10-12 실측) — 그때는 이 파일을 손으로 한 번 돌린다: bash /home/user/zipfit/.claude/hooks/session-setup.sh
LOG=/tmp/zipfit-session-setup.log
PY=/usr/bin/python3
{
  echo "== $(date -u +%FT%TZ) session-setup"
  # 🔵 2026-11-19(우편함 「코드·운영 — 12장」) — git pre-push 훅(.githooks/pre-push — push 전 문서 검사 · PR check 「문서 검사」와 같은 scripts/doc-check.sh)을 건다.
  #    사람이 부르는 걸음 0 — 이 준비가 도는 세션이면 저절로 걸린다(이미 걸려 있으면 그대로).
  REPO="$(cd "$(dirname "$0")/../.." && pwd)"
  if [ -f "$REPO/.githooks/pre-push" ]; then
    git -C "$REPO" config core.hooksPath .githooks && echo "pre-push 훅: core.hooksPath=.githooks"
  fi
  need=()
  "$PY" -c 'import pdfplumber' 2>/dev/null || need+=(pdfplumber==0.11.10 cffi==2.1.1)
  "$PY" -c 'import pgdumplib' 2>/dev/null || need+=(pgdumplib==4.0.0)
  "$PY" -c 'import hwpx.hwp5.package' 2>/dev/null || need+=(python-hwpx==6.8.0)
  if [ ${#need[@]} -eq 0 ]; then
    echo "이미 있음: pdfplumber pgdumplib python-hwpx"
  else
    echo "설치: ${need[*]}"
    timeout 120 "$PY" -m pip install -q --disable-pip-version-check "${need[@]}" 2>&1 | grep -v 'Running pip as the' || true
    "$PY" -c 'import pdfplumber, pgdumplib, hwpx.hwp5.package; print("확인: 셋 다 import 됨")' 2>&1
  fi
  # 🔵 2026-11-03 — Deno CLI(EF 타입 검사 · 파서 시험)를 버전 고정으로 미리 받아 둔다(우편함 「코드·운영 — GH 수집 켜기 1단계 …」 1 ⑤).
  #    컨테이너에 deno 가 없다 — 쓰는 법: NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt npx -y deno@2.1.4 check supabase/functions/<함수>/index.ts
  if command -v npx >/dev/null 2>&1; then
    v=$(NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt timeout 120 npx -y deno@2.1.4 --version 2>/dev/null | head -1)
    echo "deno: ${v:-받지 못함(npx deno@2.1.4)}"
  fi
  # 🔵 2026-10-14 — 허용 목록 실측(우편함 「코드 — … 허용 목록 점검 장치 …」 3). 도메인은 docs/network-allowlist.md 표 첫 칸에서 읽는다.
  #    판별: CONNECT 403 = 허용 목록이 막음 · 서버 응답(200·301·302·400·401·403·404) = 열림 · 그 밖의 000 = 판정 보류.
  #    8개씩 나란히 · 한 호스트 8초 상한 · 판정 보류면 한 번 더(apis.data.go.kr 은 절반쯤 11초 뒤 서버가 끊는다 — 2026-10-14) — 지금 35개가 약 3~20초.
  AL="$(dirname "$0")/../../docs/network-allowlist.md"
  if [ -f "$AL" ]; then
    echo "-- 허용 목록 실측(docs/network-allowlist.md)"
    sed -n 's/^| `\([^`]*\)` |.*/\1/p' "$AL" | xargs -P 8 -I{} sh -c '
      r=$(curl -sS -o /dev/null -w "%{http_code} %{http_connect}" --max-time 8 "https://{}/" 2>/dev/null)
      case "$r" in 000\ 403) ;; 000\ *) r=$(curl -sS -o /dev/null -w "%{http_code} %{http_connect}" --max-time 8 "https://{}/" 2>/dev/null) ;; esac
      c=${r%% *}; k=${r##* }
      if [ "$k" = "403" ]; then v="막힘(허용 목록 · CONNECT 403)"
      elif [ "$c" != "000" ]; then v="열림 $c"
      else v="판정 보류(000 · CONNECT $k)"; fi
      echo "{} $v"' | sort
  fi
  # 🔵 2026-12-02(우편함 「코드·운영 — 마흔여섯째」 4 · ⑦ 1-3) — 스킬 설치본 ↔ 보관본(zipfit-backup/docs/skills · 판 번호 정렬 마지막 폴더의 SHA256SUMS) 대조.
  #    읽기만 · 보관 저장소가 없거나 설치본 폴더를 못 찾으면 그 사실 한 줄 · 실패해도 세션 준비를 막지 않는다.
  BK="$(dirname "$0")/../../../zipfit-backup/docs/skills"
  # 🔵 2026-12-28(우편함 「1228 코드·운영 3 — 운영 묶음 넷」 일 4) — 설치 자리가 둘이다: skills/synced/<계정>/<스킬> · plugins/synced/<계정>/<플러그인>/skills/<스킬>.
  #    앞 자리만 봐서 스킬 넷이 모두 「설치본 없음」으로 남았다(run 811 세션 · 2026-12-28 코드·운영 세션). SKILL.md 가 있는 첫 자리를 쓴다(플러그인 자리 먼저).
  SKH="${ZF_CLAUDE_HOME:-/root/.claude}"
  echo "-- 스킬 설치본 ↔ 보관본(zipfit-backup/docs/skills)"
  if [ ! -d "$BK" ]; then echo "보관본 폴더 없음($BK) — 대조 건너뜀"
  else
    for s in zipfit-notice-analysis zipfit-notice-reverify zipfit-record zipfit-audit; do
      SD=$(ls -d "$SKH"/plugins/synced/*/"$s/skills/$s/SKILL.md" "$SKH"/skills/synced/*/"$s/SKILL.md" 2>/dev/null | head -1)
      SD="${SD%/SKILL.md}"
      [ -n "$SD" ] || { echo "$s 설치본 없음($SKH/plugins/synced · skills/synced)"; continue; }
      iv=$(grep -m1 -o '(v[0-9][0-9.]*' "$SD/SKILL.md" 2>/dev/null | tr -d '(')
      lv=$(ls -d "$BK/$s"/v*/ 2>/dev/null | xargs -n1 basename 2>/dev/null | sort -V | tail -1)
      if [ -z "$lv" ]; then echo "설치본 ≠ 보관본 — $s ${iv:-판 모름}(보관본 없음)"; continue; fi
      if (cd "$SD" && find . -type f | sed 's|^\./||' | sort | xargs sha256sum) | diff -q - "$BK/$s/$lv/SHA256SUMS" >/dev/null 2>&1; then
        echo "같음 — $s ${iv:-$lv}"
      else
        echo "설치본 ≠ 보관본 — $s ${iv:-판 모름} (보관 최신 $lv)"
      fi
    done
  fi
} >>"$LOG" 2>&1
exit 0
