// 공고 첨부 대리 수신 Edge Function
//
// 두 가지 일을 한다.
//   ① 허용된 공고 사이트의 첨부 URL 하나를 받아 그 바이트를 base64로 돌려준다.
//   ② (mode=upload) 그 바이트를 Google Drive에 직접 올린다.
//   ②의 준비로 mode=ensure_folder가 있다 — 공고 폴더만 확보하고 ID를 돌려준다.
//   🔴 여러 건을 쏘기 전에 한 번 불러 folder_id를 받아 두는 것이 정해진 순서다.
//     그러지 않으면 폴더 생성이 요청마다 일어나 갈린다(2026-09-10 실측).
//
// 🔴 ②가 필요한 이유 — 놓는 쪽이 막혀 있었다(2026-09-10 실측):
//   ①로 받은 base64가 Drive에 닿으려면 모델 출력(도구 파라미터)을 거쳐야 하는데
//   31,587B 파일이 11,352B로 조용히 잘렸고 12,000자 base64는 아예 거부됐다.
//   EF가 Drive API로 직접 올리면 그 구간이 사라진다 — 파일이 Supabase 안에서
//   LH → Drive로 바로 간다.
//
// ⚠️ 왜 이 함수가 필요한가 — Claude Code 컨테이너에서 직접 받을 수 없다:
//   egress 프록시가 apply.lh.or.kr / i-sh.co.kr / housing.seoul.go.kr 를
//   403으로 막는다(정책 거부). Edge Function 요청은 Supabase 인프라에서
//   나가므로 그 정책과 무관하다. collect-sh-announcements 의 ?mode=probe 와 같은 이유다.
//
// ⚠️ pg_net으로 파일을 직접 받을 수는 없다(2026-09-10 실측):
//   net._http_response.content 가 text 컬럼이라 바이너리가 살아남지 못한다.
//   878,331바이트 PDF가 109옥텟만 남았고, 저장된 값은 UTF-8로 재인코딩조차 되지
//   않았다(invalid byte sequence 0xff). 그래서 base64(순수 ASCII)로 돌려준다.

// 코딩원칙 16번: `Deno.env.get()!`는 타입 단언일 뿐 런타임 검사가 아니다.
const requireEnv = (key: string): string => {
  const v = Deno.env.get(key)
  if (!v) throw new Error(`필수 환경변수 누락: ${key}`)
  return v
}

import { allowedPaths, startPathsOf, startPathReject, seoulOnlyHosts, probeHosts, gateHosts, extraCaOf } from '../_shared/board-hosts.ts'
import { looksLikeHtml, isContentTypeHtml } from './sniff.ts'
import { robotsRulesFrom, robotsAllows, robotsRefusal, pickDocLinks, isExecName, isExecHead, type RobotsVerdict } from './probe-pick.ts'
import { ghImageKey, pickGhImageLabel, ghImageFileName } from './gh-image-name.ts'
import { findEocd, parseCentralDirectory, refusalOf, dataOffsetFromLocalHeader, baseName, EOCD_TAIL_BYTES, type ZipEntry } from './zip.ts'
import { secretEquals } from '../_shared/secret-eq.ts'

// 기존 수집 EF와 같은 기준 — verify_jwt=false + x-cron-secret 게이트.
const CRON_SECRET = requireEnv('CRON_SECRET_V2')
const matchCronSecret = (req: Request): boolean =>
  secretEquals(req.headers.get('x-cron-secret'), CRON_SECRET)

// 🔴 이 함수는 다른 수집 EF와 성격이 다르다.
// 다른 EF는 정해진 곳에서 가져오지만, 이 함수는 *호출자가 준 URL로* 나간다.
// 그래서 허용목록이 유일한 범위 장치다. 없으면 공개 프록시(SSRF)가 된다.
//
// paths가 null이면 호스트 단위로만 검사한다. LH는 첨부 경로가 하나로 고정돼
// 있어 경로까지 좁혔다. SH는 첨부 경로가 아직 파악되지 않아 null로 두고,
// 파악되는 시점에 좁힌다(그전에 좁히면 SH 수집이 조용히 막힌다).
//
// 🔴 여기에 oauth2.googleapis.com·googleapis.com을 넣지 않는다.
//   이 목록은 *호출자가 준 URL*만 검사한다(rejectReason은 target과 리다이렉트
//   홉에만 걸린다). Drive·OAuth 호출은 아래 코드가 상수 URL로 직접 나가므로
//   이 목록을 지나가지 않는다. 넣으면 가드가 넓어지기만 한다 —
//   호출자가 googleapis 임의 URL을 우리를 통해 불러올 수 있게 된다.
// 🔴 `/upload/Files/`는 LH 공고 페이지의 단지 이미지(평면도·조감도·배치도) 경로다(2026-09-29 EF 회차).
//   첨부 경로(`/lhapply/`)와 달리 문서가 아니라 그림만 오는 자리라, 최종 응답 형식을
//   `image/*`·`application/pdf`로 한 번 더 좁힌다(아래 typeReject — 아니면 415).
// 🔴 `www.bmc.busan.kr`(부산도시공사 · 2026-10-12 우편함 「부산 첨부·SH 대기열」)는 해외 IP에 Apache 403을 준다
//   (싱가포르 DB `net.http_get` 실측). 그래서 SEOUL_ONLY에 두어 **서울 지역 실행일 때만** 연다 — 호출하는 쪽이
//   `x-region: ap-northeast-2`(또는 `?forceFunctionRegion=ap-northeast-2`)를 싣는다. 다른 지역이면 막고 사유를 돌려준다.
//   이것은 우회가 아니라 우리 함수의 실행 위치 선택이다 — UA·경유는 바꾸지 않는다. 경로는 게시판 상세·첨부 받기 둘뿐.
// 🔵 2026-10-26(우편함 「코드·운영 — 지방공사 받기 …」 ⓐ) — 호스트·경로·서울 전용·관측 대상은 `_shared/board-hosts.ts` 표 하나에서 뽑는다
//   (종전 상수 셋 + collect-announcements BOARD_SOURCES 가 네 곳으로 갈려 있었다). 지금 호스트의 값은 전과 같다 —
//   scripts/board-hosts.test.mjs 가 종전 상수와 대조한다. 더한 것: 광주(www.gmcc.co.kr) · 경북(www.gbdc.co.kr) · 경남(www.gndc.co.kr).
//   🔵 2026-11-04(우편함 「코드·운영 — #732 지방공사 받기 …를 최신 main 위로」 1) — main 이 그사이 더한 GH(apply-cdn.gh.or.kr · #854)도 표의 한 줄이다.
const ALLOWED: Record<string, string[] | null> = allowedPaths()
// 🔵 2026-12-07 — 호출자가 준 첫 URL 만 보는 좁은 경로 목록(지금 LH 하나 — board-hosts.ts startPaths). 리다이렉트 홉은 ALLOWED 로 본다.
const START_PATHS: Record<string, string[]> = startPathsOf()

// 국내 IP만 받는 호스트 — 실행 지역(SB_REGION · Supabase 런타임 변수)이 서울일 때만 연다.
//   다른 지역에서 불리면 본체 맨 앞에서 서울 지역으로 자신에게 한 번 넘긴다(아래 Deno.serve).
const SEOUL_REGION = 'ap-northeast-2'
const SEOUL_ONLY = seoulOnlyHosts()

// 🔵 2026-10-26(같은 우편함 ⓒ) — 서버가 중간 인증서를 빠뜨린 호스트(표의 extraCaPem — 지금 광주 하나)에만 그 중간을 더한 HTTP 클라이언트를 쓴다.
//   🔴 범위: 그 호스트로 가는 요청에만(리다이렉트 홉마다 다시 고른다) — 다른 호스트·Drive·OAuth 요청은 기본 신뢰 목록 그대로.
//   Deno.createHttpClient({ caCerts })는 기본 루트에 「더하는」 꼴이다(바꾸지 않는다).
//   ⚠️ Supabase Edge Runtime 이 이 API 를 주는지는 배포 전에는 모른다(로컬 Deno 2.5.6 에서는 광주 200 · 없으면 UnknownIssuer).
//     없거나 만들다 실패하면 일반 fetch 로 돌아가고(종전과 같음) host_probe 결과의 ca_client 칸에 사유를 남긴다 — 병합(= 배포) 뒤 host_probe 한 번으로 확인.
type HttpClientLike = { close?: () => void }
const caClients = new Map<string, HttpClientLike | null>()
const caClientState = new Map<string, string>()   // 호스트 → 'ok' | 'unsupported' | 'error: …'
const clientFor = (host: string): HttpClientLike | null => {
  if (caClients.has(host)) return caClients.get(host) ?? null
  const pem = extraCaOf(host)
  let c: HttpClientLike | null = null
  if (pem) {
    // deno-lint-ignore no-explicit-any
    const mk = (Deno as any).createHttpClient
    if (typeof mk !== 'function') caClientState.set(host, 'unsupported')
    else {
      try { c = mk({ caCerts: [pem] }); caClientState.set(host, 'ok') }
      catch (e) { caClientState.set(host, `error: ${e instanceof Error ? e.message.slice(0, 120) : e}`) }
    }
  }
  caClients.set(host, c)
  return c
}
// 대상(호출자가 준 URL·그 리다이렉트)으로 나가는 fetch — 호스트마다 클라이언트를 고른다. Drive·OAuth 는 이것을 쓰지 않는다.
const targetFetch = (u: URL | string, init: RequestInit): Promise<Response> => {
  const url = typeof u === 'string' ? new URL(u) : u
  const client = clientFor(url.hostname)
  return client ? fetch(url, { ...init, client } as RequestInit) : fetch(url, init)
}
const mode_of = (u: URL) => u.searchParams.get('mode') ?? 'fetch'

// 🔴 운반 상한. 원본 바이트 기준이다.
//
// 산출 근거(2026-09-10 실측). 사슬은 세 겹이고 각 겹의 한도가 다르다:
//   ① EF 응답        — 원본 15,954,648B / base64 21,272,864자 통과
//   ② pg_net 저장    — 같은 건이 21,273,309옥텟으로 온전히 저장됨
//   ③ MCP 전달       — 16,000,000자 통과 · 19,000,000자에서 세션이 끊김
// 즉 가장 좁은 겹은 ③이고, 안전이 확인된 값은 base64 16,000,000자
// = 원본 12,000,000B다. 실패는 base64 19,000,000자 = 원본 14,250,000B.
//
// 여기에 실물 분포를 겹친다. LH 첨부 84건 표본에서 중앙값 294,019B,
// p95 1,770,898B이고, **1,770,898B와 15,954,648B 사이에 파일이 하나도 없다.**
// 6,000,000B는 그 빈 구간 한가운데다 — 실재하는 어떤 무리도 가르지 않는다.
//
// 여유: 안전 확인값의 1/2(12,000,000B), 실패값의 약 1/2.4(14,250,000B),
//       실측 최대 공고문의 3.4배(1,770,898B).
// ⚠️ 경계값을 그대로 쓰지 않았다. 경계 근처가 가장 위험하다.
//
// ⚠️ mode=upload는 ③(MCP 전달)을 타지 않는다 — 파일이 EF 안에서 Drive로 바로
//   간다. 즉 업로드 경로에서는 가장 좁은 겹이 사라진다. 그래도 이번에는
//   상한을 올리지 않는다. 두 경로가 같은 상한을 쓰는 편이 예측 가능하고,
//   44MB급 팸플릿을 받을지는 별도 판단이다.
const MAX_SOURCE_BYTES = 6_000_000

// 🔴 리다이렉트는 수동으로 따라간다.
// 자동(fetch 기본값)으로 두면 허용 호스트가 허용 밖으로 넘겨줄 때
// 허용목록이 통째로 무력해진다. 매 홉마다 다시 검사한다.
const MAX_REDIRECTS = 3
// 🔵 2026-12-14(우편함 「코드·운영 — 하남 세대 · GH 첨부 · 선정방식 두 값」 2) — GH(apply-cdn.gh.or.kr) 원본 받기(selectCtlgFileDown · selectFileDown)가
//   가끔 error.html 로 넘긴다(GH_929 위치도 · GH_930 배치도·위치도 — 2026-12-13 17:01~17:19 KST · board_file_fetch_log 3행 「리다이렉트가 허용목록을 벗어난다」).
//   같은 주소가 12-14 에 바로 받아졌다(1,266,208B PNG) — 일시 장애다. 요청서 안(selectAtchImage 로 갈아타기)은 rcritNmtm(공고 페이지마다 다른 회차 번호)이
//   없으면 GH 가 HTML 오류 쪽(1,298B)을 줘서 이 함수 혼자서는 못 짓는다 → 같은 주소를 잠깐 쉬고 한 번만 다시 부른다(되풀이 0).
const GH_RETRY_WAIT_MS = 1500
const isGhErrorPage = (from: URL, next: URL): boolean =>
  from.hostname === 'apply-cdn.gh.or.kr' && /\/select(Ctlg)?FileDown\.do$/i.test(from.pathname) && /\/error\.html?$/i.test(next.pathname)
const FETCH_TIMEOUT_MS = 60_000
const DRIVE_TIMEOUT_MS = 120_000

// 🔴 큰 첨부 분할 업로드(2026-09-28 B54) — `mode=upload&large=resumable`일 때만 탄다.
//   이 파라미터가 없는 호출은 위 6MB 상한과 종전 경로를 그대로 탄다(바이트 불변).
//   LH 응답을 받는 대로 Drive resumable 세션에 청크로 흘려보낸다 — 메모리에는 청크 하나만 둔다.
//   왜: 팸플릿(부산문현2 36,332,388B · 전주동서학 16,041,200B · 인천논현 140,130,317B)이
//   6MB 상한에 걸려 「미수집 고정」이었다. 종전 경로는 파일 전체를 버퍼에 모으고(readCapped)
//   multipart 본문을 한 번 더 만든다(buildMultipart) — 크기의 두 배가 메모리에 선다.
// 청크는 256KiB의 배수여야 한다(Drive 규약 — 마지막 청크만 예외).
const RESUMABLE_CHUNK_BYTES = 8 * 1024 * 1024
// 인천논현 팸플릿(140,130,317B)이 들어가는 값. 실측 최대보다 크게, 공고 첨부 실물보다 조금 넉넉히.
const MAX_RESUMABLE_BYTES = 200_000_000
// 요청 무활동 150초 한도 아래에서 끝낸다. 넘으면 LH 수신을 끊고 Drive 세션을 버린다.
const RESUMABLE_TIMEOUT_MS = 140_000
// Drive가 돌려주는 세션 URI는 이 접두로 시작해야 한다 — 다른 곳으로 청크를 보내지 않는다.
const DRIVE_UPLOAD_PREFIX = 'https://www.googleapis.com/upload/drive/v3/files'

// 앱 소유 루트 폴더 이름. drive.file scope라 앱이 만든 것만 보이고 만질 수 있다.
// 기존 Drive 공고 폴더에는 구조적으로 접근할 수 없다(권한이 아니라 scope 문제다).
const DRIVE_ROOT_NAME = 'ZipFit 자동수집'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

// 허용목록 검사. 통과하면 null, 막히면 사유 문자열을 돌려준다.
const rejectReason = (u: URL): string | null => {
  if (u.protocol !== 'https:') return `https가 아니다: ${u.protocol}`
  if (!(u.hostname in ALLOWED)) return `허용되지 않은 host: ${u.hostname}`
  const paths = ALLOWED[u.hostname]
  if (paths && !paths.some((p) => u.pathname.startsWith(p))) {
    return `허용되지 않은 path: ${u.hostname}${u.pathname}`
  }
  if (SEOUL_ONLY.has(u.hostname)) {
    const region = Deno.env.get('SB_REGION') ?? '(없음)'
    if (region !== SEOUL_REGION) {
      return `서울 지역 실행이 필요한 host: ${u.hostname} — x-region: ${SEOUL_REGION}로 부른다(지금 ${region})`
    }
  }
  return null
}

