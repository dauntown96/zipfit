-- 지방공사·시 받기 문지기(2026-12-09 · 우편함 「코드·운영 — 12-09 일곱째 묶음」 덧 할 일 0·2 · 다운님 결정 12-09 17:24 「LH 선례(11-10)대로 진행」).
--   LH 문지기(lh_file_gate · 2026-11-10 몰림 막기 · 차단 감지)와 같은 꼴을 지방공사·시 받기 길(EF fetch-attachment · _shared/board-hosts.ts gate: true 호스트)에 건다.
-- ① 표 board_file_fetch_log — LH(apply.lh.or.kr) 밖 호스트를 본 받기 길(일반·분할 업로드)로 부를 때마다 한 행(호스트 · 경로 · robots 판정 · 문지기 대상 여부 · 허락 · 사유 · 결과).
--    RLS 켬 · 정책 0 · service_role 만(lh_file_fetch_log 와 같다). 본문·바이트는 적지 않는다.
-- ② 표 board_file_host_stop — 차단 감지로 멈춘 호스트 한 행. 행이 있는 동안 그 호스트 받기는 막힌다. 🔴 다시 켜기는 사람 판단(그 행을 지운다 — 데이터 쓰기).
-- ③ board_file_gate(url, 목적, 공고, robots, 문지기 대상) — 문지기 대상이 아니면 기록만(허락) · 대상이면 호스트마다
--    동시 받기 1(180초 넘은 행은 끝난 것으로) · 받기 사이 최소 3000ms · 10분 상한 40 을 「기다림」(allow false · wait_ms · 기록 행 없음)으로 · 멈춘 호스트는 막음.
--    🔵 robots: EF 가 사이트 전체 막힘(`User-agent: *` `Disallow: /`)이면 p_refuse(사유)를 넘겨 막음으로 적는다(덧 2 · 다운님 판정 17:33) · 경로 일부 막힘은 적기만 한다.
-- ④ board_file_gate_done(행, 결과) — 결과를 적고, 그 호스트 최근 허락 3번이 모두 차단 꼴이면 그 자리에서 멈춘다
--    (lh_file_gate_done 과 같은 갈래: 단단한 꼴 upstream_403 · upstream_429 · html_response 만이면 서로 다른 경로 둘 이상 · 무른 꼴 conn_error · aborted 가 섞이면 서로 다른 경로 셋).
-- 되돌리기: drop function board_file_gate_done(bigint, text), board_file_gate(text, text, text, text, boolean, text) · drop table board_file_host_stop, board_file_fetch_log.
-- zipfit:function board_file_gate(text,text,text,text,boolean,text) acl={postgres=X/postgres,service_role=X/postgres} secdef=false
-- zipfit:function board_file_gate_done(bigint,text) acl={postgres=X/postgres,service_role=X/postgres} secdef=false

create table public.board_file_fetch_log (
  id              bigint generated always as identity primary key,
  at              timestamptz not null default now(),
  host            text        not null,
  path            text,
  announcement_id text,
  purpose         text        not null default 'fetch',
  robots          text        check (robots in ('허용', '막힘', '미측정')),
  gated           boolean     not null,
  allowed         boolean     not null,
  reason          text        not null,
  outcome         text,
  outcome_at      timestamptz
);
create index board_file_fetch_log_host_at on public.board_file_fetch_log (host, at);
create index board_file_fetch_log_at on public.board_file_fetch_log (at);
comment on table public.board_file_fetch_log is
  'LH 밖 호스트 본 받기 기록(2026-12-09) — board_file_gate 가 결정마다 한 행 · 결과는 board_file_gate_done · robots 판정 기록 · 사이트 전체 막힘은 막음 행(2026-12-09 덧 2) · 본문·바이트 없음';
alter table public.board_file_fetch_log enable row level security;
revoke all on table public.board_file_fetch_log from public, anon, authenticated;
grant select, insert, update on table public.board_file_fetch_log to service_role;

create table public.board_file_host_stop (
  host       text primary key,
  stopped_at timestamptz not null default now(),
  reason     text        not null
);
comment on table public.board_file_host_stop is
  '차단 감지로 멈춘 받기 호스트(2026-12-09) — 행이 있는 동안 board_file_gate 가 그 호스트(gate 대상)를 막는다 · 다시 켜기는 사람(행 지움 — 데이터 쓰기) · health-ops board_file_block';
alter table public.board_file_host_stop enable row level security;
revoke all on table public.board_file_host_stop from public, anon, authenticated;
grant select, insert, delete on table public.board_file_host_stop to service_role;

