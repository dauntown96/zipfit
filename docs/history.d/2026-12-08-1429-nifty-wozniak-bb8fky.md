# 2026-12-08 — 코드·운영 12-08 넷째 덧: 보안 권고 허용 목록에 listing_analysis_done_ids

#1495 적용 뒤 main health-ops(실행 47994081990 · 14:25 KST) `sec_advisor` ⚠️ 2 — 새 SECURITY DEFINER `listing_analysis_done_ids()`(anon·authenticated 실행)가 Supabase 보안 권고에 잡힘.
같은 꼴의 `listing_pending_rechecks`(2026-11-23)처럼 `.github/health/security-allowlist.json`에 intended 두 줄을 더했다(공고 id만 내는 함수 · 개인정보 없음 · search_path 고정).
우편함 「코드·운영 — 12-08 넷째(목록 RPC 단독 · 원칙 29)」(4308aaa7e15581a8ae1a).
