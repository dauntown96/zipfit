# 2026-12-15 — 표시층 작은 고침 판 뒤: 예비자 알약 안 B(폭) · 카카오맵 대비 ⚠️ 안 A(점검 기준선)

우편함 「표시층 — 작은 고침 판 뒤: 예비자 알약 안 B(폭) PR · 카카오맵 대비 ⚠️ 안 A(점검 기준선) — 병합까지 (12-15)」 · 다운님 판정 12-15 13:27 「둘 다 권장대로 진행하자」.

- index.html 1644행: 1200px 이상 계층 줄 격자에서 「지금 기다리는 예비자 N명」 알약(`.hu-wait-badge`)을 줄 전체 폭으로(`grid-column:1 / -1` · 한 줄 고정 · 문구 그대로). …21172 부천 36A 「청년 계층」 줄 1280 알약 높이 60px(세 줄) → 24px(한 줄) · 390은 그대로 24px.
- sw.js CACHE_NAME v397 → v398.
- `.github/health/a11y-baseline.json`: 대비 「미완」 처음 보는 요소 꼴 여덟(span.zf12-kp-k · span.zf12-kp-t — notices-390 · detail-390 · notices-1280 · notices-390-dark · match-390)을 더함. 색 고침 0. 줄마다 `measured`에 손 측정: 밝게 17.94(#15171b on #ffffff) · 어둡게 15.29(#ecedef on #16171b) · 전 노드 · 카드 유형 띠 ::before(6px)는 글자에서 13px 떨어져 있다. 원인은 axe 가 조상 가상 요소 넓이 때문에 배경을 정하지 못하는 것(PR #1620 screen run 49449676591 ⚠️).
- 그 run 결과를 새 기준선과 견준 compare = pass(기준선 이내) · `a11y-compare.test.mjs` 8 통과.
