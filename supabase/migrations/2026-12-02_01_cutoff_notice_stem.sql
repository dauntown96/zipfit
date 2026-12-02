-- 선순위 마감 공지 감지 넓힘(2026-12-02 · 우편함 「코드·운영 — 마흔넷째」 1 · 백로그 「선순위 마감 공지」 — …20972 11-24 뒤 …21118 12-01 놓침).
-- 원인 둘(0장 1): ① 게시일 조건 prev_to < 게시일 — …21118 공지는 첫 창 끝 **당일**(12-01) 게시 ② 이름 조건이 「YY년N차」 토막만 — …21118 · …20997 카드·공지 제목에 차수 토막이 없다.
-- 고침: ① prev_to ≤ 게시일 ② 토막 길 또는 몸통 길(카드 「…모집공고」 = 공지 「…모집 마감(안내)」 · 공백 뺌) · 제외 낱말 그대로. EF collect-lh-notices 받는 창도 앞 창 끝 당일부터(같은 PR).
-- 실물(2026-12-02 API 11-25~12-02 65건): 옛 함수 맞음 0 · 새 함수 …20997 「… 예비입주자 모집 마감 안내」(11-27 · 9102432570) 1(…21118 은 같은 날 데이터 쓰기 회차가 ⚠️ 를 써 대상에서 빠짐 → 시험은 주입).
-- 되돌리기: supabase/rpc/lh_cutoff_notice_pick.sql 이전 커밋 판으로 새 파일.
-- zipfit:function lh_cutoff_notice_pick(jsonb,jsonb) acl={postgres=X/postgres,service_role=X/postgres} secdef=false

