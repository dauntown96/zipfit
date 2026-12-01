#!/usr/bin/env bash
# 시각 회귀 기준 갱신 실행(visual.yml update=true)의 기준 그림을 내려받아 **세션이** 같은 가지에 커밋한다(2026-12-01 · 우편함 「코드·운영 — 마흔째」 2).
#   왜: 러너(GITHUB_TOKEN · github-actions[bot])가 민 기준 커밋은 그 커밋의 PR 체크 다섯(check · unit10 · screen · visual · contrast)을
#       「승인 필요(action_required)」로 세워 세션이 손으로 다시 돌렸다(판 V #1391 — 05:13 봇 커밋 → 체크 다섯 attempt 2). 세션이 민 커밋은 체크가 그대로 돈다.
#   쓰는 법(PR 가지에서): bash scripts/visual-baseline-pull.sh <update 실행 run_id>  → 커밋까지(민다는 세션이 git push 로)
#   🔴 그 실행이 visual.yml · 이 가지 · 성공일 때만 · 아티팩트 visual-out 안의 .github/health/visual/baseline/*.png 와 baseline.json 만 꺼낸다(다른 길 0).
set -euo pipefail
RUN="${1:?update 실행 run_id}"
REPO="${GITHUB_REPOSITORY:-dauntown96/zipfit}"
cd "$(git rev-parse --show-toplevel)"
BR=$(git rev-parse --abbrev-ref HEAD)
read -r WF HB CONC < <(gh api "repos/$REPO/actions/runs/$RUN" --jq '[.path, .head_branch, (.conclusion // "none")] | @tsv')
[ "$WF" = ".github/workflows/visual.yml" ] || { echo "visual.yml 실행이 아니다: $WF"; exit 1; }
[ "$HB" = "$BR" ] || { echo "가지가 다르다: 실행 $HB ↔ 지금 $BR"; exit 1; }
[ "$CONC" = "success" ] || { echo "실행이 성공이 아니다: $CONC"; exit 1; }
AID=$(gh api "repos/$REPO/actions/runs/$RUN/artifacts" --jq '.artifacts[] | select(.name == "visual-out") | .id' | head -1)
[ -n "$AID" ] || { echo "아티팩트 visual-out 없음(14일 보관)"; exit 1; }
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
gh api "repos/$REPO/actions/artifacts/$AID/zip" > "$TMP/a.zip"
python3 -I - "$TMP/a.zip" "$TMP/out" "$RUN" <<'PY'
import sys, zipfile, os, json, re
z = zipfile.ZipFile(sys.argv[1]); out = sys.argv[2]; run = sys.argv[3]
keep = [n for n in z.namelist() if re.fullmatch(r"\.github/health/visual/baseline/[A-Za-z0-9_.-]+\.png", n) or n == ".github/health/visual/baseline.json"]
if ".github/health/visual/baseline.json" not in keep or len(keep) < 2: sys.exit("아티팩트에 기준 그림·baseline.json 이 없다(update 실행이 아님?)")
meta = json.loads(z.read(".github/health/visual/baseline.json"))
if run not in json.dumps(meta): sys.exit("baseline.json 이 이 실행을 가리키지 않는다")
for n in keep:
    p = os.path.join(out, n); os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p, "wb").write(z.read(n))
print(f"꺼냄 {len(keep)} 파일")
PY
rm -f .github/health/visual/baseline/*.png
cp "$TMP/out/.github/health/visual/baseline/"*.png .github/health/visual/baseline/
cp "$TMP/out/.github/health/visual/baseline.json" .github/health/visual/baseline.json
git add .github/health/visual/baseline .github/health/visual/baseline.json
if git diff --cached --quiet; then echo "기준 그림 바뀐 것 없음 — 커밋 0"; exit 0; fi
git diff --cached --stat | tail -3
git commit -q -m "시각 회귀 기준 갱신 — update 실행 $RUN 의 기준을 세션이 커밋(봇 커밋 승인 되돌림 0)"
echo "커밋 $(git rev-parse --short HEAD) — git push 로 올린다(체크가 그대로 돈다)"
