// 세대 주소의 시·군이 카드 지역에 없는 열린 카드 — health-ops `card_city_gap`(ℹ️ 셈만 · 안 멈춤 · HARD 밖 · 하루 한 번 · KST 9시 뒤 첫 실행)
//    2026-12-28(우편함 「1228 코드·운영 2」 일 2 · 백로그 3ec8aaa7e1558193bd46d93fa11ebdbf). 시·도만 적힌 MYHOME 행이 오면 카드 지역(region_names)에서 시가 빠진다.
//    두 수를 가른다:
//      ① 화면에도 없음 — 검색·표지·상세가 쓰는 재료 전부(목록 RPC 지역 칸 · region_names · 가격 요약 RPC unit_places)에 없는 시·군. 사용자가 그 시로 못 찾는다(제52차 장기전세 의정부 꼴).
//      ② 세대 주소가 메움 — region_names 에는 없지만 unit_places 가 채워 화면에는 보이는 것(#1701 뒤). 거짓 깃발이 아니라 수집이 시를 빠뜨리는 꼴이 되풀이되는지 보는 셈이다.
//    세대 쪽 시·군 = 이번 회차(get_announcement_round_ids same_round) 세대 행의 sigungu_nm 과 address 둘 다에서 읽는다 — 화면은 sigungu_nm 만 읽으므로 그 칸이 비거나 깨진 행을 주소로 잡는다.
//    시·도가 다른 같은 이름(중구·북구)을 섞지 않게 시·도까지 맞춘다(옛 이름은 index.html ZF_SIDO_ALIASES). 주소가 시·도 없이 시작하면(SH 「동작구 …」) 이름만 견준다.
//    구가 있는 시는 시까지만 본다(「전주시 완산구」 → 「전주시」). 세대 행이 없는 카드(분석 전 · 전세임대)는 재료가 없어 셈 밖 — 수만 적는다.
export const CITY_GAP_SQL = `
with d as materialized (select announcement_id aid, region, region_names rn, sido_nm sd, sigungu_nm sg, precise_address pa
         from public.get_announcements_deduped() where apply_end >= (now() at time zone 'Asia/Seoul')::date),
s as materialized (select announcement_id aid, unit_places up from public.get_announcement_price_summary((select array_agg(aid) from d))),
h as materialized (select d.aid, h.sido_nm hsd, h.sigungu_nm hsg, split_part(btrim(h.address), ' ', 1) a1, split_part(btrim(h.address), ' ', 2) a2, count(*) n
         from d cross join lateral public.get_announcement_round_ids(d.aid) r
         join public.housing_units h on h.announcement_id = r.announcement_id where r.same_round group by 1, 2, 3, 4, 5)
select coalesce(jsonb_agg(jsonb_build_object('aid', d.aid, 'text', concat_ws(' ', d.region, d.sd, d.sg, d.pa), 'sd', d.sd, 'rn', coalesce(to_jsonb(d.rn), '[]'), 'up', coalesce(s.up, '[]'),
  'units', (select coalesce(jsonb_agg(jsonb_build_array(h.hsd, h.hsg, h.a1, h.a2, h.n)), '[]') from h where h.aid = d.aid)) order by d.aid), '[]') j
from d left join s using (aid)`

const SGG = /^[가-힣]{1,}[시군구]$/
export function judgeCityGap({ rows, aliases = {} }) {
  const canon = {}
  for (const [now, olds] of Object.entries(aliases)) { canon[now] = now; olds.forEach(o => { canon[o] = now }) }
  const isSido = t => !!canon[t] || /(특별시|광역시|특별자치시|특별자치도|[가-힣]도)$/.test(t)
  const c = t => canon[t] || t
  // 「시·도 시군구 …」 글 → [시·도|'' , 시·군]
  const place = (a, b) => {
    const t1 = String(a || '').trim(), t2 = String(b || '').trim().split(/\s+/)[0] || ''
    if (isSido(t1)) return SGG.test(t2) ? [c(t1), t2] : null
    return SGG.test(t1) ? ['', t1] : null
  }
  const short = id => (/^\d{16}$/.test(id) ? '…' + id.slice(-5) : id)
  const missing = [], filled = []
  let noUnits = 0
  for (const r of rows || []) {
    if (!(r.units || []).length) { noUnits++; continue }
    const toks = String(r.text || '').split(/\s+/).filter(Boolean)
    const own = new Set(toks.map((t, i) => (i > 0 ? place(toks[i - 1], t) : null)).filter(p => p && p[0]).map(p => p.join('|')))
    const of = list => new Set((list || []).map(x => { const t = String(x).split(/\s+/); return place(t[0], t[1]) }).filter(Boolean).map(p => p.join('|')))
    const base = new Set([...own, ...of(r.rn)]), all = new Set([...base, ...of((r.up || []).map(x => x[0]))])
    const has = (set, [sd, sg]) => (sd ? set.has(sd + '|' + sg) : [...set].some(k => k.endsWith('|' + sg)))
    const want = new Map()
    for (const [hsd, hsg, a1, a2] of r.units) {
      for (const p of [place(hsd, hsg), place(a1, a2)]) if (p) want.set(p.join('|'), p)
    }
    const miss = [...want.values()].filter(p => !has(all, p)), fill = [...want.values()].filter(p => has(all, p) && !has(base, p))
    const names = ps => [...new Set(ps.map(p => p[1]))].join('·')
    if (miss.length) missing.push({ aid: r.aid, names: names(miss) })
    if (fill.length) filled.push({ aid: r.aid, names: names(fill) })
  }
  const list = a => (a.length ? ': ' + a.slice(0, 10).map(x => `${short(x.aid)} ${x.names}`).join(', ') + (a.length > 10 ? ` 외 ${a.length - 10}` : '') : '')
  return {
    status: 'info', missing, filled, noUnits,
    value: `화면에도 없음 ${missing.length}${list(missing)} · 세대 주소가 메움 ${filled.length}${list(filled)} · 열린 카드 ${(rows || []).length}(세대 행 없음 ${noUnits})`,
    rule: 'ℹ️ 셈만(하루 한 번 · KST 9시 뒤 첫 실행) — 「화면에도 없음」 기대값 0: 세대 주소의 시·군이 카드 지역 · region_names · unit_places 어디에도 없다(검색에 안 걸림) · 「메움」 = 수집 지역에는 없지만 세대 주소로 화면에 보임 · 세대 행 없는 카드는 셈 밖',
  }
}
