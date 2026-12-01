// ㉔·㉕ 열린 카드 데이터 빈칸 둘(2026-10-22 · 우편함 「코드·운영 — A(G3 감시 덧): ⚠️ 두 줄 …」 1·2 · 조사 「모르는 값」 회신 4).
//    화면은 빈 칸을 「모름」이 아니라 확정 문구로 말할 수 있다 — ㉔ 자격 표 supply_form NULL → 자격 머리를 「일반」으로 지음(…20930 기장군) ·
//    ㉕ 전세 아닌데 monthly_rent NULL → 종전 화면은 「월세없음」(2026-10-30 #780 뒤 「확인 필요」). 화면 쪽 고침과 따로 데이터 빈칸 자체를 알린다.
//    열린 묶음 = 열린 행(apply_end ≥ 오늘 KST ∧ 숨김 아님 ∧ 제목 조기 마감 아님)의 저장 제목 키(title_dedup_key)와 같은 키의 행 전부 —
//    🔴 목록 함수(get_announcements_deduped)를 부르지 않는다(L0 자원 · 같은 게시물 링크·회차 날짜 꼬리는 세지 않는 근사 — G2 식 「열린 카드」와 같은 축).
//    🔴 ⚠️ 경고만 · gate.mjs HARD 밖(안 멈춤) · SQL 실패는 ⚠️ 점검 불능(blind) — lh_list_gone 과 같은 처리.
const OPEN_GROUP = `
with ok as materialized (select distinct a.title_dedup_key k from public.announcements a
        where a.apply_end >= (now() at time zone 'Asia/Seoul')::date and a.hidden_from_listing is not true and a.title not like '%조기%마감%'),
     g as materialized (select a.announcement_id, a.title, a.housing_type from public.announcements a join ok on ok.k = a.title_dedup_key)`

// 🔵 2026-11-16(우편함 「코드·운영 — 단지 도로명·좌표 표 …」 0장 ① · claude.ai 판정) — 원문에 공급 형태 구분이 아예 없는 공고는 supply_form 을 비운 것이
//    원문 충실이다. 그 공고는 경고 셈(n) 밖 exempt 로 따로 세어 ℹ️ 로 보인다 · 공고마다 근거(원문 쪽·문장)를 함께 적는다 · 더할 때는 판정을 받은 뒤.
export const ELIG_FORM_EXEMPT = [
  { id: '2015122300021004', why: '파주시 중소기업체 기관공급(행복주택) — 공고문 p.3 「우선공급은 없습니다」 · 원문에 공급 형태 구분 없음(claude.ai 판정 2026-11-16)' },
]
const EXEMPT_IDS = `array[${ELIG_FORM_EXEMPT.map(x => `'${x.id}'`).join(', ')}]::text[]`
export const ELIG_FORM_NULL_SQL = `${OPEN_GROUP}
select json_build_object('groups', (select count(*) from ok),
  'rows', (select count(*) from public.eligibility_criteria e join g using (announcement_id)),
  'n', (select count(*) from public.eligibility_criteria e join g using (announcement_id) where e.supply_form is null and e.announcement_id <> all(${EXEMPT_IDS})),
  'ids', (select coalesce(json_agg(distinct e.announcement_id), '[]'::json) from public.eligibility_criteria e join g using (announcement_id) where e.supply_form is null and e.announcement_id <> all(${EXEMPT_IDS})),
  'exempt', (select count(*) from public.eligibility_criteria e join g using (announcement_id) where e.supply_form is null and e.announcement_id = any(${EXEMPT_IDS})),
  'exempt_ids', (select coalesce(json_agg(distinct e.announcement_id), '[]'::json) from public.eligibility_criteria e join g using (announcement_id) where e.supply_form is null and e.announcement_id = any(${EXEMPT_IDS}))) j`

