-- 운영 점검 ℹ️도 ops_health_findings 에 · 목록 함수 p_type 하위 유형 먼저(2026-12-02 · 우편함 「코드·운영 — 쉰한째」 1·2).
--   ① ops_health_findings.result CHECK 에 'info' 상수 추가(제약 바꿔 끼움 — 표 다시 쓰기 아님 · 검증 한 번 훑기만).
--   ② ops_health_record — status 'info' 항목도 result 'info' 행(reason 1000자 · 보관 7일 · 돌려주는 수는 경고·실패만).
--   ③ ops_status_board — findings 를 읽는 세 자리(list_user_fail · attach0 · screen_stall)를 result in ('warn','fail') 로(ℹ️ 행을 세지 않는다).
--   ④ get_announcements_deduped — p_type CASE 를 화면 classifyNoticeType 순서로(마지막 「 - 」 뒤 하위 유형 먼저) — 열린 목록 1,089 중 28행
--      (「공공분양(신혼희망) - 행복주택(신혼희망)」)이 분양주택 → 행복주택 · 나머지 같음(12-02 15:4x 옛 식 · 새 식 대조) · 인자 그대로(옛 캐시 화면 404 방지).
--   되돌리기: 네 함수를 supabase/rpc 이전 커밋 판으로 새 파일 · 제약을 ('warn','fail') 로(그 전에 result='info' 행 지움).
-- zipfit:function ops_health_record(jsonb) acl={postgres=X/postgres,service_role=X/postgres} secdef=false
-- zipfit:function ops_status_board() acl={postgres=X/postgres,authenticated=X/postgres} secdef=true
-- zipfit:function get_announcements_deduped(text,text,text) acl={=X/postgres,postgres=X/postgres,service_role=X/postgres,anon=X/postgres,authenticated=X/postgres} secdef=false
-- zipfit:anon select * from get_announcements_deduped()
-- zipfit:anon select * from get_announcements_deduped(null, '국민임대')
-- zipfit:anon select * from get_announcements_deduped(null, '행복주택')

alter table public.ops_health_findings drop constraint ops_health_findings_result_check;
alter table public.ops_health_findings add constraint ops_health_findings_result_check check (result = any (array['warn'::text, 'fail'::text, 'info'::text]));

