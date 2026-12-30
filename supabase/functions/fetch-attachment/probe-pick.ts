// host_probe 의 robots 판정 · 첨부 링크 고르기 · 실행 파일 거름 — 순수 함수(네트워크 0 · 단위 시험 probe-pick.test.mts).
// 🔵 2026-12-09(우편함 「코드·운영 — 12-09 다섯째 묶음」 1·2 · 기준 위반) — 종전 host_probe 는 robots.txt 를 보지 않고
//   막힌 길(sjfmc `Disallow: /` · www.ansanuc.net `Disallow: /` · gimje `Disallow: /board`)을 매일 불렀고, 상세 안 「download」 꼴 첫 링크를
//   첨부로 골라 세종에서 원격 지원 실행 파일(TeamViewerQS.exe · 머리 4d5a)을 매일 받았다.

// ── robots.txt(RFC 9309 의 필요한 만큼) ─────────────────────────────
// 판정: '허용' | '막힘' | '미측정'. 우리 봇 이름(ZipFitBot)의 묶음이 있으면 그것, 없으면 `*` 묶음을 본다.
// 규칙끼리는 가장 긴 경로가 이기고, 같은 길이면 Allow 가 이긴다. `*` 와 끝 `$` 를 안다.
export type RobotsVerdict = '허용' | '막힘' | '미측정'
type Rule = { allow: boolean; path: string }

export const parseRobots = (txt: string, agent = 'zipfitbot'): Rule[] => {
  const groups: { agents: string[]; rules: Rule[] }[] = []
  let cur: { agents: string[]; rules: Rule[] } | null = null
  let lastWasAgent = false
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim()
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/)
    if (!m) continue
    const key = m[1].toLowerCase(), val = m[2].trim()
    if (key === 'user-agent') {
      if (!cur || !lastWasAgent) { cur = { agents: [], rules: [] }; groups.push(cur) }
      cur.agents.push(val.toLowerCase())
      lastWasAgent = true
    } else if (key === 'allow' || key === 'disallow') {
      lastWasAgent = false
      if (!cur) continue
      if (key === 'disallow' && val === '') continue   // 빈 Disallow = 다 허용
      cur.rules.push({ allow: key === 'allow', path: val })
    } else {
      lastWasAgent = false
    }
  }
  const mine = groups.filter(g => g.agents.some(a => a !== '*' && a !== '' && agent.includes(a)))
  const pick = mine.length ? mine : groups.filter(g => g.agents.includes('*'))
  return pick.flatMap(g => g.rules)
}

const ruleMatches = (pattern: string, path: string): boolean => {
  const anchored = pattern.endsWith('$')
  const body = anchored ? pattern.slice(0, -1) : pattern
  const re = '^' + body.split('*').map(s => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + (anchored ? '$' : '')
  return new RegExp(re).test(path)
}

// path = 경로 + 물음표 뒤(있으면). 규칙이 없으면 허용.
export const robotsAllows = (rules: Rule[], path: string): boolean => {
  let best: Rule | null = null
  for (const r of rules) {
    if (!ruleMatches(r.path, path)) continue
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow && !best.allow)) best = r
  }
  return best ? best.allow : true
}

// robots.txt 응답(상태 · 형식 · 본문)으로 규칙을 정한다. null = 미측정(읽지 못함 → 길 요청 0).
//   2xx 로 텍스트를 받으면 그 규칙 · HTML 을 받으면(robots 가 없어 첫 화면으로 돌림 — 창원) 규칙 0(허용) ·
//   4xx(없음) 규칙 0(RFC 9309 2.3.1.3) · 5xx·연결 실패는 미측정(RFC 는 전부 막힘으로 보라 한다 — 같은 안전 쪽).
export const robotsRulesFrom = (status: number | null, contentType: string | null, body: string): Rule[] | null => {
  if (status === null || status >= 500) return null
  if (status >= 400) return []
  if (status >= 300) return null
  if (/text\/html/i.test(contentType ?? '') || /^\s*<(!doctype|html|head|script)/i.test(body)) return []
  return parseRobots(body)
}

