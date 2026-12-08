-- pg_cron 잡 사본 — 정본은 DB `cron.job` (뽑은 시각 2026-10-21 15:30 KST · pg_cron 1.6.4 · 23잡 · 2026-11-02 대조 23잡 일치 뒤 24째 zipfit-purge-cron-run-details(jobid 71) · 2026-11-02 25째 zipfit-purge-collection-run-log 더함 → 25잡 · 2026-11-09 재추출 29잡 일치(26째 purge-lh-file-fetch-log 84 · 빠졌던 gh-observe 75 · collect-lh-cutoff 78 · collect-lh-notices 82 더함))
-- 🔵 2026-11-19(서울 이전 준비 ①) — EF 를 부르는 14잡의 주소는 `public.ops_project_url() || '/functions/v1/…'`(값 = zipfit_ops.project_self 한 행) — ref 글자 0 · 새 DB 에서는 그 행을 먼저 새 ref 로.
-- 2026-10-21 신설 (우편함 「코드·운영 — 문서·SQL만(B): docs/cron-jobs.sql … + docs/ops-audit.sql …」 · 근거 조사 「런칭 전 점검 ① Supabase」 회신 ② · claude.ai 판정 1).
-- 왜: 백업(zipfit-backup backup.yml)은 public·zipfit_ops 만 덤프한다 — cron 스키마는 담기지 않아, DB를 복원해도 자동화(수집 · 분석 발송 · 점검 · 백업 깨우기)가
--   살아나지 않는다. 수집 잡 4·8·11·12·13 은 만든 SQL도 저장소에 없었다. 이 파일이 그 구멍을 메운다.
--
-- 🔴 이 파일은 사본이다 — 정본은 DB `cron.job`. 잡을 더하거나 바꾸거나 지우는 PR은 이 파일을 같은 PR에서 고친다(새로 뽑아 덮어쓴다 · 아래 「뽑은 SQL」).
-- 🔴 비밀값은 없다 — command 안 비밀은 전부 Vault 참조(`vault.decrypted_secrets where name = '…'`)이고, 글자로 박힌 값 0(뽑을 때 검사:
--    JWT · Bearer · 키=값 · 토큰 접두 · 40자 넘는 영숫자 줄 — 23잡 모두 0). 값이 박힌 잡이 생기면 그 잡은 이름·주기만 적고 command 를 비운다.
-- 「DB = 사본」 대조 점검(health-ops)은 아직 없다 — 런칭 뒤(G1 보호 · claude.ai 판정 2026-10-21). 손 대조는 맨 아래 「대조」 SELECT.
--
-- 뽑은 SQL(관리 API `/database/query` · 읽기 전용 · 결과 그대로 이 파일로 — 손으로 옮기지 않는다):
--   select json_agg(json_build_object('jobid',jobid,'jobname',jobname,'schedule',schedule,'active',active,'command',command) order by jobid) from cron.job;
--
-- 복구 때 쓰는 순서(새 프로젝트 · 덤프 복원 뒤):
--   1. 확장: pg_cron · pg_net · supabase_vault 를 켠다(cron.schedule · net.http_post · vault.decrypted_secrets 가 있어야 한다).
--   2. Vault 비밀 먼저 — 이름(값은 저장소 어디에도 없다 · 다운님이 넣는다): cron_secret_v2 · github_actions_dispatch_token ·
--      zipfit_routine_fire_url · zipfit_routine_fire_token · gdrive_client_id · gdrive_client_secret · gdrive_refresh_token
--      (잡 command 가 직접 읽는 것은 cron_secret_v2 하나 · 나머지는 잡이 부르는 함수가 읽는다 — ops_health_dispatch · ops_screen_dispatch ·
--      ops_backup_dispatch · ops_backup_poll(github_actions_dispatch_token) · analysis_dispatch_tick(zipfit_routine_fire_*) ·
--      gdrive_* 는 EF 비밀과 함께 쓰는 사본).
--   3. 덤프 복원으로 public·zipfit_ops 함수가 있어야 한다(잡 대부분이 함수 하나를 부른다).
--   4. 이 파일을 postgres 역할로 한 번 돌린다 — `cron.schedule(이름, 주기, 명령)`은 같은 이름이 있으면 그 잡을 고쳐 쓴다(다시 돌려도 겹치지 않는다).
--      ⚠️ jobid 는 새로 매겨진다(아래 주석의 jobid 는 뽑은 때 번호 — 문서·점검이 jobid 로 부르는 곳이 있으면 이름으로 바꿔 찾는다).
--   5. 주기는 UTC 다(Supabase pg_cron). 각 잡 머리 주석에 KST 를 적었다.
--   6. 끝에 「대조」 SELECT 로 25잡 · command md5 가 이 파일과 같은지 본다.


