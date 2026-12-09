// 지방공사·공급기관 호스트 설정 표 — 한 곳(2026-10-26 · 우편함 「코드·운영(브랜치 · 병합 0) — 지방공사 받기: ⓒ 광주 중간 인증서 ·
//   ⓑ 경북·경남 CMS 파서 · ⓐ 호스트 설정 표 하나 …」 ⓐ).
// 왜: 같은 호스트의 설정이 네 곳으로 갈려 있었다 — fetch-attachment 의 ALLOWED(받기 허용 경로) · SEOUL_ONLY(서울 실행) ·
//   PROBE_HOSTS(관측) 와 collect-announcements 의 BOARD_SOURCES(게시판 첨부 목록 파서). 받기를 열고 파서를 빠뜨리거나
//   그 반대가 생겼다(2026-10-26 조사 「지방공사 호스트 17 분류」 — ALLOWED 2 vs PROBE_HOSTS 18).
// 🔴 이 파일은 두 함수가 함께 가져다 쓴다(supabase/functions/<함수>/ 밖) — 고치면 deploy-functions.yml 이 `_shared/` 를
//   가져다 쓰는 함수를 모두 다시 배포한다(그 워크플로 「배포할 함수 고르기」).
// 🔴 순수 자료다 — 여기서 네트워크·DB 를 부르지 않는다(단위 시험 scripts/board-hosts.test.mjs 가 node 로 그대로 읽는다).

// 게시판 첨부 목록 파서 이름 — collect-announcements 가 이름 → 함수로 잇는다(board-parse.ts · index.ts).
export type BoardParser = 'bmc' | 'jpdc' | 'gmcc' | 'cms_download'

export type HostConf = {
  host: string
  // fetch-attachment 받기 허용. null = 호스트 단위 · 배열 = 경로 접두 · 키 없음 = 받기 닫힘(관측만).
  paths?: string[] | null
  // 🔵 2026-12-07(우편함 「코드·운영 — ① fetch-attachment 문지기: LH 호스트 허용 경로 밖 요청을 LH 에 보내기 전 거절 …」 1) — 호출자가 준 **첫 URL** 만 이 좁은 목록으로 본다
  //   (경로 접두 · 리다이렉트 홉은 위 paths 로 본다 — 그 호스트가 스스로 넘기는 길은 막지 않는다). 키 없음 = paths 와 같다.
  startPaths?: string[]
  // 국내 IP 만 받는 호스트 — 서울 지역(ap-northeast-2) 실행에서만 연다.
  seoulOnly?: boolean
  // mode=host_probe 관측 대상(읽기만).
  probe?: boolean
  // 서버가 사슬에서 빠뜨린 중간 인증서(PEM) — 🔴 이 호스트로 가는 요청에만 쓴다(다른 호스트의 신뢰 범위는 그대로).
  extraCaPem?: string
  // 게시판 상세 → 첨부 목록(collect-announcements 게시판 단계). viewPath = MYHOME url 이 가리키는 상세 경로 접두.
  board?: { viewPath: string; parser: BoardParser }
  // 🔵 2026-12-09(우편함 「코드·운영 — 12-09 일곱째 묶음」 덧 할 일 0 · 다운님 결정 17:24 「LH 선례대로」) — 받기 문지기 대상.
  //   fetch-attachment 가 받기 전에 DB board_file_gate 를 부른다(호스트마다 동시 1 · 받기 사이 3000ms · 10분 상한 40 · 차단 신호 연속이면 멈춤 —
  //   LH 문지기 lh_file_gate 와 같은 꼴). 🔴 문지기를 못 부르면 받지 않는다(닫힌 쪽). 키 없음 = 기록만(종전 동작 그대로).
  gate?: boolean
  // 🔵 2026-12-09(우편함 「코드·운영 — 12-09 일곱째 묶음」 덧 2 · 다운님 판정 17:33) — robots 가 사이트 전체를 막는 호스트(`User-agent: *` `Disallow: /`).
  //   자동 받기를 닫고(paths · board 없음) 열린 공고가 오면 다운님 업로드 길로 받는다. health-ops 「robots_closed_open」 ℹ️ 가 그 공고를 찍는다
  //   (목록 사본 = .github/health/robots-closed.mjs — node 20 이 .ts 를 못 읽어서 · scripts/board-hosts.test.mjs 가 둘이 같은지 본다).
  //   EF fetch-attachment 본 받기 길도 실행 때 robots 를 읽어 사이트 전체 막힘이면 받지 않는다(이 표와 따로 — 표에 없는 호스트도).
  robotsSiteBlocked?: boolean
}

