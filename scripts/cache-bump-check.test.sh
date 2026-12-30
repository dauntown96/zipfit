#!/usr/bin/env bash
# 판 번호 검사 시험 — bash scripts/cache-bump-check.test.sh (임시 저장소에서만 돈다 · 네트워크·GitHub 호출 0 · gh 는 가짜)
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd); t=$(mktemp -d); trap 'rm -rf "$t"' EXIT; bad=0
unset GITHUB_ACTIONS GITHUB_BASE_REF BEFORE DRY_RUN BASE_SHA
export GIT_CONFIG_GLOBAL=/dev/null GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@t GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@t
g() { git -C "$t/w" "$@"; }
sw() { printf "const CACHE_NAME = 'zipfit-v%s';\n" "$1" > "$t/w/sw.js"; }
ck() { # 이름 · 기대 종료 · 기대 글 · 실제 종료 · 실제 글
  if [ "$2" = "$4" ] && printf '%s' "$5" | grep -qE "$3"; then echo "✓ $1"; else echo "✗ $1 — 종료 $4 · $5"; bad=1; fi; }
git init -q --bare "$t/o.git"; git init -q -b main "$t/w"; g remote add origin "$t/o.git"
sw 417; echo a > "$t/w/index.html"; echo d > "$t/w/doc.md"; g add -A; g commit -qm base; old=$(g rev-parse HEAD)
pr() { # 번호 · 판(빈칸 = 화면 안 바꿈)
  g checkout -q -b "p$1" "$old"
  if [ -n "$2" ]; then sw "$2"; echo "p$1" >> "$t/w/index.html"; else echo "p$1" >> "$t/w/doc.md"; fi
  g commit -qam "p$1"; g push -q origin "p$1:refs/pull/$1/head"; g checkout -q main; }
pr 1 418; pr 2 418; pr 3 417; pr 4 ""; pr 5 419; pr 6 416
g push -q origin main
run() { out=$(cd "$t/w" && BASE_SHA="$old" bash "$here/cache-bump-check.sh" "$1" 2>&1); rc=$?; }
live() { out=$(cd "$t/w" && GITHUB_ACTIONS=true GITHUB_BASE_REF=main BASE_SHA="$old" bash "$here/cache-bump-check.sh" "$1" 2>&1); rc=$?; }
run p2; ck "맞는 판(main 417 · PR 418)" 0 '통과' $rc "$out"
run p3; ck "그대로인 판(417)" 1 'head v417' $rc "$out"
run p6; ck "낮은 판(416)" 1 'head v416' $rc "$out"
run p4; ck "화면을 안 바꾼 PR" 0 '건너뜀' $rc "$out"
# 앞 PR(#1 · v418)이 병합됐다
g merge -q --squash p1 >/dev/null; g commit -qm m1; g push -q origin main; new=$(g rev-parse HEAD)
run p2;  ck "병합 뒤 옛 base 로 보면 여전히 통과(종전 구멍)" 0 '통과' $rc "$out"
live p2; ck "겹친 판 — 다시 돌린 실행은 지금 main 과 견줌" 1 'head v418 ≠ base v418' $rc "$out"
live p5; ck "맞는 판(main 418 · PR 419)" 0 '통과' $rc "$out"
live p4; ck "화면을 안 바꾼 PR(main 이 올라간 뒤)" 0 '건너뜀' $rc "$out"
# 다시 돌리기 — 가짜 gh
mkdir "$t/bin"; cat > "$t/bin/gh" <<'G'
#!/usr/bin/env bash
case "$*" in
  *"/pulls?"*) printf '2 s2\n4 s4\n5 s5\n3 s3\n' ;;
  *"head_sha=s3"*) echo "33 completed failure" ;;
  *"head_sha=s2"*) echo "${S2:-22 completed success}" ;;
  *"/rerun"*) echo "$*" >> "$RERUN" ;;
esac
G
chmod +x "$t/bin/gh"; export RERUN="$t/rerun"; : > "$RERUN"
re() { out=$(cd "$t/w" && PATH="$t/bin:$PATH" GH_REPO=o/r WAIT=0 BEFORE="$1" bash "$here/cache-recheck.sh" 2>&1); rc=$?; }
re "$old"; ck "다시 돌리기 — 판이 낡고 초록인 #2 만" 0 '다시 돌림 22' $rc "$out"
ck "  부른 실행이 하나(22)" 0 '^-X POST|runs/22/rerun$' "$([ "$(wc -l < "$RERUN")" = 1 ] && echo 0 || echo 1)" "$(cat "$RERUN")"
S2="22 in_progress null" re "$old"; ck "check 가 끝나지 않으면 빨강" 1 '끝나지 않아' $rc "$out"
# 거의 동시에 병합된 겹침(#2 도 v418 로 들어옴)
g checkout -q main; echo two >> "$t/w/index.html"; g commit -qam m2; : > "$RERUN"
re "$new"; ck "겹친 채 병합됨을 알림" 1 '판이 그대로다\(v418 → v418\)' $rc "$out"
exit $bad
