# 네트워크 허용 목록 — 클라우드 환경 「Default」

> 2026-10-14 신설 (우편함 「코드 — 표지 일정 칸 … · 허용 목록 점검 장치 …」 3 · 조사·의견 「허용 도메인」 회신 ⑦ 채택).
> 왜: 같은 도메인이 하루에 「000」·「403」·「열림」으로 세 번 다르게 기록됐고(2026-10-13 `CLAUDE.md` 「000」 ↔ 2026-10-14 403·200), 회신마다 낡은 기록을 인용했다.
> 그래서 「열렸나」를 기억에 적지 않고 **세션마다 이 표를 다시 불러 본다** — `.claude/hooks/session-setup.sh`가 아래 표의 도메인을 한 번씩 불러 `/tmp/zipfit-session-setup.log`에 남긴다.

## 🔴 판별 규칙 — 결과를 읽는 법

| curl 결과 | 뜻 | 축 |
|---|---|---|
| `CONNECT tunnel failed, response 403` (`%{http_connect}` = 403 · `%{http_code}` = 000) | **우리 환경의 허용 목록이 막았다** | 허용 목록 축 — 다운님이 설정에 한 줄 더하면 열린다 |
| 서버 응답(200 · 301 · 302 · 400 · 401 · 403 · 404) | **열림** — 서버까지 닿았다(루트 경로라 404·400도 정상) | — |
| `000`인데 CONNECT는 200(시간 초과 curl 28 · `Connection reset by peer` curl 56) | 판정 보류 — 터널은 열렸고 서버 쪽이 끊었다 · 한 번 더 부른다(스크립트가 저절로) | 서버·기관 축(해외 IP 차단 · 기관 서버 불안정) |
| `000`인데 CONNECT는 200 · curl **60**(인증서 검증 실패 — 발급자 없음) · **35**(TLS 핸드셰이크에서 끊김) | 서버 TLS 축 — 허용 목록은 열렸다. 60은 서버가 사슬(중간 인증서)을 빠뜨린 꼴이 흔하다 — `openssl s_client -showcerts`로 사슬 길이를 본다(검증을 끄지 않는다) | 서버 축 — 고치는 길은 EF 쪽 추가 인증서(`supabase/functions/_shared/board-hosts.ts` `extraCaPem` — 광주 선례 2026-10-26) |
| Postgres(5432 · 풀러·직접 둘 다) — CONNECT는 200인데 첫 신호(SSLRequest)에 10초 응답 0 | 🔴 **프록시가 HTTPS 아닌 통신을 실어 나르지 않는다** — 이 컨테이너에서 `psql`·`pg_dump`로 Supabase DB에 붙을 길이 없다(2026-11-20 서울 이전 ② 실측) · DB 읽기·쓰기는 관리 API(HTTPS) · 덤프·복원은 Actions(`zipfit-backup` `backup.yml` · `restore-drill.yml` — 이전용 `seoul-move.yml`은 2026-11-21 걷음) | 환경 축 — 허용 목록에 더해도 풀리지 않는다 |

- ⚠️ 서버가 돌려준 403(`t1.kakaocdn.net` 루트 등)은 **열림**이다 — 허용 목록 403은 언제나 CONNECT 단계에서 나고 `%{http_code}`는 000이다.
- 🔴 **해외 IP 축은 허용 목록에 넣은 뒤에야 보인다** — 허용 목록이 막는 동안에는 서버까지 가지 않는다. 해외 IP를 막는 기관은 서울 지역 EF(`SEOUL_ONLY` — 부산도시공사 선례)나 claude.ai(다운님 PC)로 돌아간다.
- 허용 목록은 클라우드 환경 「Default」 **하나**이고, 다운님이 여는 Claude Code 세션과 감지 루틴이 **같이 쓴다**. 설정을 바꾸면 **새 세션부터** 먹는다(조사·의견 「허용 도메인」 회신 ⓐ).
- 🔵 **환경 「꼭집 조사」는 이 표 밖이다**(다운님 2026-12-07 15:10 결정 · 16:09 생성 · 정본 L0 「⚠️ 도구 제약」 첫 줄) — 네트워크 **Full**(허용 목록 없음 — 이 표의 「허용 목록 축」 판별이 해당 없다) · 환경 변수·네트워크 비밀 비움(`api.supabase.com` 주입 없음) · 저장소 `zipfit`·`zipfit-backup`. 바깥 사이트를 재는 **조사** 회차만 이 환경에서 연다 — 우편 머리에 「환경: 꼭집 조사 · Supabase·GitHub 커넥터 도구 호출 0」(커넥터는 환경 단위가 아니라 세션에서 켜므로 규칙으로 막는다). 비밀 가드 훅은 두 환경 모두 setup script가 사용자 설정(`~/.claude/settings.json`)에 건다. 분석·코드·루틴은 Default 그대로 · 이 표의 실측은 Default 세션 값이다(2026-12-08 · 우편함 「코드·운영 — 12-08 묶음」 ① 3).
- 이 목록과 무관한 길: GitHub(별도 프록시) · MCP 커넥터(Notion·Supabase·Drive 등) · 환경 network secret 호스트(`api.supabase.com`) · Supabase EF·DB의 `net.http_*`(DB는 서울 — 2026-11-20 이전) · GitHub Actions.