// 첫 URL(호출자가 준 것) 경로 검사 — START_PATHS 에 있는 호스트만(지금 apply.lh.or.kr). 통과하면 null.
//   🔴 2026-12-07(우편함 「코드·운영 — ① fetch-attachment 문지기 …」 1 · run 614 엉터리 경로 34회 후속) — 종전 LH 허용은 접두 /lhapply/ 라
//   그 아래 아무 경로(공고 상세 페이지 · 목록 등)나 호출자가 주면 LH 로 나갔다. 받기에 쓰는 길(lhFile.do 두 길 · /upload/Files/)만 남긴다 —
//   그 밖은 LH 에 요청을 보내기 전에 403 「허용 경로 밖」. 문구 머리 「허용 경로 밖」은 운영 점검 lh_file_mode 「거절(경로)」 셈이 함수 로그에서 403 으로 센다.
const startReject = (u: URL): string | null => startPathReject(u, START_PATHS)

// 🔴 LH 첨부 경로 쓰임 가름(2026-11-05 · 우편함 「코드·운영 — LH 첨부 경로(lhFile.do) 사용 중단 …」 「🔴 요청 고침」 2장 · 다운님 결정 「문의 답 전까지 중간 길」) —
//   apply.lh.or.kr/robots.txt 가 Disallow: /lhapply/lhFile.do · /lhapply/apply/csvc/lhFile.do 를 건다. 그 두 경로는 받기 전에 DB 문지기 lh_file_gate(url, 목적)를
//   부른다(모드 analysis_dispatch_config.lh_file_mode — essential: 열린 공고 첨부를 파일당 한 번 + 재시도 한 번 · paused: 전부 막음 · normal: 종전).
//   허락하지 않으면 423 {status:'lh_file_gate', reason:'gate_refused', self_refusal:true}(2026-11-17 — 종전 403 · LH 403 과 가른다) · 🔴 문지기를 못 부르면 받지 않는다(닫힌 쪽). 허락한 받기의 결과(ok · 실패 사유)는 응답 직전 lh_file_gate_done 이 적는다(Deno.serve).
//   첫 주소 · 리다이렉트 다음 주소 · host_probe 모두. 다른 LH 경로(/upload/Files/ 이미지 · 공고 페이지)와 다른 호스트는 그대로.
const ROBOTS_DISALLOWED = (u: URL) => u.hostname === 'apply.lh.or.kr' && /^\/lhapply\/(apply\/csvc\/)?lhfile\.do$/i.test(u.pathname)
type LhGate = { allow: boolean; reason: string; kind: string | null; mode: string | null; reuse_url: string | null; log_id: number | null; wait_ms?: number | null }
const rpcPost = async (fn: string, args: Record<string, unknown>): Promise<unknown> => {
  const base = Deno.env.get('SUPABASE_URL')
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!base || !key) throw new Error('환경변수 SUPABASE_URL·SUPABASE_SERVICE_ROLE_KEY 없음')
  const r = await fetch(`${base}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  })
  if (!r.ok) throw new Error(`${fn} HTTP ${r.status}`)
  const t = await r.text()
  return t ? JSON.parse(t) : null
}
// 🔵 2026-11-10(우편함 「코드·운영 — LH 첨부 문지기 복원 …」 2) 몰림 막기 — 문지기가 「기다림」(allow false · wait_ms)을 주면 그만큼 쉬고 다시 묻는다.
//   동시 받기 1 · 받기 사이 최소 간격 · 10분 상한은 DB 가 정한다(lh_file_policy · lh_file_gate). 이 함수는 기다림을 합쳐 LH_GATE_WAIT_MAX_MS 까지만 —
//   넘으면 429 {status:'lh_file_gate', reason:'lh_file_busy', retry_after_ms} 로 돌려주고 부른 쪽이 나중에 다시 부른다(양을 버리지 않는다).
const LH_GATE_WAIT_MAX_MS = 45_000
// 🔵 2026-11-11(우편함 「코드·운영 — 0장 다섯」 3) — 요청의 announcement_id 를 문지기에 넘긴다(공지 첨부를 kind notice_attachment + 그 공고로 기록 · 허락 판단은 DB 그대로).
const lhFileGate = async (u: URL, purpose: 'fetch' | 'probe', announcementId: string | null = null): Promise<LhGate> => {
  let waited = 0
  for (;;) {
    let g: LhGate
    try {
      g = await rpcPost('lh_file_gate', { p_url: u.toString(), p_purpose: purpose, p_announcement_id: announcementId }) as LhGate
      if (!g || typeof g.allow !== 'boolean') return { allow: false, reason: '문지기 응답을 읽지 못함 — 받지 않음', kind: null, mode: null, reuse_url: null, log_id: null }
    } catch (e) {
      return { allow: false, reason: `문지기를 부르지 못함 — 받지 않음(${String(e instanceof Error ? e.message : e).slice(0, 80)})`, kind: null, mode: null, reuse_url: null, log_id: null }
    }
    const w = typeof g.wait_ms === 'number' && g.wait_ms > 0 ? Math.min(g.wait_ms, 15_000) : 0
    if (g.allow || !w) return g
    if (waited + w > LH_GATE_WAIT_MAX_MS) return { ...g, wait_ms: w }
    await new Promise(r => setTimeout(r, w))
    waited += w
  }
}
const lhGateDone = async (logId: number, outcome: string) => {
  try { await rpcPost('lh_file_gate_done', { p_log_id: logId, p_outcome: outcome }) } catch { /* 기록 실패는 응답을 바꾸지 않는다 */ }
}
// 기다림이 길어 돌려보낼 때는 429(lh_file_busy · retry_after_ms) — 막음과 가른다.
// 🔵 2026-11-17(우편함 「코드·운영 — 0장 …」 3 · run 478) — 문지기가 스스로 거절한 막음은 403 이 아니라 423 · reason 'gate_refused' ·
//   self_refusal: true 다. 종전 403 은 회차 기록에 「문지기 403」으로 남아 LH 가 돌려준 403(upstream_403)과 섞여 읽혔다.
//   LH 에 요청을 보내지 않은 응답이다(lhFile.do 호출 0) — 부른 쪽은 종전 403 과 같이 그 파일을 건너뛴다.
const lhGateStatus = (g: LhGate) => (g.wait_ms ? 429 : 423)
const LH_GATE_BODY = (u: URL, g: LhGate) => ({
  ok: false, status: 'lh_file_gate', reason: g.wait_ms ? 'lh_file_busy' : 'gate_refused', self_refusal: !g.wait_ms,
  retry_after_ms: g.wait_ms ?? null, gate_mode: g.mode, gate_kind: g.kind, reuse_url: g.reuse_url,
  error: `꼭집 문지기 자체 거절(LH 응답 아님 · lhFile.do 호출 0) — 쓰임 가름 ${g.mode ?? '?'} · ${g.reason} · ${u.hostname}${u.pathname} 는 apply.lh.or.kr/robots.txt 가 막는 경로다(2026-11-05 다운님 결정)`,
})
// 허락한 lhFile.do 받기의 기록 행 — 요청마다 하나(응답 직전 결과를 적는다).
const lhGateOf = new WeakMap<Request, number>()

// 🔵 2026-12-09(우편함 「코드·운영 — 12-09 일곱째 묶음」 덧 할 일 0·2 · 다운님 결정 17:24 「LH 선례(11-10)대로 진행」) — LH(apply.lh.or.kr) 밖 호스트 본 받기 길.
//   ① 받기 전에 그 호스트 robots.txt 판정(robotsFor — host_probe 와 같은 함수 · 같은 실행 안 6시간 캐시)을 내고 DB board_file_gate 에 한 행으로 적는다.
//      🔴 사이트 전체 막힘(`User-agent: *` `Disallow: /` — 루트 「/」가 막힘)이면 바깥 요청 전에 거절한다(403 robots_site_blocked · 덧 2 · 다운님 판정 17:33 —
//      그런 호스트의 열린 공고는 다운님 업로드 길로 받는다). 경로 일부만 막힌 호스트는 LH 선례(11-10)대로 받고 판정은 기록만.
//      🔵 2026-12-30(우편함 「1230 코드·운영 1」 일 4) — `robots_strict=1` 로 부르면(자동으로 도는 게시판 읽기 단계 — collect-announcements) 그 경로만 막혀 있어도
//      받기 전에 거절한다(403 robots_path_blocked · 리다이렉트로 닿는 경로도 같다). 이 인자가 없는 호출은 종전 그대로다.
//      기록을 못 하면(DB 오류) 종전대로 받는다(사이트 전체 막힘 거절은 기록과 무관하게 선다).
//   ② _shared/board-hosts.ts gate: true 호스트(충북 · 창원 · 군산)는 LH normal 과 같은 몰림 막기 · 차단 감지를 탄다 — 기다림은 쉬고 다시 묻고(BOARD_GATE_WAIT_MAX_MS 까지 ·
//      넘으면 429 board_file_busy) · 멈춘 호스트는 423 gate_refused · 🔴 문지기를 못 부르면 받지 않는다(닫힌 쪽 — LH 와 같다). 결과는 응답 직전 board_file_gate_done.
const GATE_HOSTS = gateHosts()
const BOARD_GATE_WAIT_MAX_MS = 45_000
type BoardGate = { allow: boolean; reason: string; host: string | null; gated: boolean; robots: string | null; log_id: number | null; wait_ms?: number | null }
const boardFileGate = async (u: URL, robots: string, announcementId: string | null, refuse: string | null = null): Promise<BoardGate> => {
  const gated = GATE_HOSTS.has(u.hostname)
  if (refuse) {
    let logId: number | null = null
    try { logId = ((await rpcPost('board_file_gate', { p_url: u.toString(), p_purpose: 'fetch', p_announcement_id: announcementId, p_robots: robots, p_gated: gated, p_refuse: refuse }) as BoardGate)?.log_id) ?? null } catch { /* 기록 실패여도 거절 */ }
    return { allow: false, reason: refuse, host: u.hostname, gated, robots, log_id: logId }
  }
  let waited = 0
  for (;;) {
    let g: BoardGate
    try {
      g = await rpcPost('board_file_gate', { p_url: u.toString(), p_purpose: 'fetch', p_announcement_id: announcementId, p_robots: robots, p_gated: gated }) as BoardGate
      if (!g || typeof g.allow !== 'boolean') throw new Error('문지기 응답을 읽지 못함')
    } catch (e) {
      const why = String(e instanceof Error ? e.message : e).slice(0, 80)
      return gated
        ? { allow: false, reason: `문지기를 부르지 못함 — 받지 않음(${why})`, host: u.hostname, gated, robots, log_id: null }
        : { allow: true, reason: `기록 실패 — 종전대로 받음(${why})`, host: u.hostname, gated, robots, log_id: null }
    }
    const w = typeof g.wait_ms === 'number' && g.wait_ms > 0 ? Math.min(g.wait_ms, 15_000) : 0
    if (g.allow || !w) return g
    if (waited + w > BOARD_GATE_WAIT_MAX_MS) return { ...g, wait_ms: w }
    await new Promise(r => setTimeout(r, w))
    waited += w
  }
}
const BOARD_GATE_BODY = (u: URL, g: BoardGate) => ({
  ok: false, status: 'board_file_gate', reason: g.wait_ms ? 'board_file_busy' : 'gate_refused', self_refusal: !g.wait_ms,
  retry_after_ms: g.wait_ms ?? null, robots: g.robots,
  error: `꼭집 문지기 자체 거절(${u.hostname} 응답 아님 · 받기 호출 0) — ${g.reason}`,
})
// 본 받기 길 기록 행 — 요청마다 하나(응답 직전 결과를 board_file_gate_done 으로 적는다 · 결과 이름은 lhOutcome 과 같다).
const boardGateOf = new WeakMap<Request, number>()

// 이미지 경로의 형식 검사. 최종 URL(리다이렉트를 다 따라간 뒤)이 `/upload/Files/`일 때만 건다.
// 통과하면 null, 막히면 사유 문자열.
const IMAGE_ONLY_PREFIX = '/upload/Files/'
const typeReject = (u: URL, contentType: string | null): string | null => {
  if (u.hostname !== 'apply.lh.or.kr' || !u.pathname.startsWith(IMAGE_ONLY_PREFIX)) return null
  const t = (contentType ?? '').split(';')[0].trim().toLowerCase()
  if (t.startsWith('image/') || t === 'application/pdf') return null
  return `이미지 경로인데 응답 형식이 그림·PDF가 아니다: ${t || '(없음)'}`
}

// 🔵 2026-11-03 원문 대신 온 HTML 쪽 가리기 → 2026-11-11(우편함 「코드·운영 — 0장 여섯 …」 1) 판정은 sniff.ts 로 옮겨 넓혔다(`<script`·`<head` 머리 ·
//   text/html + `<` 머리 · BOM + `<`) — 단위 시험 sniff.test.mts. 🔴 업로드(mode=upload)와 LH 첨부 경로(lhFile.do — 늘 파일이어야 한다)에서만 쓴다 —
//   fetch 모드는 게시판 상세(HTML)를 읽는 데도 쓰인다(부산·제주 view).
// 🔵 2026-11-03(우편함 「코드·운영 — GH 2-0 관찰 장치 · nexacro XML 거름 …」 1) — 원문 대신 온 nexacro XML 오류 가리기.
//   GH(apply-cdn.gh.or.kr) 는 받기 실패를 200 · application/octet-stream · 277B `<?xml …><Root xmlns="http://www.nexacroplatform.com/…">`
//   `<Parameter id="ErrorMsg">err.파일.다운로드.실패</Parameter>` 로 준다(GH_823 공고문 PDF — 원본 쪽 고장 · GH 상세도 「277 Byte」 표시).
//   🔴 `<?xml` 머리만으로는 막지 않는다 — 일반 XML 첨부가 있을 수 있다. 머리 `<?xml` ∧ 앞 512B 안 nexacro 표지(`nexacroplatform` 또는 `>err.`) 둘 다일 때만.
//   hwpx·docx 는 zip(PK) 이라 머리가 `<?xml` 이 아니다.
const looksLikeNexacroError = (bytes: Uint8Array): boolean => {
  const head = new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(0, 512)).replace(/^[\ufeff\s]+/, '')
  if (!head.toLowerCase().startsWith('<?xml')) return false
  return head.includes('nexacroplatform') || head.includes('>err.')
}

const toBase64 = (bytes: Uint8Array): string => {
  // 큰 배열을 String.fromCharCode(...bytes)로 한 번에 넘기면 스택이 터진다.
  const CHUNK = 0x8000
  let binary = ''
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  }
  return btoa(binary)
}

// 🔵 2026-11-12(우편함 「코드·운영 — 단지 키 3차 + …」 7 · 역전파 11회차 ⑦) — PDF 쪽수(받은 바이트만 · 쓰기 0). 다음 분석이 1쪽 = 사진·평면도 ·
//   여러 쪽 = pamphlet 로 가를 재료. 방법: ① 「/Type /Pages … /Count N」 중 가장 큰 N(루트 쪽 나무) ② 없으면 「/Type /Page」(Pages 아님) 개수.
//   객체 스트림(압축된 /ObjStm)에만 쪽 나무가 있으면 둘 다 못 세어 null 이다(method 'unknown') — 지어내지 않는다.
const pdfPageCount = (bytes: Uint8Array): { pages: number | null; method: string } => {
  if (!(bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46)) return { pages: null, method: 'not_pdf' }
  const txt = new TextDecoder('latin1').decode(bytes)
  let best = 0
  for (const m of txt.matchAll(/\/Type\s*\/Pages\b[^>]*?\/Count\s+(\d+)|\/Count\s+(\d+)[^>]*?\/Type\s*\/Pages\b/g)) {
    const n = Number(m[1] ?? m[2]); if (n > best) best = n
  }
  if (best > 0) return { pages: best, method: 'pages_count' }
  const leaf = (txt.match(/\/Type\s*\/Page(?![s\w])/g) || []).length
  return leaf > 0 ? { pages: leaf, method: 'page_objects' } : { pages: null, method: 'unknown' }
}

const sha256Hex = async (bytes: Uint8Array): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

// ───────────────────────── 같은 내용 파일 재사용(content_sha256) ─────────────────────────
// 🔵 2026-11-03(우편함 「코드·운영 — … 이미지 같은 파일 공유(content_sha256 · 다운님 결정 안 ① 2026-11-03)」 B 3)
//   같은 단지 이미지·팸플릿이 회차·공고마다 따로 내려받혀 Drive 에 쌓였다(조사 11-02: 측정 범위 1.14GB 중 중복 사본 261MB ·
//   팸플릿은 LH 가 새 fileid 로 다시 올려 fileid 축으로는 못 잡음 → 내용 sha256 축).
//   mode=upload 는 받은 바이트의 sha256 과 같은 announcement_extras.content_sha256 행이 있으면 Drive 에 올리지 않고
//   그 행의 file_url 을 돌려준다(drive.action = 'reused_existing'). 새 extras 행에는 부르는 쪽이 응답의 content_sha256 을 적는다.
//   🔴 이 함수는 DB 에 쓰지 않는다 — 읽기 한 번(service_role · 같은 프로젝트 REST)뿐이다. `reuse=off` 면 찾지 않는다(종전 동작).
//   읽기가 실패하면 재사용 없이 종전대로 올리고 그 사실을 응답 reuse.error 에 남긴다(조용히 넘어가지 않는다).
//   🔵 2026-11-03(뒤정리) — 같은 sha 행이 여럿이면 created_at 오름차순 첫 행(가장 먼저 올린 파일)을 고른다 —
//   Drive 정리 규칙 「extras 참조 0인 파일만 지움」과 맞춰, 새 행이 늘 한 파일(가장 오래된 것)로 모이게.
const SHA_HEX_RE = /^[0-9a-f]{64}$/
type ReuseHit = { file_url: string; file_id: string | null; announcement_id: string; extra_type: string }
const DRIVE_FILE_ID_IN_URL = /\/d\/([^/]+)\//
const findReusable = async (sha: string): Promise<{ hit: ReuseHit | null; error: string | null }> => {
  if (!SHA_HEX_RE.test(sha)) return { hit: null, error: 'sha256 형식 아님' }
  const base = Deno.env.get('SUPABASE_URL')
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!base || !key) return { hit: null, error: '환경변수 SUPABASE_URL·SUPABASE_SERVICE_ROLE_KEY 없음 — 재사용 확인 못 함' }
  try {
    const r = await fetch(
      `${base}/rest/v1/announcement_extras?select=file_url,announcement_id,extra_type&content_sha256=eq.${sha}&file_url=not.is.null&order=created_at.asc,id.asc&limit=1`,
      { headers: { apikey: key, Authorization: `Bearer ${key}` } },
    )
    if (!r.ok) return { hit: null, error: `extras 읽기 HTTP ${r.status}` }
    const rows = await r.json() as Array<{ file_url: string; announcement_id: string; extra_type: string }>
    if (!rows.length) return { hit: null, error: null }
    const m = rows[0].file_url.match(DRIVE_FILE_ID_IN_URL)
    return { hit: { ...rows[0], file_id: m ? m[1] : null }, error: null }
  } catch (e) {
    return { hit: null, error: `extras 읽기 실패: ${String(e instanceof Error ? e.message : e).slice(0, 120)}` }
  }
}
// 🔵 2026-11-30(우편함 「코드·운영 — 서른째」 4) — GH 단지 이미지 이름(gh-image-name.ts 머리). 부른 쪽 filename · Content-Disposition 이 없을 때만 쓴다.
//   gh_complex_images(수집기 탭 목록)에서 atchFileSn(+ dtl · 공고 id 있으면 그 공고)로 탭 이름 하나를 찾는다 · 못 찾거나 둘 이상 · 읽기 실패면 null(종전 이름).
const ghImageNameFor = async (u: URL, announcementId: string | null, contentType: string | null): Promise<string | null> => {
  const k = ghImageKey(u)
  if (!k) return null
  const base = Deno.env.get('SUPABASE_URL')
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!base || !key) return null
  try {
    const q = `${base}/rest/v1/gh_complex_images?select=tab_label,atch_file_dtl_sn&atch_file_sn=eq.${k.sn}`
      + (announcementId ? `&announcement_id=eq.${encodeURIComponent(announcementId)}` : '')
    const r = await fetch(q, { headers: { apikey: key, Authorization: `Bearer ${key}` } })
    if (!r.ok) return null
    const label = pickGhImageLabel(await r.json() as { tab_label: string | null; atch_file_dtl_sn: number | null }[], k.dtl)
    return label ? ghImageFileName(label, contentType) : null
  } catch {
    return null
  }
}
const reusedDrive = (hit: ReuseHit) => ({
  action: 'reused_existing',
  file_id: hit.file_id,
  web_view_link: hit.file_url,
  reused_file_url: hit.file_url,
  reused_from_announcement_id: hit.announcement_id,
  reused_from_extra_type: hit.extra_type,
})

// 상한을 넘으면 그 자리에서 멈춘다. 다 받아놓고 버리지 않는다.
// Content-length가 없는 응답이 있어서 헤더만으로는 못 막는다.
const readCapped = async (
  body: ReadableStream<Uint8Array>,
  cap: number,
): Promise<{ bytes: Uint8Array | null; read: number }> => {
  const reader = body.getReader()
  const chunks: Uint8Array[] = []
  let read = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    read += value.length
    if (read > cap) {
      await reader.cancel()
      return { bytes: null, read }
    }
    chunks.push(value)
  }
  const out = new Uint8Array(read)
  let off = 0
  for (const c of chunks) { out.set(c, off); off += c.length }
  return { bytes: out, read }
}

// ───────────────────────── Drive 자격증명 ─────────────────────────
//
// 🔴 최상위에서 읽지 않는다. 여기서 throw하면 업로드와 무관한 ① 경로까지
//   함께 죽는다. 필요한 순간에만 읽고, 없으면 그때 명시적으로 throw한다
//   (코딩원칙 16번 — 조용히 undefined가 되지 않게 한다).
//
// 시크릿은 두 곳 중 하나에 있다:
//   ⓐ Edge Function 환경변수 (GDRIVE_CLIENT_ID 등)
//   ⓑ DB Vault (vault.decrypted_secrets의 gdrive_client_id 등)
// ⓐ를 먼저 보고 없으면 ⓑ로 간다. 어느 쪽을 썼는지는 응답에 남기되
// **값은 어디에도 남기지 않는다.**
type DriveSecrets = {
  clientId: string
  clientSecret: string
  refreshToken: string
  source: 'env' | 'vault'
}
let cachedSecrets: DriveSecrets | null = null

const secretsFromVault = async (): Promise<Record<string, string>> => {
  const dbUrl = Deno.env.get('SUPABASE_DB_URL')
  if (!dbUrl) throw new Error('SUPABASE_DB_URL이 없어 Vault를 읽을 수 없다')
  // 동적 import — env 경로로 해결되면 이 의존성은 아예 로드되지 않는다.
  const { default: postgres } = await import('npm:postgres@3.4.4')
  const sql = postgres(dbUrl, { prepare: false, max: 1 })
  try {
    const rows = await sql`
      select name, decrypted_secret from vault.decrypted_secrets
      where name in ('gdrive_client_id','gdrive_client_secret','gdrive_refresh_token')
    `
    const out: Record<string, string> = {}
    for (const r of rows) out[r.name as string] = r.decrypted_secret as string
    return out
  } finally {
    await sql.end({ timeout: 5 })
  }
}

const getDriveSecrets = async (): Promise<DriveSecrets> => {
  if (cachedSecrets) return cachedSecrets
  const envId = Deno.env.get('GDRIVE_CLIENT_ID')
  const envSecret = Deno.env.get('GDRIVE_CLIENT_SECRET')
  const envRefresh = Deno.env.get('GDRIVE_REFRESH_TOKEN')
  if (envId && envSecret && envRefresh) {
    cachedSecrets = { clientId: envId, clientSecret: envSecret, refreshToken: envRefresh, source: 'env' }
    return cachedSecrets
  }
  const v = await secretsFromVault()
  const missing = ['gdrive_client_id', 'gdrive_client_secret', 'gdrive_refresh_token'].filter((k) => !v[k])
  if (missing.length) throw new Error(`Drive 시크릿 누락: ${missing.join(', ')}`)
  cachedSecrets = {
    clientId: v.gdrive_client_id,
    clientSecret: v.gdrive_client_secret,
    refreshToken: v.gdrive_refresh_token,
    source: 'vault',
  }
  return cachedSecrets
}

// 🔴 오류 문자열에 시크릿이 섞여 나가는 사고가 흔하다. 나가기 전에 지운다.
const redact = (text: string, s: DriveSecrets | null): string => {
  if (!s) return text
  let out = text
  for (const v of [s.refreshToken, s.clientSecret, s.clientId]) {
    if (v && v.length > 8) out = out.split(v).join('[REDACTED]')
  }
  return out
}

// ───────────────────────── Drive API ─────────────────────────

const driveFetch = async (
  url: string,
  init: RequestInit,
  token: string,
  secrets: DriveSecrets | null,
): Promise<Record<string, unknown>> => {
  const ac = new AbortController()
  const timer = setTimeout(() => ac.abort(), DRIVE_TIMEOUT_MS)
  try {
    const headers = new Headers(init.headers)
    headers.set('Authorization', `Bearer ${token}`)
    const res = await fetch(url, { ...init, headers, signal: ac.signal })
    const text = await res.text()
    if (!res.ok) {
      throw new Error(`Drive API ${res.status}: ${redact(text.slice(0, 500), secrets)}`)
    }
    return text ? JSON.parse(text) : {}
  } finally {
    clearTimeout(timer)
  }
}

// refresh token → access token. 액세스 토큰은 메모리에만 둔다.
const getAccessToken = async (s: DriveSecrets): Promise<string> => {
  const ac = new AbortController()
  const timer = setTimeout(() => ac.abort(), DRIVE_TIMEOUT_MS)
  try {
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: s.clientId,
        client_secret: s.clientSecret,
        refresh_token: s.refreshToken,
        grant_type: 'refresh_token',
      }),
      signal: ac.signal,
    })
    const text = await res.text()
    if (!res.ok) throw new Error(`토큰 발급 실패 ${res.status}: ${redact(text.slice(0, 300), s)}`)
    const body = JSON.parse(text)
    if (!body.access_token) throw new Error('토큰 응답에 access_token이 없다')
    return body.access_token as string
  } finally {
    clearTimeout(timer)
  }
}

// Drive 검색 질의의 문자열 리터럴 이스케이프.
const q = (v: string) => v.replace(/\\/g, '\\\\').replace(/'/g, "\\'")

// 🔴 Drive 파일·폴더 ID는 URL-safe 문자만 쓴다.
//   호출자가 준 ID는 질의문과 URL에 그대로 들어가므로 형식부터 본다 —
//   통과하지 못하면 Drive를 아예 부르지 않는다.
const DRIVE_ID_RE = /^[A-Za-z0-9_-]{10,200}$/

// 폴더도 createdTime을 함께 받는다.
// 🔴 폴더가 갈렸을 때 어느 쪽이 먼저인지를 **서버 시각으로** 알 수 있어야 한다.
//   추측으로 순서를 말하지 않기 위해서다.
const FOLDER_FIELDS = 'id,name,createdTime'

type Folder = { id: string; createdTime: string | null }

const findFolder = async (
  name: string,
  parent: string | null,
  token: string,
  s: DriveSecrets,
): Promise<Folder | null> => {
  const parts = [
    `name='${q(name)}'`,
    "mimeType='application/vnd.google-apps.folder'",
    'trashed=false',
  ]
  if (parent) parts.push(`'${q(parent)}' in parents`)
  const url = 'https://www.googleapis.com/drive/v3/files?' + new URLSearchParams({
    q: parts.join(' and '),
    fields: `files(${FOLDER_FIELDS})`,
    pageSize: '10',
  })
  const body = await driveFetch(url, { method: 'GET' }, token, s)
  const files = (body.files as Array<Record<string, unknown>> | undefined) ?? []
  if (!files.length) return null
  return { id: files[0].id as string, createdTime: (files[0].createdTime as string) ?? null }
}

const createFolder = async (
  name: string,
  parent: string | null,
  token: string,
  s: DriveSecrets,
): Promise<Folder> => {
  const metadata: Record<string, unknown> = {
    name,
    mimeType: 'application/vnd.google-apps.folder',
  }
  if (parent) metadata.parents = [parent]
  const body = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?fields=${FOLDER_FIELDS}`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(metadata) },
    token,
    s,
  )
  return { id: body.id as string, createdTime: (body.createdTime as string) ?? null }
}

