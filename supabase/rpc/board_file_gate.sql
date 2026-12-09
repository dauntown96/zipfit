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
$function$