// 광주광역시도시공사(www.gmcc.co.kr) — 서버가 리프 인증서 하나만 보낸다(사슬 1 · 2026-10-26 조사 실측).
//   브라우저는 AIA 로 중간을 채워 열리지만 curl·Deno(rustls)는 UnknownIssuer 로 끊긴다(EF 싱가포르·서울 · 세션 셋 모두).
//   아래는 리프의 AIA(CA Issuers) http://secure.globalsign.com/cacert/gsgccr3evtlsca2025.crt 에서 받은 그 중간 인증서다.
//   subject  CN=GlobalSign GCC R3 EV TLS CA 2025 · issuer CN=GlobalSign(Root CA - R3 — 공개 루트 목록에 있음)
//   유효      2025-07-16 ~ 2027-07-16 · serial 83DA866C9F52D51A9318B8D0E7C03169
//   sha256   1B:29:28:02:1A:4B:89:CF:0F:57:2A:24:36:E9:14:E2:54:12:AD:58:ED:EE:22:1E:6C:7C:3C:54:37:17:9A:26
//   SKI 63:10:7F:E4… = 리프 AKI(2026-10-26 대조) · 받은 날 2026-10-26.
//   🔴 2027-07-16 에 만료된다 — 그 전에 서버가 사슬을 고쳤는지 보고, 아니면 새 중간으로 바꾼다(지우면 gmcc 받기가 다시 끊긴다).
const GMCC_INTERMEDIATE_PEM = `-----BEGIN CERTIFICATE-----
MIIElzCCA3+gAwIBAgIRAIPahmyfUtUakxi40OfAMWkwDQYJKoZIhvcNAQELBQAw
TDEgMB4GA1UECxMXR2xvYmFsU2lnbiBSb290IENBIC0gUjMxEzARBgNVBAoTCkds
b2JhbFNpZ24xEzARBgNVBAMTCkdsb2JhbFNpZ24wHhcNMjUwNzE2MDMwNTQ2WhcN
MjcwNzE2MDAwMDAwWjBTMQswCQYDVQQGEwJCRTEZMBcGA1UEChMQR2xvYmFsU2ln
biBudi1zYTEpMCcGA1UEAxMgR2xvYmFsU2lnbiBHQ0MgUjMgRVYgVExTIENBIDIw
MjUwggEiMA0GCSqGSIb3DQEBAQUAA4IBDwAwggEKAoIBAQDEG4l4CpUk556CyXIA
B3ihV2b8sWMNGwnW0wCpuaHHA5rlXpSWE1AD6r9hyGhQOrc45nPOj6Fvsqw8dFZw
FpAJzlk6FxhYP1ve8KPJvIpt6f5v28jOlzfs8c7dJ8ZmqKHB0Zj6RbAvA9vAl2A3
j0mu+ooXN3/QaFvVihDV/SRyOfFBlhPAsRk8y97tLPWx7/4YzfE6NSLKsU1yF+tf
BTttbaXTH/cWY/KQE3ZHTFRo6XouemjPBP9CDXeTR11tm37Bgn3QOj93FHdi1JJp
eNBGEOGvM8qhTV/77kDiUyOvsp4jZOhas6kIRn8nWK7fCPNdFJYi1Ctvd7gnQ1gB
lW71AgMBAAGjggFrMIIBZzAOBgNVHQ8BAf8EBAMCAYYwHQYDVR0lBBYwFAYIKwYB
BQUHAwEGCCsGAQUFBwMCMBIGA1UdEwEB/wQIMAYBAf8CAQAwHQYDVR0OBBYEFGMQ
f+QoM5r4R2BZUn5XEMdN+BcWMB8GA1UdIwQYMBaAFI/wS3+oLkUkrk1Q+mOai97i
3Ru8MHsGCCsGAQUFBwEBBG8wbTAuBggrBgEFBQcwAYYiaHR0cDovL29jc3AyLmds
b2JhbHNpZ24uY29tL3Jvb3RyMzA7BggrBgEFBQcwAoYvaHR0cDovL3NlY3VyZS5n
bG9iYWxzaWduLmNvbS9jYWNlcnQvcm9vdC1yMy5jcnQwNgYDVR0fBC8wLTAroCmg
J4YlaHR0cDovL2NybC5nbG9iYWxzaWduLmNvbS9yb290LXIzLmNybDAtBgNVHSAE
JjAkMAcGBWeBDAEBMAwGCisGAQQBoDIKAQEwCwYJKwYBBAGgMgEBMA0GCSqGSIb3
DQEBCwUAA4IBAQCtcTjIgw+tiW7E+sCTJ36nrC0IOxMpwE+nTaUG1xQJb+QE18vF
cPvEiqv8OonEBkQJFQ1N5YdDu9kydDYXBmIheYD9Z//TlUBnLL7HBje1ugplB0xE
jpU52q0XLxe6nHfeEKnslZ/Q/eDEsjZKxwF51SlGO6ap+09hfdbfMXDkTsfa+yXg
dIxZRCud0QEBTZAow0iCs3rf5wVALhhh2ePEwqxEm1LkUhvkJMLSCobYcJ+vXprK
JijbpPM602H1kqxNcD/nE7aCNm7g5GTaT04SCGYiQJ32r9mhx34peuYz05pY+AA3
aVB22PDvfoNyGZyClRtNt4KKg8dGJlYEhc3D
-----END CERTIFICATE-----`

