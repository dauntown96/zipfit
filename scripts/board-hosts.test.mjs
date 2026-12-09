// 호스트 설정 표(supabase/functions/_shared/board-hosts.ts) 대조 시험 — node scripts/board-hosts.test.mjs (실패하면 종료 코드 1)
// 2026-10-26(우편함 「코드·운영 — 지방공사 받기 …」 ⓐ) — 네 곳으로 갈려 있던 상수를 표 하나로 묶었다. 「지금 아는 호스트의 동작은 전후 같다」를
//   종전 상수(🔵 2026-11-04 기준을 main 08867fd 로 옮김 — fetch-attachment ALLOWED(#854 GH 줄 포함) · SEOUL_ONLY · PROBE_HOSTS ·
//   collect-announcements BOARD_SOURCES 를 그대로 옮김 · 처음 기준은 2026-10-26 d582ed0)와 표에서 뽑은 값으로 대조한다. 더한 것(광주 · 경북 · 경남)은 따로 적어 그것만 다르게 허용한다.
import { allowedPaths, startPathsOf, startPathReject, seoulOnlyHosts, probeHosts, gateHosts, robotsSiteBlockedHosts, extraCaOf, boardSourceList, HOSTS } from '../supabase/functions/_shared/board-hosts.ts'
import { ROBOTS_CLOSED_HOSTS } from '../.github/health/robots-closed.mjs'

const OLD = {
  ALLOWED: {
    'apply.lh.or.kr': ['/lhapply/', '/upload/Files/'],
    'www.i-sh.co.kr': null,
    'i-sh.co.kr': null,
    'housing.seoul.go.kr': null,
    'www.bmc.busan.kr': ['/board/download.do', '/board/view.do'],
    'www.jpdc.co.kr': ['/open/news/notice.htm'],
    'apply-cdn.gh.or.kr': ['/sr/sr7150/selectFileDown.do', '/sr/sr7155/selectFileDown.do'],
  },
  SEOUL_ONLY: ['www.bmc.busan.kr'],
  PROBE_HOSTS: [
    'www.bmc.busan.kr', 'www.gbdc.co.kr', 'www.jpdc.co.kr', 'apply.cndc.kr', 'www.ih.co.kr', 'www.sjfmc.or.kr',
    'www.gndc.co.kr', 'house.gmuc.co.kr', 'www.ansanuc.net', 'apply.ansanuc.net', 'www.gdco.co.kr', 'www.gimje.go.kr',
    'www.gunsan.go.kr', 'www.jbdc.co.kr', 'happydorm.or.kr', 'www.dcco.kr', 'www.changwon.go.kr', 'www.gmcc.co.kr',
  ],
  BOARD_SOURCES: [
    { host: 'www.bmc.busan.kr', viewPath: '/board/view.do', parser: 'bmc' },
    { host: 'www.jpdc.co.kr', viewPath: '/open/news/notice.htm', parser: 'jpdc' },
  ],
}
// 이번 회차가 더한 것(🔴 이것 말고는 종전과 같아야 한다)
const ADDED = {
  ALLOWED: {
    'www.gmcc.co.kr': ['/board.es', '/boardDownload.es'],
    'www.gbdc.co.kr': ['/boardview/boardview.do', '/common/download.do'],
    'www.gndc.co.kr': ['/boardview/boardview.do', '/common/download.do'],
    // 🔵 2026-11-17 GH 상세 「단지 관련 이미지 정보」 두 길(board-hosts.ts 그 줄) — 이 시험이 그때 함께 안 고쳐져 main 에서 ❌ 였다(2026-12-09 다섯째 묶음에서 맞춤).
    'apply-cdn.gh.or.kr': [...OLD.ALLOWED['apply-cdn.gh.or.kr'], '/sb/sr/sr7150/selectAtchImage.do', '/sb/sr/sr7155/selectAtchImage.do',
      '/sr/sr7150/selectCtlgFileDown.do', '/sr/sr7155/selectCtlgFileDown.do'],
  },
  BOARD_SOURCES: [
    { host: 'www.gmcc.co.kr', viewPath: '/board.es', parser: 'gmcc' },
    { host: 'www.gbdc.co.kr', viewPath: '/boardview/boardview.do', parser: 'cms_download' },
    { host: 'www.gndc.co.kr', viewPath: '/boardview/boardview.do', parser: 'cms_download' },
  ],
  EXTRA_CA: ['www.gmcc.co.kr'],
  // 🔵 2026-11-04 — 광주는 해외 IP 를 끊는다(배포 뒤 실측 · 기본 지역 3/3 reset · 서울 3/3 200)
  SEOUL_ONLY: ['www.gmcc.co.kr'],
}
// 🔵 2026-12-09(다섯째 묶음 3) — 받기 길 셋(경로 접두만 · 파서 없음) · 충북은 관측 대상에도 새로 든다.
const ADDED_1209 = {
  ALLOWED: {
    'www.cbdc.co.kr': ['/zboard/read.do', '/zboard/printFileDown.do'],
    'www.changwon.go.kr': ['/cwportal/10310/10429/10430.web', '/cwportal/cmsfile/download.do'],
    'www.gunsan.go.kr': ['/main/m140/view/', '/_cms/board/eFileDownload/'],
  },
  SEOUL_ONLY: ['www.changwon.go.kr', 'www.gunsan.go.kr'],
  PROBE_HOSTS: ['www.cbdc.co.kr'],
}

