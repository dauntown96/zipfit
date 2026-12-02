// GH(경기주택도시공사) 청약센터 목록·상세 HTML 파서 — collect-gh-announcements 가 쓴다(재현 시험: node scripts/gh-parse.test.mjs).
//
// 🔵 2026-10-28(우편함 「코드·운영(브랜치만 · 병합 0) — GH 수집기 …」) — 실물 HTML(apply.gh.or.kr · 2026-10-28 받음)로 짠 꼴.
//   목록: /sb/sr/<board>/selectPbancRentHouseList.do — 표 칸 [번호 · 유형 · 공고명 · 지역 · 첨부 · 게시일 · 마감일 · 상태 · 경쟁률 · 조회수].
//         🔴 「번호」 칸은 페이지 안 행 번호(1~10)다 — 식별자는 공고명 <a> 의 data-pbancNo(게시글 ID)다(SH seq 두 종류 선례 · ⑧ 2026-08-19).
//         ⚠️ 일부 <td> 는 닫는 태그가 없다(지역 · 마감일 · 상태 칸) — 그래서 칸을 「<td」 로 가른다.
//   상세: /sb/sr/<board>/selectPbancDetailView.do (GET·POST 모두 200 — previewYn · pbancNo · pbancKndCd · bizTyNm)
//         공고문 첨부 = apply-cdn.gh.or.kr/sr/<board>/selectFileDown.do?… 링크 · 지구 탭마다 「공급일정」 목록(온라인·현장 접수기간 · 당첨자발표일).
// 🔴 짓지 않는다 — 접수 창은 상세의 「…접수기간 : 시작 ~ 끝」 줄이 **하나의 날짜 창으로 읽힐 때만** 낸다(지구 24개 · 온라인·현장이 같은 창이면 하나).
//   끝이 비었거나(「2026.09.01 09:00 ~」 연천 기숙사 811) 창이 둘 이상이면 null — 틀린 날짜보다 빈 날짜(SH parse.ts 와 같은 축).

export type GhBoard = 'sr7150' | 'sr7155'

export type GhListRow = {
  board: GhBoard
  pbancNo: string
  pbancKndCd: string      // 01 = 본공고 · 02 = 정정공고(목록 실측 — 788 · 778 · 770 이 02)
  bizTyNm: string
  previewYn: string
  type: string | null     // 유형 칸(행복주택 · 국민임대 · 장기전세 · 통합공공임대 · 공공임대 · 매입임대)
  title: string
  area: string | null     // 지역 칸 원문 — 🔴 공고 단위 지역이 아니다(지구 24개인 839 가 「성남시」) · 칸 그대로 둔다
  announceDate: string | null
  closeDate: string | null // 마감일 칸 — 「-」 는 null(운영기관 상시 접수 등)
  status: string           // 상태 칸 원문 — 「-」 는 ''
}

export type GhFile = { url: string; label: string; filename: string; bytes: number | null }
/** 상세 「단지 관련 이미지 정보」 탭 하나(2026-11-18 · 우편함 「코드·운영 — 7장 …」 3) — 탭 표기(「32B 평면도」 · 「조감도」)는 원문 글자 그대로.
 *  url = 원본 받기(selectCtlgFileDown.do — 페이지 스크립트 nextUrl 과 같은 꼴 · 쿼리 넷). */
export type GhImage = { label: string; index: number; bizCd: string; atchFileSn: string; atchFileDtlSn: string; ver: string; url: string }
export type Window = { start: string; end: string }
export type GhDetail = {
  title: string | null
  status: string | null
  type: string | null
  announceDate: string | null
  files: GhFile[] | null
  windows: { kind: string; raw: string }[]   // 「…접수기간」 줄 원문(지구 탭마다 · 중복 포함)
  winnerRaw: string[]                        // 「당첨자발표일」 줄 원문
  addresses: string[]                        // 지구별 소재지 원문
  images: GhImage[]                          // 「단지 관련 이미지 정보」 탭(없으면 빈 배열)
  noticeWindows: { kind: string; raw: string }[]  // 「안내사항」 상자 「□ 접수기간」 아래 「○ 이름 : 내용」 줄 원문(공급일정 없는 매입 공고 · 2026-11-30)
}