export const HOSTS: HostConf[] = [
  // ── LH · SH(공공 API·목록 수집과 함께 쓰는 받기) ──
  // LH — 호출자가 줄 수 있는 첫 경로 = 첨부 받기(lhFile.do 두 길 · robots 문지기 lh_file_gate 를 탄다) · 단지 이미지(/upload/Files/).
  //   2026-12-07 실측(함수 로그 24시간 · LH 호스트 607건): /lhapply/lhFile.do 572 · 그 밖은 잘못 만든 /lhapplyFIX 35(종전에도 접두에 안 맞아 403) — 그 밖 경로 0.
  //   리다이렉트 홉은 종전 넓은 접두(/lhapply/ · /upload/Files/) 그대로.
  { host: 'apply.lh.or.kr', paths: ['/lhapply/', '/upload/Files/'], startPaths: ['/lhapply/lhFile.do', '/lhapply/apply/csvc/lhFile.do', '/upload/Files/'] },
  { host: 'www.i-sh.co.kr', paths: null },
  { host: 'i-sh.co.kr', paths: null },
  { host: 'housing.seoul.go.kr', paths: null },
  // 🔵 2026-10-28(#854 · 2026-11-04 표로 옮김) — GH 청약센터 공고문 받기(collect-gh-announcements 가 싣는 selectFileDown.do).
  //   robots `Allow: /*`(2026-10-28 · 2026-11-17 다시 — apply-cdn /robots.txt → apply.gh.or.kr 같은 파일) · 해외 IP 막힘 없음(2026-11-17 GH 들이기 meta 4/4).
  //   🔵 2026-11-17(우편함 「코드·운영 — 0장 …」 5 · run 474 조건부) — 상세 페이지 「단지 관련 이미지 정보」 두 길을 더한다:
  //   주택형 이미지 <img src="https://apply-cdn.gh.or.kr/sb/sr/<게시판>/selectAtchImage.do?bizCd=…&atchFileSn=…"> · 원본 받기
  //   https://apply-cdn.gh.or.kr/sr/<게시판>/selectCtlgFileDown.do?bizCd=…&atchFileSn=…&ver=…&atchFileDtlSn=…(fn_chgSn 이 만든다).
  //   GH_850 실측 7장(atchFileSn 1297511~1297593) · selectAtchImage 한 장 GET 200 JPEG 793×1121.
  { host: 'apply-cdn.gh.or.kr', paths: ['/sr/sr7150/selectFileDown.do', '/sr/sr7155/selectFileDown.do',
    '/sb/sr/sr7150/selectAtchImage.do', '/sb/sr/sr7155/selectAtchImage.do',
    '/sr/sr7150/selectCtlgFileDown.do', '/sr/sr7155/selectCtlgFileDown.do'] },
  // ── 지방공사(MYHOME url 호스트 — 2026-10-13 전수 17 + 광주 · 2026-12-09 충북 더함) ──
  //   🔵 2026-12-09(우편함 「코드·운영 — 12-09 다섯째 묶음」 4) — 「전수」는 그날 값이다. MYHOME 에 표 밖 호스트가 새로 들어오면
  //   health-ops 「board_hosts_outside」 ℹ️ 가 이름을 찍는다(2026-12-09 auchome · cbdc · kohom → 충북은 아래 줄로 들어옴).
  // 부산도시공사 — 해외 IP 에 403(2026-10-12) · 게시판 상세·받기 둘만.
  { host: 'www.bmc.busan.kr', paths: ['/board/download.do', '/board/view.do'], seoulOnly: true, probe: true,
    board: { viewPath: '/board/view.do', parser: 'bmc' } },
  // 제주특별자치도개발공사 — 상세(act=view)·받기(act=download)가 같은 경로(2026-10-22 열림).
  //   🔴 2026-12-09 닫음(우편함 「코드·운영 — 12-09 일곱째 묶음」 덧 2 · 다운님 판정 17:33): robots.txt `User-agent: *` `Disallow: /`
  //   (12-09 조사 회신 · claude.ai 국내 측정 · 컨테이너 재측정 같음). 받기 경로·게시판 파서(jpdc)를 걷고 관측만 — probe 는 robots 단계에서 멈춘다(길 요청 0).
  { host: 'www.jpdc.co.kr', probe: true, robotsSiteBlocked: true },
  // 🔵 2026-10-26 ⓒ 광주광역시도시공사 — 상세 /board.es?…&act=view&list_no=N · 받기 /boardDownload.es?bid=&list_no=&seq=.
  //   robots.txt 는 Googlebot 에만 「/」 막음(우리 UA 규칙 없음 · 2026-10-26 확인).
  //   🔵 2026-11-04(#873 배포 뒤 실측) — 해외 IP 를 끊는다: 같은 글 fetch 모드 기본 지역(ap-southeast-1) 3/3 502 「Connection reset by peer」 ·
  //   서울(ap-northeast-2) 3/3 200(222,674B) · 병합 뒤 수집 런 셋(11:10·11:20·11:30 KST) 모두 같은 reset → seoulOnly(부산 꼴).
  { host: 'www.gmcc.co.kr', paths: ['/board.es', '/boardDownload.es'], seoulOnly: true, probe: true, extraCaPem: GMCC_INTERMEDIATE_PEM,
    board: { viewPath: '/board.es', parser: 'gmcc' } },
  // 🔵 2026-10-26 ⓑ 경상북도개발공사 · 경상남도개발공사 — 같은 CMS(상세 /boardview/boardview.do · 받기 /common/download.do?fileVirtualPath=…).
  //   robots.txt 없음(2026-10-26 · 에러 화면). 싱가포르 DB net.http_get 으로 본문을 받은 적이 있어 서울 전용 아님(B56).
  { host: 'www.gbdc.co.kr', paths: ['/boardview/boardview.do', '/common/download.do'], probe: true,
    board: { viewPath: '/boardview/boardview.do', parser: 'cms_download' } },
  { host: 'www.gndc.co.kr', paths: ['/boardview/boardview.do', '/common/download.do'], probe: true,
    board: { viewPath: '/boardview/boardview.do', parser: 'cms_download' } },
  // 🔵 2026-12-09(우편함 「코드·운영 — 12-09 다섯째 묶음」 3 · 조사 「국면 B′ 재료」 물음 3 초안 그대로) — 받기 허용(경로 접두)만 · 파서(board:)는 없다.
  //   관문 셋(robots 통과 · 받기 200 · 꼼수 0)을 통과한 셋. 이용 약관 문장은 보지 않았다(조사 물음 4 — 미확인).
  //   🔵 12-09 17:24 다운님 결정 — LH 선례대로 진행(영리 목적 아님 · LH 11-10 판단 선례 · 기관 문의 안 함). 16:28 claude.ai 멈춤(#1530)을 풀고 #1529 줄 그대로 되살림
  //   (우편함 「코드·운영 — 12-09 일곱째 묶음」 덧 할 일 0).
  // 충북개발공사 — robots(2026-12-09 조사 · 컨테이너): `*` Allow / · Disallow /cmm/fms/FileDown.do(이 길 아님) · /zboard/ 는 Googlebot 에만 막음 ·
  //   해외 출구에서도 글 200 · 받기 200 hwpx(서울 전용 아님).
  { host: 'www.cbdc.co.kr', paths: ['/zboard/read.do', '/zboard/printFileDown.do'], probe: true, gate: true },
  // 창원시 포털(경남개발공사 공고 게시) — robots(2026-12-09 15:52~15:54 claude.ai 국내 IP): 파일 없음(첫 화면으로 돌림) → 막는 규칙 0 ·
  //   서울 host_probe 상세 200 · 첨부 200 PDF · 해외 출구 TLS reset → seoulOnly. 글 경로는 「새소식」 게시판 하나(1행 표본).
  { host: 'www.changwon.go.kr', paths: ['/cwportal/10310/10429/10430.web', '/cwportal/cmsfile/download.do'], seoulOnly: true, probe: true, gate: true },
  // 군산시 — robots(2026-12-09 15:52~15:54 claude.ai 국내 IP): `User-agent: *` `Allow:/`(Amazonbot · GPTBot · Sogou 만 막음) ·
  //   서울 host_probe 상세 200 · 첨부 200 PDF · 해외 출구 TLS reset → seoulOnly.
  { host: 'www.gunsan.go.kr', paths: ['/main/m140/view/', '/_cms/board/eFileDownload/'], seoulOnly: true, probe: true, gate: true },
  // 관측만(받기 닫힘 · 파서 없음 — 열린 공고가 오면 한 줄씩 연다 · 조사 「지방공사 호스트 17 분류」 1절)
  ...[
    'apply.cndc.kr', 'www.ih.co.kr', 'www.sjfmc.or.kr', 'house.gmuc.co.kr', 'www.ansanuc.net', 'apply.ansanuc.net',
    'www.gdco.co.kr', 'www.gimje.go.kr', 'www.jbdc.co.kr', 'happydorm.or.kr', 'www.dcco.kr',
  ].map((host): HostConf => ({ host, probe: true,
    // 🔴 2026-12-09(일곱째 묶음 덧 2) robots `User-agent: *` `Disallow: /` 재측정(컨테이너 · 12-09 17:38 KST): 안산 www.ansanuc.net · 세종 www.sjfmc.or.kr.
    //   김제 www.gimje.go.kr 는 `Disallow: /board` · `Allow: /` — 사이트 전체 막힘이 아니라 넣지 않음 · apply.ansanuc.net robots 는 302(미측정).
    ...(['www.ansanuc.net', 'www.sjfmc.or.kr'].includes(host) ? { robotsSiteBlocked: true } : {}) })),
]