// 「전세」는 그 세대 행이 걸린 공고의 제목·유형에서 본다(든든전세·전세임대 — 월세가 원래 없다 · 2026-10-22 실측 열린 묶음 월세 NULL 688행 전부 이 꼴).
// 🔵 2026-11-10(우편함 「코드·운영 — 11-09 정돈 셋 …」 0장 1 · claude.ai 판정) — 원문이 월세를 「월 임대료 약 N만원」(확정 금액 아님 · 개별 안내)으로만
//    준 행은 칸을 비운 것이 원문 충실이다(analysis 「약」 규칙). 그 행(extra_note 에 「월 임대료 약」 꼴)은 경고 셈(n) 밖 approx 로 따로 세어 ℹ️ 로 보인다.
const RENT_APPROX = `h.extra_note ~ '월\\s*임대료\\s*약'`
const RENT_GAP = `h.monthly_rent is null and h.deposit is not null and coalesce(g.title, '') || ' ' || coalesce(g.housing_type, '') !~ '전세'`
export const RENT_NULL_SQL = `${OPEN_GROUP}
select json_build_object('rows', (select count(*) from public.housing_units h join g using (announcement_id)),
  'jeonse', (select count(*) from public.housing_units h join g using (announcement_id)
              where h.monthly_rent is null and coalesce(g.title, '') || ' ' || coalesce(g.housing_type, '') ~ '전세'),
  'n', (select count(*) from public.housing_units h join g using (announcement_id) where ${RENT_GAP} and not coalesce(${RENT_APPROX}, false)),
  'ids', (select coalesce(json_agg(distinct h.announcement_id), '[]'::json) from public.housing_units h join g using (announcement_id)
           where ${RENT_GAP} and not coalesce(${RENT_APPROX}, false)),
  'approx', (select count(*) from public.housing_units h join g using (announcement_id) where ${RENT_GAP} and ${RENT_APPROX}),
  'approx_ids', (select coalesce(json_agg(distinct h.announcement_id), '[]'::json) from public.housing_units h join g using (announcement_id)
           where ${RENT_GAP} and ${RENT_APPROX})) j`

export function judgeEligFormNull(j) {
  const rule = '0 — 열린 묶음(열린 행의 제목 키와 같은 키의 행) 자격 행 중 supply_form NULL · 넘으면 ⚠️ 경고만(자격 표 머리가 비거나 지어질 수 있음 — 원문 공급 형태 확인 · 채우기는 운영 데이터 쓰기 몫) · 원문에 공급 형태 구분이 없다고 판정된 공고(open-gaps.mjs ELIG_FORM_EXEMPT)는 셈 밖 ℹ️'
  const ex = j.exempt || 0
  const exv = ex ? ` · 예외 ${ex}행(${(j.exempt_ids || []).slice(0, 5).join(', ')} — 원문에 공급 형태 구분 없음)` : ''
  if (j.n === 0) return { status: ex ? 'info' : 'pass', value: `0(열린 묶음 ${j.groups} · 자격 행 ${j.rows}${exv})`, rule }
  return { status: 'warn', value: `${j.n}행: ${j.ids.slice(0, 5).join(', ')} — 자격 표 머리가 비거나 지어질 수 있음 · 원문 공급 형태 확인${exv}`, rule }
}

export function judgeRentNull(j) {
  const rule = '0 — 열린 묶음 세대 행 중 monthly_rent NULL ∧ deposit 있음 ∧ 그 공고 제목·유형에 「전세」 없음 · 넘으면 ⚠️ 경고만(월세 칸 빠짐 — 화면에 「확인 필요」로 보임) · 원문이 「월 임대료 약」(확정 금액 아님)으로만 준 행은 셈 밖 ℹ️'
  const ax = j.approx || 0
  const axv = ax ? ` · 「월 임대료 약」 ${ax}행(${(j.approx_ids || []).slice(0, 5).join(', ')} — 원문 확정 금액 아님 · 비운 것이 맞음)` : ''
  if (j.n === 0) return { status: ax ? 'info' : 'pass', value: `0(세대 행 ${j.rows} · 전세 월세 NULL ${j.jeonse}${axv})`, rule }
  return { status: 'warn', value: `${j.n}행: ${j.ids.slice(0, 5).join(', ')} — 월세 칸 빠짐 · 화면에 「확인 필요」로 보임${axv}`, rule }
}

