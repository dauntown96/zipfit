-- announcements 확정 칸 둘(attachment_urls_confirmed · url_confirmed) + 보호 트리거가 그 값을 먼저 쓴다
-- (2026-12-22 · 우편함 「1222 코드·운영 — 충주 카드 …21229의 첨부 둘과 「원문 보기」 링크를 정정본 …21233 것으로」 착수 갱신 안 A · 다운님 승인 2026-12-22 11:18 KST).
--   뜻: apply_start_confirmed · apply_end_confirmed 와 같은 꼴 — 값이 있으면 수집이 무엇을 싣든 attachment_urls · url 을 그 값으로 세운다. NULL 이면 동작 그대로.
--   이 파일은 칸과 트리거만 — 채우는 행 0(…21229 한 행은 적용 뒤 관리 API 데이터 쓰기). 수집 EF · 화면 · 목록 RPC 변경 0.
--   모양 CHECK: attachment_urls_confirmed = 원소 1개 이상 배열 · url_confirmed = http(s) 주소.
--   칸 추가는 메타데이터만 바꾼다(기본값 없는 NULL 칸 — 표 다시 쓰기 0).
--   공개 칸: 표 SELECT 가 걸린 표라 anon · authenticated 가 읽는다(공고 주소뿐 · 개인정보 0) — 불변식 v3.51 V31 허용 목록에 더함.
--   시험(하위 트랜잭션 · 남는 쓰기 0): ① 확정값 없는 행 — 새 첨부·주소가 그대로 들어감 ② 확정값 있는 행 — 수집 꼴 쓰기가 와도 확정값 · 이력 행 0 추가 ③ 잘못된 모양 거절.
-- 되돌리기: docs/rollback/2026-12-22_confirmed_attachments.sql
-- zipfit:function protect_detail_columns() acl={=X/postgres,postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres} secdef=false
set local lock_timeout = '5s';

create temp table _ann_before_cf on commit drop as
  select pg_relation_filenode('public.announcements'::regclass) fn, count(*) n,
         md5(string_agg(md5(to_jsonb(a)::text), '' order by a.source, a.announcement_id)) h
  from public.announcements a;

alter table public.announcements
  add column attachment_urls_confirmed jsonb constraint announcements_attachment_urls_confirmed_shape check (
    attachment_urls_confirmed is null
    or case when jsonb_typeof(attachment_urls_confirmed) = 'array' then jsonb_array_length(attachment_urls_confirmed) > 0 else false end),
  add column url_confirmed text constraint announcements_url_confirmed_shape check (url_confirmed is null or url_confirmed ~ '^https?://');

comment on column public.announcements.attachment_urls_confirmed is
  '확정한 첨부 목록(attachment_urls 와 같은 꼴) — 있으면 보호 트리거가 수집값 대신 attachment_urls 로 세운다 · 고정한 동안 원천의 새 첨부 변경은 보이지 않으므로 접수가 끝나면 NULL 로 푼다(2026-12-22)';
comment on column public.announcements.url_confirmed is
  '확정한 원문 주소 — 있으면 보호 트리거가 수집값 대신 url 로 세운다 · NULL 이면 수집값 그대로(2026-12-22)';

