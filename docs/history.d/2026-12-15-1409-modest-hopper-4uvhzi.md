# 2026-12-15 — F4 안 ④ 신생아 가구 조건 축 = 확인필요 한 줄 고침

- 우편함 「코드·운영 — F4 안 ④ 신생아 가구 조건 축 = 확인필요 한 줄 고침(폼 그대로 · 병합까지)」(4378aaa7e15581d68b2ae2de39f6b0fb) · 0장 우편 4378aaa7e155816097f9e144e2778c27.
- index.html: ZF_TARGET_MARRIED_ANY 에서 newborn 을 빼고 zfTargetCondState('혼인') 첫 줄에 newborn → check — 조건 「혼인」(미혼 · 혼인 중 아님 · 혼인 중)이 신생아 가구면 셋 다 check. 대상 축(ZF_TARGET_MARRIED) · 혼인요건 축(ZF_MARITAL_GROUPS) · 맞벌이 가산 · 자녀 가점 · 📄 표지 · 폼은 그대로. sw.js v397 → v398.
- 근거: 열린 신혼·신생아 공고 원문 4건(…21156 · 21157 · 21202 · 21204) 「혼인여부와 관계없이 신생아 가구 자격으로 청약 신청 가능」 · 혼인요건 축은 이미 newborn 을 「혼인 중」에 넣지 않는다.
- 전후(scripts/target-persona-check.mjs --base origin/main · 목록 RPC = 운영 anon 응답 캐시 · 열린 카드 58): 기존 페르소나 12 바뀐 칸 0 · 「신생아 가구」를 고른 조합 페르소나 셋(C1b 혼인 중 · C3b 이혼·사별 · C4 미혼 — 지금 폼 값은 모두 newborn)마다 청년 「미혼」 카드 8장 아님 → 확인(판정·화면) · 합 24칸 · 좁아짐 0.
- 점검 기대값에 newborn 없음(.github/health · scripts 페르소나 · 표본 grep 0) — 고칠 것 없음.
