// 블록 줄 ↔ 펼친 묶음 합 대조(2026-12-01 · 우편함 「코드·운영 — 서른여덟째」 3 · 조사 「기준 위반 ① MYHOME 대체 블록 줄」 ⑦ 1 · 판 T 렌더 대조를 점검으로)
//   카드 상세의 블록 줄(「예비 N명 모집」·「모집 N세대」·대체 「공급 N세대」 — fetchBlockRecruitSums · renderAnnouncementBlocks)의 수가
//   그 블록을 펼쳤을 때 보이는 세대 묶음 머리 수의 합(renderHousingUnitGroup — 예비만 모집이면 예비 수 · 아니면 모집 세대)과 같은가.
//   🔵 SQL 로 다시 짜지 않고 화면 함수·화면 캐시를 그대로 읽는다(블록 줄 규칙이 zfReserveCommon·zfReserveOnly·계층 관문으로 화면에만 있다 — 사본을 늘리면 갈린다).
//   열린 목록(기본 거름) 중 단지·블록이 둘 이상인 카드(zfComplexCount > 1)를 차례로 펴고, 블록마다 펼쳐 huUnitsCache 의 세대를 buildHousingUnitList 로 묶어 합을 낸다.
//   숫자가 없는 줄 · 세대 행이 없는 블록(대체 줄 — 펼칠 묶음이 없다) · 머리 수가 비는 묶음이 있는 블록은 견주지 않는다(셈만). 다르면 ⚠️(안 멈춤 · 이슈 없음).
//   🔴 브라우저 안에서 도는 함수다(page.evaluate) — 바깥 변수를 쓰지 않는다.
export const BLOCK_LINE_FN = async ({ max = 40, waitMs = 8000, sim = false }) => {
  const sleep = ms => new Promise(r => setTimeout(r, ms))
  const waitFor = async (fn, ms) => { const t = Date.now(); while (Date.now() - t < ms) { const v = fn(); if (v) return v; await sleep(150) } return null }
  const out = { cards: 0, blocks: 0, compared: 0, no_number: 0, no_units: 0, no_head: 0, open_fail: 0, diff: [], no_number_ids: [] }
  if (typeof noticeFiltered === 'undefined' || typeof zfComplexCount !== 'function') return { err: '화면 함수 없음' }
  const rows = noticeFiltered.filter(n => zfComplexCount(n) > 1).slice(0, max)
  out.targets = rows.length
  for (const row of rows) {
    const aid = String(row['announcement_id'])
    noticePage = Math.floor(noticeFiltered.indexOf(row) / noticePageSize) + 1
    renderNoticeList(noticeFiltered, noticeData.length)
    const cardId = 'ncard-' + zfCardKey(aid)
    const el = cardElFor(cardId)
    if (!el) { out.open_fail++; continue }
    toggleDetail(cardId, el, 'test')
    const heads = await waitFor(() => { const hs = [...document.querySelectorAll(`[id^="blk-group-head-${cardId}-"]`)]; return hs.length ? hs : null }, waitMs)
    if (!heads) { out.open_fail++; toggleDetail(cardId, el, 'test'); continue }
    out.cards++
    for (let i = 0; i < heads.length; i++) {
      out.blocks++
      const txt = ((heads[i].querySelector('.hu-group-count') || {}).innerText || '').replace(/,/g, '')
      const m = txt.match(/(\d+)\s*(명|세대)/)
      if (!m) { out.no_number++; out.no_number_ids.push(`${aid}#${i + 1}`); continue }   // 🔵 2026-12-01(서른아홉째 6 (다)) — 숫자 없는 줄의 블록 id(결과 extra.block_line)
      toggleBlockGroup(cardId, i)
      const body = document.getElementById(`blk-group-body-${cardId}-${i}`)
      // 본문이 그 블록으로 채워지고(blkLoadedFor) 세대 캐시가 서면 — 세대 0행 블록(MYHOME 대체 줄 등)은 캐시가 안 선다 → 「세대 없음」으로 셈만
      const units = await waitFor(() => body && body.dataset.blkLoadedFor && huUnitsCache[`${cardId}-blk${i}`], waitMs)
      toggleBlockGroup(cardId, i)
      if (!units || !units.length) { out.no_units++; continue }
      // 펼친 본문 머리와 같은 구성 함수(buildHousingUnitList → renderHousingUnitGroup 머리 · 묶음 밖 줄은 그 행 하나)
      const b = buildHousingUnitList(units)
      let sum = 0, ok = true
      const headN = (us, tot) => { const pick = zfReserveCommon(us, '모집예비자수'); return pick && zfReserveOnly(pick, tot) ? pick.value : tot }
      for (const g of b.groups) { const n = headN(g.units, g.total !== undefined ? g.total : g.recruit); if (n == null) { ok = false; break } sum += Number(n) }
      if (ok) for (const u of b.plain) { const n = headN([u], u.recruit_count); if (n == null) { ok = false; break } sum += Number(n) }
      if (!ok) { out.no_head++; continue }
      out.compared++
      const lineN = Number(m[1]) + (sim && out.compared === 1 ? 1 : 0)   // SIMULATE=block_line — 첫 견줌 하나를 일부러 어긋나게
      if (lineN !== sum) out.diff.push(`${aid}#${i + 1} 줄 「${txt.replace(/\s*▾\s*$/, '').trim()}」 ↔ 펼친 합 ${sum}`)
    }
    toggleDetail(cardId, el, 'test')
  }
  return out
}

/** 판정 — { status, value } */
export function judgeBlockLines(r) {
  if (!r || r.err) return { status: 'warn', value: `못 잼: ${r ? r.err : '결과 없음'}` }
  const head = `대상 카드 ${r.targets} · 편 카드 ${r.cards} · 블록 ${r.blocks} · 견줌 ${r.compared}(숫자 없는 줄 ${r.no_number} · 세대 없는 블록 ${r.no_units} · 머리 수 빈 묶음 ${r.no_head} · 못 엶 ${r.open_fail})`
  if (r.diff.length) return { status: 'warn', value: `${head} · 다름 ${r.diff.length}: ${r.diff.slice(0, 4).join(' / ')}` }
  if (r.compared === 0) return { status: 'warn', value: `${head} · 견준 블록 0 — 재지 못함` }
  return { status: 'pass', value: `${head} · 다름 0` }
}