// ㉖ 회차 거르기 빠짐 감시(2026-10-29 · 우편함 「코드·운영 — 런칭 뒤 묶음」 2ⓐ · 백로그 「회차 거르기 규칙을 한 벌로」 ③ · 조사 10-27 ⑦).
//    열린 카드(목록 RPC 대표 · apply_end ≥ 오늘 KST · 제목 조기 마감 아님)의 묶음에서 다른 회차 ID(get_announcement_round_ids same_round 거짓)에
//    경로 행(announcement_apply_routes) 또는 서류 정책 행(category ~ 서류|증명서 — 관리 탭 zfChkDocRows 와 같은 거름)이 있는 카드.
//    그 카드들에서는 화면이 회차를 걸러야 한다 — 거르기를 빠뜨린 새 화면이 생기면 여기 카드에서 지난 회차 날짜·서류가 드러난다(2026-10-27 G3 · 관리 탭 서류 · 카드 1층 📅).
//    🔴 데이터가 틀린 것이 아니다(지난 회차 산물은 그 ID 에 맞게 산다) — ℹ️ 정보만(판정하지 않는다 · claude.ai 2026-10-29 판정 — 화면 거르기가 실제로 빠진 것은 health-screen 몫) ·
//       gate.mjs HARD 밖 · 못 읽으면 ⚠️ 점검 불능.
//    목록 RPC 를 한 번 부른다(이 파일 위 두 줄과 달리 대표·카드 접수 끝이 있어야 회차를 가른다).
export const ROUND_MIX_SQL = `
with oc as materialized (select d.announcement_id cid, d.apply_end cend from public.get_announcements_deduped() d
        where d.apply_end >= (now() at time zone 'Asia/Seoul')::date and d.title not like '%조기%마감%'),
     rr as materialized (select oc.cid, f.announcement_id aid from oc cross join lateral public.get_announcement_round_ids(oc.cid, oc.cend) f where not f.same_round),
     hit as (select rr.cid,
        bool_or(exists (select 1 from public.announcement_apply_routes x where x.announcement_id = rr.aid)) route,
        bool_or(exists (select 1 from public.announcement_policies x where x.announcement_id = rr.aid and x.category ~ '서류|증명서')) doc
       from rr group by rr.cid)
select json_build_object('cards', (select count(*) from oc), 'other_cards', (select count(distinct cid) from rr),
  'route', (select coalesce(json_agg(cid order by cid) filter (where route), '[]'::json) from hit),
  'doc', (select coalesce(json_agg(cid order by cid) filter (where doc), '[]'::json) from hit)) j`

export function judgeRoundMix(j) {
  const rule = '정보 — 판정하지 않는다 · 열린 카드 묶음의 다른 회차 ID(get_announcement_round_ids)에 경로 행 또는 서류 정책 행이 있는 카드(화면이 회차를 걸러야 하는 카드 — 데이터 오류 아님 · 진짜 빠짐은 health-screen)'
  const ids = [...new Set([...(j.route || []), ...(j.doc || [])])]
  if (!ids.length) return { status: 'info', value: `0(열린 카드 ${j.cards} · 다른 회차 ID 있는 카드 ${j.other_cards})`, rule }
  return { status: 'info', value: `${ids.length}: 경로 ${j.route.length}(${j.route.slice(0, 5).join(', ')}) · 서류 ${j.doc.length}(${j.doc.slice(0, 5).join(', ')}) — 화면 회차 거르기가 받쳐야 하는 카드`, rule }
}