export const decode = (s: string) => s
  .replace(/&nbsp;/g, ' ').replace(/&#0*39;/g, "'").replace(/&quot;/g, '"')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

const text = (s: string) => decode(s.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
const dash = (s: string | null | undefined) => { const t = (s ?? '').trim(); return t === '-' ? '' : t }
const ymd = (s: string | null | undefined): string | null => {
  const m = (s ?? '').match(/(\d{4})[-.](\d{1,2})[-.](\d{1,2})/)
  return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : null
}

/** 마지막 쪽 번호 — 「맨끝으로」 링크의 data-page. 없으면 쪽 링크 최대치 · 그것도 없으면 1. */
export function parseTotalPages(html: string): number {
  const last = html.match(/data-page="(\d+)"[^>]*>(?:(?!<\/a>)[\s\S])*맨끝으로/)
  if (last) return Math.max(1, parseInt(last[1]))
  const nums = [...html.matchAll(/data-page="(\d+)"/g)].map(m => parseInt(m[1]))
  return nums.length ? Math.max(1, ...nums) : 1
}

export function parseList(html: string, board: GhBoard): GhListRow[] {
  const h = html.replace(/<!--[\s\S]*?-->/g, '')
  const tb = h.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i)
  if (!tb) return []
  const out: GhListRow[] = []
  for (const trM of tb[1].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const tr = trM[1]
    const a = tr.match(/<a\b([^>]*\bdata-pbancNo="(\d+)"[^>]*)>([\s\S]*?)<\/a>/i)
    if (!a) continue   // 「등록된 공고가 없습니다」 같은 행
    const attr = (k: string) => (a[1].match(new RegExp(`data-${k}="([^"]*)"`, 'i')) ?? [, ''])[1] ?? ''
    const cells = tr.split(/<td\b[^>]*>/i).slice(1).map(text)
    if (cells.length < 8) continue
    const title = text(a[3])
    if (!title) continue
    out.push({
      board, pbancNo: a[2], pbancKndCd: attr('pbancKndCd'), bizTyNm: decode(attr('bizTyNm')), previewYn: attr('previewYn') || 'N',
      type: dash(cells[1]) || null, title, area: dash(cells[3]) || null,
      announceDate: ymd(cells[5]), closeDate: ymd(cells[6]), status: dash(cells[7]),
    })
  }
  return out
}

// 🔵 2026-12-02(우편함 「코드·운영 — 마흔다섯째」 2 · 마흔넷째 ⑦ 2) — 공지사항 목록(/sr/sr7190/selectNoticeList.do 1쪽 · GET).
//   행 = <tr>(고정 공지는 class="noti") · 제목 <a data-sn="번호"> · 셋째 칸 첨부 그림(hwp·pdf …) · 넷째 칸 게시일 · 다섯째 칸 조회수(싣지 않음).
//   상세 = GET /sr/sr7190/selectNoticeDetailView.do?bbsSn=번호(2026-12-02 실측 200 — 화면은 POST 폼).
export type GhNotice = { sn: number; title: string; postedOn: string | null; pinned: boolean; hasFiles: boolean }
export function parseNoticeList(html: string): GhNotice[] {
  const h = html.replace(/<!--[\s\S]*?-->/g, '')
  const tb = h.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i)
  if (!tb) return []
  const out: GhNotice[] = []
  for (const trM of tb[1].matchAll(/<tr([^>]*)>([\s\S]*?)<\/tr>/gi)) {
    const tr = trM[2]
    const a = tr.match(/<a\b[^>]*\bdata-sn="(\d+)"[^>]*>([\s\S]*?)<\/a>/i)
    if (!a) continue
    const title = text(a[2])
    if (!title) continue
    const cells = tr.split(/<td\b[^>]*>/i).slice(1)
    const row = { sn: parseInt(a[1]), title, postedOn: ymd(text(cells[3] ?? '')),
      pinned: /\bnoti\b/.test(trM[1]), hasFiles: /<img\b/i.test(cells[2] ?? '') }
    // 🔵 2026-12-02(마흔여섯째 회차 중 · 마흔다섯째 첫 수집 12:38 upsert 실패 「ON CONFLICT … a second time」) — 고정 공지가 일반 목록에도 다시 나온다(459 · 449) →
    //    번호마다 한 행(첫 행 제목 · 고정·첨부는 둘 중 하나라도 참).
    const seen = out.find(x => x.sn === row.sn)
    if (seen) { seen.pinned ||= row.pinned; seen.hasFiles ||= row.hasFiles }
    else out.push(row)
  }
  return out
}

