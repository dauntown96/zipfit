// SH 게시글 본문 접수 창 파서 단위 시험 — node scripts/sh-parse.test.mjs (실패하면 종료 코드 1 · node 22 가 .ts 를 그대로 읽는다)
// 2026-12-01(우편함 「코드·운영 — 서른일곱째」 2) — 실물 본문 칸(i-sh.co.kr m_241 view · 2026-12-01 10:5x KST 받음 · 공개 공고 페이지)의 <td class="cont"> 만 잘라 실었다.
//   SH_314144 — 「■ 접수일 ○ 인터넷접수 2026. 12. 15.(화) 10:00 ~ 2026. 12. 17.(목) 17:00 ○ 방문접수 2026. 12. 15.(화) ~ 2026. 12. 16.(수)」(시작일 같음)
//   SH_310673 — 접수 창 셋(시작일 다름 — 10-02 · 10-06 · 10-08)
import { readFileSync } from 'node:fs'
import { bodyLines, applyWindow } from '../supabase/functions/collect-sh-announcements/parse.ts'

const read = (f) => readFileSync(new URL(`./testdata/${f}`, import.meta.url), 'utf8')
const win = (html) => applyWindow(bodyLines(html)).window
const lines = (ls) => applyWindow(ls).window

const cases = [
  ['SH_314144 실물 — 인터넷·방문 시작일 같음 → 가장 늦은 끝', win(read('sh-314144-cont.html')), { start: '2026-12-15', end: '2026-12-17' }],
  ['SH_310673 실물 — 시작일 다른 창 셋 → null', win(read('sh-310673-cont.html')), null],
  ['손 — 시작일 같은 두 창(끝 순서 거꾸로)', lines(['■ 접수기간', '○ 방문접수 2026. 12. 15.(화) ~ 2026. 12. 16.(수)', '○ 인터넷접수 2026. 12. 15.(화) ~ 2026. 12. 18.(금)']), { start: '2026-12-15', end: '2026-12-18' }],
  ['손 — 시작일 다른 두 창 → null', lines(['■ 접수기간', '○ 1순위 2026. 12. 15.(화) ~ 2026. 12. 16.(수)', '○ 2순위 2026. 12. 17.(목) ~ 2026. 12. 18.(금)']), null],
  ['손 — 창 하나(종전 그대로)', lines(['■ 접수기간 : 2026. 12. 15.(화) ~ 2026. 12. 17.(목)']), { start: '2026-12-15', end: '2026-12-17' }],
  ['손 — 한 줄에 날짜 셋이면 시작일이 같아도 null(종전 그대로)', lines(['■ 접수기간', '○ 2026. 12. 15.(화) ~ 2026. 12. 16.(수), 12. 17.(목)', '○ 방문 2026. 12. 15.(화) ~ 2026. 12. 18.(금)']), null],
]
let bad = 0
for (const [name, got, want] of cases) {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) bad++
  console.log(`${ok ? '✅' : '❌'} ${name}${ok ? '' : ` — 얻음 ${JSON.stringify(got)} · 기대 ${JSON.stringify(want)}`}`)
}
console.log(`${cases.length - bad}/${cases.length}`)
process.exit(bad ? 1 : 0)