// ⚠️ 찾기와 만들기 사이에 창이 있다(check-then-act). Drive에는 폴더 이름
//   유일성 제약이 없어서 같은 이름을 동시에 확보하려 하면 **둘 다 만들어진다.**
//   2026-09-10 김제하동 첫 수집에서 실제로 갈렸다(211ms 차, 둘 다 created=true).
// 🔴 그래서 업로드 경로는 folder_id를 받아 이 함수를 지나가지 않는다.
//   이 함수는 mode=ensure_folder에서 **한 번만** 부르는 것을 전제로 남는다.
const ensureFolder = async (
  name: string,
  parent: string | null,
  token: string,
  s: DriveSecrets,
): Promise<{ id: string; created: boolean; createdTime: string | null }> => {
  const found = await findFolder(name, parent, token, s)
  if (found) return { ...found, created: false }
  const made = await createFolder(name, parent, token, s)
  return { ...made, created: true }
}

const FILE_FIELDS = 'id,name,size,mimeType,md5Checksum,sha256Checksum,webViewLink,parents,createdTime'

const findFileInFolder = async (
  name: string,
  parent: string,
  token: string,
  s: DriveSecrets,
): Promise<Record<string, unknown> | null> => {
  const url = 'https://www.googleapis.com/drive/v3/files?' + new URLSearchParams({
    q: `name='${q(name)}' and '${q(parent)}' in parents and trashed=false`,
    fields: `files(${FILE_FIELDS})`,
    pageSize: '10',
  })
  const body = await driveFetch(url, { method: 'GET' }, token, s)
  const files = (body.files as Array<Record<string, unknown>> | undefined) ?? []
  return files.length ? files[0] : null
}

// multipart/related 본문을 손으로 만든다.
// FormData는 multipart/form-data를 만들어서 Drive가 받지 않는다.
const buildMultipart = (
  metadata: Record<string, unknown>,
  mimeType: string,
  bytes: Uint8Array,
  boundary: string,
): Uint8Array => {
  const enc = new TextEncoder()
  const head = enc.encode(
    `--${boundary}\r\n` +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(metadata) + '\r\n' +
    `--${boundary}\r\n` +
    `Content-Type: ${mimeType}\r\n\r\n`,
  )
  const tail = enc.encode(`\r\n--${boundary}--\r\n`)
  const out = new Uint8Array(head.length + bytes.length + tail.length)
  out.set(head, 0)
  out.set(bytes, head.length)
  out.set(tail, head.length + bytes.length)
  return out
}

