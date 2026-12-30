// probe-pick.ts 단위 시험 — node --experimental-strip-types supabase/functions/fetch-attachment/probe-pick.test.mts
import { parseRobots, robotsAllows, robotsRulesFrom, robotsRefusal, pickDocLinks, isExecName, isExecHead } from './probe-pick.ts'
let fail = 0
const t = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) fail++
  console.log(`${ok ? '✓' : '✗'} ${name} — ${JSON.stringify(got)}${ok ? '' : ` (기대 ${JSON.stringify(want)})`}`)
}
const allow = (txt: string, path: string) => robotsAllows(parseRobots(txt), path)

// robots — 조사 회신(2026-12-09) 꼴 그대로
t('sjfmc `*` Disallow: / → 막힘', allow('User-agent: *\nDisallow: /\n', '/gonet/board.do'), false)
t('ansanuc Disallow: / → 막힘', allow('User-agent: *\r\nDisallow: /\r\n', '/'), false)
t('gimje Disallow: /board → /board/view 막힘', allow('User-agent: *\nDisallow: /board\n', '/board/view.do?idx=1'), false)
t('gimje Disallow: /board → /kor 허용', allow('User-agent: *\nDisallow: /board\n', '/kor/index.do'), true)
t('gunsan Allow:/ → 허용', allow('User-agent: *\nAllow:/\n', '/main/m141/view/1'), true)
t('jbdc 그림만 막음 → 글 허용', allow('User-agent: *\nDisallow: /*.gif$\nDisallow: /mypage/\n', '/sale_lease/sale_lease.do?mode=view'), true)
t('jbdc *.gif$ → 그림 막힘', allow('User-agent: *\nDisallow: /*.gif$\n', '/img/a.gif'), false)
t('긴 Allow 가 짧은 Disallow 를 이김', allow('User-agent: *\nDisallow: /\nAllow: /board/view\n', '/board/view.do'), true)
t('다른 봇 묶음만 막음 → 허용', allow('User-agent: Googlebot\nDisallow: /\n', '/x'), true)
t('우리 봇 묶음이 있으면 그것', allow('User-agent: *\nAllow: /\n\nUser-agent: ZipFitBot\nDisallow: /\n', '/x'), false)
t('빈 Disallow → 허용', allow('User-agent: *\nDisallow:\n', '/x'), true)
t('여러 user-agent 한 묶음', allow('User-agent: a\nUser-agent: *\nDisallow: /p\n', '/p/1'), false)
t('jpdc `*` Disallow: / → 본 받기 길 막힘', allow('User-agent: *\nDisallow: /\n', '/open/news/notice.htm?mode=view&idx=1'), false)
// 사이트 전체 막힘(EF 본 받기 길 거절 — 루트 「/」 판정 · 2026-12-09 덧 2) — 재측정 robots 꼴 그대로
t('ansanuc 루트 막힘(사이트 전체)', allow('User-agent: *\nDisallow: /\nUser-agent: Yeti\nAllow: /$\n', '/'), false)
t('sjfmc 루트 막힘(사이트 전체)', allow('User-agent: *\nDisallow: /\n\nUser-agent: Yeti\nAllow: /\n', '/'), false)
t('gimje 루트 허용(경로 일부만 — 거절 아님)', allow('user-agent: *\nDisallow: /search \nDisallow: /board\nAllow: /\n', '/'), true)
t('cbdc 루트 허용(FileDown 만 막힘)', allow('User-agent: *\nAllow: /\nDisallow: /cmm/fms/FileDown.do\n', '/'), true)
t('robots 404 → 규칙 0(허용)', robotsRulesFrom(404, 'text/html', 'not found'), [])
t('robots 가 첫 화면 HTML(창원) → 규칙 0', robotsRulesFrom(200, 'text/html;charset=utf-8', '<!DOCTYPE html><html>'), [])
t('robots 5xx → 미측정(null)', robotsRulesFrom(503, null, ''), null)
t('robots 연결 실패 → 미측정(null)', robotsRulesFrom(null, null, ''), null)

