# 2026-12-07 — 코드·운영: 세대 목록 상태 「무작위 동·호 추첨」 규칙 + 비밀 가드 훅 + 불변식 V29(세대 비고 우리 문장 꼴)

우편함 「코드·운영 — ① 세대 목록 상태 규칙: 「무작위 추첨으로 선정된 동·호」면 unit_fixed_at NULL ② 비밀 노출 재발 방지 2차(PreToolUse 훅 · secret scanning) ③ 세대 비고 「우리 문장」 꼴 불변식 — 화면 0 · 병합까지」. 사용자 화면 0(화면이 이 칸을 읽는 표시층 #1459 미병합).

## 1. `supabase/migrations/2026-12-07_04_unit_list_state_random_lot.sql`

- `public.unit_list_state_eval(text)` 한 줄: 순번 근거 행(seq)에 「무작위 추첨으로 선정된 동·호」가 있으면 unit_fixed_at · unit_fixed_policy_id = NULL · unit_list_state · unit_list_policy_id 그대로. 사본 `supabase/rpc/unit_list_state_eval.sql` = pg_get_functiondef(md5 591fe67f…) · ACL 그대로.
- 대상 실측: unit_fixed_at = 계약 573행 중 근거에 「무작위」 67행(모두 listed · 문장 하나 「당첨자는 무작위 추첨으로 선정된 동·호의 주택을 계약체결합니다」).
- 되돌리기 전용 셈: 소급 2,360 id 를 120씩 20요청 — 바뀐 행 = 67행 전부 · 67 밖 0.
- 병합 뒤 채움은 관리 API 데이터 쓰기 `unit_list_state_fill(67 id)` — 매시 cron 은 바뀐 행만 봐서 규칙 변경을 스스로 잡지 않는다.

## 2. 비밀 가드 훅 `.claude/hooks/secret-guard.py` + `.claude/settings.json` PreToolUse(Bash) 등록

- 막음: 낱말 decrypted_secret · x-cron-secret(조각 첫 낱말이 grep · rg · git 이거나 zf-call 조각이면 통과) · `Authorization: Bearer` 뒤 리터럴 토큰 · 명령 치환 · 변수(같은 명령이 public-anon-key.txt 를 읽으면 통과) · sk- · sbp_ · sb_secret_ · ghp_ · gho_ · github_pat_ · role≠anon JWT.
- `--self-test` 10/10(막힘 5 · 통과 5 — zf-call ef · zf-call sql · 공개 anon 키 리터럴 curl · anon 키 파일 변수 curl · grep).
- 이 세션(두 저장소)에서 탐침 echo 가 막히지 않음 — 두 저장소 세션(루틴 · 분석 묶음)에서는 저장소 훅이 돌지 않는다(2026-10-12 기록과 같음). CLAUDE.md 비밀 줄에 훅 한 줄.
- secret scanning · push protection: `security_and_analysis` = null(토큰 권한 밖) · `secret-scanning/alerts` 프록시 403 — 확인 불가.

## 3. 불변식 `supabase/invariants/v3.38.sql` — V29

- 세대 비고에 ⚠️ · 표기 주의 · 확인 · 추정 · 임의 · 반영 · 유지(운영 점검 ℹ️ unit_note_ours 정규식에서 「별도 존재」만 뺌 — 원문 예비자 수 줄 11공고 33행) · 길잡이 「확인해 주세요」를 지운 뒤 본다(…20627).
- 작성 때 위반 0(전체 실행 16초) — 요청서의 임시 허용 …20386 · …20794 · …20360 은 같은 시각 분석 묶음 5회차가 이미 고쳐 넣지 않았다.
