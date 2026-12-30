// LH 정정본이 새 번호로 올라와 카드가 갈렸나(2026-12-30 · 우편함 「1230 코드·운영 5」 일 5 · 근거 「1230 조사 1」 일 2) — ⚠️ 경고만(안 멈춤 · gate.mjs HARD 밖).
//    LH 는 정정본을 새 panId 로 올리고, 옛 공고 페이지가 그 번호를 알려 준다(source_page_checks.page_curr_pan_id · check-source-pages 가 같은 GET 응답에서 읽음).
//    보통은 제목이 같아 묶음 키(title_dedup_key)가 이어진다. 제목이 바뀌면 카드가 둘이 되고 산물이 갈린다(충주 …21229 ↔ …21233 · 2026-12-21).
//    갈래: 정정본 번호가 카드 번호와 다른 것마다
//      split   — 정정본 행이 있고 숨기지 않았는데 카드 묶음(get_announcement_group_ids) 밖 → ⚠️
//      handled — 정정본 행이 목록에서 숨겨짐(hidden_from_listing) = 사람이 이미 이었다(충주 꼴) → 셈만
//      grouped — 같은 묶음 → 정상
//      absent  — 정정본 행이 우리 DB 에 없음(아직 수집 전이거나 못 받음) → 셈만
//    🔴 스스로 잇지 않는다. 잇는 일은 사람이 한다(행 숨김 + url_confirmed · attachment_urls_confirmed — 이력 2026-12-22 충주).
//    한계: 대조가 하루 두 번이라 최대 12시간쯤 늦다 · 이미 마감된 원공고는 대조 대상이 아니라 보지 않는다.

// 판정 SQL — src 는 (source_key, card_id, curr) 세 칸을 주는 SELECT. 기본은 26시간 안 마지막 대조 중 아직 열린 카드(source_check 의 closed·enddiff 와 같은 창).
//    시험은 지난 정정공고 쌍을 src 로 넣어 같은 판정을 돌린다.
export const LIVE_SRC = `select z.source_key, z.card_id, z.page_curr_pan_id curr from (select distinct on (c.source_key) c.* from public.source_page_checks c
    where c.source = 'LH' and c.error is null and c.checked_at > now() - interval '26 hours' order by c.source_key, c.checked_at desc) z
   join public.announcements a on a.announcement_id = z.card_id where a.status <> '접수마감'`

export const corrSplitSql = (src = LIVE_SRC) => `
with s as materialized (${src}),
m as (select s.source_key, s.card_id, s.curr, n.announcement_id nid, coalesce(n.hidden_from_listing, false) hid, n.title,
        n.announcement_id in (select g.announcement_id from public.get_announcement_group_ids(s.card_id) g) same
       from s left join public.announcements n on n.announcement_id = s.curr
      where s.curr <> '' and s.curr <> s.source_key)
select json_build_object('cards', (select count(*) from s), 'read', (select count(*) from s where curr is not null),
  'rows', (select coalesce(json_agg(json_build_object('id', source_key, 'curr', curr, 'title', title,
     'k', case when nid is null then 'absent' when hid then 'handled' when same then 'grouped' else 'split' end) order by source_key), '[]'::json) from m)) j`

const tail = id => '…' + String(id).slice(-5)

export function judgeCorrSplit(j) {
  const by = { split: [], handled: [], grouped: [], absent: [] }
  for (const r of j.rows || []) (by[r.k] ?? by.split).push(r)
  const pair = r => `${tail(r.id)} → ${tail(r.curr)}`
  const list = a => a.length ? `: ${a.slice(0, 4).map(pair).join(', ')}` : ''
  const value = `정정본이 다른 카드로 갈림 ${by.split.length}${by.split.length ? ': ' + by.split.slice(0, 4).map(r => `${pair(r)}(${String(r.title ?? '').slice(0, 40)})`).join(' / ') : ''}` +
    ` · 손으로 이음(정정본 행 숨김) ${by.handled.length}${list(by.handled)} · 같은 묶음 ${by.grouped.length} · 정정본 행 없음 ${by.absent.length}${list(by.absent)} · 번호를 읽은 카드 ${j.read ?? 0}/${j.cards ?? 0}`
  const rule = '갈림 0 — 넘으면 ⚠️(안 멈춤 · 스스로 잇지 않음) · LH 옛 공고 페이지의 정정본 번호(currPanId)가 카드 번호와 다르고 두 행의 묶음도 다른 열린 카드 · 정정본 행을 숨겨 이은 것은 셈만 · 새 요청 0(하루 두 번 대조가 받는 같은 페이지)'
  const status = by.split.length ? 'warn' : j.read ? 'pass' : 'info'
  return { status, value, rule, by }
}