CREATE OR REPLACE FUNCTION public.protect_detail_columns()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- 수집이 값을 NULL로 덮어쓰는 것을 막는다. BEFORE UPDATE 전용이라 신규 INSERT는 영향이 없다.
--
-- ■ 왜 이것이 필요한가
-- collect-announcements의 `mapLHRow(item, sbd, scdl, ahflInfo)`는 상세 응답이 없으면 상세 파생
-- 컬럼을 전부 null로 채운 payload를 만든다. 그 payload가 매 런 `upsert(..., ignoreDuplicates:false)`로
-- 기존 행에 덮어써진다. 호출 지점이 넷이다(2026-09-09 당시 — 행 번호는 적지 않는다, 코드가 움직인다) — 기본 목록 upsert·late_retry 는
-- 상세를 아예 안 넘기고, 상세 경로 둘은 `r.sbd || r.scdl` 게이트라 sbd만 있어도 통과해 scdl 파생 7개가 null로 덮인다.
-- collect-sh-announcements의 `mapRow`는 apply_start·apply_end에 리터럴 null을 싣는다(하루 4회).
-- 2026-09-09 실측: 상세조회가 성공한 이력이 있는데(detail_fetch_last_attempt 있음 + fail_count=0)
-- apply_start·building_name·attachment_urls가 전부 NULL인 LH 행이 294건이었다. 채워진 적이 없는
-- 것이 아니라 채웠다가 지워진 것이다.
--
-- ■ 왜 EF가 아니라 트리거인가
-- (1) 네 경로를 한 번에 덮는다 — EF를 고치면 네 군데를 따로 고쳐야 하고 SH·미배포 upsert-announcement는
--     여전히 남는다. (2) 키를 빼는 방식은 기본 목록 upsert 가 신규 INSERT 경로를 겸해서 새 공고가 빈 채로 태어난다.
-- (3) deploy_edge_function이 파일이 아니라 내용 문자열을 받는 구조가 2026-08-26 전사 사고 당시
--     그대로라, EF 재배포를 피하는 것 자체가 이득이다. (4) 되돌리기가 DROP TRIGGER 한 줄이다.
--
-- ■ 🔴 의도적으로 값을 지우려면 — 탈출구
-- 이 트리거는 NULL 쓰기를 에러 없이 무시한다. 모르고 지우려 들면 성공으로 읽히고 값은 그대로다.
-- 정말 지워야 할 때는 같은 트랜잭션 안에서 먼저 아래를 실행한다.
--
--     BEGIN;
--     SET LOCAL zipfit.allow_null_clear = 'on';
--     UPDATE announcements SET building_name = NULL WHERE ...;
--     COMMIT;
--
-- SET LOCAL은 트랜잭션이 끝나면 사라지므로 다음 트랜잭션은 다시 보호 상태다. 밖으로 새지 않는다.
-- ⚠️ 이 스위치는 이름이 allow_null_clear지만 **아래 region 가드도 함께 푼다**(맨 위에서 통째로
-- 빠져나가기 때문이다). region을 일부러 지역본부명으로 되돌려야 할 때도 같은 스위치를 쓴다.
-- 🔴 대안(DROP → 정정 → 재생성)을 쓰지 말 것 — 수집이 KST 09:00~18:50에 10분 간격으로 돌아서
-- 그 사이에 런이 끼면 정확히 막으려던 소거가 그 창에서 일어난다.
--
-- ■ 보호하지 않는 것
-- deposit_min·rent_min — mapMyHomeRow가 0을 null로 접어(`rentRaw !== 0 ? rentRaw : null`)
--   「0원」과 「모름」이 DB에서 갈리지 않는다. 보호하면 전세형 전환 공고에 낡은 월세가 영구히 남는다.
--   EF 매핑을 고칠 문제다(백로그).
-- sido_nm — get_announcements_deduped의 best_location이 그룹 단위로 coalesce한다.
-- sigungu_nm — 🔴 2026-09-17부터 보호한다(아래 sbd 블록). 종전 제외 근거(best_location이 그룹 단위로
--   coalesce한다)는 **화면**에서만 성립하고 컬럼 자체는 지워졌다. mapLHRow가 dsSbd 전 원소의 주소에서
--   시군구를 뽑게 되면서 상세가 없는 런은 NULL을 싣는데, 그것이 매 런 기존 값을 지운다.
-- announcement_date·status·title·url — 목록에서 매 런 오므로 NULL이 될 일이 없다.
-- apply_end — 🔴 2026-09-15부터 보호한다(위 scdl 블록). 종전 제외 근거(「목록에서 매 런 온다」)는
--   LH·MYHOME에만 성립하고 SH에는 성립하지 않는다 — collect-sh-announcements의 mapRow가
--   apply_start과 **같은 줄에서** 리터럴 null을 싣는다(하루 4회, 위 ■ 왜 이것이 필요한가 참조).
--   apply_start은 그래서 보호에 들어갔는데 apply_end만 빠져 있었다. 2026-10-17(PR #589)부터 SH 수집은
--   상세 본문에서 접수 창을 하나로 읽으면 apply_start·apply_end를 채우고 못 읽은 런은 null을 싣는다 —
--   이 보호가 없으면 채운 마감일이 하루 4회 지워진다.
-- region — 🔴 2026-09-12부터 보호한다(본문 맨 아래). 다른 컬럼과 축이 다르다 —
--   NULL이 되는 것이 아니라 「덜 정확한 값」으로 덮이므로 coalesce로는 못 막고,
--   「NEW가 주소형이 아니고 OLD가 주소형이면 OLD 유지」라는 별도 술어를 쓴다.
--   NULL 쓰기는 여전히 막지 않는다 — mapLHRow가 region에 NULL을 싣는 경로가 없다.
BEGIN
  -- 🔴 2026-09-28(B53) — 분석으로 확정한 접수기간이 있으면 수집값보다 먼저 선다.
  --   왜: LH 한 게시물(PAN_ID)에 공고문 두 벌이 붙으면 목록 CLSG_DT 가 게시물 전체의 마감이라,
  --   이 카드의 공고가 아닌 날짜가 apply_end 로 들어온다(…020734 목포 등 6단지 원문 접수
  --   09-30~10-01 ↔ 수집 10-02 — 10-02 는 같은 게시물의 영암용앙1 접수일). 수집이 매 런 덮어써서
  --   값을 손으로 고쳐도 되돌아간다.
  --   왜 RPC 가 아니라 여기서: apply_end 를 읽는 곳이 목록 RPC 하나가 아니다 — 회차 조회(화면
  --   fetchGroupRounds · B46 정책 회차 판정) · get_reanalysis_queue · 분석률 · 수집 EF 의 마감 처리가
  --   전부 원래 칸을 읽는다. 칸 자체를 확정값으로 고정하면 읽는 쪽이 한 곳도 갈리지 않는다.
  --   수집값은 남지 않는다(필요하면 collect-announcements ?mode=probe 로 원본을 본다).
  --   allow_null_clear 보다 앞에 둔다 — 확정값을 풀려면 *_confirmed 를 NULL 로 되돌린다.
  IF NEW.apply_start_confirmed IS NOT NULL THEN
    NEW.apply_start := NEW.apply_start_confirmed;
  END IF;
  IF NEW.apply_end_confirmed IS NOT NULL THEN
    NEW.apply_end := NEW.apply_end_confirmed;
  END IF;

  -- 🔴 2026-12-22 — 첨부 목록과 「원문 보기」 주소의 확정값도 접수기간처럼 수집값보다 먼저 선다.
  --   왜: LH 정정본이 새 번호(…21233)로 따로 올라오고 옛 게시물(…21229)이 옛 파일을 그대로 갖고 있으면, 카드(옛 번호)의 첨부·링크가
  --   정정 전 것을 가리킨다. 수집이 매 런 url(목록)과 attachment_urls(상세)를 다시 써서 손으로 고쳐도 다음 런에 되돌아간다.
  --   확정값이 NULL 인 행은 이 두 줄을 지나지 않는다(동작 그대로). 첨부 이력 트리거(trg_track_attachment_history)는 이름 순으로 이 뒤에 돌아
  --   고정된 행에는 수집이 옛 목록을 실어도 이력 행이 생기지 않는다 — 대신 고정한 동안 LH 의 새 첨부 변경도 알 수 없다(접수가 끝나면 푼다).
  --   풀기: *_confirmed 를 NULL 로 되돌린다(다음 수집이 원천 값을 다시 싣는다).
  IF NEW.attachment_urls_confirmed IS NOT NULL THEN
    NEW.attachment_urls := NEW.attachment_urls_confirmed;
  END IF;
  IF NEW.url_confirmed IS NOT NULL THEN
    NEW.url := NEW.url_confirmed;
  END IF;

  -- 🔴 2026-11-12(우편함 「코드·운영 — 🔴 LH 목록 마감(CLSG_DT) < 상세 청약 마감 감시·보호」 1) — LH 목록 마감이 상세 청약 마감보다 앞서면 상세가 선다.
  --   왜: …21024·…21026 인천논현2 국임 — 11-11 LH 목록 CLSG_DT 가 첫 순위 창 끝(11-18)으로 바뀌고 상세 dsSplScdl SBSC_ACP_CLSG_DT 는 11-20 그대로였다.
  --   수집이 매 런 목록 값을 apply_end 에 써서 열린 카드가 「마감 11-18」이 됐다(#993 · 그때는 확정 칸으로 막음).
  --   apply_end_detail = 수집이 상세를 받은 런의 청약 마감(scdl 원소 중 가장 늦은 날 · 상세 없는 런은 NULL → 여기서 OLD 를 지킨다).
  --   상세 없는 기본 upsert 가 목록 값을 다시 실어도 지킨 상세 값이 다시 세운다(되돌림 없음). 확정 칸이 있으면 그것이 먼저다(위).
  --   LH 행만 · 목록 값이 상세보다 늦거나 같으면 그대로(한 게시물 두 공고문 B53 꼴 = 목록이 늦은 쪽 — 건드리지 않는다).
  --   apply_end_list(목록 원값 · 매 런 실림)는 감시용이다 — health-ops lh_list_end_early 가 둘을 견준다.
  NEW.apply_end_detail := coalesce(NEW.apply_end_detail, OLD.apply_end_detail);
  IF NEW.apply_end_confirmed IS NULL AND NEW.source = 'LH'
     AND NEW.apply_end_detail IS NOT NULL AND NEW.apply_end IS NOT NULL
     AND NEW.apply_end < NEW.apply_end_detail THEN
    NEW.apply_end := NEW.apply_end_detail;
  END IF;

  -- 🔵 2026-09-29 코드 회차 3 — 확정 마감일이 이미 지났고 이미 「접수마감」인 행은 수집 upsert 가
  --   원천 status(「공고중」 등)로 되돌리지 못하게 한다. 이것이 없으면 매 런 upsert 가 되돌리고
  --   같은 런 끝의 markExpired 가 다시 「접수마감」으로 바꿨다(칠곡 MYHOME 5행 · expired_marked 매 런 5).
  --   조건은 markExpired 와 같은 축이다 — apply_end < KST 오늘(2026-10-30 · #772 가 markExpired 를 KST 날짜로 바꿨다 —
  --   UTC 로 두면 KST 00~09시에 확정 마감이 어제(KST)인 행을 막지 못해 런마다 「접수마감」↔「공고중」을 오갔다).
  --   확정값이 없는 행 · 확정 마감일이 오늘 이후인 행 · OLD 가 「접수마감」이 아닌 행은 건드리지 않는다.
  IF NEW.apply_end_confirmed IS NOT NULL
     AND NEW.apply_end < (now() AT TIME ZONE 'Asia/Seoul')::date
     AND OLD.status = '접수마감'
     AND NEW.status IS DISTINCT FROM '접수마감' THEN
    NEW.status := OLD.status;
  END IF;

  IF coalesce(current_setting('zipfit.allow_null_clear', true), '') = 'on' THEN
    RETURN NEW;
  END IF;

  -- sbd(상세) 파생
  NEW.area_min                 := coalesce(NEW.area_min,                 OLD.area_min);
  NEW.area_max                 := coalesce(NEW.area_max,                 OLD.area_max);
  NEW.total_units              := coalesce(NEW.total_units,              OLD.total_units);
  NEW.heating_type             := coalesce(NEW.heating_type,             OLD.heating_type);
  NEW.move_in_date             := coalesce(NEW.move_in_date,             OLD.move_in_date);
  NEW.building_name            := coalesce(NEW.building_name,            OLD.building_name);
  -- 🔴 2026-09-17 추가한 셋.
  -- sigungu_nm — dsSbd 전 원소가 한 시군구로 수렴할 때만 실리고 수렴하지 않으면 NULL이라,
  --   region처럼 별도 술어가 필요 없고 coalesce로 걸린다.
  NEW.sigungu_nm               := coalesce(NEW.sigungu_nm,               OLD.sigungu_nm);
  -- schedule_varies — dsSplScdl 파생이라 상세가 없는 런은 NULL을 싣는다.
  NEW.schedule_varies          := coalesce(NEW.schedule_varies,          OLD.schedule_varies);
  -- first_announcement_date — 목록(PAN_DT) 파생이라 매 런 오지만, 값이 빠진 회차가 기존 값을
  --   지우지 않도록 같은 그물에 넣는다(MYHOME·SH는 애초에 NULL이라 무해하다).
  NEW.first_announcement_date  := coalesce(NEW.first_announcement_date,  OLD.first_announcement_date);
  -- scdl(일정) 파생
  NEW.apply_start              := coalesce(NEW.apply_start,              OLD.apply_start);
  NEW.apply_end                := coalesce(NEW.apply_end,                OLD.apply_end);
  NEW.doc_submit_announce_date := coalesce(NEW.doc_submit_announce_date, OLD.doc_submit_announce_date);
  NEW.doc_submit_start         := coalesce(NEW.doc_submit_start,         OLD.doc_submit_start);
  NEW.doc_submit_end           := coalesce(NEW.doc_submit_end,           OLD.doc_submit_end);
  NEW.winner_announce_date     := coalesce(NEW.winner_announce_date,     OLD.winner_announce_date);
  NEW.contract_start           := coalesce(NEW.contract_start,           OLD.contract_start);
  NEW.contract_end             := coalesce(NEW.contract_end,             OLD.contract_end);
  -- 첨부·주소
  NEW.attachment_urls          := coalesce(NEW.attachment_urls,          OLD.attachment_urls);
  NEW.precise_address          := coalesce(NEW.precise_address,          OLD.precise_address);

  -- region — 🔴 여기만 축이 다르다. NULL이 아니라 「덜 정확한 값」으로 덮여서 coalesce가 안 걸린다.
  -- 무엇을 막나: 기본 목록 upsert(collect-announcements `lhBaseRows`)가 매 런 목록 전량 500여 건의
  -- region에 CNP_CD_NM(지역본부명)을 실어 보내고, 상세가 성공한 <=90건만 상세 upsert(`detailRows`)에서 실제
  -- 주소를 싣는다. 그래서 한 런이 복구한 주소를 다음 런이 지웠다 — 2026-09-12 실측으로
  -- 직전 런에 상세를 받은 55행에서만 주소형이 35건이고, 그 이전에 받은 361행은 0건이었다.
  -- 판정식은 ⑩ 「열화의 판정 기준」과 같다: 숫자가 있거나 읍·면·동·리·로·길 토큰이 있으면 주소형.
  --   실측(2026-09-12): LH가 실제로 보내는 지역본부명 25종이 전부 비주소형으로 갈린다(오분류 0).
  -- 🔴 아래 셋은 그대로 통과한다 — 막는 방향은 「주소형 -> 지역본부명」 하나뿐이다.
  --   · INSERT — 이 트리거는 BEFORE UPDATE 전용이라 새 공고는 region을 갖고 태어난다
  --   · 지역본부명 -> 지역본부명 — 본부 표기가 실제로 바뀌면 갱신된다
  --   · 주소형 -> 주소형 — 상세조회가 주소를 갱신하는 경로는 막히지 않는다
  IF NEW.region IS NOT NULL AND OLD.region IS NOT NULL
     AND NOT (NEW.region ~ '[0-9]' OR NEW.region ~ '(읍|면|동|리|로|길)')
     AND     (OLD.region ~ '[0-9]' OR OLD.region ~ '(읍|면|동|리|로|길)')
  THEN
    NEW.region := OLD.region;
  END IF;

  RETURN NEW;
END;
$function$
;

-- 시험 — 예외로 되돌리는 하위 트랜잭션. 기대와 다르면 파일 전체 실패.
DO $$
declare
  v_id text; v_url text; v_att jsonb; v_new jsonb := '[{"url":"https://example.com/zf-test?fileid=1","label":"시험","filename":"시험.pdf"}]';
  v_u text; v_a jsonb; h0 bigint; h1 bigint; v_ok boolean;
begin
  select announcement_id, url, attachment_urls into v_id, v_url, v_att from public.announcements
   where source = 'LH' and jsonb_typeof(attachment_urls) = 'array' and jsonb_array_length(attachment_urls) > 0 and url is not null
   order by announcement_date desc nulls last, announcement_id limit 1;
  if v_id is null then raise exception 'GUARD 시험할 행 없음'; end if;
  begin
    -- ① 확정값 없음: 수집 값이 그대로 들어간다 · 첨부 NULL 은 종전처럼 옛 값을 지킨다
    update public.announcements set url = 'https://example.com/zf-test', attachment_urls = v_new
     where source = 'LH' and announcement_id = v_id returning url, attachment_urls into v_u, v_a;
    if v_u <> 'https://example.com/zf-test' or v_a is distinct from v_new then raise exception 'GUARD ① 확정값 없는 행의 동작이 바뀜'; end if;
    update public.announcements set attachment_urls = null where source = 'LH' and announcement_id = v_id returning attachment_urls into v_a;
    if v_a is distinct from v_new then raise exception 'GUARD ① NULL 보호가 바뀜'; end if;
    -- ② 확정값 있음: 옛 값을 다시 실어도 확정값 · 이력 행 0
    update public.announcements set attachment_urls_confirmed = v_new, url_confirmed = 'https://example.com/zf-test'
     where source = 'LH' and announcement_id = v_id;
    select count(*) into h0 from public.announcement_attachment_history where announcement_id = v_id;
    update public.announcements set url = v_url, attachment_urls = v_att
     where source = 'LH' and announcement_id = v_id returning url, attachment_urls into v_u, v_a;
    select count(*) into h1 from public.announcement_attachment_history where announcement_id = v_id;
    if v_u <> 'https://example.com/zf-test' or v_a is distinct from v_new then raise exception 'GUARD ② 확정값이 서지 않음'; end if;
    if h1 <> h0 then raise exception 'GUARD ② 고정된 행에 이력 행 %', h1 - h0; end if;
    -- 풀면 수집 값이 다시 들어간다
    update public.announcements set attachment_urls_confirmed = null, url_confirmed = null, url = v_url, attachment_urls = v_att
     where source = 'LH' and announcement_id = v_id returning url, attachment_urls into v_u, v_a;
    if v_u <> v_url or v_a is distinct from v_att then raise exception 'GUARD ② 풀기가 안 됨'; end if;
    -- ③ 모양 거절
    v_ok := false;
    begin update public.announcements set attachment_urls_confirmed = '[]' where source = 'LH' and announcement_id = v_id;
    exception when check_violation then v_ok := true; end;
    if not v_ok then raise exception 'GUARD ③ 빈 배열이 들어감'; end if;
    raise exception 'ZF_CF_ROLLBACK';
  exception when raise_exception then
    if sqlerrm <> 'ZF_CF_ROLLBACK' then raise; end if;
  end;
end $$;

DO $$
declare b record; a record;
begin
  select * into b from _ann_before_cf;
  select pg_relation_filenode('public.announcements'::regclass) fn, count(*) n,
         md5(string_agg(md5((to_jsonb(x) - 'attachment_urls_confirmed' - 'url_confirmed')::text), '' order by x.source, x.announcement_id)) h
    into a from public.announcements x;
  if a.fn is distinct from b.fn then raise exception 'GUARD 표 다시 쓰기(relfilenode % → %)', b.fn, a.fn; end if;
  if a.n <> b.n or a.h is distinct from b.h then raise exception 'GUARD 행 바뀜(% → %)', b.n, a.n; end if;
  if exists (select 1 from public.announcements where attachment_urls_confirmed is not null or url_confirmed is not null) then
    raise exception 'GUARD 채운 행 있음'; end if;
end $$;
