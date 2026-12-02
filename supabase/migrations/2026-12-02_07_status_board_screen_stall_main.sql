-- 상태판 screen_stall — main 운영 실행만 센다(2026-12-02 · 우편함 「코드·운영 — 마흔일곱째」 1).
--   마흔여섯째부터 브랜치·PR·시험(simulate) 화면 점검도 ops_health_runs/findings 에 남는다 — 그 실패가 관리자 상태판 health.screen_stall 에
--   「화면 점검 멈춤」으로 뜨지 않게, 멈춤 기록(findings)은 같은 run_at 의 실행 행이 ref 'main' ∧ simulate 없음인 것만 · ok_after 도 같은 거름.
--   함수 교체(CREATE OR REPLACE)뿐 — 표 변경 0.
--   되돌리기: ops_status_board 를 supabase/rpc 이전 커밋 판으로 새 파일.
-- zipfit:function ops_status_board() acl={postgres=X/postgres,authenticated=X/postgres} secdef=true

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
                                                            where f.run_at = h.run_at and f.item = 'list_user_fail' limit 1))
                         from public.ops_health_runs h where h.ref = 'main' and h.kind = 'ops' and h.simulate is null order by h.run_at desc limit 1),
    -- 🔵 2026-11-03(우편함 「코드·운영 — 점검 세 줄 …」 3 · 표시층 시안 회신 D2) — health.attach0: 마지막 운영 점검(main)의 attach0_unanalyzed
    --   경고 기록 문구(「… — n: id(기관 · 시작), …」 · 경고가 아니면 value = null). 관리자 상태판 「새 공급기관」 줄이 이 문구에서 수·기관을 읽는다.
    'attach0', (select jsonb_build_object('run_at', h.run_at,
                                          'value', (select f.reason from public.ops_health_findings f
                                                     where f.run_at = h.run_at and f.item = 'attach0_unanalyzed' limit 1))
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

-- 시험(파일 안 하위 트랜잭션 — 끝에 일부러 예외를 던져 그 안 쓰기를 모두 되돌린다 · check · apply 둘 다 운영 값 변화 0).
--   관리자 한 명의 JWT 주장을 같은 하위 트랜잭션 안에서만 걸고(값은 어디에도 찍지 않는다):
--   (가) 브랜치 실행(ref 'claude/…') 실패 + 「마지막 자리」 멈춤 기록 → screen_stall 전후 같음
--   (나) 시험 실행(main ∧ simulate 있음) 실패 + 멈춤 기록 → 전후 같음
--   (다) 대조군 — main 운영 실행 실패 + 멈춤 기록 → screen_stall.run_at 이 그 시각으로 바뀜(거름이 「다 막음」이 아님을 증명).
DO $$
declare v0 jsonb; v1 jsonb; v2 jsonb; v3 jsonb; t timestamptz := now() + interval '1 second'; v_has boolean; begin
  begin
    select exists (select 1 from zipfit_ops.admins) into v_has;
    if not v_has then raise exception 'ZIPFIT_TEST_ROLLBACK'; end if;
    perform set_config('request.jwt.claims', json_build_object('sub', (select a.user_id from zipfit_ops.admins a order by a.added_at limit 1), 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', (select a.user_id::text from zipfit_ops.admins a order by a.added_at limit 1), true);
    v0 := public.ops_status_board()->'health'->'screen_stall';
    insert into public.ops_health_runs (run_at, ref, ok, n_pass, n_warn, n_fail, n_skip, failed, warned, run_url, kind, simulate)
    values (t, 'claude/test-47', false, 0, 0, 1, 0, array['runner'], '{}', 'https://example.invalid/branch', 'screen', null);
    insert into public.ops_health_findings (run_at, item, result, reason, run_url, kind)
    values (t, 'runner', 'fail', '감시 시한 멈춤 — 마지막 자리: 시험(가지)', 'https://example.invalid/branch', 'screen');
    v1 := public.ops_status_board()->'health'->'screen_stall';
    insert into public.ops_health_runs (run_at, ref, ok, n_pass, n_warn, n_fail, n_skip, failed, warned, run_url, kind, simulate)
    values (t + interval '1 second', 'main', false, 0, 0, 1, 0, array['runner'], '{}', 'https://example.invalid/sim', 'screen', 'runner_stall');
    insert into public.ops_health_findings (run_at, item, result, reason, run_url, kind)
    values (t + interval '1 second', 'runner', 'fail', '감시 시한 멈춤 — 마지막 자리: 시험(simulate)', 'https://example.invalid/sim', 'screen');
    v2 := public.ops_status_board()->'health'->'screen_stall';
    insert into public.ops_health_runs (run_at, ref, ok, n_pass, n_warn, n_fail, n_skip, failed, warned, run_url, kind, simulate)
    values (t + interval '2 seconds', 'main', false, 0, 0, 1, 0, array['runner'], '{}', 'https://example.invalid/main', 'screen', null);
    insert into public.ops_health_findings (run_at, item, result, reason, run_url, kind)
    values (t + interval '2 seconds', 'runner', 'fail', '감시 시한 멈춤 — 마지막 자리: 시험(main)', 'https://example.invalid/main', 'screen');
    v3 := public.ops_status_board()->'health'->'screen_stall';
    raise exception 'ZIPFIT_TEST_ROLLBACK';
  exception when raise_exception then
    if sqlerrm <> 'ZIPFIT_TEST_ROLLBACK' then raise; end if;
  end;
  if not v_has then raise notice '마흔일곱째 1 시험 — 관리자 0 · 건너뜀'; return; end if;
  if v1 is distinct from v0 or v2 is distinct from v0 or (v3->>'run_at')::timestamptz is distinct from t + interval '2 seconds' then
    raise exception 'GUARD 마흔일곱째 1 시험 — 가지 뒤 같음 % · 시험 뒤 같음 % · main 대조군 run_at 맞음 %',
      v1 is not distinct from v0, v2 is not distinct from v0, (v3->>'run_at')::timestamptz is not distinct from t + interval '2 seconds';
  end if;
  raise notice '마흔일곱째 1 시험 통과 — 가지 실패 · 시험 실패 뒤 screen_stall 그대로 · main 대조군만 바뀜';
end $$;
