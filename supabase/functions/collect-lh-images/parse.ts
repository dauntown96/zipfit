// LH 공고 페이지 「단지 관련 이미지 정보」 — 페이지 HTML 파싱(순수 함수 · DB 없음 · 네트워크 없음).
// index.ts 와 로컬 시험(컨테이너 node --experimental-strip-types)이 함께 쓴다. 🔴 여기서 supabase 를 부르지 않는다.
//
// 페이지 구조(2026-10-02 실측 · 고령다산2 …0746 · 전주·완주 …0733 · 마산중리1 …0692 · 양산 …0825):
//   ① 평면도 탭 — 인라인 스크립트 한 줄 `var wrtancFloorplan = JSON.parse('[[{…},…],[…]]');`
//      바깥 배열 = 단지 탭 순서 · 안쪽 = 형별 평면도 {sbdLgoNo, htyNna(형 표기), cmnAhflNm, cmnAhflSn, cmnAhflSz, lsSplInfUplFlDsCdNm:'평면도'}.
//      같은 꼴의 주석 줄(`// var wrtancFloorplan = …`)이 앞에 있다 — 주석은 읽지 않는다.
//   ② 나머지 이미지 탭(단지조감도·단지배치도·동호배치도·위치도·카다로그·기타) — onClickPlanTab 안의
//      `list.push("{cmnAhflSn=…, sbdLgoNo=…, …, cmnAhflNm=…, cmnAhflSz=…, lsSplInfUplFlDsCdNm=…}");` (Java Map 문자열).
//      같은 목록이 onchangeImageTab 에 객체 꼴로 한 번 더 나온다 — 문자열 꼴만 읽는다.
//      sbdLgoNo 가 같은 두 단지 탭은 같은 파일을 두 번 싣는다(…0733 완주봉동 7장) — (sbdLgoNo, cmnAhflSn)으로 한 번만 센다.
//   받기: GET /lhapply/lhFile.do?fileid=<cmnAhflSn> (페이지 다운로드 버튼과 같은 경로) — 🔴 수집은 받지 않는다(목록만).
//   상세 API dsSbdAhfl 은 이 목록과 같지 않다(고령다산2 36·51형 평면도가 API에 없다 — 2026-09-29 실측). 그래서 페이지를 읽는다.

export type ComplexImage = {
  sbd_lgo_no: string
  tab: '평면도' | '이미지'
  tab_index: number | null     // 평면도만 — wrtancFloorplan 바깥 배열 순서
  file_sn: number
  file_name: string
  file_kind: string | null     // lsSplInfUplFlDsCdNm 원문
  hty_nna: string | null       // 평면도 형 표기 원문(36형 · 46A · 51 …)
  file_size: number | null
}

// imageArea — 「단지 관련 이미지 정보」 영역의 표지(제목 · 탭 스크립트 · wrtancFloorplan 언급)가 하나라도 있는가.
//   🔵 2026-10-12 — 전세임대(…19376·…19546·…19550·…19551) 공고 페이지에는 이 영역이 통째로 없다(표지 0 · 평면도 줄 0).
//   영역이 없으면 평면도 줄이 없는 것이 정상이고, 영역이 있는데 평면도 줄이 없을 때만 페이지 꼴이 바뀐 것이다(index.ts).
export type ParseResult = { pageOk: boolean; floorplanLine: boolean; imageArea: boolean; files: ComplexImage[] }

const IMAGE_AREA_MARKERS = ['단지 관련 이미지 정보', 'onClickPlanTab', 'onchangeImageTab', 'wrtancFloorplan']