CREATE OR REPLACE FUNCTION public.lh_cutoff_notice_pick(p_targets jsonb, p_notices jsonb)
 RETURNS TABLE(announcement_id text, bbs_sn text, bbs_tl text, dep_nm text, posted_on date, link_url text, prev_to date, win_from date)
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- LH 공지사항(data.go.kr 15058222 dsList 행)에서 「선순위 마감 — 다음 순위 접수 없음」 공지를 고른다(2026-11-24 · 우편함 「코드·운영 — 열여섯째 묶음」 1).
-- 순수 함수다(표를 읽지 않는다) — 대상(p_targets: wave_cutoff_targets 행 [{announcement_id, prev_to, win_from, region_office, title_dep, title}])과 공지 목록(API dsList 그대로).
--   1. 유형 AIS_TP_CD_NM = '매입임대' ∧ 담당본부 DEP_NM = region_office 또는 제목 「[…지역본부]」 ∧ prev_to ≤ 게시일 < win_from
--      🔵 2026-12-02(우편함 「코드·운영 — 마흔넷째」 1) — 앞 창 끝 **당일** 게시도 받는다(…21118 「… 모집 마감 안내」 12-01 = 첫 창 끝 날 · 종전 「<」라 빠짐).
--   2. 이름 — ⓐ 토막: 카드 제목(공백 뺌)의 「(20)YY년N차」(또는 「YY-N차」)가 공지 제목에도 있고(연도 두 자리로 맞춤) · 그 뒤 유형 낱말(일반 · 청년 …)이 있으면 그것도
--      또는 ⓑ 몸통(2026-12-02 · 마흔넷째 1): 카드 제목(공백 뺌)이 「…모집공고」로 끝나고 공지 제목(공백 뺌)이 「…모집마감(안내)」로 끝나며 그 앞 몸통이 같다
--         (차수 토막 없는 제목 — …21118 「[대구시달서구,달성군]일반매입임대입주자모집」 · …20997 「[전남광주통합특별시북구]기존주택등매입임대주택예비입주자모집」).
--   3. 제목 BBS_TL 에 「모집」 ∧ (마감 · 받지 · 접수하지) ∧ (당첨자 · 선정결과 · 결과 · 청약률 · 신청현황 · 선착순 · 대상주택 · 주택목록 · 공급대상 · 가능주택 · 연기) 없음
-- 시험(2026-11-24 · 공지 API 10-24~11-24 142건 실물): …20972 → bbsSn 9102432518 맞음 · 같은 토막 「[당첨자발표] [대구경북] 2026년 2차 일반 …」 ·
--   「[강원지역본부] 26년 2차 일반 … 공급대상주택 게시」 · 인천 「… 연기 안내」 · 경기북부 「선착순 … 접수마감 안내」 안 맞음 · 열린 카드(…20882) 새로 맞음 0.
-- 🔴 개인 식별 값은 이 원천에 없다(lh_notice_pick 과 같은 원천 · 2026-11-05 조사).
with t as (
  select x->>'announcement_id' aid, (x->>'prev_to')::date p0, (x->>'win_from')::date w0,
         nullif(x->>'region_office', '') ro, nullif(x->>'title_dep', '') tdep,
         regexp_replace(regexp_replace(coalesce(x->>'title', ''), '\s', '', 'g'), '(?:20)?([0-9]{2})-([0-9]+)차', '\1년\2차', 'g') tz,
         substring(regexp_replace(coalesce(x->>'title', ''), '\s', '', 'g') from '^(.+모집)공고$') stem
  from jsonb_array_elements(coalesce(p_targets, '[]'::jsonb)) x
  where x->>'announcement_id' is not null and x->>'prev_to' is not null and x->>'win_from' is not null
),
tk as (
  select t.*, substring(t.tz from '(?:20)?([0-9]{2})년[0-9]+차') yy, substring(t.tz from '(?:20)?[0-9]{2}년([0-9]+)차') ch,
         nullif(regexp_replace(coalesce(substring(t.tz from '(?:20)?[0-9]{2}년[0-9]+차([가-힣·ㆍⅠⅡ]+)'), ''), '(매입|임대|주택).*$', ''), '') kw
  from t
),
n as (
  select y->>'BBS_SN' sn, btrim(y->>'BBS_TL') tl, btrim(y->>'DEP_NM') dep, y->>'LINK_URL' url,
         regexp_replace(regexp_replace(coalesce(y->>'BBS_TL', ''), '\s', '', 'g'), '(?:20)?([0-9]{2})-([0-9]+)차', '\1년\2차', 'g') tz,
         to_date(substring(y->>'BBS_WOU_DTTM' from '^([0-9]{4}\.[0-9]{2}\.[0-9]{2})'), 'YYYY.MM.DD') pd,
         substring(regexp_replace(coalesce(y->>'BBS_TL', ''), '\s', '', 'g') from '^(.+모집)마감(?:안내)?$') stem
  from jsonb_array_elements(coalesce(p_notices, '[]'::jsonb)) y
  where y->>'AIS_TP_CD_NM' = '매입임대' and coalesce(y->>'BBS_SN', '') <> '' and y->>'BBS_WOU_DTTM' ~ '^[0-9]{4}\.[0-9]{2}\.[0-9]{2}'
)
select distinct tk.aid, n.sn, n.tl, n.dep, n.pd, n.url, tk.p0, tk.w0
  from tk join n on n.dep in (tk.ro, tk.tdep)
   and n.pd >= tk.p0 and n.pd < tk.w0
   and ((tk.yy is not null and tk.ch is not null
         and n.tz ~ ('(^|[^0-9])(20)?' || tk.yy || '년' || tk.ch || '차')
         and (tk.kw is null or position(tk.kw in n.tz) > 0))
        or (tk.stem is not null and n.stem = tk.stem))
   and n.tl ~ '모집' and n.tl ~ '(마감|받지|접수하지)'
   and n.tl !~ '(당첨자|선정결과|결과|청약률|신청현황|선착순|대상주택|주택목록|공급대상|가능주택|연기)'
 order by 1, 2;
$function$;

