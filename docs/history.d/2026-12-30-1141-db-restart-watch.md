# 2026-12-30 — DB 서버가 다시 켜지면 알리는 감시(1230 코드·운영 4)

12-30 10:41:40 KST에 DB 서버 전체가 정상 종료 없이 다시 켜졌고, 다운님이 화면 빈칸을 보고서야 알았다. 30분 점검(health-ops)에 `db_restart` 항목을 더했다.

- **남기는 것**: `zipfit_ops.instance_metrics_log.boot_at`(칸 하나) — 이미 받는 지표 본문의 `node_boot_time_seconds`. main 점검만 남긴다.
- **알리는 길**: ❌ 안 멈춤 → 이미 쓰는 `health-ops-soft` 이슈(열 때 다운님 언급) · 다음 통과 실행이 닫는다. ⚠️는 표에만 남아 아무에게도 가지 않아 쓰지 않았다. 그 라벨 이슈가 이미 열려 있으면 댓글만 달리고 언급은 없다.
- **한 번만**: 부팅 시각이 남은 마지막 기록과 견준다. 첫 기록·못 읽음은 세지 않고, 못 읽은 사이의 재부팅은 다음에 읽힌 회차가 알린다. 기준을 못 읽은 회차는 부팅 시각을 남기지 않는다.
- **흔들림**: 12-30 11:13~11:42 KST에 읽은 값이 모두 1798594900(0초). 시계 맞춤으로 움직일 수 있어 120초까지는 같은 것으로 본다.
- **DB 프로그램만 다시 켜짐**: `pg_postmaster_start_time()`이 직전 기록 뒤면 따로 알린다(칸 추가 0).
- **계속 못 읽음**: 90분 ⚠️ · 6시간 ❌.
- **시험**: `node .github/health/instance.test.mjs` 13/13(재부팅 없음 0 · 재부팅 1 · 다음 0 · 첫 기록·값 없음 0 · 12-30 10:30→11:00 기록 1). 쓰기를 막고 점검 전체를 앞뒤로 돌려 157항목 중 상태가 달라진 것은 `fn_copy` 하나(마이그레이션 적용 전이라 사본이 앞섬). 컨테이너 안 시험 DB(PostgreSQL 16)에서 적용·되돌리기 확인.
- **적용 차례**: 병합 하나로 둘 다 간다(병합 → `db-migrations` apply 약 1~3분). 어느 쪽이 먼저여도 점검은 돈다 — 칸이 없으면 `db_restart`가 ℹ️, 옛 점검 코드는 새 함수에서 NULL. 🔴 다만 병합과 apply 사이에 30분 점검이 돌면 `fn_copy`가 잠깐 실패해 루틴이 멈춘다 → 매시 :00~:20 또는 :32~:50에 병합한다.

되돌리기(새 마이그레이션 파일로 · 코드 되돌림과 같은 PR — 함수 정의 md5 a2e63539…로 돌아간다):

```sql
-- zipfit:function zipfit_ops.instance_metrics_record(jsonb) acl={postgres=X/postgres} secdef=false
CREATE OR REPLACE FUNCTION zipfit_ops.instance_metrics_record(p jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- 🔵 2026-10-17(우편함 「코드·운영 — 인스턴스 지표 정기 기록 …」 1) — health-ops(30분)가 관리 API 지표 끝점(베타 · Prometheus 본문)에서 고른 숫자만 넘긴다.
--   p = {scraped_at, mem_total, mem_available, swap_total, swap_free, committed_as, commit_limit, pswpin, pswpout,
--        cpu_user_s, cpu_system_s, cpu_iowait_s, cpu_idle_s, disk_root_read_b, disk_root_written_b, disk_data_read_b, disk_data_written_b}
--   (바이트 · 쪽 · 초 — 누적값은 원값 그대로 · 율은 zipfit_ops.instance_metrics_rates 가 이웃 행 차이로). 없는 키는 NULL.
--   🔴 숫자 칸만 — 본문·계열 원문·Auth 경로별 집계는 받지도 남기지도 않는다. 90일 지난 행은 여기서 지운다. 넣은 행 id 를 돌려준다.
declare v_id bigint;
begin
  insert into zipfit_ops.instance_metrics_log (scraped_at, mem_total, mem_available, swap_total, swap_free, committed_as, commit_limit,
         pswpin, pswpout, cpu_user_s, cpu_system_s, cpu_iowait_s, cpu_idle_s,
         disk_root_read_b, disk_root_written_b, disk_data_read_b, disk_data_written_b)
  values (coalesce((p->>'scraped_at')::timestamptz, now()),
          (p->>'mem_total')::bigint, (p->>'mem_available')::bigint, (p->>'swap_total')::bigint, (p->>'swap_free')::bigint,
          (p->>'committed_as')::bigint, (p->>'commit_limit')::bigint, (p->>'pswpin')::bigint, (p->>'pswpout')::bigint,
          (p->>'cpu_user_s')::double precision, (p->>'cpu_system_s')::double precision,
          (p->>'cpu_iowait_s')::double precision, (p->>'cpu_idle_s')::double precision,
          (p->>'disk_root_read_b')::bigint, (p->>'disk_root_written_b')::bigint,
          (p->>'disk_data_read_b')::bigint, (p->>'disk_data_written_b')::bigint)
  returning id into v_id;
  delete from zipfit_ops.instance_metrics_log where scraped_at < now() - interval '90 days';
  return v_id;
end
$function$;
alter table zipfit_ops.instance_metrics_log drop column boot_at;
```