// ㉛ LH 「…마감」인데 원문 접수 창이 남은 열린 카드(2026-11-16 · 우편함 「코드·운영 — 🔴 순위별 접수 창 …」 3 · 연천전곡1 …20996).
//    LH 목록 상태(PAN_SS)는 첫 창 끝 직후 「접수마감」으로 바뀐다 — 다음 순위 창이 남은 카드는 화면이 경로 표 창(zfRouteWinsAll · zfRouteGap)으로
//    「접수 예정 · 다음 창」을 세운다. 그 장치는 **경로 표(announcement_apply_routes)** 만 본다 — 일정 표(announcement_schedule 접수 행)에만 남은 창이 있고
//    경로 행이 없는 카드는 화면이 LH 「…마감」으로 닫는다(기준 ① 틀린 「마감」). 그 꼴이 ⚠️ · 경로 표로 받치는 카드 수는 ℹ️ 값 칸.
//    대상 = LH 행 ∧ status 「…마감」 ∧ apply_end ≥ 오늘 KST ∧ 숨김 아님 · 남은 창 = 같은 제목 키 묶음의 경로·일정(접수) 행 중 시작 > 오늘 KST.
//    🔴 ⚠️ 경고만 · gate.mjs HARD 밖(안 멈춤 — 고침은 데이터(경로 행)나 화면 회차) · SQL 실패는 ⚠️ 점검 불능.
export const LH_CLOSED_WIN_SQL = `
with t as (select (now() at time zone 'Asia/Seoul')::date d),
lh as materialized (select a.announcement_id, a.title_dedup_key k from public.announcements a, t
        where a.source = 'LH' and a.status ~ '마감$' and a.apply_end >= t.d and a.hidden_from_listing is not true),
g as materialized (select lh.announcement_id, x.announcement_id aid from lh join public.announcements x on x.title_dedup_key = lh.k),
z as (select lh.announcement_id,
        exists (select 1 from g join public.announcement_apply_routes r on r.announcement_id = g.aid, t where g.announcement_id = lh.announcement_id and r.start_date > t.d) route_ahead,
        exists (select 1 from g join public.announcement_schedule s on s.announcement_id = g.aid, t where g.announcement_id = lh.announcement_id and s.stage = '접수' and s.start_date > t.d) sched_ahead,
        exists (select 1 from g join public.announcement_apply_routes r on r.announcement_id = g.aid where g.announcement_id = lh.announcement_id) has_route
      from lh)
select json_build_object('lh_closed', (select count(*) from lh),
  'covered', (select count(*) from z where route_ahead),
  'covered_ids', (select coalesce(json_agg(announcement_id order by announcement_id), '[]'::json) from z where route_ahead),
  'n', (select count(*) from z where sched_ahead and not has_route),
  'ids', (select coalesce(json_agg(announcement_id order by announcement_id), '[]'::json) from z where sched_ahead and not has_route)) j`

export function judgeLhClosedWin(j) {
  const rule = '0 — LH 행 status 「…마감」 ∧ 열린 기간인데 같은 제목 키 묶음 일정 표에 시작 > 오늘(KST) 접수 행이 남았고 경로 표 행이 0인 카드(화면이 그 창을 못 봐 LH 마감으로 닫음) · 넘으면 ⚠️ 경고만 · 경로 표로 화면이 받치는 카드 수는 값 칸(ℹ️)'
  const cov = j.covered ? ` · 경로 표로 받침 ${j.covered}(${j.covered_ids.slice(0, 5).join(', ')})` : ''
  if (j.n === 0) return { status: j.covered ? 'info' : 'pass', value: `0(LH 마감 열린 행 ${j.lh_closed}${cov})`, rule }
  return { status: 'warn', value: `${j.n}: ${j.ids.slice(0, 5).join(', ')} — 일정 표에만 남은 접수 창(경로 행 0) · 화면이 「마감」으로 닫음${cov}`, rule }
}