// 🔴 2026-12-09(일곱째 묶음 덧 2 · 다운님 판정 17:33) — robots 사이트 전체 막힘 호스트는 자동 받기를 닫는다: 제주 받기·게시판 파서 걷음.
const REMOVED_1209 = { ALLOWED: ['www.jpdc.co.kr'], BOARD: ['www.jpdc.co.kr'] }
const without = (o, ks) => Object.fromEntries(Object.entries(o).filter(([k]) => !ks.includes(k)))
const sortObj = o => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)))
const byHost = a => [...a].sort((x, y) => x.host.localeCompare(y.host))
const cases = [
  ['ALLOWED = 종전 + 더한 셋 + 12-09 셋 − 제주', sortObj(allowedPaths()), sortObj(without({ ...OLD.ALLOWED, ...ADDED.ALLOWED, ...ADDED_1209.ALLOWED }, REMOVED_1209.ALLOWED))],
  ['SEOUL_ONLY = 종전 + 광주 + 창원·군산', [...seoulOnlyHosts()].sort(), [...OLD.SEOUL_ONLY, ...ADDED.SEOUL_ONLY, ...ADDED_1209.SEOUL_ONLY].sort()],
  ['PROBE_HOSTS = 종전 18 + 충북', [...probeHosts()].sort(), [...OLD.PROBE_HOSTS, ...ADDED_1209.PROBE_HOSTS].sort()],
  ['BOARD_SOURCES = 종전 + 더한 셋 − 제주', byHost(boardSourceList()), byHost([...OLD.BOARD_SOURCES, ...ADDED.BOARD_SOURCES].filter(b => !REMOVED_1209.BOARD.includes(b.host)))],
  ['추가 인증서는 광주 한 호스트만', HOSTS.filter(h => h.extraCaPem).map(h => h.host), ADDED.EXTRA_CA],
  ['추가 인증서 PEM 한 장', (extraCaOf('www.gmcc.co.kr') ?? '').match(/BEGIN CERTIFICATE/g)?.length ?? 0, 1],
  ['다른 호스트엔 추가 인증서 없음', ['apply.lh.or.kr', 'www.bmc.busan.kr', 'www.jpdc.co.kr', 'www.gbdc.co.kr'].map(extraCaOf), [null, null, null, null]],
  ['호스트 한 줄씩(겹침 0)', new Set(HOSTS.map(h => h.host)).size, HOSTS.length],
  ['게시판 파서가 있으면 받기 경로에 상세 경로가 든다', boardSourceList().every(s => {
    const p = allowedPaths()[s.host]; return p === null || (Array.isArray(p) && p.some(x => s.viewPath.startsWith(x)))
  }), true],
  // 🔵 2026-12-07(우편함 「코드·운영 — ① fetch-attachment 문지기 …」 1) — 호출자 첫 URL 경로(startPaths · startPathReject). 통과 3 · 거절 3.
  //   거절 사유 머리 「허용 경로 밖」(운영 점검 lh_file_mode 「거절(경로)」 셈이 이 낱말을 본다). LH 로 요청을 보내지 않는다(순수 함수).
  ['첫 URL 통과 — lhFile.do', startPathReject(new URL('https://apply.lh.or.kr/lhapply/lhFile.do?fileid=1')), null],
  ['첫 URL 통과 — csvc lhFile.do', startPathReject(new URL('https://apply.lh.or.kr/lhapply/apply/csvc/lhFile.do?fileid=1')), null],
  ['첫 URL 통과 — 단지 이미지', startPathReject(new URL('https://apply.lh.or.kr/upload/Files/a/b.jpg')), null],
  ['첫 URL 거절 — /lhapplyFIX(run 614)', /^허용 경로 밖/.test(startPathReject(new URL('https://apply.lh.or.kr/lhapplyFIX')) ?? ''), true],
  ['첫 URL 거절 — 공고 상세 페이지', /^허용 경로 밖/.test(startPathReject(new URL('https://apply.lh.or.kr/lhapply/apply/wt/wrtanc/selectWrtancInfo.do?panId=1')) ?? ''), true],
  ['첫 URL 거절 — 경로 없음', /^허용 경로 밖/.test(startPathReject(new URL('https://apply.lh.or.kr/')) ?? ''), true],
  ['첫 URL 목록 없는 호스트는 그대로(GH)', startPathReject(new URL('https://apply-cdn.gh.or.kr/sr/sr7150/selectFileDown.do')), null],
  // 🔵 2026-12-09 — 받기 허용(경로 접두만): 연 길은 통과 · 같은 호스트 다른 길은 거절(rejectReason 과 같은 접두 규칙).
  ...[
    ['충북 받기', 'https://www.cbdc.co.kr/zboard/printFileDown.do?atchFileId=A&fileSn=1', true],
    ['충북 글', 'https://www.cbdc.co.kr/zboard/read.do?pd_pkid=7801', true],
    ['충북 robots 막힌 길 닫힘', 'https://www.cbdc.co.kr/cmm/fms/FileDown.do?atchFileId=A', false],
    ['창원 받기', 'https://www.changwon.go.kr/cwportal/cmsfile/download.do?idx=1', true],
    ['창원 다른 게시판 닫힘', 'https://www.changwon.go.kr/cwportal/10310/10429/10431.web', false],
    ['군산 받기', 'https://www.gunsan.go.kr/_cms/board/eFileDownload/7/1/abc', true],
    ['군산 첫 화면 닫힘', 'https://www.gunsan.go.kr/main/', false],
    ['jbdc 그대로 닫힘', 'https://www.jbdc.co.kr/cmm/fms/FileDown.do', false],
  ].map(([n, url, want]) => {
    const u = new URL(url); const p = allowedPaths()[u.hostname]
    return [`받기 허용 — ${n}`, p === null || (Array.isArray(p) && p.some(x => u.pathname.startsWith(x))), want]
  }),
  // 🔵 2026-12-09(일곱째 묶음 덧 할 일 0) — 문지기(board_file_gate) 대상은 12-09 되살린 셋뿐 · 셋 다 받기 열림.
  ['robots 사이트 전체 막힘 = 안산·제주·세종', [...robotsSiteBlockedHosts()].sort(), ['www.ansanuc.net', 'www.jpdc.co.kr', 'www.sjfmc.or.kr']],
  ['운영 점검 사본(robots-closed.mjs) = 표', [...ROBOTS_CLOSED_HOSTS].sort(), [...robotsSiteBlockedHosts()].sort()],
  ['robots 막힘 호스트는 받기 닫힘 · 파서 없음', [...robotsSiteBlockedHosts()].filter(h => allowedPaths()[h] !== undefined || boardSourceList().some(b => b.host === h)), []],
  ['제주 받기 닫힘', allowedPaths()['www.jpdc.co.kr'], undefined],
  ['문지기 대상 = 충북·창원·군산', [...gateHosts()].sort(), ['www.cbdc.co.kr', 'www.changwon.go.kr', 'www.gunsan.go.kr']],
  ['문지기 대상은 모두 받기 열림', [...gateHosts()].every(h => allowedPaths()[h] !== undefined), true],
  ['첫 URL 목록 ⊂ 홉 허용 접두', Object.entries(startPathsOf()).every(([h, sp]) => sp.every(p => (allowedPaths()[h] ?? []).some(x => p.startsWith(x)))), true],
]
let bad = 0
for (const [name, got, want] of cases) {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) bad++
  console.log(`${ok ? '✅' : '❌'} ${name}${ok ? '' : `: ${JSON.stringify(got)} (기대 ${JSON.stringify(want)})`}`)
}
process.exit(bad ? 1 : 0)
