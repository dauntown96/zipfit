# 2026-12-14 — 코드·운영 — saved_announcements anon SELECT 거두기 + zipfit_ops 보안 권고 허용 목록

다운님 승인 12-14 12:11(꼭집 채널 🟡 5 「네 권장대로」) · 우편함 「코드·운영 — saved_announcements 권한 확인 (12-14)」 · 「코드·운영 — zipfit_ops RLS 조사 + 출산 소득 예외 6 (12-14)」.

- 마이그레이션 `2026-12-14_02_saved_announcements_anon_select_revoke.sql` — `revoke select on public.saved_announcements from anon;`(조사 판정은 「막혀 있음」 · RLS 한 겹 → 권한까지 두 겹 · 화면은 찜을 로그인 토큰으로만 부른다).
- 불변식 v3.43 — V31 허용 목록에 역할 칸 · saved_announcements = authenticated 만(적용 전 4 → 뒤 0). 로컬 check: 표 다시 쓰기 0 · 운영 지문 같음.
- `.github/health/security-allowlist.json` — `rls_enabled_no_policy_zipfit_ops_*` 14줄(intended · #1566 정책 없이 RLS 만 켠 것이 의도). 병합 뒤 ops 3869 sec_advisor ⚠️ 14건의 원인 · 관리 API advisors/security 실측 77건 중 허용 목록 밖 0.
