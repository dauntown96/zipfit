# 2026-12-16 — 신생아 가구 × 한부모 판정 안 A(#1626 짝)

우편함 「코드·운영 — 코드: 신생아 가구 × 한부모 판정 안 A(index.html 두 줄 · #1626 짝) · 병합까지 (12-16)」 · 다운님 2026-12-16 09:45 KST 승인 「한부모 쪽은 네 권장대로 진행하자.」.

- `index.html` `zfTargetBranchCore` case 「한부모」: 진단 혼인 newborn(신생아 가구)이면 check(종전 no) · `ZF_TARGET_SP_NO_FIRST`에서 'newborn' 뺌 + 12-16 주석 한 줄. 까닭: #1626이 혼인 조건 목록에서 newborn을 뺀 것과 같은 축 — 신생아 가구는 혼인 여부를 말하지 않는다.
- `sw.js` CACHE_NAME zipfit-v400 → v401.
- 전후 대조(같은 데이터 · origin/main 3df7306 ↔ 작업 트리): `scripts/target-persona-check.mjs --base origin/main` 페르소나 12 · 15(12 + C1b·C3b·C4) × 열린 카드 63 — 판정·화면 바뀐 칸 0. 갈래 단위(한부모 갈래 있는 열린 공고 15 · 키 행 35): newborn 한부모 갈래 no → check 35 · 행 판정 바뀜 0 · 다른 갈래 0 · single_parent·married_7 변화 0.
