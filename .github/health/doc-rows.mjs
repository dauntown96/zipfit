// 열린 카드에 원문 제출서류 행이 없나(2026-12-30 · 우편함 「1230 코드·운영 7」 일 2 · 근거 「1230 조사 1」 ⑦) — ⚠️ 경고만(안 멈춤 · gate.mjs HARD 밖).
//    왜: 분석이 끝난 열린 카드 둘(남원노암 …20988 · 태백장성 …20730)에 공고문의 서류 절이 통째로 빠져 있었는데 사람이 셀 때까지 몰랐다.
//        행이 없으면 상세의 「📄 이 공고의 제출서류(원문)」가 안 서고 관리 탭은 유형별 예시를 보인다.
//    규칙: 화면 함수를 index.html 에서 그대로 떼어 쓴다(사본을 두지 않는다 · 못 떼면 점검 불능 ⚠️).
//      관리 탭 = category ~ 서류|증명서 ∧ ZF_DOC_CAT_SKIP 아님 ∧ 글 있음 → 회차 거름(zfRoundRows)
//      상세    = zfIsDocCategory → 같은 회차 거름
//    갈래: missing  — 분석 끝 ∧ 관리 탭 행 0 → ⚠️
//          detail   — 관리 탭에는 있는데 상세 규칙으로는 0(칸 이름이 상세 규칙 밖) → 셈만
//          old      — 서류 행이 지난 회차(다른 마감) 공고 것뿐 — 화면은 이번 회차 행이 0이면 거르지 않아 그것을 보인다 → 셈만
//          none     — 사람이 원문에서 「서류 목록이 없다」고 확인해 doc-rows.json 에 적은 공고 → 셈만
//          org      — 기관공급(ZF_ORG_SUPPLY_RE) — 화면이 개인 서류 자리를 끈다 → 셈만
//          pending  — 이번 회차에 끝난 분석이 없음(발송기 감시 몫) → 셈만
//    🔵 「분석 끝」 = 목록 함수 analysis_done(대표와 같은 마감이거나 같은 게시물로 붙은 행의 완료 분석) ∨ 제 분석 완료(마감이 빈 SH 공고는 앞의 것이 늘 거짓이다).
//       2026-12-31(우편함 「1231 코드·운영 3」 2) — 종전에는 묶음 전체를 봐서, 분석 전 새 회차가 지난 회차의 분석 때문에 「끝났는데 서류 행 0」으로 걸렸다(12-30 …21245 · …21260).
//    🔴 「원문에 서류 목록이 없음」은 DB 만으로 가를 수 없다. 짐작으로 빼지 않고 경고를 낸 뒤, 사람이 원문을 보고 예외에 적는다.

const cut = (src, re, name) => { const m = re.exec(src); if (!m) throw new Error(`index.html 에서 ${name} 를 못 뗐다`); return m[0] }

