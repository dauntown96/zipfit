# 2026-11-30 — 코드·운영 서른째 할 일 2·5: health-ops 「접수 끝 없는 열린 대표 · 미분석 · 대기열 밖」 · 허용 목록 법령 두 줄

- health-ops 새 줄 `noend_orphan`(⚠️ 경고만 · gate.mjs HARD 밖): `get_announcements_deduped` 대표 ∧ apply_end NULL ∧ status 공고중·접수중 ∧ 같은 묶음(링크 키 포함) 완료 계열 분석 0 ∧ 대기열 waiting·sent·claimed 없음 — SH 「접수기간 없음」 갈래(발송기 reps: 원문 페이지 「모집중」)가 잡는 것은 뺀다. `dispatch_orphan`·발송기 후보가 「apply_end ≥ 오늘」이라 NULL이 둘 다 밖이던 빈틈(GH_855).
- 지금 값(12:0x KST 읽기만): 1 — GH_855(GH). 시험: `SIMULATE=noend_orphan`(health-ops.yml 선택지 더함) → 가짜 한 줄 ⚠️.
- `docs/network-allowlist.md` — `open.law.go.kr` 「막힘(CONNECT 403)」 → 「열림(CONNECT 200 · 기관 IP 등록 관문)」 · `www.law.go.kr` 줄 더함(조사 「국가법령 OPEN API로 조문 받기 시험」 회신 3·4).
- 우편함 「코드·운영 — 서른째」(4288aaa7e15581d59309) 할 일 2 · 5.