CREATE OR REPLACE FUNCTION public.board_file_gate(p_url text, p_purpose text DEFAULT 'fetch'::text, p_announcement_id text DEFAULT NULL::text, p_robots text DEFAULT NULL::text, p_gated boolean DEFAULT false, p_refuse text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- 지방공사·시 받기 문지기(2026-12-09 · 우편함 「코드·운영 — 12-09 일곱째 묶음」 덧 할 일 0·2 · 다운님 결정 12-09 17:24 「LH 선례(11-10)대로 진행」).
-- EF fetch-attachment 가 LH(apply.lh.or.kr) 밖 호스트를 본 받기 길로 부르기 전에 부른다(service_role).
--   p_gated false(문지기 대상 아님) = 기록만 — 허락하고 한 행을 남긴다(robots 판정 기록 · 덧 할 일 2 「판정 함수만 · 거절은 끈 채」).
--   p_gated true(_shared/board-hosts.ts gate: true — 12-09 충북·창원·군산) = LH normal 몰림 막기와 같은 꼴을 호스트마다:
--     멈춘 호스트(board_file_host_stop 행) = 막음(기록) · 동시 받기 1(앞 허락 행 결과가 아직 없으면 · 180초 넘은 행은 끝난 것) ·
--     받기 사이 최소 3000ms · 10분 상한 40 — 셋 다 「기다림」(allow false · wait_ms · 기록 행 없음) → EF 가 그만큼 쉬고 다시 묻는다.
--     결정은 호스트별 권고 잠금으로 한 줄로 세운다.
--   p_refuse(사유) = EF 가 받지 않기로 한 요청(2026-12-09 덧 2 — robots 사이트 전체 막힘) — 막음 행 하나만 남긴다(문지기 대상이든 아니든 · 기다림 없음).
--   robots 경로 일부 막힘(p_robots '막힘' · p_refuse 없음)은 적기만 한다 — LH 선례(11-10)대로 받는다.
-- 반환: {allow, reason, host, gated, robots, log_id, wait_ms}
declare
  v_host text := lower(substring(coalesce(p_url, '') from '^[a-zA-Z]+://([^/:?#]+)'));
  v_path text := left(substring(coalesce(p_url, '') from '^[a-zA-Z]+://[^/?#]+([^#]*)'), 300);
  v_robots text := case when p_robots in ('허용', '막힘', '미측정') then p_robots end;
  v_gap int := 3000; v_cap int := 40;
  v_busy timestamptz; v_last timestamptz; v_n10 int; v_first timestamptz; v_stop text;
  v_allow boolean := true; v_reason text; v_id bigint;
begin
  if v_host is null then
    return jsonb_build_object('allow', false, 'reason', '주소에서 호스트를 읽지 못함', 'host', null, 'gated', coalesce(p_gated, false),
                              'robots', v_robots, 'log_id', null, 'wait_ms', null);
  end if;
  if p_refuse is not null then
    v_allow := false; v_reason := left(p_refuse, 300);
  elsif coalesce(p_gated, false) then
    perform pg_advisory_xact_lock(hashtext('zipfit.board_file_gate:' || v_host));
    select s.reason into v_stop from public.board_file_host_stop s where s.host = v_host;
    if v_stop is not null then
      v_allow := false; v_reason := left('멈춘 호스트 — ' || v_stop, 300);
    else
      select max(l.at) into v_busy from public.board_file_fetch_log l
       where l.host = v_host and l.gated and l.allowed and l.outcome is null and l.at > now() - interval '180 seconds';
      if v_busy is not null then
        return jsonb_build_object('allow', false, 'reason', '앞 받기가 아직 진행 중(호스트 동시 1) — 기다림', 'host', v_host, 'gated', true,
                                  'robots', v_robots, 'log_id', null, 'wait_ms', greatest(v_gap, 1500));
      end if;
      select max(l.at) into v_last from public.board_file_fetch_log l
       where l.host = v_host and l.gated and l.allowed and l.at > now() - make_interval(secs => v_gap / 1000.0);
      if v_last is not null then
        return jsonb_build_object('allow', false, 'reason', '받기 사이 최소 ' || v_gap || 'ms — 기다림', 'host', v_host, 'gated', true,
                                  'robots', v_robots, 'log_id', null,
                                  'wait_ms', greatest(ceil(v_gap - extract(epoch from now() - v_last) * 1000)::int, 100));
      end if;
      select count(*), min(l.at) into v_n10, v_first from public.board_file_fetch_log l
       where l.host = v_host and l.gated and l.allowed and l.at > now() - interval '10 minutes';
      if v_n10 >= v_cap then
        return jsonb_build_object('allow', false, 'reason', '10분 상한 ' || v_cap || ' — 기다림', 'host', v_host, 'gated', true,
                                  'robots', v_robots, 'log_id', null,
                                  'wait_ms', greatest(ceil(extract(epoch from v_first + interval '10 minutes' - now()) * 1000)::int, 1000));
      end if;
      v_reason := '문지기 허락';
    end if;
  else
    v_reason := '기록만(문지기 대상 아님)';
  end if;
  insert into public.board_file_fetch_log (host, path, announcement_id, purpose, robots, gated, allowed, reason)
  values (v_host, v_path, p_announcement_id, coalesce(p_purpose, 'fetch'), v_robots, coalesce(p_gated, false), v_allow, v_reason)
  returning id into v_id;
  return jsonb_build_object('allow', v_allow, 'reason', v_reason, 'host', v_host, 'gated', coalesce(p_gated, false),
                            'robots', v_robots, 'log_id', v_id, 'wait_ms', null);
end
$function$;

CREATE OR REPLACE FUNCTION public.board_file_gate_done(p_log_id bigint, p_outcome text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- board_file_gate 가 남긴 행의 결과를 적는다(2026-12-09 · 우편함 「코드·운영 — 12-09 일곱째 묶음」 덧 할 일 0) — EF fetch-attachment 가 응답 직전에 부른다.
-- p_outcome = 'ok' 또는 실패 사유(upstream_403 · upstream_429 · html_response · conn_error … — lh_file_gate_done 과 같은 이름).
-- 차단 감지(문지기 대상 행만) — 그 호스트에서 결과가 적힌 최근 허락 3번이 모두 차단 꼴이면 그 자리에서 멈춘다(board_file_host_stop 한 행 · 기록 행 'block_stop').
--   단단한 꼴(upstream_403 · upstream_429 · html_response) 만이면 서로 다른 경로 둘 이상 · 무른 꼴(conn_error · aborted)이 섞이면 서로 다른 경로 셋.
--   🔴 다시 켜기는 사람(board_file_host_stop 행 지움). health-ops board_file_block 이 알린다.
declare
  v_host text; v_gated boolean; v_n int := 3; v_rows int; v_hard int; v_soft int; v_paths int; v_list text;
begin
  update public.board_file_fetch_log
     set outcome = left(coalesce(p_outcome, 'fail'), 60), outcome_at = now()
   where id = p_log_id and allowed and outcome is null
  returning host, gated into v_host, v_gated;
  if v_host is null or not coalesce(v_gated, false) then return; end if;
  if exists (select 1 from public.board_file_host_stop s where s.host = v_host) then return; end if;
  select count(*),
         count(*) filter (where x.outcome ~ '^(upstream_(403|429)|html_response)'),
         count(*) filter (where x.outcome !~ '^(upstream_(403|429)|html_response)' and x.outcome ~ '^(conn_error|aborted)'),
         count(distinct x.path),
         string_agg(x.outcome, ' · ' order by x.outcome_at desc)
    into v_rows, v_hard, v_soft, v_paths, v_list
    from (select l.outcome, l.path, l.outcome_at from public.board_file_fetch_log l
           where l.host = v_host and l.gated and l.allowed and l.outcome is not null
           order by l.outcome_at desc, l.id desc limit v_n) x;
  if v_rows = v_n and v_hard + v_soft = v_n
     and ((v_soft = 0 and v_paths >= 2) or (v_soft > 0 and v_paths >= v_n)) then
    insert into public.board_file_host_stop (host, reason)
    values (v_host, left('차단 감지 — 최근 ' || v_n || '번 연속(' || v_list || ') · 경로 ' || v_paths, 300))
    on conflict (host) do nothing;
    insert into public.board_file_fetch_log (host, path, purpose, gated, allowed, reason)
    values (v_host, null, 'block', true, false, left('block_stop — 최근 ' || v_n || '번 연속 · 경로 ' || v_paths || ' · ' || v_list || ' · 그 자리에서 멈춤(다시 켜기는 사람)', 300));
  end if;
end
$function$;

revoke execute on function public.board_file_gate(text, text, text, text, boolean, text) from public, anon, authenticated;
grant execute on function public.board_file_gate(text, text, text, text, boolean, text) to service_role;
revoke execute on function public.board_file_gate_done(bigint, text) from public, anon, authenticated;
grant execute on function public.board_file_gate_done(bigint, text) to service_role;
