// GH 청약센터 파서 단위 시험 — node scripts/gh-parse.test.mjs (실패하면 종료 코드 1 · node 22 가 .ts 를 그대로 읽는다)
// 2026-10-28(우편함 「코드·운영(브랜치만 · 병합 0) — GH 수집기 …」) — 실물 HTML(apply.gh.or.kr · 2026-10-28 09:4x KST 받음 · 공개 공고 페이지)
//   임대주택 목록 1쪽 · 매입임대 목록 1쪽 · 상세 811(지구 하나 · 끝 없는 접수 창) · 상세 792(매입 · 공급일정 없음 · 첨부 넷)
//   + 손으로 짠 짧은 HTML(지구 여러 개 같은 창 · 창 둘 · 「-」 칸) — 839(지구 24 · 455KB)는 너무 커 싣지 않고 꼴만 옮겼다.
import { readFileSync } from 'node:fs'
import { parseList, parseTotalPages, parseDetail, applyWindow, winnerDate, sigunguOf, parseNoticeList } from '../supabase/functions/collect-gh-announcements/parse.ts'

const read = (f) => readFileSync(new URL(`./testdata/${f}`, import.meta.url), 'utf8')
const l50 = read('gh-sr7150-list-p1.html'), l55 = read('gh-sr7155-list-p1.html')
const d811 = parseDetail(read('gh-sr7150-detail-811.html')), d792 = parseDetail(read('gh-sr7155-detail-792.html'))
// 2026-11-30(우편함 「코드·운영 — 서른째」 1) — 상세 855(매입 · 공급일정 없음 · 안내사항 「□ 접수기간」 순위별 두 줄 · 2026-11-30 11:4x KST 받음 · 공개 공고 페이지)
const d855 = parseDetail(read('gh-sr7155-detail-855.html'))
const nbox = (lines) => parseDetail('<div class="bg_box"> <span> □ 대상주택 : 매입<br/>' + lines.join('<br/>') + '<br/>□ 신청자격 : …</span></div>')
const r50 = parseList(l50, 'sr7150'), r55 = parseList(l55, 'sr7155')

const sched = (lines) => '<ul class="bul_list mt10">' + lines.map(([k, v]) => `<li class="mt5"><span><b>${k} : </b>${v}</span></li>`).join('') + '</ul>'
const two = parseDetail(sched([['온라인접수기간', '2026.10.26 10:00 ~ 2026.10.28 17:00'], ['현장접수기간', '2026.10.26 10:00 ~ 2026.10.28 17:00'], ['당첨자발표일', '2026.11.04 17:00']]).repeat(3)
  + '<th scope="row">소재지</th><td class="txt_l"> <span>경기도 남양주시 다산동 6027 </span>'
  + '<th scope="row">소재지</th><td class="txt_l"> <span>경기도 남양주시 별내동 1 </span>')
const diff = parseDetail(sched([['온라인접수기간', '2026.10.26 10:00 ~ 2026.10.28 17:00']]) + sched([['온라인접수기간', '2026.11.02 10:00 ~ 2026.11.04 17:00']]))