// ㊲ 머리 정정 괄호가 남은 저장 키(2026-11-19 · 우편함 「코드·운영 — 16장」 · 순위표 8위 · 💡 「운영 점검에 「머리 정정 괄호가 남은 저장 키」」).
//    …20937 창녕영산(2026-10-21) — 제목 머리 「('26.10.21. 정정)」이 키에 남아 카드 두 장 · 정정 몫 누락(PR #704 마이그레이션 2026-10-22_01 이 걷음).
//    식 = 그 마이그레이션 가드 식 「^[\[(][^\])]*(수정|정정)[^\])]*[\])]」 + 변경 · 연장(💡) · 공고 행 전부(열림·닫힘) · 0 이 아니면 ⚠️(안 멈춤) · 2026-11-19 첫 값 0.
export const DEDUP_KEY_PAREN_SQL = `
with t as (select announcement_id, title_dedup_key k from public.announcements where title_dedup_key ~ '^[\\[(][^\\])]*(수정|정정|변경|연장)[^\\])]*[\\])]')
select json_build_object('n', (select count(*) from t), 'ids', (select coalesce(json_agg(announcement_id order by announcement_id desc), '[]'::json) from (select announcement_id from t order by announcement_id desc limit 5) z)) j`
export function judgeDedupKeyParen(j) {
  const rule = '0 — 공고 행 title_dedup_key 가 머리 괄호(정정·수정·변경·연장)로 시작 · 넘으면 ⚠️(안 멈춤 · 정정이 카드를 쪼개고 정정본 분석에서 빠지는 꼴 — 2026-10-21 …20937 · 키 함수 머리 규칙에 그 꼴을 더할 몫)'
  if (j.n === 0) return { status: 'pass', value: '0', rule }
  return { status: 'warn', value: `${j.n}행: ${j.ids.join(', ')} — 같은 공고의 다른 행과 키가 갈려 카드가 쪼개질 수 있음`, rule }
}

// ㊵ 블록 id 세대 행 주소 ↔ 다른 블록 주소(2026-12-01 · 우편함 「코드·운영 — 마흔한째」 3 · 판 W ⑦ 2 — 안양 21629 기준 위반 축).
//    블록 모양 열린 카드(block_count ≥ 2)에서 한 블록 id 의 세대 행 주소(끝 괄호 뗌 · 공백 무시)가 자기 블록 주소와는 다르고 **다른 블록 주소와 같으면** 센다 —
//    세대 행이 엉뚱한 블록에 붙은 꼴(상세에서 단지를 펼치면 다른 단지 세대가 보인다). ⚠️(안 멈춤 · 이슈 없음) · 첫 값 0(안양은 분석 묶음이 옮김).
export const BLOCK_ADDR_SWAP_SQL = `
with cards as (select d.announcement_id aid from public.get_announcements_deduped() d where d.block_count >= 2 and d.apply_end >= (now() at time zone 'Asia/Seoul')::date),
blk as (select c.aid, b.announcement_id bid, regexp_replace(trim(regexp_replace(coalesce(b.precise_address, ''), '\\s*\\([^)]*\\)\\s*$', '')), '\\s', '', 'g') pk
          from cards c cross join lateral public.get_announcement_blocks(c.aid) b),
hu as (select distinct b.aid, b.bid, regexp_replace(trim(regexp_replace(h.address, '\\s*\\([^)]*\\)\\s*$', '')), '\\s', '', 'g') hk
         from blk b join public.housing_units h on h.announcement_id = b.bid where coalesce(h.address, '') <> ''),
hit as (select distinct x.aid, x.bid, o.bid other from hu x join blk o on o.aid = x.aid and o.bid <> x.bid and o.pk <> '' and o.pk = x.hk
         where not exists (select 1 from blk me where me.aid = x.aid and me.bid = x.bid and me.pk = x.hk))
select json_build_object('cards', (select count(*) from cards), 'blocks', (select count(*) from blk), 'n', (select count(*) from hit),
  'ex', (select coalesce(json_agg(bid || ' → ' || other order by bid), '[]'::json) from (select * from hit order by bid limit 5) z)) j`
export function judgeBlockAddrSwap(j) {
  const rule = '0 — 블록 모양 열린 카드에서 한 블록 id 의 세대 행 주소가 자기 블록 주소와 다르고 다른 블록 주소와 같음 · 넘으면 ⚠️(안 멈춤 · 세대 행을 맞는 블록 id 로 옮기는 운영 데이터 쓰기 몫)'
  if (j.n === 0) return { status: 'pass', value: `0(카드 ${j.cards} · 블록 ${j.blocks})`, rule }
  return { status: 'warn', value: `${j.n}: ${j.ex.join(', ')} (카드 ${j.cards} · 블록 ${j.blocks})`, rule }
}