-- 시험(되돌리기 전용 check 안에서 돈다) — …21118 · …20997 실물 공지(2026-12-02 API 실물)는 몸통 길로 · …20972 는 토막 길로 맞고,
--   같은 몸통의 공급대상주택 게시 · 「당첨자 발표 및 마감」 · 대구경북 당첨자 발표 · 강원 공급대상 게시는 안 맞는다.
DO $$ declare v int; w int; begin
  select count(*), count(*) filter (where bbs_sn in ('9102432518', '9102432570', '9102432600')) into v, w from public.lh_cutoff_notice_pick(
    '[{"announcement_id":"2015122300021118","prev_to":"2026-12-01","win_from":"2026-12-07","region_office":"대구경북지역본부","title_dep":null,"title":"[대구시 달서구,달성군] 일반 매입임대 입주자 모집공고"},
      {"announcement_id":"2015122300020997","prev_to":"2026-11-24","win_from":"2026-12-14","region_office":"광주전남지역본부","title_dep":null,"title":"[전남광주통합특별시 북구] 기존주택 등 매입임대주택 예비입주자 모집 공고"},
      {"announcement_id":"2015122300020972","prev_to":"2026-11-12","win_from":"2026-12-07","region_office":"부산울산지역본부","title_dep":null,"title":"[부산] 2026년 2차 일반 매입임대주택 입주자 모집 공고"},
      {"announcement_id":"T-DG","prev_to":"2026-11-01","win_from":"2026-12-01","region_office":"대구경북지역본부","title_dep":null,"title":"[대구경북] 2026년 2차 일반 매입임대주택 입주자 모집 공고"},
      {"announcement_id":"T-GW","prev_to":"2026-10-29","win_from":"2026-11-23","region_office":"강원지역본부","title_dep":"강원지역본부","title":"[강원지역본부] 26년 2차 일반 매입임대주택 입주자 모집 공고"}]'::jsonb,
    '[{"AIS_TP_CD_NM":"매입임대","BBS_SN":"9102432600","BBS_TL":"[대구시 달서구,달성군] 일반 매입임대 입주자 모집 마감 안내","DEP_NM":"대구경북지역본부","BBS_WOU_DTTM":"2026.12.01","LINK_URL":"x"},
      {"AIS_TP_CD_NM":"매입임대","BBS_SN":"9102432570","BBS_TL":"[전남광주통합특별시 북구] 기존주택등 매입임대주택 예비입주자 모집 마감 안내","DEP_NM":"광주전남지역본부","BBS_WOU_DTTM":"2026.11.27","LINK_URL":"x"},
      {"AIS_TP_CD_NM":"매입임대","BBS_SN":"9102432518","BBS_TL":"[부산] 2026년 2차 일반 매입임대주택 입주자 모집 마감","DEP_NM":"부산울산지역본부","BBS_WOU_DTTM":"2026.11.16","LINK_URL":"x"},
      {"AIS_TP_CD_NM":"매입임대","BBS_SN":"N1","BBS_TL":"[대구시 달서구,달성군] 일반 매입임대 입주자 모집 공급대상주택 게시","DEP_NM":"대구경북지역본부","BBS_WOU_DTTM":"2026.12.02","LINK_URL":"x"},
      {"AIS_TP_CD_NM":"매입임대","BBS_SN":"N2","BBS_TL":"[대구시 달서구,달성군] 일반 매입임대 입주자 모집 당첨자 발표 및 마감","DEP_NM":"대구경북지역본부","BBS_WOU_DTTM":"2026.12.02","LINK_URL":"x"},
      {"AIS_TP_CD_NM":"매입임대","BBS_SN":"D1","BBS_TL":"[당첨자발표] [대구경북] 2026년 2차 일반 매입임대주택 1순위(우선) 당첨자 및 예비","DEP_NM":"대구경북지역본부","BBS_WOU_DTTM":"2026.11.16","LINK_URL":"x"},
      {"AIS_TP_CD_NM":"매입임대","BBS_SN":"G1","BBS_TL":"[강원지역본부] 26년 2차 일반 매입임대주택 1순위(일반) 및 2순위 공급대상주택 게시","DEP_NM":"강원지역본부","BBS_WOU_DTTM":"2026.11.05","LINK_URL":"x"}]'::jsonb);
  if v <> 3 or w <> 3 then raise exception 'GUARD lh_cutoff_notice_pick 시험 — 맞음 % (그중 실물 셋 %) · 기대 3 · 3', v, w; end if;
end $$;
