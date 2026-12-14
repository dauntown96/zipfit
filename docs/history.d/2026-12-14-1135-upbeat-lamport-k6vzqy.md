# 2026-12-14 — zipfit_ops 14표 RLS 켜기

- 다운님 결정(12-14 11:34 KST · 꼭집 채널 전달) · 우편함 「코드·운영 — zipfit_ops RLS 조사 + 출산 소득 예외 6 (12-14)」 정책안 그대로.
- `supabase/migrations/2026-12-14_01_zipfit_ops_rls_enable.sql` — 14표 `enable row level security`(FORCE 없음 · 정책 없음). 조사 근거: 공개 키로 닿는 길 0 · 소유자 postgres만 접근 → 깨지는 것 0 예상.
- 되돌리기: 같은 14표 `disable row level security` 새 마이그레이션.
