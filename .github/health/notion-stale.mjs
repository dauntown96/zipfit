// 낡은 트리거 · 현행 문서 날짜 절(2026-12-08 · 우편함 「코드·운영 — 12-08 셋째 묶음」 1~3 · 다운님 12-08 12:21 해결 방안 C) — health-ops ℹ️(판정 0 · 이슈 0 · HARD 밖).
//   🔴 Notion 은 읽기만 한다(GET · 질의 POST 만 — 페이지·블록 쓰기 호출 없음). 토큰 = 환경 변수 NOTION_TOKEN(내부 통합 · 값 출력 0) · 없으면 「못 셈」.
//   ① 백로그 종결 아닌 행의 「재검토 트리거」·「다음 행동」 글에서 우편함 페이지 id(앞 20자) → 그 우편 상태가 「검증 완료」(우편함 DB 를 통합이 못 읽으면 「상태 못 봄」 셈만)
//   ② 같은 글의 PR 번호(#NNN) 중 이미 병합된 것 ③ 「트리거 날짜」 < 오늘(KST) · 「재검토 트리거」 글의 날짜(YYYY-MM-DD)가 모두 오늘 이전
//   ④ 상태 보류·확인대기 ∧ 「미룬 까닭」 빈 행 ⑤ 「재검토 트리거」에 「런칭 직후/뒤」 ∧ 날짜·PR·우편 id 없음(런칭 2026-10-30 지남 — 사건으로 못 셈)
//   현행 문서 날짜 절(백로그 3f38aaa7e15581979f5d): L0 · L1 · 매뉴얼 ②~⑦⑨⑩(하위 ⑩-n 포함)⑪ — 제목이 「YYYY-MM-DD」로 시작 · 「개정 이력」 제목 · 글자 수가 기준(notion-doc-size.json)보다 30% 넘게 늚.

export const BACKLOG_DB = '7786386dbb054269bdff55033aafe19e'
export const MAILBOX_DB = 'eeb36bcacbff40bb816716b1b393f4be'
export const DOC_PAGES = [
  ['L0', '3b48aaa7e15581f88981d0c636de780c'], ['L1', '3b48aaa7e15581e9b6f5ceb664fd831e'],
  ['②', '3b48aaa7e15581a9b58de674e8280e35'], ['③', '3b48aaa7e1558113a420e4a379c6dad0'], ['④', '3b58aaa7e15581eb8d45f1591aff0dd3'],
  ['⑤', '3b88aaa7e155813db85ae47298d1401f'], ['⑥', '3b58aaa7e15581b0a227fc909c560d16'], ['⑦', '3b48aaa7e155816ea873d4c3f006510a'],
  ['⑨', '3b98aaa7e155812686b6ff3d11ea43fa'], ['⑩', '3ce8aaa7e155813ca69ff94e71a82277'], ['⑪', '3db8aaa7e15581dd90d5c6f1626ea3d1'],
]
export const KIND_NAME = { mail: '우편 검증 완료', pr: 'PR 병합됨', date: '날짜 지남', reason: '미룬 까닭 빈', launch: '런칭 뒤만' }

const plain = p => !p ? '' : p.type === 'title' ? p.title.map(t => t.plain_text).join('')
  : p.type === 'rich_text' ? p.rich_text.map(t => t.plain_text).join('') : ''
