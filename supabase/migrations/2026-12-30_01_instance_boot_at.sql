-- zipfit:function zipfit_ops.instance_metrics_record(jsonb) acl={postgres=X/postgres} secdef=false
-- DB 서버 부팅 시각 칸(2026-12-30 · 우편함 「1230 코드·운영 4 — DB 서버가 다시 켜지면 알리는 감시」).
--   12-30 10:41:40 KST 에 DB 서버 전체가 정상 종료 없이 다시 켜졌고 다운님이 화면 빈칸을 보고서야 알았다.
--   ① zipfit_ops.instance_metrics_log.boot_at — 30분 점검(health-ops)이 지표 끝점에서 고른 서버 부팅 시각. 기존 행은 NULL(기본값 없는 칸이라 표를 다시 쓰지 않는다).
--   ② zipfit_ops.instance_metrics_record(jsonb) — p.boot_time_s(초)를 boot_at 에 넣는다. 없으면 NULL 이라 옛 점검 코드가 불러도 그대로 돈다.
-- 되돌리기: 이 PR 앞 커밋의 supabase/rpc/zipfit_ops/instance_metrics_record.sql 로 create or replace 뒤
--   alter table zipfit_ops.instance_metrics_log drop column boot_at;
alter table zipfit_ops.instance_metrics_log add column boot_at timestamptz;
comment on column zipfit_ops.instance_metrics_log.boot_at is
  'DB 서버 부팅 시각(2026-12-30 · node_boot_time_seconds) — main 점검만 남긴다 · NULL = 못 읽음·가지 실행·칸을 더하기 전. 직전 값보다 120초 넘게 뒤면 재부팅(health-ops db_restart).';

CREATE OR REPLACE FUNCTION zipfit_ops.instance_metrics_record(p jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- 🔵 2026-10-17(우편함 「코드·운영 — 인스턴스 지표 정기 기록 …」 1) — health-ops(30분)가 관리 API 지표 끝점(베타 · Prometheus 본문)에서 고른 숫자만 넘긴다.
--   p = {scraped_at, mem_total, mem_available, swap_total, swap_free, committed_as, commit_limit, pswpin, pswpout,
--        cpu_user_s, cpu_system_s, cpu_iowait_s, cpu_idle_s, disk_root_read_b, disk_root_written_b, disk_data_read_b, disk_data_written_b}
--   (바이트 · 쪽 · 초 — 누적값은 원값 그대로 · 율은 zipfit_ops.instance_metrics_rates 가 이웃 행 차이로). 없는 키는 NULL.
--   🔵 2026-12-30(우편함 「1230 코드·운영 4」) — boot_time_s(서버 부팅 시각 · 초)를 boot_at 에 남긴다. main 점검만 보낸다 · 없으면 NULL(재부팅 견줌의 기준이 되지 않는다).
--   🔴 숫자 칸만 — 본문·계열 원문·Auth 경로별 집계는 받지도 남기지도 않는다. 90일 지난 행은 여기서 지운다. 넣은 행 id 를 돌려준다.
declare v_id bigint;
begin
  insert into zipfit_ops.instance_metrics_log (scraped_at, mem_total, mem_available, swap_total, swap_free, committed_as, commit_limit,
         pswpin, pswpout, cpu_user_s, cpu_system_s, cpu_iowait_s, cpu_idle_s,
         disk_root_read_b, disk_root_written_b, disk_data_read_b, disk_data_written_b, boot_at)
  values (coalesce((p->>'scraped_at')::timestamptz, now()),
          (p->>'mem_total')::bigint, (p->>'mem_available')::bigint, (p->>'swap_total')::bigint, (p->>'swap_free')::bigint,
          (p->>'committed_as')::bigint, (p->>'commit_limit')::bigint, (p->>'pswpin')::bigint, (p->>'pswpout')::bigint,
          (p->>'cpu_user_s')::double precision, (p->>'cpu_system_s')::double precision,
          (p->>'cpu_iowait_s')::double precision, (p->>'cpu_idle_s')::double precision,
          (p->>'disk_root_read_b')::bigint, (p->>'disk_root_written_b')::bigint,
          (p->>'disk_data_read_b')::bigint, (p->>'disk_data_written_b')::bigint,
          to_timestamp((p->>'boot_time_s')::double precision))
  returning id into v_id;
  delete from zipfit_ops.instance_metrics_log where scraped_at < now() - interval '90 days';
  return v_id;
end
$function$;