CREATE OR REPLACE FUNCTION public.ops_health_record(p_result jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- health-ops(.github/health/ops-check.mjs)가 점검 끝에 부른다(2026-10-06 · 우편함 「코드 — 1-B …」 6) — 점검 스크립트의 유일한 DB 쓰기.
-- p_result = {at, run_url, ref, checks:[{id, name, status, value}]} — status 가 warn·fail 인 항목만 ops_health_findings 에 1행씩 넣는다.
-- 🔵 2026-10-06(우편함 「코드 — 1-C …」 3) — 실행마다(통과 포함) ops_health_runs 에 요약 1행(통과·경고·실패·건너뜀 수 · 실패·경고 id · ref · run URL).
--   「발송(ops_dispatch_log)했는데 요약 없음 = 점검 불능(관리 API를 못 썼다)」이 SQL 로 잡힌다.
-- 🔵 2026-10-18(우편함 「코드·운영 — 게이트 재는 장치」 ①) — p_result.kind = 'ops'(기본 · health-ops) | 'screen'(health-screen · screen-check.mjs).
--   두 표의 kind 칸에 그대로 남긴다 — 운영 점검을 읽는 자리(상태판 · ops_gap)는 kind = 'ops' 만 본다 · 런칭 게이트 G1 화면은 kind = 'screen'.
-- 🔵 2026-10-20(우편함 「코드·운영 — 미착수 회차(사용량 소진) 조사 · 점검 불능 분리 …」 ⓓ) — 항목에 blind = true 가 붙으면(점검 불능 —
--   그 항목을 재지 못했다 · 화면·운영 「점검 실행」 runner 가 배포 기다림·관리 API 예외로 끊김 · list_user_fail 로그 조회 실패) ops_health_runs.blind 에 그 id 를 남긴다.
--   failed·warned·ok 는 종전 그대로(그 항목도 ❌·⚠️로 남는다 — 상태판·결과 파일과 같은 뜻) · 게이트 셈(docs/launch-gates.sql)이 blind 를 빼고 센다.
-- 🔵 2026-11-04(우편함 「코드·운영 — 점검 시험 실행(simulate) 표지 …」 1) — p_result.simulate(health-ops·health-screen 수동 입력 simulate 값 · 'none'·빈 값은 NULL)를
--   ops_health_runs.simulate 에 남긴다 — 시험 실행 표지. failed·warned·ok 는 종전 그대로(시험이 실패를 낸 것을 그대로 본다) ·
--   게이트 셈(docs/launch-gates.sql)과 상태판(ops_status_board — 마지막 운영 점검)이 simulate 있는 행을 뺀다.
-- 🔵 2026-12-02(우편함 「코드·운영 — 쉰한째」 1) — ℹ️(status 'info') 항목도 ops_health_findings 에 result 'info' 로 남긴다(claude.ai 가 SQL 로 ℹ️ 값을 다시 잰다).
--   reason = 「이름 — 값」(공백 한 칸으로 · 경고·실패 300자 · ℹ️ 1000자) · ℹ️ 행 보관 7일(실행 1회 약 35행 · 하루 약 50실행 — 경고·실패 30일과 따로).
--   findings 를 읽는 자리(상태판 · 런칭 게이트 · screen_stall)는 result in ('warn', 'fail') 만 센다.
-- 넣기 전에 30일 넘은 행을 두 표에서 지운다(보관 30일 — 별도 cron 없음 · ℹ️ 행은 7일). 넣은 경고·실패 행 수를 돌려준다(ℹ️ 행은 세지 않는다).
declare
  n int;
  v_at timestamptz := coalesce((p_result->>'at')::timestamptz, now());
  v_checks jsonb := coalesce(p_result->'checks', '[]'::jsonb);
  v_kind text := coalesce(nullif(p_result->>'kind', ''), 'ops');
begin
  if v_kind not in ('ops', 'screen') then
    raise exception 'ops_health_record: 모르는 kind %', v_kind;
  end if;
  delete from public.ops_health_findings where run_at < now() - interval '30 days';
  delete from public.ops_health_findings where result = 'info' and run_at < now() - interval '7 days';
  delete from public.ops_health_runs where run_at < now() - interval '30 days';
  insert into public.ops_health_findings (run_at, item, result, reason, run_url, kind)
  select v_at, c->>'id', c->>'status',
         left(regexp_replace(coalesce(c->>'name', '') || ' — ' || coalesce(c->>'value', ''), '\s+', ' ', 'g'), 300),
         p_result->>'run_url', v_kind
    from jsonb_array_elements(v_checks) c
   where c->>'status' in ('warn', 'fail');
  get diagnostics n = row_count;
  insert into public.ops_health_findings (run_at, item, result, reason, run_url, kind)
  select v_at, c->>'id', 'info',
         left(regexp_replace(coalesce(c->>'name', '') || ' — ' || coalesce(c->>'value', ''), '\s+', ' ', 'g'), 1000),
         p_result->>'run_url', v_kind
    from jsonb_array_elements(v_checks) c
   where c->>'status' = 'info';
  insert into public.ops_health_runs (run_at, ref, ok, n_pass, n_warn, n_fail, n_skip, failed, warned, run_url, kind, blind, simulate)
  select v_at, p_result->>'ref',
         count(*) filter (where c->>'status' = 'fail') = 0,
         count(*) filter (where c->>'status' = 'pass'), count(*) filter (where c->>'status' = 'warn'),
         count(*) filter (where c->>'status' = 'fail'), count(*) filter (where c->>'status' = 'skip'),
         coalesce(array_agg(c->>'id') filter (where c->>'status' = 'fail'), '{}'),
         coalesce(array_agg(c->>'id') filter (where c->>'status' = 'warn'), '{}'),
         p_result->>'run_url', v_kind,
         coalesce(array_agg(c->>'id') filter (where c->>'status' in ('warn', 'fail') and c->>'blind' = 'true'), '{}'),
         nullif(nullif(btrim(p_result->>'simulate'), ''), 'none')
    from jsonb_array_elements(v_checks) c;
  return n;
end
$function$;

CREATE OR REPLACE FUNCTION public.ops_status_board()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- 🔵 2026-10-16(우편함 「코드 — 관리자 페이지 (가) 첫 판 …」 2 · 다운님 승인 2026-10-16) — 설정 탭 「운영」 구역의 상태판 한 덩이.
--   관리자(auth.uid() ∈ zipfit_ops.admins)가 아니면 예외(42501) — 빈 결과로 거부하지 않는다(「권한 없음」과 「0건」을 섞지 않는다).
--   칸 다섯: coverage(14일 접수분 커버율 — zipfit_ops.metric_coverage_14d 한 정의) · dispatch(분석 발송기 한 줄 · 「지금 무엇을 기다리나」 규칙은 여기)
--   · health(운영 점검 마지막 결과 · 점검 발송 기록 — 멈춤(HARD) 갈래는 .github/health/gate.mjs 한 곳이라 화면이 열린 이슈 라벨로 가른다)
--   · collected(get_last_collected_at 그대로) · followups_unreported(결과 칸 도입 — 2026-10-06_06 적용 — 뒤 요청 중 done ∧ result NULL).
--   덧: hides(지금 숨긴 묶음 — zipfit_ops.listing_hides).
-- 🔵 2026-10-17(우편함 「코드·운영 — … 상태판 칸 …」 6 · 백로그 「관리자 페이지 (가)」 본문 후보) — 칸 둘 더:
--   rates(분석률 두 셈 나란히 — routine = 정본 · 루틴 분모 zipfit_ops.metric_analysis_rate() · open_by_source = 열린 카드 출처별 zipfit_ops.metric_open_by_source())
--   · recent_runs(최근 분석 회차 다섯 — 잡기·끝·걸린 분·끝낸 대기열 행 수·끝 메모 앞 80자 · 💡 회차별 한 줄).
--   추이는 다음 판.
-- 🔵 2026-10-17(우편함 「코드·운영 — 목록 RPC 안정화 …」 2) — health.list_user_fail: 마지막 운영 점검(main)의 「목록 RPC 사용자 실패 24시간」 항목
--   (health-ops list_user_fail — 관리 API 로그에서 센 값이라 DB 에는 그 점검의 경고 기록만 있다) · warned = 그 실행에서 ⚠️였나 · value = ⚠️일 때 그 기록 문구.
-- 🔵 2026-10-17(우편함 「코드·운영 — DB 반영 뒤 공개 REST 자동 확인 · … · 상태판 DB 칸」 3 · 백로그 「관리자 페이지 (가)」 ②③):
--   recent_runs.minutes_from — minutes 를 어디서부터 셌나: claimed(루틴이 잡은 시각) · sent(잡은 시각이 비어 발송 시각부터 — 대기 포함 · run 252 꼴).
--   secrets — 비밀값 만료 한 줄 = source(vault|fixed) · name · state(date|none|unknown|missing) · expires · days_left(KST 오늘부터) — 날짜 있는 것부터 남은 날 오름차순.
-- 🔵 2026-10-17(우편함 「코드·운영 — 인스턴스 지표 정기 기록 · Vault 밖 만료 표 · 비밀값 30일 전 ⚠️ …」 1·2):
--   secrets 는 zipfit_ops.secret_expiry_list() 그대로(Vault 밖 만료는 표 zipfit_ops.secret_expiry_external — 종전 이 함수 안 values 다섯 줄을 옮겼다 · health-ops 와 한 정의).
--   instance — 인스턴스 지표 최근 행(zipfit_ops.instance_metrics_log · health-ops 30분) · swap 사용 = SwapTotal − SwapFree · 24시간 swap 들고 남(쪽 · 4 KB)
--   = zipfit_ops.instance_metrics_rates 의 이웃 행 차이 합(누적값이 줄면 그 차이는 빼고 센다 — 재시작). 기록이 없으면 null.
-- 🔵 2026-10-28(우편함 「코드·운영 — 런칭 뒤 첫 주 DB 쪽 묶음」 3 · 백로그 「설정 탭 운영 상태판에 이용자 지표」 다운님 결정 안 A) — users 칸 하나:
--   「가입 n · 사람 세션 오늘 n / 7일 n · 로그인 n · 저장 n」 — 합계만(원칙 36 — 회원 id · 세션 id · 값 0).
--   signups = user_profiles 행 수 · signups_7d = 그중 created_at 7일 안 · saved = saved_announcements 행 수.
--   sessions_today(KST 오늘 0시부터) · sessions_7d · logged_in_7d(세션 중 user_id 있는 것) — supabase/metrics/usage_weekly.sql 과 같은 셈:
--   7일 창 안에서 props 에 ops 키가 있거나 운영자 계정(zipfit_ops.admins) 행이 있는 세션은 그 세션 전체를 뺀다.
--   🔴 sessions_* 는 #682(자동 브라우저 운영 표지) 병합 뒤부터 사람 세션으로 믿는다(백로그 메모) — 그 전 값은 무인 브라우저가 섞인다.
--   new_orgs_7d = 공급기관(supply_org) 중 전 DB 첫 행이 7일 안에 들어온 것(백로그 「첨부를 못 받는 공고 …」 ② 「새 공급기관 n」 · 이름 · 첫 공고 id).
-- 🔵 2026-11-09(우편함 「코드·운영 — 상태판 이용자 지표 재료(ops_status_board에 usage_ua 7일 합) …」 1 · #920 ⑦1 채택) — usage_7d 칸 하나:
--   zipfit_ops.usage_ua_daily(health-ops usage_ua 가 하루 한 행) 의 지난 7일(KST 날짜 · 어제까지 · ok 행만) 합 —
--   other(사람으로 볼 세션 · 열기 30회 이상 포함) · other_heavy(그중 열기 30회 이상 — 운영 브라우저 표지 누락 의심) · bot · ops(운영 표지) ·
--   headless · script · sessions(갈래 합) · days(채워진 날 수 — 7 미만이면 그 수) · from·to(창 KST 날짜). 개수만(세션 id·UA 0 · 원칙 36).
--   ⚠️ users.sessions_7d(이용 기록만으로 센 「지금부터 7일」)와 창·셈이 다르다 — 이쪽은 엣지 로그와 맞댄 KST 날짜 7일.
-- 🔵 2026-11-09(우편함 「코드·운영 — 📚 사전 SQL 새 둘 + 개정 둘 · 상태판 이용 기록 같은 창 셈 …」 2 · #928 ⑦ 채택) — users.sessions_7d_kst 한 칸:
--   이용 기록 세션 수를 usage_7d 와 같은 창(KST 날짜 · 어제까지 7일 = [오늘 0시 KST − 7일, 오늘 0시 KST))으로 — 운영 표지·운영자 세션 빼기는 sessions_7d 와 같은 셈을
--   그 창 안에서 따로 한다(기존 sessions_* 는 창·셈 그대로). 개수만(원칙 36).
-- 🔵 2026-11-18(우편함 「코드·운영 — 6장 …」 3 · 백로그 「상태판 이용자 지표」 ① · claude.ai 11-17 대조 15/15일) — users.sessions_7d 의 값을
--   sessions_7d_kst 와 같은 셈(KST 날짜 · 어제까지 7일)으로 바꾼다. 키 이름은 그대로(화면이 이 키를 읽는다) · 두 칸 값이 같다.
--   sessions_today · logged_in_7d · signups_7d 의 창은 그대로(now 기준).
declare
  v_uid uuid := auth.uid();
  v_s7kst bigint;
  cfg public.analysis_dispatch_config%rowtype;
  v_cov jsonb; v_disp jsonb; v_health jsonb; v_col jsonb; v_fu jsonb; v_hides jsonb; v_rates jsonb; v_runs jsonb; v_secrets jsonb; v_inst jsonb; v_users jsonb; v_usage jsonb;
  v_run record; v_last record;
  n_wait int; n_ready int; n_promo int; n_sent int; n_fu_wait int; n_reclaim int; v_failing boolean; v_wait text;
  v_fu_since timestamptz;
begin
  if v_uid is null or not exists (select 1 from zipfit_ops.admins a where a.user_id = v_uid) then
    raise exception '관리자만 볼 수 있습니다' using errcode = '42501';
  end if;
  select * into cfg from public.analysis_dispatch_config where id = 1;

  select to_jsonb(c) into v_cov from zipfit_ops.metric_coverage_14d() c;

  select count(*) filter (where state = 'waiting'),
         count(*) filter (where state = 'waiting' and ready_at is not null),
         count(*) filter (where state = 'waiting' and ready_at is null and needs_promo),
         count(*) filter (where state in ('sent', 'claimed'))
    into n_wait, n_ready, n_promo, n_sent
    from public.analysis_dispatch_queue;
  select count(*) into n_fu_wait from public.analysis_followup_requests where state = 'waiting';
  select count(*) into n_reclaim from public.analysis_dispatch_runs
   where state = 'released' and finish_note like '자동 회수%' and finished_at > now() - interval '24 hours';
  select r.id, r.reason, r.state, r.created_at, r.claimed_at, r.heartbeat_at into v_run
    from public.analysis_dispatch_runs r where r.state in ('firing', 'running') order by r.id desc limit 1;
  select r.id, r.reason, r.finished_at,
         (select count(*) from public.analysis_dispatch_queue q where q.run_id = r.id and q.state = 'done') as done
    into v_last
    from public.analysis_dispatch_runs r where r.state = 'finished' order by r.finished_at desc nulls last, r.id desc limit 1;
  select count(*) = 3 and bool_and(state = 'failed') into v_failing
    from (select state from public.analysis_dispatch_runs order by id desc limit 3) z;
  v_wait := case
    when cfg.enabled is not true then '자동 발송 꺼짐(스위치)'
    when v_failing then '연속 3회 발송 실패 — 자동 발송 멈춤'
    when v_run.id is not null and v_run.claimed_at is null then format('run %s 발송함 · 루틴이 잡기 전', v_run.id)
    when v_run.id is not null then format('run %s %s · 마지막 심장박동 %s', v_run.id,
                                         case when v_run.reason = 'followup' then '후속 처리 중' else '분석 중' end,
                                         coalesce(to_char(v_run.heartbeat_at at time zone 'Asia/Seoul', 'MM-DD HH24:MI') || ' KST', '없음'))
    when n_promo > 0 then format('매입 홍보물 목록 수집 기다림 %s건', n_promo)
    when n_ready > 0 then format('다음 발송 기다림 %s건', n_ready)
    when n_fu_wait > 0 then format('후속 요청 %s건 발송 기다림', n_fu_wait)
    else '기다리는 일 없음' end;
  v_disp := jsonb_build_object(
    'enabled', cfg.enabled, 'waiting', n_wait, 'ready', n_ready, 'needs_promo', n_promo, 'in_run', n_sent,
    'followups_waiting', n_fu_wait, 'reclaimed_24h', n_reclaim, 'waiting_for', v_wait,
    'running', case when v_run.id is null then null else jsonb_build_object('id', v_run.id, 'reason', v_run.reason, 'state', v_run.state,
               'created_at', v_run.created_at, 'claimed_at', v_run.claimed_at, 'heartbeat_at', v_run.heartbeat_at) end,
    'last_finished', case when v_last.id is null then null else jsonb_build_object('id', v_last.id, 'reason', v_last.reason,
               'finished_at', v_last.finished_at, 'done', v_last.done) end);

  select jsonb_build_object(
    -- 🔵 2026-11-04(우편함 「코드·운영 — 점검 시험 실행(simulate) 표지 …」 1) — 아래 셋(last_run · list_user_fail · attach0)은 시험 실행(simulate 칸 있음)을 뺀 마지막 운영 점검이다.
    'last_run', (select jsonb_build_object('run_at', h.run_at, 'ok', h.ok, 'n_fail', h.n_fail, 'n_warn', h.n_warn,
                                           'failed', to_jsonb(h.failed), 'warned', to_jsonb(h.warned), 'run_url', h.run_url)
                   from public.ops_health_runs h where h.ref = 'main' and h.kind = 'ops' and h.simulate is null order by h.run_at desc limit 1),
    'dispatch_log', (select coalesce(jsonb_agg(jsonb_build_object('target', z.target, 'at', z.at, 'status_code', z.status_code) order by z.target), '[]'::jsonb)
                       from (select distinct on (l.target) l.target, l.at, l.status_code from public.ops_dispatch_log l
                              order by l.target, l.at desc) z),
    'backup_poll', (select jsonb_build_object('at', p.at, 'status_code', p.status_code, 'runs_seen', p.runs_seen, 'status_note', p.status_note)
                      from public.ops_backup_poll p order by p.at desc limit 1),
    'list_user_fail', (select jsonb_build_object('run_at', h.run_at, 'warned', 'list_user_fail' = any(h.warned),
                                                 'value', (select f.reason from public.ops_health_findings f
                                                            where f.run_at = h.run_at and f.item = 'list_user_fail' and f.result in ('warn', 'fail') limit 1))
                         from public.ops_health_runs h where h.ref = 'main' and h.kind = 'ops' and h.simulate is null order by h.run_at desc limit 1),
    -- 🔵 2026-11-03(우편함 「코드·운영 — 점검 세 줄 …」 3 · 표시층 시안 회신 D2) — health.attach0: 마지막 운영 점검(main)의 attach0_unanalyzed
    --   경고 기록 문구(「… — n: id(기관 · 시작), …」 · 경고가 아니면 value = null). 관리자 상태판 「새 공급기관」 줄이 이 문구에서 수·기관을 읽는다.
    'attach0', (select jsonb_build_object('run_at', h.run_at,
                                          'value', (select f.reason from public.ops_health_findings f
                                                     where f.run_at = h.run_at and f.item = 'attach0_unanalyzed' and f.result in ('warn', 'fail') limit 1))
                  from public.ops_health_runs h where h.ref = 'main' and h.kind = 'ops' and h.simulate is null order by h.run_at desc limit 1),
    -- 🔵 2026-11-22(우편함 「코드·운영 — 다섯째 묶음」 4 · 순위 38) — health.screen_stall: 14일 안 마지막 「화면 점검 감시 시한 멈춤」
    --   (ops_health_findings item 'runner' · kind 'screen' · reason 에 「마지막 자리: …」 — screen-check.mjs 감시 시한이 적고 screen-finish 가 싣는다)
    --   {run_at, stage(「마지막 자리: 」 뒤 글자), run_url, ok_after(그 뒤 화면 점검 통과 실행 있음)} · 없으면 null. 화면이 이 칸을 쓰는 일은 표시층 다음 판.
    -- 🔵 2026-12-02(우편함 「코드·운영 — 마흔일곱째」 1) — 운영 실행(ref 'main' ∧ simulate 없음)만 센다: 멈춤 기록은 같은 run_at 의 실행 행이 main 운영 실행인 것만 ·
    --   ok_after 도 main 운영 실행만(마흔여섯째부터 브랜치·PR·시험 실행도 ops_health_runs/findings 에 남는다 — 가지 실패가 상태판에 「멈춤」으로 뜨지 않게).
    'screen_stall', (select jsonb_build_object('run_at', f.run_at,
                                               'stage', nullif(btrim(substring(f.reason from '마지막 자리:\s*(.*)$')), ''),
                                               'run_url', f.run_url,
                                               'ok_after', exists (select 1 from public.ops_health_runs r where r.kind = 'screen' and r.ok and r.run_at > f.run_at
                                                                     and r.ref = 'main' and r.simulate is null))
                       from public.ops_health_findings f
                      where f.kind = 'screen' and f.item = 'runner' and f.reason ~ '마지막 자리:' and f.run_at > now() - interval '14 days'
                        and f.result in ('warn', 'fail')   -- 2026-12-02 쉰한째 — ℹ️ 행(result 'info')은 세지 않는다
                        and exists (select 1 from public.ops_health_runs h where h.kind = f.kind and h.run_at = f.run_at
                                      and h.ref = 'main' and h.simulate is null)
                      order by f.run_at desc limit 1))
    into v_health;

  select coalesce(jsonb_agg(jsonb_build_object('source', c.source, 'at', c.last_collected_at) order by c.source), '[]'::jsonb)
    into v_col from public.get_last_collected_at() c;

  select m.applied_at into v_fu_since from zipfit_ops.schema_migrations m
   where m.filename = '2026-10-06_06_followup_result_health_findings.sql';
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'page_ref', left(f.page_ref, 120), 'run_id', f.run_id, 'state_at', f.state_at) order by f.id), '[]'::jsonb)
    into v_fu from public.analysis_followup_requests f
   where f.state = 'done' and f.result is null and f.requested_at > coalesce(v_fu_since, 'infinity'::timestamptz);

  select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'group_key', h.group_key, 'announcement_id', h.announcement_id,
                                               'reason', h.reason, 'hidden_at', h.hidden_at) order by h.hidden_at desc), '[]'::jsonb)
    into v_hides from zipfit_ops.listing_hides h where h.released_at is null;

  v_rates := jsonb_build_object(
    'routine', (select coalesce(jsonb_agg(to_jsonb(r) order by r.phase desc), '[]'::jsonb) from zipfit_ops.metric_analysis_rate() r),
    'open_by_source', (select coalesce(jsonb_agg(to_jsonb(o) order by o.denominator desc, o.source_group), '[]'::jsonb) from zipfit_ops.metric_open_by_source() o));

  select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'reason', z.reason, 'state', z.state, 'created_at', z.created_at,
                                               'claimed_at', z.claimed_at, 'finished_at', z.finished_at,
                                               'minutes', round(extract(epoch from z.finished_at - coalesce(z.claimed_at, z.created_at)) / 60),
                                               'minutes_from', case when z.claimed_at is not null then 'claimed' else 'sent' end,
                                               'done', z.done, 'note', left(z.finish_note, 80)) order by z.id desc), '[]'::jsonb)
    into v_runs
    from (select r.id, r.reason, r.state, r.created_at, r.claimed_at, r.finished_at, r.finish_note,
                 (select count(*) from public.analysis_dispatch_queue q where q.run_id = r.id and q.state = 'done') as done
            from public.analysis_dispatch_runs r order by r.id desc limit 5) z;

  select coalesce(jsonb_agg(jsonb_build_object('source', s.source, 'name', s.name, 'state', s.state, 'expires', s.expires,
                                               'days_left', s.days_left) order by s.o), '[]'::jsonb)
    into v_secrets
    from zipfit_ops.secret_expiry_list() with ordinality s(source, name, state, expires, days_left, o);

  select jsonb_build_object('scraped_at', l.scraped_at, 'mem_total', l.mem_total, 'mem_available', l.mem_available,
                            'swap_total', l.swap_total, 'swap_used', l.swap_total - l.swap_free,
                            'committed_as', l.committed_as, 'commit_limit', l.commit_limit,
                            'swapin_24h_pages', (select sum(r.pswpin_d) from zipfit_ops.instance_metrics_rates r where r.scraped_at > now() - interval '24 hours'),
                            'swapout_24h_pages', (select sum(r.pswpout_d) from zipfit_ops.instance_metrics_rates r where r.scraped_at > now() - interval '24 hours'),
                            'rows_24h', (select count(*) from zipfit_ops.instance_metrics_log x where x.scraped_at > now() - interval '24 hours'))
    into v_inst
    from zipfit_ops.instance_metrics_log l order by l.scraped_at desc limit 1;

  v_s7kst := (with w as (select (((now() at time zone 'Asia/Seoul')::date - 7)::timestamp at time zone 'Asia/Seoul') as ws,
                                          (((now() at time zone 'Asia/Seoul')::date)::timestamp at time zone 'Asia/Seoul') as we),
                             ev2 as (select u.session_id, u.user_id, u.props from public.usage_events u, w
                                      where u.occurred_at >= w.ws and u.occurred_at < w.we),
                             ops2 as (select distinct e2.session_id from ev2 e2
                                       where e2.props ? 'ops' or e2.user_id in (select a.user_id from zipfit_ops.admins a))
                        select count(distinct e3.session_id) from ev2 e3 where e3.session_id not in (select o2.session_id from ops2 o2));

  with ev as (
    select u.session_id, u.user_id, u.occurred_at, u.props from public.usage_events u
     where u.occurred_at >= now() - interval '7 days'
  ), ops_s as (
    select distinct e.session_id from ev e
     where e.props ? 'ops' or e.user_id in (select a.user_id from zipfit_ops.admins a)
  ), r as (select * from ev where session_id not in (select session_id from ops_s))
  select jsonb_build_object(
    'signups', (select count(*) from public.user_profiles),
    'signups_7d', (select count(*) from public.user_profiles p where p.created_at >= now() - interval '7 days'),
    'sessions_today', (select count(distinct r.session_id) from r
                        where r.occurred_at >= (date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul')),
    'sessions_7d', v_s7kst,
    'logged_in_7d', (select count(distinct r.session_id) from r where r.user_id is not null),
    'sessions_7d_kst', v_s7kst,
    'saved', (select count(*) from public.saved_announcements),
    'new_orgs_7d', (select coalesce(jsonb_agg(jsonb_build_object('org', f.supply_org, 'first_id', f.announcement_id, 'first_at', f.created_at)
                                              order by f.created_at desc), '[]'::jsonb)
                      from (select distinct on (a.supply_org) a.supply_org, a.announcement_id, a.created_at
                              from public.announcements a where a.supply_org is not null
                             order by a.supply_org, a.created_at, a.announcement_id) f
                     where f.created_at >= now() - interval '7 days'))
    into v_users;

  select jsonb_build_object(
    'from', (now() at time zone 'Asia/Seoul')::date - 7, 'to', (now() at time zone 'Asia/Seoul')::date - 1,
    'days', count(*), 'sessions', coalesce(sum(u.sessions), 0), 'other', coalesce(sum(u.other), 0), 'other_heavy', coalesce(sum(u.other_heavy), 0),
    'bot', coalesce(sum(u.bot), 0), 'ops', coalesce(sum(u.ops), 0), 'headless', coalesce(sum(u.headless), 0), 'script', coalesce(sum(u.script), 0))
    into v_usage
    from zipfit_ops.usage_ua_daily u
   where u.ok and u.day between (now() at time zone 'Asia/Seoul')::date - 7 and (now() at time zone 'Asia/Seoul')::date - 1;

  return jsonb_build_object('now', now(), 'coverage', v_cov, 'dispatch', v_disp, 'health', v_health,
                            'collected', v_col, 'followups_unreported', v_fu, 'hides', v_hides,
                            'rates', v_rates, 'recent_runs', v_runs, 'secrets', v_secrets, 'instance', v_inst,
                            'users', v_users, 'usage_7d', v_usage);
end
$function$;

CREATE OR REPLACE FUNCTION public.get_announcements_deduped(p_region text DEFAULT NULL::text, p_type text DEFAULT NULL::text, p_status text DEFAULT NULL::text)
 RETURNS TABLE(source text, announcement_id text, title text, region text, region_top text, sido_nm text, sigungu_nm text, housing_type text, supply_org text, announcement_date date, apply_start date, apply_end date, status text, url text, is_revised boolean, area_min numeric, area_max numeric, rent_min integer, deposit_min bigint, total_units integer, move_in_date text, created_at timestamp with time zone, mymy_applicable boolean, supply_form text, application_method text, recruit_multiplier text, pair_announcement_key text, precise_address text, is_relaxed_recruitment boolean, relaxation_detail text, selection_method text, contract_before_verification boolean, rent_exemption_until date, rent_exemption_note text, revision_note text, revised_at timestamp with time zone, special_notes jsonb, revised_at_source text, first_seen_at timestamp with time zone, doc_submit_announce_date date, doc_submit_start date, doc_submit_end date, winner_announce_date date, contract_start date, contract_end date, building_name text, attachment_urls jsonb, has_cancel_notice boolean, region_names text[], block_count integer, first_announcement_date date, schedule_varies boolean, apply_end_confirmed date, apply_period_check boolean, revision_seen_date date, recheck_pending text)
 LANGUAGE sql
 STABLE
AS $function$
-- 🔵 2026-11-23(우편함 「코드·운영 — 열넷째 묶음(단독 · 원칙 29)」) — 칸 recheck_pending 하나를 끝에 더한다(행 집합·다른 칸은 그대로).
--   카드 묶음(dedup_key)의 어느 구성원이든 분석 대기열(analysis_dispatch_queue)에 **끝나지 않은**(state ∉ done·dropped) 재확인 몫이 있으면
--   그 갈래 글자('정정' · '첨부' · '차수' — 둘 이상이면 쉼표 · 가나다 순), 없으면 NULL. 「정정본이 반영되기 전 카드가 아무 표시 없이 정정 전 내용을 보인다」의 재료.
--   대기열 표는 anon·authenticated GRANT 0 — 몫 목록(공고 id · 갈래)만 내는 SECURITY DEFINER listing_pending_rechecks() 를 한 번(MATERIALIZED) 부른다.
--   대표를 정정이 바꿔도(마감·대표 id) 몫의 공고 id 는 같은 묶음에 남는다 — 그래서 키 글자가 아니라 구성원 id 로 맞춘다. 화면이 읽는 것은 다음 표시층 판.
-- 🔵 2026-10-18(우편함 「코드·운영 — 목록 RPC 응답에서 화면이 안 쓰는 칸 걷기」) — 화면·점검·다른 DB 함수가 읽지 않는 출력 칸 9개를 뺐다
--   (id · status_normalized · rent_max · deposit_max · target_type · heating_type · updated_at · subscription_months_required ·
--   subscription_payments_required — 행 집합·남는 칸 값은 그대로 · 표 칸은 그대로). 다시 읽게 하려면 출력 칸을 되돌리는 마이그레이션이 먼저다.
--   같은 날 2칸 더(우편함 「코드·운영 — 목록 RPC 남은 2칸 걷기 …」 — housing_change_allowed · last_seen_at · 화면 매핑 줄은 표시층 PR #612가 먼저 걷었다).
-- 🔵 2026-10-17(우편함 「코드·운영 — 목록 RPC 가볍게 …」 1) — announcements 행의 묶음 키는 title_dedup_key(저장 생성 칸 = announcement_dedup_key(title))를 읽는다(행마다 함수 호출 없음 · 결과 같음).
-- 🔴 2026-10-14(코드 — LH 카드 발표일 A 후속) — search_path 는 SET 절이 아니라 본문 스키마 이름으로 고정한다(public.announcements ·
--   public.announcement_dedup_key — 나머지 표는 이미 public. · 연산자·내장 함수는 pg_catalog 가 먼저 찾힌다).
--   SET 절이 붙은 SQL 함수는 인라인되지 않아 anon 실행이 약 330ms → 약 815ms 로 늘었다(2026-10-14 실측 · Function Scan) — 그래서 뺐다.
--   보안 점검 function_search_path_mutable 은 SET 절만 보므로 이 함수 항목이 다시 선다(알고 둔 것).
-- 🔴 2026-09-30(코드 — 같은 게시물은 LH 카드 한 장) — 같은 게시물 링크 표(announcement_post_links · 규칙 v2 = 같은 날짜 ∧ panId)에
--   있는 MYHOME 행은 **제목 키 대신 LH 행의 제목 키**를 쓴다 → LH 카드 그룹에 붙는다(목록에 따로 서지 않는다).
--   🔴 링크 표에 없는 행은 그대로다 — 같은 panId 라도 다른 회차(천안쌍용5-2 · 김제·정읍)는 표에 없어 붙지 않는다.
--   LH 행이 목록에 없으면(hidden · 제목 없음) 붙이지 않는다 — MYHOME 카드가 종전대로 선다.
--   ⚠️ 같은 규칙이 get_announcement_group_ids · get_announcement_blocks · get_announcement_price_summary 에 있다 — 함께 바꾼다.
--   붙은 행(linked_in)은 대표·주소·일정 폴백을 고를 때 맨 뒤다 — LH 카드의 대표·제목·시군구는 종전 그대로이고,
--   더해지는 것은 region_names · block_count · 단지명 셈(complex_name) · 그룹 산물이다.
WITH link_map AS MATERIALIZED (
  SELECT DISTINCT ON (l.linked_announcement_id)
    l.linked_announcement_id AS aid, lh.title_dedup_key AS lh_key
  FROM public.announcement_post_links l
  JOIN public.announcements lh ON lh.announcement_id = l.lh_announcement_id
  WHERE lh.title IS NOT NULL AND lh.hidden_from_listing IS NOT TRUE
  ORDER BY l.linked_announcement_id, l.lh_announcement_id
),
raw_base AS (
  SELECT a.*,
    COALESCE(lm.lh_key, a.title_dedup_key) AS title_key,
    (lm.aid IS NOT NULL) AS linked_in,
    CASE WHEN source = 'MYHOME' THEN split_part(announcement_id, '_', 1) ELSE NULL END AS own_pblanc_id,
    -- 회차 날짜 — 정정이면 첫 공고일, 아니면 공고일(get_announcement_price_summary·화면 zfNoticeDate 와 같은 규칙)
    CASE WHEN is_revised AND first_announcement_date IS NOT NULL THEN first_announcement_date ELSE announcement_date END AS round_date
  FROM public.announcements a
  LEFT JOIN link_map lm ON lm.aid = a.announcement_id
  WHERE title IS NOT NULL
    AND hidden_from_listing IS NOT TRUE
    -- 🔵 2026-10-16(우편함 「코드 — 관리자 페이지 (가) 첫 판 …」 4) — 관리자가 숨긴 묶음(제목 키)을 뺀다. 행 칸(hidden_from_listing)과 달리
    --   묶음 단위라 같은 키의 LH·MYHOME 행·나중에 들어오는 같은 제목 행이 함께 빠지고, SH 수집 upsert 가 덮어쓰지 못한다.
    --   키 목록은 SECURITY DEFINER listing_hidden_keys() 가 한 번(InitPlan) 준다 — 기록 표는 GRANT 0. 반환형·다른 칸은 그대로다.
    --   대표 모수를 이 RPC 로 받는 발송기 후보 · 분석률 · 재분석 큐 · 원문 키 대조 대상이 함께 따라 뺀다.
    AND NOT (COALESCE(lm.lh_key, a.title_dedup_key) = ANY ((SELECT public.listing_hidden_keys())::text[]))
    -- 🔴 2026-09-28(B53) — 비주택 유형을 목록에서 뺀다. 거주자 모집이 아니다(가정어린이집 운영예정자
    --   모집 …020085 · …020812). 수집은 그대로다 — 행은 남고 목록·그룹 대표에만 안 선다.
    --   ⚠️ 분석률·재분석 큐가 이 RPC 를 모수로 쓰므로 같은 제외가 저절로 따라간다.
    -- 🔴 2026-09-28(B59) — 유형 목록을 하드코딩에서 표준 조회로 옮겼다(B57 ③ 설계안).
    --   housing_type_map → housing_type_std.is_housing = false 인 (source, housing_type) 만 뺀다.
    --   지금 비주택은 LH 「임대주택 - 가정어린이집」 하나라 결과 집합은 종전과 같다(전후 대표 ID 집합 diff 0).
    --   ⚠️ 매핑이 없는 새 housing_type 은 이 조건에 안 걸려 목록에 남는다(모르는 것을 숨기지 않는다).
    AND NOT EXISTS (SELECT 1 FROM public.housing_type_map m JOIN public.housing_type_std s ON s.name = m.std_type
                    WHERE m.source_table = 'announcements' AND m.source = a.source
                      AND m.housing_type = a.housing_type AND NOT s.is_housing)
),
superseded_pblanc_ids AS (
  SELECT DISTINCT before_pblanc_id AS pblanc_id
  FROM public.announcements
  WHERE before_pblanc_id IS NOT NULL AND before_pblanc_id <> ''
),
-- 🔴 2026-09-25(B26 · P1) — 열린 지난 회차를 목록에 되살린다.
--   제목 키(title_key)만으로 묶으면 그룹당 최신 회차 한 행만 남아, 같은 제목의 새 회차가 올라오는 순간
--   아직 접수 전·중인 앞 회차가 목록에서 사라졌다(군산나운4 …020801 접수 9/29 ← …020822 접수 10/6).
--   그래서 「제목 그룹의 대표와 회차 날짜·apply_end 가 둘 다 다르고, LH 행 status 가 공고중·접수중인 회차」만
--   dedup_key 에 '#회차날짜' 꼬리를 붙여 따로 떼어 낸다. 같은 회차 날짜의 MYHOME 짝도 함께 떨어진다.
--   🔵 앞 회차가 접수마감이 되면 조건이 풀려 저절로 원래 그룹으로 돌아간다.
--   ⚠️ title_winner 의 ORDER BY 는 아래 winner CTE 와 **같아야 한다**(대표를 두 번 고르는 셈이다).
--   🔵 2026-09-25(B30) — 떼어진 회차도 cancel_keys 와 맞는다(dedup_key 가 아니라 title_key 로 짝짓는다).
title_winner AS (
  SELECT DISTINCT ON (r.title_key) r.title_key, r.round_date, r.apply_end
  FROM raw_base r
  ORDER BY r.title_key,
    r.linked_in,
    r.announcement_date DESC NULLS LAST,
    CASE WHEN r.own_pblanc_id IN (SELECT pblanc_id FROM superseded_pblanc_ids) THEN 1 ELSE 0 END,
    CASE WHEN r.is_revised THEN 0 ELSE 1 END,
    CASE r.source WHEN 'LH' THEN 1 WHEN 'MYHOME' THEN 2 ELSE 3 END,
    r.created_at DESC,
    r.id ASC
),
open_past_rounds AS (
  SELECT DISTINCT r.title_key, r.round_date
  FROM raw_base r
  JOIN title_winner tw ON tw.title_key = r.title_key
  WHERE r.source = 'LH'
    AND r.status IN ('공고중', '접수중')
    AND r.round_date IS NOT NULL
    AND r.round_date IS DISTINCT FROM tw.round_date
    AND r.apply_end IS DISTINCT FROM tw.apply_end
),
base AS (
  SELECT r.*,
    CASE WHEN o.round_date IS NOT NULL THEN r.title_key || '#' || o.round_date::text ELSE r.title_key END AS dedup_key
  FROM raw_base r
  LEFT JOIN open_past_rounds o ON o.title_key = r.title_key AND o.round_date = r.round_date
),
best_location AS (
  SELECT DISTINCT ON (dedup_key)
    dedup_key,
    sido_nm AS best_sido,
    sigungu_nm AS best_sigungu,
    precise_address AS best_precise
  FROM base
  ORDER BY dedup_key,
    linked_in,
    (precise_address IS NULL),
    (sigungu_nm IS NULL),
    (sido_nm IS NULL),
    created_at DESC,
    -- 🔴 2026-09-21 — 결정적 꼬리키. 같은 dedup_key 안에 created_at 까지 같은 행이 실재해
    --   (양산 21282_* · 21283_*) 대표 주소가 물리적 행 순서로 갈렸다. 실측: 주소가 서로 다른
    --   동률 그룹 137개(dedup_key 115개). 아래 winner CTE 가 이미 쓰는 것과 같은 컬럼이다.
    id DESC
),
first_seen AS (
  -- 🔵 2026-09-30 — 붙은 행(linked_in)은 세지 않는다 — LH 카드의 처음 본 시각은 종전 그대로다.
  -- 🔵 2026-10-18 — 그룹 last_seen_at(max)은 읽는 자리가 없어 출력 칸과 함께 걷었다(표 칸 announcements.last_seen_at 은 그대로).
  SELECT dedup_key,
    COALESCE(min(created_at) FILTER (WHERE NOT linked_in), min(created_at)) AS first_seen_at
  FROM base
  GROUP BY dedup_key
),
-- 🔴 그룹이 걸친 시군구 전부 (2026-09-16 신설). 대표행의 sigungu_nm 하나로는
-- 「경기북부 7개 시군」 같은 공고가 한 곳으로만 잡혀 나머지 시군 사용자가 못 찾는다.
-- 🔴 파생을 저장하지 않고 조회 시점에 계산한다 — 원천(형제 행)이 이미 여기 있으므로
-- 사본을 만들면 갈릴 자리만 생긴다. base 를 한 번 더 GROUP BY 할 뿐이라
-- best_schedule·first_seen 과 같은 비용이다.
-- 제외: sigungu_nm NULL · '외'(지역본부명 오인 잔존분) · sido_nm NULL.
-- 🔴 시·도와 짝지어 담는다 — 「군위군」이 대구인지 경북인지 갈리지 않으면 안 된다.
-- 「시 구」 두 마디(부천시 소사구)는 첫 마디(부천시)도 함께 담아 시 단위로 찾는 사용자를 잡는다.
-- 🔵 2026-10-17(우편함 「코드·운영 — … 형제 없는 LH 카드 시·군·구 …」 4) — 그룹의 어느 행에도 시·군·구가 없으면(형제 MYHOME 없는 LH 단독 ·
--   LH 원본 sigungu_nm NULL — 여러 구 공고) 그 그룹 행들의 세대 행(housing_units) 주소 앞머리 「시도 시군구 [구]」로 채운다(…0911 창원 행복 —
--   노산·가포1 = 창원시 마산합포구 · 석동 = 창원시 진해구 → 지도 「경남(시군구 미상)」). 원문(공고문 세대 표)을 읽은 분석 산물이라 출처는 공고문이다.
--   🔴 형제 행 시·군·구가 하나라도 있는 그룹은 건드리지 않는다(종전 그대로) · 시·도는 행 값이 먼저(주소 시·도가 다르면 그 행은 쓰지 않는다).
--   🔴 저장하지 않고 조회 때 계산한다(region_set 과 같은 이유 — 수집이 덮어쓰는 칸에 쓰지 않는다).
unit_region AS (
  SELECT b.dedup_key, COALESCE(b.sido_nm, m[1]) AS sido, m[2] AS si, m[3] AS gu,
         m[2] || COALESCE(' ' || m[3], '') AS sgg
  FROM base b
  JOIN public.housing_units h ON h.announcement_id = b.announcement_id
  CROSS JOIN LATERAL regexp_match(h.address, '^(\S+[도시])\s+(\S+[시군구])(?:\s+(\S+구)(?=\s|$))?') m
  WHERE NOT EXISTS (SELECT 1 FROM base b2
                     WHERE b2.dedup_key = b.dedup_key AND b2.sido_nm IS NOT NULL AND b2.sigungu_nm IS NOT NULL AND b2.sigungu_nm <> '외')
    AND (b.sido_nm IS NULL OR b.sido_nm = m[1])
),
unit_best AS (
  SELECT dedup_key, min(sgg) AS best_sigungu FROM unit_region GROUP BY dedup_key
),
region_set AS (
  SELECT dedup_key, array_agg(DISTINCT nm ORDER BY nm) AS region_names
  FROM (
    SELECT b.dedup_key, b.sido_nm || ' ' || b.sigungu_nm AS nm
    FROM base b
    WHERE b.sido_nm IS NOT NULL AND b.sigungu_nm IS NOT NULL AND b.sigungu_nm <> '외'
    UNION
    SELECT b.dedup_key, b.sido_nm || ' ' || split_part(b.sigungu_nm, ' ', 1)
    FROM base b
    WHERE b.sido_nm IS NOT NULL AND b.sigungu_nm IS NOT NULL AND b.sigungu_nm <> '외'
      AND b.sigungu_nm LIKE '% %'
    UNION
    SELECT ur.dedup_key, ur.sido || ' ' || ur.sgg FROM unit_region ur
    UNION
    SELECT ur.dedup_key, ur.sido || ' ' || ur.si FROM unit_region ur WHERE ur.gu IS NOT NULL
  ) rn
  GROUP BY dedup_key
),
-- 🔵 2026-10-18(우편함 「코드·운영 — N21: 전국 모집 전세임대 넷 …」) — 원문이 공급 지역을 「전국」이라 적은 묶음은 대표 시도를 「전국」으로 둔다
--   → 어느 지역 거름에도 함께 뜬다(아래 WHERE · 화면 zfIsNationwide 의 종전 「전국」 장치 그대로).
--   근거는 그 묶음 행의 분석 정책 행(공고문 원문)뿐이다: 항목 「사업대상지역」·「공급지역」 ∧ 본문 「사업대상지역 : 전국」 꼴(괄호 덧말 허용).
--   🔴 유형(전세임대 등)으로 추정하지 않는다 · 수집 칸(region·sido_nm)에 쓰지 않고 조회 때 계산한다(수집이 덮어쓰지 않게 — region_set 과 같은 이유).
--   계기: LH 수집값 「서울특별시 외」(대표 시도 서울) · 형제 MYHOME 시도별 행 16개가 모두 시·군·구 없음이라 region_set 이 비어 서울 밖 거름에 안 걸렸다.
nationwide_set AS (
  SELECT DISTINCT b.dedup_key
  FROM base b
  JOIN public.announcement_policies p ON p.announcement_id = b.announcement_id
  WHERE p.category IN ('사업대상지역', '공급지역')
    AND p.content_raw ~ '^\s*(사업대상지역|공급지역)\s*(\([^)]*\))?\s*:\s*전국\s*$'
),
-- 🔴 그 공고의 단지(블록) 수 (2026-09-16 신설). get_announcement_blocks 의 세는 규칙을
-- 그대로 옮긴 것이다 — 괄호 꼬리를 뗀 precise_address(addr_core)의 distinct 수이고,
-- MYHOME 주소가 하나라도 있으면 MYHOME 기준, 없으면 전체 소스 기준으로 센다.
-- ⚠️ 규칙이 갈리면 화면의 블록 섹션과 카드 표지가 어긋난다. 2026-09-16 활성 113건 전수에서
-- get_announcement_blocks 의 반환 행 수와 113/113 일치를 확인하고 넣었다.
block_count_addr AS (
  SELECT dedup_key,
    CASE WHEN count(*) FILTER (WHERE source = 'MYHOME' AND addr_core <> '') > 0
         THEN count(DISTINCT addr_core) FILTER (WHERE source = 'MYHOME' AND addr_core <> '')
         ELSE count(DISTINCT addr_core) FILTER (WHERE addr_core <> '')
    END AS n
  FROM (
    SELECT dedup_key, source,
      COALESCE(trim(regexp_replace(precise_address, '\s*\([^)]*\)\s*$', '')), '') AS addr_core
    FROM base
  ) ac
  GROUP BY dedup_key
),
-- 🔴 2026-10-06(Z-1 PR-B ②) — get_announcement_sites 의 「단지 모양」 거울. 그 함수가 단지 모양이면 블록 수 = 단지명 수다.
--   단지 모양 = 블록 ≥ 2 ∧ 블록 행·MYHOME 행에 세대 0 ∧ 그룹 세대 단지명(building_name 앞뒤 공백 뗀 것) ≥ 2.
--   「블록 행」은 블록 RPC 고르기의 근사 — MYHOME 주소가 있는 그룹이면 그 주소 코어를 가진 행(LH 행이 같은 주소면 그 행이 블록이다),
--   없으면 주소 코어가 있는 행 전부. ⚠️ 규칙이 갈리면 카드 1층 단지 수와 상세 블록 수가 어긋난다 — 바꾸면 전 카드 대조를 다시 한다.
--   MATERIALIZED: 세대 표를 한 번만 묶는다(대표마다 다시 돌지 않게 — H1 · 2026-10-01 null 인자 교훈).
site_shape AS MATERIALIZED (
  SELECT ac.dedup_key,
    count(DISTINCT NULLIF(btrim(h.building_name), '')) AS n_site,
    bool_or(ac.source = 'MYHOME'
            OR (ac.has_my AND ac.addr_core <> '' AND ac.addr_core = ANY (ac.my_cores))
            OR (NOT ac.has_my AND ac.addr_core <> '')) AS hu_on_block
  FROM (
    SELECT b.dedup_key, b.announcement_id, b.source,
      COALESCE(trim(regexp_replace(b.precise_address, '\s*\([^)]*\)\s*$', '')), '') AS addr_core,
      m.my_cores, COALESCE(cardinality(m.my_cores), 0) > 0 AS has_my
    FROM base b
    LEFT JOIN (
      SELECT dedup_key, array_agg(DISTINCT trim(regexp_replace(precise_address, '\s*\([^)]*\)\s*$', ''))) AS my_cores
      FROM base
      WHERE source = 'MYHOME' AND COALESCE(trim(regexp_replace(precise_address, '\s*\([^)]*\)\s*$', '')), '') <> ''
      GROUP BY dedup_key
    ) m ON m.dedup_key = b.dedup_key
  ) ac
  JOIN public.housing_units h ON h.announcement_id = ac.announcement_id
  GROUP BY ac.dedup_key
),
-- 취소공고를 원공고 그룹에 연결한다 (2026-09-12 신설).
-- 🔴 dedup 키는 그대로 둔다 — `[취소공고]` 접두를 announcement_dedup_key가 걷어내지 않으므로
-- 취소공고는 원공고와 별개 그룹으로 남는다(838그룹 재편을 2건과 바꾸지 않는다).
-- 대신 「그 별개 그룹이 존재하는가」만 계산해 원공고 대표행에 플래그로 붙인다.
-- 🔴 제목 문자열이 아니라 dedup 키를 쓴다 — 접두 제거·따옴표 제거·공백 제거·연속 마침표
-- 축약이 전부 announcement_dedup_key 안에 있어서, 그 함수가 바뀌면 이 매칭도 따라온다.
-- `[취소공고]`에는 공백·따옴표·마침표가 없어 정규화를 거쳐도 접두 6글자가 그대로 남는다.
-- ⚠️ 소스를 조건에 넣지 않는다 — 표본 2건이 전부 LH일 뿐 LH 전용이라는 근거가 없다.
-- ⚠️ 취소행 자체는 여전히 자기 그룹으로 조회된다. 숨기지 않는다.
-- 🔴 2026-09-25(B30) — 회차 조건을 더했다: 제목 키 + 접수 마감일(apply_end).
--   제목 키만 보면 그룹 대표(최신 회차)에 배지가 붙어, 취소되지 않은 다음 회차가 취소된 것처럼 보였다
--   (태백철암1 9/14 회차 · 청주지북A4 6/5 회차 — 둘 다 취소 대상은 앞 회차였다).
--   취소공고 2건 모두 대상 회차와 apply_end 가 같다(태백 10/14 · 청주 5/29). 공고일은 청주에서 갈린다(취소 5/21 ↔ 대상 5/15).
--   한쪽 apply_end 가 NULL 이면 종전처럼 제목만 본다.
--   dedup_key 대신 title_key 를 써서 P1 으로 떼어진 회차('#회차날짜' 꼬리)도 배지를 받는다.
--   ⚠️ 화면 zfPairedCancelIds · zfCheckDedupMirror 가 같은 규칙의 거울이다 — 함께 바꾼다.
-- 🔴 2026-09-25(H1) — MATERIALIZED: 한 번만 계산한다. 인라인되면 아래 has_cancel_notice EXISTS 가
--   대표행마다 base 전체(3,066행)를 다시 훑는 상관 서브쿼리가 되어(loops=906) anon statement_timeout 3s 를 넘었다.
cancel_keys AS MATERIALIZED (
  SELECT DISTINCT substr(title_key, 7) AS orig_title_key, apply_end AS cancel_apply_end
  FROM base
  WHERE substr(title_key, 1, 6) = '[취소공고]'
    AND length(title_key) > 6
),
winner AS (
  SELECT DISTINCT ON (b.dedup_key) b.*
  FROM base b
  ORDER BY b.dedup_key,
    b.linked_in,
    b.announcement_date DESC NULLS LAST,
    CASE WHEN b.own_pblanc_id IN (SELECT pblanc_id FROM superseded_pblanc_ids) THEN 1 ELSE 0 END,
    CASE WHEN b.is_revised THEN 0 ELSE 1 END,
    CASE b.source WHEN 'LH' THEN 1 WHEN 'MYHOME' THEN 2 ELSE 3 END,
    b.created_at DESC,
    b.id ASC
),
-- 🔴 2026-10-14(코드 — 표지 일정 칸이 다른 회차 형제에서 채워지는 문제) — 대표(winner)와 **같은 회차**인 형제에서만 채운다.
--   같은 회차 = 대표 자신 ∨ 같은 apply_end ∨ 같은 회차 날짜(round_date) ∨ (대표가 LH ∧ MYHOME 형제 url 의 panId = 대표 announcement_id).
--   앞 둘은 open_past_rounds 가 회차를 떼는 조건(회차 날짜·apply_end 둘 다 다름)의 반대다 — 그 조건으로 떼지지 않은 지난 회차(접수마감)가
--   대표 그룹에 남아 일정 칸을 채우던 것을 막는다.
--   계기: 김제하동 …20908(접수 10-20~21) 자기 발표일 NULL — 같은 회차 MYHOME 21402_1 이 들어오기 전(2026-10-14 10:10~13:30 KST) 표지가
--   지난 회차 MYHOME 21167_1(접수 09-15~17)의 발표일 11-30 을 냈다. 새 회차 LH 행이 MYHOME 짝보다 먼저 들어오는 회차마다 되풀이된다.
--   한 기준만 쓰면 같은 회차 값을 잃는다(2026-10-14 실측 · 형제에서 채운 칸 763): apply_end 만 → 9카드 21칸(LH·MYHOME 마감일 1~2일 차) ·
--   회차 날짜만 → 14카드 16칸(공고일 차) · 넷의 합이면 걸러지는 칸은 다른 게시물(panId)·다른 회차 날짜·다른 마감일인 …20176 apply_start 1칸뿐.
--   panId 는 대표가 LH 일 때만 본다 — MYHOME url panId 는 앞 회차 LH 를 가리킬 수 있어(21197 → …20344) MYHOME 대표에서 거꾸로 따라가면
--   지난 회차 값이 다시 들어온다. LH 대표 쪽은 그룹 안 MYHOME 이 대표보다 늦지 않으므로(대표 = 공고일 최신) 그 함정이 없다.
--   winner 를 쓰므로 이 CTE 는 winner 뒤에 둔다(종전에는 first_seen 앞).
-- 🔴 2026-09-25(B26) — 결정적 꼬리키 id DESC 를 더했다. 같은 dedup_key 안에 created_at 이 같은 행
--   (MYHOME 다블록 한 배치)이 실재해, 어느 형제의 값이 뽑히는지가 실행 계획에 따라 갈렸다 — P1 로 계획이
--   바뀌자 접수마감 카드들의 building_name 이 다른 블록 이름으로 바뀐 것으로 드러났다. 종전 정의도 같은
--   데이터에서 계획에 따라 다른 값을 냈다(2026-09-25 실측) — 되돌아갈 「종전 값」이 고정돼 있지 않았다.
--   방향은 best_location 과 같은 id DESC 다 — 표지의 주소(best_precise)와 건물명이 같은 블록 행에서 온다
--   (건물명이 2종 이상인 146그룹 중 id DESC 142 · id ASC 29).
-- 🔵 2026-09-30 — 붙은 공고문(linked_in)의 일정은 LH 카드 일정의 폴백으로 쓰지 않는다 — 공고문마다 일정이 다르다(아산 신창·인주 ↔ 탕정2).
--   공고문별 접수기간은 화면이 링크 표로 따로 받는다.
best_schedule AS (
  SELECT b.dedup_key,
    (array_agg(b.apply_start ORDER BY b.created_at DESC, b.id DESC) FILTER (WHERE b.apply_start IS NOT NULL AND NOT b.linked_in))[1] AS best_apply_start,
    (array_agg(b.doc_submit_announce_date ORDER BY b.created_at DESC, b.id DESC) FILTER (WHERE b.doc_submit_announce_date IS NOT NULL AND NOT b.linked_in))[1] AS best_doc_submit_announce_date,
    (array_agg(b.doc_submit_start ORDER BY b.created_at DESC, b.id DESC) FILTER (WHERE b.doc_submit_start IS NOT NULL AND NOT b.linked_in))[1] AS best_doc_submit_start,
    (array_agg(b.doc_submit_end ORDER BY b.created_at DESC, b.id DESC) FILTER (WHERE b.doc_submit_end IS NOT NULL AND NOT b.linked_in))[1] AS best_doc_submit_end,
    (array_agg(b.winner_announce_date ORDER BY b.created_at DESC, b.id DESC) FILTER (WHERE b.winner_announce_date IS NOT NULL AND NOT b.linked_in))[1] AS best_winner_announce_date,
    (array_agg(b.contract_start ORDER BY b.created_at DESC, b.id DESC) FILTER (WHERE b.contract_start IS NOT NULL AND NOT b.linked_in))[1] AS best_contract_start,
    (array_agg(b.contract_end ORDER BY b.created_at DESC, b.id DESC) FILTER (WHERE b.contract_end IS NOT NULL AND NOT b.linked_in))[1] AS best_contract_end,
    (array_agg(b.building_name ORDER BY b.created_at DESC, b.id DESC) FILTER (WHERE b.building_name IS NOT NULL AND NOT b.linked_in))[1] AS best_building_name
  FROM base b
  JOIN winner w ON w.dedup_key = b.dedup_key
  WHERE b.announcement_id = w.announcement_id
     OR b.apply_end IS NOT DISTINCT FROM w.apply_end
     OR b.round_date IS NOT DISTINCT FROM w.round_date
     OR (w.source = 'LH' AND b.source = 'MYHOME' AND substring(b.url from 'panId=([0-9]+)') = w.announcement_id)
  GROUP BY b.dedup_key
),
-- 🔴 2026-10-07(Z-2 ① PR-A) — 단지 수는 **이번 회차** 세대 행의 단지명으로 센다(get_announcement_sites ⑴ 회차 거름의 거울).
--   이번 회차 = 대표(winner) 행 자신 ∨ 대표와 같은 apply_end ∨ 같은 게시물 링크로 붙은 행(same_round_units 와 같은 규칙 + 대표 자신).
--   모양 판정(hu_on_block)은 site_shape 그대로 그룹 전체로 본다. 지금(이전 전) 942장 block_count 불변(대조 2026-10-07).
--   MATERIALIZED: 세대 표를 한 번만 묶는다(site_shape 와 같은 까닭).
site_round AS MATERIALIZED (
  SELECT w.dedup_key, count(DISTINCT NULLIF(btrim(h.building_name), '')) AS n_site
  FROM winner w
  JOIN base b ON b.dedup_key = w.dedup_key
             AND (b.announcement_id = w.announcement_id OR b.apply_end = w.apply_end OR b.linked_in)
  JOIN public.housing_units h ON h.announcement_id = b.announcement_id
  GROUP BY w.dedup_key
),
block_count AS (
  SELECT a.dedup_key,
    CASE WHEN a.n >= 2 AND sr.n_site >= 2 AND NOT ss.hu_on_block THEN sr.n_site ELSE a.n END AS n
  FROM block_count_addr a
  LEFT JOIN site_shape ss ON ss.dedup_key = a.dedup_key
  LEFT JOIN site_round sr ON sr.dedup_key = a.dedup_key
),
-- 🔴 2026-09-29(코드 회차 3) — LH 다단지 카드의 단지명 「A 외 N개 단지」를 **같은 회차 세대 행**으로 다시 센다.
--   EF 가 붙인 접미(dsSbd 수)는 원문이 모집하지 않는 단지까지 셀 수 있다 — 보성·순천·광양 …0667 은 「보성운곡 국민임대 외 4개 단지」
--   (5)인데 같은 회차 세대 행은 4단지이고 보성운곡은 그 안에 없다 · 목포·무안·영암·완도 …0734 는 7 대 6.
--   대상: 대표가 LH ∧ 대표 building_name 에 그 접미가 있음 ∧ 대표와 **같은 apply_end** 의 그룹 구성원에 세대 행이 있음.
--   🔴 같은 회차만 센다 — 그룹의 옛 회차 세대 행까지 세면 원주무실 …0783 (3 → 7)·구미구평 …0709 (5 → 10)처럼 부푼다.
--   ⚠️ 「완료 계열 분석이 있다」를 announcement_analysis 로 직접 보지 않는다 — 이 함수는 INVOKER 이고 그 표는 anon 에
--      SELECT 가 없다(2026-09-29 요약 함수 장애와 같은 자리). 세대 행은 분석 반영으로만 생기므로 그것을 재료로 쓴다
--      (2026-09-29 실측: 접미 카드 중 같은 회차 세대 행이 있는 것은 전부 같은 회차 완료 계열 분석이 있다).
--   단지 키 = 건물 머리 키(화면 zfBuildingKeyOf 와 같은 식: building_name, 없으면 address)에서 꼬리 「(N개동)」·「(…, N개동)」만 뗀 것.
--   🔴 괄호 꼬리를 통째로 떼지 않는다 — 제주 일도·삼도 …0804 의 「(H-1BL)」·「(H-2BL)」은 서로 다른 단지다(떼면 3 → 2).
--   바꾸는 것은 **센 수가 2 이상이고, 접미의 수와 다르거나 대표 이름이 단지 키에 없을 때**다 — 둘 다 맞으면 EF 이름을 그대로 둔다(대조군 불변).
--   대표 이름 A: 종전 이름(접미를 뗀 것)이 같은 회차 단지 키와 공백 무시 부분 일치하면 그대로 · 아니면 대표 주소(region)의
--   시군구에 있는 단지 · 그래도 없으면 구성원 ID 순 첫 단지. 형식 「A 외 N개 단지」는 종전과 같다.
--   지역(region_names)·block_count 는 바꾸지 않는다 — 두 카드 모두 같은 회차 세대 행의 구성원 지역과 이미 같다(2026-09-29 대조).
same_round_units AS (
  SELECT w.dedup_key, w.building_name AS w_building_name, w.region AS w_region,
    b.announcement_id AS gid, b.sido_nm, b.sigungu_nm,
    regexp_replace(COALESCE(NULLIF(btrim(h.building_name), ''), h.address), '\s*\(([^()]*,\s*)?\d+개동\)\s*$', '') AS unit_key
  FROM winner w
  -- 🔵 2026-09-30 — 같은 게시물로 붙은 공고문(linked_in)은 접수 마감일이 달라도 같은 회차다(링크 규칙이 같은 날짜를 요구한다).
  JOIN base b ON b.dedup_key = w.dedup_key AND (b.apply_end = w.apply_end OR b.linked_in)
  JOIN public.housing_units h ON h.announcement_id = b.announcement_id
  WHERE w.source = 'LH'
    AND w.building_name ~ '\s외\s+\d+개\s*단지\s*$'
),
same_round_complex AS (
  SELECT dedup_key,
    max(w_building_name) AS w_building_name,
    regexp_replace(max(w_building_name), '\s외\s+\d+개\s*단지\s*$', '') AS old_lead,
    count(DISTINCT unit_key) AS n,
    bool_or(position(regexp_replace(unit_key, '\s', '', 'g') IN regexp_replace(regexp_replace(w_building_name, '\s외\s+\d+개\s*단지\s*$', ''), '\s', '', 'g')) > 0
         OR position(regexp_replace(regexp_replace(w_building_name, '\s외\s+\d+개\s*단지\s*$', ''), '\s', '', 'g') IN regexp_replace(unit_key, '\s', '', 'g')) > 0
         -- 🔵 2026-09-29(매입 홍보물 회차 3) — 종전 이름 첫 한글 덩어리(2자 이상)가 단지 키에 들어 있어도 같은 단지로 본다.
         --   EF 이름과 세대 행 이름은 같은 단지를 다르게 적는다: 「원주무실(7) 국민임대」↔「원주무실7」 · 「아산탕정2-A7BL」↔「아산탕정LH7단지」
         --   · 「경산하양 A-3블록 행복주택」↔「경산하양3」 · 「인천서창 14BL」↔「인천서창 14단지」 · 「효자5국민임대 B1블록」↔「전주효자5」.
         OR position(substring(w_building_name FROM '[가-힣]{2,}') IN regexp_replace(unit_key, '\s', '', 'g')) > 0) AS lead_found,
    (array_agg(unit_key ORDER BY (w_region LIKE sido_nm || ' ' || sigungu_nm || ' %') IS NOT TRUE, gid, unit_key))[1] AS fallback_lead
  FROM same_round_units
  WHERE unit_key IS NOT NULL AND unit_key <> ''
  GROUP BY dedup_key
),
-- 🔴 2026-10-01(운영 — null 인자 근본) — MATERIALIZED 로 한 번만 계산한다. 인자를 상수로 못 받는 호출(PostgREST 가 null 을 명시해 보낸 경우)은
--   일반 계획이 되어 마지막 WHERE 의 OR 조건 때문에 대표 행 추정이 1로 떨어지고, 이 CTE(같은 회차 세대 행 다시 세기)를 대표마다
--   다시 돌렸다(925회 × 4.9ms = anon 3초 초과 500). 행·값은 그대로다 — 계산 횟수만 한 번으로 묶는다.
complex_name AS MATERIALIZED (
  SELECT dedup_key,
    CASE WHEN lead_found THEN old_lead ELSE fallback_lead END || ' 외 ' || (n - 1) || '개 단지' AS building_name
  FROM same_round_complex
  WHERE n >= 2
    AND (n <> substring(w_building_name FROM '\s외\s+(\d+)개\s*단지\s*$')::int + 1
         -- 🔵 2026-09-29(매입 홍보물 회차 3) — 수가 같아도 대표 이름이 같은 회차 단지 키에 없으면 고른다(군산 …0663).
         OR NOT lead_found)
),
recheck_pending AS MATERIALIZED (
  SELECT b.dedup_key, string_agg(DISTINCT p.branch, ',' ORDER BY p.branch) AS branches
  FROM public.listing_pending_rechecks() p
  JOIN base b ON b.announcement_id = p.announcement_id
  GROUP BY b.dedup_key
)
SELECT
  w.source, w.announcement_id, w.title, w.region,
  CASE
    WHEN nw.dedup_key IS NOT NULL THEN '전국'
    WHEN bl.best_sido IS NOT NULL THEN bl.best_sido
    WHEN w.region = '서울' THEN '서울특별시'
    ELSE COALESCE(SUBSTRING(w.region FROM '^\S+?[시도]'), SPLIT_PART(w.region, ' ', 1))
  END AS region_top,
  bl.best_sido AS sido_nm,
  COALESCE(bl.best_sigungu, ub.best_sigungu) AS sigungu_nm,
  w.housing_type, w.supply_org, w.announcement_date,
  COALESCE(w.apply_start, bs.best_apply_start) AS apply_start,
  w.apply_end,
  w.status,
  w.url, w.is_revised,
  w.area_min, w.area_max, w.rent_min,
  w.deposit_min, w.total_units,
  w.move_in_date,
  w.created_at,
  w.mymy_applicable, w.supply_form, w.application_method,
  w.recruit_multiplier, w.pair_announcement_key,
  COALESCE(w.precise_address, bl.best_precise) AS precise_address,
  w.is_relaxed_recruitment, w.relaxation_detail, w.selection_method,
  w.contract_before_verification, w.rent_exemption_until, w.rent_exemption_note,
  w.revision_note, w.revised_at, w.special_notes, w.revised_at_source,
  fs.first_seen_at,
  COALESCE(w.doc_submit_announce_date, bs.best_doc_submit_announce_date) AS doc_submit_announce_date,
  COALESCE(w.doc_submit_start, bs.best_doc_submit_start) AS doc_submit_start,
  COALESCE(w.doc_submit_end, bs.best_doc_submit_end) AS doc_submit_end,
  -- 🔴 2026-10-14(코드 — LH 카드 발표일 A) — LH 카드의 발표일은 LH 원문이 먼저다. LH 상세 일정이 한 벌로 들어온 LH 대표
  --   (schedule_varies = false)인데 자기 발표일이 비었으면 LH 가 날짜를 주지 않은 것으로 보고 형제(MYHOME) 값으로 채우지 않는다
  --   (화면 「원문 확인」 — 틀린 날짜를 보이느니 맞는 날짜를 잠시 숨긴다 · …20768 은 공고문 「개별 통보」인데 형제 12-31).
  --   대가: …20880 은 공고문의 10-28 을 잠시 잃는다 — 일정 표 발표 단계 값이 먼저인 판(v10.0 뒤)에서 되살린다.
  --   상세가 없을 때(NULL · 목록만)와 다단지(true)는 종전대로 같은 회차 형제 값. 서류·계약 칸은 같은 조건에서 형제가 채운 칸이 0이라 걸지 않았다.
  CASE WHEN w.source = 'LH' AND w.schedule_varies IS FALSE AND w.winner_announce_date IS NULL THEN NULL
       ELSE COALESCE(w.winner_announce_date, bs.best_winner_announce_date) END AS winner_announce_date,
  COALESCE(w.contract_start, bs.best_contract_start) AS contract_start,
  COALESCE(w.contract_end, bs.best_contract_end) AS contract_end,
  -- 🔴 2026-09-29(코드 회차 3) — 같은 회차 세대 행으로 다시 센 단지명이 있으면 그것(complex_name 주석).
  COALESCE(cn.building_name, w.building_name, bs.best_building_name) AS building_name,
  -- 🔵 2026-12-01(우편함 「코드·운영 — 서른일곱째」 1 · 목록 응답 가볍게 안 ① · 다운님 승인 2026-12-01 09:22) — 닫힌 행(서버 status 「접수마감」 ∧
  --   마감 없음·지남(KST))은 첨부 목록을 싣지 않는다(NULL · 반환형·칸 순서 그대로). 화면은 상세를 펼칠 때만 announcements 에서 받는다(판 S #1378 zfFetchAttachments).
  --   서버 접수마감이어도 마감이 오늘 이후인 행(화면-열린 · 순위별 창 사이 등)은 종전대로 싣는다. 화면 밖 소비자는 모두 announcements 를 직접 읽는다(0장 1 grep).
  CASE WHEN w.status = '접수마감' AND (w.apply_end IS NULL OR w.apply_end < (now() AT TIME ZONE 'Asia/Seoul')::date)
       THEN NULL ELSE w.attachment_urls END AS attachment_urls,
  EXISTS (SELECT 1 FROM cancel_keys ck
          WHERE ck.orig_title_key = w.title_key
            AND (ck.cancel_apply_end IS NULL OR w.apply_end IS NULL OR ck.cancel_apply_end = w.apply_end)) AS has_cancel_notice,
  rs.region_names,
  CASE WHEN bc.n >= 2 THEN bc.n ELSE 1 END AS block_count,
  -- 🔴 2026-09-17 추가한 둘. 대표행(winner) 값을 그대로 낸다 — 형제 행에서 끌어오지
  -- 않는다(best_* 계열과 다르다). 회차 축은 이번에 바꾸지 않으므로 화면이 읽기만 한다.
  w.first_announcement_date,
  w.schedule_varies,
  -- 🔴 2026-09-28(B59) 추가한 둘 — 대표행(winner) 값만 본다. 기존 칸·행 집합은 그대로다(칸 추가뿐, 숨기지 않는다).
  --   apply_end_confirmed : 원문으로 확정한 접수 마감일(B53 칸). 있으면 apply_end 도 이미 이 값이다(보호 트리거).
  --   apply_period_check  : 「접수기간 확인 필요」 — MYHOME 대표 ∧ 공급기관이 LH 아님 ∧ 확정값 없음
  --                          ∧ (공사 신뢰 check ∨ apply_end = winner_announce_date). 대표가 LH 행이면 판정하지 않는다.
  --   ⚠️ supply_org 가 NULL 인 MYHOME 행은 공사를 모르므로 판정하지 않는다(false).
  w.apply_end_confirmed,
  (w.source = 'MYHOME' AND w.supply_org IS NOT NULL AND w.supply_org <> 'LH'
   AND w.apply_start_confirmed IS NULL AND w.apply_end_confirmed IS NULL
   AND (pt.period_trust = 'check' OR w.apply_end = w.winner_announce_date)) IS TRUE AS apply_period_check,
  -- 🔵 2026-10-16(우편함 「코드 — 관측 정정일 …(…0877)」) 칸 추가뿐 — 행 집합·다른 칸은 그대로다.
  --   관측 정정일 = LH 가 정정 게시일을 따로 주지 않은 정정 대표(announcement_date = first_announcement_date — LH 는 정정 게시 시각을
  --   PAN_NT_ST_DT 한 칸에만 주고 그것을 원공고일로 둘 수 있다 · …0877 10-06)의 「우리가 정정 행을 처음 본 날」(created_at 의 KST 날짜).
  --   🔴 원공고를 먼저 본 경우만 — 같은 묶음 · 같은 원공고일(first_announcement_date)의 다른 LH 행(붙은 행 제외)을 5분 넘게 먼저 봤을 때.
  --   (수집 주기는 10분 — 같은 수집 회차에 함께 들어온 원공고·정정은 거른다: …19312 장기 창 첫 수집 10-11 은 원공고 …19308 과 같은 순간이다.)
  --   「비정정 행」으로 걸지 않는다 — 정정본이 들어오면 원공고 행도 is_revised 가 참이 된다(…0875).
  --   원공고일보다 뒤인 날만 낸다(같은 날 정정 …20920 은 NULL — 표지·자리가 그대로다). 화면 정정일 순서: 사용자 확인 → LH 게시일 → 이것.
  CASE WHEN w.source = 'LH' AND w.is_revised IS TRUE AND w.first_announcement_date IS NOT NULL
        AND w.announcement_date = w.first_announcement_date
        AND (w.created_at AT TIME ZONE 'Asia/Seoul')::date > w.first_announcement_date
        AND EXISTS (SELECT 1 FROM base o
                     WHERE o.dedup_key = w.dedup_key AND o.source = 'LH' AND NOT o.linked_in
                       AND o.announcement_id <> w.announcement_id
                       AND o.first_announcement_date = w.first_announcement_date
                       AND o.created_at < w.created_at - interval '5 minutes')
       THEN (w.created_at AT TIME ZONE 'Asia/Seoul')::date END AS revision_seen_date,
  rp.branches AS recheck_pending
FROM winner w
JOIN best_location bl ON bl.dedup_key = w.dedup_key
JOIN best_schedule bs ON bs.dedup_key = w.dedup_key
JOIN first_seen fs ON fs.dedup_key = w.dedup_key
LEFT JOIN region_set rs ON rs.dedup_key = w.dedup_key
LEFT JOIN nationwide_set nw ON nw.dedup_key = w.dedup_key
LEFT JOIN unit_best ub ON ub.dedup_key = w.dedup_key
LEFT JOIN block_count bc ON bc.dedup_key = w.dedup_key
LEFT JOIN complex_name cn ON cn.dedup_key = w.dedup_key
LEFT JOIN public.supply_org_period_trust pt ON pt.supply_org = w.supply_org
LEFT JOIN recheck_pending rp ON rp.dedup_key = w.dedup_key
WHERE (
    p_region IS NULL
    OR bl.best_sido = p_region
    OR CASE
         WHEN w.region = '서울' THEN '서울특별시'
         ELSE COALESCE(SUBSTRING(w.region FROM '^\S+?[시도]'), SPLIT_PART(w.region, ' ', 1))
       END = p_region
    -- 🔵 2026-09-30(표시층·필터) — 실제 전국 모집(시도 「전국」)은 어느 지역 필터에도 함께 뜬다.
    --   지역이 있는데 LH 지역본부 칸이 「전국」이던 공고는 수집 매핑(sidoOfNationwide)·데이터 정정으로 제 시도를 갖는다.
    OR COALESCE(bl.best_sido, CASE
         WHEN w.region = '서울' THEN '서울특별시'
         ELSE COALESCE(SUBSTRING(w.region FROM '^\S+?[시도]'), SPLIT_PART(w.region, ' ', 1))
       END) = '전국'
    -- 🔵 2026-09-30(코드 — 여러 시도) — 여러 시도에 걸친 공고(대구경북·대전충남·인천/부천·부산울산)는
    --   걸친 시도 전부의 지역 필터에 뜬다. 재료는 region_names(「시도 시군구」 — 그룹 형제 행)의 시도 마디다.
    --   대표 시도(region_top·sido_nm)와 카드 첫 줄은 그대로 — 행 집합만 넓어진다.
    OR EXISTS (SELECT 1 FROM unnest(rs.region_names) rn WHERE split_part(rn, ' ', 1) = p_region)
    -- 🔵 2026-10-18(N21) — 원문 「사업대상지역 : 전국」 묶음(nationwide_set — 위 CTE 주석).
    OR nw.dedup_key IS NOT NULL
  )
  AND (
    p_type IS NULL
    -- 🔵 2026-12-02(우편함 「코드·운영 — 쉰한째」 2 · 표시층 #1417 회신 ②) — 화면 classifyNoticeType 과 같은 순서: 공급유형의 마지막 「 - 」 뒤 하위 유형 글자를
    --   먼저 재고(「공공분양 - 행복주택(신혼희망)」 → 행복주택 · 종전엔 「분양」이 먼저 걸려 분양주택), 거기서 「기타」면 공급유형 + 제목 전체로 잰다.
    --   부르는 쪽은 지금 운영 점검 탐침뿐(화면은 2026-12-02 #1417 뒤 p_type 을 안 보냄) — 인자는 옛 캐시 화면 호출이 404 나지 않게 그대로 둔다.
    OR (SELECT CASE WHEN z.c_sub <> '기타' THEN z.c_sub ELSE z.c_all END
          FROM (SELECT
            CASE
              WHEN s.t LIKE '%토지%' THEN '토지'
              WHEN s.t LIKE '%상가%' OR s.t LIKE '%점포%' THEN '상가'
              WHEN s.t LIKE '%분양%' AND s.t NOT LIKE '%분양전환%' THEN '분양주택'
              WHEN s.t LIKE '%매입임대%' OR s.t LIKE '%전세임대%' OR s.t LIKE '%전세주택%' THEN '매입·전세임대'
              WHEN s.t LIKE '%행복주택%' THEN '행복주택'
              WHEN s.t LIKE '%영구임대%' THEN '영구임대'
              WHEN s.t LIKE '%국민임대%' THEN '국민임대'
              WHEN s.t LIKE '%공공임대%' THEN '공공임대'
              ELSE '기타' END AS c_sub,
            CASE
              WHEN a.t LIKE '%토지%' THEN '토지'
              WHEN a.t LIKE '%상가%' OR a.t LIKE '%점포%' THEN '상가'
              WHEN a.t LIKE '%분양%' AND a.t NOT LIKE '%분양전환%' THEN '분양주택'
              WHEN a.t LIKE '%매입임대%' OR a.t LIKE '%전세임대%' OR a.t LIKE '%전세주택%' THEN '매입·전세임대'
              WHEN a.t LIKE '%행복주택%' THEN '행복주택'
              WHEN a.t LIKE '%영구임대%' THEN '영구임대'
              WHEN a.t LIKE '%국민임대%' THEN '국민임대'
              WHEN a.t LIKE '%공공임대%' THEN '공공임대'
              ELSE '기타' END AS c_all
            FROM (SELECT CASE WHEN coalesce(w.housing_type, '') LIKE '% - %'
                              THEN btrim(regexp_replace(w.housing_type, '^.* - ', '')) ELSE '' END AS t) s,
                 (SELECT coalesce(w.housing_type, '') || ' ' || coalesce(w.title, '') AS t) a) z) = p_type
  )
  AND (
    p_status IS NULL
    OR (p_status = '정정공고' AND w.is_revised = true)
    OR (p_status <> '정정공고' AND w.status = p_status)
  );
$function$;

-- 시험(파일 안 하위 트랜잭션 — 끝에 일부러 예외를 던져 그 안 쓰기를 모두 되돌린다 · check · apply 둘 다 운영 값 변화 0).
--   (가) 가지·시험 실행 기록에 ℹ️ 하나 · ⚠️ 하나 → 돌려주는 수 1 · info 행 1(reason 에 값) · warn 행 1
--   (나) main 화면 실행 ℹ️ runner 「마지막 자리」 행 → 상태판 screen_stall 그대로(관리자 JWT 주장은 하위 트랜잭션 안에서만 · 값 출력 0)
--   (다) p_type: 하위 유형 「행복주택(신혼희망)」 열린 대표가 '분양주택' 에 0 · '행복주택' 에 전부.
DO $$
declare t timestamptz := now() + interval '3 seconds'; n int; ni int; nw int; ri text; v0 jsonb; v1 jsonb; v_has boolean;
        hb int; hh int; hn int; begin
  begin
    n := public.ops_health_record(jsonb_build_object('at', t, 'ref', 'claude/test-51', 'kind', 'ops', 'simulate', 'test', 'run_url', 'https://example.invalid/51',
           'checks', jsonb_build_array(jsonb_build_object('id', 'test_info', 'name', '시험 ℹ️', 'status', 'info', 'value', '값 12 · 묶음 3'),
                                       jsonb_build_object('id', 'test_warn', 'name', '시험 ⚠️', 'status', 'warn', 'value', '경고'),
                                       jsonb_build_object('id', 'test_pass', 'name', '시험 ✅', 'status', 'pass', 'value', '통과'))));
    select count(*) filter (where result = 'info'), count(*) filter (where result = 'warn'), max(reason) filter (where result = 'info')
      into ni, nw, ri from public.ops_health_findings where run_at = t;
    select exists (select 1 from zipfit_ops.admins) into v_has;
    if v_has then
      perform set_config('request.jwt.claims', json_build_object('sub', (select a.user_id from zipfit_ops.admins a order by a.added_at limit 1), 'role', 'authenticated')::text, true);
      perform set_config('request.jwt.claim.sub', (select a.user_id::text from zipfit_ops.admins a order by a.added_at limit 1), true);
      v0 := public.ops_status_board()->'health'->'screen_stall';
      perform public.ops_health_record(jsonb_build_object('at', t + interval '1 second', 'ref', 'main', 'kind', 'screen', 'run_url', 'https://example.invalid/51s',
             'checks', jsonb_build_array(jsonb_build_object('id', 'runner', 'name', '점검 실행', 'status', 'info', 'value', '시험 — 마지막 자리: 시험'))));
      v1 := public.ops_status_board()->'health'->'screen_stall';
    end if;
    select count(*) into hb from public.get_announcements_deduped(null, '분양주택') x where x.housing_type like '% - 행복주택%';
    select count(*) into hh from public.get_announcements_deduped(null, '행복주택') x where x.housing_type like '% - 행복주택%';
    select count(*) into hn from public.get_announcements_deduped() x where x.housing_type like '% - 행복주택%';
    raise exception 'ZIPFIT_TEST_ROLLBACK';
  exception when raise_exception then
    if sqlerrm <> 'ZIPFIT_TEST_ROLLBACK' then raise; end if;
  end;
  if n <> 1 or ni <> 1 or nw <> 1 or ri is distinct from '시험 ℹ️ — 값 12 · 묶음 3' or (v_has and v1 is distinct from v0) or hb <> 0 or hh <> hn then
    raise exception 'GUARD 쉰한째 시험 — 돌려준 수 % (기대 1) · info % · warn % · info reason % · screen_stall 그대로 % · 분양에 신혼희망 행복 % (기대 0) · 행복 % / 전체 %',
      n, ni, nw, ri, (v1 is not distinct from v0), hb, hh, hn;
  end if;
  raise notice '쉰한째 시험 통과 — info 1 · warn 1 · 돌려준 수 1 · screen_stall 그대로(관리자 %) · 신혼희망 행복 분양 0 · 행복 %/%', v_has, hh, hn;
end $$;
