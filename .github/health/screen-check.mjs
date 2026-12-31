// A. 화면 점검 — 배포본이 사실과 같은 말을 하는가. 읽기·알림만 한다.
//   이 파일만 고친 PR 에도 PR 단계 화면 점검(screen)이 붙는다(health-screen.yml pull_request.paths · 2026-11-17).
//   예외 하나(2026-10-18): 끝에 실행 요약을 public.ops_health_record(jsonb · kind=screen)로 DB 한 줄 남긴다(⑫ · 운영 점검과 같은 함수).
// 출발점: claude.ai 가 쓰던 Playwright 두 벌(💡 「실사용 점검 회차 정례화」 · 2026-09-29) —
//   ① 카드 문구 점검(공고 탭 전 쪽의 카드 요약 문구) ② 390px 화면 품질(깨진 칩 · 경로 한 줄 첫 날짜).
// 🔴 기대값은 화면 코드가 아니라 DB 에서 **따로** 계산한다(같은 코드로 기대값을 만들면 같은 버그를 함께 통과한다):
//   요약 = get_announcement_price_summary 의 보증금·월세·면적 중 하나라도 있음
//   ④ 링크 = announcement_post_links 의 linked_group_key 제목 키 = 카드 제목 키(LH 행이 있을 때)
//   목록없음 = analysis_done · 링크만 = has_attachments = false · 그 밖 = 미정리
//   (우선순위는 화면 규칙과 같다 — 요약 > ④ > 목록없음 > 링크만 > 미정리)
//   공고문 자리(2026-10-01) = 같은 게시물 카드의 「📑 공고문 N개」 줄 — 공고문마다 접수 기간(M/D~M/D)·상태 배지를
//   DB 의 링크 표(announcement_post_links)·공고 행 날짜로 따로 계산해 맞춘다(붙은 카드만 · 오늘 = KST).
import { chromium } from 'playwright'
import { sqlRead, report, recordFindings, SITE, PROJECT_REF } from './lib.mjs'
import { pathEvidence, pathSlowVerdict, fetchLine, domesticLine } from './path-slow.mjs'
import { BLOCK_LINE_FN, judgeBlockLines } from './block-line.mjs'
import { readFileSync } from 'node:fs'
import { ANA_DATE_RE } from './ana-date-re.mjs'
import { phraseCaseSql, anaPendingSql } from './phrase-expect.mjs'
import { SORT_OPTS, judgeSortTop } from './sort-top.mjs'
import { RANK_ONLY_SQL, judgeRankOnly } from './this-round.mjs'
import { WHEN_LINE_FN, WHEN_LINE_BREAK_FN, judgeWhenLines, whenLineSummary } from './when-line.mjs'
// 같은 게시물 링크가 있다 — 카드 id(aid) 행 제목의 묶음 키가 링크 표 linked_group_key 와 같다(LH 행이 있는 링크만 · 종전 phrase 식 그대로)
const PHRASE_LINK_SQL = aid => `exists (select 1 from announcement_post_links l
                            join announcements lh on lh.announcement_id = l.lh_announcement_id
                            join announcements a on a.announcement_id = ${aid}
                           where l.linked_group_key is not null
                             and announcement_dedup_key(l.linked_group_key) = announcement_dedup_key(a.title))`
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join as pjoin } from 'node:path'
import { stubListRpc, listKeyOf, seedListCache } from '../../scripts/render-list-stub.mjs'

const VIEWPORT = { width: 390, height: 844 }
const MAX_PAGES = 30
// 🔵 2026-10-19(우편함 「표시층 — 노선 발표·계약 역 = 기본 창」 2 · 원칙 33) — 창 판정 가드 날짜(화면 zfRouteWins 사본).
//    카드 발표 칸은 앞 창 발표일 수 있어 일정 표의 **마지막 창** 결과발표(scope_text = 그 창 phase_text · 그 창 경로 행 공고 ∪ 카드 · 하루로 적힌 날 하나)가 있으면 그 날,
//    없으면 카드 winner_announce_date. g(창 묶음 행: aid · gid · ph · rid · wd)에 이어 쓰는 CTE 두 개(lg · gd).
//    SCHED_DAY_SQL(창 aid·gid) = 그 창의 결과발표 날(화면 zfRouteSchedOf 사본) — route_win 도 쓴다.
const SCHED_DAY_SQL = (A, G) => `(select case when count(distinct coalesce(s.start_date, s.end_date)) = 1
                     and bool_and(s.start_date is null or s.end_date is null or s.start_date = s.end_date) then max(coalesce(s.start_date, s.end_date)) end
                from announcement_schedule s
               where s.stage = '결과발표' and coalesce(s.start_date, s.end_date) is not null
                 and s.announcement_id in (select g2.rid from g g2 where g2.aid = ${A} and g2.gid = ${G} union select ${A})
                 and s.scope_text in (select g3.ph from g g3 where g3.aid = ${A} and g3.gid = ${G}))`
// 🔵 2026-11-17(우편함 「코드·운영 — 1장 …」 2) — 창 묶음(o · g)을 화면 zfRouteWinsAll 의 zfSameWave 규칙 그대로 잰다:
//    겹치면 한 창 · 하루 차로 붙으면 순위 글자(phase_text)가 빈 행이거나 앞 창에 같은 순위 글자가 있을 때만 한 창 · 그 밖은 새 창.
//    종전 g 는 「하루 차로 붙으면 한 창」(순위 무시)이라 2026-11-16 화면 고침(…20996 「1,2순위」 11-16 · 「3순위」 11-17 따로) 뒤 SQL 과 화면이 갈렸다.
//    앞 창에 쌓인 순위와 견주는 상태가 있어 창 함수가 아니라 재귀다(ROUTE_GUARD_SQL wv 와 같은 식). gid = 창 번호(1부터 · x, y 순).
const WAVE_G_SQL = (cols) => {
  const c = cols ? cols + ', ' : ''
  return `o as (select aid, x, y, ${c}ph, row_number() over (partition by aid order by x, y) rn from w),
      g as (select o.aid, o.x, o.y, ${cols ? cols.split(',').map(t => 'o.' + t.trim()).join(', ') + ', ' : ''}o.ph, v.wid gid from o join (
              with recursive r(aid, rn, wid, wy, wph) as (
                select aid, rn, 1, y, case when nullif(ph, '') is null then '{}'::text[] else array[ph] end from o where rn = 1
                union all
                select o2.aid, o2.rn, r.wid + case when q.sm then 0 else 1 end, case when q.sm then greatest(r.wy, o2.y) else o2.y end,
                       case when q.sm then r.wph || pp.p2 else pp.p2 end
                  from r join o o2 on o2.aid = r.aid and o2.rn = r.rn + 1
                  cross join lateral (select case when nullif(o2.ph, '') is null then '{}'::text[] else array[o2.ph] end p2) pp
                  cross join lateral (select o2.x <= r.wy + 1 and (o2.x <= r.wy or nullif(o2.ph, '') is null or cardinality(r.wph) = 0 or o2.ph = any(r.wph)) sm) q)
              select aid, rn, wid from r) v on v.aid = o.aid and v.rn = o.rn),`
}
const ROUTE_GUARD_SQL = `lg as (select aid, max(gid) gid, max(wd) wd from g group by aid),
      gd as (select lg.aid, coalesce(${SCHED_DAY_SQL('lg.aid', 'lg.gid')}, lg.wd) gd from lg),
      wo as (select aid, x, y, nullif(ph, '') ph, row_number() over (partition by aid order by x, y) rn from g),
      wv as (with recursive r(aid, rn, ph, wid, wy, wph) as (
               select aid, rn, ph, 1, y, case when ph is null then '{}'::text[] else array[ph] end from wo where rn = 1
               union all
               select o.aid, o.rn, o.ph, r.wid + case when sm then 0 else 1 end,
                      case when sm then greatest(r.wy, o.y) else o.y end,
                      case when sm then r.wph || case when o.ph is null then '{}'::text[] else array[o.ph] end else case when o.ph is null then '{}'::text[] else array[o.ph] end end
                 from r join wo o on o.aid = r.aid and o.rn = r.rn + 1
                 cross join lateral (select o.x <= r.wy + 1 and (o.x <= r.wy or o.ph is null or cardinality(r.wph) = 0 or o.ph = any(r.wph)) sm) q)
             select aid, wid, ph from r),
      tk as (select wv.aid, wv.wid, t.tk from wv
               cross join lateral (select replace(coalesce(wv.ph, ''), ' ', '') p) q
               cross join lateral unnest(case when q.p ~ '^[0-9]+([,.·][0-9]+)*순위'
                 then (select array_agg(n || substring(q.p from '^[0-9,.·]+(순위.*)$')) from regexp_split_to_table(substring(q.p from '^([0-9,.·]+)순위'), '[,.·]') n where n <> '')
                 else array[q.p] end) t(tk) where t.tk <> ''),
      bys as (select distinct aid from tk group by aid, tk having count(distinct wid) > 1),`
// 🔵 2026-11-24(우편함 「코드·운영 — 열아홉째」 2) — 화면 zfRouteGap 의 「첫 창 안 ∧ 창 둘 이상 ∧ LH ∧ 상태 「…마감」 → 다음 창을 기다림」 규칙 사본.
//    LH 는 첫 창 끝 시각 직후 상태를 「접수마감」으로 바꾼다(…21022 · 11-24 1,2순위 10:00∼16:00 → 19시 실행에서 화면 「다음 접수 11-25」 · 기대값은 「이번 차수 오늘 마감」이라 ❌).
//    isl2 = isl + 카드의 lhc(LH ∧ 상태 끝 「마감」) + 첫 창 시작(fx). route_gap 은 이 카드를 차수 사이로 · route_cur 는 'gap' 으로 센다. SIMULATE=route_cur_lh 면 종전(규칙 없음).
// 🔴 2026-12-30(우편함 「1230 표시층 2」 · 원칙 33) — oec = 원문이 끝 날짜를 적지 않은 모집(경로 행 · 일정 「접수」 행 period_text · 화면 ZF_OPEN_END_RE 사본 · 같은 회차 = 출처 마감이 카드 마감과 같거나 없음).
const OPEN_END_RE_SQL = `'(모집\\s*(완료|마감|종료)|소진)\\s*(시|될?\\s*때)\\s*까지'`
const OPEN_END_SQL = `oec as (select distinct c.aid from c join announcements a on announcement_dedup_key(a.title) = announcement_dedup_key(c.title) and (a.apply_end is null or a.apply_end = c.e)
               where exists (select 1 from announcement_apply_routes r where r.announcement_id = a.announcement_id and r.period_text ~ ${OPEN_END_RE_SQL})
                  or exists (select 1 from announcement_schedule s where s.announcement_id = a.announcement_id and s.stage = '접수' and s.period_text ~ ${OPEN_END_RE_SQL})),`
