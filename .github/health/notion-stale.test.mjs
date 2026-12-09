// node .github/health/notion-stale.test.mjs — 낡은 트리거 · 문서 날짜 절 판정(가짜 행 · 네트워크 없음)
import { judgeStale, staleValue, idsIn, prsIn, datesIn, docFindings } from './notion-stale.mjs'
let ok = 0, bad = 0
const t = (n, c) => { if (c) ok++; else { bad++; console.log('✗', n) } }
const rt = s => ({ type: 'rich_text', rich_text: [{ plain_text: s }] })
const row = (title, st, trig = '', next = '', why = '', td = null) => ({ url: 'u/' + title, properties: {
  항목: { type: 'title', title: [{ plain_text: title }] }, 상태: { select: { name: st } }, '재검토 트리거': rt(trig), '다음 행동': rt(next), '미룬 까닭': rt(why),
  '트리거 날짜': { date: td ? { start: td } : null } } })
t('PR 세 자리 이상만', JSON.stringify(prsIn('#16 카드 · PR #1484 병합 뒤 · #987')) === '[1484,987]')
t('우편 id 20자(대시·32자 둘 다)', idsIn('우편 4308aaa7e15581eba8fe · 4308aaa7-e155-81ff-887c-cccb1f0653ea').length === 2)
t('숫자만 20자는 id 아님', idsIn('12345678901234567890').length === 0)
t('날짜', datesIn('2026-12-15 화 · 12-09').join() === '2026-12-15')
const rows = [
  row('종결은 셈 밖', '종결', '#1484'),
  row('PR 병합', '활성', '#1484 병합 뒤'),
  row('PR 안 병합', '활성', '#1490 병합 뒤'),
  row('우편 검증', '활성', '우편 4308aaa7e15581eba8fe 검증 뒤'),
  row('날짜 지남(속성)', '활성', '', '', '', '2026-12-01'),
  row('날짜 앞(글)', '활성', '2026-12-15 주간 실행 뒤'),
  row('날짜 지남(글 모두)', '활성', '2026-11-20 · 2026-12-01'),
  row('까닭 빈 보류', '보류', '다운님 결정'),
  row('까닭 있는 보류', '확인대기', '다운님 결정', '', '외부 답 기다림'),
  row('런칭 뒤만', '활성', '런칭 직후'),
  row('런칭 + 날짜', '활성', '런칭 뒤 · 2026-12-20'),
]
const ctx = { today: '2026-12-08', merged: new Set([1484]), mail: new Map([['4308aaa7e15581eba8fe', '검증 완료']]) }
const j = judgeStale(rows, ctx)
const has = (n, k) => j.items.some(o => o.title === n && o.kinds.includes(k))
t('종결 0', !j.items.some(o => o.title === '종결은 셈 밖'))
t('PR 병합 걸림 · 안 병합 안 걸림', has('PR 병합', 'pr') && !j.items.some(o => o.title === 'PR 안 병합'))
t('우편 검증 완료', has('우편 검증', 'mail'))
t('트리거 날짜 지남', has('날짜 지남(속성)', 'date'))
t('글 날짜 앞이면 안 걸림', !j.items.some(o => o.title === '날짜 앞(글)'))
t('글 날짜 모두 지남', has('날짜 지남(글 모두)', 'date'))
t('보류 까닭 빈 · 있는 것은 안 걸림', has('까닭 빈 보류', 'reason') && !j.items.some(o => o.title === '까닭 있는 보류'))
t('런칭 뒤만 · 날짜 있으면 아님', has('런칭 뒤만', 'launch') && !has('런칭 + 날짜', 'launch'))
const j2 = judgeStale(rows, { ...ctx, mail: null })
t('우편함 못 읽으면 우편 꼴 0 · 값 「못 봄」', j2.by.mail === 0 && /우편 검증 완료 못 봄/.test(staleValue(j2, false, 10)) && /우편 id 든 행 1/.test(staleValue(j2, false, 10)))
t('값 머리 — 사건 끝난 행만', /^사건 끝난 행 \d+\/10\(우편 검증 완료 · PR 병합됨\) · 꼴별 요약 — /.test(staleValue(j, true, 10)))
{
  const jj = { items: [{ title: '날짜만', kinds: ['date'] }, { title: '미룸', kinds: ['reason'] }, { title: '우편끝', kinds: ['mail', 'date'] }, { title: '병합', kinds: ['pr'] }],
               by: { mail: 1, pr: 1, date: 2, reason: 1, launch: 0 }, mailSeen: 1 }
  const v = staleValue(jj, true, 9)
  t('날짜·미룬 까닭 행은 값 목록에 안 섬 · 요약 수는 남음', /^사건 끝난 행 2\/9/.test(v) && !/날짜만|미룸/.test(v) && /우편끝\(우편 검증 완료\)/.test(v) && /날짜 지남 2/.test(v) && /미룬 까닭 빈 1/.test(v) && /어느 꼴이든 걸린 행 4/.test(v))
}
const d = docFindings('⑦', [{ type: 'heading_2', text: '2026-10-08 — 문서 현행화' }, { type: 'heading_2', text: '개정 이력' }, { type: 'paragraph', text: 'x'.repeat(100) }], 50)
t('문서 — 날짜 제목 · 개정 이력 · 급증', d.dated.length === 1 && d.rev.length === 1 && d.jump === true)
t('문서 — 기준 없으면 급증 아님', docFindings('L1', [], undefined).jump === false)
console.log(`낡은 트리거 시험 ${ok}/${ok + bad}`)
process.exit(bad ? 1 : 0)