const uploadFile = async (
  opts: {
    name: string
    parent: string
    mimeType: string
    bytes: Uint8Array
    replaceFileId: string | null
  },
  token: string,
  s: DriveSecrets,
): Promise<Record<string, unknown>> => {
  const boundary = `zipfit${crypto.randomUUID().replace(/-/g, '')}`
  // 🔴 metadata.mimeType에 Google 형식(application/vnd.google-apps.*)을 넣지
  //   않는 한 Drive는 변환하지 않는다. 원본 형식을 그대로 둔다.
  const metadata: Record<string, unknown> = { name: opts.name, mimeType: opts.mimeType }
  let url: string
  let method: string
  if (opts.replaceFileId) {
    // 새 파일을 만들지 않고 같은 파일의 내용을 바꾼다(파일 ID가 유지된다).
    url = `https://www.googleapis.com/upload/drive/v3/files/${opts.replaceFileId}?uploadType=multipart&fields=${FILE_FIELDS}`
    method = 'PATCH'
  } else {
    metadata.parents = [opts.parent]
    url = `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=${FILE_FIELDS}`
    method = 'POST'
  }
  const body = buildMultipart(metadata, opts.mimeType, opts.bytes, boundary)
  return await driveFetch(
    url,
    { method, headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body },
    token,
    s,
  )
}

// ───────────────────────── 큰 첨부 — resumable 업로드 ─────────────────────────
//
// 세션을 열고(POST/PATCH ?uploadType=resumable) → 청크를 PUT 한다.
// 중간 청크는 `bytes a-b/*`, 마지막은 `bytes a-b/<총량>`(스트림이 청크 경계에서 끝나면 `bytes */<총량>`).
// 🔴 원본 해시를 EF에서 계산하지 않는다 — CPU 2초 한도 안에 140MB SHA-256이 들어간다는 보장이 없다.
//   무결성은 Drive가 계산한 sha256Checksum·size로 보고, 중복은 업로드 **뒤에** 그 값으로 가린다.

const openResumable = async (
  opts: { name: string; parent: string; mimeType: string; total: number | null; replaceFileId: string | null },
  token: string,
  s: DriveSecrets,
): Promise<string> => {
  const metadata: Record<string, unknown> = { name: opts.name, mimeType: opts.mimeType }
  let url: string
  let method: string
  if (opts.replaceFileId) {
    url = `${DRIVE_UPLOAD_PREFIX}/${opts.replaceFileId}?uploadType=resumable&fields=${FILE_FIELDS}`
    method = 'PATCH'
  } else {
    metadata.parents = [opts.parent]
    url = `${DRIVE_UPLOAD_PREFIX}?uploadType=resumable&fields=${FILE_FIELDS}`
    method = 'POST'
  }
  const headers: Record<string, string> = {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json; charset=UTF-8',
    'X-Upload-Content-Type': opts.mimeType,
  }
  if (opts.total !== null) headers['X-Upload-Content-Length'] = String(opts.total)
  const ac = new AbortController()
  const timer = setTimeout(() => ac.abort(), DRIVE_TIMEOUT_MS)
  try {
    const res = await fetch(url, { method, headers, body: JSON.stringify(metadata), signal: ac.signal })
    const text = await res.text()
    if (!res.ok) throw new Error(`Drive 세션 열기 ${res.status}: ${redact(text.slice(0, 500), s)}`)
    const loc = res.headers.get('location')
    if (!loc || !loc.startsWith(DRIVE_UPLOAD_PREFIX)) throw new Error('Drive 세션 URI가 없거나 예상 밖이다')
    return loc
  } finally {
    clearTimeout(timer)
  }
}

// 청크 하나를 보낸다. 308이면 Drive가 받은 마지막 바이트 위치를, 200·201이면 파일 메타를 돌려준다.
const putChunk = async (
  session: string,
  chunk: Uint8Array,
  start: number,
  last: boolean,
  token: string,
  s: DriveSecrets,
  signal: AbortSignal,
): Promise<{ done: boolean; persistedEnd: number; file: Record<string, unknown> | null }> => {
  const total = last ? String(start + chunk.length) : '*'
  const range = chunk.length === 0
    ? `bytes */${total}`
    : `bytes ${start}-${start + chunk.length - 1}/${total}`
  const res = await fetch(session, {
    method: 'PUT',
    headers: { 'Authorization': `Bearer ${token}`, 'Content-Range': range },
    body: chunk,
    signal,
  })
  const text = await res.text()
  if (res.status === 308) {
    const r = res.headers.get('range')   // 'bytes=0-8388607'
    const m = r ? r.match(/bytes=0-(\d+)/) : null
    return { done: false, persistedEnd: m ? Number(m[1]) : -1, file: null }
  }
  if (res.status === 200 || res.status === 201) {
    return { done: true, persistedEnd: start + chunk.length - 1, file: text ? JSON.parse(text) : {} }
  }
  throw new Error(`Drive 청크 ${range} ${res.status}: ${redact(text.slice(0, 300), s)}`)
}

// 스트림을 청크로 잘라 흘려보낸다. 상한을 넘으면 그 자리에서 멈추고 세션을 버린다.
const streamResumable = async (
  body: ReadableStream<Uint8Array>,
  session: string,
  token: string,
  s: DriveSecrets,
  signal: AbortSignal,
): Promise<{ file: Record<string, unknown> | null; sent: number; chunks: number; exceeded: boolean; exec?: boolean }> => {
  const reader = body.getReader()
  const buf = new Uint8Array(RESUMABLE_CHUNK_BYTES)
  let fill = 0
  let sent = 0
  let chunks = 0
  // 🔵 2026-12-09(우편함 「코드·운영 — 12-09 일곱째 묶음」 3 · 다섯째 회신 ②) — 분할 업로드도 머리 검사: 첫 청크를 Drive 에 보내기 전에
  //   머리 2바이트가 MZ(실행 파일)면 받기를 끊고 exec 로 돌려준다(부른 쪽이 세션을 버리고 422 executable). 이름 거름(isExecName)은 앞에서 이미 건다.
  let headChecked = false
  // 중간 청크 — Drive가 전부 받았는지 308의 Range로 확인하고, 덜 받았으면 나머지를 다시 보낸다.
  const flush = async () => {
    let off = 0
    for (let attempt = 0; attempt < 3 && off < fill; attempt++) {
      const r = await putChunk(session, buf.subarray(off, fill), sent + off, false, token, s, signal)
      if (r.done) throw new Error('중간 청크에서 Drive가 업로드를 끝냈다')
      off = r.persistedEnd + 1 - sent
    }
    if (off !== fill) throw new Error(`Drive가 청크를 다 받지 않았다: ${sent + off}/${sent + fill}`)
    sent += fill
    fill = 0
    chunks++
  }
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (sent + fill + value.length > MAX_RESUMABLE_BYTES) {
      await reader.cancel()
      return { file: null, sent: sent + fill + value.length, chunks, exceeded: true }
    }
    let v = value
    while (v.length) {
      const n = Math.min(v.length, RESUMABLE_CHUNK_BYTES - fill)
      buf.set(v.subarray(0, n), fill)
      fill += n
      v = v.subarray(n)
      if (!headChecked && sent === 0 && fill >= 2) {
        headChecked = true
        if (isExecHead(buf.subarray(0, fill))) { await reader.cancel(); return { file: null, sent: 0, chunks, exceeded: false, exec: true } }
      }
      if (fill === RESUMABLE_CHUNK_BYTES) await flush()
    }
  }
  // 마지막 청크(0바이트일 수 있다 — 스트림이 청크 경계에서 끝난 경우).
  const r = await putChunk(session, buf.subarray(0, fill), sent, true, token, s, signal)
  if (!r.done) throw new Error('마지막 청크 뒤에도 Drive가 업로드를 끝내지 않았다')
  sent += fill
  chunks++
  return { file: r.file, sent, chunks, exceeded: false }
}

// 세션을 버린다(Drive 규약: 세션 URI에 DELETE → 499). 실패해도 무시한다 — 세션은 1주 뒤 스스로 만료된다.
const cancelResumable = async (session: string) => {
  try { const r = await fetch(session, { method: 'DELETE' }); await r.body?.cancel() } catch { /* 무시 */ }
}

const deleteDriveFile = async (id: string, token: string, s: DriveSecrets) => {
  await driveFetch(`https://www.googleapis.com/drive/v3/files/${id}`, { method: 'DELETE' }, token, s)
}

// ───────────────────────── 같은 이름 · 다른 내용 = [정정N] 이름 ─────────────────────────
// 🔵 2026-11-21(우편함 「코드·운영 — 첫 묶음」 A 3 · ⑧ 판례 「LH 조용한 고침 — 덮지 않고 [정정N]」) — on_dupe=revise(기본):
//   같은 이름 파일이 있고 내용(sha256 · 없으면 크기)이 다르면 덮지도 버리지도 않고 `[정정N] 원래이름`으로 올린다.
//   N = 1부터 비어 있는 첫 번호. 이미 있는 [정정k] 가운데 내용이 같은 것이 있으면 새로 올리지 않는다(skipped_identical · 그 파일).
//   on_dupe=skip 은 종전(conflict — 아무것도 바꾸지 않음) · on_dupe=replace 는 종전(기존 파일 덮음).
const REVISE_MAX = 20
const revisedName = (name: string, n: number): string => `[정정${n}] ${name}`.slice(0, 200)
const sameContent = (f: Record<string, unknown>, sha: string | null, size: number | null): boolean => {
  const fs = typeof f.sha256Checksum === 'string' ? (f.sha256Checksum as string).toLowerCase() : null
  if (fs && sha) return fs === sha.toLowerCase()
  return size !== null && f.size !== undefined && Number(f.size) === size
}
// 결과: { hit } = 같은 내용의 [정정k] 가 이미 있음 · { name } = 올릴 이름 · { full } = 번호가 다 참(REVISE_MAX)
const pickRevised = async (
  name: string, parent: string, sha: string | null, size: number | null, token: string, s: DriveSecrets,
): Promise<{ hit?: Record<string, unknown>; name?: string; full?: true }> => {
  for (let n = 1; n <= REVISE_MAX; n++) {
    const cand = revisedName(name, n)
    const f = await findFileInFolder(cand, parent, token, s)
    if (!f) return { name: cand }
    if (sameContent(f, sha, size)) return { hit: f }
  }
  return { full: true }
}
const renameDriveFile = async (id: string, name: string, token: string, s: DriveSecrets): Promise<Record<string, unknown>> =>
  await driveFetch(`https://www.googleapis.com/drive/v3/files/${id}?fields=${FILE_FIELDS}`,
    { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) }, token, s)

// ───────────────────────── Drive 안 zip 풀기(mode=unzip_drive) ─────────────────────────
// 🔵 2026-11-09(우편함 「코드·운영 — fetch-attachment unzip_drive 모드 · 리츠 0000061201 홍보물 5개 …」 1 · #924 회신 3 꼴 · 다운님 결정 길 A).
//   Drive 에 이미 있는 zip(이 앱이 올린 것 — drive.file 범위라 다른 앱·사람이 올린 파일은 404)을 LH 를 다시 부르지 않고 같은 폴더에 풀어 올린다.
//   ① 파일 끝 EOCD_TAIL_BYTES 만 Range 로 받아 중앙 디렉터리를 읽는다(zip.ts) — entry 가 없으면 목록만 돌려준다(올림 0).
//   ② entry=N 이면 그 항목의 압축 구간만 Range 로 받아 DecompressionStream('deflate-raw')(방식 8) 또는 그대로(방식 0)를
//      기존 resumable 업로더(streamResumable · 8MB 청크)로 흘린다 — 메모리는 청크 하나 + 스트림 버퍼(항목 크기와 무관).
//   거절(풀지 않음 · 422): 암호화 · zip64 · 방식 0·8 밖 · 원래 크기 > MAX_RESUMABLE_BYTES · 폴더 항목. 같은 이름 파일이 그 폴더에 있으면 올리지 않는다(skipped_existing).
//   무결성: 푼 바이트 수 = 중앙 디렉터리 원래 크기 · Drive sha256Checksum 을 content_sha256 로 돌려준다(CRC32 는 EF 에서 계산하지 않는다 — CPU 2초).
const driveMediaRange = async (
  fileId: string, start: number, end: number, token: string, s: DriveSecrets, signal: AbortSignal,
): Promise<Response> => {
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
    headers: { 'Authorization': `Bearer ${token}`, 'Range': `bytes=${start}-${end}` }, signal,
  })
  if (res.status !== 206 && res.status !== 200) {
    const t = await res.text()
    throw new Error(`Drive 받기 ${res.status} bytes=${start}-${end}: ${redact(t.slice(0, 300), s)}`)
  }
  return res
}
const driveMediaBytes = async (
  fileId: string, start: number, end: number, token: string, s: DriveSecrets, signal: AbortSignal,
): Promise<Uint8Array> => {
  const res = await driveMediaRange(fileId, start, end, token, s, signal)
  const b = new Uint8Array(await res.arrayBuffer())
  if (res.status === 200 && start > 0) throw new Error('Drive 가 Range 를 무시하고 전체를 돌려줬다')
  return b
}
const zipEntryView = (e: ZipEntry) => ({
  index: e.index, name: baseName(e.name), path: e.name, method: e.method, compressed: e.compressed, size: e.size,
  utf8_name: e.utf8, refusal: refusalOf(e, MAX_RESUMABLE_BYTES),
})

// ───────────────────────── 파일명·형식 ─────────────────────────

// 🔴 확장자를 먼저 본다. LH는 hwpx에도 application/octet-stream을 준다.
const EXT_MIME: Record<string, string> = {
  hwpx: 'application/vnd.hancom.hwpx',
  hwp: 'application/x-hwp',
  pdf: 'application/pdf',
  zip: 'application/zip',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  txt: 'text/plain',
}

const mimeFor = (filename: string, headerType: string | null): string => {
  const ext = filename.includes('.') ? filename.split('.').pop()!.toLowerCase() : ''
  if (ext && EXT_MIME[ext]) return EXT_MIME[ext]
  const clean = (headerType ?? '').split(';')[0].trim()
  // Google 형식이 섞여 들어오면 변환이 일어난다. 절대 그대로 쓰지 않는다.
  if (clean && !clean.startsWith('application/vnd.google-apps')) return clean
  return 'application/octet-stream'
}

// 🔴 LH는 Content-disposition에 UTF-8 바이트를 그대로 싣는다(RFC 5987 형식이 아니다).
//   HTTP 헤더는 latin-1로 읽히므로 "경남"이 "ê²½ë¨"이 되어 도착한다.
//   되돌릴 수 있을 때만 되돌린다 — UTF-8로 해석되지 않으면(EUC-KR 등) 그대로 둔다.
const repairLatin1Utf8 = (s: string): string => {
  let hasHigh = false
  for (const ch of s) {
    const c = ch.charCodeAt(0)
    if (c > 0xff) return s   // 이미 제대로 읽힌 문자열이다. 건드리지 않는다.
    if (c >= 0x80) hasHigh = true
  }
  if (!hasHigh) return s
  try {
    const bytes = Uint8Array.from([...s].map((c) => c.charCodeAt(0)))
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return s
  }
}