// ㊶ 세대 행 예비자수 text 꼴(2026-12-01 · 우편함 「코드·운영 — 마흔한째」 7 · 분석 묶음 4298aaa7e155812e929c ⑦).
//    housing_units.extracted_facts 의 「대기예비자수」·「모집예비자수」 배열 원소 text 가 「머리: 값」(^[^:]+: \S)이 아니면 센다 —
//    화면 「예비 N명」 판정(zfReserveCommon)은 value 를 읽지만 text 꼴이 갈리면 분석이 그 칸을 다른 뜻(공급 호수 등)으로 채운 꼴일 수 있다.
//    ⚠️(안 멈춤 · 불변식 위반 아님) — 열린 공고(apply_end ≥ 오늘 KST) 행만 판정하고 전체 행 수는 함께 적는다(닫힌 옛 행은 소급 정리 몫).
export const RESERVE_TEXT_SHAPE_SQL = `
with x as (select hu.announcement_id aid, e.k, (a.apply_end >= (now() at time zone 'Asia/Seoul')::date) is true op
             from public.housing_units hu join public.announcements a on a.announcement_id = hu.announcement_id,
                  jsonb_each(hu.extracted_facts) e(k, v),
                  jsonb_array_elements(case when jsonb_typeof(e.v) = 'array' then e.v else '[]'::jsonb end) el
            where e.k in ('대기예비자수', '모집예비자수') and coalesce(el->>'text', '') !~ '^[^:]+: \\S')
select json_build_object('n', (select count(*) from x where op), 'ann', (select count(distinct aid) from x where op),
  'all', (select count(*) from x), 'all_ann', (select count(distinct aid) from x),
  'ex', (select coalesce(json_agg(aid || ' ' || k order by aid desc), '[]'::json) from (select distinct aid, k from x where op order by aid desc limit 5) z)) j`
export function judgeReserveTextShape(j) {
  const rule = '0 — 열린 공고 세대 행 대기·모집예비자수 text 가 「머리: 값」 꼴 아님 · 넘으면 ⚠️(안 멈춤 · 불변식 위반 아님 · 분석 묶음이 원문 꼴로 다시 쓸 몫)'
  const tail = `(전체 ${j.all}원소 · ${j.all_ann}공고)`
  if (j.n === 0) return { status: 'pass', value: `0 ${tail}`, rule }
  return { status: 'warn', value: `${j.n}원소 · ${j.ann}공고: ${j.ex.join(', ')} ${tail}`, rule }
}

// ㊷ 처음 보는 공급기관(2026-12-01 · 우편함 「코드·운영 — 마흔둘째」 4 · A·B 시안 ⑦ 2 — 새 공급기관이 조용히 「그 외」로 묶인다).
//    announcements.supply_org distinct 가 아래 알려진 목록 밖이면 ℹ️ 한 줄(기관 이름 · 행 수만 · 판정 아님 · 이슈 없음).
//    목록 = 2026-12-01 운영 DB distinct 22종 그대로. 새 기관을 화면·사전에 맞춘 회차가 이 목록에 한 줄 더한다.
export const KNOWN_SUPPLY_ORGS = ['LH', '서울주택도시개발공사', '부산도시공사', '경상북도개발공사', '제주특별자치도개발공사', '충남개발공사',
  '인천도시공사', '경남개발공사', '경기주택도시공사', '광주광역시도시공사', '세종특별자치시시설관리공단', '안양도시공사', '충북개발공사',
  '강원개발공사', '안산도시공사', '광명도시공사', '한국자산관리공사', '김제시', '전북개발공사', '대전도시공사', '군산시', '한국사학진흥재단']