// 받기 전 거절 자리(2026-12-30) — strict = 게시판 읽기 단계. robots 는 2026-12-30 다시 잰 꼴 그대로
const gimje = parseRobots('user-agent: *\nDisallow: /search \nDisallow: /board\nAllow: /\n')
t('gimje /board · 게시판 단계 → 경로 거절', robotsRefusal(gimje, '/board/view.gimje?dataSid=1', true), 'path')
t('gimje /board · 손으로 부른 받기 → 종전대로 받음', robotsRefusal(gimje, '/board/view.gimje?dataSid=1', false), null)
t('gimje 막히지 않은 경로 · 게시판 단계 → 받음', robotsRefusal(gimje, '/index.gimje', true), null)
t('사이트 전체 막힘 → strict 와 무관하게 거절', [true, false].map(s => robotsRefusal(parseRobots('User-agent: *\nDisallow: /\n'), '/x', s)), ['site', 'site'])
t('사이트 전체 막힘 + 그 경로만 Allow → 종전대로 거절', robotsRefusal(parseRobots('User-agent: *\nDisallow: /\nAllow: /board/view\n'), '/board/view.do', true), 'site')
t('robots 없음(경북·경남 404) → 받음', robotsRefusal(robotsRulesFrom(404, 'text/html', ''), '/boardview/boardview.do?seqId=1', true), null)
t('robots 를 읽지 못함(광주) → 거절 아님(미측정)', robotsRefusal(robotsRulesFrom(null, null, ''), '/board.es?act=view', true), null)

// 실행 파일
t('TeamViewerQS.exe 이름', isExecName('/gonet/FileDownload.do?fileName=TeamViewerQS.exe'), true)
t('인코딩된 .exe', isExecName('fileName=Team%2EViewer.exe&x=1'), true)
t('hwp 는 실행 아님', isExecName('공고문.hwp'), false)
t('MZ 머리', isExecHead(new Uint8Array([0x4d, 0x5a, 0x90, 0x00])), true)
t('PDF 머리', isExecHead(new TextEncoder().encode('%PDF')), false)

// 링크 고르기
const sjfmc = `<div class="quick"><a href="/gonet/FileDownload.do?fileName=TeamViewerQS.exe">원격지원</a></div>
<ul class="file"><li><a href="/gonet/FileDownload.do?fileName=공고문.hwp">공고문.hwp</a></li></ul>`
t('세종 꼴: exe 거르고 hwp 고름', pickDocLinks(sjfmc).picked.map(p => p.ext), ['hwp'])
t('세종 꼴: exe 셈 1', pickDocLinks(sjfmc).exec_skipped, 1)
const bmc = `<div class="fileList"><ul><li><span class="fileName">모집공고문.pdf</span> <a href="/board/download.do?boardId=B&amp;fileSid=1">다운로드</a></li>
<li><span class="fileName">신청서.hwp</span> <a href="/board/download.do?boardId=B&amp;fileSid=2">다운로드</a></li></ul></div>`
t('부산 꼴: 이름 칸 + 다운로드 링크 둘', pickDocLinks(bmc).picked.map(p => `${p.ext}:${p.href}`), ['pdf:/board/download.do?boardId=B&fileSid=1', 'hwp:/board/download.do?boardId=B&fileSid=2'])
const jbdc = `<a href="javascript:fn_egov_downFile('FILE_1','1')" title="모집공고.pdf 다운로드">모집공고.pdf</a>`
t('jbdc 꼴: javascript 는 script 로만', [pickDocLinks(jbdc).picked.length, pickDocLinks(jbdc).script], [0, 1])
const noName = `<a href="/common/download.do?id=3">첨부</a>`
t('이름 없는 받기 링크는 고르지 않음', [pickDocLinks(noName).picked.length, pickDocLinks(noName).other_skipped], [0, 1])
const xls = `<a href="/download.do?f=명단.xlsx">명단.xlsx</a>`
t('원문 꼴 밖(xlsx)은 고르지 않음', pickDocLinks(xls).picked.length, 0)
const prevExe = `<li><a href="/download.do?n=a.exe">a.exe</a></li><li>공고.pdf <a href="/download.do?n=2">받기</a></li>`
t('앞 줄의 exe 이름이 다음 링크에 붙지 않음', pickDocLinks(prevExe).picked.map(p => p.ext), ['pdf'])

console.log(fail ? `실패 ${fail}` : '모두 통과')
process.exit(fail ? 1 : 0)
