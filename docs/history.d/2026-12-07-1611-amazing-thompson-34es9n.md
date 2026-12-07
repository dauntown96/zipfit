# 2026-12-07 — 코드·운영: fetch-attachment 문지기 첫 URL 경로 · ⑩-4b 지도 닫힘 갈래 · unit_note_ours ↔ V29 셈 맞춤

우편함 「코드·운영 — ① fetch-attachment 문지기: LH 호스트 허용 경로(lhFile.do 등) 밖 요청을 LH에 보내기 전 거절하는지 확인·막음(run 614 엉터리 경로 34회 후속) ② ⑩-4 지도 칸 닫힘 문구 갈래 한 줄 ③ unit_note_ours ↔ V29 셈 맞춤 — 화면 0 · 병합까지」.

## 1. 문지기

- 전: `rejectReason(u)`(첫 URL · 리다이렉트 홉마다)가 LH 호스트를 접두 `/lhapply/` · `/upload/Files/`로만 걸렀다. run 614의 `/lhapplyFIX` 35회(로그 24시간 — 요청서 34)는 `/lhapply/`로 시작하지 않아 이미 403(LH로 보낸 요청 0)이었다. 빈틈은 `/lhapply/…` 아래 아무 페이지(공고 상세 등)를 호출자가 주면 LH로 보냈던 것.
- 로그 24시간 LH 요청 607 = `/lhapply/lhFile.do` 572 + `/lhapplyFIX` 35(403) · 다른 경로 0.
- 후: `_shared/board-hosts.ts` LH 줄에 `startPaths`(`/lhapply/lhFile.do` · `/lhapply/apply/csvc/lhFile.do` · `/upload/Files/`) · `startPathReject(u)` — 호출자 첫 URL만 좁힌다(fetch 전 403 「허용 경로 밖(호출자 URL)…」). 리다이렉트 홉은 넓은 접두 그대로(정상 받기 572 모두 startPaths 안).
- 시험 `scripts/board-hosts.test.mjs`: 통과 3(lhFile.do · csvc lhFile.do · /upload/Files) · 거절 3(/lhapplyFIX · selectWrtancInfo.do · /) · GH 영향 0 · startPaths ⊂ 홉 접두 — 순수 함수라 LH 요청 0.
- 운영 점검 ㉝ `lh_file_mode` 값에 「거절(경로) n」 — EF 로그 24시간 LH 403 중 lhFile.do·upload/Files 밖(첫 값 35).

## 2. ⑩-4b 「지도 — 핀 주소와 실패 경로」

- 닫힘 문구 갈래에 한 줄: 주소 목록 없음(보증금 지원 · 예비자 순번) — `zfNoListKind`(unit_list_state 먼저 · NULL이면 정책 문장 꼴 넷) → `closeMapAsNoList`.

## 3. unit_note_ours ↔ V29

- ㊵ `unit_note_ours` 정규식을 V29(v3.38)와 같게: 「확인해 주세요」를 먼저 지우고 「표기 주의」 더함 · 「별도 존재」 뺌. 전 39행 → 후 0(V29 위반 0과 같음).
- 새 ℹ️ `unit_note_waitlist` — 「별도 존재」 31행 · 11공고(…20406 10 · …20391·…20352·…20408·…20375·…20338 각 3 · …20356 2 · 나머지 4공고 각 1). 스킬 v11.15 전까지 보이게.

PR · 병합 커밋은 회신 ④.
