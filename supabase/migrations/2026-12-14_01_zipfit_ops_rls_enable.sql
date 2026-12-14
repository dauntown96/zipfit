-- zipfit_ops 14표 RLS 켜기(2026-12-14 · 우편함 「코드·운영 — zipfit_ops RLS 조사 + 출산 소득 예외 6 (12-14)」 · 다운님 결정 12-14 11:34 KST)
--   조사(같은 페이지): 14표 모두 공개 키로 닿지 않는다 — API 노출 스키마 = public,graphql_public · 스키마 USAGE = postgres만 ·
--   표 권한 = 소유자 postgres만. 쓰는 쪽 = 관리 API(점검 · migrate.py) · pg_cron(postgres) · postgres 소유 정의자 함수.
--   소유자는 RLS를 건너뛰므로(FORCE 없음) 위 길은 그대로다 — 이 파일은 방어선만 더한다(뒷날 노출·권한 실수 때 0행).
--   🔴 FORCE ROW LEVEL SECURITY 는 쓰지 않는다(소유자에게도 걸려 점검·cron·정의자 함수가 0행이 된다) · 정책 없음.
--   선례: zipfit_ops.schema_migrations — 이미 RLS 켜짐 · 정책 0 · migrate.py 가 매 병합 읽고 쓴다.
--   되돌리기: 새 마이그레이션에서 같은 14표에 `alter table zipfit_ops.<표> disable row level security;`
alter table zipfit_ops.admins enable row level security;
alter table zipfit_ops.complex_link_runs enable row level security;
alter table zipfit_ops.edge_request_daily enable row level security;
alter table zipfit_ops.host_probe_log enable row level security;
alter table zipfit_ops.instance_metrics_log enable row level security;
alter table zipfit_ops.intended_drops enable row level security;
alter table zipfit_ops.irreplaceable_counts enable row level security;
alter table zipfit_ops.list_rpc_probe_log enable row level security;
alter table zipfit_ops.listing_hides enable row level security;
alter table zipfit_ops.project_self enable row level security;
alter table zipfit_ops.rent_sqm_quartiles enable row level security;
alter table zipfit_ops.secret_expiry_external enable row level security;
alter table zipfit_ops.usage_ua_daily enable row level security;
alter table zipfit_ops.z1_site_move_log enable row level security;