const ROUTE_LHC_SQL = `isl2 as (select i.*, c.lhc, min(i.x) over (partition by i.aid) fx from isl i join c on c.aid = i.aid),`
// 🔴 2026-11-17(우편함 「표시층 — 작은 판 2」 1) — bys = 단지별 창 카드(화면 zfPhaseTokens · zfWinsBySite 사본): 같은 순위 낱말이 서로 다른 창에 다시 나옴.
//    창(wid)은 화면 zfRouteWinsAll 묶음 사본 — 겹치면 한 창 · 하루 차로 붙으면 순위 글자가 빈 행이거나 앞 창에 같은 순위 글자가 있을 때만 한 창(zfSameWave).
//    route_gap · route_cur 는 이 카드를 창 판정에서 뺀다(화면 zfRouteWins 가 null).
// 콘솔 오류 제외 — 카카오맵 SDK(지도만 빠진다).
const CONSOLE_IGNORE = [/dapi\.kakao\.com/, /kakao/i,
  // 🔵 2026-11-03 — 브랜치 점검(입력 ref · 러너 안 127.0.0.1:8201)은 카카오 지도 키의 등록 도메인 밖이라 SDK 가 안 온다 → 화면이 남기는 그 실패 한 줄만 뺀다.
  ...(/^http:\/\/127\.0\.0\.1:8201\//.test(SITE) ? [/카카오맵 SDK 로드 실패/] : [])]
const checks = []
// 🔵 2026-12-01(우편함 「코드·운영 — 마흔한째」 5) — 절마다 걸린 초. 앞 항목(add)이 끝난 뒤부터 이 항목이 들어오기까지의 벽시계 초를 항목 id 로 쌓는다
//    (같은 id 가 두 번이면 더한다 · 문맥 열기 시간은 그 문맥의 첫 항목에 실린다). 결과 파일 extra.timing = { id: 초, …, total: 초 }.
const T0 = Date.now(); let tLast = T0
const timing = {}
// 🔵 2026-12-01(마흔한째 6) — 실패 축. 실패 항목마다 데이터(DB 값·원문·외부 파일이 원인일 공산) / 화면(index.html 이 그린 것) / 러너(점검 실행 · 시한 · 브라우저)를
//    결과 파일에 단다(check.axis · extra.fail_axis). 갈래는 항목 id 로 정하고, 값 글자가 시한·브라우저 끊김이면 id 와 상관없이 러너다.
const AXIS_RUNNER = new Set(['runner', 'findings_log', 'list_path'])
const AXIS_DATA = new Set(['geo_names', 'org_supply', 'relax_badge', 'drive_thumb', 'notices'])
const axisOf = c => /초 넘음\(바깥 시한\)|Timeout \d+ms exceeded|Target (page, context or browser )?(has been )?closed|browser has been closed|net::ERR_/.test(String(c.value)) || AXIS_RUNNER.has(c.id) ? '러너'
  : AXIS_DATA.has(c.id) || (c.id === 'console' && /status of 5\d\d \(\) @ https:\/\/[a-z0-9]+\.supabase\.co\//.test(String(c.value))) ? '데이터' : '화면'   // 콘솔 오류가 DB 5xx 면 데이터(서버) 축
const tagAxis = () => {
  extra.fail_axis = []
  for (const c of checks) if (c.status === 'fail') { c.axis = axisOf(c); extra.fail_axis.push({ id: c.id, axis: c.axis }) }
  extra.timing = { ...timing, total: Math.round((Date.now() - T0) / 100) / 10 }
}
const add = (id, name, status, value, rule) => {
  checks.push({ id, name, status, value, rule })
  { const now = Date.now(); timing[id] = Math.round(((timing[id] || 0) * 1000 + now - tLast) / 100) / 10; tLast = now }
  try { stage = `항목 「${id}」 다음` } catch { /* stage 선언 전 */ }   // 🔵 2026-11-19(16장) — 감시 시한이 「마지막 자리」로 싣는다
}
// 🔴 ④ 링크 문구는 두 갈래다(화면 zfPostLinkHtml) — LH 카드에 요약이 있으면 「함께 정리돼 있어요」, 없으면 「같은 게시물에 올라왔어요」.
//    둘째 갈래를 판정표에 안 둬서 「알수없음」으로 떨어졌다(이슈 #283 · 2026-09-30 대구연호 두 카드). 화면 문구 갈래를 바꾸는 회차는 여기를 같은 PR 에서 고친다.
const phraseOf = t =>
  /함께 정리돼 있어요|같은 게시물에 올라왔어요/.test(t) ? '④링크'
  : /세대별 목록이 없어요/.test(t) ? '목록없음'
  // 🔵 2026-10-22(우편함 「표시층 — A(G2): 「링크만」 카드에 사실대로의 표지」) — 첨부 0 · 분석 없음 카드는 「꼭집이 아직 분석하지 않은 공고예요 · 원문은 … 게시판」
  //    + 머리 줄 표지(.hcard.zf-lo)여야 한다. 옛 문구 「원문 링크만 제공해요」는 표지 없는 링크만 — DB 「링크만」과 어긋나 실패한다(G2 표지 판정이 여기다).
  : /분석하지 않은 공고/.test(t) ? '링크만'
  : /링크만 제공/.test(t) ? '링크만(표지 없음)'
  : /공고 원문을 정리하고 있어요/.test(t) ? '분석중'   // 2026-10-16 — 분석 전 카드(zfAnaPending)
  : /정리하지 못했어요/.test(t) ? '미정리'
  : /(보증금|월세|월 |전용)/.test(t) ? '요약'
  : t.trim() === '' ? '빈칸' : '알수없음'

// 고정 글자 속 지난 날짜(⑤) — page.evaluate 로 넘긴다(브라우저 안에서 돈다 · 바깥 변수를 쓰지 않는다).
const STALE_DATE_FN = () => {
  const kst = new Date(Date.now() + 9 * 3600 * 1000)
  const today = Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate())
  const zones = [...document.querySelectorAll('.zf3-top, .maintabs, .zf-footer')].filter(e => e.offsetParent !== null || e.getClientRects().length)
  const out = []
  for (const z of zones) {
    for (const line of (z.innerText || '').split('\n')) {
      const ym = /(20\d{2})\s*년/.exec(line)
      const year = ym ? +ym[1] : kst.getUTCFullYear()
      const ds = []
      const full = /(20\d{2})\s*[.\-\/]\s*(\d{1,2})\s*[.\-\/]\s*(\d{1,2})/g
      let m, rest = line
      while ((m = full.exec(line))) ds.push(Date.UTC(+m[1], +m[2] - 1, +m[3]))
      rest = line.replace(full, ' ')
      const md = /(?<![\d.])(\d{1,2})\s*(?:월\s*(\d{1,2})\s*일|[.\/](\d{1,2}))(?![\d])/g
      while ((m = md.exec(rest))) {
        const mo = +m[1], d = +(m[2] || m[3])
        if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) ds.push(Date.UTC(year, mo - 1, d))
      }
      if (ds.length && Math.max(...ds) < today) out.push(line.trim().slice(0, 60))
    }
  }
  return out
}

const consoleErrors = []
// 🔵 2026-12-16(우편함 「1216 코드·운영 — 건강 화면 점검: 카카오맵 SDK 요청 응답을 결과 파일에 한 줄 …(Ⓑ)」 · 이슈 #1637 · #1646) — 화면의
//    「카카오맵 SDK 로드 실패 (10초 초과)」는 느림(200ms×50 기다림)에도 요청 실패(onerror)에도 같은 글자라 결과 파일로 가를 수 없었다.
//    (2026-12-29부터 화면이 「(10초 초과)」 · 「(요청 실패)」로 갈라 남긴다 — 아래 정규식은 앞부분만 보아 둘 다 잡는다.)
//    dapi.kakao.com sdk.js 요청마다 응답(상태 코드) 또는 실패 사유와 걸린 시간을 extra.kakao_sdk 에 남긴다(주소는 경로까지 — 쿼리 뺌 · 처음 10건).
const kakaoSdk = []
const KAKAO_SDK_RE = /^https?:\/\/dapi\.kakao\.com\/v2\/maps\/sdk\.js/
const KAKAO_SDK_FAIL_RE = /카카오맵 SDK 로드 실패/
const browser = await chromium.launch()
// 🔵 2026-11-22(우편함 「표시층 — 화면 점검 가볍게」 1 · 백로그 「화면 점검 회차마다 DB 가용 메모리가 500~900MB 떨어진다」) —
//    목록 RPC(get_announcements_deduped)는 한 실행에 운영에서 한 번(인자·쪽마다)만 받는다. 측정용 첫 열기(아래 page)는 종전 그대로 운영을 부르고,
//    그 응답 바이트를 이 실행만의 캐시 폴더에 심는다(seedListCache). 같은 실행의 다른 문맥(1280 · 입력 · 날값 · 빈 탭 · 접근성)은
//    scripts/render-list-stub.mjs 대역으로 그 캐시를 받는다 — 화면 매핑·그리기는 실물 그대로(원칙 26 · 응답까지만 대역).
//    탐침 뜻이 「운영에서 받는가」인 자리(첫 열기 · 느린 망 8초 · 로그인 바퀴 · 퍼즈 · 페르소나)는 대역을 걸지 않는다.
const LIST_DIR = mkdtempSync(pjoin(tmpdir(), 'screen-list-'))
const listCount = { main: 0, seeded: 0, stubs: [] }
const stubCtx = async c => { const info = await stubListRpc(c, { dir: LIST_DIR, maxAgeMin: 120, reads: false }); listCount.stubs.push(info); return info }
// 🔵 2026-11-19(우편함 「코드·운영 — 16장」 · 순위표 9위) — 점검 전체 감시 시한. 2026-11-19 06:18 UTC push 실행(run 44468234254)은 첫 열기 90초 초과 →
//    「20초 뒤 한 번 다시 연다」 뒤 아무 줄 없이 20분 멈췄다가 작업 한도(25분)에 취소돼 「결과 파일을 남기지 못했다」로만 남았다(#1141 · 어디서 멈췄는지 0).
//    이제 SCREEN_DEADLINE_MIN(기본 18분)을 넘기면 마지막으로 들어선 자리(stage)를 실은 runner ❌ 로 결과 파일을 쓰고 끝낸다 — 판정 뜻은 종전 그대로(실패 · 이슈).
let stage = '시작'
const DEADLINE_MIN = Number(process.env.SCREEN_DEADLINE_MIN || 18)
// 🔵 2026-12-01(우편함 「코드·운영 — 서른일곱째」 4) — 「경로 느림」 가름(path-slow.mjs 머리 주석). 첫 열기·목록 기다림 자리에서 점검이 멈췄고
//    해외 러너 길만 느리면(목록 응답 없음·첫 바이트 ≥ 2초 ∧ DB 안 탐침 정상 ∧ 국내 ICN 정상) runner 를 ❌ 대신 ⚠️ 점검 불능(blind_reason path_slow)으로 남긴다.
//    워크플로는 그 실행에서 이슈를 열지도 닫지도 않는다(health-screen.yml 알림 단계) — 열린 이슈를 회복으로 읽지 않게. 그 밖(목록은 빨리 왔는데 화면이 안 참 ·
//    서버 오류 · 국내도 느림 · 근거를 못 읽음)은 종전대로 ❌.
let listFetch = null          // 측정용 첫 열기가 받은 첫 목록 응답 { status, ttfbMs, ms, bytes }
let pageT0 = null
async function addRunner(msg, rule, err = null) {
  // 🔵 2026-12-01(마흔째 1) — 쪽 응답 없음(page_hang)은 점검 불능(blind — health-screen-blind 이슈 길) · 목록이 왔거나 오류였거나 안 보낸 것(noPath)은 경로 가름 없이 ❌
  if (err && err.blind) { add('runner', '점검 실행 — 점검 불능(쪽 응답 없음)', 'fail', msg, `${rule} · 두 번 다 쪽이 응답 없으면 점검 불능(마흔째)`); return }
  if (/^첫 열기/.test(stage) && !(err && err.noPath)) {
    try {
      const ev = await pathEvidence({ sqlRead, projectRef: PROJECT_REF })
      const f = listFetch ? { ...listFetch, limitMs: 60000 } : { status: 0, ms: pageT0 ? Date.now() - pageT0 : null }
      const v = pathSlowVerdict({ fetch: f, ...ev })
      extra.list_path = { fetch: f, probe: ev.probe, domestic: ev.domestic, slow: v.slow, why: v.why }
      if (v.slow) {
        add('runner', '점검 실행 — ⚠️ 경로 느림(점검 불능)', 'warn', `${msg} · ${v.why}`, `${rule} · 해외 러너 길만 느리면 ⚠️(2026-12-01 · path-slow.mjs)`)
        extra.blind = ['runner']; extra.blind_reason = 'path_slow'
        return
      }
      msg += ` · 경로 느림 아님: ${v.why}`
    } catch (e) { msg += ` · 경로 가름 못 함: ${String(e).slice(0, 80)}` }
  }
  add('runner', '점검 실행', 'fail', msg, rule)
}
const deadline = setTimeout(async () => {
  await Promise.race([addRunner(`점검이 ${DEADLINE_MIN}분 넘게 끝나지 않음 — 마지막 자리: ${stage}`, `점검 스크립트가 ${DEADLINE_MIN}분 안에 끝까지 돈다`),
    new Promise(r => setTimeout(r, 60000))]).catch(() => {})
  if (!checks.some(c => c.id === 'runner')) add('runner', '점검 실행', 'fail', `점검이 ${DEADLINE_MIN}분 넘게 끝나지 않음 — 마지막 자리: ${stage}`, `점검 스크립트가 ${DEADLINE_MIN}분 안에 끝까지 돈다`)
  try { tagAxis(); report('screen', 'A. 화면 점검', checks, extra) } catch (e) { console.error(String(e)) }
  process.exit(0)
}, DEADLINE_MIN * 60000)
deadline.unref()
// 한 걸음 시한 — Playwright 자체 시한이 듣지 않고 걸린 꼴(위 run)을 바깥에서 끊는다.
const withTimeout = (p, ms, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`${what} ${Math.round(ms / 1000)}초 넘음(바깥 시한)`)), ms).unref())])
const extra = {}
try {
  // 🔵 2026-12-01(마흔째 1) — 다시 열기는 새 문맥에서(같은 문맥의 새 쪽은 멈춘 렌더러를 나눠 쓸 수 있다) — 길(route)은 문맥을 만들 때마다 같은 것을 단다(ctxRoutes).
  let ctx = await browser.newContext({ viewport: VIEWPORT, serviceWorkers: 'block', locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
  const ctxRoutes = async c => {
  // 🔴 2026-10-09(고지 회차 1 · 6) — 점검은 운영 이용 기록(usage_events)에 쓰지 않는다. 화면의 송신(page_view · notice_open · search …)을
  //    여기서 받아 201 로 끝낸다 — 화면 동작은 그대로(송신은 fire-and-forget) · 처리방침 「이용 기록」 목적 밖의 행이 집계를 부풀리지 않게.
    await c.route(/\/rest\/v1\/usage_events(\?|$)/, r => r.fulfill({ status: 201, body: '' }))
  // 🔵 2026-12-01(서른일곱째 4) — SIMULATE=path_slow: 측정용 첫 열기의 목록 응답을 끊는다(응답 없음 = 해외 길 끊김 꼴) — 「경로 느림」 가름 시험.
    if (process.env.SIMULATE === 'path_slow') await c.route(/\/rest\/v1\/rpc\/get_announcements_deduped/, r => r.abort('timedout'))
    if (process.env.SIMULATE === 'empty_list') await c.route(/\/rest\/v1\/rpc\/get_announcements_deduped/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }))
  }
  await ctxRoutes(ctx)
  // 🔵 2026-12-01(우편함 「코드·운영 — 마흔째」 1) — 첫 열기 쪽을 다시 만들 수 있게(목록 기다림이 막히면 새 쪽으로 한 번 더) 듣개를 함수 하나로.
  //    목록 요청 상태(listReq)도 여기서 센다 — 보냄 · 응답(상태·바이트) · 실패(requestfailed) · 다시 연 쪽은 새로 센다.
  let listReq = null
  // 🔵 2026-12-14(1214 코드·운영 세션 · #1555) — 첫 열기 실패 때 무엇이 걸렸는지 남긴다: 문서 응답 상태(goto 가 끝나기 전에도 — 종전 mainRes 는
  //    goto 가 끝나야 채워져 시한 초과 땐 늘 「?」) · 끝나지 않은 요청(시작 뒤 경과 ms · 주소 앞 120자). 12-14 08:53 · 11-24 · 11-20 실패는
  //    제목만 차고 글자·noticeData 가 비었다(머리 동기 스크립트가 걸린 꼴로 보이나 어느 요청인지 기록이 없었다). 기록만 — 판정 뜻은 그대로.
  let docSeen = null
  let inflight = null
  const wire = p => {
    listReq = { sent: 0, answered: 0, failed: [], status: [], bytes: 0 }
    docSeen = null
    inflight = new Map()
    p.on('request', r => { inflight.set(r, { t: Date.now(), u: r.url().replace(/\?.*$/, '').slice(0, 120) }) })
    p.on('requestfinished', r => { inflight.delete(r) })
    p.on('requestfailed', r => { inflight.delete(r) })
    p.on('request', r => { if (KAKAO_SDK_RE.test(r.url()) && kakaoSdk.length < 10) { r._zfK = { url: r.url().replace(/\?.*$/, ''), page: p.url().replace(/\?.*$/, '').slice(0, 80), t0: Date.now(), status: null, failure: null, ms: null }; kakaoSdk.push(r._zfK) } })
    p.on('requestfinished', async r => { const k = r._zfK; if (!k) return; k.ms = Date.now() - k.t0; try { const res = await r.response(); k.status = res ? res.status() : null } catch (_) {} })
    p.on('requestfailed', r => { const k = r._zfK; if (!k) return; k.ms = Date.now() - k.t0; k.failure = (r.failure() && r.failure().errorText) || 'failed' })
    p.on('response', r => { try { if (r.request().isNavigationRequest() && r.frame() === p.mainFrame()) docSeen = { status: r.status(), ctype: r.headers()['content-type'] || null } } catch (_) {} })
    p.on('request', r => { if (/\/rest\/v1\/rpc\/get_announcements_deduped/.test(r.url())) listReq.sent++ })
    p.on('requestfailed', r => { if (/\/rest\/v1\/rpc\/get_announcements_deduped/.test(r.url())) listReq.failed.push(String((r.failure() || {}).errorText || '?').slice(0, 60)) })
    p.on('response', r => { if (/\/rest\/v1\/rpc\/get_announcements_deduped/.test(r.url())) { listReq.answered++; listReq.status.push(r.status()); r.body().then(b => { listReq.bytes += b.length }).catch(() => {}) } })
    // 측정용 첫 열기 — 운영 응답 그대로 받고, 받은 목록을 캐시에 심는다(위 LIST_DIR).
    p.on('response', async r => {
      try {
        if (!/\/rest\/v1\/rpc\/get_announcements_deduped/.test(r.url())) return
        listCount.main++
        const key = listKeyOf(r.request())
        const ok2xx = r.status() === 200 || r.status() === 206
        const buf = ok2xx ? await r.body() : null
        if (!listFetch) {   // 🔵 2026-12-01(서른일곱째 4) — 첫 목록 응답의 첫 바이트·전체·크기(경로 느림 가름 · list_path 한 줄)
          const tm = r.request().timing()
          listFetch = { status: r.status(), ttfbMs: Math.round(tm.responseStart), ms: Math.round(tm.responseEnd > 0 ? tm.responseEnd : tm.responseStart), bytes: buf ? buf.length : null }
        }
        if (key == null || !ok2xx) return
        seedListCache(LIST_DIR, key, buf); listCount.seeded++
      } catch (_) { /* 심지 못하면 대역이 운영에서 한 번 받는다 */ }
    })
    p.on('console', m => {
      if (m.type() !== 'error') return
      const where = (m.location() && m.location().url) || ''
      const text = m.text()
      if (CONSOLE_IGNORE.some(re => re.test(where) || re.test(text))) return
      consoleErrors.push(`${text.slice(0, 160)}${where ? ' @ ' + where.slice(0, 80) : ''}`)
    })
    p.on('pageerror', e => consoleErrors.push('pageerror: ' + String(e.message).slice(0, 160)))
  }
  let page = await ctx.newPage()
  wire(page)
  // ⑩ 첫 로드 요청 장부(2026-10-18 · 우편함 「표시층 — 첫 로드 가볍게」 4 · 조사 「페이지 첫 로드 요청 묶음 실측」 ⑦) — 비로그인 첫 로드의
  //    요청 수 · 바이트 합(응답 머리+본문) · 같은 50 ms 안에 시작한 요청 최대를 **기록만** 한다(ℹ️ · 판정 없음 · 이슈 없음).
  //    병합 때 곁 요청이 늘면 결과 표에서 보이게. 창 = goto 부터 목록이 처음 찬 때(noticeData > 0)까지.
  const t0 = Date.now()
  pageT0 = t0
  const flReq = []
  let flOpen = true
  const flOn = p => p.on('request', r => { if (flOpen) flReq.push({ r, t: Date.now() - t0, url: r.url() }) })
  flOn(page)

  // 🔵 2026-12-01(우편함 「코드·운영 — 마흔째」 1) — 첫 열기·목록 기다림을 짧은 시한 + 새 쪽으로 한 번 더(종전: networkidle 90초 → 같은 쪽 다시 → 기다림에 바깥 시한 없음
  //    → 진단 evaluate 가 걸려 18분 감시 시한까지 멈춤 · 7일 두 번 — run 46581429941(브랜치 점검 · 첫 goto networkidle 90초 넘음 · 같은 잡의 퍼즈 goto 도 90초 넘음) ·
  //    46550835842(해외 경로 느림)). networkidle 은 끝나지 않는 요청 하나로도 안 온다 — 첫 열기는 load 까지만 기다리고 목록은 noticeData 로 따로 본다.
  //    두 번 다 목록이 안 차면 마지막 쪽의 상태로 가른다(판정 뜻은 그대로 — 진짜 빈 화면은 실패):
  //      ① 쪽이 응답 없음(evaluate 10초 넘음) → 점검 불능(blind_reason page_hang · 러너 쪽 멈춤 — 화면 고장과 갈라 적는다)
  //      ② 목록 응답 2xx·바이트 > 0 인데 noticeData 0 → ❌(데이터가 왔는데 화면이 안 그림 = 화면 고장)
  //      ③ 목록 응답이 2xx 아님 → ❌(서버) ④ 목록 요청을 보내지도 않음 → ❌(화면 고장)
  //      ⑤ 보냈는데 응답 없음·실패 → 「경로 느림」 가름(addRunner — 국내·DB 탐침 정상이면 ⚠️ 아니면 ❌)
  //    결과 파일 extra.list_wait 에 시도마다 { 자리 · 문서 상태 · 목록 요청(보냄·응답·상태·바이트·실패) · 쪽 상태 } 를 남긴다.
  //    시험 입력: SIMULATE=empty_list(목록 200 '[]' → ② ❌) · page_hang(첫 열기 뒤 주 스레드 10분 막음 → ① 점검 불능).
  let mainRes = null
  const SIM = process.env.SIMULATE
  const openOnce = async label => {
    stage = label
    mainRes = await withTimeout(page.goto(SITE + '?health=' + Date.now(), { waitUntil: 'load', timeout: 60000 }), 75000, label)
    if (SIM === 'page_hang') await page.evaluate(() => { setTimeout(() => { const t = Date.now(); while (Date.now() - t < 600000) {} }, 0) }).catch(() => {})
    stage = label + ' 뒤 목록 기다림'
    await withTimeout(page.waitForFunction(() => typeof noticeData !== 'undefined' && noticeData.length > 0, null, { timeout: 60000 }), 70000, '목록 기다림')
  }
  const snap = async (err) => {
    const h = mainRes ? mainRes.headers() : {}
    const st = await withTimeout(page.evaluate(() => ({ nd: typeof noticeData === 'undefined' ? 'undef' : noticeData.length, title: document.title,
      txt: (document.body?.innerText || '').replace(/\s+/g, ' ').slice(0, 120) })), 10000, '쪽 상태').catch(() => null)
    const now = Date.now()
    const pending = inflight ? [...inflight.values()].map(x => ({ ms: now - x.t, u: x.u })).sort((a, b) => b.ms - a.ms).slice(0, 8) : []
    return { stage, err: String(err && err.message || err).slice(0, 120), doc: mainRes ? mainRes.status() : (docSeen ? docSeen.status : null),
      ctype: h['content-type'] || (docSeen ? docSeen.ctype : null),
      csp: h['content-security-policy'] ? h['content-security-policy'].slice(0, 80) : null, list: { ...listReq }, page: st, pending }
  }
  const pendingText = s => s.pending && s.pending.length ? ` · 안 끝난 요청 ${s.pending.length}: ${s.pending.slice(0, 3).map(x => `${x.u}(${Math.round(x.ms / 1000)}초)`).join(', ')}` : ''
  extra.list_wait = []
  let openErr = null
  try { await openOnce('첫 열기') } catch (e) { openErr = e }
  if (openErr) {
    extra.list_wait.push(await snap(openErr))
    console.log('첫 열기·목록 기다림 실패 — 새 쪽으로 한 번 더:', JSON.stringify(extra.list_wait[0]).slice(0, 400))
    await withTimeout(ctx.close(), 15000, '문맥 닫기').catch(() => {})
    ctx = await browser.newContext({ viewport: VIEWPORT, serviceWorkers: 'block', locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
    await ctxRoutes(ctx)
    page = await ctx.newPage(); wire(page); flOn(page)
    openErr = null
    try { await openOnce('첫 열기 다시') } catch (e) { openErr = e }
    if (openErr) {
      const s2 = await snap(openErr)
      extra.list_wait.push(s2)
      const L = s2.list, ok2xx = L.status.some(x => x === 200 || x === 206)
      const detail = `${s2.err} · 문서 ${s2.doc ?? '?'} ${s2.ctype || ''}${s2.csp ? ' · CSP ' + s2.csp : ''} · 목록 요청 보냄 ${L.sent} · 응답 ${L.answered}(${L.status.join(',') || '-'}) · ${L.bytes}B${L.failed.length ? ' · 실패 ' + L.failed.join('/') : ''} · 쪽 ${s2.page ? `noticeData ${s2.page.nd} · 제목 「${s2.page.title}」 · 글자 「${s2.page.txt}」` : '응답 없음(10초)'}${pendingText(s2)}`
      if (!s2.page) {
        extra.blind = ['runner']; extra.blind_reason = 'page_hang'
        throw Object.assign(new Error(`점검 불능 — 두 번 다 쪽이 응답 없음(러너 쪽 멈춤 · 화면 고장과 가름) · ${detail}`), { blind: true })
      }
      if (L.sent > 0 && !ok2xx && L.answered === 0) throw new Error(`목록 응답 없음 · ${detail}`)   // ⑤ → addRunner 가 경로 느림 가름
      throw Object.assign(new Error(`${ok2xx ? (L.bytes > 2 ? '목록이 왔는데 화면이 안 그림' : '목록이 빈 채로 옴(2xx · 0행)') : L.answered ? '목록 응답 오류' : '목록 요청을 보내지 않음'} · ${detail}`), { noPath: true })
    }
  }
  flOpen = false
  try {
    const sizes = await Promise.all(flReq.map(x => x.r.sizes().then(s => s.responseHeadersSize + s.responseBodySize).catch(() => 0)))
    const ts = flReq.map(x => x.t).sort((a, b) => a - b)
    let max50 = 0
    for (let i = 0, j = 0; i < ts.length; i++) { while (ts[i] - ts[j] > 50) j++; max50 = Math.max(max50, i - j + 1) }
    const bytes = sizes.reduce((a, b) => a + b, 0)
    extra.first_load = { n: flReq.length, bytes, max50, ms: Date.now() - t0,
      list: flReq.map((x, i) => ({ t: x.t, b: sizes[i], u: x.url.replace(/\?.*$/, '').slice(0, 120) })) }
    add('first_load', '첫 로드 요청 장부(비로그인 · 기록만)', 'info',
      `요청 ${flReq.length} · ${Math.round(bytes / 1024).toLocaleString()} KB · 같은 50 ms 안 최대 ${max50}`, '기록만 — 판정 없음 · 이슈 없음(병합 때 곁 요청이 늘면 보이게)')
  } catch (e) {
    add('first_load', '첫 로드 요청 장부(비로그인 · 기록만)', 'info', '못 잼: ' + String(e).slice(0, 160), '기록만')
  }
  // 🔵 2026-12-01(서른일곱째 4) — 목록 받기 길 한 줄(기록만): 측정용 첫 열기의 목록 응답 시간·속도 + 국내(ICN) 지표 · DB 안 탐침.
  try {
    const ev = await pathEvidence({ sqlRead, projectRef: PROJECT_REF })
    add('list_path', '목록 받기 길 — 러너(해외) ↔ 국내(ICN) · 기록', 'info',
      `${fetchLine(listFetch)} · ${domesticLine(ev.domestic)}${ev.probe && !ev.probe.error ? ` · DB 탐침 ${ev.probe.ms}ms(${Math.round(ev.probe.age_min)}분 전)` : ''}`,
      '기록만 — 점검 멈춤의 「경로 느림」 가름 근거(path-slow.mjs)')
  } catch (e) { add('list_path', '목록 받기 길 — 기록', 'info', '못 잼: ' + String(e).slice(0, 120), '기록만') }
  // ⑩-1 열린 공고 먼저 받기(2026-12-29 · 우편함 「1229 표시층 6」 일 1) — 첫 화면은 ?or= 거름으로 받은 목록으로 그린다. 그 거름이 화면이 여는 카드를
  //    빠뜨리면 사용자는 그 공고를 못 본다 — 전량을 받아(zfNeedAll) 열린 카드가 먼저 받은 목록에 다 들었는지 견준다. 아래 점검들은 마감까지 든 전량을 전제로 한다.
  try {
    const of = await withTimeout(page.evaluate(async sim => {
      if (typeof zfNeedAll !== 'function') return null
      await Promise.all([zfLoadPostNotices(), zfLoadRoutes()])
      const idOf = n => String(n['announcement_id'] || ''), part = zfNoticePart, first = noticeData.map(idOf)
      if (sim) first.splice(first.indexOf(idOf(zfOpenNotices(noticeData)[0])), 1)
      const ok = await zfNeedAll(), had = new Set(first), open = zfOpenNotices(noticeData)
      return { part, ok, first: first.length, all: noticeData.length, open: open.length, miss: open.map(idOf).filter(i => !had.has(i)) }
    }, process.env.SIMULATE === 'open_first'), 60000, '전량 받기')
    if (of) {
      extra.open_first = of
      add('open_first', '첫 화면 목록(열린 공고 먼저) ⊇ 열린 카드 전부', of.ok && !of.miss.length ? 'pass' : 'fail',
        `먼저 받은 ${of.first} · 전량 ${of.all}${of.ok ? '' : ' ✗못 받음'} · 열린 카드 ${of.open} · 빠진 것 ${of.miss.length}${of.miss.length ? '(' + of.miss.slice(0, 5).join(', ') + ')' : ''}${of.part ? '' : ' · 처음부터 전량이었다'}`,
        '전량에서 화면 술어(zfOpenNotices)로 연 카드가 먼저 받은 목록에 모두 있음 — 빠지면 index.html zfFirstRowsFilter 를 넓힌다')
    }
  } catch (e) { add('open_first', '첫 화면 목록(열린 공고 먼저) ⊇ 열린 카드 전부', 'fail', '못 잼: ' + String(e).slice(0, 160), '전량을 받아 견준다') }
  // 공고 탭으로
  await page.evaluate(() => { const b = [...document.querySelectorAll('nav button, [role=tab]')].find(b => b.offsetParent !== null && b.innerText.includes('공고')); b && b.click() })
  await page.waitForTimeout(3000)

  const cards = []           // [aid, 문구 갈래, 문구 앞 60자]
  const notices = []         // [aid, 공고문 제목 전문, 화면 접수 기간, 화면 상태]
  const brokenChips = []
  const orgCards = []   // [id, 제목이 기관공급 낱말, 표지 있음]
  const hiddenDates = []
  const overflow = []
  const greyOpen = []         // 회색(흐림 · zf3-closed)인데 숨기기 술어(isHiddenAsClosed)로는 열린 카드
  let greySeen = 0
  const whenBad = []          // 겉 언제 줄(.zf12-when) 접수 > 마감
  let whenSeen = 0
  const ymdBad = []           // 날짜 꼴 「YYYYMM-DD」(연도와 월이 붙은 글자)
  for (let pg = 1; pg <= MAX_PAGES; pg++) {
    if (pg > 1) {
      const ok = await page.evaluate(pg => { const b = [...document.querySelectorAll('button')].find(b => b.offsetParent !== null && b.innerText.trim() === String(pg)); if (!b) return false; b.click(); return true }, pg)
      if (!ok) break
      await page.waitForTimeout(1500)
    }
    // 요약 자리가 채워질 때까지(가격 요약은 늦게 온다) 최대 20초
    await page.waitForFunction(() => [...document.querySelectorAll('.hcard [data-sum-for]')].filter(e => e.offsetParent !== null).every(e => e.innerHTML.trim() !== ''), null, { timeout: 20000 }).catch(() => {})
    // 공고문 자리는 같은 게시물 공고문 로드(zfPostNotices) 뒤에 채워진다
    await page.waitForFunction(() => typeof zfPostNotices === 'undefined' || zfPostNotices.loaded, null, { timeout: 20000 }).catch(() => {})
    const got = await page.evaluate(() => {
      const vis = e => e.offsetParent !== null
      const cardRows = [...document.querySelectorAll('.hcard')].filter(vis).map(c => {
        const s = c.querySelector('[data-sum-for]')
        return s ? [s.getAttribute('data-sum-for'), (s.innerText || '').replace(/\s+/g, ' '), c.classList.contains('zf-lo')] : null   // 전문 — 자르기는 아래 결과 표 보이기용만(#360) · 셋째 = 머리 줄 「꼭집 미분석」 표지(2026-10-22)
      }).filter(Boolean)
      const chips = [...document.querySelectorAll('.hcard .chip')].filter(vis)
        .filter(e => e.getBoundingClientRect().height > 30 || e.getClientRects().length > 1)
        .map(e => (e.closest('.hcard')?.getAttribute('data-announcement-id') || '?') + ' · ' + e.innerText.replace(/\s+/g, ' ').slice(0, 30))
      const dates = []
      for (const box of [...document.querySelectorAll('.zf-route-line')].filter(vis)) {
        if (box.classList.contains('open')) continue
        const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT)
        let node, found = false
        while (!found && (node = walker.nextNode())) {
          const m = /\d{1,2}\/\d{1,2}/.exec(node.textContent)
          if (!m) continue
          found = true
          const r = document.createRange(); r.setStart(node, m.index); r.setEnd(node, m.index + m[0].length)
          const a = r.getBoundingClientRect(), b = box.getBoundingClientRect()
          if (a.height === 0 || a.bottom > b.bottom + 1 || a.top < b.top - 1 || a.right > b.right + 1) {
            dates.push((box.closest('.hcard')?.getAttribute('data-announcement-id') || '?') + ' · ' + m[0])
          }
        }
      }
      // ⑦-0 회색 술어(2026-10-19 · 우편함 「표시층 — 순위별 접수 창 사이 카드가 회색 …」) — 회색은 숨기기와 같은 술어여야 한다
      const greys = [...document.querySelectorAll('#notice-list .hcard')].filter(vis).filter(c => c.classList.contains('zf3-closed') || c.style.opacity)
      const greyBad = greys.map(c => c.getAttribute('data-announcement-id') || '?').filter(id => {
        const r = (typeof noticeData !== 'undefined' ? noticeData : []).find(n => String(n.announcement_id) === id)
        return !r || !isHiddenAsClosed(r)
      })
      const sw = document.documentElement.scrollWidth
      // 공고문 자리 — 이름 칸(title 속성 = 공고문 제목 전문)마다 같은 줄(.zf-nt-line)의 기간·상태 배지. 한 줄 모양이면 상자 하나가 줄이다.
      const nts = []
      // 🔵 새 화면 전환(원칙 33) — 공고문마다 접수일이 다른 카드는 d3 가 이 자리를 숨기고 같은 목록으로 「갈래 노선」(.zf3-branch)을 그린다
      //    (data-zf3-branch="1"). 그 카드는 숨은 자리의 글자(기간·상태)를 DB 와 대조하고, 보이는 갈래의 공고문·상태가 그 자리와 같은지 함께 본다.
      const branchOf = slot => { const c = slot.closest('.hcard'); return c && c.dataset.zf3Branch === '1' ? c : null }
      for (const slot of [...document.querySelectorAll('.hcard .zf-notices-slot')].filter(s => vis(s) || branchOf(s))) {
        if (!slot.innerHTML.trim()) continue
        const card = branchOf(slot)
        const br = card ? [...card.querySelectorAll('.zf3-branch')].map(b => [(b.querySelector('span[title]') || {}).title || '', ((b.querySelector('.zf-nt-state') || {}).textContent || '').trim()]) : null
        for (const nm of slot.querySelectorAll('span[title]')) {
          const line = nm.closest('.zf-nt-line') || slot
          const sp = line.querySelector('.zf-nt-span'), st = line.querySelector('.zf-nt-state')
          let state = st ? (st.innerText || st.textContent).trim() : '(없음)'
          // 🔵 2026-11-17(우편함 「표시층 — 작은 판 2」 덧붙임 7 · 원칙 33) — 갈래 노선 대신 경로 한 줄(.zf-nt-route)이면 그 줄에 같은 공고문(title)과 같은 기간 글자가 있어야 한다.
          const ntl = card && card.querySelector('.zf-nt-route')
          if (ntl) {
            const t = nm.getAttribute('title'), hit = [...ntl.querySelectorAll('span[title]')].find(s => s.getAttribute('title') === t)
            const spx = sp ? (sp.innerText || sp.textContent).replace(/^접수\s*/, '').trim() : ''
            const seg = hit ? (ntl.textContent || '').split(' · ').find(g => g.split(', ').some(x => x.trim().startsWith(hit.textContent))) || '' : ''
            if (!hit) state = '(한 줄 없음)'
            else if (spx && !seg.trim().endsWith(' ' + spx)) state = `(한 줄 기간 「${seg.trim()}」 ≠ ${spx})`
          }
          else if (br) { const b = br.find(x => x[0] === nm.getAttribute('title')); if (!b) state = '(갈래 없음)'; else if (b[1] !== state) state = `(갈래 상태 ${b[1]} ≠ ${state})` }
          nts.push([slot.getAttribute('data-notices-for'), nm.getAttribute('title'),
            sp ? (sp.innerText || sp.textContent).replace(/^접수\s*/, '').trim() : '(없음)', state, !!(st && st.dataset.zfHm === '1'), !!(st && st.dataset.zfWin2 === '1')])
        }
      }
      // 🔵 2026-10-22(우편함 「표시층 — A(G3 셋)」 2 · 원칙 33) — 기관공급 표지 = 제목 원문 낱말(화면 ZF_ORG_SUPPLY_RE 의 사본 — 화면 상수를 읽지 않고 따로 적는다)
      const ORG_RE = /기관공급|대상기업\s*모집/
      const orgCards = [...document.querySelectorAll('.hcard')].filter(vis).map(c => {
        const t = c.getAttribute('data-title') || (c.querySelector('.hname') || {}).textContent || ''
        return [c.getAttribute('data-announcement-id') || '?', ORG_RE.test(t), !!c.querySelector('.zf-org-sup')]
      })
      // 🔴 2026-11-17(우편함 「표시층 — 🔴 기준 위반: 여러 날짜 벌 카드 …」 3 · 원칙 33) — 겉 언제 줄의 접수일 ≤ 마감일(정거장 data-zf12-k · data-zf12-d)
      const whens = [...document.querySelectorAll('#notice-list .zf12-when')].filter(vis)
      const whenBad = whens.map(w => {
        const d = k => (w.querySelector(`.zf12-w[data-zf12-k="${k}"]`) || {}).dataset?.zf12D || ''
        const a = d('접수'), b = d('마감')
        return a && b && a > b ? (w.closest('.hcard')?.getAttribute('data-announcement-id') || '?') + ` 접수 ${a} > 마감 ${b}` : null
      }).filter(Boolean)
      // 🔴 2026-11-17(우편함 「표시층 — 작은 판 2」 6) — 카드(펼침 자리 포함) 글자에 「202704-30」 꼴(연도·월이 붙은 날짜) 0
      const ymdBad = [...document.querySelectorAll('#notice-list .hcard')].map(c => {
        const t = c.textContent + ((c.nextElementSibling && !c.nextElementSibling.classList.contains('hcard')) ? c.nextElementSibling.textContent : '')
        const m = t.match(/\d{6}-\d{2}/)
        return m ? (c.getAttribute('data-announcement-id') || '?') + ' ' + m[0] : null
      }).filter(Boolean)
      return { cardRows, chips, dates, nts, overflow: sw > window.innerWidth + 1 ? sw : 0, greys: greys.length, greyBad, orgCards, whens: whens.length, whenBad, ymdBad }
    })
    // 🔴 갈래는 자르기 전 전문으로 정한다(이슈 #360 · 2026-10-07) — 60자로 자른 뒤 판정하면 긴 ④ 링크 문구
    //    (「…[정정공고] … 공고에 함께 정리돼 있어요 →」 65자)의 「있어요」가 잘려 「알수없음」으로 떨어졌다. 60자는 결과 표에 보일 때만.
    for (const [aid, t, lo] of got.cardRows) cards.push([aid, phraseOf(t), t.slice(0, 60), lo])
    notices.push(...got.nts)
    orgCards.push(...got.orgCards)
    brokenChips.push(...got.chips)
    hiddenDates.push(...got.dates)
    if (got.overflow) overflow.push(`쪽 ${pg}: scrollWidth ${got.overflow}`)
    greySeen += got.greys
    greyOpen.push(...got.greyBad)
    whenSeen += got.whens
    whenBad.push(...got.whenBad)
    ymdBad.push(...got.ymdBad)
  }
  extra.cards_seen = cards.length

  // ① 카드 문구 ↔ DB
  const ids = [...new Set(cards.map(c => c[0]))]
  if (!ids.length) {
    add('phrase', '카드 문구 ↔ DB 상태', 'fail', '카드 0장', '공고 탭 카드 > 0')
  } else {
    const arr = 'array[' + ids.map(i => `'${String(i).replace(/'/g, "''")}'`).join(',') + ']::text[]'
    const [row] = await sqlRead(`
      with t as (select unnest(${arr}) aid),
      p as (select * from get_announcement_price_summary(${arr}))
      select json_agg(json_build_object('aid', t.aid, 'expected',
        ${phraseCaseSql('p', PHRASE_LINK_SQL('t.aid'))})) j
      from t left join p on p.announcement_id = t.aid`)
    const expected = new Map((row.j || []).map(x => [x.aid, x.expected]))
    if (process.env.SIMULATE === 'fail') expected.set(ids[0], '없는문구(시험)')
    const mism = []
    const counts = {}
    for (const [aid, got, t, lo] of cards) {
      counts[got] = (counts[got] || 0) + 1
      const exp = expected.get(aid)
      if (exp !== got) mism.push(`${aid}: 화면 ${got} ↔ DB ${exp} 「${t}」`)
      // 2026-10-16 — 분석 없는 갈래(첨부 0 · 분석 전)의 요약 상자는 「AI 정리」라고 말하지 않는다(보이는 글자 · 「원문 보기」만)
      else if ((got === '링크만' || got === '분석중') && /AI 정리/.test(t)) mism.push(`${aid}: ${got} 상자에 「AI 정리」 「${t}」`)
      else if (got === '링크만' && !lo) mism.push(`${aid}: 링크만인데 머리 줄 「꼭집 미분석」 표지 없음`)
    }
    extra.phrase_counts = counts
    extra.phrase_mismatch = mism
    add('phrase', '카드 문구 ↔ DB 상태', mism.length === 0 ? 'pass' : 'fail',
      `${cards.length}장 · ${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(' · ')}${mism.length ? ` · 어긋남 ${mism.length}: ${mism.slice(0, 3).join(' / ')}` : ''}`,
      '카드마다 화면 문구 갈래 = DB 로 따로 계산한 갈래 · 링크만·분석중 상자에 보이는 「AI 정리」 0 · 링크만은 표지 문구 + 머리 줄 「꼭집 미분석」(G2)')
  }
  // ①-2 공고문 자리 ↔ DB (2026-10-01) — 화면 코드를 쓰지 않고 SQL 로 따로 계산한다.
  //   공고문 = 링크 표로 이 LH 카드에 붙은 MYHOME 행을 제목 키로 묶은 것(한 MYHOME 행이 LH 둘에 걸리면 id 가 작은 LH) —
  //   기간 = 묶음의 가장 이른 시작 ~ 가장 늦은 마감 · 상태 = LH 가 게시물을 「…마감」이라 했으면 마감, 아니면 당첨발표일·날짜.
  //   LH 자기 공고문(제목 키 = 카드 제목 키) = 카드 행(목록 RPC)의 날짜·상태.
  extra.notices_seen = notices.length
  if (!notices.length) {
    add('notices', '공고문 자리 ↔ DB 날짜', 'skip', '공고문 자리가 선 카드 0', '붙은 카드만 대조')
  } else {
    const lit = v => `'${String(v).replace(/'/g, "''")}'`
    // 날짜를 옮긴 대조(SIMULATE=notice) — 기대값의 마감일을 하루 미룬다(운영 DB 는 그대로 · 읽기 전용 SQL 안에서만)
    const shift = process.env.SIMULATE === 'notice' ? 1 : 0
    const [row] = await sqlRead(`
      with t(aid, title) as (select * from unnest(array[${notices.map(n => lit(n[0])).join(',')}]::text[], array[${notices.map(n => lit(n[1])).join(',')}]::text[])),
      today as (select (now() at time zone 'Asia/Seoul')::date d),
      lnk as (select distinct on (l.linked_announcement_id) l.linked_announcement_id mid, l.lh_announcement_id lh
                from announcement_post_links l join announcements lh on lh.announcement_id = l.lh_announcement_id
               where lh.title is not null and lh.hidden_from_listing is not true
               order by l.linked_announcement_id, l.lh_announcement_id),
      card as (select d.* from get_announcements_deduped() d where d.announcement_id in (select aid from t)),
      grp as (
        select t.aid, t.title,
          min(m.apply_start) s, max(m.apply_end) e, max(m.winner_announce_date) w, count(m.*) n
        from t join lnk on lnk.lh = t.aid
        join announcements m on m.announcement_id = lnk.mid and m.title is not null and m.hidden_from_listing is not true
         and announcement_dedup_key(m.title) = announcement_dedup_key(t.title)
        group by t.aid, t.title),
      exp as (
        select t.aid, t.title, c.source, c.status,
          case when coalesce(g.n, 0) > 0 then g.s when announcement_dedup_key(c.title) = announcement_dedup_key(t.title) then c.apply_start end s,
          case when coalesce(g.n, 0) > 0 then g.e + ${shift} when announcement_dedup_key(c.title) = announcement_dedup_key(t.title) then c.apply_end + ${shift} end e,
          case when coalesce(g.n, 0) > 0 then g.w when announcement_dedup_key(c.title) = announcement_dedup_key(t.title) then c.winner_announce_date end w,
          (coalesce(g.n, 0) > 0) linked, (c.announcement_id is not null and (coalesce(g.n, 0) > 0 or announcement_dedup_key(c.title) = announcement_dedup_key(t.title))) known
        from t left join card c on c.announcement_id = t.aid left join grp g on g.aid = t.aid and g.title = t.title),
      st as (
        select e.*, (select d from today) td,
          case when not e.known then '?'
               when e.linked and e.source = 'LH' and btrim(coalesce(e.status, '')) ~ '마감$' then 'closed'
               when e.w is not null and e.w < (select d from today) then 'closed'
               when not e.linked and e.source = 'LH' and btrim(coalesce(e.status, '')) ~ '마감$' then 'closed'
               when e.s is null or e.e is null then 'unknown'
               when e.s > (select d from today) then 'before'
               when e.e < (select d from today) then 'closed'
               else 'open' end k
        from exp e)
      select json_agg(json_build_object('aid', aid, 'title', title, 'known', known,
        'span', case when s is null and e is null then ''
                     when s is null or e is null or s = e then to_char(coalesce(s, e), 'FMMM/FMDD')
                     else to_char(s, 'FMMM/FMDD') || '~' || to_char(e, 'FMMM/FMDD') end,
        'state', case k when 'open' then case when e = td then '오늘 마감' else '접수 중' end
                        when 'before' then '접수 예정' when 'closed' then '마감' when 'unknown' then '기간 미상' else '?' end)) j
      from st`)
    const expN = new Map((row.j || []).map(x => [x.aid + '\u0000' + x.title, x]))
    const nm = []
    for (const [aid, title, span, state, hmPassed, win2] of notices) {
      const x = expN.get(aid + '\u0000' + title)
      if (!x || !x.known) { nm.push(`${aid}: 「${String(title).slice(0, 30)}」 DB 에서 공고문을 못 찾음`); continue }
      // 🔵 2026-10-22(우편함 「표시층 C 묶음 5」 4 ⓓ · 원칙 33) — 마감 날 원문 끝 시각이 지난 공고문은 화면이 「마감」(배지 data-zf-hm)이다.
      //    끝 시각 읽기(원문 글자 · 경로 표 → 일정 표 · 거름)를 SQL 로 옮기면 사본이 생긴다 — 날짜 축만 DB 로 대조하고, 시각으로 닫힌 것은 DB 가 「오늘 마감」일 때만 받는다.
      // 🔵 2026-10-22(우편함 「표시층 — A(G3): LH 「…마감」 우선을 첫 창에서만」 · 원칙 33) — LH 「…마감」이어도 경로 표 둘째 이후 창 안이면 화면은 날짜로 연다(배지 data-zf-win2).
      //    창 판정(경로 표 창 묶기)은 route_gap · route_cur 가 DB 로 따로 잰다 — 여기서는 DB 「마감」(LH 상태) ↔ 화면 날짜 상태 + 표지만 받는다.
      const st = hmPassed && state === '마감' && x.state === '오늘 마감' ? '오늘 마감' : state
      const lhWin2 = win2 && x.state === '마감' && /^(접수 중|오늘 마감)$/.test(state)
      if (x.span !== span || (x.state !== st && !lhWin2)) nm.push(`${aid}: 「${String(title).slice(0, 30)}」 화면 ${span} ${state}${hmPassed ? '(끝 시각 지남)' : ''}${win2 ? '(둘째 창)' : ''} ↔ DB ${x.span} ${x.state}`)
    }
    extra.notices_mismatch = nm
    add('notices', '공고문 자리 ↔ DB 날짜', nm.length === 0 ? 'pass' : 'fail',
      `${new Set(notices.map(n => n[0])).size}장 · 공고문 ${notices.length}${nm.length ? ` · 어긋남 ${nm.length}: ${nm.slice(0, 3).join(' / ')}` : ''}`,
      '공고문마다 화면 기간·상태 = 링크 표·공고 행 날짜로 따로 계산한 값')
  }
  // ② 390px
  extra.broken_chips = brokenChips; extra.hidden_route_dates = hiddenDates; extra.overflow = overflow
  { const bad = orgCards.filter(([, want, has]) => want !== has).map(([id, want]) => `${id}: ${want ? '표지 없음' : '표지 잘못 붙음'}`)
    extra.org_supply_mismatch = bad
    add('org_supply', '기관공급 「기업이 신청하는 공고」 표지 ↔ 제목 원문 낱말', bad.length === 0 ? 'pass' : 'fail',
      `대상 ${orgCards.filter(c => c[1]).length}장 / 본 카드 ${orgCards.length}장${bad.length ? ` · 어긋남 ${bad.length}: ${bad.slice(0, 3).join(' / ')}` : ''}`,
      '제목에 「기관공급」·「대상기업 모집」 ⇔ 카드 표지(.zf-org-sup) — 2026-10-22') }
  // 🔵 2026-12-02(우편함 「표시층 — 분양주택 칩 오분류 고침」 2 · 원칙 33) — 유형 칩 분류(classifyNoticeType) ↔ 카드 유형 표시(zfTypeLabel) 한 벌인가.
  //    열린 공고마다 칩 갈래의 낱말이 카드 표시 글자에 있어야 한다(분양주택 → 「분양」 · 행복주택 → 「행복」 …) · 기타·토지·상가·표시 빈 행은 보지 않는다.
  //    계기: 「공공분양(신혼희망) - 행복주택(신혼희망)」 카드가 분양주택 칩에 걸림(…21137 · 표시는 「행복주택(신혼희망)」).
  try {
    const tc = await page.evaluate(() => {
      if (typeof classifyNoticeType !== 'function' || typeof zfTypeLabel !== 'function') return { err: '화면 함수 없음' }
      const KW = { '분양주택': /분양/, '행복주택': /행복/, '영구임대': /영구/, '국민임대': /국민/, '공공임대': /공공임대|공공지원|장기전세|50년|10년|5년/, '매입·전세임대': /매입|전세/ }
      const all = (typeof zfNoticeAll !== 'undefined' && zfNoticeAll && zfNoticeAll.length) ? zfNoticeAll : noticeData
      const rows = all.filter(n => !isHiddenAsClosed(n)), bad = []
      rows.forEach(n => {
        const chip = classifyNoticeType(n['공급유형'], n['공고명']), lab = zfTypeLabel(n['source'], n['공급유형'], n['공고명'])
        if (KW[chip] && lab && !KW[chip].test(lab)) bad.push(`${n['announcement_id']}: 칩 ${chip} ↔ 표시 ${lab}`)
      })
      return { n: rows.length, bad }
    })
    if (tc.err) add('type_chip', '유형 칩 ↔ 카드 유형 표시', 'fail', tc.err, '화면 함수가 있어야 잰다')
    else add('type_chip', '유형 칩 ↔ 카드 유형 표시', tc.bad.length === 0 ? 'pass' : 'fail',
      `열린 ${tc.n}장${tc.bad.length ? ` · 어긋남 ${tc.bad.length}: ${tc.bad.slice(0, 3).join(' / ')}` : ' · 어긋남 0'}`,
      '열린 공고마다 칩 갈래 낱말 ⊂ 카드 유형 표시(기타·표시 없음 제외) — 2026-12-02')
  } catch (e) { add('type_chip', '유형 칩 ↔ 카드 유형 표시', 'fail', '못 잼: ' + String(e).slice(0, 120), '열린 공고마다 칩 갈래 낱말 ⊂ 카드 유형 표시') }
  add('chips', '깨진 칩(높이 > 30px 또는 줄바꿈 조각 2개 이상)', brokenChips.length === 0 ? 'pass' : 'fail', brokenChips.length ? `${brokenChips.length}: ${brokenChips.slice(0, 3).join(' / ')}` : 0, '0(표시층 B 뒤 0)')
  add('route_date', '접힌 경로 줄 첫 날짜가 보이는가', hiddenDates.length === 0 ? 'pass' : 'fail', hiddenDates.length ? `${hiddenDates.length}: ${hiddenDates.slice(0, 3).join(' / ')}` : 0, '가려진 첫 날짜 0')
  add('overflow', '가로 넘침(390px)', overflow.length === 0 ? 'pass' : 'fail', overflow.length ? overflow.join(' / ') : 0, 'scrollWidth ≤ 390')
  add('when_order', '겉 언제 줄 — 접수일 ≤ 마감일(열린 카드 전 쪽)', whenBad.length === 0 ? 'pass' : 'fail', `언제 줄 ${whenSeen} · 접수 > 마감 ${whenBad.length}${whenBad.length ? ': ' + whenBad.slice(0, 5).join(' / ') : ''}`, '0 — 날짜 벌이 여럿인 카드는 접수 = 아직 안 끝난 벌 중 가장 이른 시작 · 마감 = 마지막 벌 끝(2026-11-17 …21044)')
  add('date_form', '날짜 꼴 — 연도·월이 붙은 「YYYYMM-DD」 글자 0(카드 전 쪽)', ymdBad.length === 0 ? 'pass' : 'fail', `${ymdBad.length}${ymdBad.length ? ': ' + ymdBad.slice(0, 5).join(' / ') : ''}`, '0 — 다음 해 날짜는 「27-04-30」 꼴(2026-11-17 GH_850)')
  add('grey_open', '회색(흐림) 카드 중 숨기기 술어로는 열린 카드 — 회색 = isHiddenAsClosed', greyOpen.length === 0 ? 'pass' : 'fail', `회색 ${greySeen} · 열린데 회색 ${greyOpen.length}${greyOpen.length ? ': ' + greyOpen.slice(0, 5).join(' / ') : ''}`, '0(목록에 보이는 카드 전 쪽 · 2026-10-19 순위별 접수 창 사이 3장)')
  // ④ 보이는 글자에 옛 서비스명 0(2026-10-06 · 우편함 「코드 — Z-1 …」 PR-A A4 · 이름 규칙 — 사용자에게 보이는 곳 = 「꼭집」).
  //    body.innerText(화면에 그려진 글자만 · 숨은 요소·주석·콘솔 제외) 안의 「ZipFit」(대소문자 그대로)을 센다 — 지금 열린 쪽 기준.
  //    SIMULATE=zipfit 이면 보이는 글자 하나를 넣고 센다(알림 경로 시험 — 실패해야 맞다).
  if (process.env.SIMULATE === 'zipfit') await page.evaluate(() => { const p = document.createElement('p'); p.textContent = 'ZipFit(시험)'; document.body.prepend(p) })
  const oldName = await page.evaluate(() => (document.body.innerText.match(/ZipFit/g) || []).length)
  add('old_name', '보이는 글자에 「ZipFit」', oldName === 0 ? 'pass' : 'fail', oldName, '0(body.innerText · 대소문자 그대로 — 이름 규칙: 보이는 곳은 「꼭집」)')
  // ④-1 전광판 두 반쪽(2026-10-19 · 우편함 「표시층 — 순위별 접수 창 카드의 기본 노출」 덧 · 덧 셋 ③) — 띠는 같은 항목 두 벌(.zf3-half)을 -50% 흘려 끝 뒤에 앞을 잇는다.
  //    둘째 반쪽이 숨거나 너비가 다르면 한 바퀴 도중 처음으로 되감긴다(#451 카드용 .zf3-dup 숨김이 그랬다 · PR #659). 흐르는 모드(.zf3-run)일 때만 잰다 · 안 멈춤.
  //    SIMULATE=mq_half 이면 둘째 반쪽을 숨기고 잰다(실패해야 맞다).
  {
    // 🔵 2026-11-18(우편함 「코드·운영 — 7장 …」 2) — 공고 탭(첫 화면)은 전광판을 뺐다(디자인 2차 1단계 · display:none) → 지금 탭에서 안 보이면
    //    추천 탭(goMain(1) · 전광판이 그대로 흐르는 탭)으로 잠깐 옮겨 재고 원래 탭으로 돌려놓는다(뒤 점검이 보던 탭 그대로). 그래도 안 보이면 건너뛴다.
    const boardHidden = () => page.evaluate(() => { const bd = document.getElementById('zf3Board'); return !!bd && getComputedStyle(bd).display === 'none' })
    let mqTab = null, mqBack = null
    if (await boardHidden()) {
      mqBack = await page.evaluate(() => [1, 2, 3, 4, 5].find(i => !document.getElementById('main' + i)?.classList.contains('hidden')) ?? null)
      await page.evaluate(() => goMain(1)); mqTab = '추천 탭'
      // 탭을 옮긴 뒤 전광판이 보이기까지 몇 초 걸린다(배포본 실측 2초 none · 5초 block) — 보일 때까지 최대 10초 기다린다(안 보이면 아래에서 건너뜀).
      await page.waitForFunction(() => { const bd = document.getElementById('zf3Board'); return !!bd && getComputedStyle(bd).display !== 'none' }, null, { timeout: 10000 }).catch(() => {})
      await page.waitForTimeout(500)
    }
    const mq = await page.evaluate(sim => {
      const bd = document.getElementById('zf3Board')
      if (bd && getComputedStyle(bd).display === 'none') return { skip: '이 탭에서도 전광판 없음(추천 탭으로 옮겨도 숨김)' }
      const tr = document.querySelector('#zf3Board .zf3-run .zf3-track')
      if (!tr) return { skip: (document.querySelector('#zf3Board .zf3-mq') || {}).className || '전광판 없음' }
      const hs = [...tr.querySelectorAll(':scope > .zf3-half')]
      if (sim && hs[1]) hs[1].style.display = 'none'
      const w = hs.map(h => Math.round(h.getBoundingClientRect().width * 10) / 10)
      const shown = hs.map(h => getComputedStyle(h).display !== 'none' && h.getBoundingClientRect().width > 0)
      const trw = Math.round(tr.getBoundingClientRect().width * 10) / 10
      if (sim && hs[1]) hs[1].style.display = ''
      return { n: hs.length, w, shown, trw }
    }, process.env.SIMULATE === 'mq_half')
    if (mqBack) { await page.evaluate(n => goMain(n), mqBack); await page.waitForTimeout(500) }
    const at = mqTab ? ` · ${mqTab}에서 잼` : ''
    if (mq.skip) add('mq_half', '전광판 두 반쪽 너비 같음 · 둘 다 보임', 'skip', `흐르지 않는 모드(${String(mq.skip).slice(0, 60)})${at}`, '흐르는 모드에서만 잰다')
    else {
      const ok = mq.n === 2 && mq.shown.every(Boolean) && Math.abs(mq.w[0] - mq.w[1]) <= 1 && Math.abs(mq.trw - mq.w[0] - mq.w[1]) <= 1
      add('mq_half', '전광판 두 반쪽 너비 같음 · 둘 다 보임', ok ? 'pass' : 'fail', `반쪽 ${mq.n} · 너비 ${mq.w.join(' / ')} · 보임 ${mq.shown.map(x => x ? 'O' : 'X').join('')} · 띠 ${mq.trw}${at}`,
        '반쪽 2 · 둘 다 보임 · 너비 차 ≤ 1px · 띠 = 두 반쪽 합(다르면 한 바퀴 도중 되감김 — PR #659)')
    }
  }
  // ⑨-2 깨진 객체 글자(2026-10-08 · 우편함 「표시층 긴급 2」 1) — 부산문현2 …20806 상세 자격 절에 「공급대상 | 갈래 | [object Object]」가 나갔다.
  //    ⓐ 지금 보이는 글자(body.innerText) ⓑ 자격 행 verification_requirements 전부(anon REST)를 화면과 같은 함수(zfEligVrEntries ·
  //    prettifyEligKey · renderEligValue)로 그린 글자 — 카드 상세를 펼치지 않아도 상세 자격 절의 글자를 잰다. 둘 다 0이어야 통과.
  //    SIMULATE=objobj 이면 보이는 자리에 그 글자를 넣고 잰다(실패해야 맞다).
  if (process.env.SIMULATE === 'objobj') await page.evaluate(() => { const p = document.createElement('p'); p.textContent = '[object Object]'; document.body.prepend(p) })
  const objVisible = await page.evaluate(() => (document.body.innerText.match(/\[object Object\]/g) || []).length)
  const objRender = await page.evaluate(async () => {
    if (typeof zfEligVrEntries !== 'function' || typeof renderEligValue !== 'function') return { err: '화면 함수 없음' }
    // 🔵 2026-11-23(우편함 「표시층 — 기술 판 …」 1) — 쪽 나눔(1000행씩 id 차례 · 짧은 쪽이면 끝). 종전 limit=10000 은 max_rows(2000)에서 잘렸다(11-22 셈 1,241행).
    //    화면 헬퍼(zfGetAll)와 같은 꼴을 여기 둔다 — 배포본에 그 함수가 없던 날(옛 판)도 이 점검이 돌게.
    const rows = [], bad = []
    for (let off = 0; ; off += 1000) {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/eligibility_criteria?select=id,announcement_id,verification_requirements&verification_requirements=not.is.null&order=id&limit=1000&offset=${off}`,
        { headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` } })
      if (!r.ok) return { err: `REST ${r.status}` }
      const j = await r.json()
      if (!Array.isArray(j)) return { err: 'REST 응답 꼴' }
      rows.push(...j)
      if (j.length < 1000) break
    }
    for (const x of rows) {
      const d = document.createElement('div')
      d.innerHTML = zfEligVrEntries(x.verification_requirements).map(([k, v]) => `<span>${prettifyEligKey(k)}</span>${renderEligValue(v)}`).join('')
      if (/\[object Object\]/.test(d.textContent)) bad.push(x.announcement_id || x.id)
    }
    return { n: rows.length, bad }
  })
  {
    const bad = objRender.bad || []
    const ok = objVisible === 0 && !objRender.err && bad.length === 0
    add('obj_text', '보이는 글자·자격 행 렌더 속 「[object Object]」', ok ? 'pass' : 'fail',
      objRender.err ? `보이는 ${objVisible} · 자격 행 렌더 못 잼(${objRender.err})` : `보이는 ${objVisible} · 자격 행 ${objRender.n}개 중 ${bad.length}${bad.length ? ': ' + [...new Set(bad)].slice(0, 5).join(', ') : ''}`,
      '0 — body.innerText · 자격 행 verification_requirements 전부를 화면 함수로 그린 글자')
  }
  // ④-3 원문 표 칸이 제목만 있고 비었나(2026-12-29 · 우편함 「1229 코드·운영」 일 2) — 정책 안내·제출서류의 원문 칸은 둘 다 zfPolRawHtml 한 함수가 그린다.
  //    계기: 그 안에서 부르는 zfPolTableHtml 이 같은 이름의 다른 함수에 덮여 표가 있는 칸이 13일 동안 비었는데(#1620 → #1716) 카드 겉만 보는 점검은 못 봤다.
  //    표 격자(table_cells)가 있는 정책 행 전부를 화면과 같은 함수로 그려, 원문 글이 있는데 그린 글자가 0 인 행을 센다. 카드를 펼치지 않는다.
  //    늘어나는 것(2026-12-29 실측): anon REST 1번(795행 · 풀린 크기 2.5MB · 1.4초) + 그리기 0.1초. SIMULATE=pol_blank 이면 표 그리는 함수를 빈 글로 바꿔 잰다(실패해야 맞다).
  {
    let r
    try {
      r = await withTimeout(page.evaluate(async sim => {
        if (typeof zfPolRawHtml !== 'function') return { err: '화면 함수 없음' }
        const rows = [], bad = []
        for (let off = 0; ; off += 1000) {
          const res = await fetch(`${SUPABASE_URL}/rest/v1/announcement_policies?select=id,announcement_id,category,content_raw,table_cells&table_cells=not.is.null&order=id&limit=1000&offset=${off}`,
            { headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` } })
          if (!res.ok) return { err: `REST ${res.status}` }
          const j = await res.json()
          if (!Array.isArray(j)) return { err: 'REST 응답 꼴' }
          rows.push(...j)
          if (j.length < 1000) break
        }
        const keep = window.zfPolTableHtml
        if (sim) window.zfPolTableHtml = () => ''
        try {
          for (const x of rows) {
            if (!String(x.content_raw || '').trim()) continue
            const d = document.createElement('div')
            d.innerHTML = zfPolRawHtml(x)
            if (!d.textContent.trim()) bad.push({ aid: x.announcement_id, doc: /서류/.test(x.category || '') })
          }
        } finally { window.zfPolTableHtml = keep }
        return { n: rows.length, bad }
      }, process.env.SIMULATE === 'pol_blank'), 60000, '원문 표 칸 그리기')
    } catch (e) { r = { err: String(e.message || e).slice(0, 120) } }
    const bad = r.bad || []
    // 못 재면(REST 실패·시한) ⚠️ — 빈칸을 본 것이 아니다. 0행이면 잰 것이 없으므로 통과로 세지 않는다.
    add('pol_blank', '정책 안내·제출서류 원문 표 칸 — 제목만 있고 비었나', r.err || !r.n ? 'warn' : bad.length ? 'fail' : 'pass',
      r.err ? `못 잼(${r.err})` : !r.n ? '표가 있는 정책 행 0 — 잰 것 없음'
        : `표 ${r.n}칸 중 빈칸 ${bad.length}${bad.length ? `(제출서류 ${bad.filter(b => b.doc).length}): ${[...new Set(bad.map(b => b.aid))].slice(0, 5).join(', ')}` : ''}`,
      '0 — 표 격자가 있는 정책 행 전부를 화면 함수(zfPolRawHtml)로 그린 글자 · 못 재면 경고만')
  }
  // ⑤ 고정 글자 속 지난 날짜(2026-10-07 · 우편함 「코드 — Z-2 …」 ③ 6 · 첫 화면 히어로에 석 달 지난 「경기북부 2차 공고 · 신청기간 6.30~7.2」가 하드코딩된 채 보였다).
  //    히어로·메인 탭·푸터(데이터가 아니라 손으로 적는 글자)의 줄마다 날짜를 찾아 가장 늦은 날짜가 오늘(KST)보다 과거면 실패.
  //    날짜 꼴: 2026-07-02 · 2026.7.2 · 7월 2일 · 6.30 · 7/2(연도가 없으면 그 줄의 「YYYY년」 · 없으면 올해). 카드 안 날짜는 보지 않는다(마감 공고는 과거가 정상).
  //    SIMULATE=stale_date 이면 옛 배지 글자를 히어로에 넣고 잰다(실패해야 맞다).
  if (process.env.SIMULATE === 'stale_date') await page.evaluate(() => { const h = document.querySelector('.zf3-top') || document.body; const b = document.createElement('span'); b.className = 'badge'; b.textContent = '📢 2026년 경기북부 2차 공고 · 신청기간 6.30~7.2'; h.appendChild(b) })
  const staleDates = await page.evaluate(STALE_DATE_FN)
  extra.stale_dates = staleDates
  add('stale_date', '고정 글자(앱 머리·메인 탭·푸터) 속 지난 날짜', staleDates.length === 0 ? 'pass' : 'fail', staleDates.length ? `${staleDates.length}: ${staleDates.slice(0, 3).join(' / ')}` : 0, '0 — 줄마다 가장 늦은 날짜 ≥ 오늘(KST)')
  await page.screenshot({ path: 'health-screen.png' })
  // ⑥ 매칭 2단계 — 공급 대상이 달라 뺀 공고(2026-10-08 · 우편함 「표시층 — 추천 매칭 2단계」 · 원칙 33).
  //    시험 사용자 (가)(미혼 · 자녀 0 · 1인 · 1996년생 · 소득 250 · 자산 9,000 · 무주택 · 청약통장)로 진단 → 매칭을 돌리고
  //    ⓐ 뺀 공고마다 DB 에서 **따로** 같은 판정을 SQL 로 계산한다 — 카드 자신의 자격 행이 모두 공급대상 키(객체)를 갖고
  //       모든 행의 모든 갈래가 이 입력으로 「아님」이어야 한다(확인필요 갈래 · 모르는 대상은 아님이 아니다). 하나라도 어긋나면 실패 = 근거 없이 뺐다.
  //       🔵 2026-10-13(PR #491 뒤 · 이슈 #493) — 카드 ID에 키 행이 없으면 화면처럼 같은 그룹 키(announcement_dedup_key = 화면 zfDedupKey) 형제 중
  //       키 행을 가진 ID 가장 큰 공고 하나의 행으로 잰다(정정 카드 …20876 ← …20840).
  //    ⓑ 매칭 표시 문구는 아홉 갈래(맞음 · 이름 없는 맞음 · 확인필요 · 이름 없는 확인필요 · 확인필요-only 원문 대상 · 유형 기준 없음 · 소득 관문 · 대상 표지 없음 · 👥 상자 제목) 중 하나여야 하고, 상자 수 = 뺀 공고 수(2026-10-15 이름 없는 두 갈래 더함 · 2026-10-16 소득 관문 「대상 조건은 맞지만 …」 더함).
  //    SIMULATE=target_out 이면 키 없는 남은 카드 하나를 뺀 목록에 끼워 넣는다(실패해야 맞다).
  const tgt = await page.evaluate(async sim => {
    if (typeof diagnose !== 'function' || typeof matchHouses !== 'function') return { err: '화면 함수 없음' }
    goMain(1)
    const u = { marital: 'single', children: '0', members: '1', income: '250', assets: '9000', owned: 'no', hasSavings: 'yes', birthYear: '1996' }
    for (const [k, v] of Object.entries(u)) { const el = document.getElementById(k); if (el) el.value = v }
    await diagnose(); await matchHouses()
    if (typeof lastTargetOut === 'undefined') return { err: 'lastTargetOut 없음' }
    if (sim) { const r = lastFiltered.find(x => !x._zfTarget); if (r) lastTargetOut.push({ id: r.announcement_id, title: r.title, v: { names: ['시험'] } }) }
    visibleCount = lastFiltered.length; renderMatchResults(lastFiltered)   // 문구는 결과 전부를 펼쳐 잰다(처음 5장만 그리면 줄이 비기도 한다)
    const root = document.getElementById('match-result')
    const lines = [...root.querySelectorAll('.zf-target-ok, .zf-check-note')].map(e => e.textContent.replace(/\s+/g, ' ').trim())
    const box = root.querySelector('details.zf-target-out > summary')
    return { out: lastTargetOut.map(x => String(x.id)), lines, box: box ? box.textContent.replace(/\s+/g, ' ').trim() : null, year: new Date().getFullYear() }
  }, process.env.SIMULATE === 'target_out')
  {
    const PH = [
      /^👥 .+ 대상 모집 — 입력하신 정보로는 대상 조건에 맞아요$/,
      /^👥 입력하신 정보로는 대상 조건에 맞아요$/,   // 대상 이름 없는 갈래만으로 맞음(2026-10-15 · 이름을 짓지 않는다)
      /^📄 대상 조건이 있는 공고예요( \(.+\))? — 신청할 수 있는지 공고문에서 확인해 주세요$/,
      /^📄 이 공고는 .+ 대상 모집이에요( \(.+\))? — 신청할 수 있는지 공고문에서 확인해 주세요$/,
      /^📄 이 공고의 모집 대상은 「.+」이에요( \(.+\))? — 신청할 수 있는지 공고문에서 확인해 주세요$/,
      /^📄 자격 진단에 이 유형\(.+\) 기준이 없어요 — 신청할 수 있는지 공고문에서 확인해 주세요$/,
      /^📄 (.+ )?대상 조건은 맞지만 .+ — 신청할 수 있는지 공고문에서 확인해 주세요$/,   // 대상은 맞는데 소득을 못 봤거나 넘음(2026-10-16 · N12 ✓ 소득 관문)
      /^📄 이 공고는 꼭집이 대상 조건을 아직 확인하지 못했어요 — 신청할 수 있는지 공고문에서 확인해 주세요$/,   // 대상 표지 없는 카드(2026-12-09 · 작은 고침 둘째 판 ② · zfTargetNoneHtml)
      /^📄 자격 진단에 이 유형\(.+\) 기준이 없고, 대상 조건도 꼭집이 아직 확인하지 못했어요 — 신청할 수 있는지 공고문에서 확인해 주세요$/,   // 유형 기준 없음 + 대상 표지 없음 한 줄(2026-12-09 · 셋째 판 ② · 누구나 줄 .zf13-anyc 는 .zf-check-note 가 아니라 이 표 밖)
    ]
    let ok = !tgt.err, value = '', bad = []
    if (!tgt.err) {
      const unknown = tgt.lines.filter(l => !PH.some(re => re.test(l)))
      const boxOk = tgt.out.length === 0 ? tgt.box === null : tgt.box === `👥 공급 대상이 달라 뺀 공고 ${tgt.out.length}`
      if (tgt.out.length) {
        const ids = tgt.out.map(i => `'${i.replace(/'/g, "''")}'`).join(',')
        const by = 1996, y = tgt.year
        const rows = await sqlRead(`
          with ids(aid) as (select unnest(array[${ids}]::text[])),
          kid as (select distinct e.announcement_id aid, public.announcement_dedup_key(a.title) k
                    from public.eligibility_criteria e join public.announcements a on a.announcement_id = e.announcement_id
                   where jsonb_typeof(e.verification_requirements->'공급대상') = 'object'),
          src as (select i.aid, coalesce(
                    (select k.aid from kid k where k.aid = i.aid limit 1),
                    (select max(k.aid) from kid k where k.k in (select public.announcement_dedup_key(c.title) from public.announcements c where c.announcement_id = i.aid))) sid
                  from ids i),
          r as (select s.aid, e.id, e.verification_requirements->'공급대상' g
                  from src s left join public.eligibility_criteria e on e.announcement_id = s.sid),
          b as (select r.aid, r.id, x.b from r left join lateral jsonb_array_elements(
                  case when jsonb_typeof(r.g) = 'object' and jsonb_typeof(r.g->'갈래') = 'array' then r.g->'갈래' else '[]'::jsonb end) x(b) on true),
          -- 🔵 2026-10-15(우편함 「코드 — 공급대상 갈래 「no 먼저」 …」 · 이슈 #527) — 화면 규칙을 따로 옮긴다:
          --    ① 나이·자녀 수 축(다자녀 · 고령자 · 청년 대상)이 no면 확인필요가 있어도 no(no 먼저 · ZF_TARGET_NO_FIRST)
          --    ② 신혼·신생아 대상은 확인필요 없는 갈래, 또는 새 키(혼인 · 계층_중_하나 · 가구원수_최대) 갈래에서만 no(새 키 갈래는 대상 축을 확인필요와 따로 본다)
          --    ①' 다자녀 확인필요 「태아」만 ∧ 자녀 ≥ 최소면 화면은 ok(2026-10-19 덧) — 시험 사용자 자녀 0 이라 이 사본에 닿는 일 없음(옮길 줄 0)
          --    ②' 한부모 대상은 확인필요가 있어도 no — 시험 사용자는 「결혼한 적 없음」 · 특수 계층 안 고름(화면 ZF_TARGET_SP_NO_FIRST · 2026-10-19)
          --    ②'' 신혼·신생아 대상도 확인필요가 있어도 결혼한 적 없음은 no(화면 zfTargetNewlywed · 설계서 ㉯ · 2026-10-20) — 시험 사용자는 미혼이라 ② 의 「확인필요 없는 갈래만」 조건이 빠진다
          --    ③ 새 키 혼인 「혼인 중」은 시험 사용자(미혼)에게 no · 계층·가구원수는 시험 사용자가 고르지·만지지 않아 모름(no 아님)
          --    ④ 모르는 조건 키가 있으면 그 갈래는 check(no 아님).
          bk as (select aid, id, b,
                  (b is not null and jsonb_typeof(b->'조건') = 'object' and (b->'조건') ?| array['혼인','계층_중_하나','가구원수_최대']) as has_new,
                  (b is not null and jsonb_typeof(b->'조건') = 'object' and exists (select 1 from jsonb_object_keys(b->'조건') k
                     where k not in ('나이_최소','나이_최대','미성년자녀_최소','혼인','계층_중_하나','가구원수_최대'))) as unk
                from b),
          bs as (select aid, id, b,
                  (b is not null and not unk and (
                    (b->>'대상' = '다자녀' and coalesce((b->'조건'->>'미성년자녀_최소')::int, 0) > 0
                      and not (coalesce(b->>'확인필요', '') like '%태아%' and (b->'조건'->>'미성년자녀_최소')::int = 1))   -- 시험 사용자 자녀 0 = 최소−1 이고 확인필요에 태아면 check(화면 2026-10-19)
                    or (b->>'대상' = '신혼·신생아')   -- ②'' S1 PR-1(설계서 ㉯ · 2026-10-20): 확인필요가 있어도 결혼한 적 없음은 no(화면 zfTargetNewlywed) — 시험 사용자는 미혼
                    or (b->>'대상' = '한부모')
                    or (b->>'대상' in ('고령자', '청년') and ((b->'조건') ? '나이_최소' or (b->'조건') ? '나이_최대')
                        and (${y} - ${by} < coalesce((b->'조건'->>'나이_최소')::int, -999) or ${y} - ${by} - 1 > coalesce((b->'조건'->>'나이_최대')::int, 999)))
                    or (has_new and b->'조건'->>'혼인' = '혼인 중')
                  )) as no
                from bk),
          rs as (select aid, id, count(b) nb, bool_and(no) all_no from bs group by aid, id)
          select i.aid,
                 (select count(*) from r where r.aid = i.aid and r.id is not null) n_rows,
                 (select count(*) from r where r.aid = i.aid and jsonb_typeof(r.g) = 'object') n_key,
                 (select count(*) from rs where rs.aid = i.aid and rs.id is not null and rs.nb > 0 and rs.all_no) n_no
          from ids i`)
        bad = rows.filter(x => !(Number(x.n_rows) > 0 && Number(x.n_rows) === Number(x.n_key) && Number(x.n_key) === Number(x.n_no))).map(x => x.aid)
      }
      ok = bad.length === 0 && unknown.length === 0 && boxOk
      value = `뺀 ${tgt.out.length} · 근거 없음 ${bad.length}${bad.length ? ': ' + bad.slice(0, 5).join(', ') : ''} · 문구 ${tgt.lines.length}줄 중 모르는 갈래 ${unknown.length}${unknown.length ? ': ' + unknown.slice(0, 2).join(' / ') : ''} · 상자 ${boxOk ? '맞음' : '어긋남(' + (tgt.box || '없음') + ')'}`
      extra.target_out = { out: tgt.out, bad, unknown }
    } else value = `못 잼(${tgt.err})`
    add('target_out', '매칭 2단계 — 공급 대상이 달라 뺀 공고 근거 · 표시 문구 갈래', ok ? 'pass' : 'fail', value,
      '시험 사용자 (가) — 뺀 공고 전부 DB 로 따로 계산한 「모든 행 키 · 모든 갈래 아님」(카드 ID에 키 행이 없으면 같은 그룹 키 형제) · 문구 여덟 갈래 · 상자 수 = 뺀 수')
  }
  // ⑥-2 공급대상 갈래 판정 표본(2026-10-15 · 우편함 「코드 — 공급대상 갈래 판정(D-2 …)」 · 원칙 33).
  //    키 객체 × 진단 입력 → 기대 ok/no/check 를 코드 밖 표(target-samples.json)에 두고 배포본 zfTargetRowState 로 잰다.
  //    표본: SH_311349 홀몸어르신 꼴 · …19376 청년 전세임대 꼴 · 혼인 · 대상 없는 갈래 · 모르는 조건 키(종전 ok → check) · 옛 키 회귀 ·
  //    카드 표본 verdict_samples(state + 안내 괄호 안 낱말 — 같은 낱말 두 번 0 · 안전망 낱말 · 2026-10-15).
  //    SIMULATE=target_samples 이면 첫 표본의 기대값을 뒤집어 잰다(실패해야 맞다).
  {
    const tsj = JSON.parse(readFileSync(new URL('./target-samples.json', import.meta.url), 'utf8'))
    const samples = tsj.samples, vsamples = tsj.verdict_samples || []
    if (process.env.SIMULATE === 'target_samples' && samples.length) samples[0].expect = samples[0].expect === 'ok' ? 'no' : 'ok'
    const got = await page.evaluate(([ss, vs]) => {
      if (typeof zfTargetRowState !== 'function') return { err: 'zfTargetRowState 없음' }
      const y = new Date().getFullYear()
      // members "diag_untouched" — 진단 칸에 이벤트 없이 2를 넣고(사용자가 안 건드린 기본값과 같은 꼴) 화면 zfTargetDiagFacts 가 내는 값을 쓴다(2026-10-15).
      const diagMembers = () => { const el = document.getElementById('members'); if (el) el.value = '2'; return typeof zfTargetDiagFacts === 'function' ? zfTargetDiagFacts().members : NaN }
      const fx = s => ({ marital: s.facts.marital, children: s.facts.children ?? null, birthYear: y - s.facts.age, classes: new Set(s.facts.classes), classesKnown: !!s.facts.classesKnown,   // 2026-11-18 R3 — 계층 칸 건드림(표본에 없으면 안 건드림 = 모름)
        members: s.facts.members === 'diag_untouched' ? diagMembers() : s.facts.members })
      // 카드 표본(2026-10-15 · 우편함 「코드 — 공급대상 갈래 「no 먼저」 …」) — zfTargetVerdict 의 state 와 checks(안내 괄호 안 낱말 · 순서까지).
      const v = vs.map(s => { const r = zfTargetVerdict(s.rows, fx(s)) || {}
        let note = null
        if (s.note != null && typeof zfTargetNoteHtml === 'function') { const box = document.createElement('div'); box.innerHTML = zfTargetNoteHtml(r.state ? r : null); note = box.textContent.replace(/\s+/g, ' ').trim() }
        return { state: r.state || null, checks: r.checks || [], note } })
      return { list: ss.map(s => zfTargetRowState(s.key, fx(s))), v }
    }, [samples, vsamples])
    const bad = got.err ? [] : samples.map((s, i) => got.list[i] === s.expect ? null : `${s.id}: ${got.list[i]}≠${s.expect}`).filter(Boolean)
      .concat(vsamples.map((s, i) => { const g = got.v[i]; return g.state === s.expect && JSON.stringify(g.checks) === JSON.stringify(s.checks) && (s.note == null || g.note === s.note) ? null : `${s.id}: ${g.state}(${g.checks.join(' · ')})${s.note != null ? `「${g.note}」` : ''}≠${s.expect}(${s.checks.join(' · ')})${s.note != null ? `「${s.note}」` : ''}` }).filter(Boolean))
    const total = samples.length + vsamples.length
    add('target_samples', '매칭 공급대상 갈래 판정 — 표본 키 기대값', !got.err && bad.length === 0 ? 'pass' : 'fail',
      got.err ? `못 잼(${got.err})` : `${total - bad.length}/${total}${bad.length ? ' · ' + bad.slice(0, 3).join(' / ') : ''}`,
      '전부 기대값 — .github/health/target-samples.json(코드 밖 표 · 행 표본 + 카드 표본) · 배포본 zfTargetRowState · zfTargetVerdict')
  }
  // ⑦ 숫자가 말하는 「지금」(2026-10-08 · 우편함 「표시층 — 숫자가 말하는 「지금」」 · 원칙 33).
  //    공고 탭 머리(기본 거름 — 신청할 수 없는 공고 숨기기)와 인사이트 머리의 「지금 열린 공고 M건」이 화면 정의(zfOpenNotices) 한 값과 같은가 ·
  //    「마감 포함 누적 T건(YYYY년 M월부터)」의 T·기간이 DB(get_announcements_deduped 전량 · 가장 이른 공고일)와 같은가.
  //    ⚠️ 「열린 공고」 M 자체는 DB SQL 로 따로 세지 않는다 — 화면 정의가 붙은 공고문 상태·LH 조기 마감·당첨발표일을 함께 보아 SQL 한 벌로 옮기면 사본이 생긴다.
  //    SIMULATE=open_count 이면 공고 탭 머리의 수에 1을 더해 잰다(실패해야 맞다).
  const oc = await page.evaluate(async sim => {
    if (typeof zfOpenNotices !== 'function') return { err: 'zfOpenNotices 없음' }
    goMain(2)
    activeNoticeRegion = null; activeNoticeType = null; activeNoticeStatus = null; activeNoticeTarget = null
    const q = document.getElementById('noticeSearchInput'); if (q) q.value = ''
    const chk = document.getElementById('hideClosedChk'); if (chk) chk.checked = true
    applyNoticeFiltersAndRender()
    const M = zfOpenNotices(noticeData).length, T = noticeData.length, since = zfCumulativeSince(noticeData)
    // 🔵 2026-10-09(고지 회차 1 · 5) — 머리의 접수 중 · 예정 · 미상을 화면 술어(applyWindowState)로 따로 센다(zfOpenBreakdown 을 부르지 않는다 — 같은 함수로 재면 대조가 아니다).
    let A = 0, B = 0, K = 0
    zfOpenNotices(noticeData).forEach(r => { const s = applyWindowState(r); if (s === 'open') A++; else if (s === 'before') B++; else K++ })
    // 🔵 새 화면 전환(우편함 「표시층 — 런칭 전 남은 화면 일」 1 · 원칙 33) — 공고 탭 머리는 d3 머리 두 줄이다:
    //    「열린 공고 M건」(.zf3-lh) + 「접수 중 a · 예정 b[ · 미상 k]」(.zf3-lsub). 종전 「✅ 지금 열린 공고 M건(…)」 상자는 걷혔다.
    //    🔵 2026-10-13(우편함 「표시층 — 공고 탭 다듬기」 2) — 둘째 줄 끝의 정렬 글자는 걷고 정렬은 「필터」 옆 선택 칸(.zf3-ctl)으로 나갔다.
    //    판정은 startsWith 라 그대로 맞는다(정렬 글자는 판정에 쓰지 않았다).
    const lh = ((document.querySelector('#zf3NoticeHead .zf3-lh') || {}).innerText || '').trim()
    const lsub = ((document.querySelector('#zf3NoticeHead .zf3-lsub') || {}).innerText || '').replace(/\s+/g, ' ').trim()
    let tab = lh + ' | ' + lsub
    if (sim) tab = tab.replace(/(\d[\d,]*)건/, (m, d) => (Number(d.replace(/,/g, '')) + 1).toLocaleString() + '건')
    goMain(3)
    insightLoaded = false
    await loadInsightData()
    const insLines = ((document.querySelector('#insightContent') || {}).innerText || '').split('\n').map(l => l.trim())
    const ins = insLines.find(l => l.includes('지금 열린 공고')) || ''
    // 인사이트 「접수 중」 LED 숫자(d3 · .zf3-kpi 첫 칸)
    const kEl = document.querySelector('#insightContent .zf3-kpi .zf3-kc b')
    const kpi = kEl ? Number(kEl.textContent.replace(/[^\d]/g, '')) : NaN
    goMain(2)
    // 🔵 2026-11-12 — 화면이 받은 목록의 가장 늦은 created_at(DB 누적을 그 시점까지로 세어 수집 시차 거짓 실패를 없앤다)
    const maxCreated = noticeData.reduce((m, r) => (r.created_at && r.created_at > m ? r.created_at : m), '')
    return { M, T, since, A, B, K, kpi, tab: tab.trim(), ins: ins.trim(), maxCreated }
  }, process.env.SIMULATE === 'open_count')
  {
    let ok = false, value
    if (!oc.err) {
      // 🔵 2026-11-12(우편함 「코드·운영 — 단지 키 3차 + …」 5 · #994 ⑦) — 화면이 목록을 받은 뒤 수집이 새 공고를 넣으면 DB 누적이 하나 커져 거짓 실패였다.
      //    DB 누적은 화면이 받은 목록의 가장 늦은 created_at 이하인 행만 센다(그 뒤 들어온 공고는 화면이 아직 모르는 것). 값을 못 받으면 종전대로 전량.
      const cut = /^\d{4}-\d{2}-\d{2}T/.test(oc.maxCreated || '') ? `where created_at <= '${oc.maxCreated.replace(/'/g, '')}'::timestamptz` : ''
      const [db] = await sqlRead(`select count(*)::int as t, to_char(min(announcement_date), 'YYYY"년 "FMMM"월부터"') as since from get_announcements_deduped() ${cut}`)
      const want = `지금 열린 공고 ${oc.M.toLocaleString('ko-KR')}건`
      const fmt = n => n.toLocaleString('ko-KR')
      const wantTab = `열린 공고 ${fmt(oc.M)}건 | 접수 중 ${fmt(oc.A)} · 예정 ${fmt(oc.B)}${oc.K ? ` · 미상 ${fmt(oc.K)}` : ''}`
      const tabOk = oc.tab.startsWith(wantTab)
      const insOk = oc.ins.startsWith(want + ' · 마감 포함 누적 ' + oc.T.toLocaleString('ko-KR') + '건(' + oc.since + ')')
      const kpiOk = oc.kpi === oc.A   // 공고 탭 「접수 중 a」 = 인사이트 「🟢 접수중」 KPI
      const sumOk = oc.A + oc.B + oc.K === oc.M
      const dbOk = db.t === oc.T && db.since === oc.since
      ok = tabOk && insOk && kpiOk && sumOk && dbOk && oc.M > 0 && oc.M <= oc.T
      value = `열린 ${oc.M}(접수 중 ${oc.A} · 예정 ${oc.B} · 미상 ${oc.K})${sumOk ? '' : ' ✗합'} · 인사이트 「접수 중」 KPI ${oc.kpi}${kpiOk ? '' : ' ✗'} · 누적 ${oc.T}(${oc.since}) · 공고 탭 「${oc.tab}」${tabOk ? '' : ' ✗'} · 인사이트 「${oc.ins.slice(0, 60)}」${insOk ? '' : ' ✗'} · DB 누적 ${db.t}(${db.since})${dbOk ? '' : ' ✗'}`
      extra.open_count = { ...oc, db }
    } else value = `못 잼(${oc.err})`
    add('open_count', '숫자가 말하는 「지금」 — 열린 공고 수 한 정의 · 누적 표기', ok ? 'pass' : 'fail', value,
      '공고 탭 기본 머리 = 「열린 공고 M건」 + 「접수 중 a · 예정 b[ · 미상 k]」 · a+b+k = M · a = 인사이트 「접수 중」 KPI · 인사이트 머리 「지금 열린 공고 M건」 · M = zfOpenNotices(noticeData) · 누적 T·기간 = DB')
  }
  // ⑦-0′ 같은 수 두 곳(2026-11-19 · 우편함 「코드·운영 — 18장」 3 · 순위표 16위 · 10-20 다운님 실사용 「3일 안 마감 14 ↔ 13」) — ⚠️·ℹ️만(실패 0).
  //    기본 거름(조건 0 · 숨기기 켬)의 공고 탭 머리 칩과 인사이트가 같은 공고를 세는 자리를 화면 글자로 맞댄다(화면 함수를 다시 부르지 않는다 — 보이는 숫자끼리):
  //    ⓐ 칩 「3일 안 마감」 = 숫자판 「3일 안 마감」 = 「앞으로 14일 마감」 막대 오늘~3일 뒤 네 칸 합(index.html 주석이 같다고 밝힌 셋) — 어긋나면 ⚠️
  //    ⓑ 칩 「새 공고 · 3일」 = 숫자판 「새 공고 · 3일」 — 어긋나면 ⚠️
  //    ⓒ 칩 「오늘 마감」 ↔ 막대 오늘 칸 — 술어가 다르다(칩 = 접수 중 ∧ 이번 차수 마감 오늘 · 막대 = 마감일 오늘) · 차이는 ℹ️ 로 적기만.
  //    SIMULATE=same_count 면 칩 「3일 안 마감」 숫자에 1을 더해 잰다(⚠️ 가 떠야 맞다).
  {
    const sc = await page.evaluate(async sim => {
      if (typeof goMain !== 'function' || typeof loadInsightData !== 'function') return { err: '화면 함수 없음' }
      goMain(2)
      activeNoticeRegion = null; activeNoticeType = null; activeNoticeStatus = null; activeNoticeTarget = null
      const q = document.getElementById('noticeSearchInput'); if (q) q.value = ''
      const chk = document.getElementById('hideClosedChk'); if (chk) chk.checked = true
      applyNoticeFiltersAndRender()
      const num = t => { const m = String(t || '').replace(/,/g, '').match(/\d+/); return m ? Number(m[0]) : null }
      const chips = {}
      document.querySelectorAll('#zf3NoticeHead .zf3-stats .zf3-stat').forEach(b => { const n = num((b.querySelector('b') || {}).textContent); const bt = ((b.querySelector('b') || {}).textContent || ''); const l = b.textContent.trim().slice(bt.trim().length).trim(); chips[l] = n })
      if (sim && chips['3일 안 마감'] != null) chips['3일 안 마감']++
      goMain(3)
      insightLoaded = false
      await loadInsightData()
      const kpi = {}
      document.querySelectorAll('#insightContent .zf3-kpi .zf3-kc').forEach(k => { kpi[(k.querySelector('span') || {}).textContent?.trim()] = num((k.querySelector('b') || {}).textContent) })
      const bars = [...document.querySelectorAll('#insightContent .zf3-tl .zf3-tc')].map(c => ({ n: num((c.querySelector('.n') || {}).textContent) || 0, hot: c.classList.contains('hot') }))
      goMain(2)
      return { chips, kpi, bars }
    }, process.env.SIMULATE === 'same_count')
    let status = 'warn', value
    if (sc.err) value = `못 잼(${sc.err})`
    else {
      const c3 = sc.chips['3일 안 마감'], k3 = sc.kpi['3일 안 마감'], b3 = sc.bars.filter(b => b.hot).reduce((a, b) => a + b.n, 0)
      const cN = sc.chips['새 공고 · 3일'], kN = sc.kpi['새 공고 · 3일'], c0 = sc.chips['오늘 마감'], b0 = sc.bars.length ? sc.bars[0].n : null
      const okA = c3 != null && c3 === k3 && k3 === b3 && sc.bars.filter(b => b.hot).length === 4
      const okB = cN != null && cN === kN
      status = okA && okB ? (c0 === b0 ? 'pass' : 'info') : 'warn'
      value = `3일 안 마감 — 칩 ${c3 ?? '?'} · 숫자판 ${k3 ?? '?'} · 막대 넷 합 ${b3}${okA ? '' : ' ✗'} · 새 공고 3일 — 칩 ${cN ?? '?'} · 숫자판 ${kN ?? '?'}${okB ? '' : ' ✗'} · (ℹ️) 오늘 마감 칩 ${c0 ?? '?'} ↔ 막대 오늘 ${b0 ?? '?'}${c0 === b0 ? '' : '(술어 다름 — 관찰)'}`
      extra.same_count = sc
    }
    add('same_count', '같은 수 두 곳 — 머리 칩 ↔ 인사이트 숫자판 ↔ 14일 막대(기본 거름)', status, value,
      '칩 「3일 안 마감」 = 숫자판 = 막대 오늘~3일 뒤 합 · 칩 「새 공고 · 3일」 = 숫자판 — 어긋나면 ⚠️ · 칩 「오늘 마감」 ↔ 막대 오늘 칸은 술어가 달라 ℹ️ · 실패 0')
  }
  // ⑦-0 경계 판 갈이(2026-10-16 · 우편함 「표시층 — 지도 2026-07-01 개편 반영」 6) — 열린 카드가 말하는 시·군·구 이름 중 지도 경계 파일(배포본 ZF3_GEO)에 없는 것.
  //    행정구역이 바뀌면(통합·분할·새 구) 수집 이름이 먼저 바뀌고 지도만 옛 판에 남는다 — 2026-07-01 개편을 다운님이 먼저 찾았다(전남광주 · 인천 4구 · 화성 4구).
  //    0 이 아니면 경고만(멈춤 아님 · 이슈를 열지 않는다) — 새 판(vuski/admdongkor)을 받아 scripts/geo-build.py 를 돌릴 때다.
  //    셈은 화면 함수(zf3PlaceOf — 부모 시·고리로 대신해 버린다)를 쓰지 않는다: 카드 지역 칸(region_names · sido_nm·sigungu_nm) ∪ 세대 행 지역을 경계 파일 이름과 바로 맞춘다
  //    (같은 이름 · 또는 구 단위만 있는 시의 시 이름). 시·군·구 「외」(수집 자리표시) · 경계 파일에 없는 시·도(「전국」)는 셈 밖. 2026-07 판 기대값 0.
  //    SIMULATE=geo_names 면 없는 구 이름 하나를 열린 카드에 붙여 잰다(경고가 떠야 맞다).
  {
    const gn = await page.evaluate(async sim => {
      if (typeof ZF3_GEO === 'undefined' || typeof zfOpenNotices !== 'function') return { err: 'ZF3_GEO 없음' }
      const G = await fetch(ZF3_GEO + '.json', { cache: 'no-store' }).then(r => r.json())
      const sido = {}
      G.paths.forEach(p => { sido[p.name] = p.code; (ZF_SIDO_ALIASES[p.name] || []).forEach(o => { sido[o] = p.code }) })
      const keys = Object.keys(G.cent)
      const open = zfOpenNotices(noticeData)
      await zfEnsurePriceSummaries(open.map(n => n['announcement_id']))
      const miss = new Map()
      let names = 0
      open.forEach((n, i) => {
        const all = [...(Array.isArray(n['region_names']) ? n['region_names'] : []), ...zfUnitPlacesFor(n['announcement_id'])]
        if (n['sigungu_nm']) all.push(n['sido_nm'] + ' ' + n['sigungu_nm'])
        if (sim && i === 0) all.push(n['sido_nm'] + ' 가상구(시험)')
        new Set(all.map(x => String(x || '').trim()).filter(Boolean)).forEach(x => {
          const j = x.indexOf(' ')
          const sd = j < 0 ? x : x.slice(0, j), sg = j < 0 ? '' : x.slice(j + 1).replace(/\s+/g, '')
          const pc = sido[sd]
          if (!pc || !sg || sg === '외') return
          names++
          const k = pc + '|' + sg
          if (G.cent[k] || (/시$/.test(sg) && keys.some(y => y.startsWith(k)))) return
          if (!miss.has(x)) miss.set(x, [])
          miss.get(x).push(n['announcement_id'])
        })
      })
      return { ed: G.ed, open: open.length, names, miss: [...miss].map(([x, ids]) => `${x}(${ids.length})`) }
    }, process.env.SIMULATE === 'geo_names')
    extra.geo_names = gn
    add('geo_names', '경계 판 갈이 — 열린 카드 시·군·구 중 지도 경계 파일에 없는 이름', gn.err ? 'warn' : gn.miss.length ? 'warn' : 'pass',
      gn.err ? `못 잼(${gn.err})` : `${gn.miss.length}${gn.miss.length ? ' · ' + gn.miss.slice(0, 5).join(' · ') : ''} · 경계 ${gn.ed} · 열린 카드 ${gn.open} · 맞춘 이름 ${gn.names}`,
      '0(2026-07 판 기대값) — 넘으면 경고만(새 판으로 scripts/geo-build.py · 멈춤 아님)')
  }
  // ⑦-1 차수 사이 카드(2026-10-15 · 우편함 「표시층 — 차수 사이 카드 상태」 · 원칙 33) — 경로 표 창이 둘 이상 끊긴 카드에서 오늘이 창 사이면
  //    「접수 중」도 닫힘도 아니고 다음 창 시작일을 말해야 한다(…0769 · …19241 「접수 중」 · …0706 · …0713 · …0737 닫혀 목록에서 빠짐 — 같은 꼴 네 번째).
  //    기대값은 DB 에서 **따로** 계산한다 — 목록 RPC 카드 기간 안 · 같은 제목 키(announcement_dedup_key)의 경로 행 창(하루 차로 붙거나 겹치면 한 창)이
  //    둘 이상 · 오늘이 어느 창에도 없음 · 기간 확인 대상·조기 마감 알림·당첨발표 지남·날짜 없는 경로 행이면 뺀다. 다음 창이 있으면 화면은
  //    ⓐ 열린 목록(zfOpenNotices)에 있고 ⓑ 상태가 「접수 중」이 아니고 ⓒ 알약이 「다음 접수 MM-DD」로 시작해야 한다 · 다음 창이 없으면(마지막 창 뒤) 닫힘.
  //    SIMULATE=route_gap 이면 경로 행을 안 본 종전 판정으로 잰다(차수 사이 카드가 있는 날 실패해야 맞다).
  {
    const [gq] = await sqlRead(`
      with today as (select (now() at time zone 'Asia/Seoul')::date d),
      c as (select d.announcement_id aid, d.title, d.apply_start s, d.apply_end e, d.winner_announce_date wd,
                   (d.source = 'LH' and coalesce(d.status, '') ~ '마감\\s*$') lhc
              from get_announcements_deduped() d, today t
             where d.apply_period_check is not true and d.apply_start <= t.d and t.d <= d.apply_end
               and not (d.title ~ '^\\s*(\\[[^]]*\\]\\s*)*\\[\\s*조기\\s*(접수)?\\s*마감\\s*\\]' or coalesce(d.revision_note, '') ~ '조기\\s*(접수\\s*)?마감')),
      rt as (select c.aid, c.s, c.e, c.wd, r.start_date x, r.end_date y, r.phase_text ph, r.announcement_id rid
               from c join announcements a on announcement_dedup_key(a.title) = announcement_dedup_key(c.title)
               join announcement_apply_routes r on r.announcement_id = a.announcement_id),
      w as (select aid, x, y, wd, ph, rid from rt where aid not in (select aid from rt where x is null or y is null) and y >= s and x <= e),
      ${WAVE_G_SQL('wd, rid')}
      ${ROUTE_GUARD_SQL}
      isl as (select aid, gid, min(x) x, max(y) y from g where aid in (select aid from gd where gd is null or gd >= (select d from today)) and aid not in (select aid from bys) group by aid, gid),
      ${OPEN_END_SQL}
      ${ROUTE_LHC_SQL}
      agg as (select aid, count(*) n, bool_or(x <= t.d and t.d <= y) inwin, bool_or(x <= t.d and t.d <= y and x = fx) infirst, bool_or(lhc) lhc,
                     min(x) filter (where x > t.d) nxt,
                     bool_or(y = t.d and gid < (select max(i2.gid) from isl2 i2 where i2.aid = isl2.aid)) edge from isl2, today t group by aid)
      select coalesce(json_agg(json_build_object('aid', aid, 'next', nxt, 'oe', aid in (select aid from oec) and not lhc, 'edge', inwin and edge and not (infirst and lhc)) order by aid), '[]'::json) j from agg
       where n >= 2 and (not inwin or (${process.env.SIMULATE === 'route_cur_lh' ? 'false' : 'true'} and infirst and lhc and nxt is not null)
                         or (inwin and edge and nxt is not null))`)
    const all = gq.j || []
    // 🔵 2026-12-02(우편함 「코드·운영 — 마흔셋째」 3 · 💡 route_gap 끝 시각) — 오늘이 마지막 아닌 창의 마지막 날인 카드(edge)는 원문 끝 시각이 지났으면
    //    차수 사이다(화면 zfWinEnded — 판 L · 판 Q). 끝 시각 글자는 DB 로 따로 셀 수 없어(⑦-1a0′ 와 같은 한계) 화면 zfEndHmOf 로 읽고,
    //    지난 것만 표본에 넣는다(안 지났거나 시각 없음 = 그날 건너뜀 · 값에 센다). SIMULATE=route_gap_hm 이면 edge 를 모두 「끝 시각 지남」으로 넣는다
    //    (끝 시각 앞에 돌면 화면은 아직 「이번 차수 오늘 마감」이라 실패해야 맞다 · edge 카드가 없는 날은 잴 것 없음).
    const edgeSeen = await page.evaluate(async ([edge, sim]) => {
      if (!edge.length) return []
      if (typeof zfWinEnded !== 'function' || typeof zfEndHmOf !== 'function') return edge.map(a => [a, 'err'])
      if (typeof zfLoadRoutes === 'function') await zfLoadRoutes()
      const t = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10)
      return edge.map(a => {
        const r = noticeData.find(n => String(n.announcement_id) === a)
        if (!r) return [a, 'row']
        const e = zfEndHmOf(zfDedupKey(r['공고명'] ?? r.title), t)
        if (sim) return [a, 'passed', e ? e.hm : null]
        if (!e) return [a, 'nohm']
        return [a, Date.now() >= Date.parse(t + 'T' + e.hm + ':00+09:00') ? 'passed' : 'before', e.hm]
      })
    }, [all.filter(x => x.edge).map(x => x.aid), process.env.SIMULATE === 'route_gap_hm'])
    const edgeOf = new Map(edgeSeen.map(([a, st, hm]) => [a, { st, hm }]))
    const want = all.filter(x => !x.edge || (edgeOf.get(x.aid) || {}).st === 'passed')
    const edgeSkip = edgeSeen.filter(([, st]) => st !== 'passed')
    const got = await page.evaluate(([want, sim]) => {
      if (typeof zfRouteGap !== 'function') return { err: 'zfRouteGap 없음' }
      if (sim) zfSide.routesReady = false
      const open = new Set(zfOpenNotices(noticeData).map(r => String(r.announcement_id)))
      const out = want.map(x => {
        const r = noticeData.find(n => String(n.announcement_id) === x.aid)
        return r ? [x.aid, open.has(x.aid), applyWindowState(r), zf3Pill(r).t] : [x.aid, null, null, null]
      })
      if (sim) zfSide.routesReady = true
      return { out }
    }, [want, process.env.SIMULATE === 'route_gap'])
    let ok = false, value
    if (!got.err) {
      const md = d => String(d).slice(5, 10)
      const bad = got.out.filter(([aid, open, st, pill], i) => {
        const nx = want[i].next
        if (open === null) return true
        // 🔴 2026-12-30(원칙 33) — 끝 날짜 없는 모집(원문 「모집 완료시까지」 · LH 상태 「마감」 아님)은 적어 둔 창이 다 지나도 닫지 않는다(화면 zfOpenEndOf · 전주평화 …19241)
        if (!nx && want[i].oe) return !(open && st !== 'open')
        return nx ? !(open && st !== 'open' && pill.startsWith('다음 접수 ' + md(nx))) : open
      }).map(([aid, open, st, pill]) => `${aid}: ${open === null ? '목록 행 없음' : `${open ? '열림' : '닫힘'} · ${st} · 「${pill}」`}`)
      ok = bad.length === 0
      const nEdge = want.filter(x => x.edge).length
      value = `차수 사이 카드 ${want.length}${want.length ? ` (${want.map(x => x.aid.slice(-5) + (x.next ? '→' + md(x.next) : x.oe ? '·끝 날짜 없음' : '·끝') + (x.edge ? '(끝 시각 ' + (edgeOf.get(x.aid).hm || '?') + ' 지남)' : '')).join(' ')})` : ''}`
        + ` · 끝 시각 표본 ${nEdge}${edgeSkip.length ? `(창 끝 날 건너뜀 ${edgeSkip.length}: ${edgeSkip.map(([a, st, hm]) => a.slice(-5) + ' ' + (st === 'before' ? hm + ' 전' : st === 'nohm' ? '시각 없음' : st)).join(' · ')})` : ''}`
        + ` · 어긋남 ${bad.length}${bad.length ? ': ' + bad.slice(0, 3).join(' / ') : ''}`
      extra.route_gap = { want, out: got.out, bad, edge: edgeSeen }
    } else value = `못 잼(${got.err})`
    add('route_gap', '차수 사이 카드 — 접수 중이 아니고 열린 목록에 있고 다음 창 시작일을 말한다', ok ? 'pass' : 'fail', value,
      'DB 로 따로 계산한 창 사이 카드(경로 표 창 둘 이상 · 오늘이 창 밖 · 카드 기간 안 · 오늘이 마지막 아닌 창 끝 날이면 화면이 읽은 원문 끝 시각이 지난 것만) — 다음 창이 있으면 열린 목록 · 상태 ≠ 접수 중 · 알약 「다음 접수 MM-DD」 / 없으면 닫힘')
  }
  // ⑦-1′ 화면이 못 읽은 시각 글자(2026-12-02 · 우편함 「코드·운영 — 마흔셋째」 4 · 💡 못 읽은 시각 ℹ️) — 열린 카드(목록 RPC 대표 · 같은 제목 키 묶음)의
  //    아직 안 끝난 접수 행(경로 표 · 일정 표 stage 「접수」 · end_date ≥ 오늘) period_text 에 시각 꼴(HH:MM · N시 · 점 꼴 HH.MM~HH.MM · 전각 「：」)이 있는데
  //    화면 zf3EndHm 이 null 을 내는 행 수 = ℹ️ 셈만(판정하지 않는다 · 0 이 정상). 새 시각 꼴이 들어온 날 바로 보인다(…21057 「10.00~16.00」 꼴이 하루 내내 상태를 틀리게 했다 — 판 X).
  //    시각 꼴은 점심·「… 제외」 조각을 뺀 글에서 본다(그 시각은 끝 시각이 아니다 — zf3EndHm 과 같은 뜻) · 날짜 범위(「’26.12.01.~02」)는 시각 꼴이 아니다.
  //    SIMULATE=hm_unread 면 못 읽는 꼴 한 행(「10.15~16.45」)을 더해 잰다(1 이어야 맞다).
  {
    let value, status = 'info'
    try {
      const [hq] = await sqlRead(`with t as (select (now() at time zone 'Asia/Seoul')::date d),
        op as (select x.announcement_id rep, announcement_dedup_key(a.title) k from get_announcements_deduped() x join announcements a on a.announcement_id = x.announcement_id, t where x.apply_end >= t.d),
        g as (select distinct op.rep, a.announcement_id aid from op join announcements a on announcement_dedup_key(a.title) = op.k),
        r as (select g.rep, ro.period_text p from g join announcement_apply_routes ro on ro.announcement_id = g.aid, t where ro.end_date >= t.d
              union all select g.rep, s.period_text from g join announcement_schedule s on s.announcement_id = g.aid and s.stage = '접수', t where s.end_date >= t.d)
        select coalesce(json_agg(json_build_array(rep, p)), '[]'::json) j from r where p is not null`)
      const rows = (hq.j || []).concat(process.env.SIMULATE === 'hm_unread' ? [['(시험)', '10.15~16.45']] : [])
      const got = await page.evaluate(rows => {
        if (typeof zf3EndHm !== 'function') return { err: 'zf3EndHm 없음' }
        const HM = /(^|[^\d.])\d{1,2}\s*(?:[:：]\s*\d{2}|시(?!간)|\.\d{2}(?=\s*[~∼～-]\s*\d{1,2}\.\d{2}(?![\d.])))/
        const strip = t => String(t).replace(/\([^)]*(?:점심|제외)[^)]*\)/g, '').replace(/점심[^0-9]*\d{1,2}\s*[:시]\s*\d{0,2}\s*[~∼-]\s*\d{1,2}\s*[:시]\s*\d{0,2}/g, '')
          .replace(/\d{1,2}\s*(?:[:시]\s*\d{0,2})?\s*[~∼-]\s*\d{1,2}\s*[:시]\s*\d{0,2}\s*분?\s*(?:까지\s*)?제외/g, '')
        const cand = rows.filter(([, p]) => HM.test(strip(p)))
        return { n: rows.length, cand: cand.length, bad: cand.filter(([, p]) => zf3EndHm(p) == null) }
      }, rows)
      if (got.err) { status = 'warn'; value = `못 잼(${got.err})` }
      else {
        value = `${got.bad.length}행${got.bad.length ? ' — ' + got.bad.slice(0, 3).map(([a, p]) => '…' + String(a).slice(-5) + ' 「' + String(p).slice(0, 30) + '」').join(' · ') : ''} · 열린 접수 행 ${got.n} 중 시각 꼴 ${got.cand}`
        extra.hm_unread = got.bad
      }
    } catch (e) { value = `못 잼(${String(e).slice(0, 120)})` }
    add('hm_unread', '화면이 못 읽은 시각 글자 — 열린 접수 행 시각 꼴 중 zf3EndHm 이 null(정보)', status, value,
      '정보 — 판정하지 않는다 · 0 이 정상(판 X 점 꼴 뒤) · 경로 표 · 일정 표 「접수」 행(end_date ≥ 오늘 · 열린 카드 묶음) · 시각 꼴 = HH:MM · N시 · HH.MM~HH.MM · 전각 「：」(점심·제외 조각 뺌)')
  }
  // ⑦-1a 차수 카드 마감 표시(2026-10-16 · 우편함 「표시층 — 차수 카드 마감 표시 …」 1·2·4 · 원칙 33) — 기대값은 DB 에서 **따로**(route_gap 과 같은 창 계산).
  //    ⓐ 차수 사이 카드: 매칭 결과 경로(renderMatchResults 가 넘기는 꼴 — 목록 RPC 행 그대로)로 잰 마감임박이 거짓이어야 한다
  //       (종전에는 마감일만 떼어 넘겨 zfRouteGap 이 못 보고 「⏰ 마감임박」이 섰다).
  //    ⓑ 창 안 차수 카드(창 둘 이상 · 오늘이 마지막이 아닌 창 안): 알약 = 「이번 차수 마감 D-n」(n = 그 창 끝 − 오늘 · 0이면 「이번 차수 오늘 마감」) ·
  //       마감임박 = (0 ≤ n ≤ 3). 마지막 창 안은 종전 그대로(알약에 「이번 차수」 없음).
  //    SIMULATE=route_cur 이면 매칭 경로를 종전 꼴(마감일만)로 잰다(차수 사이 카드가 있는 날 마감 3일 안이면 실패해야 맞다).
  {
    const [cq] = await sqlRead(`
      with today as (select (now() at time zone 'Asia/Seoul')::date d),
      c as (select d.announcement_id aid, d.title, d.apply_start s, d.apply_end e, d.winner_announce_date wd,
                   (d.source = 'LH' and coalesce(d.status, '') ~ '마감\\s*$') lhc
              from get_announcements_deduped() d, today t
             where d.apply_period_check is not true and d.apply_start <= t.d and t.d <= d.apply_end
               and not (d.title ~ '^\\s*(\\[[^]]*\\]\\s*)*\\[\\s*조기\\s*(접수)?\\s*마감\\s*\\]' or coalesce(d.revision_note, '') ~ '조기\\s*(접수\\s*)?마감')),
      rt as (select c.aid, c.s, c.e, c.wd, r.start_date x, r.end_date y, r.phase_text ph, r.announcement_id rid
               from c join announcements a on announcement_dedup_key(a.title) = announcement_dedup_key(c.title)
               join announcement_apply_routes r on r.announcement_id = a.announcement_id),
      w as (select aid, x, y, wd, ph, rid from rt where aid not in (select aid from rt where x is null or y is null) and y >= s and x <= e),
      ${WAVE_G_SQL('wd, rid')}
      ${ROUTE_GUARD_SQL}
      isl as (select aid, gid, min(x) x, max(y) y from g where aid in (select aid from gd where gd is null or gd >= (select d from today)) and aid not in (select aid from bys) group by aid, gid),
      ${ROUTE_LHC_SQL}
      agg as (select aid, count(*) n, bool_or(x <= t.d and t.d <= y) inwin, bool_or(x <= t.d and t.d <= y and x = fx) infirst, bool_or(lhc) lhc,
                     max(y) filter (where x <= t.d and t.d <= y) cur, max(y) lst, (select d from today) td from isl2, today t group by aid)
      -- 🔴 2026-11-30(판 Q · 원칙 33) — 화면은 오늘 끝나는 마지막 아닌 창을 원문 끝 시각 뒤 「끝난 창」으로 센다(zfWinEnded — 판 L 상세 틱과 같은 축).
      --    끝 시각은 화면만 읽으므로(경로·일정 period_text) 그런 창 안 카드(edge ∧ kind 'in')는 그날 건너뛴다 — win_pick 의 edge 와 같은 규칙.
      --    LH 상태 「마감」 첫 창(kind 'gap')은 끝 시각 앞뒤 모두 차수 사이라 그대로 잰다.
      , agg2 as (select a.*, (cur = td and cur < lst) edge from agg a)
      select coalesce(json_agg(json_build_object('aid', aid,
               'kind', case when inwin and not (${process.env.SIMULATE === 'route_cur_lh' ? 'false' : 'true'} and infirst and lhc) then 'in' else 'gap' end,
               'cur', cur, 'days', cur - td) order by aid), '[]'::json) j
        from agg2 where n >= 2 and (not inwin or cur < lst)
         and not (edge and not (${process.env.SIMULATE === 'route_cur_lh' ? 'false' : 'true'} and infirst and lhc))`)
    const want = cq.j || []
    const got = await page.evaluate(([want, sim]) => {
      if (typeof zfRouteCurEnd !== 'function') return { err: 'zfRouteCurEnd 없음' }
      return { out: want.map(x => {
        const r = noticeData.find(n => String(n.announcement_id) === x.aid)
        if (!r) return [x.aid, null, null, null]
        // 매칭 결과 행 = 목록 RPC 행 꼴(영문 칸) — renderMatchResults 와 같은 식으로 잰다
        const m = { announcement_id: r.announcement_id, title: r['공고명'] ?? r.title, apply_start: r['신청시작일'] || r.apply_start, apply_end: r['신청마감일'] || r.apply_end,
          apply_period_check: r.apply_period_check, winner_announce_date: r.winner_announce_date, revision_note: r.revision_note, source: r.source, status: r['처리상태'] ?? r.status }
        const soonM = sim ? isClosingSoon({ apply_end: zfSoonestOpenEnd(m), apply_period_check: m.apply_period_check }) : isClosingSoon(zfWithSoonestEnd(m))
        return [x.aid, soonM, isClosingSoon(zfWithSoonestEnd(r)), zf3Pill(r).t, typeof zfDeadline === 'function' ? zfDeadline(r) : null]
      }) }
    }, [want, process.env.SIMULATE === 'route_cur'])
    let ok = false, value
    if (!got.err) {
      const bad = got.out.map(([aid, soonM, soonN, pill, dl], i) => {
        const w = want[i]
        if (soonM === null) return `${aid}: 목록 행 없음`
        if (w.kind === 'gap') return soonM ? `${aid}: 차수 사이인데 매칭 경로 마감임박` : null
        const wantPill = w.days === 0 ? '이번 차수 오늘 마감' : '이번 차수 마감 D-' + w.days, wantSoon = w.days >= 0 && w.days <= 3
        // 2026-10-16 — 「마감 임박순」 정렬 축(zfDeadline)도 이번 차수 끝
        return pill === wantPill && soonM === wantSoon && soonN === wantSoon && String(dl || '').slice(0, 10) === w.cur ? null
          : `${aid}: 「${pill}」(기대 「${wantPill}」) · 마감임박 매칭 ${soonM}/공고 ${soonN}(기대 ${wantSoon}) · 정렬 축 ${dl}(기대 ${w.cur})`
      }).filter(Boolean)
      ok = bad.length === 0
      value = `차수 사이 ${want.filter(x => x.kind === 'gap').length} · 창 안(마지막 아닌 창) ${want.filter(x => x.kind === 'in').length} · 어긋남 ${bad.length}${bad.length ? ': ' + bad.slice(0, 3).join(' / ') : ''}`
      extra.route_cur = { want, out: got.out, bad }
    } else value = `못 잼(${got.err})`
    add('route_cur', '차수 카드 마감 — 차수 사이 매칭 마감임박 없음 · 창 안은 이번 창 끝까지', ok ? 'pass' : 'fail', value,
      'DB 로 따로 계산한 창(route_gap 과 같은 식) — 차수 사이: 매칭 경로 마감임박 거짓 / 마지막 아닌 창 안: 알약 「이번 차수 마감 D-n」 · 마감임박 = 0≤n≤3(매칭·공고 둘 다)')
  }
  // ⑦-1a0 노선 발표 = 기본 창(2026-10-19 · 우편함 「표시층 — 노선 발표·계약 역 = 기본 창」 4 · 원칙 33) — 순위별 창 카드(경로 표 창 둘 이상)의 노선 「발표」 역은
  //    기본 창(오늘이 창 안 → 그 창 · 사이 → 다음 창 · 모두 끝 → 마지막 창)의 일정 표 결과발표(scope_text = 그 창 phase_text)여야 한다.
  //    기대값은 DB 에서 **따로**(route_gap 과 같은 창 묶기 · 오늘 가드 없음 · 마감이 오늘 이후인 카드) · 그 창 결과발표 행이 없으면 건너뛴다(카드 칸 그대로).
  //    SIMULATE=route_win 이면 일정 표 행을 비우고 잰다(종전 화면 — 순위별 창 카드가 있는 날 실패해야 맞다).
  {
    const [wq] = await sqlRead(`
      with today as (select (now() at time zone 'Asia/Seoul')::date d),
      c as (select d.announcement_id aid, d.title, d.apply_start s, d.apply_end e
              from get_announcements_deduped() d, today t
             where d.apply_period_check is not true and d.apply_start is not null and d.apply_end >= t.d
               and not (d.title ~ '^\\s*(\\[[^]]*\\]\\s*)*\\[\\s*조기\\s*(접수)?\\s*마감\\s*\\]' or coalesce(d.revision_note, '') ~ '조기\\s*(접수\\s*)?마감')),
      rt as (select c.aid, c.s, c.e, r.start_date x, r.end_date y, r.phase_text ph, r.announcement_id rid
               from c join announcements a on announcement_dedup_key(a.title) = announcement_dedup_key(c.title)
               join announcement_apply_routes r on r.announcement_id = a.announcement_id),
      w as (select aid, x, y, ph, rid from rt where aid not in (select aid from rt where x is null or y is null) and y >= s and x <= e),
      ${WAVE_G_SQL('rid')}
      isl as (select aid, gid, min(x) x, max(y) y from g group by aid, gid),
      pick as (select aid, count(*) n, coalesce(min(gid) filter (where x <= t.d and t.d <= y), min(gid) filter (where x > t.d), max(gid)) gid,
                      bool_or(y = t.d and gid < (select max(gid) from isl i2 where i2.aid = isl.aid)) edge from isl, today t group by aid),
      res as (select p.aid, ${SCHED_DAY_SQL('p.aid', 'p.gid')} d from pick p where p.n >= 2 and not p.edge)
      select coalesce(json_agg(json_build_object('aid', aid, 'd', d) order by aid), '[]'::json) j from res where d is not null`)
    const want = wq.j || []
    const got = await page.evaluate(async ([want, sim]) => {
      if (typeof zfRouteDefaultSched !== 'function' || typeof zf3Stations !== 'function') return { err: 'zfRouteDefaultSched·zf3Stations 없음' }
      if (typeof zfLoadRoutes === 'function') await zfLoadRoutes()
      await zfLoadWinSched()
      const keep = zfSchedRows
      if (sim) zfSchedRows = null
      const out = want.map(x => {
        const r = noticeData.find(n => String(n.announcement_id) === x.aid)
        return r ? [x.aid, (zf3Stations(r)[3] || {}).d || ''] : [x.aid, null]
      })
      if (sim) zfSchedRows = keep
      return { out }
    }, [want, process.env.SIMULATE === 'route_win'])
    let ok = false, value
    if (!got.err) {
      const bad = got.out.map(([aid, d], i) => d === want[i].d ? null : `${aid}: ${d === null ? '목록 행 없음' : `발표 ${d || '없음'}`}(기대 ${want[i].d})`).filter(Boolean)
      ok = bad.length === 0
      value = `순위별 창 카드(그 창 결과발표 있음) ${want.length}${want.length ? ` (${want.map(x => x.aid.slice(-5) + '→' + String(x.d).slice(5)).join(' ')})` : ''} · 어긋남 ${bad.length}${bad.length ? ': ' + bad.slice(0, 3).join(' / ') : ''}`
      extra.route_win = { want, out: got.out, bad }
    } else value = `못 잼(${got.err})`
    add('route_win', '순위별 창 카드 노선 발표 = 기본 창의 일정 표 결과발표', ok ? 'pass' : 'fail', value,
      'DB 로 따로 계산한 기본 창(창 안 → 그 창 · 사이 → 다음 · 모두 끝 → 마지막) · 그 창 phase_text = 일정 표 scope_text 인 결과발표 하루 날 = 노선 「발표」 역(행 없으면 건너뜀)')
  }
  // ⑦-1a0′ 조건 스위치 기본 단추(S1 PR-2 · 설계서 2026-10-19 ① · 원칙 33) — 창마다 대상 글자(phase_text)가 있고 서로 다른 순위별 창 카드는
  //    처음 그릴 때 눌린 단추가 DB 로 **따로** 계산한 기본 창(route_win 과 같은 창 묶기 · 창 안 → 그 창 · 사이 → 다음 · 모두 끝 → 마지막)이어야 한다
  //    (그 창 대상 글자 집합이 같다 · 고른 창 없음). 발표 역은 route_win 이 잰다. 글자 없는 창이 낀 카드(매달 창 …19241)는 단추가 없어야 한다.
  //    SIMULATE=win_pick 이면 각 카드에 기본 밖 창을 골라 둔 채 잰다(실패해야 맞다).
  //    🔵 2026-11-30(판 L 시안 3 B) — 화면은 오늘이 창 마지막 날이고 원문 끝 시각이 지나면 다음 창을 기본으로 한다(zfWinEnded). 끝 시각 글자는 DB 로 따로 셀 수 없어
  //    마지막 아닌 창이 오늘 끝나는 카드(edge)는 route_win · win_pick 둘 다 그날 건너뛴다(창 사이·창 안 다른 날은 종전 그대로).
  {
    const [pq] = await sqlRead(`
      with today as (select (now() at time zone 'Asia/Seoul')::date d),
      c as (select d.announcement_id aid, d.title, d.apply_start s, d.apply_end e
              from get_announcements_deduped() d, today t
             where d.apply_period_check is not true and d.apply_start is not null and d.apply_end >= t.d
               and not (d.title ~ '^\\s*(\\[[^]]*\\]\\s*)*\\[\\s*조기\\s*(접수)?\\s*마감\\s*\\]' or coalesce(d.revision_note, '') ~ '조기\\s*(접수\\s*)?마감')),
      rt as (select c.aid, c.s, c.e, r.start_date x, r.end_date y, r.phase_text ph
               from c join announcements a on announcement_dedup_key(a.title) = announcement_dedup_key(c.title)
               join announcement_apply_routes r on r.announcement_id = a.announcement_id),
      w as (select aid, x, y, ph from rt where aid not in (select aid from rt where x is null or y is null) and y >= s and x <= e),
      ${WAVE_G_SQL('')}
      isl as (select aid, gid, min(x) x, max(y) y, array_agg(distinct ph) filter (where ph is not null and ph <> '') phs from g group by aid, gid),
      pick as (select aid, count(*) n, bool_and(phs is not null) allph,
                      coalesce(min(gid) filter (where x <= t.d and t.d <= y), min(gid) filter (where x > t.d), max(gid)) gid,
                      bool_or(y = t.d and gid < (select max(gid) from isl i2 where i2.aid = isl.aid)) edge from isl, today t group by aid)
      select coalesce(json_agg(json_build_object('aid', p.aid, 'n', p.n, 'allph', p.allph, 'phs', i.phs) order by p.aid), '[]'::json) j
        from pick p join isl i on i.aid = p.aid and i.gid = p.gid where p.n >= 2 and not p.edge`)
    const want = pq.j || []
    const got = await page.evaluate(async ([want, sim]) => {
      if (typeof zfWinSwitch !== 'function') return { err: 'zfWinSwitch 없음' }
      if (typeof zfLoadRoutes === 'function') await zfLoadRoutes()
      const keep = new Map(zfWinPick)
      const out = want.map(x => {
        const r = noticeData.find(n => String(n.announcement_id) === x.aid)
        if (!r) return [x.aid, null]
        let S = zfWinSwitch(r)
        if (sim && S) { zfWinPick.set(x.aid, (S.def + 1) % S.W.merged.length); S = zfWinSwitch(r) }
        if (!S) return [x.aid, '없음']
        return [x.aid, { def: S.i === S.def, ph: [...new Set(S.W.merged[S.i].ph.map(zfPhaseShort))].sort(), want: [...new Set((x.phs || []).map(zfPhaseShort))].sort() }]
      })
      zfWinPick.clear(); keep.forEach((v, k) => zfWinPick.set(k, v))
      return { out }
    }, [want, process.env.SIMULATE === 'win_pick'])
    let ok = false, value
    if (!got.err) {
      const bad = got.out.map(([aid, g], i) => {
        const w = want[i]
        if (g === null) return `${aid}: 목록 행 없음`
        // 글자 없는 창이 낀 카드는 단추가 없어야 · 글자가 다 있는데 화면이 단추를 안 달았으면(같은 글자 창 등) 건너뛴다(그 판정은 화면 규칙)
        if (!w.allph) return g === '없음' ? null : `${aid}: 글자 없는 창이 있는데 단추`
        if (g === '없음') return null
        return g.def && JSON.stringify(g.ph) === JSON.stringify(g.want) ? null : `${aid}: 눌린 단추 ${g.ph.join('·')}${g.def ? '' : '(기본 아님)'}(기대 ${g.want.join('·')})`
      }).filter(Boolean)
      ok = bad.length === 0
      const sw = got.out.filter(([, g]) => g && g !== '없음').length
      value = `순위별 창 카드 ${want.length} · 단추 ${sw} · 어긋남 ${bad.length}${bad.length ? ': ' + bad.slice(0, 3).join(' / ') : ''}`
      extra.win_pick = { want, out: got.out, bad }
    } else value = `못 잼(${got.err})`
    add('win_pick', '조건 스위치 — 처음 눌린 단추 = 기본 창(DB 로 따로) · 글자 없는 창 카드는 단추 없음', ok ? 'pass' : 'fail', value,
      'DB 로 따로 계산한 기본 창(route_win 과 같은 식)의 대상 글자 집합 = 눌린 단추 · 고른 창 없음 · phase_text 없는 창이 낀 카드는 단추 0')
  }
  // ⑦-1a1 정정일(2026-10-16 · 우편함 「코드 — 관측 정정일 …(…0877)」 4 · 원칙 33) — 열린 정정 대표 전부를 꼴로 잰다(특정 공고 기대값을 박지 않는다).
  //    기대 정정일은 DB 에서 **따로**: ① user_verified revised_at(KST 날짜) ② LH 게시일(announcement_date > first_announcement_date)
  //    ③ 관측 — LH ∧ 두 날짜 같음 ∧ 같은 제목 키·같은 원공고일의 다른 LH 행을 5분 넘게 먼저 봄 → 정정 행 첫 수집(KST 날짜) · 셋 다 회차 날짜보다 뒤인 날만.
  //    화면: zfAnnDateLabel = 「회차 날짜 · 정정 MM-DD」(정정일 있을 때) / 회차 날짜(없을 때) · zfSortDate = 정정일 ∨ 회차 날짜.
  //    SIMULATE=rev_date 이면 행에서 revision_seen_date 를 지우고 잰다(종전 화면 — 관측 정정 카드가 열린 날 실패해야 맞다).
  {
    const [rq] = await sqlRead(`
      with r as (select d.announcement_id aid, d.source src, d.title, d.announcement_date ad, d.first_announcement_date fd, d.created_at ca,
                        d.revised_at ra, d.revised_at_source rs,
                        case when d.first_announcement_date is not null then d.first_announcement_date else d.announcement_date end rd
                   from get_announcements_deduped() d
                  where d.is_revised and d.status is distinct from '접수마감' and (d.apply_end is null or d.apply_end >= (now() at time zone 'Asia/Seoul')::date)),
      x as (select r.*,
              case when rs = 'user_verified' and ra is not null and (ra at time zone 'Asia/Seoul')::date > rd then (ra at time zone 'Asia/Seoul')::date end uv,
              case when fd is not null and ad > fd then ad end lh,
              case when src = 'LH' and fd is not null and ad = fd and (ca at time zone 'Asia/Seoul')::date > fd
                        and exists (select 1 from announcements o where o.source = 'LH' and o.announcement_id <> r.aid and o.hidden_from_listing is not true
                                     and announcement_dedup_key(o.title) = announcement_dedup_key(r.title) and o.first_announcement_date = r.fd
                                     and o.created_at < r.ca - interval '5 minutes')
                   then (ca at time zone 'Asia/Seoul')::date end obs
            from r)
      select coalesce(json_agg(json_build_object('aid', aid, 'rd', rd, 'rev', coalesce(uv, lh, obs), 'obs', obs is not null and uv is null and lh is null) order by aid), '[]'::json) j from x`)
    const want = rq.j || []
    const got = await page.evaluate(([want, sim]) => {
      if (typeof zfRevisedDate !== 'function' || typeof zfAnnDateLabel !== 'function') return { err: 'zfRevisedDate·zfAnnDateLabel 없음' }
      return { out: want.map(x => {
        const r0 = noticeData.find(n => String(n.announcement_id) === x.aid)
        if (!r0) return [x.aid, null, null]
        const r = sim ? Object.assign({}, r0, { revision_seen_date: null }) : r0
        return [x.aid, zfAnnDateLabel(r), zfSortDate(r)]
      }) }
    }, [want, process.env.SIMULATE === 'rev_date'])
    let ok = false, value
    if (!got.err) {
      const bad = got.out.filter(([aid, label, sort], i) => {
        const w = want[i], rd = String(w.rd || ''), rv = w.rev ? String(w.rev) : ''
        if (label === null) return false   // 목록 행 없음(취소공고 짝 등 목록에서 뺀 대표) — 이 점검이 답할 물음이 아니다
        return label !== (rv ? `${rd} · 정정 ${rv.slice(5)}` : rd) || sort !== (rv || rd)
      }).map(([aid, label, sort]) => `${aid}: 「${label}」 · 정렬 ${sort}`)
      ok = bad.length === 0
      const obs = want.filter(x => x.obs)
      value = `열린 정정 대표 ${want.length} · 정정일 ${want.filter(x => x.rev).length}(관측 ${obs.length}${obs.length ? ': ' + obs.map(x => x.aid.slice(-5) + '→' + String(x.rev).slice(5)).join(' ') : ''}) · 어긋남 ${bad.length}${bad.length ? ': ' + bad.slice(0, 3).join(' / ') : ''}`
      extra.rev_date = { want, out: got.out, bad }
    } else value = `못 잼(${got.err})`
    add('rev_date', '정정일 — 카드 표지 「· 정정 MM-DD」와 최신순 자리가 DB 로 따로 셈한 정정일과 같다', ok ? 'pass' : 'fail', value,
      '열린 정정 대표 전부 — 정정일 = user_verified ∨ LH 게시일(공고일 > 원공고일) ∨ 관측(원공고 LH 행을 5분 넘게 먼저 본 정정의 첫 수집일) · 회차 날짜보다 뒤만 · 표지·정렬이 그 값')
  }
  // ⑦-1s 정렬마다 위 10장(2026-11-25 · 우편함 「코드·운영 — 스물두째」 3 · 백로그 「승인된 점검 항목 셋」 ③) — sort-top.mjs.
  //    정렬 칸을 넷(보증금 · 월임대료 · 전용면적 · ㎡당)으로 바꿔 가며 화면 목록(noticeFiltered)의 집합과 위 10장을 받고,
  //    같은 집합을 DB 가격 요약 값으로 따로 줄 세운 위 10장의 값 줄과 견준다. 끝나면 정렬 칸을 처음 값으로 되돌린다. 경고만(⚠️).
  {
    let value, status = 'pass'
    try {
      const got = await page.evaluate(async (opts) => {
        const sel = document.getElementById('noticeSortSel')
        if (!sel) return { err: '정렬 칸 없음' }
        for (let i = 0; i < 120 && typeof zfRentStatsState !== 'undefined' && zfRentStatsState !== 2; i++) await new Promise(r => setTimeout(r, 250))
        const prev = sel.value, out = {}
        for (const v of opts) {
          sel.value = v; sel.dispatchEvent(new Event('change', { bubbles: true }))
          await new Promise(r => setTimeout(r, 300))
          out[v] = { set: (noticeFiltered || []).map(n => String(n.announcement_id)), top: (noticeFiltered || []).slice(0, 10).map(n => String(n.announcement_id)) }
        }
        sel.value = prev; sel.dispatchEvent(new Event('change', { bubbles: true }))
        return { out }
      }, SORT_OPTS.map(o => o[0]))
      if (got.err) { status = 'warn'; value = `못 잼(${got.err})` }
      else {
        const ids = [...new Set(Object.values(got.out).flatMap(o => o.set))]
        const arr = 'array[' + ids.map(i => `'${String(i).replace(/'/g, "''")}'`).join(',') + ']::text[]'
        const [r] = ids.length ? await sqlRead(`select coalesce(json_agg(p), '[]'::json) j,
            coalesce(json_agg(p.announcement_id) filter (where ${anaPendingSql('p', PHRASE_LINK_SQL('p.announcement_id'))}), '[]'::json) pend
            from get_announcement_price_summary(${arr}) p`) : [{ j: [], pend: [] }]
        const rows = new Map((r.j || []).map(x => [String(x.announcement_id), x]))
        if (process.env.SIMULATE === 'sort_top') { const o = got.out['deposit-asc']; if (o && o.top.length > 1) o.top = [...o.top].reverse() }
        const { bad, seen } = judgeSortTop(got.out, rows, new Set((r.pend || []).map(String)))
        extra.sort_top_bad = bad
        status = bad.length ? 'warn' : 'pass'
        value = `정렬 ${SORT_OPTS.length}개 · 카드 ${ids.length} · 위 ${Object.values(seen).join('·')}장${bad.length ? ` · 어긋남 ${bad.length}: ${bad.slice(0, 2).join(' / ')}` : ' · 어긋남 0'}`
      }
    } catch (e) { status = 'warn'; value = `못 잼(${String(e).slice(0, 160)})` }
    add('sort_top', '정렬마다 위 10장 — 화면 차례가 정렬 키(DB 가격 요약 값) 차례와 같다', status, value,
      '보증금·월임대료 낮은순 · 전용면적 넓은순 · ㎡당 월세 낮은순(이번 회차 값만) — 화면 목록 집합을 DB 값으로 따로 줄 세운 위 10장 값 줄 = 화면 위 10장 값 줄(「분석 중」 카드는 뒤 · 빈 값 뒤 · 동률 차례 무관) · 어긋나면 ⚠️ · 최신·마감·시작 정렬은 키가 화면 판정이라 밖')
  }
  // ⑦-1s2 「금회 한정」 순위 행 화면 집합(2026-11-25 · 우편함 「코드·운영 — 스물다섯째」 1) — this-round.mjs judgeRankOnly.
  //    배포본 zfLoadRankOnly() 를 불러 zfRankOnlyByAnn 키(공고 id)와 zfRankOnlyFailed 를 받고, health-ops this_round_open_null 의 KUMHOE_RE 로
  //    DB 에서 따로 센 공고 집합(⚠️ 행 뺌 — 화면과 같은 재료)과 견준다. 어긋나거나 받기 실패면 ⚠️(안 멈춤).
  //    SIMULATE=rank_only 면 화면 집합에서 하나를 빼고 잰다(⚠️ 가 떠야 맞다).
  {
    let value, status = 'pass'
    try {
      const got = await page.evaluate(async () => {
        if (typeof zfLoadRankOnly !== 'function') return { err: 'zfLoadRankOnly 없음' }
        await zfLoadRankOnly()
        return { ids: [...zfRankOnlyByAnn.keys()], failed: !!zfRankOnlyFailed }
      })
      if (got.err) { status = 'warn'; value = `못 잼(${got.err})` }
      else {
        if (process.env.SIMULATE === 'rank_only') got.ids = got.ids.slice(1)
        const [r] = await sqlRead(RANK_ONLY_SQL)
        const j = judgeRankOnly(got, r.j)
        status = j.status; value = j.value
        extra.rank_only = { miss: j.miss, extra: j.extra, failed: got.failed }
      }
    } catch (e) { status = 'warn'; value = `못 잼(${String(e).slice(0, 160)})` }
    add('rank_only', '「금회 한정」 순위 행 — 화면이 받은 공고 집합 = DB 정책 행 집합', status, value,
      '배포본 zfLoadRankOnly → zfRankOnlyByAnn 키 = announcement_policies.content_raw ~ KUMHOE_RE(this-round.mjs · health-ops this_round_open_null 과 같은 식) ∧ category ⚠️ 밖 공고 집합 · 어긋남·받기 실패(zfRankOnlyFailed)면 ⚠️(안 멈춤)')
  }
  // ⑦-1a2 분석 전 카드(2026-10-16 · 같은 우편함 3·4) — 열린 대표 중 카드 회차 분석이 없고(analysis_done=false) 첨부가 있고 같은 게시물 링크가 없는 카드는
  //    「분석 중」 상자만 말하고 수집값 날짜·접수 상태·D-day·마감을 보이지 않는다(제목 글자는 빼고 잰다 — 제목에 날짜가 든 공고가 있다).
  //    기대 목록은 DB 에서 따로 — phrase 의 「분석중」 갈래와 같은 식. 0장이면 해당 없음(통과).
  {
    const [aq] = await sqlRead(`
      with c as (select d.announcement_id aid, d.title from get_announcements_deduped() d where d.apply_end >= (now() at time zone 'Asia/Seoul')::date),
      p as (select * from get_announcement_price_summary((select array_agg(aid) from c)))
      select coalesce(json_agg(c.aid order by c.aid), '[]'::json) j from c join p on p.announcement_id = c.aid
       where ${anaPendingSql('p', PHRASE_LINK_SQL('c.aid'))}`)
    // SIMULATE=ana_pending 인데 분석 전 카드가 0장이면 열린 첫 카드로 잰다(일부러 넣은 날짜 글자로 실패해야 맞다)
    const want = (aq.j || []).length || process.env.SIMULATE !== 'ana_pending' ? (aq.j || [])
      : await page.evaluate(() => [String((zfOpenNotices(noticeData)[0] || {}).announcement_id || '')].filter(Boolean))
    const got = []
    let err = null
    try {
      await page.evaluate(() => { goMain(2); if (typeof zf3SetView === 'function') zf3SetView('list'); document.getElementById('noticeFilterPanel')?.classList.add('hidden') })
      for (const aid of want) {
        const ok1 = await page.evaluate(aid => { const rows = noticeData.filter(n => String(n.announcement_id) === aid); if (!rows.length) return false; renderNoticeList(rows, rows.length, 0); return true }, aid)
        if (!ok1) { got.push({ aid, none: true }); continue }
        await page.waitForFunction(aid => { const c = document.querySelector(`#notice-list .hcard[data-announcement-id="${CSS.escape(aid)}"]`); const s = c && c.querySelector('[data-sum-for]'); return !!(s && s.innerHTML.trim()) }, aid, { timeout: 15000 }).catch(() => {})
        got.push(await page.evaluate(([aid, re, sim]) => {
          const c = document.querySelector(`#notice-list .hcard[data-announcement-id="${CSS.escape(aid)}"]`)
          // 2026-10-19(이슈 #666) — 주소 줄(.haddr)도 뺀다: 도로명 번지 「동학로 36-21」(…20917)이 날짜 꼴로 잡혔다
          const clone = c.cloneNode(true); clone.querySelectorAll('.hname, .haddr, [id^="ncard-"]').forEach(e => e.remove())
          if (sim) clone.insertAdjacentHTML('beforeend', '<span>접수 10-21 · D-3</span>')   // SIMULATE=ana_pending — 실패해야 맞다
          document.body.appendChild(clone); clone.style.position = 'absolute'; clone.style.left = '-9999px'
          const txt = clone.innerText; clone.remove()
          // 2026-10-16 — 분석 전 카드는 「AI 정리」라고 말하지 않는다(요약 상자 링크 · 상세 원문 링크 · 지도 안내의 「AI 정리 · 」 접힘)
          const ai = /AI 정리/.test((c.querySelector('[data-sum-for]') || {}).textContent || '') || [...c.querySelectorAll('.zf-ai-lbl')].some(e => getComputedStyle(e).display !== 'none')
          return { aid, ai, pending: c.classList.contains('zf-ana-pending'), box: /분석 중/.test(c.innerText),
            dates: (txt.match(new RegExp(re, 'g')) || []).slice(0, 4) }
        }, [aid, ANA_DATE_RE.source, process.env.SIMULATE === 'ana_pending']))
      }
      await page.evaluate(() => { try { applyNoticeFiltersAndRender() } catch (e) {} })
    } catch (e) { err = String(e.message || e).slice(0, 120) }
    let ok = false, value
    if (!err) {
      const bad = got.map(g => g.none ? `${g.aid}: 목록 행 없음` : (g.pending && g.box && !g.dates.length && !g.ai) ? null : `${g.aid}: ${g.pending ? '' : '분석 중 아님 · '}${g.ai ? '「AI 정리」 글자 · ' : ''}${g.dates.length ? '날짜·상태 글자 ' + g.dates.join(',') : ''}`).filter(Boolean)
      ok = bad.length === 0
      value = `분석 전 열린 카드 ${want.length}${want.length ? ` (${want.map(a => a.slice(-5)).join(' ')})` : ''} · 어긋남 ${bad.length}${bad.length ? ': ' + bad.slice(0, 3).join(' / ') : ''}`
      extra.ana_pending = { want, got, bad }
    } else value = `못 잼(${err})`
    add('ana_pending', '분석 전 카드 — 「분석 중」만 · 수집값 날짜·상태 글자 0 · 「AI 정리」 0', ok ? 'pass' : 'fail', value,
      'DB 로 따로 고른 분석 전 열린 카드(분석 없음 · 첨부 있음 · 같은 게시물 링크 없음) — 카드 「분석 중」 · 제목 밖 날짜·D-day·접수 상태 글자 0 · 보이는 「AI 정리」 0')
  }
  // ⑦-1a3 1280 상세 패널(2026-10-16 · 같은 우편함 4 ① — v219 패널 가림을 점검이 못 잡았다: .zf3-in 애니메이션 fill 이 남긴 transform 이
  //    position:fixed 패널을 카드 안에 가뒀다). 새 문맥 1280×900 · 움직임 켬(줄이기 아님) · 실제 마우스로 첫 카드 꺾쇠를 눌러
  //    펼친 상세가 화면 안에 있고(너비·높이 > 200 · 화면 밖으로 넘치지 않음) 그 가운데 점을 누르면 그 상세 안 요소가 잡히는가.
  {
    let value = '', ok = false, dp = null
    const dctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'no-preference', serviceWorkers: 'block', locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
    try {
      await dctx.route(/\/rest\/v1\/usage_events(\?|$)/, r => r.fulfill({ status: 201, body: '' }))
      await stubCtx(dctx)
      dp = await dctx.newPage()
      await withTimeout(dp.goto(SITE + '?wide=' + Date.now(), { waitUntil: 'load', timeout: 60000 }), 75000, '1280 문맥 열기')   // 마흔한째 4 — networkidle 90초 → load + 바깥 시한
      await withTimeout(dp.waitForFunction(() => typeof noticeData !== 'undefined' && noticeData.length > 0 && noticeLoaded, null, { timeout: 60000 }), 70000, '1280 문맥 열기 뒤 목록 기다림')
      await dp.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})   // 마흔한째 4 — 짧은 가라앉음(못 와도 진행 · 목록 다시 그리기 뒤 요소가 떨어지지 않게)
      await dp.evaluate(() => { goMain(2); if (typeof zf3SetView === 'function') zf3SetView('list') })
      await dp.waitForTimeout(1500)
      const go = dp.locator('#notice-list .hcard .zf3-go').first()
      await go.scrollIntoViewIfNeeded()
      await go.click()
      await dp.waitForTimeout(1500)
      const r = await dp.evaluate(() => {
        const card = document.querySelector('#notice-list .hcard.zf3-open')
        const det = card && card.querySelector('[data-ann-id]')
        if (!det) return { err: '펼친 상세 없음' }
        const b = det.getBoundingClientRect(), W = innerWidth, H = innerHeight
        const cx = Math.min(b.left + b.width / 2, W - 2), cy = Math.min(b.top + Math.min(b.height, H) / 2, H - 2)
        const hit = document.elementFromPoint(cx, cy)
        return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height), W, H, inside: !!(hit && det.contains(hit)) }
      })
      if (r.err) value = r.err
      else {
        ok = r.w > 200 && r.h > 200 && r.x >= 0 && r.x + r.w <= r.W + 1 && r.y >= 0 && r.y < r.H - 100 && r.inside
        value = `상세 ${r.x},${r.y} ${r.w}×${r.h} · 화면 ${r.W}×${r.H} · 가운데 점 ${r.inside ? '상세 안' : '상세 밖'}`
      }
    } catch (e) { value = '못 잼: ' + String(e.message || e).slice(0, 120) }
    // ⑦-1a4 펼친 상세 공고일 칸(2026-11-19 · 우편함 「코드·운영 — 12장」 6 · 표시층 「회귀 고침 2」 회신 ⑦) — 겉 줄 구성이 바뀔 때
    //    상세 날짜 칸이 조용히 비는 것(#1137 앞 회귀)을 막는다. 같은 문맥에서 분석 끝난 첫 카드(.zf-ana-pending 밖 — 분석 전 카드는 날짜 칸을 일부러 숨긴다)를
    //    펼쳐 .detail-grid .zf-dcell-date 중 이름이 「공고일」이고 보이는 칸을 센다. SIMULATE=detail_date 이면 0 으로 잰다(실패해야 맞다).
    let dv = '', dok = false
    try {
      if (!dp) throw new Error('상세 쪽을 못 열었다')
      const go2 = dp.locator('#notice-list .hcard:not(.zf-ana-pending) .zf3-go').first()
      if (await go2.count()) {
        const opened = await go2.evaluate(el => el.closest('.hcard').classList.contains('zf3-open'))
        if (!opened) { await go2.scrollIntoViewIfNeeded(); await go2.click(); await dp.waitForTimeout(1500) }
        const d = await go2.evaluate(el => {
          const c = el.closest('.hcard')
          const vis = [...c.querySelectorAll('.detail-grid .zf-dcell-date')].filter(x => x.getClientRects().length > 0)
          return { aid: String(c.getAttribute('data-announcement-id') || ''), n: vis.filter(x => /공고일/.test((x.querySelector('span') || {}).textContent || '')).length }
        })
        if (process.env.SIMULATE === 'detail_date') d.n = 0
        dok = d.n >= 1
        dv = `…${d.aid.slice(-5)} 펼친 상세 공고일 칸 ${d.n}`
      } else dv = '분석 끝난 카드 없음(셈 밖)'
    } catch (e) { dv = '못 잼: ' + String(e.message || e).slice(0, 120) }
    await dctx.close()
    add('detail_1280', '1280 · 움직임 켬 — 펼친 상세 패널이 화면 안에 보인다', ok ? 'pass' : 'fail', value,
      '첫 카드 꺾쇠 클릭 → 상세 너비·높이 > 200 · 화면 안 · 가운데 점 = 상세 안 요소')
    add('detail_date', '펼친 상세에 공고일 칸이 하나 이상 보인다', dv.startsWith('분석 끝난 카드 없음') ? 'skip' : dok ? 'pass' : 'fail', dv,
      '≥ 1 — 분석 끝난 첫 카드 펼침 · .detail-grid .zf-dcell-date 중 「공고일」 · 보임(getClientRects) · 겉 줄 구성 바뀜이 상세 날짜를 비우지 않게(#1137)')
  }
  // ⑦-1b 완화 배지 글자(2026-10-15 · 우편함 「표시층 — 완화 배지 글자 …」 1 · 원칙 33) — 완화 공고 배지가 원문에 없는 모집 꼴을 말하지 않는가.
  //    종전에는 완화 카드 전부가 「🔓 자격완화 추가모집」이었다(열린 완화 12 중 제목에 「추가모집」 1). 기대 갈래는 DB 에서 **따로** — 목록 RPC 완화 행의
  //    제목·relaxation_detail 로 「추가모집」(제목에 추가 모집) / 「거주지 제한 완화」(모집권역·거주지역 완화이면서 소득·자산·무주택 말 없음) / 「자격완화」.
  //    화면 쪽은 지금 보이는 완화 칩(data-zf-relax)과 완화 행 전부를 화면 배지 함수로 그린 글자 둘 다 잰다.
  //    SIMULATE=relax_badge 이면 기대 갈래 하나를 「자격완화 추가모집」으로 바꿔 잰다(실패해야 맞다).
  {
    const rq = await sqlRead(`
      select coalesce(json_agg(json_build_object('aid', d.announcement_id,
        'label', case when (d.title || ' ' || coalesce(d.relaxation_detail, '')) ~ '(모집권역|거주지역|거주지)[^.。]*완화|완화[^.。]*(모집권역|거주지역)'
                       and (d.title || ' ' || coalesce(d.relaxation_detail, '')) !~ '소득|자산|무주택' then '거주지 제한 완화'
                      when d.title ~ '추가\\s*모집' then '자격완화 추가모집' else '자격완화' end) order by d.announcement_id), '[]'::json) j
      from get_announcements_deduped() d where d.is_relaxed_recruitment is true`)
    const want = rq[0].j || []
    if (process.env.SIMULATE === 'relax_badge' && want.length) want[0].label = want[0].label === '자격완화 추가모집' ? '자격완화' : '자격완화 추가모집'
    const got = await page.evaluate(() => {
      if (typeof buildConvBadges !== 'function') return { err: 'buildConvBadges 없음' }
      const all = {}
      noticeData.filter(n => n.is_relaxed_recruitment === true).forEach(n => {
        const m = buildConvBadges(n.mymy_applicable, n.supply_form, n.application_method, n.recruit_multiplier, true, n.selection_method, n['공고명'], n.relaxation_detail).match(/🔓\s*([^<]*)/)
        all[String(n.announcement_id)] = m ? m[1].trim() : '(없음)'
      })
      const vis = [...document.querySelectorAll('.hcard [data-zf-relax]')].filter(e => e.offsetParent !== null)
        .map(e => [e.closest('.hcard').getAttribute('data-announcement-id'), e.textContent.replace(/^🔓\s*/, '').trim()])
      return { all, vis }
    })
    let ok = false, value
    if (!got.err) {
      const exp = new Map(want.map(x => [x.aid, x.label]))
      const bad = []
      for (const [aid, l] of Object.entries(got.all)) if (exp.get(aid) !== l) bad.push(`${aid}: 화면 「${l}」 ↔ DB 「${exp.get(aid)}」`)
      for (const [aid, l] of got.vis) if (exp.get(aid) !== l) bad.push(`보이는 ${aid}: 「${l}」 ↔ DB 「${exp.get(aid)}」`)
      const cnt = {}; want.forEach(x => { cnt[x.label] = (cnt[x.label] || 0) + 1 })
      ok = bad.length === 0 && Object.keys(got.all).length === want.length
      value = `완화 행 ${want.length}(${Object.entries(cnt).map(([k, v]) => `${k} ${v}`).join(' · ')}) · 화면 ${Object.keys(got.all).length} · 보이는 칩 ${got.vis.length} · 어긋남 ${bad.length}${bad.length ? ': ' + bad.slice(0, 3).join(' / ') : ''}`
      extra.relax_badge = { want, bad }
    } else value = `못 잼(${got.err})`
    add('relax_badge', '완화 배지 — 원문(제목·완화 내용)에 없는 모집 꼴을 말하지 않는다', ok ? 'pass' : 'fail', value,
      'DB 로 따로 가른 갈래(제목 「추가 모집」 · 모집권역·거주지역만 완화 · 그 밖 자격완화) = 화면 배지 글자(완화 행 전부 · 보이는 칩)')
  }
  // ⑦-1c 상세 세로 노선(2026-10-15 · 우편함 「표시층 — 상세 세로 노선(일정 표 …)」 · 원칙 33) — 펼친 상세 「🗓️ 공급일정」이
  //    공고문 일정 표(announcement_schedule)의 이 카드 회차 행을 빠짐없이 · 다른 회차 없이 그리는가.
  //    기대값은 DB 에서 **따로** — 목록 RPC 카드마다 같은 제목 키(announcement_dedup_key)의 공고 중 apply_end = 카드 apply_end 인 공고의 일정 행 id
  //    (그룹에 공고가 하나뿐이면 그 공고 행 전부). 화면은 역마다 data-sch-id 를 단다 — 범위 단추로 나뉜 노선(순위별 두 벌)은 모든 노선의 id 를 모은다.
  //    열린 카드 중 범위가 갈리는 공고를 먼저 넣어 최대 8장을 실제로 펼쳐 잰다. SIMULATE=sched_line 이면 기대 id 하나를 더해 잰다(실패해야 맞다).
  {
    const [sq] = await sqlRead(`
      with today as (select (now() at time zone 'Asia/Seoul')::date d),
      c as (select d.announcement_id aid, d.title, d.apply_end e from get_announcements_deduped() d, today t where d.apply_end >= t.d),
      g as (select c.aid, c.e, a.announcement_id gid, a.apply_end ge from c join announcements a on announcement_dedup_key(a.title) = announcement_dedup_key(c.title)),
      n as (select aid, count(*) ng from g group by aid),
      s as (select g.aid, sc.id, sc.scope_text, sc.period_text from g join n using (aid) join announcement_schedule sc on sc.announcement_id = g.gid
             where n.ng = 1 or g.ge is not distinct from g.e),
      a as (select aid, json_agg(id order by id) ids, json_object_agg(id, coalesce(period_text, '')) txt, count(distinct scope_text) nsc from s group by aid)
      select coalesce(json_agg(json_build_object('aid', aid, 'ids', ids, 'txt', txt) order by nsc desc, aid), '[]'::json) j, count(*) n from a`)
    const want = (sq.j || []).slice(0, 8)
    if (process.env.SIMULATE === 'sched_line' && want.length) want[0].ids = want[0].ids.concat([-1])
    const got = []
    let err = null
    try {
      // 앞 점검이 다른 탭·지도 보기·시트에 화면을 둔 채일 수 있다 — 공고 탭 목록 보기로 돌리고, 펼치기는 DOM 클릭으로(보이는지에 기대지 않는다 · 이슈 #535).
      await page.evaluate(() => { goMain(2); if (typeof zf3SetView === 'function') zf3SetView('list'); document.getElementById('noticeFilterPanel')?.classList.add('hidden') })
      for (const w of want) {
        // 🔴 슬롯은 펼친 그 카드의 것(schedule-slot-<카드 id>)만 읽는다 — 앞 점검(매칭 결과)이 펼쳐 둔 다른 카드 슬롯이 문서에 먼저 있다(run 108).
        const cid = await page.evaluate(aid => {
          const rows = noticeData.filter(n => String(n.announcement_id) === aid); renderNoticeList(rows, rows.length, 0)
          const c = document.querySelector(`#notice-list .hcard[data-announcement-id="${CSS.escape(aid)}"]`); if (c) c.click(); return c ? c.dataset.cardId : null
        }, w.aid)
        if (!cid) { got.push({ aid: w.aid, ids: null }); continue }
        await page.waitForFunction(cid => !!document.querySelector(`#schedule-slot-${CSS.escape(cid)} .zf-sch`), cid, { timeout: 15000 }).catch(() => {})
        // 🔵 2026-10-15(우편함 「표시층 — 공급일정 아코디언 기본 접음 …」) — 노선은 기본 접힘(closed)이어야 한다. 잰 뒤 노선과 역을 모두 펼쳐
        //    깨진 글자를 보이는 글(innerText)로 재고, 역마다 원문 글(「원문」 줄 · 날짜 없는 역은 첫 줄) = DB period_text 글자 그대로인지 본다(깎인 글자 0).
        got.push(await page.evaluate(([aid, cid]) => {
          const slot = document.getElementById('schedule-slot-' + cid)
          const wrap = slot && slot.querySelector('.zf-sch')
          const items = slot ? [...slot.querySelectorAll('.zf-sch .policy-item')] : []
          const closed = !!wrap && !wrap.open
          if (wrap) { wrap.open = true; wrap.querySelectorAll('details.zf-sch-stop').forEach(d => { d.open = true }) }
          const raw = {}
          // 🔵 2026-11-03(PR #837 뒤 · 이슈 #840) — 접수 경로 갈래를 합친 역은 행 id 를 모두 싣고(data-sch-ids) 「원문」 펼침을 행마다 가른다(data-sch-rid).
          //    경로 대상 글(.zf-sch-note)은 일정 행 글이 아니라 재지 않는다.
          const idsOf = i => (i.dataset.schIds || i.dataset.schId || '').split(' ').filter(Boolean)
          items.forEach(i => {
            const rows = i.querySelectorAll('[data-sch-rid]')
            if (rows.length) { rows.forEach(x => { raw[x.dataset.schRid] = x.textContent }); return }
            if (i.dataset.schId) { const el = i.querySelector('.zf-sch-raw') || i.querySelector('.zf-sch-nd'); raw[i.dataset.schId] = el ? el.textContent : null }
          })
          return { aid, closed, raw, ids: wrap ? [...new Set(items.flatMap(idsOf).map(Number).filter(n => !isNaN(n)))].sort((a, b) => a - b) : null,
            bad: ((slot ? slot.innerText : '').match(/�|\[object|undefined/g) || []).length }
        }, [w.aid, cid]))
      }
      await page.evaluate(() => { try { applyNoticeFiltersAndRender() } catch (e) {} })
    } catch (e) { err = String(e.message || e).slice(0, 120) }
    let ok = false, value
    if (!err) {
      const bad = want.map((w, i) => {
        const g = got[i] || {}
        if (!g.ids) return `${w.aid}: 노선 없음`
        const ws = [...w.ids].sort((a, b) => a - b)
        const rawBad = Object.keys(g.raw || {}).filter(k => (w.txt || {})[k] !== undefined && g.raw[k] !== w.txt[k]).length
        const sameIds = JSON.stringify(ws) === JSON.stringify(g.ids)
        return sameIds && !g.bad && g.closed && !rawBad ? null
          : `${w.aid}: ${sameIds ? '' : `화면 ${g.ids.length}역 ≠ DB ${ws.length}행 · `}${g.closed ? '' : '기본 펼침 · '}${rawBad ? `원문 다름 ${rawBad}역 · ` : ''}${g.bad ? '깨진 글자' : ''}`.replace(/ · $/, '')
      }).filter(Boolean)
      ok = bad.length === 0
      value = `일정 행 있는 열린 카드 ${sq.n} 중 ${want.length}장 펼침 · 역 ${got.reduce((s, g) => s + ((g && g.ids) || []).length, 0)} · 어긋남 ${bad.length}${bad.length ? ': ' + bad.slice(0, 3).join(' / ') : ''}`
      extra.sched_line = { want, got, bad }
    } else value = `못 잼(${err})`
    add('sched_line', '상세 세로 노선 — 공고문 일정 표의 이 카드 회차 행을 빠짐없이 · 다른 회차 없이', ok ? 'pass' : 'fail', value,
      'DB 로 따로 계산한 일정 행 id(같은 제목 키 · apply_end = 카드 apply_end) = 펼친 상세 노선 역의 id(범위 노선 모두) · 노선 기본 접힘 · 역 원문 글 = DB period_text · 깨진 글자 0')
  }
  // ⑦-1d 펼친 2층 같은 글자 줄(2026-11-17 · 우편함 「코드·운영 — 1장 …」 4 · 12월 반영 회신 ⑦ 1 — 「지난 회차」 줄이 겉에서 다시 그려져 2층에 두 번 선 꼴 재발 막기 · 원칙 33).
  //    열린 카드 앞 12장을 실제로 펼쳐 2층(.zf12-l2) 안 보이는 요소 중 글자를 품은 가장 안쪽 요소를 「태그 · 클래스 · 글자」로 센다 — 같은 열쇠가 둘이면 실패.
  //    글자가 같아도 다른 요소(겉 커트라인 단추 ↔ 상세 절 제목 「지난 회차 — LH 공개 커트라인」)는 2층 밖이거나 태그·클래스가 달라 걸리지 않는다.
  //    SIMULATE=l2_dup 이면 첫 카드 2층의 줄 하나를 복제해 잰다(실패해야 맞다).
  {
    let err = null, cards = 0, l2s = 0
    const dups = []
    try {
      await page.evaluate(() => { goMain(2); if (typeof zf3SetView === 'function') zf3SetView('list'); document.getElementById('noticeFilterPanel')?.classList.add('hidden') })
      const ids = await page.evaluate(() => zfOpenNotices(noticeData).slice(0, 12).map(r => String(r.announcement_id)))
      for (const [i, aid] of ids.entries()) {
        const ok = await page.evaluate(aid => {
          const rows = noticeData.filter(n => String(n.announcement_id) === aid); renderNoticeList(rows, rows.length, 0)
          const c = document.querySelector(`#notice-list .hcard[data-announcement-id="${CSS.escape(aid)}"]`); if (c) c.click(); return !!c
        }, aid)
        if (!ok) continue
        cards++
        await page.waitForFunction(() => !!document.querySelector('#notice-list .zf12-l2'), null, { timeout: 8000 }).catch(() => {})
        await page.waitForFunction(() => { const l2 = document.querySelector('#notice-list .zf12-l2'); return !l2 || l2.querySelector('.zf12-must') || l2.dataset.zf12Must === 'none' }, null, { timeout: 4000 }).catch(() => {})   // 「꼭 볼 것」은 늦게 선다
        await page.waitForTimeout(600)
        const r = await page.evaluate(([sim]) => {
          const l2 = document.querySelector('#notice-list .zf12-l2')
          if (!l2) return null
          if (sim) { const x = [...l2.querySelectorAll('*')].find(e => e.offsetParent && (e.innerText || '').trim().length >= 4 && !e.children.length); if (x) x.after(x.cloneNode(true)) }
          const seen = new Map()
          for (const el of l2.querySelectorAll('*')) {
            if (!el.offsetParent) continue
            const t = (el.innerText || '').replace(/\s+/g, ' ').trim()
            if (t.length < 4) continue
            if ([...el.children].some(c => (c.innerText || '').replace(/\s+/g, ' ').trim() === t)) continue
            const k = el.tagName + '.' + [...el.classList].sort().join('.') + '|' + t
            seen.set(k, (seen.get(k) || 0) + 1)
          }
          const out = [...seen].filter(([, n]) => n > 1).map(([k, n]) => `${k.slice(0, 60)} ×${n}`)
          // 🔴 2026-11-17(우편함 「표시층 — 작은 판 3」 3) — 「꼭 볼 것」: 접힌 머리가 「…」로 잘림 0 · 펼친 뒤 머리 글자(분류 뺀 나머지)가 본문 첫머리와 같음 0.
          //    위 열쇠(태그·클래스·글자 같음)로는 머리(분류 + 첫 문장) ↔ 본문(원문 전체)이 글자가 달라 안 걸린다.
          const txt = e => ((e && e.innerText) || '').replace(/\s+/g, ' ').trim()
          for (const d of l2.querySelectorAll('.zf12-must details')) {
            const sm = d.querySelector('summary'), cat = txt(sm.querySelector('b'))
            const head = () => { const t = txt(sm); return (cat && t.startsWith(cat) ? t.slice(cat.length) : t).trim() }
            if (!d.open && /…$/.test(head())) out.push(`꼭 볼 것 접힌 머리 잘림: ${head().slice(-30)}`)
            d.open = true
            const h = head().replace(/…$/, ''), raw = txt(d.querySelector('.zf12-raw'))
            if (h.length >= 4 && raw.startsWith(h)) out.push(`꼭 볼 것 펼친 뒤 머리 = 본문 첫머리: ${h.slice(0, 30)}`)
            d.open = false
          }
          return out
        }, [process.env.SIMULATE === 'l2_dup' && i === 0])
        if (r === null) continue
        l2s++
        r.forEach(x => dups.push(`${aid}: ${x}`))
      }
      await page.evaluate(() => { try { applyNoticeFiltersAndRender() } catch (e) {} })
    } catch (e) { err = String(e.message || e).slice(0, 120) }
    if (err) add('l2_dup', '펼친 2층 — 같은 글자 줄 두 번', 'warn', `못 잼(${err})`, '펼친 2층 같은 글자 줄 0')
    else add('l2_dup', '펼친 2층 — 같은 글자 줄 두 번', dups.length || !l2s ? 'fail' : 'pass',
      `카드 ${cards}장 펼침 · 2층 ${l2s} · 같은 줄 ${dups.length}${dups.length ? ': ' + dups.slice(0, 3).join(' / ') : ''}`,
      '열린 카드 앞 12장 2층(.zf12-l2) 안 보이는 글자 줄(태그·클래스·글자가 같은 가장 안쪽 요소) 두 번 0 · 「꼭 볼 것」 접힌 머리 「…」 잘림 0 · 펼친 뒤 머리 = 본문 첫머리 0 · 2층 하나 이상 잼')
  }
  // ⑦-1e 정책 안내 검색 강조(2026-12-30 · 우편함 「1230 표시층 3」 3) — 검색칸을 지우기 단추 감싸개로 두른 PR #824(11-02)부터 약 두 달 동안
  //    강조가 0개였는데 재는 항목이 없어 초록이었다. 검색칸이 있는 열린 카드 앞 3장을 펼쳐 목록에 실제로 있는 낱말을 넣는다 — 강조 1개 이상 · 지우기 단추 뒤 0.
  //    SIMULATE=pol_search 이면 종전 꼴(강조할 칸을 못 찾음)로 잰다(실패해야 맞다).
  {
    let err = null
    const got = [], bad = []
    try {
      await page.evaluate(() => { goMain(2); if (typeof zf3SetView === 'function') zf3SetView('list'); document.getElementById('noticeFilterPanel')?.classList.add('hidden') })
      const ids = await page.evaluate(() => zfOpenNotices(noticeData).slice(0, 12).map(r => String(r.announcement_id)))
      for (const aid of ids) {
        if (got.length >= 3) break
        const cid = await page.evaluate(aid => {
          const rows = noticeData.filter(n => String(n.announcement_id) === aid); renderNoticeList(rows, rows.length, 0)
          const c = document.querySelector(`#notice-list .hcard[data-announcement-id="${CSS.escape(aid)}"]`); if (c) c.click(); return c ? c.dataset.cardId : null
        }, aid)
        if (!cid) continue
        await page.waitForFunction(cid => !!document.querySelector(`#${CSS.escape(cid)} .policy-wrap [data-pol-list]`), cid, { timeout: 8000 }).catch(() => {})
        const r = await page.evaluate(async ([cid, sim]) => {
          const root = document.getElementById(cid), input = root && root.querySelector('.pol-search'), list = root && root.querySelector('[data-pol-list]')
          if (!input || !list) return null   // 정책 행이 10개 아래인 카드는 검색칸이 없다
          const word = (list.textContent.match(/[가-힣]{3,6}/) || [])[0]
          if (!word) return null
          if (sim) input.closest('.zf-clr-wrap').parentElement.querySelectorAll('[data-pol-list],.pol-pinned').forEach(e => { e.removeAttribute('data-pol-list'); e.classList.remove('pol-pinned') })
          const n = () => root.querySelectorAll('mark.zf-hl').length
          input.value = word; input.dispatchEvent(new Event('input', { bubbles: true }))
          await new Promise(r => setTimeout(r, 300))
          const on = n()
          input.parentElement.querySelector('.zf-clr').click()
          await new Promise(r => setTimeout(r, 300))
          return { word, on, off: n() }
        }, [cid, process.env.SIMULATE === 'pol_search'])
        if (!r) continue
        got.push(`${aid} 「${r.word}」 ${r.on} → ${r.off}`)
        if (r.on < 1 || r.off !== 0) bad.push(aid)
      }
      await page.evaluate(() => { try { applyNoticeFiltersAndRender() } catch (e) {} })
    } catch (e) { err = String(e.message || e).slice(0, 120) }
    add('pol_search', '정책 안내 검색 — 넣은 말이 강조되고 지우면 사라진다', err || !got.length ? 'warn' : bad.length ? 'fail' : 'pass',
      err ? `못 잼(${err})` : !got.length ? '검색칸 있는 열린 카드 없음(앞 12장)' : got.join(' · '),
      '검색칸 있는 열린 카드 앞 3장 — 목록에 있는 낱말을 넣으면 강조 1개 이상 · 지우기 단추 뒤 0')
  }
  // ⑦-2 한글 조합 입력(2026-10-13 · 우편함 「코드 — 한글 중복 입력 …」 1 · 원칙 33) — 공고 검색 칸에 실제 조합 이벤트(CDP Input.imeSetComposition →
  //    insertText)로 「부산」을 친다. 두 꼴을 본다:
  //    ⓐ 단어 조합(모바일 입력기처럼 ㅂ → 부 → 붓 → 부사 → 부산을 한 조합으로 · 확정 전) — 확정하기 전에 공고 탭 머리 「조건에 맞는 N건」과 시트 머리줄 수가
  //       칸 value 를 코드로 넣고 그린 기준 수와 같아야 한다(치는 대로 결과가 따라온다 · 빈 칸 수와 달라야 한다).
  //    ⓑ 음절 확정(데스크톱처럼 ㅂ → 부 → 붓 → 「부」 확정 → 사 → 산 → 「산」 확정) — 칸 글자 「부산」(겹침 0).
  //    계기: ① 0건 화면 「빼면 N건」 계산이 칸 value 를 비웠다 되돌려 「ㅂ부붓부사산」(#491) ② 그 고침이 둔 isComposing 건너뜀 + 불리지 않는
  //    oncompositionend 속성 때문에 조합 중 결과가 멈췄다(v206 · 다운님 실사용 「검색어를 쳐도 결과가 안 바뀐다」). 새 문맥 · 이용 기록 송신 막음.
  {
    let value = '', ok = false
    const ictx = await browser.newContext({ viewport: VIEWPORT, serviceWorkers: 'block', locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
    try {
      await ictx.route(/\/rest\/v1\/usage_events(\?|$)/, r => r.fulfill({ status: 201, body: '' }))
      await stubCtx(ictx)
      const ip = await ictx.newPage()
      await withTimeout(ip.goto(SITE + '?ime=' + Date.now(), { waitUntil: 'load', timeout: 60000 }), 75000, '입력 문맥 열기')   // 마흔한째 4 — networkidle 90초 → load + 바깥 시한
      await withTimeout(ip.waitForFunction(() => typeof noticeData !== 'undefined' && noticeData.length > 0 && noticeLoaded, null, { timeout: 60000 }), 70000, '입력 문맥 열기 뒤 목록 기다림')
      await ip.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})   // 마흔한째 4 — 짧은 가라앉음(못 와도 진행 · 목록 다시 그리기 뒤 요소가 떨어지지 않게)
      await ip.evaluate(() => { goMain(2); if (typeof zf3ToggleSheet === 'function') zf3ToggleSheet(true) })
      await ip.waitForTimeout(1200)
      const num = () => ip.evaluate(() => {
        const t = (document.querySelector('#zf3NoticeHead .zf3-lh') || {}).textContent || ''
        const m = t.match(/([\d,]+)건/)
        const sc = (document.querySelector('[data-zf3-sheetcount]') || {}).textContent || ''
        const ms = sc.match(/([\d,]+)건/)
        return { v: document.getElementById('noticeSearchInput').value, n: m ? Number(m[1].replace(/,/g, '')) : null, s: ms ? Number(ms[1].replace(/,/g, '')) : null }
      })
      const n0 = (await num()).n
      await ip.focus('#noticeSearchInput')
      const cdp = await ictx.newCDPSession(ip)
      // ⓐ 단어 조합 — 확정하지 않은 채 잰다
      const wtrace = []
      for (const t of ['ㅂ', '부', '붓', '부사', '부산']) {
        await cdp.send('Input.imeSetComposition', { text: t, selectionStart: t.length, selectionEnd: t.length })
        await ip.waitForTimeout(250)
        wtrace.push(await num())
      }
      const wlast = wtrace[wtrace.length - 1]
      await cdp.send('Input.insertText', { text: '부산' })
      await ip.waitForTimeout(250)
      // 기준 수 — 조합 없이 칸에 「부산」을 넣고 그린 수
      const ref = await ip.evaluate(() => { const i = document.getElementById('noticeSearchInput'); i.value = '부산'; applyNoticeFiltersAndRender(); return null }).then(() => num())
      await ip.evaluate(() => { const i = document.getElementById('noticeSearchInput'); i.value = ''; applyNoticeFiltersAndRender() })
      await ip.waitForTimeout(300)
      await ip.focus('#noticeSearchInput')
      // ⓑ 음절 확정
      const strace = []
      for (const [k, t] of [['c', 'ㅂ'], ['c', '부'], ['c', '붓'], ['i', '부'], ['c', '사'], ['c', '산'], ['i', '산']]) {
        if (k === 'c') await cdp.send('Input.imeSetComposition', { text: t, selectionStart: t.length, selectionEnd: t.length })
        else await cdp.send('Input.insertText', { text: t })
        await ip.waitForTimeout(200)
        strace.push(await ip.evaluate(() => document.getElementById('noticeSearchInput').value))
      }
      const sv = strace[strace.length - 1]
      const live = wlast.v === '부산' && wlast.n != null && wlast.n === ref.n && wlast.n !== n0 && wlast.s === wlast.n
      ok = live && sv === '부산'
      value = `단어 조합(확정 전) 칸 「${wlast.v}」 · 결과 ${wtrace.map(x => x.n).join(' → ')}건(시트 ${wlast.s ?? '없음'}) · 기준 ${ref.n} · 빈 칸 ${n0} / 음절 확정 칸 「${sv}」(단계 ${strace.join(' → ')})`
    } catch (e) {
      value = '못 잼: ' + String(e).slice(0, 160)
    } finally {
      await ictx.close()
    }
    add('ime_ko', '한글 조합 입력 — 공고 검색 칸에 「부산」 · 치는 대로 결과', ok ? 'pass' : (value.startsWith('못 잼') ? 'warn' : 'fail'), value,
      '단어 조합(확정 전)에서 머리·시트 결과 수 = 「부산」 기준 수 ≠ 빈 칸 수 · 음절 확정 칸 글자 「부산」(겹침 0) · 재다 죽으면 경고')
  }
  // ⑫ 감시 둘(2026-11-11 · 우편함 「코드·운영 — 0장 여섯 …」 5 · 설계 「📐 12월 재편」 11절) — ℹ️ 숫자만(판정하지 않는다 · 이슈 없음 · 결과 표로 추이를 본다).
  //    ① title 속성 — 원본 index.html 의 `title="` 수 + JS `.title =` 수(줄어드는 쪽이 목표 · 설계 「title 기대지 않기」) · 배포본 390 공고 탭 DOM 의 [title] 수.
  //    ② 누르는 자리 44px 미만 — axe target-size(24px · AA)는 44px 를 보지 않아 직접 센다. 390 공고 탭 · 첫 보이는 카드 펼친 상태.
  //       대상 = 보이는 a · button · summary · input · select · [role=button] · [onclick] 중 너비나 높이가 44 미만(글 줄 안 링크도 센다 — 숫자를 보고 판정은 표시층).
  try {
    const src = readFileSync(new URL('../../index.html', import.meta.url), 'utf8')
    const srcTitleAttr = (src.match(/\stitle="/g) || []).length
    const srcTitleJs = (src.match(/\.title\s*=(?!=)/g) || []).length
    // ⑫-⑤ 날값 수(2026-11-18 · 우편함 「표시층 — 디자인 2차 1단계」 판정 기준 덧) — 정리한 날값(둥글기 · 글자 크기 · 색)이 다시 흩어지지 않는지 원본 수만 본다(ℹ️ · 판정 0).
    //    둥글기 = border-radius 값에 px·% 날값이 든 곳 · 글자 = font-size:NNpx · 색 = #rgb/#rrggbb(토큰 정의 블록 안 값도 센다 — 추이만 본다).
    {
      const radRaw = (src.match(/border-radius:[^;}"'`]*\d(?:px|%)/g) || []).length
      const fsRaw = (src.match(/font-size:\s*\d+(?:\.\d+)?px/g) || []).length
      const fsSmall = (src.match(/font-size:\s*(?:\d|1[01])(?:\.\d+)?px/g) || []).length
      const hexRaw = (src.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![0-9a-fA-F])/g) || []).length
      extra.watch_raw = { radRaw, fsRaw, fsSmall, hexRaw }
      add('watch_raw', '날값 수(원본 index.html — 둥글기 · 글자 크기 · 색) — 추이(정보)', 'info',
        `둥글기 날값 ${radRaw} · 글자 크기 날값 ${fsRaw}(12px 밑 ${fsSmall}) · 색 #값 ${hexRaw}`,
        '정보 — 판정하지 않는다 · 줄어드는 쪽이 목표(디자인 2차 — 토큰 --r-s/--r-l/--r-pill/--r-round · --t-body/--t-sub/--t-title) · 결과 표로 추이를 본다')
    }
    const tctx = await browser.newContext({ viewport: VIEWPORT, serviceWorkers: 'block', locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
    await tctx.route(/\/rest\/v1\/usage_events(\?|$)/, r => r.fulfill({ status: 201, body: '' }))
    await stubCtx(tctx)
    const tp = await tctx.newPage()
    await withTimeout(tp.goto(SITE + '?watch=' + Date.now(), { waitUntil: 'load', timeout: 60000 }), 75000, '시계 문맥 열기')   // 마흔한째 4 — networkidle 90초 → load + 바깥 시한
    await withTimeout(tp.waitForFunction(() => typeof noticeData !== 'undefined' && noticeData.length > 0, null, { timeout: 60000 }), 70000, '시계 문맥 열기 뒤 목록 기다림')
    await tp.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})   // 마흔한째 4 — 짧은 가라앉음(못 와도 진행 · 목록 다시 그리기 뒤 요소가 떨어지지 않게)
    await tp.evaluate(() => goMain(2)); await tp.waitForTimeout(3500)
    const small = () => {
      const sel = 'a, button, summary, input, select, [role="button"], [onclick]'
      let n = 0, all = 0; const kinds = {}
      for (const el of document.querySelectorAll(sel)) {
        const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue
        let hid = false; for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden') { hid = true; break } } if (hid) continue
        all++
        // 2026-12-07(우편함 「표시층 — ② 상세 밀도 안 A」 5) — 보이는 높이가 아니라 누름 칸으로 잰다: 겹친 ::before/::after(position:absolute)가 더 크면 그 크기.
        let hw = r.width, hh = r.height
        for (const pe of ['::before', '::after']) { const ps = getComputedStyle(el, pe); if (ps.content && ps.content !== 'none' && ps.position === 'absolute') { const pw = parseFloat(ps.width), ph = parseFloat(ps.height); if (pw > hw) hw = pw; if (ph > hh) hh = ph } }
        if (hw < 44 || hh < 44) { n++; const k = el.tagName.toLowerCase() + ((el.getAttribute('class') || '').split(/\s+/).filter(Boolean)[0] ? '.' + el.getAttribute('class').split(/\s+/).filter(Boolean)[0] : ''); kinds[k] = (kinds[k] || 0) + 1 }
      }
      return { n, all, top: Object.entries(kinds).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} ${v}`), titles: document.querySelectorAll('[title]').length }
    }
    // ⑫-④ [style*=] 규칙마다 걸리는 요소 수(2026-11-12 · 우편함 「코드·운영 — 0장 일곱 …」 4 · 토큰 3차 ⑦) — 같은 두 상태(공고 탭 · 첫 카드 펼침).
    //    배포본 스타일시트에서 선택자에 [style*= 가 든 규칙을 골라 querySelectorAll 수를 센다(보임·숨김 가리지 않음 — 그 규칙이 칠 수 있는 요소 수).
    const styleHits = () => {
      const out = []
      for (const sh of document.styleSheets) { let rules; try { rules = sh.cssRules } catch { continue }
        for (const r of rules) if (r.selectorText && r.selectorText.includes('[style*=')) { let n = 0; try { n = document.querySelectorAll(r.selectorText).length } catch { n = -1 } out.push([r.selectorText, n]) } }
      return out
    }
    const listH = await tp.evaluate(styleHits)
    const listS = await tp.evaluate(small)
    // ⑫-⑥ 누르는 자리 겹침 쌍 수(2026-11-19 · 우편함 「코드·운영 — 15장」 · 순위표 6위 · 표시층 2단계 회신 1 ⑦ 2) — ℹ️ 추이만(판정 0).
    //    보이는 누를 것(위 small 과 같은 대상) 두 개의 사각형이 1px 넘게 겹치는 쌍 · 한쪽이 다른 쪽 안에 든 것(조상·자손)은 뺀다.
    const overlap = () => {
      const sel = 'a, button, summary, input, select, [role="button"], [onclick]'
      const els = []
      for (const el of document.querySelectorAll(sel)) {
        const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue
        let hid = false; for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden') { hid = true; break } } if (hid) continue
        els.push([el, r])
      }
      const name = el => el.tagName.toLowerCase() + ((el.getAttribute('class') || '').split(/\s+/).filter(Boolean)[0] ? '.' + el.getAttribute('class').split(/\s+/).filter(Boolean)[0] : '')
      let n = 0; const kinds = {}
      for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
        const [a, ra] = els[i], [b, rb] = els[j]
        if (a.contains(b) || b.contains(a)) continue
        const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left), h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top)
        if (w > 1 && h > 1) { n++; const k = [name(a), name(b)].sort().join(' ↔ '); kinds[k] = (kinds[k] || 0) + 1 }
      }
      return { n, all: els.length, top: Object.entries(kinds).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k, v]) => `${k} ${v}`) }
    }
    const listO = await tp.evaluate(overlap)
    // ⑫-⑦ 390 첫 화면 카드 수 + 글자 폭 +10% 덧입힘(2026-11-19 · 우편함 「코드·운영 — 15장」 · 순위표 5위 · 표시층 2단계 회신 2 ⑦ 1) — ℹ️ 수치만(판정 0).
    //    공고 탭 첫 화면(스크롤 0 · 창 높이 844) 안에 위 끝이 든 보이는 카드(.hcard) 수 · 아래 끝까지 든 수.
    //    덧입힘 = 모든 요소에 letter-spacing +0.1em(한글 한 자 ≈ 1em 이라 글자 폭 +10% 근사 — Windows 글꼴이 같은 글자를 두 줄로 꺾은 꼴 · 11-19 검증) → 다시 잰 뒤 걷는다.
    const fold = () => {
      scrollTo(0, 0)
      const H = innerHeight; let top = 0, full = 0
      for (const c of document.querySelectorAll('.hcard')) {
        if (c.offsetParent === null) continue
        const r = c.getBoundingClientRect(); if (r.height < 1) continue
        if (r.top < H && r.bottom > 0) { top++; if (r.bottom <= H) full++ }
      }
      const first = [...document.querySelectorAll('.hcard')].find(c => c.offsetParent !== null)
      return { top, full, firstH: first ? Math.round(first.getBoundingClientRect().height) : null }
    }
    const fold0 = await tp.evaluate(fold)
    await tp.evaluate(() => { const st = document.createElement('style'); st.id = 'zf-health-wide'; st.textContent = '*{letter-spacing:.1em !important}'; document.head.appendChild(st) })
    await tp.waitForTimeout(500)
    const fold1 = await tp.evaluate(fold)
    await tp.evaluate(() => { document.getElementById('zf-health-wide')?.remove() })
    await tp.waitForTimeout(300)
    await tp.evaluate(() => {
      const c = [...document.querySelectorAll('.hcard')].find(e => e.offsetParent !== null); if (!c) return
      const id = c.getAttribute('data-card-id') || (c.querySelector('[id^="ncard-"]') || {}).id || c.id
      if (typeof toggleDetail === 'function' && typeof cardElFor === 'function' && id) toggleDetail(id, cardElFor(id), 'test'); else c.click()
    })
    await tp.waitForTimeout(5000)
    const detS = await tp.evaluate(small)
    const detO = await tp.evaluate(overlap)
    const detH = await tp.evaluate(styleHits)
    await tctx.close()
    {
      const short = t => t.replace(/html\[data-ui="d3"\]\s*/g, '').replace(/\s+/g, ' ').slice(0, 60)
      const rows = listH.map(([sel, n], i) => ({ sel, list: n, detail: (detH[i] || [])[1] ?? null }))
      const zero = rows.filter(r => r.list === 0 && r.detail === 0)
      extra.watch_style_attr = { rows }
      add('watch_style_attr', '[style*=] 규칙마다 걸리는 요소 수(390 공고 탭 · 카드 펼침) — 정보', 'info',
        `규칙 ${rows.length} · 둘 다 0 ${zero.length}${zero.length ? '(' + zero.map(r => short(r.sel)).join(' · ') + ')' : ''} · `
          + rows.filter(r => !(r.list === 0 && r.detail === 0)).map(r => `${short(r.sel)} ${r.list}/${r.detail}`).join(' · '),
        '정보 — 판정하지 않는다 · 배포본 스타일시트에서 선택자에 [style*= 가 든 규칙 · 공고 탭/첫 카드 펼침 querySelectorAll 수 · 둘 다 0 = 걷어도 되는 후보(다른 화면에서 쓰일 수 있음 — 판정은 표시층)')
    }
    extra.watch_title_target = { srcTitleAttr, srcTitleJs, list: listS, detail: detS }
    add('watch_title', 'title 속성 수(원본 · 390 공고 탭 DOM) — 추이(정보)', 'info',
      `원본 title="" ${srcTitleAttr} · JS .title= ${srcTitleJs} · 공고 탭 DOM [title] ${listS.titles} · 카드 펼침 ${detS.titles}`,
      '정보 — 판정하지 않는다 · 줄어드는 쪽이 목표(설계 11절 「title 기대지 않기」) · 결과 표로 추이를 본다')
    add('watch_target44', '누르는 자리 44px 미만 수(390 공고 탭 · 카드 펼침) — 정보', 'info',
      `공고 탭 ${listS.n}/${listS.all}(${listS.top.join(' · ')}) · 카드 펼침 ${detS.n}/${detS.all}(${detS.top.join(' · ')})`,
      '정보 — 판정하지 않는다 · axe target-size(24px) 밖이라 직접 셈 · 보이는 a·button·summary·input·select·[role=button]·[onclick] 중 누름 칸(겹친 ::before/::after 포함 · 2026-12-07~) 너비나 높이 < 44')
    extra.watch_overlap = { list: listO, detail: detO }
    add('watch_overlap', '누르는 자리 겹침 쌍 수(390 공고 탭 · 카드 펼침) — 정보', 'info',
      `공고 탭 ${listO.n}쌍/${listO.all}개${listO.top.length ? '(' + listO.top.join(' · ') + ')' : ''} · 카드 펼침 ${detO.n}쌍/${detO.all}개${detO.top.length ? '(' + detO.top.join(' · ') + ')' : ''}`,
      '정보 — 판정하지 않는다 · 보이는 a·button·summary·input·select·[role=button]·[onclick] 두 사각형이 1px 넘게 겹치는 쌍(조상·자손 빼고) · 줄어드는 쪽이 목표 · 결과 표로 추이를 본다')
    extra.watch_fold = { base: fold0, wide: fold1 }
    add('watch_fold', '390 첫 화면 카드 수 · 글자 폭 +10% 덧입힘 — 정보', 'info',
      `첫 화면 카드 ${fold0.top}장(끝까지 ${fold0.full}) · 첫 카드 ${fold0.firstH ?? '?'}px → 글자 폭 +10% ${fold1.top}장(끝까지 ${fold1.full}) · 첫 카드 ${fold1.firstH ?? '?'}px`,
      '정보 — 판정하지 않는다 · 공고 탭 스크롤 0 · 창 390×844 안에 위 끝이 든 보이는 .hcard 수(끝까지 든 수) · 덧입힘 = letter-spacing +0.1em(한글 한 자 ≈ 1em — Windows 글꼴 근사) · 2장 밑으로 떨어지는 날을 숫자로 본다')
  } catch (e) {
    add('watch_title', 'title 속성 수(원본 · 390 공고 탭 DOM) — 추이(정보)', 'info', '못 잼: ' + String(e).slice(0, 160), '정보')
    add('watch_overlap', '누르는 자리 겹침 쌍 수(390 공고 탭 · 카드 펼침) — 정보', 'info', '못 잼: ' + String(e).slice(0, 160), '정보')
    add('watch_fold', '390 첫 화면 카드 수 · 글자 폭 +10% 덧입힘 — 정보', 'info', '못 잼: ' + String(e).slice(0, 160), '정보')
    add('watch_target44', '누르는 자리 44px 미만 수(390 공고 탭 · 카드 펼침) — 정보', 'info', '못 잼: ' + String(e).slice(0, 160), '정보')
  }
  // ⑫-④ 느린 망 로드 순서 — 둘째·셋째 <script> 사이 8초 멈춤(2026-11-12 · 우편함 「코드·운영 — 🔴 LH 목록 마감 … + 0장」 3 · #990 ⑦)
  //    재현 꼴 그대로: 이 실행의 저장소 index.html 을 러너 안 로컬 서버가 「zf3Real 을 정의하는 <script> 바로 앞」까지 보내고 8초 쉰 뒤 나머지를 보낸다.
  //    목록 등 공개 RPC 는 운영 anon 응답 그대로(읽기) · 이용 기록 송신은 받아 끝낸다 · 서비스 워커 막음. PR(브랜치 index.html) · 배포 뒤(main) 둘 다 돈다.
  //    통과 = 페이지 오류(pageerror) 0 ∧ 「공고 데이터를 불러오지 못했어요」 0 ∧ 공고 카드 > 0. 멈춤 동안 목록 응답이 왔는지(재현 조건)를 값에 적는다.
  //    🔴 실패 = health-screen 이슈(안 멈춤 · gate.mjs 밖). #990 이전 판(main 2c1556d 전)은 이 조건에서 카드 0 · ReferenceError 였다(#990 회신 재현).
  try {
    const http = await import('node:http')
    const root = new URL('../../', import.meta.url).pathname
    const html = readFileSync(root + 'index.html', 'utf8')
    const zi = html.indexOf('const zf3Real')
    const cut = zi < 0 ? -1 : html.lastIndexOf('<script>', zi)
    if (cut < 0) throw new Error('zf3Real 을 정의하는 <script> 를 찾지 못함')
    let htmlDone = 0
    const srv = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html'
      if (p === '/index.html') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
        res.write(html.slice(0, cut))
        setTimeout(() => { res.end(html.slice(cut)); htmlDone = Date.now() }, 8000)
        return
      }
      const f = root + p.replace(/^\/+/, '')
      let body = null; try { body = readFileSync(f) } catch {}
      if (!body || p.includes('..')) { res.writeHead(404); return res.end() }
      res.writeHead(200, { 'content-type': { '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.css': 'text/css' }[p.slice(p.lastIndexOf('.'))] || 'application/octet-stream' })
      res.end(body)
    })
    await new Promise(r => srv.listen(0, '127.0.0.1', r))
    const sctx = await browser.newContext({ viewport: VIEWPORT, serviceWorkers: 'block', locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
    await sctx.route(/\/rest\/v1\/usage_events(\?|$)/, r => r.fulfill({ status: 201, body: '' }))
    const sp = await sctx.newPage()
    const perrs = []; sp.on('pageerror', e => perrs.push(String(e.message || e).slice(0, 120)))
    let listAt = 0
    sp.on('response', r => { if (/\/rpc\/get_announcements_deduped/.test(r.url()) && !listAt) listAt = Date.now() })
    const t0 = Date.now()
    await sp.goto(`http://127.0.0.1:${srv.address().port}/?stall=${t0}`, { waitUntil: 'load', timeout: 90000 })
    await sp.waitForFunction(() => (typeof noticeData !== 'undefined' && noticeData.length > 0 && document.querySelectorAll('.hcard').length > 0)
      || /공고 데이터를 불러오지 못했어요/.test(document.body.innerText), null, { timeout: 60000 }).catch(() => {})
    await sp.waitForTimeout(1500)
    const st = await sp.evaluate(() => ({ cards: document.querySelectorAll('.hcard').length, fail: /공고 데이터를 불러오지 못했어요/.test(document.body.innerText) }))
    await sctx.close(); srv.close()
    const during = listAt && htmlDone ? listAt < htmlDone : null
    const ok = perrs.length === 0 && !st.fail && st.cards > 0
    extra.stall8 = { cut, cards: st.cards, fail: st.fail, pageerrors: perrs, list_before_html_end: during }
    add('stall8_load', '느린 망 — 둘째·셋째 <script> 사이 8초 멈춤에도 목록이 그려지나', ok ? 'pass' : 'fail',
      `카드 ${st.cards} · 오류 상자 ${st.fail ? '있음' : '0'} · 페이지 오류 ${perrs.length}${perrs.length ? '(' + perrs[0] + ')' : ''} · 멈춤 중 목록 응답 ${during === null ? '모름' : during ? '옴' : '안 옴(재현 조건 아님)'}`,
      '로컬 서버가 zf3Real <script> 앞에서 8초 쉼 · 페이지 오류 0 ∧ 오류 상자 0 ∧ 카드 > 0(#990 고침이 지키는 것)')
  } catch (e) {
    add('stall8_load', '느린 망 — 둘째·셋째 <script> 사이 8초 멈춤에도 목록이 그려지나', 'warn', '못 잼: ' + String(e).slice(0, 160), '재다 죽으면 경고')
  }
  // ⑫-③ 유형 색이 유형 띠·점 밖에 쓰이는 자리(2026-11-12 · 우편함 「코드·운영 — …21026 마감 원인·고침 + 커트라인 공급 이력 …」 5 · #980 ⑦ 1)
  //    — ℹ️ 숫자만(판정하지 않는다 · 이슈 없음). 원본 index.html 을 읽기만 한다 · 규칙은 ln-watch.mjs 머리 주석.
  try {
    const { lnWatch } = await import('./ln-watch.mjs')
    const w = lnWatch(readFileSync(new URL('../../index.html', import.meta.url), 'utf8'))
    extra.watch_ln = w
    add('watch_ln_color', '유형 색(--ln-*)이 유형 띠·점 밖에 쓰이는 규칙 수 — 정보', 'info',
      `밖 ${w.out}(${w.outSel.slice(0, 4).join(' · ')}) · 띠·점 ${w.band} · 날값 ${w.raw} · zf3Recolor 짝 ${w.recolorPairs} · style*= 칩 규칙 ${w.chipRules}`,
      '정보 — 판정하지 않는다 · 밖 = var(--ln-<이름>)을 곧바로 쓰는 CSS 규칙(var(--ln,…) 대체값 제외) · 날값 = 토큰 정의 밖 #값 · 줄어드는 쪽이 목표(#980 ⑦ 1)')
  } catch (e) {
    add('watch_ln_color', '유형 색(--ln-*)이 유형 띠·점 밖에 쓰이는 규칙 수 — 정보', 'info', '못 잼: ' + String(e).slice(0, 160), '정보')
  }
  // ⑧ 접근성(axe-core · 2026-10-12 · 우편함 「코드 — Claude Code 장비 정비」 1) — 여섯 상태(2026-10-13 매칭 결과 더함)를 따로 열어 재고 기준선(a11y-baseline.json)과 견준다.
  //    🔴 critical ≥ 1 은 실패(fail — 이슈가 열린다 · 2026-10-13 claude.ai 판정으로 승격 · 기준선은 같은 날 배포 v201 다섯 상태 0 으로 다시 씀).
  //    기준선보다 늘어난 serious 이하는 여전히 경고다. 패키지가 없거나 재다 죽어도 warn 이다 — 나머지 점검을 실패로 만들지 않는다.
  //    기준선을 새로 쓰는 것은 claude.ai 판정 뒤에만(a11y.mjs --write-baseline).
  // 🔵 2026-12-01(우편함 「코드·운영 — 마흔둘째」 2) — 무거운 둘(접근성 약 47초 · 블록 줄 약 109초 = 화면 점검의 절반)은 push(병합 뒤 배포본) 실행에서 뺀다.
  //    매일 실행(pg_cron workflow_dispatch) · 수동 · 화면 파일을 고친 PR(pull_request — 그 PR head 를 잰다)에서는 그대로 돈다 — 화면을 바꾼 PR 은 병합 전에 둘을 거친다.
  //    push 에서는 ⏭(skip) 한 줄로 남긴다. SCREEN_EVENT 가 비면(로컬) 돈다.
  const HEAVY_ON = process.env.SCREEN_EVENT !== 'push'
  const HEAVY_SKIP = '이 실행은 돌지 않는다(push — 병합 뒤 배포본) · 매일 실행·수동·화면 파일 PR 에서 돈다(마흔둘째 2)'
  if (!HEAVY_ON) add('a11y', '접근성(axe-core · WCAG 2.1 A·AA) — 기준선보다 늘었나', 'skip', HEAVY_SKIP, '매일·PR·수동 실행에서 잰다')
  else try {
    const a11yMod = await import('./a11y.mjs')
    const { measure, compare, loadBaseline } = a11yMod
    const AxeBuilder = (await import('@axe-core/playwright')).default
    // 🔵 2026-11-22(우편함 「표시층 — 화면 점검 가볍게」 1·2) — 여섯 상태를 쪽 둘에서(a11y.mjs measure 'shared') · 목록은 이 실행 캐시 대역
    const got = await measure(browser, SITE + '?a11y=' + Date.now(), { AxeBuilder, prepCtx: stubCtx })
    const c = compare(got, loadBaseline())
    // 🔵 2026-12-01(서른여덟째 4) — 카드 펼침 상태가 편 카드(고정 표본 · 없으면 첫 카드 대체) 한 줄
    const dc = a11yMod.lastDetailCard
    extra.a11y = { states: got, increased: c.increased, detail_card: dc }
    add('a11y', '접근성(axe-core · WCAG 2.1 A·AA) — 기준선보다 늘었나', c.status,
      `${c.value} · 카드 펼침 = ${dc ? dc.id + (dc.fallback ? '(⚠️ 고정 표본 없음 — 첫 카드로 대체)' : '(고정 표본)') : '못 엶'}`,
      '여섯 상태(390 추천 · 390 공고 탭 · 390 카드 펼침(고정 표본 a11y.mjs DETAIL_SAMPLE) · 1280 공고 탭 · 390 어둡게 · 390 매칭 결과) critical 0(넘으면 실패) · 규칙별 위반 요소 수 ≤ 기준선 + max(3, 20%) · 새 규칙 0(넘으면 경고)')
  } catch (e) {
    add('a11y', '접근성(axe-core · WCAG 2.1 A·AA) — 기준선보다 늘었나', 'warn', '못 잼: ' + String(e).slice(0, 200), '처음엔 경고만')
  }
  // ⑧-2 블록 줄 ↔ 펼친 묶음 합(2026-12-01 · 우편함 「코드·운영 — 서른여덟째」 3 · block-line.mjs 머리 주석) — 새 문맥(390 · 목록 캐시 대역)에서
  //    열린 목록의 다단지 카드를 차례로 펴고 블록마다 펼쳐 화면 함수로 합을 낸다. 다르면 ⚠️(안 멈춤 · 이슈 없음) · 첫 값(2026-12-01 로컬) 카드 29 · 견줌 97 · 다름 0.
  //    SIMULATE=block_line 이면 첫 견줌 하나를 일부러 어긋나게(⚠️ 가 나야 맞다). 약 2.5분.
  stage = '블록 줄 대조'
  if (!HEAVY_ON) add('block_line', '블록 줄 ↔ 펼친 묶음 합(열린 다단지 카드)', 'skip', HEAVY_SKIP, '매일·PR·수동 실행에서 잰다')
  else {
    let bctx = null
    try {
      bctx = await browser.newContext({ viewport: VIEWPORT, serviceWorkers: 'block', locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
      await bctx.route(/\/rest\/v1\/usage_events(\?|$)/, r => r.fulfill({ status: 201, body: '' }))
      await stubCtx(bctx)
      const bp = await bctx.newPage()
      await withTimeout(bp.goto(SITE + '?blockline=' + Date.now(), { waitUntil: 'load', timeout: 60000 }), 75000, '블록 줄 문맥 열기')   // 마흔한째 4 — networkidle 90초 → load + 바깥 시한
      await withTimeout(bp.waitForFunction(() => typeof noticeData !== 'undefined' && noticeData.length > 0, null, { timeout: 60000 }), 70000, '블록 줄 문맥 열기 뒤 목록 기다림')
      await bp.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})   // 마흔한째 4 — 짧은 가라앉음(못 와도 진행 · 목록 다시 그리기 뒤 요소가 떨어지지 않게)
      await bp.evaluate(() => goMain(2)); await bp.waitForTimeout(3000)
      const r = await withTimeout(bp.evaluate(BLOCK_LINE_FN, { sim: process.env.SIMULATE === 'block_line' }), 300000, '블록 줄 대조')
      extra.block_line = r
      const j = judgeBlockLines(r)
      add('block_line', '블록 줄 ↔ 펼친 묶음 합(열린 다단지 카드)', j.status, j.value,
        '다름 0 — 상세 블록 줄의 수(예비 N명 · 모집 N세대) = 그 블록을 펼친 세대 묶음 머리 수 합(화면 함수 buildHousingUnitList·zfReserveOnly 그대로) · 넘으면 ⚠️ 경고만')
    } catch (e) {
      add('block_line', '블록 줄 ↔ 펼친 묶음 합(열린 다단지 카드)', 'warn', '못 잼: ' + String(e).slice(0, 160), '못 재면 경고만')
    } finally { if (bctx) await bctx.close().catch(() => {}) }
  }
  // ⑨ 첨부 미리보기(Drive 썸네일 · 2026-10-12 · D-3 단계 c 「썸네일 저장소」 판단) — 화면 갤러리는 공개 끝점
  //    drive.google.com/thumbnail 을 <img> 로 부른다. 공식 API 가 아니라 Google 이 바꾸거나 막으면 갤러리가 자리표시자로만
  //    남고(extrasThumbFailed) 아무도 모른다 — 그 신호. 무작위 10장 중 image/* 200 이 8장 미만이면 경고(이슈를 열지 않는다).
  //    404 가 나는 파일이 원래 있다(2026-09-13 전수 1,126 중 2 — 60MB 넘는 팸플릿 PDF). 이 경고가 서면 Supabase Storage 썸네일로 옮길 때다.
  try {
    const rows = await sqlRead(`select substring(file_url from '/file/d/([^/?]+)') fid from announcement_extras
      where file_url like '%drive.google.com/file/d/%' order by random() limit 10`)
    let ok = 0
    const bad = []
    for (const { fid } of rows) {
      try {
        const r = await fetch(`https://drive.google.com/thumbnail?id=${fid}&sz=w300`, { signal: AbortSignal.timeout(15000) })
        if (r.ok && /^image\//.test(r.headers.get('content-type') || '')) ok++
        else bad.push(`${fid.slice(0, 8)}…:${r.status}`)
      } catch (e) { bad.push(`${fid.slice(0, 8)}…:${String(e.name || e).slice(0, 20)}`) }
    }
    extra.drive_thumb = { n: rows.length, ok, bad }
    add('drive_thumb', '첨부 미리보기(Drive 썸네일 끝점)가 그림을 주나', rows.length && ok >= Math.ceil(rows.length * 0.8) ? 'pass' : 'warn',
      `${ok}/${rows.length}${bad.length ? ' · ' + bad.slice(0, 3).join(' ') : ''}`, '무작위 10장 중 image/* 200 이 8장 이상 — 미만이면 경고만')
  } catch (e) {
    add('drive_thumb', '첨부 미리보기(Drive 썸네일 끝점)가 그림을 주나', 'warn', '못 잼: ' + String(e).slice(0, 200), '경고만')
  }
  // 🔵 2026-11-26(우편함 「코드·운영 — 스물여덟째」 1 · 원칙 33) — 겉 일정 줄 세 꼴(같은 날짜 역 두 번 0 · 「오늘 …까지」는 ◉ 옆 한 곳 · 「YYYY-MM-DD ~ YYYY-MM-DD」 시작 > 끝 0)을
  //    시계 두 벌로 잰다 — 접수 끝 시각 앞(오늘 10:00 KST)과 뒤(오늘 23:30 KST). #1311 「끝 시각 뒤 차수 역 걷기」 고장은 뒤 벌에서만 났다.
  //    기대값은 셋 다 0(when-line.mjs · 시험 when-line.test.mjs). 걸리면 ⚠️(경고만 · gate.mjs 밖 · 이슈 0) · 못 재면 ⚠️. SIMULATE=when_line 이면 앞 벌 첫 쪽에 세 꼴을 넣는다(⚠️ 여야 맞다).
  try {
    const kd = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10)
    const passes = []
    for (const [label, hm] of [['앞', '10:00'], ['뒤', '23:30']]) {
      const wctx = await browser.newContext({ viewport: VIEWPORT, serviceWorkers: 'block', locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
      await wctx.route(/\/rest\/v1\/usage_events(\?|$)/, r => r.fulfill({ status: 201, body: '' }))
      await stubCtx(wctx)
      const wp = await wctx.newPage()
      await wp.clock.setFixedTime(new Date(`${kd}T${hm}:00+09:00`))
      await withTimeout(wp.goto(SITE + '?when=' + Date.now(), { waitUntil: 'load', timeout: 60000 }), 75000, '언제 줄 문맥 열기')   // 마흔한째 4 — networkidle 90초 → load + 바깥 시한
      await withTimeout(wp.waitForFunction(() => typeof noticeData !== 'undefined' && noticeData.length > 0, null, { timeout: 60000 }), 70000, '언제 줄 문맥 열기 뒤 목록 기다림')
      await wp.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})   // 마흔한째 4 — 짧은 가라앉음(못 와도 진행 · 목록 다시 그리기 뒤 요소가 떨어지지 않게)
      await wp.evaluate(() => goMain(2)); await wp.waitForTimeout(3000)
      const rows = []
      for (let pg = 1; pg <= MAX_PAGES; pg++) {
        if (pg > 1) {
          const ok = await wp.evaluate(pg => { const b = [...document.querySelectorAll('button')].find(b => b.offsetParent !== null && b.innerText.trim() === String(pg)); if (!b) return false; b.click(); return true }, pg)
          if (!ok) break
          await wp.waitForTimeout(1500)
        }
        await wp.waitForFunction(() => typeof zfPostNotices === 'undefined' || zfPostNotices.loaded, null, { timeout: 20000 }).catch(() => {})
        await wp.waitForTimeout(500)
        if (process.env.SIMULATE === 'when_line' && label === '앞' && pg === 1) await wp.evaluate(WHEN_LINE_BREAK_FN)
        rows.push(...await wp.evaluate(WHEN_LINE_FN))
      }
      await wctx.close()
      passes.push({ label, at: `${kd.slice(5)} ${hm}`, j: judgeWhenLines(rows) })
    }
    extra.when_line = passes
    const s = whenLineSummary(passes)
    add('when_line', '겉 일정 줄 — 같은 날짜 두 번 · 오늘 자리 · 거꾸로 기간(시계 앞·뒤 두 벌)', s.status, s.value,
      '0 · 0 · 0(열린 카드 · 두 벌 모두) — 날짜 보이는 역끼리 같은 날짜 0 · 「오늘 …까지」는 ◉ 역 바로 옆 한 곳 · 「YYYY-MM-DD ~ YYYY-MM-DD」 시작 ≤ 끝 · 시계 = 오늘 10:00 · 23:30 KST · 걸리면 ⚠️(경고만)')
  } catch (e) {
    add('when_line', '겉 일정 줄 — 같은 날짜 두 번 · 오늘 자리 · 거꾸로 기간(시계 앞·뒤 두 벌)', 'warn', '못 잼: ' + String(e).slice(0, 160), '경고만')
  }
  // ⑪ 빈 탭(2026-10-18 · 우편함 「코드·운영 — 게이트 재는 장치」 ② · 런칭 게이트 G5 「다섯 탭 중 빈 탭 0」) — 비로그인으로 새 쪽을 열고
  //    다섯 탭을 goMain(i)로 하나씩 연다. 3초 뒤 #main{i}의 보이는 글자가 없으면 빈 탭이다. 「없어요·없습니다」 꼴(빈 상태)이면
  //    그 탭 안에 누를 것(단추·링크)이 있어야 한다 — 무엇이 없고 다음에 무엇을 하라는 안내 없이 「없어요」만이면 빈 탭으로 친다.
  //    받는 중 표시(「불러오는 중」 등)는 빈 탭이 아니다(목록이 찬 뒤 연다 — 받는 중을 「없어요」로 말하면 위 규칙에 걸린다).
  //    로그인·저장 0 상태는 여기서 재지 않는다(점검은 비로그인 — 실사용 회차 몫). 실패는 안 멈춤(gate.mjs 밖 · health-screen 이슈).
  try {
    const tp = await ctx.newPage()
    await stubCtx(tp)   // 쪽 단위 대역(같은 문맥의 측정용 첫 열기 page 에는 걸리지 않는다)
    await withTimeout(tp.goto(SITE + '?health=' + Date.now(), { waitUntil: 'load', timeout: 60000 }), 75000, '값 조건 문맥 열기')   // 마흔한째 4 — networkidle 90초 → load + 바깥 시한
    await withTimeout(tp.waitForFunction(() => typeof noticeData !== 'undefined' && noticeData.length > 0, null, { timeout: 60000 }), 70000, '값 조건 문맥 열기 뒤 목록 기다림')
    await tp.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})   // 마흔한째 4 — 짧은 가라앉음(못 와도 진행 · 목록 다시 그리기 뒤 요소가 떨어지지 않게)
    const tabs = []
    for (const i of [1, 2, 3, 4, 5]) {
      await tp.evaluate(n => goMain(n), i)
      await tp.waitForTimeout(3000)
      tabs.push(await tp.evaluate(n => {
        const el = document.getElementById('main' + n)
        const name = ((document.getElementById('m' + n) || {}).innerText || String(n)).replace(/\s+/g, ' ').trim()
        if (!el || el.classList.contains('hidden')) return { n, name, chars: 0, why: '탭이 안 열림' }
        const text = (el.innerText || '').replace(/\s+/g, ' ').trim()
        const empty = /없어요|없습니다/.test(text)
        const act = [...el.querySelectorAll('button, a[href], [onclick], [role=button]')].filter(b => b.offsetParent !== null).length
        const why = !text ? '보이는 글자 0' : (empty && act === 0 ? '「없어요」인데 누를 것 0' : '')
        return { n, name, chars: text.length, empty, act, why }
      }, i))
    }
    // 🔵 2026-11-22(우편함 「표시층 — 화면 점검 가볍게」 4 · 💡 승인 11-22) — 카드 겉 「얼마」 줄의 짧은 말(.zf12-cond) 세 갈래 — 두 조건 · 가·나군별 · 소득 구간별.
    //    새 공고에서 처음 설 때 글자가 셋 밖이거나 줄이 상자 밖으로 넘치면 ⚠️ · 아니면 ℹ️(갈래별 수). 새 조회 0 — 이 쪽이 이미 받은 응답으로 그린 카드만 읽는다.
    try {
      await tp.evaluate(() => goMain(2))
      await tp.waitForTimeout(4000)
      const cond = await tp.evaluate(() => {
        const ok = ['· 두 조건', '· 가·나군별', '· 소득 구간별']
        const out = { n: 0, kinds: {}, bad: [] }
        document.querySelectorAll('.zf12-card [data-sum-for] .zf12-cond').forEach(el => {
          if (el.offsetParent === null) return
          out.n++
          const t = (el.textContent || '').replace(/\s+/g, ' ').trim()
          // 넘침 = 짧은 말 자체가 상자 안쪽 오른끝 밖으로 나감(상자는 nowrap · 말줄임 — 뒤에 붙는 회차 꼬리는 셈 밖)
          const box = el.parentElement, br = box ? box.getBoundingClientRect() : null
          const over = !!br && el.getBoundingClientRect().right > br.right - (parseFloat(getComputedStyle(box).paddingRight) || 0) + 0.5
          const aid = (el.closest('[data-sum-for]') || {}).getAttribute?.('data-sum-for') || ''
          if (ok.includes(t)) out.kinds[t.slice(2)] = (out.kinds[t.slice(2)] || 0) + 1
          if (!ok.includes(t) || over) out.bad.push(`${aid.slice(-5)} 「${t.slice(0, 20)}」${over ? ' 넘침' : ''}`)
        })
        return out
      })
      extra.price_cond = cond
      add('price_cond', '얼마 줄 짧은 말(두 조건 · 가·나군별 · 소득 구간별) — 글자·넘침', cond.bad.length ? 'warn' : 'info',
        cond.bad.length ? `${cond.bad.length}/${cond.n}: ${cond.bad.slice(0, 4).join(' / ')}`
          : (cond.n ? Object.entries(cond.kinds).map(([k, v]) => `${k} ${v}`).join(' · ') : '보이는 짧은 말 0'),
        '390 공고 탭 첫 쪽 카드 · 글자가 셋 중 하나 ∧ 짧은 말이 상자 안(말줄임에 잘리지 않음) — 어긋나면 ⚠️(경고만 · 이슈 0) · 새 조회 0')
    } catch (e) {
      add('price_cond', '얼마 줄 짧은 말(두 조건 · 가·나군별 · 소득 구간별) — 글자·넘침', 'warn', '못 잼: ' + String(e).slice(0, 160), '경고만')
    }
    await tp.close()
    extra.empty_tabs = tabs
    const bad = tabs.filter(t => t.why)
    add('empty_tabs', '빈 탭(비로그인 다섯 탭 · 런칭 게이트 G5)', bad.length === 0 ? 'pass' : 'fail',
      bad.length ? bad.map(t => `${t.name}: ${t.why}`).join(' / ')
        : tabs.map(t => `${t.name} ${t.chars}자${t.empty ? '(빈 상태 · 누를 것 ' + t.act + ')' : ''}`).join(' · '),
      '다섯 탭 모두 3초 뒤 보이는 글자 > 0 · 「없어요」 꼴이면 탭 안에 누를 것 ≥ 1 — 로그인·저장 0 상태는 재지 않는다')
  } catch (e) {
    add('empty_tabs', '빈 탭(비로그인 다섯 탭 · 런칭 게이트 G5)', 'warn', '못 잼: ' + String(e).slice(0, 200), '다섯 탭을 열어 잰다(못 재면 경고만)')
  }
} catch (e) {
  await addRunner(String(e).slice(0, 400), '점검 스크립트가 끝까지 돈다', e)
} finally {
  await browser.close()
}
// 목록 RPC 셈(2026-11-22 · 기록만) — main = 측정용 첫 열기가 운영에서 받은 수 · seeded = 캐시에 심은 수 ·
//   stub_upstream = 대역이 캐시에 없어 운영으로 보낸 수(인자가 다른 호출 · 심지 못한 쪽) · stub_hits = 캐시로 돌려준 수. 느린 망 8초(stall8)는 셈 밖(운영 그대로 1회).
extra.list_rpc = { main: listCount.main, seeded: listCount.seeded, stub_contexts: listCount.stubs.length,
  stub_upstream: listCount.stubs.reduce((a, i) => a + i.upstream, 0), stub_hits: listCount.stubs.reduce((a, i) => a + i.hits, 0) }
console.log('목록 RPC 셈', JSON.stringify(extra.list_rpc))
// ③ 콘솔 오류
extra.console_errors = consoleErrors
// 🔵 2026-12-01(서른일곱째 4) — 「경로 느림」(runner ⚠️)으로 가른 실행은 목록을 못 받은 화면이라 콘솔 오류도 그 증상이다(목록 요청 실패 · 「필터 초기화 실패」) — ⏭ 재지 못함.
if (extra.blind_reason === 'path_slow') add('console', '콘솔 오류(카카오맵 제외)', 'skip', `경로 느림 실행 — 재지 못함(오류 ${consoleErrors.length}줄은 결과 파일 console_errors)`, '0')
// 🔵 2026-12-16(Ⓑ) — 콘솔 오류가 화면의 「카카오맵 SDK 로드 실패」 줄뿐이면 ⚠️ 경고(지도만 빠진다 · 바깥 SDK 축) — 다른 줄이 하나라도 끼면 종전대로 ❌.
//    줄을 아예 빼지 않는다(진짜 지도 고장을 놓친다) · SDK 요청 응답·실패는 아래 kakao_sdk 한 줄과 결과 파일 extra.kakao_sdk 로 본다.
const sdkOnly = consoleErrors.length > 0 && consoleErrors.every(x => KAKAO_SDK_FAIL_RE.test(x))
extra.kakao_sdk = kakaoSdk.map(k => ({ url: k.url, page: k.page, status: k.status, failure: k.failure, ms: k.ms == null ? null : k.ms, pending: k.ms == null }))
extra.console_sdk_only = sdkOnly
if (extra.blind_reason === 'path_slow') add('console', '콘솔 오류(카카오맵 제외)', 'skip', `경로 느림 실행 — 재지 못함(오류 ${consoleErrors.length}줄은 결과 파일 console_errors)`, '0')
else add('console', '콘솔 오류(카카오맵 제외)', consoleErrors.length === 0 ? 'pass' : sdkOnly ? 'warn' : 'fail',
  consoleErrors.length ? `${consoleErrors.length}${sdkOnly ? '(카카오맵 SDK 로드 실패 줄뿐 — 지도 축)' : ''}: ${consoleErrors.slice(0, 2).join(' / ')}` : 0,
  '0 — 「카카오맵 SDK 로드 실패」 줄뿐이면 ⚠️ 경고(아래 SDK 요청 줄) · 다른 줄이 끼면 ❌')
{
  const fmt = k => `${k.status != null ? k.status : (k.failure || (k.ms == null ? '응답 없음(점검 끝까지)' : '?'))} · ${k.ms == null ? '-' : k.ms + 'ms'}`
  add('kakao_sdk', '카카오맵 SDK 요청(dapi.kakao.com sdk.js) — 상태 코드 또는 실패 사유 · 걸린 시간(기록)', 'info',
    kakaoSdk.length ? `${kakaoSdk.length}건: ${kakaoSdk.slice(0, 4).map(fmt).join(' / ')}` : '요청 0건',
    '기록만 — 콘솔 「SDK 로드 실패」가 느림인지 요청 실패인지 가르는 근거(extra.kakao_sdk)')
}

// ⑫ 실행 요약 DB 한 줄(2026-10-18 · 우편함 「코드·운영 — 게이트 재는 장치」 ① · 런칭 게이트 G1 화면) — 운영 점검과 같은 길
//    public.ops_health_record(jsonb)에 kind='screen' 으로 넘긴다: 실행 요약 1행은 ops_health_runs, 경고·실패 항목은 ops_health_findings(30일).
//    claude.ai 가 SQL 로 G1 화면 쪽을 잰다(docs/launch-gates.sql). 기록이 실패하면 ⚠️ 하나를 더한다(판정은 결과 파일·이슈가 그대로 낸다).
{
  const run_url = process.env.GITHUB_SERVER_URL && process.env.GITHUB_RUN_ID
    ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` : null
  const all = checks.map(c => ({ id: c.id, name: c.name, status: c.status, value: String(c.value ?? '') }))
  // 🔵 2026-11-03(우편함 「코드·운영 — 로그인 결과 DB 기록 · 이슈 머리 · 찜 바퀴 …」 A ①) — health-screen 워크플로는 SCREEN_RECORD_DEFER=1 로
  //    기록을 마무리 단계(screen-finish.mjs)로 미룬다: 로그인 흐름 결과(login_walk)까지 한 행에 싣기 위해서다(그 전에는 로그인 실패가 DB 에 안 실렸다).
  if (process.env.SCREEN_RECORD_DEFER === '1') console.log('실행 요약 DB 기록은 마무리 단계(screen-finish.mjs)가 한다')
  else try {
    const n = await recordFindings({ kind: 'screen', at: new Date().toISOString(), run_url, ref: process.env.GITHUB_REF_NAME || null, simulate: process.env.SIMULATE || null, checks: all })
    console.log(`경고·실패 기록 ${n}행(kind=screen)`)
  } catch (e) {
    add('findings_log', '실행 요약·경고·실패 DB 기록(ops_health_runs kind=screen)', 'warn', String(e).slice(0, 200), '기록 실패는 ⚠️ 경고만 — 판정은 결과 파일·이슈가 낸다')
  }
}

tagAxis()
report('screen', 'A. 화면 점검', checks, extra)
