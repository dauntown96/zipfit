#!/usr/bin/env bash
# main 의 화면 판이 오른 뒤 판이 낡은 열린 PR 의 필수 검사를 다시 돌린다(2026-12-29 · 우편함 「1229 코드·운영 7」 일 1).
# 왜: cache-bump-check.sh 는 PR 이 열리거나 밀릴 때만 돈다 — 앞 PR 이 병합돼 main 이 같은 판이 돼도 옛 PR 은 초록으로 남아 병합할 수 있었다.
# 하는 일: ① 방금 들어온 화면 변경의 판이 앞 main 보다 큰가(아니면 이 실행이 빨강 — 거의 동시에 병합된 겹침을 알린다)
#          ② 열린 PR 마다 지금 main 과 견줘, 판이 안 맞는데 check 가 초록이면 그 실행을 다시 돌린다 → 돌고 있는 동안 병합이 막히고 빨강이 된다.
# 못 막는 것: 앞 PR 병합 뒤 이 실행이 닿기 전(수십 초)에 병합한 PR. 저장소 규칙 「병합 전 최신 main 요구」(strict)를 켜야 막힌다(다운님 몫) — 지금은 ①이 뒤에서 알린다.
# 쓰는 법(cache-recheck.yml): GH_REPO=<o/r> BEFORE=<앞 main sha> bash scripts/cache-recheck.sh · DRY_RUN=1 이면 다시 돌리지 않고 말만 한다.
# PR 의 코드는 실행하지 않는다 — 파일 내용(git show)만 읽는다. DB 를 부르지 않는다.
set -euo pipefail
repo="${GH_REPO:?GH_REPO 필요}"
here=$(cd "$(dirname "$0")" && pwd)
main=$(git rev-parse HEAD)
ver() { git show "$1:sw.js" 2>/dev/null | sed -nE "s/^const CACHE_NAME = 'zipfit-v([0-9]+)';.*/\1/p" | head -1; }
rc=0

if [ -n "${BEFORE:-}" ] && git cat-file -e "$BEFORE^{commit}" 2>/dev/null; then
  if [ -n "$(git diff --name-only "$BEFORE" "$main" -- index.html sw.js)" ] && [ "$(ver "$main")" -le "$(ver "$BEFORE")" ]; then
    echo "::error::화면 파일이 바뀌었는데 main 의 판이 그대로다(v$(ver "$BEFORE") → v$(ver "$main")) — 판을 하나 올리는 PR 이 필요하다"; rc=1
  fi
fi

while read -r num sha; do
  [ -n "$num" ] || continue
  git fetch -q origin "refs/pull/$num/head" || { echo "::warning::#$num 머리를 못 가져옴"; continue; }
  if out=$(env -u GITHUB_ACTIONS BASE_SHA="$main" bash "$here/cache-bump-check.sh" FETCH_HEAD); then echo "#$num ${out}"; continue; fi
  echo "#$num 판이 낡음 — ${out#::error::}"
  # 필수 검사 check 를 낸 실행. 아직 돌고 있으면 끝나기를 기다린다(먼저 읽은 main 으로 초록이 될 수 있다).
  for _ in $(seq 1 30); do
    line=$(gh api "repos/$repo/actions/workflows/db-migrations.yml/runs?event=pull_request&head_sha=$sha&per_page=1" --jq '.workflow_runs[0] | "\(.id) \(.status) \(.conclusion)"')
    case "$line" in *" completed "*) break ;; esac
    sleep "${WAIT:-20}"
  done
  case "$line" in
    *" completed success") ;;
    *" completed "*) echo "  이미 초록이 아님($line)"; continue ;;
    *) echo "::error::#$num 의 check 실행이 끝나지 않아 다시 돌리지 못했다($line)"; rc=1; continue ;;
  esac
  if [ -n "${DRY_RUN:-}" ]; then echo "  (연습) 다시 돌릴 실행 ${line%% *}"; continue; fi
  if gh api -X POST "repos/$repo/actions/runs/${line%% *}/rerun" >/dev/null; then echo "  다시 돌림 ${line%% *}"; else echo "::error::#$num 의 check 를 다시 돌리지 못했다"; rc=1; fi
done < <(gh api "repos/$repo/pulls?state=open&base=main&per_page=100" --jq '.[] | "\(.number) \(.head.sha)"')
exit "$rc"