const dashless = s => s.replace(/-/g, '')
const ID20 = /(?<![0-9a-f])([0-9a-f]{20})(?:[0-9a-f]{12})?(?![0-9a-f])/g
export const idsIn = s => [...new Set([...dashless(s).matchAll(ID20)].map(m => m[1]).filter(x => /[a-f]/.test(x) && /[0-9]/.test(x)))]
// PR 번호는 세 자리 이상만(「#16 분석 중 카드」 같은 순위 번호와 가름)
export const prsIn = s => [...new Set([...s.matchAll(/(?:^|[^0-9A-Za-z&])#(\d{3,5})(?![0-9])/g)].map(m => Number(m[1])))]
export const datesIn = s => [...s.matchAll(/(?<![0-9])(20\d\d-\d\d-\d\d)(?![0-9])/g)].map(m => m[1])

// rows = Notion 백로그 질의 결과 · ctx = { today:'YYYY-MM-DD', mail: Map(앞20자 → 상태) | null, merged: Set(PR 번호) }
export function judgeStale(rows, ctx) {
  const out = []
  let mailSeen = 0
  for (const r of rows) {
    const p = r.properties || {}
    const st = p['상태']?.select?.name || ''
    if (st === '종결') continue
    const trig = plain(p['재검토 트리거']), next = plain(p['다음 행동']), why = plain(p['미룬 까닭'])
    const both = trig + '\n' + next
    const kinds = [], why_ = []
    const ids = idsIn(both)
    if (ids.length) mailSeen++
    if (ctx.mail) {
      const done = ids.filter(i => ctx.mail.get(i) === '검증 완료')
      if (done.length) { kinds.push('mail'); why_.push('우편 ' + done[0]) }
    }
    const prs = prsIn(both).filter(n => ctx.merged.has(n))
    if (prs.length) { kinds.push('pr'); why_.push('#' + prs.slice(0, 3).join(' #')) }
    const td = p['트리거 날짜']?.date?.start?.slice(0, 10)
    const ds = datesIn(trig)
    if ((td && td < ctx.today) || (ds.length && ds.every(d => d < ctx.today))) {
      kinds.push('date'); why_.push(td && td < ctx.today ? '트리거 날짜 ' + td : '글 날짜 ' + ds.sort().at(-1))
    }
    if ((st === '보류' || st === '확인대기') && !why.trim()) { kinds.push('reason'); why_.push(st) }
    if (/런칭\s*(직후|뒤|후)/.test(trig) && !ds.length && !prsIn(trig).length && !idsIn(trig).length) { kinds.push('launch'); why_.push('런칭') }
    if (kinds.length) out.push({ title: plain(p['항목']).slice(0, 60), url: r.url, state: st, kinds, why: why_.join(' · ') })
  }
  const by = Object.fromEntries(Object.keys(KIND_NAME).map(k => [k, out.filter(o => o.kinds.includes(k)).length]))
  return { items: out, by, mailSeen }
}

// 🔵 2026-12-09(우편함 「코드·운영 — 12-09 둘째 묶음」 4 · 12-09 묶음 회신 ② 2 — claude.ai 판단 동의) — 값에 서는 행 = 사건이 끝난 행(우편 검증 완료 · PR 병합됨)만.
//    날짜 지남 · 미룬 까닭 빈 · 런칭 뒤만은 꼴별 요약 수로만 남긴다(첫 값 「걸린 행 138/148」 — 날짜 꼴이 대부분이라 값이 읽히지 않았다).
export const EVENT_KINDS = ['mail', 'pr']
export function staleValue(j, mailOk, nRows) {
  const ev = j.items.filter(o => o.kinds.some(k => EVENT_KINDS.includes(k)))
  const kinds = Object.entries(KIND_NAME).map(([k, n]) => `${n} ${k === 'mail' && !mailOk ? '못 봄' : j.by[k]}`).join(' · ')
  const top = ev.slice(0, 10).map(o => `${o.title.slice(0, 18)}(${o.kinds.filter(k => EVENT_KINDS.includes(k)).map(k => KIND_NAME[k]).join('+')})`).join(' / ')
  return `사건 끝난 행 ${ev.length}/${nRows}(우편 검증 완료 · PR 병합됨) · 꼴별 요약 — ${kinds} · 어느 꼴이든 걸린 행 ${j.items.length}`
    + `${mailOk ? '' : ` · 우편 id 든 행 ${j.mailSeen}(우편함 DB 가 통합 연결 밖 — 상태 못 봄)`}${top ? ' · 앞 10: ' + top : ''}`
}

// 현행 문서: blocks = [{type, text, depth}] → 날짜 제목 · 개정 이력 제목 · 글자 수
export function docFindings(name, blocks, baseChars) {
  const heads = blocks.filter(b => /^heading_[123]$/.test(b.type))
  const dated = heads.filter(b => /^\s*20\d\d-\d\d-\d\d/.test(b.text)).map(b => b.text.slice(0, 40))
  const rev = heads.filter(b => /개정\s*이력/.test(b.text)).map(b => b.text.slice(0, 40))
  const chars = blocks.reduce((a, b) => a + b.text.length, 0)
  const jump = baseChars ? chars > baseChars * 1.3 : false
  return { name, chars, base: baseChars ?? null, dated, rev, jump }
}

// ── Notion 읽기(fetch 만 · 쓰기 호출 없음) ──
export function notionClient(token, fetchFn = fetch) {
  let last = 0
  const call = async (path, body) => {
    const wait = 350 - (Date.now() - last); if (wait > 0) await new Promise(r => setTimeout(r, wait)); last = Date.now()
    const res = await fetchFn('https://api.notion.com/v1/' + path, {
      method: body ? 'POST' : 'GET', body: body ? JSON.stringify(body) : undefined,
      headers: { Authorization: 'Bearer ' + token, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' } })
    const j = await res.json().catch(() => ({}))
    return { status: res.status, j }
  }
  const queryAll = async db => {
    const rows = []; let cur
    for (let i = 0; i < 50; i++) {
      const r = await call(`databases/${db}/query`, { page_size: 100, ...(cur ? { start_cursor: cur } : {}) })
      if (r.status !== 200) return { status: r.status, rows }
      rows.push(...r.j.results); if (!r.j.has_more) break; cur = r.j.next_cursor
    }
    return { status: 200, rows }
  }
  // 한 페이지의 블록(하위 페이지·DB 안으로는 내려가지 않음 · childPages 로 따로 돌려줌)
  const blocksOf = async (id, depth = 0, acc = { blocks: [], childPages: [], calls: 0, status: null }) => {
    let cur
    for (let i = 0; i < 40; i++) {
      const r = await call(`blocks/${id}/children?page_size=100${cur ? '&start_cursor=' + cur : ''}`); acc.calls++
      if (acc.status === null) acc.status = r.status
      if (r.status !== 200) break
      for (const b of r.j.results) {
        if (b.type === 'child_page') { acc.childPages.push([b.child_page.title, b.id.replace(/-/g, '')]); continue }
        if (b.type === 'child_database') continue
        const rt = b[b.type]?.rich_text
        acc.blocks.push({ type: b.type, depth, text: Array.isArray(rt) ? rt.map(t => t.plain_text).join('') : '' })
        if (b.has_children && depth < 6) await blocksOf(b.id, depth + 1, acc)
      }
      if (!r.j.has_more) break; cur = r.j.next_cursor
    }
    return acc
  }
  return { call, queryAll, blocksOf }
}

// GitHub — 번호마다 pulls/N 를 읽어 merged_at 이 있으면 병합(이슈 번호·없는 번호는 404 → 셈 밖). token = GITHUB_TOKEN(읽기).
export async function mergedSet(nums, token, repo = 'dauntown96/zipfit', fetchFn = fetch) {
  const out = new Set(); let fail = 0
  for (const n of nums.slice(0, 200)) {
    const res = await fetchFn(`https://api.github.com/repos/${repo}/pulls/${n}`, { headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' } })
    if (res.status === 200) { const j = await res.json(); if (j.merged_at) out.add(n) } else if (res.status !== 404) fail++
  }
  return { merged: out, fail }
}
