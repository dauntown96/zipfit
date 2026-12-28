// 의견 보내기(submit-feedback) 24시간 응답 셈(2026-12-28 · 우편함 「1228 코드·운영 3 — 운영 묶음 넷」 일 2)
//   왜: 회수 제한이 전체 축(10분 20 · 하루 200)이라 누가 채우면 실제 사용자 의견도 429 로 막히는데 그 수를 보는 자리가 없었다.
//   어디서: 함수 호출 로그(function_edge_logs)의 상태 번호만 센다 — 새 저장 0. 🔴 IP · 브라우저 정보 · 의견 글은 질의 결과에 없다(원칙 36).
export const FEEDBACK_LOG_SQL = `select toInt32OrZero(log_attributes['response.status_code']) st, count() n from logs
  where source = 'function_edge_logs' and event_message like '%/submit-feedback%' and event_message not like '%OPTIONS%' group by st order by st`

/** 로그 끝점 응답 몸 → 값 한 줄. 읽지 못한 꼴이면 던진다(0 으로 적지 않는다). */
export function feedbackLine(body) {
  if (!body || body.error || !Array.isArray(body.result)) throw new Error(`로그 응답 꼴이 아니다${body?.error ? ' — ' + String(body.error?.message ?? body.error).slice(0, 80) : ''}`)
  const by = new Map(body.result.map(r => [Number(r.st), Number(r.n)]))
  if ([...by].some(([s, n]) => !Number.isInteger(s) || !Number.isInteger(n))) throw new Error('상태 번호·수가 숫자가 아니다')
  const total = [...by.values()].reduce((a, b) => a + b, 0)
  if (!total) return '막힘(429) 0 · 보낸 요청 0'
  const known = [429, 201, 409]
  const rest = [...by].filter(([s]) => !known.includes(s)).sort((a, b) => a[0] - b[0]).map(([s, n]) => `${s || '상태 없음'}: ${n}`)
  return `막힘(429) ${by.get(429) ?? 0} · 받음(201) ${by.get(201) ?? 0} · 같은 글(409) ${by.get(409) ?? 0}${rest.length ? ` · 그 밖 ${rest.join(' · ')}` : ''} · 보낸 요청 ${total}`
}
