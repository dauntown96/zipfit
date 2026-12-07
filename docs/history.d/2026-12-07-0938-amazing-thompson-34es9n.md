# 2026-12-07 — 코드·운영 — 비밀값을 명령줄에 싣지 않는 조회 도구 + CLAUDE.md 한 줄 · 덧: 운영 점검 오탐 둘

우편함 「코드·운영 — 비밀값을 명령줄에 싣지 않는 조회 도구 + CLAUDE.md 한 줄 · 덧: 운영 점검 오탐 둘(income_table_rows 「-」 줄 · target_youth_marital 원문 정의)」 · 백로그 42b8aaa7e155810b97c4f45844ef0955 · 사용자 화면 0 · DB 쓰기 0 · DDL 0.

- 0장: 12-03 분석 5회차 노출 = scratchpad 도구 `fa.py`가 Vault `cron_secret_v2` 값을 curl 명령줄 인자(`-H 'x-cron-secret: …'`)로 넘겨 `ps` 출력에 찍힘. 저장소의 비밀 호출 자리: `scripts/test-login.mjs` · `scripts/drive-dup-candidates.py`는 DB `net.http_post` + Vault(컨테이너에 비밀 0) · `.github/workflows/deploy-functions.yml` 140행 curl `-H "Authorization: Bearer ${SUPABASE_ACCESS_TOKEN}"`(Actions 러너 · 로그 가림 — 이번에 고치지 않음). 스킬(analysis v11.13 · reverify v5.15 · routine v2.19)은 fetch-attachment 호출 명령 꼴을 지시하지 않는다 — 세션이 손으로 짓는 자리.
- 새 도구 `scripts/zf-call.py`: `ef <함수> --query … --secret-from-vault | --secret-stdin | (환경 변수 ZF_CRON_SECRET)` · `sql 파일.sql`. 하위 프로세스 0(urllib) · 헤더 출력 0 · 응답·오류의 비밀 가림 · 쿼리에 비밀이 섞이면 멈춤. 시험 `scripts/zf-call.test.py` 17/17(가짜 비밀값이 ps·stdout·stderr 0회 · 대조군: 인자에 실으면 ps가 잡음). 실호출: `sql` 201 · `ef fetch-attachment` Vault 길 400(「url 파라미터가 없다」 = 인증 통과) · 틀린 값 401.
- `CLAUDE.md` 컨테이너 메모 한 줄: 비밀값을 명령줄 인자에 싣지 않는다 — `scripts/zf-call.py`로.
- 덧 ① `income_table_rows`(`.github/health/income-table.mjs`): 괄호 덧말 줄(「1인가구(20%p↑) :」) 읽음 · 「-」 칸만 있는 줄도 줄로 셈 · 「… 가구원수별 …」 소제목 줄에서 새 표. 운영 DB 같은 SQL 대조: 전 = ⚠️ 후보 1(GH_864) · 알고 있음 1(21482_1) · 본 행 35 → 후 = ℹ️ 후보 0 · 알고 있음 1(21482_1 그대로) · 본 행 35. 시험 20/20.
- 덧 ② `target_youth_marital`(`.github/health/ops-check.mjs` ㉒): 걸린 갈래 공고의 청년 낱말 정책 행에 혼인 낱말이 하나도 없으면 ℹ️. 전 = ⚠️ 1갈래(…21155) → 후 = ⚠️ 0 · ℹ️ 1(…21155). 혼인 조건이 있는 청년 갈래 26은 모두 정의 행에 혼인 낱말 있음(같은 규칙으로 셈 — 다른 열린 카드 판정 변화 0).
- ⑩-5 운영 감시 두 줄 고침.