## 표 — 도메인 · 쓰는 작업 · 축 · 마지막 실측

🔴 **표 첫 칸의 `도메인`을 세션 준비 스크립트가 그대로 읽는다** — 줄을 더하거나 뺄 때 꼴(`| \`호스트\` | …`)을 지킨다. 「묶음」은 허용 목록에 있는가(지금) / 그 회차를 열 때 넣을 것(예정)이다.

| 도메인 | 쓰는 작업 | 묶음 | 축(허용 목록 / 해외 IP) | 마지막 실측 | 결과 |
|---|---|---|---|---|---|
| `api.supabase.com` | DB 쓰기·조회(관리 API) 🔑 | 지금(network secret) | 허용 목록 무관 | 2026-10-14 | 열림 404(루트) |
| `apply.lh.or.kr` | 분석 · LH 공고 페이지 원문 | 지금 | 해외 IP 허용(실측) | 2026-10-14 | 열림 200 |
| `kkokzip.com` | 배포본 렌더(Playwright) · 점검 | 지금 | — | 2026-10-14 | 열림 200 |
| `apply.gh.or.kr` | GH 수집기 시험(`collect-gh-announcements` 로컬 probe) · GH 공고 상세 | 지금 | 해외 IP 미상(컨테이너 실측만) | 2026-10-28 | 열림 200 · robots `Allow: /*` |
| `www.kkokzip.com` | 배포본 넘김 확인 | 지금 | — | 2026-10-14 | 열림 301 |
| `dauntown96.github.io` | 옛 배포 주소 넘김 확인(뺄 것 후보) | 지금 | — | 2026-10-14 | 열림 404(루트) |
| `neuaeexdxfkkcvyzsicb.supabase.co` | 배포본·점검이 부르는 Supabase(REST · Auth · EF) — 2026-11-20 서울 이전 뒤 호스트 | 지금 | — | 2026-12-30 | 열림 404(루트) |
| `cdn.jsdelivr.net` | 배포본 supabase-js | 지금 | — | 2026-10-14 | 열림 301 |
| `dapi.kakao.com` | 카카오 지도 SDK 로더 | 지금 | — | 2026-10-14 | 열림 404(루트) · 배포본 렌더 200 |
| `t1.kakaocdn.net` | 카카오 지도 SDK 본체·마커 이미지 | 지금(2026-10-14 더함) | — | 2026-10-14 | 열림 403(서버 · 루트) · 배포본 렌더 200 |
| `mts.kakaocdn.net` | 카카오 지도 그림 조각(타일) | 지금(2026-10-14 더함) | — | 2026-10-14 | 열림 404(루트) · 배포본 렌더 200 |
| `drive.google.com` | 카드 썸네일 `drive.google.com/thumbnail?id=…` | 지금(2026-10-14 더함) | 해외 IP 무관(Google) | 2026-10-14 | 열림 302 · 브라우저 썸네일 200 image/jpeg |
| `drive.usercontent.google.com` | 공개 링크 Drive 파일 받기 — `drive.google.com/uc?export=download&id=…`가 넘기는 대상 · 10MB 넘는 Drive 파일(바이러스 검사 안내 뒤 실제 내려받기) — Drive MCP `download_file_content` 상한 밖 파일을 컨테이너에서 받을 때(조사 「리츠 카탈로그 zip …」) | 지금(2026-11-09 더함 — 다운님 승인 카드 · 조사 회차) · 감지 루틴도 같은 환경(Default)이라 함께 열림 | 해외 IP 무관(Google) | 2026-11-09 | 열림 404(루트 · CONNECT 200) |
| `lh3.googleusercontent.com` | 썸네일 넘김 대상(curl은 `drive.google.com` 302 → `lh3…/d/<id>=w300`) | 지금(2026-10-14 더함) | 해외 IP 무관(Google) | 2026-10-14 | 열림 400(루트) |
| `housing.seoul.go.kr` | SH 공고 목록·페이지 원문 재확인 | 지금(2026-10-14 더함) | 해외 IP 허용(EF가 싱가포르에서 긁는다) | 2026-10-14 | 열림 200 |
| `www.data.go.kr` | 공공데이터 포털 | 지금 | — | 2026-10-21 | 열림 200 — ⚠️ 활용사례 목록은 스크립트가 불러와 curl 본문에 없다 · 검색·데이터셋 페이지가 간헐로 `Connection reset by peer`(000)로 끊긴다(다시 부르면 200 · 2026-10-21) |
| `apis.data.go.kr` | 국토부 실거래 API 🔑(키가 주소에 실린다) · LH 공지사항 목록 API(15058222 — 2026-10-21 지금 키로 200 · 원천은 [`data-sources.md`](data-sources.md)) | 지금 | 해외 IP 허용(실측) · ⚠️ 서버가 절반쯤 끊는다 | 2026-10-14 | 열림 400(루트) — 4회 중 2회는 CONNECT 200 뒤 11초에 `Connection reset by peer`(000). 지난 「000」 기록은 허용 목록이 아니라 이것이다 · 실패하면 다시 부른다 |
| `api.notion.com` | Notion 파일 업로드 🔑(서명 주소) | 지금 | — | 2026-10-14 | 열림 302 |
| `productionresultssa0.blob.core.windows.net` | Actions 로그·결과물 받기 | 지금 | — | 2026-10-14 | 열림 400(루트) |
| `github.com` | git · PR(별도 프록시) | 지금(기본 목록) | — | 2026-10-14 | 열림 400(루트) |
| `api.github.com` | GitHub API | 지금(기본 목록) | — | 2026-10-14 | 열림 200 |
| `registry.npmjs.org` | npm | 지금(기본 목록) | — | 2026-10-14 | 열림 200 |
| `pypi.org` | pip | 지금(기본 목록) | — | 2026-10-14 | 열림 200 |
| `files.pythonhosted.org` | pip 패키지 받기 | 지금(기본 목록) | — | 2026-10-14 | 열림 404(루트) |
| `www.i-sh.co.kr` | SH 공고 페이지 · 게시판 후속 공지 | 지금 | 해외 IP 허용(EF) | 2026-10-21 | 열림 307(루트 · CONNECT 200 · 2회 같음) — 2026-10-14 막힘(CONNECT 403) 뒤 열림 |
| `jugeo.co.kr` | 조사용 — 경쟁 서비스 실사용 조사 | 지금(조사용) | — | 2026-10-21 | 열림 200(CONNECT 200 · 2회 같음) |
| `apps.apple.com` | 조사용 — 앱스토어 경쟁 앱 조사 | 지금(조사용) | — | 2026-10-21 | 열림 301(루트 · CONNECT 200 · 2회 같음) |
| `play.google.com` | 조사용 — 구글 플레이 경쟁 앱 조사 | 지금(조사용) | — | 2026-10-21 | 열림 302(루트 · CONNECT 200 · 2회 같음) |
| `www.jpdc.co.kr` | 제주개발공사 게시판 — 공고 글·첨부(EF `fetch-attachment`도 받는다 · 2026-10-22) | 지금(다운님 2026-10-22 더함) | 해외 IP 허용(EF 싱가포르에서 받음) | 2026-10-26 | 열림 200(루트 · CONNECT 200 · 2회 같음) |
| `www.gmcc.co.kr` | 광주광역시도시공사 게시판 — 공고 글·첨부(EF 받기 열림 · 파서 `gmcc` · 그 호스트에만 중간 인증서 더함 — 2026-11-04 병합) | 지금(다운님 2026-10-22 더함) | 허용 목록은 열림 · 🔴 서버 TLS 축 · 🔴 해외 IP 차단(EF 2026-11-04 — 싱가포르 3/3 reset · 서울 3/3 200 → `seoulOnly`) | 2026-10-26 | 000 · CONNECT 200 · curl 60 / 35(번갈아). **서버가 리프만 보낸다(사슬 1 · 중간 「GlobalSign GCC R3 EV TLS CA 2025」 빠짐)** — 그 중간을 `--cacert`에 더하면 글 200(2026-10-26 · 우편함 「코드·운영 — 지방공사 받기 …」 ⓒ). 35는 그와 별개로 연결의 약 절반이 핸드셰이크에서 끊김 · EF 길은 `_shared/board-hosts.ts` `extraCaPem` |
| `secure.globalsign.com` | 인증서 AIA — 서버가 빠뜨린 중간 인증서 받기(광주 선례) · EF는 이 호스트가 필요 없다(PEM 상수) | 지금(다운님 2026-10-26 더함) | — | 2026-10-26 | 열림 403(루트) · `/cacert/gsgccr3evtlsca2025.crt` 200 · `http://`는 프록시가 받지 않음(https로 부른다) |
| `apply-cdn.gh.or.kr` | GH(경기주택도시공사) 청약 첨부 CDN — 2026-11-17 GH 들이기(첨부는 `fetch-attachment`가 받는다) | 지금(다운님 2026-10-26 더함) | 미상 | 2026-11-17 | 열림 302(`/robots.txt` → `apply.gh.or.kr/robots.txt` · CONNECT 200 · 곧바로 다시 부르면 `reset by peer`) |
| `www.bmc.busan.kr` | 부산도시공사 게시판(EF `SEOUL_ONLY` · 파서 있음) | 지금(다운님 2026-10-26 더함) | 🔴 해외 IP 차단(EF 2026-10-12) — 이 컨테이너는 열림(출구 위치 미상) | 2026-10-26 | 열림 200(CONNECT 200 · 첫 시도 35 뒤 200 — 조사 「지방공사 호스트 17 분류」) |
| `www.gbdc.co.kr` | 경북개발공사 게시판 — 공고 글·첨부(EF 받기 열림 · 파서 `cms_download` · 2026-11-04 병합 — 표 `_shared/board-hosts.ts`) | 지금(다운님 2026-10-26 더함) | 해외 IP 허용 추정(DB에서 열림 B56) | 2026-10-26 | 열림 200 · robots.txt 없음 |
| `www.gndc.co.kr` | 경남개발공사 게시판 — 공고 글·첨부(EF 받기 열림 · 파서 `cms_download` · 2026-11-04 병합 — 표 `_shared/board-hosts.ts`) | 지금(다운님 2026-10-26 더함) | 해외 IP 허용 추정(DB에서 열림 B56) | 2026-10-26 | 열림 200 · robots.txt 없음 |
| `www.ih.co.kr` | 인천도시공사 게시판(EF 파서 없음 — 다음 순서) | 지금(다운님 2026-10-26 더함) | 미상 | 2026-10-26 | 열림 200 |
| `www.changwon.go.kr` | 창원시(경남개발공사 공고 게시)(EF 파서 없음) | 지금(다운님 2026-10-26 더함) | 미상 | 2026-10-26 | 열림 200 |
| `www.sjfmc.or.kr` | 세종시설관리공단(EF 파서 없음 — 받기가 폼 POST 꼴) | 지금(다운님 2026-10-26 더함) | 미상 | 2026-10-26 | 열림 200 |
| `www.gdco.co.kr` | 강원개발공사(EF 파서 없음) | 지금(다운님 2026-10-26 더함) | 미상 | 2026-10-26 | 열림 200 |
| `www.gunsan.go.kr` | 군산시(EF 파서 없음) | 지금(다운님 2026-10-26 더함) | 미상 | 2026-10-26 | 열림 200 |
| `apply.cndc.kr` | 충남개발공사(MYHOME url이 첫 화면 — 글 주소 없음) | 지금(다운님 2026-10-26 더함) | 미상 | 2026-10-26 | 열림 200 |
| `house.gmuc.co.kr` | 광명도시공사(MYHOME url이 첫 화면 — 글 주소 없음) | 지금(다운님 2026-10-26 더함) | 미상 | 2026-10-26 | 열림 200 |
| `apply.ansanuc.net` | 안산도시공사 청약(MYHOME url이 첫 화면 — 글 주소 없음) | 지금(다운님 2026-10-26 더함) | 미상 | 2026-10-26 | 열림 302(루트) |
| `www.ansanuc.net` | 안산도시공사(MYHOME url이 목록 — 글 주소 없음) | 지금(다운님 2026-10-26 더함) | 미상 | 2026-10-26 | 열림 200 |
| `www.dcco.kr` | 대전도시공사(MYHOME url이 목록 — 글 주소 없음) | 지금(다운님 2026-10-26 더함) | 미상 | 2026-10-26 | 열림 400(루트) |
| `www.jbdc.co.kr` | 전북개발공사(MYHOME url이 첫 화면 — 글 주소 없음) | 지금(다운님 2026-10-26 더함) | 미상 | 2026-10-26 | 열림 200 |
| `www.gimje.go.kr` | 김제시(MYHOME url이 목록 — 글 주소 없음) | 지금(다운님 2026-10-26 더함) | 미상 | 2026-10-26 | 열림 302(루트) |
| `happydorm.or.kr` | 한국사학진흥재단 행복기숙사(글 url 서버 403 — 원인 미상) | 지금(다운님 2026-10-26 더함) | 미상 | 2026-10-26 | 열림 302(루트) · 글 url 403(Tomcat — 조사 「지방공사 호스트 17 분류」) |
| `www.cbdc.co.kr` | 충북개발공사 게시판 — 공고 글·첨부(제천 영천동 `21477_1_…` · EF 파서 없음 · `fetch-attachment` 허용목록 밖) | 지금(다운님 2026-10-31 더함 — 그 전 CONNECT 403) | 미상 | 2026-10-31 | 열림 302(루트 · CONNECT 200 · 2회 같음) · robots.txt `User-agent: Googlebot` · `Disallow: /zboard/`만(우리 UA `ZipFitBot`에 막는 경로 없음) · robots 첫 시도 curl 35 뒤 200 |
| `zibble.kr` | 조사용 — 경쟁 서비스 실사용 조사 | 지금(조사용 · 다운님 더함) | — | 2026-11-04 | 열림 200(루트 · CONNECT 200) — `zibble.co.kr`·`zibble.com`은 CONNECT 403(허용 목록에 없음 · 이름이 다름) |
| `api.zibble.kr` | 조사용 — 경쟁 서비스 API 응답 꼴 조사 | 지금(조사용 · 다운님 더함) | — | 2026-11-04 | 열림 404(루트 · CONNECT 200) |
| `fonts.googleapis.com` | 조사·렌더 — 웹 글꼴 CSS(경쟁 서비스·배포본 렌더가 부름) | 지금(다운님 더함) | — | 2026-11-04 | 열림 404(루트 · CONNECT 200) |
| `fonts.gstatic.com` | 조사·렌더 — 웹 글꼴 파일 | 지금(다운님 더함) | — | 2026-11-04 | 열림 404(루트 · CONNECT 200) — 맨 `gstatic.com`은 CONNECT 403 |
| `www.gstatic.com` | 조사·렌더 — 구글 정적 파일(스토어 쪽) | 지금(다운님 더함) | — | 2026-11-04 | 열림 404(루트 · CONNECT 200) |
| `www.myhome.go.kr` | 카드 마이홈 링크 대상 확인 | 예정 | 해외 IP 막음 — 서울 실행 필요(조사 2026-11-05) · 약관상 승인 전 받기 길 없음(`data-sources.md` 원천 3) · 출구 지역 표(`data-sources.md`) | 2026-11-09 | 판정 보류(000 · CONNECT 200 — 허용 목록은 열림 · 서버 축) |
| `www.molit.go.kr` | 동향 — 국토부 보도자료 RSS(💡 인사이트 재편 2차 · S1) | 예정 | 허용 목록 · 미상 | 2026-10-14 | 막힘(CONNECT 403) |
| `www.korea.kr` | 동향 — 정책브리핑 원문 링크 | 예정 | 허용 목록 · 미상 | 2026-10-14 | 막힘(CONNECT 403) |
| `www.lh.or.kr` | 동향 — LH 보도자료 | 예정 | 허용 목록 · 미상 | 2026-10-14 | 막힘(CONNECT 403) |
| `open.law.go.kr` | 백로그 「법령 원문 수집」(S1) | 예정 | 🔴 기관 관문 — 허용 목록은 열림 · OPEN API는 신청한 서버 IP 등록 뒤에만 답한다(컨테이너 IP는 세션마다 바뀜 · EF 나가는 IP 고정 여부 미확인 — 우편함 「코드·운영 — 서른째」 0장 4) | 2026-11-30 | 열림(CONNECT 200 · 기관 IP 등록 관문 — 조사 「국가법령 OPEN API로 조문 받기 시험」 회신 3·4) |
| `www.law.go.kr` | 같은 백로그 — 법령 본문 페이지 | 예정 | 🔴 기관 관문(위와 같음) | 2026-11-30 | 열림(CONNECT 200 · 기관 IP 등록 관문 — 같은 조사 회신) |
| `business.juso.go.kr` | 도로명주소 API(세대 행 법정동 · 지번 → 도로명 — 건축물대장에 없는 새 단지 · `data-sources.md` 후보 9 · 「도로명주소 검색」 · 「좌표제공 검색」 2026-11-12 신청) | 지금(다운님 2026-11-12 더함) | 🔴 서버가 해외 IP를 끊는다 — EF `seoul-api`(서울 실행)로 부른다(2026-11-12 · `data-sources.md` 「출구 지역」) · 허용 목록은 열림 · 🔴 서버 축 — 컨테이너 출구만 막힘(DB 싱가포르에서는 robots 200 · `/jsi/` · `/jsm/`만 Disallow) | 2026-11-12 | 000 · CONNECT 200 뒤 TLS 단계 reset(curl 35) 10회+ — TLS 1.2·1.3 · HTTP/1.1 같음 · 받는 길은 claude.ai(다운님 PC) |
| `data.myhome.go.kr` | LH 공공임대주택 단지정보 15058476(`rentalHouseList` — 이 호스트에만 있음 · `data-sources.md` 후보 6b) · 마이홈 15110581 · 15108378은 `apis.data.go.kr` 경로로 대신 됨 | 지금(다운님 2026-11-12 더함) | 🔴 서버가 해외 IP를 끊는다 — EF `seoul-api`(서울 실행)로 부른다(2026-11-12 · `data-sources.md` 「출구 지역」) · 허용 목록은 열림 · 🔴 서버 축 — 컨테이너 TLS reset · DB(싱가포르) 20초 시간 초과 → 해외 IP 차단 추정(`www.myhome.go.kr`과 같은 결) | 2026-11-12 | 000 · CONNECT 200 뒤 TLS 단계 reset(curl 35) 6/6 |
| `www.khug.or.kr` | HUG 든든전세 — robots · 이용약관 · 오픈API 호출 `SelectListInfo.do`(15143827 LINK · 키 `HUG_API_KEY`) · 공고 원문 PDF(`/hug/homepage_file_upload/…`) — 호출 호스트도 이 호스트(따로 없음) | 지금(다운님 2026-11-12 더함) | 허용 목록은 열림 · ⚠️ 서버가 느리고 자주 무응답(요청 넷에 셋꼴 30~60초 · 다시 부르면 200) | 2026-11-12 | 열림 200(robots · 첫 화면 · `SelectListInfo.do` JSON) — 첫 시도 000(curl 28) 잦음 · robots `User-agent: *` `Allow: /` |
| `www.applyhome.co.kr` | 청약홈 · 분양 확장(L1 「분양 보류」) | 예정 | 허용 목록 · 미상 | 2026-11-04 | 막힘(CONNECT 403) |
| `api.odcloud.kr` | data.go.kr 파일데이터 변환 API — 컨테이너에서 시험할 때(청약홈 후보 4 · HUG 든든전세 후보 10 · 수집 EF는 Supabase에서 돌아 해당 없음) | 예정 | 허용 목록 · 미상 | 2026-11-04 | 막힘(CONNECT 403) |
| `infuser.odcloud.kr` | data.go.kr 파일데이터 내려받기(후보 10 HUG 든든전세 파일) | 예정 | 허용 목록 · 미상 | 2026-11-04 | 막힘(CONNECT 403) |

## 고칠 때

- **실측이 표와 다르면 표를 고친다** — 「마지막 실측」·「결과」 두 칸. 「묶음」은 다운님이 설정을 바꾼 뒤에만 바꾼다(지금 ↔ 예정).
- 새 도메인을 쓰기 시작하면 줄을 더한다 — 쓰는 작업과 축을 함께. 설정에 넣을 줄은 회신 ⑤로 다운님께(설정은 다운님 손).
- 2026-10-14 배포본 렌더 실측(지도 있는 카드 …20908 · …20879 펼침): 배포본이 부르는 바깥 호스트 = `kkokzip.com` · `cdn.jsdelivr.net` · Supabase 프로젝트 호스트(지금은 위 표 `neuaeexdxfkkcvyzsicb.supabase.co`) · `dapi.kakao.com` · `t1.kakaocdn.net` · `mts.kakaocdn.net` (+ 펼친 사진 `drive.google.com`) — 막힌 호스트 0.
