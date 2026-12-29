// 목록 RPC 실패를 누가 겪었나 — 자동 브라우저 · 도구 · 봇 · 사람(2026-12-29 · 우편함 「1229 코드·운영 3」 일 2).
//   계기: 종전 「사람」 = UA 에 HeadlessChrome 이 없는 것 전부라 curl·python·Deno·node 요청도 사람으로 셌다
//     (2026-12-22 11:2x 「사람 6」은 Deno 4 · node 2 였다 — ⚠️ 하루).
//   🔴 사람을 놓치지 않는 쪽으로 가른다: 브라우저 UA(「Mozilla/」)는 도구 글자가 있어도 도구로 치지 않고, UA 가 비었거나 처음 보는 것은 사람 쪽에 둔다.
//   질의는 개수만 돌려준다(UA·IP 값 0 · 원칙 36). JS 쪽 whoOf 는 시험용 거울 — 갈래 순서가 같다.
export const SCRIPT_RE = '(?i)(curl/|python|aiohttp|node-fetch|undici|axios/|go-http-client|deno|wget/|okhttp|java/|libwww|postmanruntime|pg_net|[^a-z0-9_-]node[^a-z0-9_-])'
// 이용 기록 셈(ops-check UA_BOT_RE)보다 좁다 — 그쪽 「daum」·「bot」은 다음 앱 안 브라우저(DaumApps)·기기 이름에도 걸린다.
export const FAIL_BOT_RE = '(?i)(googlebot|google-inspectiontool|bingbot|yeti/|daumoa|applebot|gptbot|bytespider|crawler|spider|facebookexternalhit|kakaotalk-scrap|[a-z]bot/)'

export const WHO_SQL = `multiIf(event_message like '%HeadlessChrome%', 'headless',
      event_message not like '%Mozilla/%' and match(event_message, '${SCRIPT_RE}'), 'script',
      match(event_message, '${FAIL_BOT_RE}'), 'bot', 'human')`

export const USER_FAIL_SQL = `select countIf(who = 'human') human, countIf(who = 'headless') headless, countIf(who = 'script') script, countIf(who = 'bot') bot,
    toString(maxIf(ts, who = 'human')) last_human
    from (select timestamp ts, ${WHO_SQL} who
      from logs where source = 'postgrest_logs' and event_message like '%/rpc/get_announcements_deduped%' and match(event_message, '" 5[0-9][0-9] '))`

const js = re => new RegExp(re.replace('(?i)', ''), 'i')
export function whoOf(line) {
  if (line.includes('HeadlessChrome')) return 'headless'
  if (!line.includes('Mozilla/') && js(SCRIPT_RE).test(line)) return 'script'
  return js(FAIL_BOT_RE).test(line) ? 'bot' : 'human'
}

// r = USER_FAIL_SQL 결과 한 행 → { status, value } · 글 머리 「사람 브라우저 N(마지막 …)」은 launch-gates.sql 이 읽는다 — 바꾸지 않는다.
export function judgeUserFail(r = {}) {
  const [human, headless, script, bot] = ['human', 'headless', 'script', 'bot'].map(k => Number(r[k] ?? 0))
  const last = human > 0 && r.last_human ? new Date(String(r.last_human).replace(' ', 'T').slice(0, 23) + 'Z') : null
  const lastKst = last ? new Date(last.getTime() + 9 * 3600 * 1000).toISOString().slice(5, 16).replace('T', ' ') + ' KST' : null
  return {
    status: human > 0 ? 'warn' : 'pass',
    value: `사람 브라우저 ${human}${lastKst ? `(마지막 ${lastKst})` : ''} · 자동 브라우저 ${headless} · 도구 ${script} · 봇 ${bot} · 합 ${human + headless + script + bot}`,
  }
}
