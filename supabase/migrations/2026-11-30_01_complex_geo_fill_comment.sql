-- 단지 좌표 전 단지 채움 cron 명령 안 옛 주석을 지금 창으로(2026-11-30 · 우편함 「코드·운영 — 스물여덟째」 4).
--   「— KST 09~20시 시간당 3번 ·」 → 「— 하루 내내 시간당 3번(2026-11-25 넓힘) ·」 — 주석 한 줄만. 일정('8,28,44 * * * *')·active·호출(EF · 한 런 · 시간 초과)은 그대로.
--   2026-11-25_07 이 일정만 바꾸고 명령은 md5 대조(health-ops cron_names)를 지키려 그대로 뒀다 — 이번에 docs/cron-jobs.sql 블록을 같은 PR에서 고쳐 대조를 지킨다.
--   가드: 일정 '8,28,44 * * * *' ∧ active ∧ 명령 md5 = 60e7706a2122c0db72f8fa52f384ad10(지금 사본) ∧ 옛 주석 정확히 한 번 · 적용 뒤 md5 = 73e5d7b10fe65aaab0938f07d7b3c9ea(새 사본) ∧ 일정·active 그대로.
-- 되돌리기: 같은 꼴로 새 주석 → 옛 주석(cron.alter_job command := replace(…)) + docs/cron-jobs.sql 되돌림.
DO $$
declare
  j record;
  old_c constant text := '— KST 09~20시 시간당 3번 ·';
  new_c constant text := '— 하루 내내 시간당 3번(2026-11-25 넓힘) ·';
begin
  select jobid, schedule, active, command into j from cron.job where jobname = 'zipfit-complex-geo-fill-complex';
  if j.jobid is null or j.schedule <> '8,28,44 * * * *' or not j.active then
    raise exception 'GUARD zipfit-complex-geo-fill-complex missing · schedule changed · or inactive';
  end if;
  if md5(j.command) <> '60e7706a2122c0db72f8fa52f384ad10' then
    raise exception 'GUARD command md5 % ≠ copy', md5(j.command);
  end if;
  if (length(j.command) - length(replace(j.command, old_c, ''))) / length(old_c) <> 1 then
    raise exception 'GUARD old comment not exactly once';
  end if;
  perform cron.alter_job(j.jobid, command := replace(j.command, old_c, new_c));
  select jobid, schedule, active, command into j from cron.job where jobname = 'zipfit-complex-geo-fill-complex';
  if md5(j.command) <> '73e5d7b10fe65aaab0938f07d7b3c9ea' or j.schedule <> '8,28,44 * * * *' or not j.active then
    raise exception 'GUARD after: md5 % · schedule % · active %', md5(j.command), j.schedule, j.active;
  end if;
end $$;
