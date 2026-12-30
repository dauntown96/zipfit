// open-end.ts 시험 — node --experimental-strip-types supabase/functions/collect-announcements/open-end.test.mts
import { readFileSync } from 'node:fs'
import { OPEN_END_RE, isOpenEndText, splitExpired, chunk } from './open-end.ts'
let fail = 0
const t = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) fail++
  console.log(`${ok ? '✓' : '✗'} ${name}${ok ? '' : ` — ${JSON.stringify(got)} (기대 ${JSON.stringify(want)})`}`)
}
// 원문 글(2026-12-30 경로·일정 표)
t('김제검산1', isOpenEndText('모집 완료시까지 09:30~17:30 (점심시간 12:00~13:00 제외)'), true)
t('전주평화1·4', isOpenEndText('매월 1일 ~ 10일 모집완료시까지 10:00~16:00 (점심시간 12:00~13:00 제외)'), true)
t('군산 7개 단지', isOpenEndText('2026.08.12(수)10:00 ~모집완료시까지'), true)
t('완주삼례', isOpenEndText('‘26.12.10. ~ 모집 마감 시까지 매주 월요일에서 목요일'), true)
t('태백궁전(끝 날짜 있음)', isOpenEndText('2026.02.13.(금) ~ 2026.12.31.(목) (10:00 ~ 15:00)'), false)
t('접수마감시까지는 아님', isOpenEndText('(2026.02.13.(금)부터 ~ 접수마감시까지)'), false)
t('빈 글', isOpenEndText(null), false)

const c = (a: string, conf: string | null = null) => ({ id: 'u' + a, announcement_id: a, apply_end_confirmed: conf })
const chk = (k: string, s: string | null, at: string) => ({ source_key: k, page_status: s, checked_at: at })
const cands = [c('19412'), c('19241'), c('19307'), c('20988')], open = new Set(['19412', '19241'])
t('1월 1일 — 김제·전주는 열어 두고 태백궁전·남원노암은 닫음', splitExpired(cands, open, [chk('19412', '공고중', '2026-12-31T21:30:00Z')]),
  { close: ['u19307', 'u20988'], kept: ['19412', '19241'], closedByPage: [] })
t('대조 행이 없으면 열어 둠', splitExpired([c('19412')], open, []).kept, ['19412'])
t('페이지가 접수마감이면 닫음', splitExpired([c('19412')], open, [chk('19412', '접수마감', '2027-02-01T21:30:00Z')]), { close: ['u19412'], kept: [], closedByPage: ['19412'] })
t('마지막 대조가 이긴다(순서 무관)', splitExpired([c('19412')], open, [chk('19412', '접수마감', '2027-01-01T21:30:00Z'), chk('19412', '공고중', '2027-01-02T11:30:00+00:00')]).kept, ['19412'])
t('다른 공고의 마감은 안 섞임', splitExpired([c('19412')], open, [chk('19241', '접수마감', '2027-01-01T21:30:00Z')]).kept, ['19412'])
t('원문으로 확정한 끝 날이 있으면 종전대로 닫음', splitExpired([c('19412', '2026-12-31')], open, []).close, ['u19412'])
t('chunk', chunk([1, 2, 3], 2), [[1, 2], [3]])

// 점검 쪽 식과 같은가(점검 파일이 아직 없으면 건너뛴다 — 두 PR 의 병합 차례와 무관하게)
let src = ''
try { src = readFileSync(new URL('../../../.github/health/deadline-hm.mjs', import.meta.url), 'utf8') } catch { /* 아직 없음 */ }
const m = src.match(/OPEN_END_RE = ('.*')/)
if (m) t('점검 OPEN_END_RE 와 같음', m[1], `'${OPEN_END_RE.replace(/\\/g, '\\\\')}'`)
else console.log('- 점검 식 대조 건너뜀(deadline-hm.mjs 에 식 없음)')
if (fail) { console.error(`실패 ${fail}`); process.exit(1) }