// Content-disposition에서 파일명을 뽑는다. filename*(RFC 5987)을 먼저 본다.
const filenameFromDisposition = (cd: string | null): string | null => {
  if (!cd) return null
  const star = cd.match(/filename\*\s*=\s*([^']*)'([^']*)'([^;]+)/i)
  if (star) {
    try { return decodeURIComponent(star[3].trim()) } catch { /* 아래로 */ }
  }
  const plain = cd.match(/filename\s*=\s*"?([^";]+)"?/i)
  if (!plain) return null
  const raw = plain[1].trim()
  let out = raw
  try {
    out = decodeURIComponent(raw) || raw
  } catch {
    out = raw
  }
  return repairLatin1Utf8(out)
}

// 파일명에 경로 구분자가 섞이면 Drive에서 이상해진다. 한 겹 정리한다.
const safeName = (name: string): string =>
  name.replace(/[\/\\]/g, '_').replace(/^\.+/, '').trim().slice(0, 200) || 'attachment'

// ───────────────────────── 큰 첨부 — 요청 처리 ─────────────────────────
//
// 종전 업로드 경로와 응답 모양을 맞춘다(uploaded · drive.{action,…}). 다른 점:
//   · 원본 sha256을 계산하지 않는다(위 주석) — `sha256`은 null, 비교는 Drive 값으로 한다
//   · 같은 이름이 있으면 **올린 뒤에** 가린다: 내용이 같으면 새 파일을 지우고 skipped_identical,
//     다르면 on_dupe=revise(기본 · 2026-11-21)는 새 파일 이름을 [정정N] 원래이름으로 바꿔 남기고(같은 내용의 [정정k] 가 있으면 새 것만 지움),
//     on_dupe=skip은 새 파일을 지우고 conflict(종전처럼 아무것도 바뀌지 않는다),
//     on_dupe=replace는 처음부터 기존 파일 ID에 PATCH 세션을 연다
//   · 재는 값: 걸린 시간(LH 수신+Drive 전송) · 청크 수 · 메모리(`Deno.memoryUsage`, 있으면)
const handleResumable = async (
  res: Response,
  base: Record<string, unknown>,
  declaredLen: number | null,
  p: { announcementId: string; folderId: string; nameOverride: string | null; onDupe: string; current: URL; reuseOn: boolean },
  started: number,
  ac: AbortController,
  timer: number,
): Promise<Response> => {
  const out: Record<string, unknown> = { ...base, limit_bytes: MAX_RESUMABLE_BYTES, transfer: 'resumable' }
  const finish = (extra: Record<string, unknown>, status = 200) => {
    clearTimeout(timer)
    let memory: unknown = null
    try { memory = (Deno as unknown as { memoryUsage?: () => unknown }).memoryUsage?.() ?? null } catch { memory = null }
    return json({ ...out, ...extra, memory, elapsed_ms: Date.now() - started }, status)
  }
  if (declaredLen !== null && Number.isFinite(declaredLen) && declaredLen > MAX_RESUMABLE_BYTES) {
    await res.body?.cancel()
    return finish({
      body_included: false, uploaded: false, reason: 'size_exceeded_declared',
      detail: `선언된 크기 ${declaredLen}B가 분할 상한 ${MAX_RESUMABLE_BYTES}B를 넘는다`, bytes: declaredLen,
    })
  }
  if (!res.body) return finish({ body_included: false, uploaded: false, reason: 'no_body' })

  const dispName = filenameFromDisposition(res.headers.get('content-disposition'))
  const filename = safeName(
    p.nameOverride ||
    dispName ||
    (await ghImageNameFor(p.current, p.announcementId, res.headers.get('content-type'))) ||
    p.current.pathname.split('/').pop() ||
    'attachment',
  )
  const mimeType = mimeFor(filename, res.headers.get('content-type'))
  let secrets: DriveSecrets | null = null
  let session: string | null = null
  try {
    secrets = await getDriveSecrets()
    const token = await getAccessToken(secrets)
    const existing = await findFileInFolder(filename, p.folderId, token, secrets)
    const replaceId = existing && p.onDupe === 'replace' ? existing.id as string : null
    session = await openResumable(
      { name: filename, parent: p.folderId, mimeType, total: declaredLen, replaceFileId: replaceId },
      token, secrets,
    )
    const t0 = Date.now()
    const r = await streamResumable(res.body, session, token, secrets, ac.signal)
    const transferMs = Date.now() - t0
    if (r.exec) {
      await cancelResumable(session)
      return finish({ ok: false, body_included: false, uploaded: false, reason: 'executable',
        detail: '실행 파일 머리(MZ)라 올리지 않는다(분할 업로드 · 첫 청크 전에 끊음)' }, 422)
    }
    if (r.exceeded) {
      await cancelResumable(session)
      return finish({
        body_included: false, uploaded: false, reason: 'size_exceeded_actual',
        detail: `실제 수신이 분할 상한 ${MAX_RESUMABLE_BYTES}B를 넘어 중단했다`, bytes_read_before_abort: r.sent,
      })
    }
    const uploaded = r.file as Record<string, unknown>
    const uploadedSize = uploaded.size === undefined ? null : Number(uploaded.size)
    let action = replaceId ? 'replaced' : 'uploaded'
    let comparedBy: string | null = null
    let file = uploaded
    if (existing && !replaceId) {
      const a = existing.sha256Checksum as string | undefined
      const b = uploaded.sha256Checksum as string | undefined
      let same: boolean
      if (a && b) {
        comparedBy = 'sha256Checksum'
        same = a.toLowerCase() === b.toLowerCase()
      } else {
        comparedBy = 'size'
        same = (existing.size === undefined ? null : Number(existing.size)) === uploadedSize
      }
      if (!same && p.onDupe === 'revise') {
        // 🔵 2026-11-21 — 다른 내용이면 방금 올린 파일을 [정정N] 이름으로 바꾼다(지우지 않는다). 같은 내용의 [정정k] 가 있으면 새 것만 지운다.
        const pr = await pickRevised(filename, p.folderId, (uploaded.sha256Checksum as string | undefined) ?? null, uploadedSize, token, secrets)
        if (pr.name) {
          file = await renameDriveFile(uploaded.id as string, pr.name, token, secrets)
          action = 'uploaded_revised'
        } else {
          await deleteDriveFile(uploaded.id as string, token, secrets)
          action = pr.hit ? 'skipped_identical' : 'conflict'
          file = pr.hit ?? existing
        }
      } else {
        // 🔴 방금 올린 것을 지운다 — 같은 이름 두 벌을 폴더에 남기지 않는다.
        await deleteDriveFile(uploaded.id as string, token, secrets)
        action = same ? 'skipped_identical' : 'conflict'
        file = existing
      }
    }
    // 🔵 2026-11-03(「잘림·HTML 거름」 1) — 분할 경로는 선언 크기와 보낸 바이트가 다르면 잘린 것이다 — 방금 올린(또는 덮은) 파일을 남기지 않는다.
    //   새로 올린 것만 지운다(replace 는 기존 파일 id 에 덮었으므로 지우지 않고 오류만 — 그 경우 Drive 가 선언 크기와 다른 끝을 거부하는 것이 보통).
    if (declaredLen !== null && Number.isFinite(declaredLen) && declaredLen !== r.sent) {
      if ((action === 'uploaded' || action === 'uploaded_revised') && uploaded.id) await deleteDriveFile(uploaded.id as string, token, secrets)   // 같은 이름 갈래에서 이미 지웠으면 다시 안 지움
      return finish({ ok: false, uploaded: false, body_included: false, reason: 'truncated', bytes: r.sent,
        detail: `보낸 ${r.sent}B ≠ Content-Length ${declaredLen}B — 받기가 중간에 끊겼다(${action === 'uploaded' ? '방금 올린 파일 지움' : '기존 파일은 그대로 둠'} · 다시 부를 것)` }, 502)
    }
    // 🔵 2026-11-03 — 같은 내용 재사용(findReusable). 분할 경로는 원본 해시를 미리 못 내므로 **올린 뒤** Drive 가 계산한 sha256 으로 찾고,
    //   이미 같은 내용의 extras 행이 있으면 방금 올린 새 파일만 지우고 그 file_url 을 돌려준다(기존 파일은 건드리지 않는다).
    const contentSha = typeof uploaded.sha256Checksum === 'string' ? (uploaded.sha256Checksum as string).toLowerCase() : null
    if (action === 'uploaded' && p.reuseOn && contentSha) {
      const rr = await findReusable(contentSha)
      if (rr.hit) {
        await deleteDriveFile(uploaded.id as string, token, secrets)
        return finish({
          bytes: r.sent, sha256: null, content_sha256: contentSha, uploaded: false, body_included: false,
          reason: 'uploaded_via_drive', transfer_ms: transferMs, chunks: r.chunks, chunk_bytes: RESUMABLE_CHUNK_BYTES,
          reuse: { checked: true, hit: true, error: null, after_upload: true },
          drive: { ...reusedDrive(rr.hit), secret_source: secrets.source, folder_source: 'param', notice_folder_id: p.folderId, uploaded_then_deleted: uploaded.id ?? null },
        })
      }
      out.reuse = { checked: rr.error === null, hit: false, error: rr.error, after_upload: true }
    }
    return finish({
      content_sha256: contentSha,
      bytes: r.sent,
      sha256: null,
      uploaded: action === 'uploaded' || action === 'replaced' || action === 'uploaded_revised',
      body_included: false,
      reason: 'uploaded_via_drive',
      transfer_ms: transferMs,
      chunks: r.chunks,
      chunk_bytes: RESUMABLE_CHUNK_BYTES,
      drive: {
        action,
        secret_source: secrets.source,
        folder_source: 'param',
        notice_folder_id: p.folderId,
        file_id: file.id ?? null,
        file_name: file.name ?? null,
        file_size: file.size === undefined ? null : Number(file.size),
        file_mime_type: file.mimeType ?? null,
        file_sha256: file.sha256Checksum ?? null,
        file_md5: file.md5Checksum ?? null,
        web_view_link: file.webViewLink ?? null,
        requested_mime_type: mimeType,
        // 보낸 바이트 수와 Drive가 받은 크기. 원본 해시가 없으니 이것과 선언 크기가 무결성의 근거다.
        size_match: uploadedSize === null ? null : uploadedSize === r.sent,
        declared_match: declaredLen === null ? null : declaredLen === r.sent,
        uploaded_sha256: uploaded.sha256Checksum ?? null,
        mime_preserved: file.mimeType === mimeType,
        duplicate_compared_by: comparedBy,
      },
    })
  } catch (e) {
    if (session) await cancelResumable(session)
    return finish({
      ok: false, uploaded: false,
      drive_error: redact(String(e instanceof Error ? e.message : e), secrets),
    }, 502)
  }
}

// ───────────────────────── 지방공사 호스트 관측(mode=host_probe) ─────────────────────────
// 🔵 2026-10-13(우편함 「코드 — 국면 B′ ③ 지방공사」 2) — MYHOME 공고 url 의 지방공사 호스트가 이 함수의 실행 지역에서
//   상세·첨부 받기가 되는지 **읽기만** 한다. 본문·파일 바이트는 돌려주지 않는다(상태·형식·머리 8바이트·링크 꼴 수만).
// 🔴 범위 장치: 호스트는 PROBE_HOSTS 상수뿐이다(호출자가 준 URL 이라도 이 밖이면 400) · 리다이렉트도 이 안에서만 따라간다 ·
//   첨부 시험은 상세 안 **같은 호스트** 링크 하나뿐. ALLOWED(받기 허용목록)와 따로다 — 여기 있다고 받기가 열리지 않는다.
// 🔴 이 모드는 서울 지역에서 돈다(본체 맨 앞 넘기기) — 「서울에서 열리나」를 재는 자리라서다. UA·경유는 바꾸지 않는다.
// 호스트 목록 = 2026-10-13 MYHOME `announcements.url` 의 LH 밖 호스트 전수(17) + 2026-10-22 광주 — `_shared/board-hosts.ts` 표의 probe.
const PROBE_HOSTS = probeHosts()
const PROBE_TIMEOUT_MS = 20_000
const PROBE_MAX_HTML = 3_000_000

const probeFetch = async (start: URL, init: RequestInit = {}): Promise<{ res: Response; finalUrl: URL; hops: string[] } | string> => {
  let cur = start
  const hops: string[] = []
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    let res: Response
    try {
      res = await targetFetch(cur, { ...init, redirect: 'manual', signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) })
    } catch (e) {
      return `network:${e instanceof Error ? e.name : 'Error'}`
    }
    const loc = res.headers.get('location')
    if (res.status >= 300 && res.status < 400 && loc) {
      await res.body?.cancel()
      let next: URL
      try { next = new URL(loc, cur) } catch { return `리다이렉트 주소를 읽지 못함: ${loc.slice(0, 120)}` }
      if (!PROBE_HOSTS.has(next.hostname)) return `관측 밖 호스트로 리다이렉트: ${next.hostname}`
      hops.push(`${res.status} → ${next.toString().slice(0, 160)}`)
      cur = next
      continue
    }
    return { res, finalUrl: cur, hops }
  }
  return `리다이렉트 ${MAX_REDIRECTS}회 초과`
}

// 🔵 2026-12-09(우편함 「코드·운영 — 12-09 다섯째 묶음」 1) — 길을 부르기 전에 그 호스트 robots.txt 를 읽는다(한 번 · 같은 실행 안 캐시).
//   막힌 길(상세 · 첨부)은 부르지 않는다 · 읽지 못하면(연결 실패 · 5xx · 리다이렉트 밖) 「미측정」 → 길 요청 0(안전 쪽).
//   판정 칸 robots('허용' · '막힘' · '미측정')은 응답에 싣고 host_probe_tick 이 host_probe_log.robots 에 적는다.
const robotsCache = new Map<string, { rules: ReturnType<typeof robotsRulesFrom>; at: number; note: string }>()
const ROBOTS_TTL_MS = 6 * 3600_000
const robotsFor = async (origin: URL) => {
  const hit = robotsCache.get(origin.host)
  if (hit && Date.now() - hit.at < ROBOTS_TTL_MS) return hit
  let rules: ReturnType<typeof robotsRulesFrom> = null
  let note = ''
  const r = await probeFetch(new URL('/robots.txt', origin))
  if (typeof r === 'string') note = r
  else {
    const ct = r.res.headers.get('content-type')
    const { bytes } = r.res.body ? await readCapped(r.res.body, 500_000) : { bytes: new Uint8Array() }
    rules = robotsRulesFrom(r.res.status, ct, bytes ? new TextDecoder('utf-8').decode(bytes) : '')
    note = `robots.txt ${r.res.status}${rules && rules.length === 0 ? ' · 규칙 0' : ''}`
  }
  const v = { rules, at: Date.now(), note }
  robotsCache.set(origin.host, v)
  return v
}
const robotsVerdict = (rules: ReturnType<typeof robotsRulesFrom>, u: URL): RobotsVerdict =>
  rules === null ? '미측정' : robotsAllows(rules, u.pathname + u.search) ? '허용' : '막힘'

const hostProbe = async (target: string | null) => {
  let u: URL
  try { u = new URL(target ?? '') } catch { return { status: 400, body: { ok: false, error: 'url 이 없거나 읽지 못함' } } }
  if (!['https:', 'http:'].includes(u.protocol) || !PROBE_HOSTS.has(u.hostname)) {
    return { status: 400, body: { ok: false, error: `관측 밖 호스트: ${u.hostname}` } }
  }
  if (ROBOTS_DISALLOWED(u)) {
    const g = await lhFileGate(u, 'probe')
    if (!g.allow) return { status: lhGateStatus(g), body: LH_GATE_BODY(u, g) }
  }
  const region = Deno.env.get('SB_REGION') ?? '(없음)'
  const t0 = Date.now()
  const rb = await robotsFor(u)
  const robots = robotsVerdict(rb.rules, u)
  // 추가 인증서를 쓰는 호스트면 그 클라이언트 상태('ok' · 'unsupported' · 'error: …') — 아니면 null(종전 응답과 같은 자리 하나 더).
  const caClient = () => extraCaOf(u.hostname) ? (caClientState.get(u.hostname) ?? 'unused') : null
  if (robots !== '허용') {
    return { status: 200, body: { ok: true, host: u.hostname, region, ca_client: caClient(), robots, robots_note: rb.note, detail: { skipped: `robots ${robots} — 길 요청 0`, elapsed_ms: Date.now() - t0 } } }
  }
  const d = await probeFetch(u)
  if (typeof d === 'string') return { status: 200, body: { ok: true, host: u.hostname, region, ca_client: caClient(), robots, detail: { error: d, elapsed_ms: Date.now() - t0 } } }
  const ct = d.res.headers.get('content-type')
  const { bytes } = d.res.body ? await readCapped(d.res.body, PROBE_MAX_HTML) : { bytes: new Uint8Array() }
  const charset = /euc-kr|ks_c_5601/i.test(ct ?? '') ? 'euc-kr' : 'utf-8'
  const html = bytes ? new TextDecoder(charset).decode(bytes) : ''
  const title = (html.match(/<title[^>]*>([^<]*)</i)?.[1] ?? '').trim().slice(0, 120)
  // 🔵 2026-12-09 다섯째 2 — 받기 꼴 링크 중 원문 파일 꼴(hwp · hwpx · pdf · zip 이름이 링크나 바로 앞에 있는 것)만 고른다 ·
  //   실행 파일(exe · msi · dmg …) 이름은 받기 전에 거른다(probe-pick.ts). 종전은 「download」 꼴 첫 링크였다(세종 TeamViewerQS.exe).
  const pick = pickDocLinks(html)
  const urlLinks: URL[] = []
  for (const l of pick.picked) {
    try { const x = new URL(l.href, d.finalUrl); if (x.hostname === d.finalUrl.hostname) urlLinks.push(x) } catch { /* 버린다 */ }
  }
  const detail = {
    status: d.res.status, final_url: d.finalUrl.toString().slice(0, 200), redirect_hops: d.hops, content_type: ct,
    bytes: bytes ? bytes.length : null, title, login_hint: /로그인|login/i.test(title) || /login/i.test(d.finalUrl.pathname),
    elapsed_ms: Date.now() - t0,
  }
  let file: Record<string, unknown> | null = null
  const fileUrl = urlLinks.find(x => robotsVerdict(rb.rules, x) === '허용') ?? null
  if (urlLinks.length && !fileUrl) file = { url: urlLinks[0].toString().slice(0, 200), skipped: 'robots 막힘 — 첨부 요청 0' }
  if (fileUrl) {
    const f = await probeFetch(fileUrl)
    if (typeof f === 'string') file = { url: fileUrl.toString().slice(0, 200), error: f }
    else {
      let head = new Uint8Array()
      if (f.res.body) {
        const r = f.res.body.getReader()
        const { value } = await r.read()
        head = (value ?? new Uint8Array()).subarray(0, 8)
        await r.cancel()
      }
      const cdName = filenameFromDisposition(f.res.headers.get('content-disposition'))
      const exec = isExecHead(head) || isExecName(cdName)
      file = {
        url: fileUrl.toString().slice(0, 200), status: f.res.status, content_type: f.res.headers.get('content-type'),
        content_disposition: f.res.headers.get('content-disposition') !== null,
        // 실행 파일이면 머리도 싣지 않는다(첫 조각만 읽고 끊었다 — 저장 0).
        head_hex: exec ? null : Array.from(head).map(b => b.toString(16).padStart(2, '0')).join(''),
        ...(exec ? { exec_blocked: true } : {}),
      }
    }
  }
  return {
    status: 200,
    body: { ok: true, host: u.hostname, region, ca_client: caClient(), robots, detail,
      links: { url_same_host: urlLinks.length, script: pick.script, exec_skipped: pick.exec_skipped, other_skipped: pick.other_skipped, sample: urlLinks.slice(0, 3).map(x => x.toString().slice(0, 200)) }, file },
  }
}

// ───────────────────────── 본체 ─────────────────────────

const handleRequest = async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type,x-cron-secret',
      },
    })
  }

  if (!matchCronSecret(req)) return json({ ok: false, error: 'unauthorized' }, 401)

  const reqUrl = new URL(req.url)
  const target = reqUrl.searchParams.get('url')

  // 🔴 서울 지역 전용 호스트(SEOUL_ONLY) — 다른 지역에서 불리면 같은 요청을 `x-region: ap-northeast-2`로 자신에게 한 번 넘긴다
  //   (2026-10-12 · 루틴·DB가 지역 머리를 몰라도 받게). 넘긴 요청에는 x-zf-region-hop 을 달아 두 번 넘기지 않는다 —
  //   넘겨받은 쪽도 서울이 아니면 아래 허용목록 검사(rejectReason)가 사유를 돌려준다.
  if (target && mode_of(reqUrl) !== 'selftest' && req.headers.get('x-zf-region-hop') !== '1') {
    let host: string | null = null
    try { host = new URL(target).hostname } catch { /* 아래 검사가 사유를 돌려준다 */ }
    const base = Deno.env.get('SUPABASE_URL')
    const seoulWanted = host && (SEOUL_ONLY.has(host) || (mode_of(reqUrl) === 'host_probe' && PROBE_HOSTS.has(host)))
    if (host && seoulWanted && Deno.env.get('SB_REGION') !== SEOUL_REGION && base) {
      const headers = new Headers({ 'x-cron-secret': req.headers.get('x-cron-secret') ?? '', 'x-region': SEOUL_REGION, 'x-zf-region-hop': '1' })
      const ct = req.headers.get('content-type')
      if (ct) headers.set('content-type', ct)
      const body = req.method === 'GET' || req.method === 'HEAD' ? undefined : await req.arrayBuffer()
      const res = await fetch(`${base}/functions/v1/fetch-attachment${reqUrl.search}`, { method: req.method, headers, body })
      return new Response(res.body, {
        status: res.status,
        headers: { 'Content-Type': res.headers.get('content-type') ?? 'application/json', 'x-zf-region-hop': `${Deno.env.get('SB_REGION') ?? '?'}->${res.headers.get('x-sb-edge-region') ?? '?'}` },
      })
    }
  }
  // meta=1 이면 본문(base64)을 빼고 메타데이터만 돌려준다.
  const metaOnly = reqUrl.searchParams.get('meta') === '1'
  const mode = reqUrl.searchParams.get('mode') ?? 'fetch'
  const announcementId = reqUrl.searchParams.get('announcement_id')
  const nameOverride = reqUrl.searchParams.get('filename')
  // 같은 이름이 이미 있고 내용이 다를 때만 의미가 있다. 기본은 건드리지 않는 것.
  // 🔵 2026-11-21 — 기본 revise(다른 내용 = [정정N] 이름으로 올림 · 위 pickRevised). skip = 종전 conflict · replace = 덮음.
  const onDupe = reqUrl.searchParams.get('on_dupe') ?? 'revise'
  // 🔵 2026-11-03 — 같은 내용 파일 재사용(위 findReusable). 기본 켬 · `reuse=off` 면 종전대로 늘 올린다.
  const reuseOn = reqUrl.searchParams.get('reuse') !== 'off'
  // 🔴 미리 확보해 둔 공고 폴더의 ID. 오면 폴더를 찾지도 만들지도 않는다.
  const folderIdParam = reqUrl.searchParams.get('folder_id')
  // 🔴 큰 첨부 분할 업로드. 이 값이 없으면 아래 종전 경로가 한 줄도 달라지지 않는다.
  const largeParam = reqUrl.searchParams.get('large')
  const robotsStrict = reqUrl.searchParams.get('robots_strict') === '1'

  // 시크릿이 어디에 있는지만 확인한다. 값은 돌려주지 않는다.
  if (mode === 'selftest') {
    const envPresent = {
      GDRIVE_CLIENT_ID: !!Deno.env.get('GDRIVE_CLIENT_ID'),
      GDRIVE_CLIENT_SECRET: !!Deno.env.get('GDRIVE_CLIENT_SECRET'),
      GDRIVE_REFRESH_TOKEN: !!Deno.env.get('GDRIVE_REFRESH_TOKEN'),
      GDRIVE_ROOT_FOLDER_ID: !!Deno.env.get('GDRIVE_ROOT_FOLDER_ID'),
      SUPABASE_DB_URL: !!Deno.env.get('SUPABASE_DB_URL'),
    }
    let secretSource: string | null = null
    let secretError: string | null = null
    try {
      secretSource = (await getDriveSecrets()).source
    } catch (e) {
      secretError = redact(String(e instanceof Error ? e.message : e), cachedSecrets)
    }
    return json({ ok: !secretError, env_present: envPresent, secret_source: secretSource, error: secretError })
  }

  if (mode === 'host_probe') {
    const r = await hostProbe(target)
    return json(r.body, r.status)
  }

  // 🔴 공고 폴더만 확보하고 끝낸다 — 첨부를 받지 않는다.
  //   업로드를 여러 건 쏘기 **전에 한 번** 부르는 것이 이 모드의 용도다.
  //   폴더 생성이 한 곳에서만 일어나야 갈리지 않는다.
  if (mode === 'ensure_folder') {
    if (!announcementId) {
      return json({ ok: false, error: 'mode=ensure_folder에는 announcement_id가 필요하다' }, 400)
    }
    const startedAt = Date.now()
    let secrets: DriveSecrets | null = null
    try {
      secrets = await getDriveSecrets()
      const token = await getAccessToken(secrets)
      // 루트는 환경변수로 고정돼 있으면 그것을 쓴다.
      // root_folder_name이 null인 것이 곧 「이름찾기 분기를 타지 않았다」는 증거다.
      const rootEnv = Deno.env.get('GDRIVE_ROOT_FOLDER_ID')
      const root = rootEnv
        ? { id: rootEnv, created: false, createdTime: null }
        : await ensureFolder(DRIVE_ROOT_NAME, null, token, secrets)
      const noticeName = `[임시] ${announcementId}`
      const notice = await ensureFolder(noticeName, root.id, token, secrets)
      return json({
        ok: true,
        mode: 'ensure_folder',
        secret_source: secrets.source,
        root_folder_id: root.id,
        root_folder_created: root.created,
        root_folder_name: rootEnv ? null : DRIVE_ROOT_NAME,
        notice_folder_id: notice.id,
        notice_folder_name: noticeName,
        notice_folder_created: notice.created,
        // 🔴 Drive 서버 시각. 폴더가 갈렸는지 판정할 때 이것으로 순서를 본다.
        notice_folder_created_time: notice.createdTime,
        elapsed_ms: Date.now() - startedAt,
      })
    } catch (e) {
      return json({
        ok: false,
        mode: 'ensure_folder',
        error: redact(String(e instanceof Error ? e.message : e), secrets),
        elapsed_ms: Date.now() - startedAt,
      }, 502)
    }
  }

  // 🔵 2026-11-11(우편함 「코드·운영 — ㎡당 나군 식(6공고) · … Drive 사본 sha 고르기」 5) — 폴더 안 파일 목록 + Drive 가 계산한 sha256·md5(읽기만).
  //    Drive 커넥터의 목록은 체크섬을 주지 않아 「같은 바이트 사본」을 못 가린다 — scripts/drive-dup-candidates.py 가 이 모드를 net.http_post 로 부른다.
  //    folder_id 필수 · 휴지통 밖 · 하위 폴더는 항목으로만(내려가지 않는다) · 쓰기 0.
  if (mode === 'list_folder') {
    if (!folderIdParam) return json({ ok: false, error: 'mode=list_folder에는 folder_id가 필요하다' }, 400)
    const startedAt = Date.now()
    let secrets: DriveSecrets | null = null
    try {
      secrets = await getDriveSecrets()
      const token = await getAccessToken(secrets)
      const files: Array<Record<string, unknown>> = []
      let pageToken: string | undefined
      for (let i = 0; i < 20; i++) {
        const params = new URLSearchParams({
          q: `'${q(folderIdParam)}' in parents and trashed=false`,
          fields: 'nextPageToken,files(id,name,size,mimeType,md5Checksum,sha256Checksum,createdTime)',
          pageSize: '1000',
        })
        if (pageToken) params.set('pageToken', pageToken)
        const body = await driveFetch('https://www.googleapis.com/drive/v3/files?' + params, { method: 'GET' }, token, secrets)
        files.push(...((body.files as Array<Record<string, unknown>> | undefined) ?? []))
        pageToken = body.nextPageToken as string | undefined
        if (!pageToken) break
      }
      // 🔵 2026-12-08(우편함 「코드·운영 — 12-08 여덟째」 ⑧) — 이 목록은 OAuth 범위 drive.file 안이다: 이 앱이 만든(올린) 파일만 보인다 ·
      //    다운님이 Drive 화면에서 손으로 올린 파일은 0으로 나온다(맹점 — 다섯째 ⑤ 0장). 범위는 넓히지 않는다 — 응답에 그 사실을 함께 싣는다.
      return json({ ok: true, mode: 'list_folder', folder_id: folderIdParam, count: files.length, truncated: !!pageToken, files, scope: 'drive.file', scope_note: '앱이 만든 파일만 — 손으로 올린 파일은 목록에 없다', elapsed_ms: Date.now() - startedAt })
    } catch (e) {
      return json({ ok: false, mode: 'list_folder', error: redact(String(e instanceof Error ? e.message : e), secrets), elapsed_ms: Date.now() - startedAt }, 502)
    }
  }

  // 🔵 2026-11-09 — Drive 안 zip 풀기(위 「Drive 안 zip 풀기」 주석). file_id = zip · folder_id = 올릴 폴더(entry 가 있을 때) · entry = 항목 번호(없으면 목록만).
  if (mode === 'unzip_drive') {
    const startedAt = Date.now()
    const fileId = reqUrl.searchParams.get('file_id') ?? ''
    const entryParam = reqUrl.searchParams.get('entry')
    if (!DRIVE_ID_RE.test(fileId)) return json({ ok: false, mode, error: 'file_id 가 Drive 파일 ID 꼴이 아니다' }, 400)
    if (entryParam !== null && !/^\d{1,4}$/.test(entryParam)) return json({ ok: false, mode, error: 'entry 는 0 이상 정수' }, 400)
    if (entryParam !== null && !(folderIdParam && DRIVE_ID_RE.test(folderIdParam))) {
      return json({ ok: false, mode, error: 'entry 로 올리려면 folder_id(Drive 폴더 ID)가 필요하다' }, 400)
    }
    const ac = new AbortController()
    const timer = setTimeout(() => ac.abort(), RESUMABLE_TIMEOUT_MS)
    let secrets: DriveSecrets | null = null
    let session: string | null = null
    const memoryNow = () => { try { return (Deno as unknown as { memoryUsage?: () => unknown }).memoryUsage?.() ?? null } catch { return null } }
    try {
      secrets = await getDriveSecrets()
      const token = await getAccessToken(secrets)
      const meta = await driveFetch(`https://www.googleapis.com/drive/v3/files/${fileId}?fields=id,name,size,mimeType,parents`, { method: 'GET' }, token, secrets)
      const size = Number(meta.size)
      if (!Number.isFinite(size) || size < 22) return json({ ok: false, mode, error: `zip 크기를 읽지 못했다(${meta.size})` }, 422)
      const tailStart = Math.max(0, size - EOCD_TAIL_BYTES)
      const tail = await driveMediaBytes(fileId, tailStart, size - 1, token, secrets, ac.signal)
      const eocd = findEocd(tail)
      if (eocd.zip64) return json({ ok: false, mode, reason: 'refused', refusal: 'zip64 — 끝 레코드가 zip64 확장(지원 밖)' }, 422)
      const cd = eocd.cdOffset >= tailStart
        ? tail.subarray(eocd.cdOffset - tailStart, eocd.cdOffset - tailStart + eocd.cdSize)
        : await driveMediaBytes(fileId, eocd.cdOffset, eocd.cdOffset + eocd.cdSize - 1, token, secrets, ac.signal)
      const entries = parseCentralDirectory(cd, eocd.count)
      const zipInfo = { file_id: fileId, name: meta.name ?? null, size, parents: meta.parents ?? null, entries: entries.length }
      if (entryParam === null) {
        return json({ ok: true, mode, zip: zipInfo, entries: entries.map(zipEntryView), elapsed_ms: Date.now() - startedAt, memory: memoryNow() })
      }
      const e = entries[Number(entryParam)]
      if (!e) return json({ ok: false, mode, zip: zipInfo, error: `entry ${entryParam} 없음(항목 ${entries.length})` }, 400)
      const refusal = refusalOf(e, MAX_RESUMABLE_BYTES)
      if (refusal) return json({ ok: false, mode, zip: zipInfo, entry: zipEntryView(e), reason: 'refused', refusal }, 422)
      const name = baseName(e.name)
      const folderId = folderIdParam as string
      const existing = await findFileInFolder(name, folderId, token, secrets)
      if (existing) {
        return json({ ok: true, mode, zip: zipInfo, entry: zipEntryView(e), uploaded: false, reason: 'skipped_existing',
          content_sha256: typeof existing.sha256Checksum === 'string' ? (existing.sha256Checksum as string).toLowerCase() : null,
          drive: { action: 'skipped_existing', file_id: existing.id ?? null, file_name: existing.name ?? null,
            file_size: existing.size === undefined ? null : Number(existing.size), web_view_link: existing.webViewLink ?? null },
          elapsed_ms: Date.now() - startedAt })
      }
      const lh = await driveMediaBytes(fileId, e.localHeaderOffset, e.localHeaderOffset + 29, token, secrets, ac.signal)
      const dataStart = dataOffsetFromLocalHeader(lh, e.localHeaderOffset)
      const t0 = Date.now()
      const mimeType = mimeFor(name, null)
      session = await openResumable({ name, parent: folderId, mimeType, total: e.size, replaceFileId: null }, token, secrets)
      let body: ReadableStream<Uint8Array>
      if (e.compressed === 0) {
        body = new Blob([]).stream()
      } else {
        const res = await driveMediaRange(fileId, dataStart, dataStart + e.compressed - 1, token, secrets, ac.signal)
        if (!res.body) throw new Error('Drive 받기 응답에 본문이 없다')
        body = e.method === 8 ? res.body.pipeThrough(new DecompressionStream('deflate-raw')) : res.body
      }
      const r = await streamResumable(body, session, token, secrets, ac.signal)
      const transferMs = Date.now() - t0
      if (r.exec) {
        await cancelResumable(session)
        return json({ ok: false, mode, zip: zipInfo, entry: zipEntryView(e), uploaded: false, reason: 'executable',
          detail: '실행 파일 머리(MZ)라 올리지 않는다(zip 항목)', transfer_ms: transferMs, memory: memoryNow() }, 422)
      }
      const uploaded = (r.file ?? {}) as Record<string, unknown>
      if (r.exceeded || r.sent !== e.size) {
        if (!r.exceeded && uploaded.id) await deleteDriveFile(uploaded.id as string, token, secrets)
        else await cancelResumable(session)
        return json({ ok: false, mode, zip: zipInfo, entry: zipEntryView(e), uploaded: false, reason: 'size_mismatch',
          detail: `푼 바이트 ${r.sent}B ≠ 원래 크기 ${e.size}B(올린 파일 지움)`, transfer_ms: transferMs, memory: memoryNow() }, 502)
      }
      const contentSha = typeof uploaded.sha256Checksum === 'string' ? (uploaded.sha256Checksum as string).toLowerCase() : null
      let reuse: Record<string, unknown> | null = null
      if (reuseOn && contentSha) {
        const rr = await findReusable(contentSha)
        if (rr.hit) {
          await deleteDriveFile(uploaded.id as string, token, secrets)
          return json({ ok: true, mode, zip: zipInfo, entry: zipEntryView(e), uploaded: false, reason: 'reused_existing', content_sha256: contentSha,
            bytes: r.sent, transfer_ms: transferMs, chunks: r.chunks, memory: memoryNow(),
            drive: { ...reusedDrive(rr.hit), uploaded_then_deleted: uploaded.id ?? null, notice_folder_id: folderId },
            elapsed_ms: Date.now() - startedAt })
        }
        reuse = { checked: rr.error === null, hit: false, error: rr.error }
      }
      return json({
        ok: true, mode, zip: zipInfo, entry: zipEntryView(e), uploaded: true, reason: 'unzipped_via_drive',
        bytes: r.sent, content_sha256: contentSha, transfer_ms: transferMs, chunks: r.chunks, chunk_bytes: RESUMABLE_CHUNK_BYTES,
        memory: memoryNow(), reuse,
        drive: { action: 'uploaded', notice_folder_id: folderId, file_id: uploaded.id ?? null, file_name: uploaded.name ?? null,
          file_size: uploaded.size === undefined ? null : Number(uploaded.size), file_mime_type: uploaded.mimeType ?? null,
          file_sha256: uploaded.sha256Checksum ?? null, web_view_link: uploaded.webViewLink ?? null,
          size_match: uploaded.size === undefined ? null : Number(uploaded.size) === e.size },
        elapsed_ms: Date.now() - startedAt,
      })
    } catch (err) {
      if (session) await cancelResumable(session)
      return json({ ok: false, mode, error: redact(String(err instanceof Error ? err.message : err), secrets), elapsed_ms: Date.now() - startedAt, memory: memoryNow() }, 502)
    } finally {
      clearTimeout(timer)
    }
  }

  const wantUpload = mode === 'upload'
  if (wantUpload && !announcementId) {
    return json({ ok: false, error: 'mode=upload에는 announcement_id가 필요하다' }, 400)
  }
  if (wantUpload && !['skip', 'replace', 'revise'].includes(onDupe)) {
    return json({ ok: false, error: `on_dupe는 revise · skip · replace 중 하나다: ${onDupe}` }, 400)
  }
  // 형식 검사는 Drive를 부르기 전에 한다. 이상한 값을 질의문에 넣지 않는다.
  if (wantUpload && folderIdParam !== null && !DRIVE_ID_RE.test(folderIdParam)) {
    return json({ ok: false, error: 'folder_id가 Drive ID 형식이 아니다' }, 400)
  }
  if (largeParam !== null && largeParam !== 'resumable') {
    return json({ ok: false, error: `large는 resumable만 받는다: ${largeParam}` }, 400)
  }
  const wantResumable = largeParam === 'resumable'
  // 🔴 분할 업로드는 미리 확보한 폴더에만 올린다 — 폴더를 여기서 만들지 않는다(check-then-act 없음).
  if (wantResumable && (!wantUpload || folderIdParam === null)) {
    return json({ ok: false, error: 'large=resumable은 mode=upload와 folder_id가 함께 있어야 한다' }, 400)
  }

  if (!target) return json({ ok: false, error: 'url 파라미터가 없다' }, 400)

  let current: URL
  try {
    current = new URL(target)
  } catch {
    return json({ ok: false, error: 'url을 파싱할 수 없다' }, 400)
  }

  const firstReject = rejectReason(current) ?? startReject(current)
  if (firstReject) return json({ ok: false, error: firstReject }, 403)
  // 🔵 2026-12-09(우편함 「코드·운영 — 12-09 다섯째 묶음」 2) — 실행 파일(exe · msi · dmg …) 이름은 받기 전에 거른다(주소 · 리다이렉트 · Content-Disposition) ·
  //   받은 바이트 머리가 MZ 면 돌려주지도 올리지도 않는다. 원문 첨부(hwp · pdf · zip · 그림)는 이 꼴이 아니다.
  if (isExecName(current.pathname + current.search)) return json({ ok: false, error: `실행 파일 이름은 받지 않는다: ${current.hostname}${current.pathname}` }, 403)
  if (ROBOTS_DISALLOWED(current)) {
    const g = await lhFileGate(current, 'fetch', announcementId)
    if (!g.allow) return json(LH_GATE_BODY(current, g), lhGateStatus(g))
    if (g.log_id != null) lhGateOf.set(req, g.log_id)
  }
  // 🔵 2026-12-09 — LH 밖 호스트: robots 판정(사이트 전체 막힘이면 거절 · 그 밖은 기록) + gate: true 호스트 문지기(위 boardFileGate 주석).
  let robotsNote: { robots: string; robots_note: string } | null = null
  if (current.hostname !== 'apply.lh.or.kr') {
    const rb = await robotsFor(current)
    const robots = robotsVerdict(rb.rules, current)
    robotsNote = { robots, robots_note: rb.note }
    // 사이트 전체 막힘 = 루트 「/」가 막힘(robotsAllows 와 같은 규칙 — 우리 봇 묶음 우선 · 긴 Allow 가 이김).
    //   경로만 막힘은 robots_strict=1 일 때만 거절(robotsRefusal).
    const refusal = robotsRefusal(rb.rules, current.pathname + current.search, robotsStrict)
    const g = await boardFileGate(current, robots, announcementId,
      refusal === 'site' ? `robots 사이트 전체 막힘(${current.hostname}/robots.txt — Disallow: /) — 받지 않음 · 열린 공고는 다운님 업로드 길`
        : refusal === 'path' ? `robots 경로 막힘(${current.hostname}${current.pathname}) — 게시판 읽기 단계는 읽지 않음 · 열린 공고는 다운님 업로드 길` : null)
    if (refusal) return json({ ...BOARD_GATE_BODY(current, g), reason: `robots_${refusal}_blocked`, robots_note: rb.note }, 403)
    if (!g.allow) return json({ ...BOARD_GATE_BODY(current, g), robots_note: rb.note }, g.wait_ms ? 429 : 423)
    if (g.log_id != null) boardGateOf.set(req, g.log_id)
  }

  const started = Date.now()
  const ac = new AbortController()
  const timer = setTimeout(() => ac.abort(), wantResumable ? RESUMABLE_TIMEOUT_MS : FETCH_TIMEOUT_MS)
  // 어디를 거쳐 왔는지 남긴다. 리다이렉트가 실제로 일어나는지 이 값으로 안다.
  const hops: string[] = []
  // 🔵 2026-12-14(코드·운영 — GH 첨부 error.html) — GH 받기가 error.html 로 넘겨질 때 같은 주소를 한 번만 다시 부른다(아래 isGhErrorPage).
  let ghRetried = false

  try {
    let res: Response | null = null
    for (let i = 0; i <= MAX_REDIRECTS; i++) {
      res = await targetFetch(current, { signal: ac.signal, redirect: 'manual' })
      if (res.status < 300 || res.status >= 400) break
      const loc = res.headers.get('location')
      if (!loc) break
      await res.body?.cancel()
      // 상대 경로 Location도 있으므로 현재 URL 기준으로 푼다.
      const next = new URL(loc, current)
      if (isGhErrorPage(current, next)) {
        // 그 받기 한 번 = 기록 행 한 줄(결과 gh_error_page) · 재시도는 새 기록 행 · 두 번째도 error.html 이면 502 gh_error_page(그 행에 남는다).
        const logId = boardGateOf.get(req)
        if (logId != null) {
          try { await rpcPost('board_file_gate_done', { p_log_id: logId, p_outcome: 'gh_error_page' }) } catch { /* 기록 실패는 받기를 바꾸지 않는다 */ }
          boardGateOf.delete(req)
        }
        if (ghRetried) {
          clearTimeout(timer)
          return json({ ok: false, reason: 'gh_error_page', error: `GH 가 받기를 error.html 로 넘겼다(같은 주소 재시도 한 번 뒤에도) — ${next.toString()}`, redirect_hops: hops, gh_retried: true }, 502)
        }
        ghRetried = true
        hops.push(`(gh error.html → ${GH_RETRY_WAIT_MS}ms 뒤 같은 주소 다시) ${next.toString()}`)
        await new Promise((r) => setTimeout(r, GH_RETRY_WAIT_MS))
        const g = await boardFileGate(current, robotsNote?.robots ?? 'unknown', announcementId)
        if (!g.allow) { clearTimeout(timer); return json({ ...BOARD_GATE_BODY(current, g), redirect_hops: hops }, g.wait_ms ? 429 : 423) }
        if (g.log_id != null) boardGateOf.set(req, g.log_id)
        i -= 1   // 재시도는 리다이렉트 횟수에 세지 않는다(ghRetried 로 한 번뿐)
        continue
      }
      const why = rejectReason(next) ?? (isExecName(next.pathname + next.search) ? '실행 파일 이름' : null)
      if (why) {
        clearTimeout(timer)
        // 🔴 허용 호스트가 허용 밖으로 넘기려 한 경우다. 따라가지 않는다.
        return json({
          ok: false,
          error: `리다이렉트가 허용목록을 벗어난다 — ${why}`,
          redirect_hops: hops,
          blocked_redirect_to: next.toString(),
        }, 403)
      }
      if (ROBOTS_DISALLOWED(next) && !lhGateOf.has(req)) {
        const g = await lhFileGate(next, 'fetch', announcementId)
        if (!g.allow) {
          clearTimeout(timer)
          return json({ ...LH_GATE_BODY(next, g), redirect_hops: hops }, lhGateStatus(g))
        }
        if (g.log_id != null) lhGateOf.set(req, g.log_id)
      }
      // 게시판 읽기 단계는 리다이렉트로 닿는 경로도 robots 를 본다(LH 는 위 문지기 몫).
      if (robotsStrict && next.hostname !== 'apply.lh.or.kr') {
        const nb = await robotsFor(next)
        const refusal = robotsRefusal(nb.rules, next.pathname + next.search, true)
        if (refusal) {
          clearTimeout(timer)
          return json({
            ok: false, status: 'board_file_gate', reason: `robots_${refusal}_blocked`, self_refusal: true, robots: '막힘', robots_note: nb.note,
            error: `꼭집 자체 거절 — 리다이렉트가 robots 로 막힌 경로로 간다(${next.hostname}${next.pathname})`, redirect_hops: hops,
          }, 403)
        }
      }
      hops.push(next.toString())
      current = next
      if (i === MAX_REDIRECTS) {
        clearTimeout(timer)
        return json({ ok: false, error: `리다이렉트가 ${MAX_REDIRECTS}회를 넘었다`, redirect_hops: hops }, 502)
      }
    }
    if (!res) {
      clearTimeout(timer)
      return json({ ok: false, error: '응답이 없다' }, 502)
    }
    const whyType = typeReject(current, res.headers.get('content-type'))
      ?? (isExecName(filenameFromDisposition(res.headers.get('content-disposition'))) ? '실행 파일 이름(Content-Disposition)은 받지 않는다' : null)
    if (whyType) {
      await res.body?.cancel()
      clearTimeout(timer)
      return json({ ok: false, error: whyType, final_url: current.toString(), redirect_hops: hops }, 415)
    }

    const declared = res.headers.get('content-length')
    const declaredLen = declared === null ? null : Number(declared)

    const base: Record<string, unknown> = {
      ok: true,
      status: res.status,
      final_url: current.toString(),
      redirect_hops: hops,
      ...(robotsNote ?? {}),
      content_type: res.headers.get('content-type'),
      content_disposition: res.headers.get('content-disposition'),
      header_content_length: declared,
      limit_bytes: MAX_SOURCE_BYTES,
    }

    if (wantResumable) {
      return await handleResumable(res, base, declaredLen, {
        announcementId: announcementId as string,
        folderId: folderIdParam as string,
        nameOverride,
        onDupe,
        current,
        reuseOn,
      }, started, ac, timer)
    }

    // 🔵 2026-11-17(우편함 「코드·운영 — 0장 …」 4 ② · 장치 넷 회신 ⑦ 2) — 업로드(폴더 있음)에서 선언 크기가 상한을 넘으면
    //   size_exceeded_declared 로 돌려보내지 않고 이미 연 응답을 그대로 큰 파일 갈래(resumable)로 넘긴다.
    //   종전에는 부른 쪽이 large=resumable 로 같은 파일을 다시 받아(LH 두 번) 그 재시도가 시간 초과로 문지기 차단 셈에 들었다(11-17 1351 → 1352).
    //   받기(fetch)·메타 모드와 폴더 없는 업로드는 종전 그대로(아래 ①).
    if (wantUpload && folderIdParam !== null && declaredLen !== null && Number.isFinite(declaredLen) && declaredLen > MAX_SOURCE_BYTES) {
      return await handleResumable(res, { ...base, auto_resumable: true }, declaredLen, {
        announcementId: announcementId as string,
        folderId: folderIdParam as string,
        nameOverride,
        onDupe,
        current,
        reuseOn,
      }, started, ac, timer)
    }

    // ① Content-length가 있고 상한을 넘으면 본문을 아예 받지 않는다.
    // 🔴 업로드 경로에서도 똑같이 막는다(폴더 없는 업로드 — 위 큰 파일 갈래 밖). 가드는 mode와 무관하다.
    if (declaredLen !== null && Number.isFinite(declaredLen) && declaredLen > MAX_SOURCE_BYTES) {
      await res.body?.cancel()
      clearTimeout(timer)
      return json({
        ...base,
        body_included: false,
        uploaded: false,
        reason: 'size_exceeded_declared',
        detail: `선언된 크기 ${declaredLen}B가 상한 ${MAX_SOURCE_BYTES}B를 넘는다`,
        bytes: declaredLen,
        elapsed_ms: Date.now() - started,
      })
    }

    if (!res.body) {
      clearTimeout(timer)
      return json({ ...base, body_included: false, uploaded: false, reason: 'no_body', elapsed_ms: Date.now() - started })
    }

    // ② Content-length가 없거나 거짓말인 경우까지 막으려면 실제로 세면서 받아야 한다.
    const { bytes, read } = await readCapped(res.body, MAX_SOURCE_BYTES)
    clearTimeout(timer)

    if (bytes === null) {
      return json({
        ...base,
        body_included: false,
        uploaded: false,
        reason: declared === null ? 'size_exceeded_undeclared' : 'size_exceeded_actual',
        detail: `실제 수신이 상한 ${MAX_SOURCE_BYTES}B를 넘어 중단했다`,
        bytes_read_before_abort: read,
        elapsed_ms: Date.now() - started,
      })
    }

    if (isExecHead(bytes)) {
      return json({ ...base, ok: false, uploaded: false, body_included: false, reason: 'executable',
        detail: `실행 파일 머리(MZ · ${bytes.length}B)라 돌려주지도 올리지도 않는다`, elapsed_ms: Date.now() - started }, 422)
    }
    const srcSha = await sha256Hex(bytes)
    const payload: Record<string, unknown> = {
      ...base,
      // 🔴 실제로 받은 바이트 수. header와 어긋나면 그 자체가 정보다.
      bytes: bytes.length,
      sha256: srcSha,
      head_hex: Array.from(bytes.subarray(0, 8))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join(''),
    }
    // 🔵 2026-11-12 — PDF 쪽수(pdfPageCount 주석) · PDF 가 아니면 칸을 싣지 않는다.
    { const pc = pdfPageCount(bytes); if (pc.method !== 'not_pdf') { payload.pdf_pages = pc.pages; payload.pdf_pages_method = pc.method } }

    // 🔵 2026-11-03 — 받은 바이트가 Content-Length 와 다르면(받기가 중간에 끊김 · 11-03 채움 실측 49,152·270,336·565,272B) 잘린 것이다.
    const lengthMatch = declaredLen === null || !Number.isFinite(declaredLen) ? null : declaredLen === bytes.length
    payload.length_match = lengthMatch
    const ctHtml = isContentTypeHtml(res.headers.get('content-type'))
    if (ctHtml) payload.content_type_html = true
    const nexErr = looksLikeNexacroError(bytes)
    if (nexErr) payload.nexacro_error = true
    if (wantUpload && lengthMatch === false) {
      // 🔴 올리지 않는다 — 잘린 파일이 「원문」으로 Drive 에 남는다. 다시 부르는 것은 호출하는 쪽 몫(이 함수는 재시도하지 않는다).
      return json({ ...payload, ok: false, uploaded: false, body_included: false, reason: 'truncated',
        detail: `받은 ${bytes.length}B ≠ Content-Length ${declaredLen}B — 받기가 중간에 끊겼다(올리지 않음 · 다시 부를 것)`,
        elapsed_ms: Date.now() - started }, 502)
    }
    if ((wantUpload || ROBOTS_DISALLOWED(current)) && looksLikeHtml(bytes, ctHtml)) {
      return json({ ...payload, ok: false, uploaded: false, body_included: false, reason: 'html_response',
        detail: `원문 대신 HTML 쪽(${bytes.length}B · ${res.headers.get('content-type') ?? '형식 없음'})을 받았다 — 원본이 내려갔거나 오류 쪽이다(올리지 않음)`,
        elapsed_ms: Date.now() - started }, 422)
    }
    if (wantUpload && nexErr) {
      return json({ ...payload, ok: false, uploaded: false, body_included: false, reason: 'xml_error_response',
        detail: `원문 대신 nexacro XML 오류(${bytes.length}B)를 받았다 — 원본 쪽 받기 실패다(올리지 않음)`,
        elapsed_ms: Date.now() - started }, 422)
    }
    payload.content_sha256 = srcSha
    let reuseHit: ReuseHit | null = null
    if (wantUpload && reuseOn) {
      const r = await findReusable(srcSha)
      reuseHit = r.hit
      payload.reuse = { checked: r.error === null, hit: !!r.hit, error: r.error }
    }
    if (wantUpload && reuseHit) {
      // 🔴 같은 내용이 이미 extras 에 있다 — Drive 를 부르지 않는다(폴더도 만들지 않는다).
      payload.uploaded = false
      payload.drive = reusedDrive(reuseHit)
    } else if (wantUpload) {
      const dispName = filenameFromDisposition(res.headers.get('content-disposition'))
      const filename = safeName(
        nameOverride ||
        dispName ||
        (!nameOverride && !dispName ? await ghImageNameFor(current, announcementId, res.headers.get('content-type')) : null) ||
        current.pathname.split('/').pop() ||
        'attachment',
      )
      const mimeType = mimeFor(filename, res.headers.get('content-type'))
      let secrets: DriveSecrets | null = null
      try {
        secrets = await getDriveSecrets()
        const token = await getAccessToken(secrets)

        // 🔴 폴더를 어떻게 정하는가 — 이번 수리의 핵심이 여기다.
        let root: { id: string; created: boolean } | null = null
        let rootEnv: string | undefined
        let noticeName: string | null = null
        let notice: { id: string; created: boolean | null }
        let folderSource: 'param' | 'ensured'

        if (folderIdParam) {
          // 🔴 미리 확보된 폴더다. 찾지도 만들지도 않으므로 check-then-act가 없다.
          //   폴더 이름은 우리가 정한 것이 아니라 알 수 없다 — null로 둔다.
          notice = { id: folderIdParam, created: null }
          folderSource = 'param'
        } else {
          // ⚠️ 하위 호환 경로다. 종전대로 동작하지만 **동시 호출에 갈린다.**
          //   그래서 아래에서 응답에 경고를 남긴다 — 조용히 넘어가지 않게.
          folderSource = 'ensured'
          // 루트: 환경변수로 고정돼 있으면 그것을 쓰고, 없으면 이름으로 찾아 재사용한다.
          rootEnv = Deno.env.get('GDRIVE_ROOT_FOLDER_ID')
          root = rootEnv
            ? { id: rootEnv, created: false }
            : await ensureFolder(DRIVE_ROOT_NAME, null, token, secrets)

          // 공고별 폴더는 임시명이다 — 분석 후 표준명으로 정정하는 것이 기존 규약이다.
          // 🔴 유일해야 하므로 announcement_id를 포함한다.
          noticeName = `[임시] ${announcementId}`
          notice = await ensureFolder(noticeName, root.id, token, secrets)
        }

        // 중복 처리. 기본은 skip이고, 같은 이름이라도 내용이 다르면 조용히 넘어가지 않는다.
        const existing = await findFileInFolder(filename, notice.id, token, secrets)
        let action = 'uploaded'
        let comparedBy: string | null = null
        let file: Record<string, unknown>

        if (existing) {
          const remoteSha = existing.sha256Checksum as string | undefined
          const remoteSize = existing.size === undefined ? null : Number(existing.size)
          let same: boolean
          if (remoteSha) {
            comparedBy = 'sha256Checksum'
            same = remoteSha.toLowerCase() === srcSha
          } else {
            // Drive가 체크섬을 안 주는 경우가 있다. 그때는 크기만 볼 수 있고,
            // 그 사실을 응답에 남긴다 — 약한 근거로 같다고 말하지 않기 위해서다.
            comparedBy = 'size'
            same = remoteSize === bytes.length
          }
          if (same) {
            action = 'skipped_identical'
            file = existing
          } else if (onDupe === 'replace') {
            action = 'replaced'
            file = await uploadFile(
              { name: filename, parent: notice.id, mimeType, bytes, replaceFileId: existing.id as string },
              token, secrets,
            )
          } else if (onDupe === 'revise') {
            // 🔵 2026-11-21 — 다른 내용 = [정정N] 이름으로 새로 올린다(기존 파일은 그대로). 같은 내용의 [정정k] 가 있으면 그것을 돌려준다.
            const pr = await pickRevised(filename, notice.id, srcSha, bytes.length, token, secrets)
            if (pr.name) {
              action = 'uploaded_revised'
              file = await uploadFile({ name: pr.name, parent: notice.id, mimeType, bytes, replaceFileId: null }, token, secrets)
            } else {
              action = pr.hit ? 'skipped_identical' : 'conflict'
              file = pr.hit ?? existing
            }
          } else {
            // 🔴 같은 이름인데 내용이 다르다. 지우지도 덮지도 않고 알린다.
            action = 'conflict'
            file = existing
          }
        } else {
          file = await uploadFile(
            { name: filename, parent: notice.id, mimeType, bytes, replaceFileId: null },
            token, secrets,
          )
        }

        const uploadedSize = file.size === undefined ? null : Number(file.size)
        payload.uploaded = action === 'uploaded' || action === 'replaced' || action === 'uploaded_revised'
        payload.drive = {
          action,
          secret_source: secrets.source,
          // 폴더를 누가 정했는가. param이면 이 요청은 폴더를 만들 수 없었다.
          folder_source: folderSource,
          root_folder_id: root ? root.id : null,
          root_folder_created: root ? root.created : null,
          root_folder_name: root && !rootEnv ? DRIVE_ROOT_NAME : null,
          notice_folder_id: notice.id,
          notice_folder_name: noticeName,
          notice_folder_created: notice.created,
          file_id: file.id ?? null,
          file_name: file.name ?? null,
          file_size: uploadedSize,
          file_mime_type: file.mimeType ?? null,
          file_sha256: file.sha256Checksum ?? null,
          file_md5: file.md5Checksum ?? null,
          web_view_link: file.webViewLink ?? null,
          requested_mime_type: mimeType,
          // 🔴 세 가지를 각각 본다. 크기가 맞는 것만으로는 부족하다.
          size_match: uploadedSize === null ? null : uploadedSize === bytes.length,
          sha256_match: file.sha256Checksum
            ? (file.sha256Checksum as string).toLowerCase() === srcSha
            : null,
          mime_preserved: file.mimeType === mimeType,
          converted_to_google_format: typeof file.mimeType === 'string' &&
            (file.mimeType as string).startsWith('application/vnd.google-apps'),
          duplicate_compared_by: comparedBy,
        }
        if (folderSource === 'ensured') {
          // 🔴 종전 경로로 동작했다는 사실 자체를 알린다.
          payload.warning = 'folder_id 없이 불렀다 — 이 요청이 폴더를 직접 확보했다. ' +
            '같은 공고를 동시에 여러 건 쏘면 폴더가 갈린다. ' +
            'mode=ensure_folder로 먼저 확보하고 folder_id를 넘길 것.'
        }
      } catch (e) {
        payload.uploaded = false
        payload.drive_error = redact(String(e instanceof Error ? e.message : e), secrets)
      }
    }

    if (metaOnly || wantUpload) {
      // 업로드했으면 base64를 함께 돌려줄 이유가 없다 — 응답만 커진다.
      payload.body_included = false
      payload.reason = metaOnly ? 'meta_only' : 'uploaded_via_drive'
    } else {
      payload.body_included = true
      payload.base64 = toBase64(bytes)
      payload.base64_len = (payload.base64 as string).length
    }
    payload.elapsed_ms = Date.now() - started
    return json(payload)
  } catch (e) {
    clearTimeout(timer)
    return json({
      ok: false,
      error: redact(String(e instanceof Error ? e.message : e), cachedSecrets),
      redirect_hops: hops,
      elapsed_ms: Date.now() - started,
    }, 502)
  }
}

