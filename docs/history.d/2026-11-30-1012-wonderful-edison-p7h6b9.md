# 2026-11-30 — 코드·운영 스물여덟째 할 일 2: health-ops 트리거 사본 대조(trg_copy)

- 새 점검 줄 `trg_copy`(health-ops · `fn_copy` 옆 · 읽기만): public·zipfit_ops 비내부 트리거의 `pg_get_triggerdef` 줄 md5 ↔ `supabase/rpc/triggers.sql` 「CREATE TRIGGER」 줄 md5(끝 「;」·빈칸 무시). 사본 없는 트리거 · 트리거 없는 사본 · 꺼진 트리거(`tgenabled D`) · 사본 같은 줄 두 번이 걸린다.
- 판정 `.github/health/trigger-copy.mjs` · 시험 `trigger-copy.test.mjs` 8/8 · `gate.mjs` HARD(멈춤 — `fn_copy`와 같은 까닭: 분석이 쓰는 표의 보호 트리거가 저장소가 아는 것과 다르면 검증하지 않은 정의 위에 쓰게 된다).
- 실 DB(10:2x KST): 트리거 9 = 사본 9 → 통과. 사본 한 줄(`trg_user_profiles_updated_at` BEFORE → AFTER)을 바꾸면 실패(DB 쪽 · 사본 쪽 두 줄 걸림).
- `supabase/rpc/README.md` triggers.sql 줄에 대조 사실 한 줄.
- 우편함 「코드·운영 — 스물여덟째」(4248aaa7e1558148b4a8) 할 일 2 · 백로그 「트리거 정의는 사본 대조 밖이다」(3eb8aaa7e155813f8e69).