const cases = [
  ['상세 855 — 안내사항 접수기간 두 줄(순위별)', d855.noticeWindows, [{ kind: '1순위', raw: '26.12.09.(수) 10:00~17:00' }, { kind: '2, 3순위', raw: '26.12.10.(목) 10:00 ~ 26.12.11.(금) 17:00' }]],
  ['상세 855 — 창 = 첫 시작 ~ 마지막 끝(두 자리 연도 · 하루 창 · 시각 버림)', applyWindow(d855).window, { start: '2026-12-09', end: '2026-12-11' }],
  ['안내사항 — 한 줄이라도 못 읽으면 null', applyWindow(nbox(['□ 접수기간', ' ○ 1순위 : 26.12.09.(수) 10:00~17:00', ' ○ 2순위 : 추후 안내'])).window, null],
  ['안내사항 — 네 자리 연도 범위 한 줄', applyWindow(nbox(['□ 접수기간', ' ○ 온라인 : 2026.12.01 10:00 ~ 2026.12.03 17:00'])).window, { start: '2026-12-01', end: '2026-12-03' }],
  ['안내사항 — 「□ 접수기간」 아래가 아니면 읽지 않음', [nbox(['□ 계약기간', ' ○ 계약 : 26.12.20.(일) 10:00~17:00']).noticeWindows, applyWindow(nbox(['□ 계약기간', ' ○ 계약 : 26.12.20.(일) 10:00~17:00'])).window], [[], null]],
  ['안내사항 — 공급일정 줄이 있으면 공급일정이 이긴다', applyWindow(parseDetail(sched([['온라인접수기간', '2026.10.26 10:00 ~ 2026.10.28 17:00']]) + '<div class="bg_box"> <span>□ 접수기간<br/> ○ 1순위 : 26.12.09.(수) 10:00~17:00<br/></span></div>')).window, { start: '2026-10-26', end: '2026-10-28' }],
  ['상세 792 — 안내사항에 접수기간 없음 → 줄 0', d792.noticeWindows, []],
  ['임대 목록 쪽 수(맨끝으로)', parseTotalPages(l50), 26],
  ['매입 목록 쪽 수(쪽 하나)', parseTotalPages(l55), 1],
  ['임대 목록 10행 · 식별자는 data-pbancNo(번호 칸 1~10 아님)', r50.map(r => r.pbancNo), ['839', '811', '808', '801', '809', '800', '793', '790', '783', '788']],
  ['임대 첫 행', r50[0], { board: 'sr7150', pbancNo: '839', pbancKndCd: '01', bizTyNm: '행복주택', previewYn: 'N', type: '행복주택',
    title: "'26년 하반기 경기행복주택 예비입주자 추가모집 공고", area: '성남시', announceDate: '2026-10-16', closeDate: '2026-10-28', status: '접수중' }],
  ['「-」 칸은 null·빈 문자(연천 기숙사 811)', [r50[1].closeDate, r50[1].status], [null, '']],
  ['정정공고는 pbancKndCd 02(788)', [r50[9].pbancKndCd, r50[9].title.startsWith('[정정공고]')], ['02', true]],
  ['매입 목록 10행 · 첫 행 823', [r55.length, r55[0].pbancNo, r55[0].type, r55[0].area], [10, '823', '매입임대', '경기도']],
  ['상세 811 — 첨부 둘(카탈로그 받기 링크는 뺀다) · 바이트', d811.files?.map(f => [f.filename, f.bytes]),
    [['연천BIX 경기행복주택 기업체 기숙사 추가모집 공고(안)_최종_1.pdf', 827950], ['연천BIX 경기행복주택 기업체 기숙사 추가모집 공고(안)_최종_1.hwp', 1119744]]],
  ['상세 811 — 끝 없는 창은 null', applyWindow(d811).window, null],
  ['상세 811 — 지구 하나 → 연천군', sigunguOf(d811), '연천군'],
  ['상세 792 — 매입 첨부 넷 · 공급일정 없음 · 시군 없음', [d792.files?.length, applyWindow(d792).window, sigunguOf(d792), winnerDate(d792)], [4, null, null, null]],
  ['상세 792 — 받기 주소는 apply-cdn sr7155', d792.files?.every(f => f.url.startsWith('https://apply-cdn.gh.or.kr/sr/sr7155/selectFileDown.do?pbancNo=792&')), true],
  ['지구 셋 · 온라인=현장 같은 창 → 창 하나', applyWindow(two).window, { start: '2026-10-26', end: '2026-10-28' }],
  ['당첨자발표일 하나', winnerDate(two), '2026-11-04'],
  ['지구 둘 같은 시 → 남양주시', sigunguOf(two), '남양주시'],
  ['창 둘 → null', applyWindow(diff).window, null],
  // 2026-11-18(우편함 「코드·운영 — 7장 …」 3) — 「단지 관련 이미지 정보」 탭(811 실물 5장 · 792 매입 0)
  ['상세 811 — 이미지 탭 표기 다섯(원문 순서)', d811.images.map(x => x.label), ['조감도', '단지배치도', '25A 평면도', '25B 평면도', '36A 평면도']],
  ['상세 811 — 첫 탭 원본 받기 주소(페이지 스크립트 nextUrl 꼴)', d811.images[0].url,
    'https://apply-cdn.gh.or.kr/sr/sr7150/selectCtlgFileDown.do?bizCd=2017029&atchFileSn=1296053&ver=20241119083407&atchFileDtlSn=1'],
  ['상세 792(매입) — 이미지 탭 없음', d792.images, []],
  ['nextUrl 스크립트가 없으면 탭을 내지 않는다(주소를 짓지 않음)', parseDetail(`<button onclick="javascript:fn_chgSn('1','2','1','3')" >조감도</button>`).images, []],
  // 2026-12-02(우편함 「코드·운영 — 마흔다섯째」 2) — 공지사항 목록 1쪽(2026-12-02 12:0x KST 받음 · 공개 페이지) — 고정 공지 4 + 일반 10
  ['공지 목록 — 번호마다 한 행 12(고정 4 · 고정 459·449가 일반 목록에도 다시 나옴 — upsert 두 번 막기)', (() => { const n = parseNoticeList(read('gh-sr7190-notice-list-p1.html')); return [n.length, n.filter(x => x.pinned).length, new Set(n.map(x => x.sn)).size] })(), [12, 4, 12]],
  ['공지 목록 — 안성공도 접수마감 안내 행', parseNoticeList(read('gh-sr7190-notice-list-p1.html')).find(x => x.sn === 472),
    { sn: 472, title: '안성공도 참아름 2단지(39형, 49형, 59형) 국민임대주택 예비입주자 모집 접수마감 안내', postedOn: '2026-11-24', pinned: false, hasFiles: false }],
  ['공지 목록 — 첨부 그림 있으면 hasFiles', parseNoticeList(read('gh-sr7190-notice-list-p1.html')).find(x => x.sn === 459).hasFiles, true],
  ['공지 목록 — tbody 없으면 빈 배열', parseNoticeList('<table></table>'), []],
]
let bad = 0
for (const [name, got, want] of cases) {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) bad++
  console.log(`${ok ? '✅' : '❌'} ${name}: ${JSON.stringify(got)}${ok ? '' : ` (기대 ${JSON.stringify(want)})`}`)
}
console.log(bad ? `❌ ${bad}/${cases.length} 실패` : `✅ ${cases.length}/${cases.length}`)
process.exit(bad ? 1 : 0)