// 🔵 2026-11-05 — lhFile.do 를 허락받아 받은 요청은 응답 직전 결과를 기록한다(lh_file_gate_done · 실패 셈 = 「재시도 한 번까지」).
// 🔵 2026-11-10(우편함 「코드·운영 — LH 첨부 문지기 복원 …」 3) 차단 감지 재료 — 결과 이름을 가른다:
//   원천(LH)이 4xx·5xx 를 돌려줬으면 upstream_<상태>(종전에는 본문 status 칸에만 있고 결과는 'ok' 로 남았다) ·
//   받기 자체가 예외로 끝났으면(연결 거부·시간 초과 등 — 응답에 reason 없음) conn_error · 그 밖은 종전대로 reason(html_response · truncated …) 또는 ok.
//   lh_file_gate_done 이 upstream_403 · upstream_429 · conn_error · html_response 연속을 차단으로 본다.
const lhOutcome = (res: Response, j: Record<string, unknown> | null): string => {
  if (j && typeof j.status === 'number' && j.status >= 400) return `upstream_${j.status}`
  if (j && j.ok === false) {
    if (typeof j.reason === 'string' && j.reason) return j.reason
    if (typeof j.error === 'string') return `conn_error: ${j.error}`
  }
  if (j && j.uploaded === false && typeof j.reason === 'string') return j.reason
  return res.ok ? 'ok' : `http_${res.status}`
}
Deno.serve(async (req: Request) => {
  const res = await handleRequest(req)
  const boardLogId = boardGateOf.get(req)
  if (boardLogId != null) {
    let j: Record<string, unknown> | null = null
    try { j = await res.clone().json() as Record<string, unknown> } catch { /* 본문이 json 이 아니면 상태로만 */ }
    try { await rpcPost('board_file_gate_done', { p_log_id: boardLogId, p_outcome: lhOutcome(res, j).slice(0, 60) }) } catch { /* 기록 실패는 응답을 바꾸지 않는다 */ }
  }
  const logId = lhGateOf.get(req)
  if (logId != null) {
    let j: Record<string, unknown> | null = null
    try { j = await res.clone().json() as Record<string, unknown> } catch { /* 본문이 json 이 아니면 상태로만 */ }
    const outcome = lhOutcome(res, j).slice(0, 60)
    await lhGateDone(logId, outcome)
    // 🔵 2026-11-22(우편함 「코드·운영 — 넷째 묶음」 A) — 받은 파일의 내용 sha 를 (공고, fileid) 표에 적는다(쓰기만 · 응답을 바꾸지 않는다).
    //   sha = 받은 바이트 sha256 · 없으면(분할 올림) Drive 가 계산한 sha256Checksum(같은 내용 해시) · 잘린 받기(length_match false)는 적지 않는다.
    //   (공고, fileid)는 같은 기록 행(lh_file_fetch_log)에서 DB 가 읽는다 — 부르는 쪽이 넘기지 않는다.
    if (outcome === 'ok' && j && j.length_match !== false) {
      const drive = (j.drive ?? null) as Record<string, unknown> | null
      const sha = [j.sha256, j.content_sha256, drive?.file_sha256].find(v => typeof v === 'string' && /^[0-9a-fA-F]{64}$/.test(v as string)) as string | undefined
      const bytes = typeof j.bytes === 'number' ? j.bytes : null
      if (sha) { try { await rpcPost('attachment_sha_put', { p_log_id: logId, p_sha256: sha.toLowerCase(), p_bytes: bytes }) } catch { /* 기록 실패는 응답을 바꾸지 않는다 */ } }
    }
  }
  return res
})