export function docRulesOf(html) {
  const src = [
    cut(html, /^function zfRoundSplit\([\s\S]*?^}/m, 'zfRoundSplit'),
    cut(html, /^function zfRoundRows\(.*$/m, 'zfRoundRows'),
    cut(html, /^function zfRoundEndOf\(.*$/m, 'zfRoundEndOf'),
    cut(html, /^function zfIsDocCategory\([\s\S]*?^}/m, 'zfIsDocCategory'),
    cut(html, /^const ZF_DOC_CAT_SKIP = .*$/m, 'ZF_DOC_CAT_SKIP'),
    cut(html, /^const ZF_ORG_SUPPLY_RE = .*$/m, 'ZF_ORG_SUPPLY_RE'),
  ].join('\n')
  // 관리 탭이 서버에 거는 거름 — 글자가 바뀌면 아래 SQL 도 낡는다
  if (!html.includes("category=match.${encodeURIComponent('서류|증명서')}")) throw new Error('index.html 관리 탭 서류 거름(서류|증명서)이 바뀌었다')
  return new Function(`${src}\nreturn { zfRoundRows, zfRoundEndOf, zfIsDocCategory, ZF_DOC_CAT_SKIP, ZF_ORG_SUPPLY_RE }`)()
}

// 열린 카드 = 목록 RPC 대표 중 접수마감이 아니고 끝 날짜가 안 지난 것.
//    제 공고에 「신청서류」·「제출서류」 칸이 이미 있으면 묶음을 펴지 않는다 — 두 규칙을 다 채워 판정이 같고, 묶음 함수(한 번 약 20ms)를 카드 수만큼 부르지 않는다.
export const DOC_ROWS_SQL = `
with c as materialized (select d.announcement_id id, d.title, d.apply_end e, d.analysis_done ana from public.get_announcements_deduped() d
    where d.status <> '접수마감' and (d.apply_end is null or d.apply_end >= (now() at time zone 'Asia/Seoul')::date)),
o as materialized (select c.id, exists (select 1 from public.announcement_policies p where p.announcement_id = c.id
    and p.category in ('신청서류', '제출서류') and btrim(coalesce(p.content_raw, '')) <> '')
    and exists (select 1 from public.announcement_analysis aa where aa.announcement_id = c.id and public.analysis_status_done(aa.status)) own from c),
g as materialized (select o.id, o.id gid from o where o.own
  union all select o.id, x.announcement_id from (select id from o where not own offset 0) o cross join lateral public.get_announcement_group_ids(o.id) x)
select coalesce(json_agg(json_build_object('id', c.id, 'title', c.title, 'e', c.e,
  'ends', (select json_object_agg(g.gid, json_build_object('apply_end', a.apply_end)) from g join public.announcements a on a.announcement_id = g.gid where g.id = c.id),
  'ana', c.ana,
  'self', exists (select 1 from public.announcement_analysis aa where aa.announcement_id = c.id and public.analysis_status_done(aa.status)),
  'rows', (select coalesce(json_agg(json_build_object('announcement_id', p.announcement_id, 'category', p.category)), '[]'::json) from g join public.announcement_policies p on p.announcement_id = g.gid
            where g.id = c.id and p.category ~ '서류|증명서' and btrim(coalesce(p.content_raw, '')) <> '')) order by c.id), '[]'::json) j from c`

export function judgeDocRows(cards, rules, none = []) {
  const R = rules, ex = new Set(none.map(x => x.id))
  const by = { missing: [], old: [], detail: [], none: [], org: [], pending: [], ok: [] }
  for (const c of cards) {
    const cur = pick => R.zfRoundRows(c.rows.filter(pick), c.e, R.zfRoundEndOf(c.ends)).length
    const manage = cur(r => !R.ZF_DOC_CAT_SKIP.test(r.category)), detail = cur(r => R.zfIsDocCategory(r.category))
    const day = v => String(v || '').slice(0, 10)
    const past = r => { const e = R.zfRoundEndOf(c.ends)(r); return r.announcement_id !== c.id && !!c.e && e != null && day(e) !== day(c.e) }
    const old = manage && c.rows.filter(r => !R.ZF_DOC_CAT_SKIP.test(r.category)).every(past)
    const k = R.ZF_ORG_SUPPLY_RE.test(c.title || '') ? 'org' : old ? 'old' : manage ? (detail ? 'ok' : 'detail') : !(c.ana || c.self) ? 'pending' : ex.has(c.id) ? 'none' : 'missing'
    by[k].push(c)
  }
  const nm = c => `${c.id}(${String(c.title ?? '').slice(0, 30)})`
  const ids = a => a.length ? `: ${a.slice(0, 5).map(nm).join(', ')}${a.length > 5 ? ` 외 ${a.length - 5}` : ''}` : ''
  return {
    by, status: by.missing.length ? 'warn' : cards.length ? 'pass' : 'info',
    value: `분석 끝난 열린 카드 중 제출서류 행 0 = ${by.missing.length}${ids(by.missing)} · 지난 회차 행만 있음 ${by.old.length}${ids(by.old)} · 관리 탭에만 있음 ${by.detail.length}${ids(by.detail)} · 원문에 목록 없음(확인) ${by.none.length} · 기관공급 ${by.org.length} · 분석 전 ${by.pending.length} · 열린 카드 ${cards.length}`,
    rule: '0 — 넘으면 ⚠️(안 멈춤) · 화면 함수(관리 탭·상세 · 회차 거름)를 index.html 에서 그대로 떼어 셈 · 고침 = 공고문에 서류 절이 있으면 분석 묶음이 행을 채우고, 원문에 없으면 근거와 함께 doc-rows.json 에 적는다',
  }
}