-- jobid 4 · zipfit-collect-announcements · '*/10 0-9 * * *' = KST 09:00~18:50 10분마다 · active=true · command md5 1b05dfd89128e9009ca67f0afe2c79a2
select cron.schedule('zipfit-collect-announcements', '*/10 0-9 * * *', $cmd$
  -- 🔴 시크릿을 이 명령에 평문으로 박지 않는다. Vault에서 실행 시점에 읽는다.
  -- cron.job은 anon에 SELECT 권한이 붙어 있어(스키마 USAGE가 없어 현재는 도달 불가하나)
  -- 명령문에 값을 남기면 그 권한 하나가 풀리는 순간 그대로 노출된다.
  SELECT net.http_post(
    url := public.ops_project_url() || '/functions/v1/collect-announcements',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret_v2')),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
$cmd$);

-- jobid 8 · zipfit-collect-sh-announcements · '0 0,3,6,9 * * *' = KST 09·12·15·18시 · active=true · command md5 c2da055fdd29036e24d533c5452af9ac
select cron.schedule('zipfit-collect-sh-announcements', '0 0,3,6,9 * * *', $cmd$
  -- 시크릿은 Vault에서 실행 시점에 읽는다(jobid 4와 동일한 이유).
  SELECT net.http_post(
    url := public.ops_project_url() || '/functions/v1/collect-sh-announcements?mode=collect',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret_v2')),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
$cmd$);

-- jobid 11 · zipfit-collect-rental-stats · '0 18 * * 0' = KST 월 03:00 · active=true · command md5 bf19fbe83dfaaaab3aae4ca3f7053fe3
select cron.schedule('zipfit-collect-rental-stats', '0 18 * * 0', $cmd$
  -- 시크릿은 Vault에서 실행 시점에 읽는다(jobid 4와 동일한 이유).
  SELECT net.http_post(
    url := public.ops_project_url() || '/functions/v1/collect-rental-stats',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret_v2')),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
$cmd$);

-- jobid 12 · zipfit-collect-announcements-warmup · '40,50 23 * * *' = KST 08:40·08:50 · active=true · command md5 1b05dfd89128e9009ca67f0afe2c79a2
select cron.schedule('zipfit-collect-announcements-warmup', '40,50 23 * * *', $cmd$
  -- 🔴 시크릿을 이 명령에 평문으로 박지 않는다. Vault에서 실행 시점에 읽는다.
  -- cron.job은 anon에 SELECT 권한이 붙어 있어(스키마 USAGE가 없어 현재는 도달 불가하나)
  -- 명령문에 값을 남기면 그 권한 하나가 풀리는 순간 그대로 노출된다.
  SELECT net.http_post(
    url := public.ops_project_url() || '/functions/v1/collect-announcements',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret_v2')),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
$cmd$);

-- jobid 13 · zipfit-collect-announcements-night · '0 18 * * *' = KST 03:00 · active=true · command md5 1b05dfd89128e9009ca67f0afe2c79a2
select cron.schedule('zipfit-collect-announcements-night', '0 18 * * *', $cmd$
  -- 🔴 시크릿을 이 명령에 평문으로 박지 않는다. Vault에서 실행 시점에 읽는다.
  -- cron.job은 anon에 SELECT 권한이 붙어 있어(스키마 USAGE가 없어 현재는 도달 불가하나)
  -- 명령문에 값을 남기면 그 권한 하나가 풀리는 순간 그대로 노출된다.
  SELECT net.http_post(
    url := public.ops_project_url() || '/functions/v1/collect-announcements',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret_v2')),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
$cmd$);

-- jobid 14 · zipfit-purge-usage-events · '0 15 * * *' = KST 00:00 · active=true · command md5 e294438a5e2e4adcc938dc849f666e66 · 2026-11-10 의견 1년 삭제 한 문장(마이그레이션 2026-11-10_02)
select cron.schedule('zipfit-purge-usage-events', '0 15 * * *', $cmd$
  -- 처리방침 「서비스 이용 기록은 수집일로부터 1년간 보관한 뒤 파기합니다」를 지키는 장치.
  -- 🔴 삭제 기준에는 유예를 두지 않는다 — 유예를 두면 약속한 1년을 넘겨 보관하게 된다.
  --    유예는 감시(불변식 V8) 쪽에 둔다: 잡이 며칠 밀려도 경보가 깜빡이지 않게.
  -- occurred_at 인덱스가 있어 범위 삭제가 싸다. 시크릿이 필요 없는 순수 DELETE다.
  DELETE FROM public.usage_events WHERE occurred_at < now() - interval '1 year';
  -- 2026-10-09 — 검색어 원문(props.q)은 90일 뒤 걷는다. 행은 남긴다(검색 횟수는 1년).
  UPDATE public.usage_events
     SET props = (props - 'q') || '{"q_expired":true}'::jsonb
   WHERE event = 'search' AND props ? 'q' AND occurred_at < now() - interval '90 days';
  -- 2026-10-26 — 의견은 받은 날부터 1년(처리방침 1 · 7). 유예 없음(위와 같은 이유).
  DELETE FROM public.user_feedback WHERE received_at < now() - interval '1 year';
  $cmd$);

-- jobid 16 · zipfit-purge-sh-run-log · '10 15 * * *' = KST 00:10 · active=true · command md5 728b7a58b36d1b12860efd4113c6ee65
select cron.schedule('zipfit-purge-sh-run-log', '10 15 * * *', $cmd$
  -- SH 수집 런 로그 보관 90일. 하루 4행이라 1년치도 1,460행에 불과하지만,
  -- 🔴 「정한다」를 말로만 두지 않으려고 잡으로 강제한다.
  -- 🔴 90일은 문턱보다 훨씬 길어야 한다 — 미검출 횟수는 이 표의 run_at 을 세어 구하므로,
  --    보관 기간이 문턱보다 짧으면 셀 수가 없다(현재 후보 문턱은 연속 8회 = 만 2일).
  -- 시크릿이 필요 없는 순수 DELETE다. jobid 14(KST 자정)와 10분 떼어 둔다.
  DELETE FROM public.sh_collection_run_log WHERE run_at < now() - interval '90 days';
  $cmd$);

-- jobid 17 · zipfit-sh-close-missing · '20 0,3,6,9 * * *' = KST 09·12·15·18시 20분 · active=true · command md5 b0d13bf7ee1dcf0b985d5a71788ce9fe
select cron.schedule('zipfit-sh-close-missing', '20 0,3,6,9 * * *', $cmd$
  -- SH 자동 마감. 🔴 문턱은 여기 없다 — sh_close_missing() 의 기본값 8이 유일한 자리다.
  -- SH 수집(jobid 8, 00/03/06/09 UTC) 20분 뒤에 돈다: 그 회차 런 로그가 이미 쓰여 있다.
  -- 🔵 수집이 멈추면 성공한 런이 안 늘어 미검출 횟수도 안 늘고, 그래서 아무것도 안 닫힌다.
  --    안전성은 스케줄이 아니라 판정식이 준다.
  SELECT public.sh_close_missing();
  $cmd$);

-- jobid 19 · zipfit-collect-lh-promo · '5,35 0-9 * * *' = KST 09:05~18:35 30분마다 · active=true · command md5 a4750d6f4a07ad2d7cef762d17cd15aa
select cron.schedule('zipfit-collect-lh-promo', '5,35 0-9 * * *', $cmd$
  -- 시크릿은 Vault에서 실행 시점에 읽는다(jobid 4와 동일한 이유).
  SELECT net.http_post(
    url := public.ops_project_url() || '/functions/v1/collect-lh-promo?mode=collect',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret_v2')),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000
  );
$cmd$);

-- jobid 22 · zipfit-refresh-post-links · '3-59/10 * * * *' = 10분마다(3분부터) · active=true · command md5 2542fde540161b5f7290ae1e6f330019
select cron.schedule('zipfit-refresh-post-links', '3-59/10 * * * *', $cmd$select public.refresh_announcement_post_links()$cmd$);

-- jobid 28 · zipfit-analysis-dispatch · '6-59/10 * * * *' = 10분마다(6분부터) · active=true · command md5 b9749b17da922f91d40b64e4ae3b3502
select cron.schedule('zipfit-analysis-dispatch', '6-59/10 * * * *', $cmd$select public.analysis_dispatch_tick()$cmd$);

-- jobid 30 · zipfit-collect-lh-images · '17,47 0-9 * * *' = KST 09:17~18:47 30분마다 · active=true · command md5 15c273dad58ac0438886d86246b4688f
select cron.schedule('zipfit-collect-lh-images', '17,47 0-9 * * *', $cmd$
  SELECT net.http_post(
    url := public.ops_project_url() || '/functions/v1/collect-lh-images?mode=collect',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret_v2')),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000
  );
$cmd$);

-- jobid 33 · zipfit-health-ops-dispatch · '25,55 * * * *' = 매시 25·55분 · active=true · command md5 289a2354c776f59169edc9f2d2e89008
select cron.schedule('zipfit-health-ops-dispatch', '25,55 * * * *', $cmd$ select public.ops_health_dispatch(); $cmd$);

-- jobid 37 · zipfit-health-screen-dispatch · '50 23 * * *' = KST 08:50 · active=true · command md5 5f8b329a9dd78b216952499821f42abb
select cron.schedule('zipfit-health-screen-dispatch', '50 23 * * *', $cmd$ select public.ops_screen_dispatch(); $cmd$);

-- jobid (적용 뒤) · zipfit-health-screen-dispatch-pm · '10 8 * * *' = KST 17:10 · 2026-12-02 마흔넷째 7(마이그레이션 2026-12-02_02) · 명령은 위 잡과 같다
select cron.schedule('zipfit-health-screen-dispatch-pm', '10 8 * * *', $cmd$ select public.ops_screen_dispatch(); $cmd$);

-- jobid 39 · zipfit-check-source-pages · '30-50/5 11,21 * * *' = KST 20:30~20:50 · 06:30~06:50 5분마다 · active=true · command md5 d96a97e34f329a21e0c02a73882c1698
select cron.schedule('zipfit-check-source-pages', '30-50/5 11,21 * * *', $cmd$
  SELECT net.http_post(
    url := public.ops_project_url() || '/functions/v1/check-source-pages?mode=collect',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret_v2')),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000
  );
$cmd$);

-- jobid 45 · zipfit-uptime-ping · '*/10 * * * *' = 10분마다 · active=true · command md5 1237fa5728053b465fe58e1e3dd553e8
select cron.schedule('zipfit-uptime-ping', '*/10 * * * *', $cmd$ select public.ops_uptime_ping(); $cmd$);

-- jobid 50 · zipfit-backup-dispatch · '0 18 * * *' = KST 03:00 · active=true · command md5 411756841e9285f3852937e88bd31cdb
select cron.schedule('zipfit-backup-dispatch', '0 18 * * *', $cmd$ select public.ops_backup_dispatch('backup.yml'); $cmd$);

-- jobid 51 · zipfit-heartbeat-dispatch · '40 18 * * *' = KST 03:40 · active=true · command md5 66c901679cb869014303bc06ef53583c
select cron.schedule('zipfit-heartbeat-dispatch', '40 18 * * *', $cmd$ select public.ops_backup_dispatch('heartbeat.yml'); $cmd$);

-- jobid 54 · zipfit-backup-poll · '12 * * * *' = 매시 12분 · active=true · command md5 bcd5d0bca5cb74801dc0936c697c98a5
select cron.schedule('zipfit-backup-poll', '12 * * * *', $cmd$
  -- zipfit-backup backup.yml 실행 기록 수집(2026-10-11 고지 회차 2 · 10) — health-ops backup 이 ops_backup_seen 을 읽는다.
  select public.ops_backup_poll();
$cmd$);

-- jobid 57 · zipfit-purge-stale-sessions · '10 15 * * *' = KST 00:10 · active=true · command md5 df78fb88f7fb3293e51975a614c52f3c
select cron.schedule('zipfit-purge-stale-sessions', '10 15 * * *', $cmd$select zipfit_ops.purge_stale_auth_sessions(30)$cmd$);

-- jobid 60 · zipfit-check-source-pages-new-sh · '10 0,3,6,9 * * *' = KST 09·12·15·18시 10분 · active=true · command md5 8d4ac2a32f511e87aac2db1ff16a955d
select cron.schedule('zipfit-check-source-pages-new-sh', '10 0,3,6,9 * * *', $cmd$
  SELECT net.http_post(
    url := public.ops_project_url() || '/functions/v1/check-source-pages?mode=collect&new=sh',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret_v2')),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000
  );
$cmd$);

-- jobid 67 · zipfit-net-purge-secrets · '*/5 * * * *' = 5분마다 · active=true · command md5 35b635192af36c82e3116eb432ccf1b3
select cron.schedule('zipfit-net-purge-secrets', '*/5 * * * *', $cmd$select zipfit_ops.net_purge_secret_responses()$cmd$);

-- jobid 68 · zipfit-list-rpc-probe · '5-59/10 * * * *' = 10분마다(5분부터) · active=true · command md5 0f147f2975b9c6b50731cc990d6d2727
select cron.schedule('zipfit-list-rpc-probe', '5-59/10 * * * *', $cmd$select zipfit_ops.list_rpc_probe()$cmd$);

-- jobid 71 · zipfit-purge-cron-run-details · '17 15 * * *' = KST 00:17 · active=true · command md5 b5fa07bbafad629a56302ddc9ab8a69c
--   2026-11-02 신설(supabase/migrations/2026-11-02_01_purge_cron_run_details.sql) — pg_cron 실행 기록 30일 보관(소비처 가장 긴 창 8일 · 그 파일 머리 주석).
select cron.schedule('zipfit-purge-cron-run-details', '17 15 * * *', $cmd$delete from cron.job_run_details where start_time < now() - interval '30 days'$cmd$);

-- jobid 73 · zipfit-purge-collection-run-log · '27 15 * * *' = KST 00:27 · active=true · command md5 bd14fc205549479e009d596f4fdb6fd2
--   2026-11-02 신설(supabase/migrations/2026-11-02_02_purge_collection_run_log.sql) — LH·MYHOME 수집 런 로그 90일 보관(소비처 가장 긴 창 7일 · 그 파일 머리 주석).
select cron.schedule('zipfit-purge-collection-run-log', '27 15 * * *', $cmd$delete from public.collection_run_log where run_at < now() - interval '90 days'$cmd$);

-- jobid 84 · zipfit-purge-lh-file-fetch-log · '37 15 * * *' = KST 00:37 · active=true · command md5 06790822244fc8eccb6f15a57c2ca6d5
--   2026-11-09 신설(supabase/migrations/2026-11-09_01_purge_lh_file_fetch_log.sql) — LH 첨부 문지기 기록 90일 보관(읽는 곳 · 문지기 재허락 뜻은 그 파일 머리 주석).
select cron.schedule('zipfit-purge-lh-file-fetch-log', '37 15 * * *', $cmd$delete from public.lh_file_fetch_log where at < now() - interval '90 days'$cmd$);

-- jobid 89 · zipfit-complex-link-pending · '41 * * * *' = KST 매시 41분 · active=true · command md5 0ffc740c96d15b4e9354d9b813e758bb
--   2026-11-12 신설(supabase/migrations/2026-11-12_04_complex_link_pending_cron.sql) — 새 분석 공고 세대 행 단지 잇기 안전망(zipfit_ops.complex_link_pending).
select cron.schedule('zipfit-complex-link-pending', '41 * * * *', $cmd$select zipfit_ops.complex_link_pending()$cmd$);

-- jobid 75 · zipfit-gh-observe · '31 0,3,6,9 * * *' = KST 09:31·12:31·15:31·18:31 · active=true · command md5 9ccc801a14136ef479d41d0ba45051f1
--   2026-11-03 신설(supabase/migrations/2026-11-03_04_gh_observe.sql) — GH 공고 목록 관찰만(announcements 쓰기 0) · 2026-11-09 사본 재추출로 더함.
select cron.schedule('zipfit-gh-observe', '31 0,3,6,9 * * *', $cmd$
  -- 시크릿은 Vault에서 실행 시점에 읽는다(다른 수집 잡과 같은 꼴). 관찰만 — announcements 쓰기 0.
  SELECT net.http_post(
    url := public.ops_project_url() || '/functions/v1/collect-gh-announcements?mode=observe',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret_v2')),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
$cmd$);

-- jobid ? · zipfit-collect-gh-announcements · '38 0,3,6,9 * * *' = KST 09:38·12:38·15:38·18:38 · active=true
--   2026-11-17 신설(supabase/migrations/2026-11-17_01_gh_collect_cron.sql) — GH 들이기: 마감일 있는 열린 GH 공고만 announcements 에 쓴다(관찰 75는 그대로).
select cron.schedule('zipfit-collect-gh-announcements', '38 0,3,6,9 * * *', $cmd$
  -- 시크릿은 Vault에서 실행 시점에 읽는다(다른 수집 잡과 같은 꼴). 마감일 있는 열린 GH 공고만 announcements 에 쓴다.
  SELECT net.http_post(
    url := public.ops_project_url() || '/functions/v1/collect-gh-announcements?mode=collect',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret_v2')),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
$cmd$);

-- jobid 78 · zipfit-collect-lh-cutoff · '13 20 * * 0' = KST 월 05:13(일 20:13 UTC) 주 1회 · active=true · command md5 848a5c493df2fb2e0528229c9bdad7af
--   2026-11-04 신설(supabase/migrations/2026-11-04_04_lh_cutoff_scores.sql) — LH 건설임대 당첨 합격점수 · 2026-11-09 사본 재추출로 더함.
select cron.schedule('zipfit-collect-lh-cutoff', '13 20 * * 0', $cmd$
  SELECT net.http_post(
    url := public.ops_project_url() || '/functions/v1/collect-lh-cutoff?mode=collect',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret_v2')),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000
  );
$cmd$);

-- jobid 82 · zipfit-collect-lh-notices · '13 1,4,7,10 * * *' = KST 10·13·16·19시 13분 · active=true · command md5 9104a8d8272d19eb0d819d69ca9fb950
--   2026-11-05 신설(supabase/migrations/2026-11-05_04_lh_notice_matches.sql) — LH 대상주택 공지 감지 · 2026-11-09 사본 재추출로 더함.
select cron.schedule('zipfit-collect-lh-notices', '13 1,4,7,10 * * *', $cmd$
  SELECT net.http_post(
    url := public.ops_project_url() || '/functions/v1/collect-lh-notices?mode=collect',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret_v2')),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
$cmd$);

-- jobid ? · zipfit-complex-geo-fill · '34 * * * *' = 매시 34분(KST xx:34) · active=true
--   2026-11-17 신설(supabase/migrations/2026-11-17_04_complex_geo_second_key.sql) — 세대 행 지번 꼴 주소를 juso 로 풀어 complex_geo 에 한 행 ·
--   대상 0 이면 EF 가 바깥을 부르지 않는다 · 순차 3초 간격 · 한 런 최대 6주소.
select cron.schedule('zipfit-complex-geo-fill', '34 * * * *', $cmd$
  -- 시크릿은 Vault에서 실행 시점에 읽는다(다른 수집 잡과 같은 꼴). 대상 0 이면 EF 가 바깥을 부르지 않는다.
  SELECT net.http_post(
    url := public.ops_project_url() || '/functions/v1/complex-geo-fill?mode=collect',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret_v2')),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000
  );
$cmd$);

-- jobid ? · zipfit-complex-geo-fill-complex · '8,28,44 * * * *' = 하루 내내 :08·:28·:44 · active=true
--   🔵 2026-11-25(supabase/migrations/2026-11-25_07_complex_geo_fill_all_day.sql) — 낮 창(0-11 UTC = KST 09~20시)을 하루 내내로 넓힘 · E0007 이 하루 1건이라도 나면 낮 창으로 되돌린다
--     (health-ops ℹ️ juso_e0007_24h · docs/data-sources.md 후보 9). 명령 안 주석은 2026-11-30(supabase/migrations/2026-11-30_01_complex_geo_fill_comment.sql)에 「하루 내내」로 고침 — 명령 md5 73e5d7b1….
--   2026-11-22 신설(supabase/migrations/2026-11-22_01_complex_geo_all_complexes.sql) — 단지 좌표 전 단지 채움(EF complex-geo-fill ?mode=complex ·
--   런마다 단지 ≤ 20 · 순차 3초 · 메모리 가용 300MB 아래면 대상 0) · 다 채우면 대상 0 으로 바깥 호출 0.
select cron.schedule('zipfit-complex-geo-fill-complex', '8,28,44 * * * *', $cmd$
  -- 단지 좌표 전 단지 채움(2026-11-22) — 하루 내내 시간당 3번(2026-11-25 넓힘) · 대상 0 이면 EF 가 바깥을 부르지 않는다. 시크릿은 Vault 에서 실행 시점에.
  SELECT net.http_post(
    url := public.ops_project_url() || '/functions/v1/complex-geo-fill?mode=complex',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret_v2')),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000
  );
$cmd$);

-- jobid ? · zipfit-host-probe · '7,37 1 * * *' = KST 10:07(쏘기) · 10:37(거두기) · active=true
--   2026-11-21 신설(supabase/migrations/2026-11-21_03_host_probe_daily.sql) — 지방공사 호스트 매일 관측(fetch-attachment host_probe · 서울 · 읽기만).
select cron.schedule('zipfit-host-probe', '7,37 1 * * *', $cmd$
  -- 지방공사 호스트 관측(읽기만) — 10:07 쏘기 · 10:37 거두기(같은 함수 · 오늘 첫 호출만 쏜다).
  SELECT zipfit_ops.host_probe_tick();
$cmd$);

-- jobid ? · zipfit-rent-sqm-quartiles · '19,49 * * * *' = 매 시 19·49분(30분) · active=true
--   2026-11-25 신설(supabase/migrations/2026-11-25_01_rent_sqm_quartiles.sql) — ㎡당 월세 시·도 × 유형 사분위 스냅숏을 통째로 갈아 끼운다
--   (zipfit_ops.rent_sqm_quartiles · 읽기 rpc get_rent_per_sqm_quartiles · 목록 함수 + 가격 요약 한 번 ≈ 1.3초 · 바깥 호출 0).
select cron.schedule('zipfit-rent-sqm-quartiles', '19,49 * * * *', $cmd$select zipfit_ops.rent_sqm_quartiles_refresh()$cmd$);

-- jobid ? · zipfit-dictionary-recheck-dispatch · '33 1 * * 2' = 화 KST 10:33 · active=true
--   2026-12-01 신설(supabase/migrations/2026-12-01_04_weekly_workflow_dispatch.sql) — 주거 사전 재계산(dictionary-recheck.yml)을 workflow_dispatch 로(GitHub schedule 은 예비).
select cron.schedule('zipfit-dictionary-recheck-dispatch', '33 1 * * 2', $cmd$ select public.ops_workflow_dispatch('dictionary-recheck.yml'); $cmd$);

-- jobid ? · zipfit-dict-gap-dispatch · '17 1 * * 1' = 월 KST 10:17 · active=true
--   2026-12-01 신설(같은 마이그레이션) — ⑨ 5장 사전 빈칸(dict-gap.yml)을 workflow_dispatch 로(GitHub schedule 은 예비).
select cron.schedule('zipfit-dict-gap-dispatch', '17 1 * * 1', $cmd$ select public.ops_workflow_dispatch('dict-gap.yml'); $cmd$);

-- jobid 86 · zipfit-unit-list-state-fill · '43 * * * *' = 매시 43분 · active=true
--   2026-12-07 신설(supabase/migrations/2026-12-07_02_unit_list_state_fill.sql) — 세대 목록 상태 칸 넷 채움(완료 계열 ∧ NULL · 지난 2일 바뀐 공고 · 근거 id 끊김 →
--   unit_list_state_fill · 소급 규칙 그대로 · 값이 같으면 쓰기 0 · 바깥 호출 0). 2026-12-07_03 에서 매일 KST 23:43 → 매시 43분.
select cron.schedule('zipfit-unit-list-state-fill', '43 * * * *', $cmd$select zipfit_ops.unit_list_state_fill_pending()$cmd$);

-- 대조(읽기 전용) — DB 의 잡이 이 파일과 같은지. 39행(2026-12-07) · 이름 · 주기 · active · command md5 가 위 주석과 같아야 한다.
--   빠진 잡(파일에 있는데 DB 에 없음)은 missing 행으로, 더 있는 잡(DB 에만 있음)은 extra 행으로 나온다.
-- select coalesce(j.jobname, f.n) jobname, j.schedule, j.active, md5(j.command) cmd_md5,
--        case when j.jobid is null then 'missing' when f.n is null then 'extra' else 'ok' end state
--   from cron.job j full join unnest(array['zipfit-collect-announcements', 'zipfit-collect-sh-announcements', 'zipfit-collect-rental-stats', 'zipfit-collect-announcements-warmup', 'zipfit-collect-announcements-night', 'zipfit-purge-usage-events', 'zipfit-purge-sh-run-log', 'zipfit-sh-close-missing', 'zipfit-collect-lh-promo', 'zipfit-refresh-post-links', 'zipfit-analysis-dispatch', 'zipfit-collect-lh-images', 'zipfit-health-ops-dispatch', 'zipfit-health-screen-dispatch', 'zipfit-health-screen-dispatch-pm', 'zipfit-check-source-pages', 'zipfit-uptime-ping', 'zipfit-backup-dispatch', 'zipfit-heartbeat-dispatch', 'zipfit-backup-poll', 'zipfit-purge-stale-sessions', 'zipfit-check-source-pages-new-sh', 'zipfit-net-purge-secrets', 'zipfit-list-rpc-probe', 'zipfit-purge-cron-run-details', 'zipfit-purge-collection-run-log', 'zipfit-purge-lh-file-fetch-log', 'zipfit-gh-observe', 'zipfit-collect-gh-announcements', 'zipfit-collect-lh-cutoff', 'zipfit-collect-lh-notices', 'zipfit-complex-link-pending', 'zipfit-complex-geo-fill', 'zipfit-host-probe', 'zipfit-complex-geo-fill-complex', 'zipfit-rent-sqm-quartiles', 'zipfit-dictionary-recheck-dispatch', 'zipfit-dict-gap-dispatch', 'zipfit-unit-list-state-fill']) f(n) on f.n = j.jobname
--  order by 1;