// JS 홑따옴표 문자열 본문 → 실제 문자열(\' \" \\ \/ 만 푼다 — 그 밖의 역슬래시는 JSON 이 읽게 둔다).
function unescapeJsSingle(s: string): string {
  return s.replace(/\\(['"\\/])/g, (m, c) => (c === '\\' ? '\\\\' : c))
}

const num = (v: unknown): number | null => {
  if (v == null || v === '' || v === 'null') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}
const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' && v !== 'null' ? v : null)

export function parseComplexImages(html: string): ParseResult {
  const pageOk = html.includes('selectWrtancInfo') || html.includes('wrtancFloorplan')
  const out: ComplexImage[] = []
  const seen = new Set<string>()
  const push = (f: ComplexImage) => {
    const k = `${f.sbd_lgo_no}|${f.file_sn}`
    if (seen.has(k)) return
    seen.add(k)
    out.push(f)
  }
  let floorplanLine = false
  for (const line of html.split('\n')) {
    const m = /^\s*var\s+wrtancFloorplan\s*=\s*JSON\.parse\('(.*)'\);?\s*$/.exec(line)
    if (!m) continue
    floorplanLine = true
    const tabs = JSON.parse(unescapeJsSingle(m[1])) as Record<string, unknown>[][]
    if (!Array.isArray(tabs)) throw new Error('wrtancFloorplan 이 배열이 아니다')
    tabs.forEach((tab, ti) => {
      if (!Array.isArray(tab)) return
      for (const f of tab) {
        const sn = num(f.cmnAhflSn)
        const name = str(f.cmnAhflNm)
        if (!sn || !name) continue                       // 빈 탭 자리({}) — 페이지도 「이미지가 없습니다」
        push({
          sbd_lgo_no: str(f.sbdLgoNo) ?? '', tab: '평면도', tab_index: ti, file_sn: sn, file_name: name,
          file_kind: str(f.lsSplInfUplFlDsCdNm), hty_nna: str(f.htyNna), file_size: num(f.cmnAhflSz),
        })
      }
    })
    break
  }
  for (const m of html.matchAll(/list\.push\("\{(cmnAhflSn=[^"]*)\}"\);/g)) {
    const kv: Record<string, string> = {}
    for (const part of m[1].split(/, (?=[A-Za-z]+=)/)) {
      const i = part.indexOf('=')
      if (i > 0) kv[part.slice(0, i)] = part.slice(i + 1)
    }
    const sn = num(kv.cmnAhflSn)
    const name = str(kv.cmnAhflNm)
    if (!sn || !name) continue
    push({
      sbd_lgo_no: str(kv.sbdLgoNo) ?? '', tab: '이미지', tab_index: null, file_sn: sn, file_name: name,
      file_kind: str(kv.lsSplInfUplFlDsCdNm) ?? str(kv.ahflDesc), hty_nna: null, file_size: num(kv.cmnAhflSz),
    })
  }
  const imageArea = IMAGE_AREA_MARKERS.some(k => html.includes(k))
  return { pageOk, floorplanLine, imageArea, files: out }
}

// 🔵 2026-12-08(우편함 「코드·운영 — 12-08 여덟째」 ①) — 「단지 관련 위치 정보」 탭 좌표(건설형 임대만 — 매입·전세·집주인 페이지에는 이 절이 없다).
//   탭마다(같은 N): `<div id="wrtancSbdTabN"` → `<h4 class="tit2">단지명</h4>` → `<li class="w100">소재지 : …</li>`
//   → 숨은 폼 `<input type="hidden" name="sbdLgoNo" value="D00056">`(단지지방자치단체번호) → `var lat_N = "…"; var lng_N = "…";`(naver LatLng(lat_N, lng_N)).
//   탭 이름은 `<a href="javascript:changeTab('N');" id="tagAN">이름</a>`(단지 하나면 없을 수 있다).
//   🔴 값은 원문 그대로 돌려준다(가공 0) — 좌표가 한국 범위(위도 33~39 · 경도 124~132)에 없으면 그 탭은 좌표 없음으로 둔다.
//   접수처 지도(네이버 지오코딩 · `<!-- <li class="w100">소재지 :`)는 탭 구획 밖이라 읽지 않는다.
export type MapTab = { tab_no: number; tab_name: string | null; complex_name: string | null; page_address: string | null; sbd_lgo_no: string | null; lat: number | null; lng: number | null }

const stripTags = (s: string) => s.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()

export function parseMapTabs(html: string): MapTab[] {
  const out: MapTab[] = []
  const latRe = /var\s+lat_(\d+)\s*=\s*"([^"]*)"/g
  let m: RegExpExecArray | null
  let prevEnd = 0
  const seen = new Set<number>()
  while ((m = latRe.exec(html))) {
    const n = Number(m[1])
    if (seen.has(n)) continue
    seen.add(n)
    const lngM = new RegExp(`var\\s+lng_${n}\\s*=\\s*"([^"]*)"`).exec(html.slice(m.index, m.index + 2000))
    const divAt = html.lastIndexOf(`id="wrtancSbdTab${n}"`, m.index)
    const start = divAt >= 0 ? divAt : prevEnd
    const chunk = html.slice(start, m.index)
    prevEnd = m.index + m[0].length
    // 구획 안 마지막 것을 쓴다(구획이 없는 꼴이면 앞 탭 좌표 뒤부터)
    const lastOf = (re: RegExp) => { let x: RegExpExecArray | null, v: string | null = null; while ((x = re.exec(chunk))) v = x[1]; return v }
    const addrRaw = lastOf(/<li[^>]*>\s*소재지\s*:\s*([\s\S]*?)<\/li>/g)
    const sbd = lastOf(/name="sbdLgoNo"\s+value="([^"]*)"/g)
    // 단지명 = 구획 첫 h4(뒤의 h4 는 「단지 관련 이미지·위치 정보」 절 제목 — 2026-12-08 백필에서 마지막 것을 잡아 61/61 이 절 제목이었다)
    const nameM = /<h4 class="tit2">([\s\S]*?)<\/h4>/.exec(chunk)
    const nameRaw = nameM ? nameM[1] : null
    const tabM = new RegExp(`id="tagA${n}"[^>]*>([\\s\\S]*?)</a>`).exec(html)
    let lat = Number(m[2]), lng = lngM ? Number(lngM[1]) : NaN
    if (!(lat >= 33 && lat <= 39 && lng >= 124 && lng <= 132)) {
      if (lng >= 33 && lng <= 39 && lat >= 124 && lat <= 132) { const t = lat; lat = lng; lng = t } else { lat = NaN; lng = NaN }
    }
    const ok = Number.isFinite(lat) && Number.isFinite(lng)
    out.push({
      tab_no: n,
      tab_name: tabM ? stripTags(tabM[1]) || null : null,
      complex_name: nameRaw ? stripTags(nameRaw) || null : null,
      page_address: addrRaw ? stripTags(addrRaw) || null : null,
      sbd_lgo_no: sbd && /^[A-Z][0-9]{5}$/.test(sbd.trim()) ? sbd.trim() : null,
      lat: ok ? lat : null, lng: ok ? lng : null,
    })
  }
  return out
}