// ── 표에서 뽑는 꼴(두 함수가 종전 상수 대신 쓴다) ──
export const allowedPaths = (): Record<string, string[] | null> =>
  Object.fromEntries(HOSTS.filter(h => h.paths !== undefined).map(h => [h.host, h.paths ?? null]))
// 호출자가 준 첫 URL 의 경로 허용(startPaths 가 있는 호스트만 · 없으면 allowedPaths 와 같게 본다).
export const startPathsOf = (): Record<string, string[]> =>
  Object.fromEntries(HOSTS.filter(h => h.startPaths).map(h => [h.host, h.startPaths as string[]]))
// 첫 URL 경로 검사(순수 함수 — fetch-attachment 와 scripts/board-hosts.test.mjs 가 같이 쓴다). 통과 null · 거절이면 사유(머리 「허용 경로 밖」).
export const startPathReject = (u: URL, table: Record<string, string[]> = startPathsOf()): string | null => {
  const sp = table[u.hostname]
  if (!sp || sp.some((p) => u.pathname.startsWith(p))) return null
  return `허용 경로 밖(호출자 URL): ${u.hostname}${u.pathname} — 받는 길은 ${sp.join(' · ')} 뿐 · LH 로 보내지 않았다`
}
export const seoulOnlyHosts = (): Set<string> => new Set(HOSTS.filter(h => h.seoulOnly).map(h => h.host))
export const probeHosts = (): Set<string> => new Set(HOSTS.filter(h => h.probe).map(h => h.host))
export const robotsSiteBlockedHosts = (): Set<string> => new Set(HOSTS.filter(h => h.robotsSiteBlocked).map(h => h.host))
export const gateHosts = (): Set<string> => new Set(HOSTS.filter(h => h.gate).map(h => h.host))
export const extraCaOf = (host: string): string | null => HOSTS.find(h => h.host === host)?.extraCaPem ?? null
export const boardSourceList = (): { host: string; viewPath: string; parser: BoardParser }[] =>
  HOSTS.filter(h => h.board).map(h => ({ host: h.host, viewPath: h.board!.viewPath, parser: h.board!.parser }))
