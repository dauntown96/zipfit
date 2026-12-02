# 2026-12-02 — 코드·운영 마흔여섯째: 업무 분장 정리안 사본 맞춤 · 브랜치·PR 화면 점검 기록 · 스킬 보관 대조 · CLAUDE.md 다이어트

- 우편함 「코드·운영 — 마흔여섯째: 업무 분장 정리안 — CLAUDE.md 사본 맞춤 · 브랜치·simulate 실행 ops_health_runs 기록 · 스킬 보관 한 곳 + 설치본 대조 · CLAUDE.md 다이어트」(다운님 승인 2026-12-02 11:58 · ⑦ 1-2·1-3·2-1·4장 정본).
- 할 일 1 `CLAUDE.md` — 정본 라우팅 「요청서·회신」 행(세션 칸 · 착수 시각 · 당번) · 원칙 14 「종류가 곧 세션」 → 「집는 세션 = 우편함 「세션」 칸」 + 「우편함 당번」 · 「위험별 검증」 · 원칙 22 「자리」(착수 시각) + 「회신 축소」 · 원칙 27 「스킬 보관 자리 = zipfit-backup/docs/skills 한 곳」.
- 할 일 2 `.github/workflows/health-screen.yml` · `.github/health/screen-finish.mjs` — 브랜치·PR 화면 점검도 `ops_health_runs` kind=screen 한 행(ref = 브랜치 · `pr-번호` · simulate = `branch` 또는 `branch+<입력>` · 칸 추가 0). 읽는 쪽 `screen-run.mjs` · `docs/launch-gates.sql` missing_7d 에 `ref = 'main' ∧ simulate is null` 거름.
- 할 일 4 `.claude/hooks/session-setup.sh` — 스킬 넷 설치본 sha256 ↔ zipfit-backup/docs/skills 최신 판 SHA256SUMS 대조 한 줄씩(같음 / 설치본 ≠ 보관본).
- 할 일 5 `CLAUDE.md` 다이어트 — 「🔌 LH·MYHOME 수집 API 카테고리 참고」 본문 → `docs/lh-myhome-categories.md` · 컨테이너 메모 넷(hwp→hwpx · Drive 14KB · Notion 업로드 · 국토부 API) → `docs/container-notes.md` · 포인터 한 줄씩.
- [zipfit-backup] 할 일 3 — `docs/skills/`에 설치본 analysis v11.13 · reverify v5.14 · record v2.11 · audit v2.5 + 폴더마다 SHA256SUMS · README 보관 규약. 루틴 지시 v2.28은 읽을 길이 없어 뺌(Drive 최신 v2.23).
- (마흔다섯째 고침) `collect-gh-announcements` `parseNoticeList` — 12:38 KST 첫 수집이 「ON CONFLICT DO UPDATE command cannot affect row a second time」로 0행(고정 공지 459 · 449가 일반 목록에도 다시 나와 한 upsert에 같은 번호 둘). 번호마다 한 행(고정·첨부 OR) · 시험 「14행」 → 「번호마다 12행 · 고정 4」.
- health-screen PR 경로에 `screen-finish.mjs` · 워크플로 자신 — 이 PR의 화면 점검 run 46803371907이 `ops_health_runs` ref `pr-1412` · simulate `branch` · ok 한 행을 남김(판정 2).
