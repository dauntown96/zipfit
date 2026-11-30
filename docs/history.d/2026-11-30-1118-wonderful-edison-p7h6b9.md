# 2026-11-30 — 코드·운영 스물아홉째 할 일 2: 대화 세션 분석 쓰기 앞 대기열 가드(analysis_write_guard)

- 새 함수 `public.analysis_write_guard(p_ids text[], p_run_id bigint default null)` — 쓰기 0(읽기만) · service_role·postgres만. 대화 세션(분석 묶음·운영 데이터 쓰기)이 쓰기 트랜잭션 맨 앞에서 부른다: 쓸 공고(또는 같은 `title_dedup_key` 형제)가 `analysis_dispatch_queue` state `sent`·`claimed`면 예외 → 트랜잭션 통째 롤백. 루틴은 둘째 인자에 자기 run 번호 — 그 회차 몫은 통과 · 다른 회차 몫은 멈춤. 빈 배열은 멈춤.
- 계기: 2026-11-26 서림마을 — run 521 claimed 00:29 UTC ↔ D1 산물 00:33:56 UTC(백로그 4248aaa7e15581e48e77 · 이중 행 0 · 루틴이 알아챔).
- 실패 주입 시험(되돌리기 전용 · 가짜 회차 둘 · 대기열 두 줄): ① claimed 공고 멈춤 ② 같은 묶음 형제 멈춤 ③ sent 공고 멈춤 ④ 루틴 자기 claimed 통과 ⑤ 다른 회차 번호 멈춤 ⑥ 대기열에 없는 공고 통과 ⑦ 빈 배열 멈춤 ⑧ done 으로 바꾸면 통과 — 8/8 · 롤백 뒤 가짜 행 0.
- 사본 `supabase/rpc/analysis_write_guard.sql`(pg_get_functiondef 그대로 · md5 7251822…).
- 우편함 「코드·운영 — 스물아홉째」(4288aaa7e15581f188de) 할 일 2. 스킬 쓰기 꼴 한 줄은 claude.ai 몫(회신 ⑤).