// 본 받기 길이 받기 전에 거절할 자리(2026-12-30 · 우편함 「1230 코드·운영 1」 일 4).
//   'site' = 루트 「/」가 막힘(사이트 전체 · 언제나 거절) · 'path' = 그 경로만 막힘(strict 일 때만 거절 — 자동으로 도는 게시판 읽기 단계) · null = 받는다.
//   규칙을 읽지 못한 것(null · 미측정)은 거절하지 않는다 — 종전 본 받기 길과 같다(판정은 응답 robots 칸에 남는다).
export const robotsRefusal = (rules: Rule[] | null, path: string, strict: boolean): 'site' | 'path' | null =>
  rules === null ? null : !robotsAllows(rules, '/') ? 'site' : strict && !robotsAllows(rules, path) ? 'path' : null

// ── 실행 파일 거름 ─────────────────────────────
export const EXEC_NAME_RE = /\.(exe|msi|dmg|bat|cmd|scr|pkg|apk)(?=$|[^a-z0-9])/i
export const isExecName = (s: string | null | undefined): boolean => {
  if (!s) return false
  let t = s
  try { t = decodeURIComponent(s) } catch { /* 그대로 */ }
  return EXEC_NAME_RE.test(t)
}
// 머리 2바이트 MZ(4d 5a) = Windows 실행 파일.
export const isExecHead = (b: Uint8Array | null | undefined): boolean => !!b && b.length >= 2 && b[0] === 0x4d && b[1] === 0x5a

// ── 첨부 링크 고르기 ─────────────────────────────
// 원문 파일 꼴(공고문 · 서식)만 — hwp · hwpx · pdf · zip. 이름은 링크 글자·title·주소 또는 링크 바로 앞(같은 줄 · 300자)에서 찾고,
//   가장 가까운 이름의 확장자로 가른다(이름 칸과 「다운로드」 링크가 따로인 게시판 — 부산 bmc 꼴).
export const DOC_EXT = ['hwp', 'hwpx', 'pdf', 'zip']
const NAME_RE = /[^\s<>"'/\\|:*?]+\.(hwp|hwpx|pdf|zip|exe|msi|dmg|bat|cmd|scr|pkg|apk)(?=$|[^a-z0-9])/gi
const DL_RE = /download|fileDown|FileDown|atchFile|getFile|file_down|filedown|downFile|FileDownload/i
const stripTags = (s: string) => s.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
const lastExt = (s: string): string | null => {
  let e: string | null = null
  for (const m of s.matchAll(NAME_RE)) e = m[1].toLowerCase()
  return e
}

export type PickedLink = { href: string; ext: string }
export type PickResult = { picked: PickedLink[]; script: number; exec_skipped: number; other_skipped: number }

// html 안 <a …> 중 받기 꼴 링크만. href 가 javascript:/괄호면 script 로 세고 고르지 않는다(종전과 같다).
export const pickDocLinks = (html: string): PickResult => {
  const out: PickResult = { picked: [], script: 0, exec_skipped: 0, other_skipped: 0 }
  const re = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi
  for (const m of html.matchAll(re)) {
    const attrs = m[1]
    const href = attrs.match(/\bhref\s*=\s*["']([^"']*)["']/i)?.[1]?.replace(/&amp;/g, '&') ?? ''
    const onclick = attrs.match(/\bonclick\s*=\s*["']([^"']*)["']/i)?.[1] ?? ''
    if (!DL_RE.test(href) && !DL_RE.test(onclick)) continue
    const title = attrs.match(/\btitle\s*=\s*["']([^"']*)["']/i)?.[1] ?? ''
    const own = `${stripTags(m[2])} ${title} ${href}`
    if (isExecName(own) || isExecName(onclick)) { out.exec_skipped++; continue }
    const idx = m.index ?? 0
    const before = html.slice(Math.max(0, idx - 300), idx)
    const cut = Math.max(before.lastIndexOf('<li'), before.lastIndexOf('<tr'), before.lastIndexOf('</a>'))
    const near = stripTags(cut >= 0 ? before.slice(cut) : before)
    const ext = lastExt(own) ?? lastExt(near)
    if (ext && !DOC_EXT.includes(ext)) { out.exec_skipped++; continue }
    if (/^javascript:/i.test(href) || href.includes('(') || !href) { out.script++; continue }
    if (!ext) { out.other_skipped++; continue }
    out.picked.push({ href, ext })
  }
  return out
}
