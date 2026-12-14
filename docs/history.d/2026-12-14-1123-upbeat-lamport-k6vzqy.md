# 2026-12-14 — 출산 소득 예외 6 등록 · zipfit_ops RLS 조사

- 꼭집 채널 요청(다운님 Allow 11:21 KST) · 우편함 「코드·운영 — zipfit_ops RLS 조사 + 출산 소득 예외 6 (12-14)」.
- `.github/health/ops-check.mjs` `BIRTH_INCOME_EXCEPT`에 6행 더함 — 1214 분석 묶음(PR #1560)이 원문으로 확인해 비운 완화 150% 열: …19101 정선신동·삼척도계 · …20746 2 · …20899 · …21025. 착수 때 조건 쿼리 9행 = 옛 예외 3 + 이 6(모두 income_pct 150) → 병합 뒤 birth_income_empty 0행 기대.
- zipfit_ops RLS 조사(읽기만 · 바꾼 것 0): 14표 RLS 꺼짐이나 API 노출 스키마 밖(db_schema public,graphql_public) · anon·authenticated·service_role 스키마 USAGE 없음 · 표 권한 0 · 소유자 postgres · 접근은 관리 API(점검)·cron(postgres)·정의자 함수(postgres 소유)뿐 → RLS를 켜도(FORCE 없이) 깨지는 것 0 · 정책안은 우편함 페이지.