export const NEW_SUPPLY_ORG_SQL = known => `
select json_build_object('known', ${known.length}, 'all', (select count(distinct supply_org) from public.announcements where supply_org is not null),
  'new', (select coalesce(json_agg(json_build_object('org', o, 'n', n) order by n desc, o), '[]'::json)
            from (select supply_org o, count(*) n from public.announcements
                   where supply_org is not null and supply_org <> all (array[${known.map(k => `'${k.replace(/'/g, "''")}'`).join(', ')}]::text[])
                   group by 1) z)) j`
export function judgeNewSupplyOrg(j) {
  const rule = 'ℹ️ 정보 — announcements.supply_org 가 알려진 목록(open-gaps.mjs KNOWN_SUPPLY_ORGS) 밖이면 기관 이름·행 수 · 판정 아님(화면 기관 묶음·사전에 맞출 몫)'
  if (!j.new.length) return { status: 'pass', value: `0(알려진 ${j.known} · DB ${j.all}종)`, rule }
  return { status: 'info', value: `${j.new.length}: ${j.new.map(x => `${x.org} ${x.n}행`).join(', ')} (알려진 ${j.known} · DB ${j.all}종)`, rule }
}

// ㊳ 회차 사이 같은 동 다른 전용면적(2026-11-19 · 16장 · 순위표 10위 · 💡 「회차 사이 같은 동·다른 전용면적 감시」) — ℹ️ 정보(판정 0 · 원문 오기 후보).
//    세대 행 extra_note 「해당동: …」 · 「건설 세대수: N호」가 같고 complex_id 가 같은 행을 묶어, 공고 둘 이상에 걸쳐 전용면적(area_sqm) 종류가
//    한 공고 안 종류 수보다 많으면 센다(한 공고 안에서 원래 여러 형이면 빼는 셈). 근거: 광주하남1 101동 60호 8월 …20524 40.32㎡ ↔ 10월 …20970 31.32㎡(2026-11-02 국면 C 7회차).
export const UNIT_AREA_ROUND_SQL = `
with u as (select complex_id c, announcement_id aid, round(area_sqm::numeric, 2) a,
    btrim(substring(extra_note from '해당동:\\s*([^;]+)')) dong, substring(extra_note from '건설 세대수:\\s*([0-9,]+)\\s*호') units
  from public.housing_units where complex_id is not null and area_sqm is not null and extra_note ~ '해당동:'),
per as (select c, dong, units, aid, count(distinct a) na from u where units is not null group by c, dong, units, aid),
k as (select u.c, u.dong, u.units, count(distinct u.aid) n_ann, count(distinct u.a) n_area, max(p.na) per_ann,
    array_agg(distinct u.aid) ids, array_agg(distinct u.a) areas
  from u join per p on p.c = u.c and p.dong = u.dong and p.units = u.units and p.aid = u.aid where u.units is not null group by u.c, u.dong, u.units)
select json_build_object('keys', (select count(*) from k), 'n', (select count(*) from k where n_ann >= 2 and n_area > per_ann),
  'top', (select coalesce(json_agg(json_build_object('c', c, 'dong', dong, 'units', units, 'areas', areas, 'ids', ids)), '[]'::json)
          from (select * from k where n_ann >= 2 and n_area > per_ann order by c limit 5) z)) j`
export function judgeUnitAreaRound(j) {
  const rule = '정보 — 판정하지 않는다 · 같은 단지(complex_id) · 같은 「해당동」 · 같은 「건설 세대수」 세대 행이 공고 둘 이상에 걸쳐 전용면적 종류가 한 공고 안보다 많음(원문 오기 후보 — 원문을 다시 볼 몫 · 한 공고 안 모순이 아니라 ⚠️ 아님)'
  const top = (j.top || []).map(t => `단지 ${t.c} ${t.dong}동 ${t.units}호 ${t.areas.join('↔')}㎡(${t.ids.map(i => '…' + String(i).slice(-5)).join(' · ')})`).join(' / ')
  return { status: 'info', value: `${j.n}${top ? ' — ' + top : ''} · 묶음 키 ${j.keys}`, rule }
}