export function parseDetail(html: string): GhDetail {
  const h = html.replace(/<!--[\s\S]*?-->/g, '')
  const th = (name: string) => {
    const m = h.match(new RegExp(`<th scope="row">${name}</th>\\s*<td[^>]*>([\\s\\S]*?)</td>`))
    return m ? (text(m[1]) || null) : null
  }
  const files: GhFile[] = []
  for (const m of h.matchAll(/<a\s+href="(https:\/\/apply-cdn\.gh\.or\.kr\/sr\/sr715[05]\/selectFileDown\.do\?[^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const url = decode(m[1])
    const t = text(m[2])
    const bm = t.match(/^(.*?)\s*\((\d+)\s*Byte\)\s*$/)
    const name = (bm ? bm[1] : t).trim()
    if (!name || files.some(f => f.url === url)) continue
    files.push({ url, label: name, filename: name, bytes: bm ? parseInt(bm[2]) : null })
  }
  const windows: { kind: string; raw: string }[] = []
  const winnerRaw: string[] = []
  for (const m of h.matchAll(/<li class="mt5">\s*<span>\s*<b>\s*([^<:]*?)\s*:\s*<\/b>([\s\S]*?)<\/span>/g)) {
    const kind = text(m[1]), raw = text(m[2])
    if (/접수기간$/.test(kind)) windows.push({ kind, raw })
    else if (/당첨자\s*발표/.test(kind)) winnerRaw.push(raw)
  }
  // 🔵 2026-11-30(우편함 「코드·운영 — 서른째」 1 · GH_855) — 매입 공고는 공급일정 줄(li.mt5)이 없고 접수기간을 「안내사항」 상자 글에만 적는다:
  //   「□ 접수기간<br/> ○ 1순위 : 26.12.09.(수) 10:00~17:00<br/> ○ 2, 3순위 : 26.12.10.(목) 10:00 ~ 26.12.11.(금) 17:00<br/>□ 신청자격 …」
  //   「□ 접수기간」 줄 다음부터 다음 「□」 줄 앞까지의 「○ 이름 : 내용」 줄을 그대로 모은다(판정은 applyWindow).
  const noticeWindows: { kind: string; raw: string }[] = []
  const box = h.match(/<div class="bg_box">\s*<span>([\s\S]*?)<\/span>/)
  if (box) {
    const lines = box[1].split(/<br\s*\/?>/i).map(x => decode(x.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim())
    let inside = false
    for (const ln of lines) {
      if (/^□/.test(ln)) { inside = /^□\s*접수\s*기간\s*$/.test(ln); continue }
      if (!inside || !ln) continue
      const m = ln.match(/^[○◦·•-]\s*([^:]+?)\s*:\s*(.+)$/)
      noticeWindows.push(m ? { kind: m[1], raw: m[2] } : { kind: '', raw: ln })
    }
  }
  const addresses = [...h.matchAll(/<th scope="row">소재지<\/th>\s*<td[^>]*>\s*<span>([\s\S]*?)<\/span>/g)].map(m => text(m[1])).filter(Boolean)
  // 「단지 관련 이미지 정보」 — 탭 단추 onclick="javascript:fn_chgSn('<bizCd>','<atchFileSn>','<atchFileDtlSn>','<ver>')" + 단추 글자(탭 표기).
  //   원본 받기 주소의 앞부분은 같은 페이지 스크립트 「var nextUrl = "https://apply-cdn.gh.or.kr/sr/<게시판>/selectCtlgFileDown.do?…"」에서 읽는다(게시판 경로를 짓지 않는다).
  //   스크립트에서 못 읽으면 받기 주소를 만들지 않고 탭도 내지 않는다(빈 배열 — 틀린 주소보다 빈 목록).
  const base = (h.match(/var nextUrl = "(https:\/\/apply-cdn\.gh\.or\.kr\/sr\/sr715[05]\/selectCtlgFileDown\.do)\?/) ?? [])[1]
  const images: GhImage[] = []
  if (base) {
    for (const m of h.matchAll(/fn_chgSn\('(\w+)','(\d+)','(\d+)','(\w+)'\)"[^>]*>([\s\S]*?)<\/button>/g)) {
      const [, bizCd, atchFileSn, atchFileDtlSn, ver] = m
      const label = text(m[5])
      if (!label || images.some(x => x.atchFileSn === atchFileSn && x.atchFileDtlSn === atchFileDtlSn)) continue
      images.push({ label, index: images.length, bizCd, atchFileSn, atchFileDtlSn, ver,
        url: `${base}?${new URLSearchParams({ bizCd, atchFileSn, ver, atchFileDtlSn }).toString()}` })
    }
  }
  return {
    title: th('공고명'), status: th('공고상태'), type: th('유형'), announceDate: ymd(th('공고일')),
    files: files.length ? files : null, windows, winnerRaw, addresses, images, noticeWindows,
  }
}

// 안내사항 날짜 한 개 — 「26.12.09.(수)」 · 「2026.12.09」 꼴(두 자리 연도는 20YY) · 요일 괄호·끝 점 허용.
const NOTICE_DAY = String.raw`(\d{4}|\d{2})\.\s?(\d{1,2})\.\s?(\d{1,2})\.?(?:\s*\([월화수목금토일]\))?`
const NOTICE_HM = String.raw`(?:\s*\d{1,2}:\d{2})?`
const noticeYmd = (y: string, m: string, d: string) => `${y.length === 2 ? '20' + y : y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`

/** 안내사항 「○ 이름 : 내용」 한 줄 → 날짜 창(하루면 시작 = 끝) · 못 읽으면 null. 시각은 버린다(지금 칸 꼴). */
export function noticeLineWindow(raw: string): Window | null {
  const t = raw.trim()
  const range = t.match(new RegExp(`^${NOTICE_DAY}${NOTICE_HM}\\s*~\\s*${NOTICE_DAY}${NOTICE_HM}$`))
  if (range) return { start: noticeYmd(range[1], range[2], range[3]), end: noticeYmd(range[4], range[5], range[6]) }
  const day = t.match(new RegExp(`^${NOTICE_DAY}(?:\\s*\\d{1,2}:\\d{2}\\s*~\\s*\\d{1,2}:\\d{2})?$`))
  if (day) { const x = noticeYmd(day[1], day[2], day[3]); return { start: x, end: x } }
  return null
}

/** 상세의 접수기간 줄들이 하나의 날짜 창일 때만 창을 낸다.
 *  🔵 2026-11-30 — 공급일정 줄이 없으면 안내사항 「□ 접수기간」 줄(순위별)을 본다: 줄마다 다 읽혀야 하고 · 창 = 가장 이른 시작 ~ 가장 늦은 끝(순위 사이 빈 날 포함). 하나라도 못 읽으면 null(추측 0). */
export function applyWindow(d: GhDetail): { window: Window | null; why: string } {
  if (!d.windows.length) {
    const nw = d.noticeWindows ?? []
    if (!nw.length) return { window: null, why: '공급일정 접수기간 줄 없음' }
    const ws: Window[] = []
    for (const w of nw) {
      const x = noticeLineWindow(w.raw)
      if (!x) return { window: null, why: `안내사항 접수기간 줄을 날짜로 읽지 못함: ${w.kind ? w.kind + ' : ' : ''}「${w.raw}」` }
      if (x.end < x.start) return { window: null, why: `안내사항 끝이 시작보다 앞: ${w.raw}` }
      ws.push(x)
    }
    const start = ws.map(x => x.start).sort()[0], end = ws.map(x => x.end).sort().at(-1)!
    return { window: { start, end }, why: `안내사항 접수기간 ${ws.length}줄 → 첫 시작 ~ 마지막 끝` }
  }
  const set = new Set<string>()
  for (const w of d.windows) {
    const m = w.raw.match(/^(\d{4}\.\d{1,2}\.\d{1,2})(?:\s+\d{1,2}:\d{2})?\s*~\s*(\d{4}\.\d{1,2}\.\d{1,2})(?:\s+\d{1,2}:\d{2})?$/)
    if (!m) return { window: null, why: `날짜 창으로 읽히지 않는 줄: ${w.kind} 「${w.raw}」` }
    const s = ymd(m[1])!, e = ymd(m[2])!
    if (e < s) return { window: null, why: `끝이 시작보다 앞: ${w.raw}` }
    set.add(`${s}~${e}`)
  }
  if (set.size !== 1) return { window: null, why: `접수 창 ${set.size}개: ${[...set].join(' · ')}` }
  const [start, end] = [...set][0].split('~')
  return { window: { start, end }, why: `${d.windows.length}줄 → 창 하나` }
}

/** 당첨자발표일 — 날짜가 하나로 읽힐 때만. */
export function winnerDate(d: GhDetail): string | null {
  const s = new Set(d.winnerRaw.map(ymd).filter((x): x is string => !!x))
  return s.size === 1 ? [...s][0] : null
}

/** 지구 소재지가 모두 같은 「경기도 <시·군>」 이면 그 시·군 — 하나가 아니면 null(지구 24개 공고 · 매입임대처럼 소재지 칸 없는 공고). */
export function sigunguOf(d: GhDetail): string | null {
  const s = new Set<string>()
  for (const a of d.addresses) {
    const m = a.match(/^경기도\s+(\S+?[시군])(?:\s|$)/)
    if (!m) return null
    s.add(m[1])
  }
  return s.size === 1 ? [...s][0] : null
}
