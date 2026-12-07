# 성능·전송량 기준선 — 2026-12 (배포본 v370 · 12월 재편 전 · 세 번 중앙값)

우편함 「코드·운영 — 12월 재편 전 성능·전송량 기준선 1회(배포본 v370 · 첫 화면·공고 탭·상세 · 390 느린 망) …」 할 일 1. 표시층 B(#1459) 병합 **전** 마지막 기준값이다. B 병합 뒤 아래 「다시 재는 법」 그대로 다시 재서 견준다. 고친 것은 없다.

## 조건

- 대상: 배포본 `https://kkokzip.com/`(`sw.js` `CACHE_NAME = 'zipfit-v370'` — 저장소 main `07661d0`과 같음)
- 잰 때: 2026-12-07 14:21~14:25 KST(05:21~05:25 UTC) · 같은 명령 세 번 · 값은 세 번의 중앙값
- 도구: `scripts/perf-baseline.mjs`(2026-11 판과 같은 스크립트 · 고침 0) + `chrome-devtools-mcp@1.10.1` · `@modelcontextprotocol/sdk@1.20.2`(버전 고정 · 저장소 밖 임시 폴더)
  - 옵션: `--headless` · `--isolated`(빈 프로필 = 빈 캐시 첫 방문) · `--no-usage-statistics` · `--no-performance-crux` · `--viewport 390x844` · `--no-page-id-routing`
  - 브라우저: Playwright Chromium `/opt/pw-browsers/chromium-1243/chrome-linux64/chrome` · 컨테이너 프록시 경유
  - 🔴 `--slim`은 쓰지 않았다 — 1.10.1 slim에는 망 늦추기(`emulate`)·신뢰 클릭(INP)·trace(LCP·CLS·바이트)가 없다(2026-11 판과 같은 까닭).
- 기기: 390×844 · CPU 늦추기 없음.
- 망: **Slow 4G**(도구 기본 사전값 이름 그대로) 하나. 🔴 2026-11 판은 「늦추기 없음」·「Fast 3G」였다 — 망이 달라 LCP를 그대로 견주지 않는다(바이트·요청 수는 망과 무관하게 견줄 수 있다).
- 화면: ① 첫 화면(빈 캐시 첫 방문 · 30초 기다림) ② 「공고」 탭 누름(도구 `click`) ③ 상세 하나 — 검색 칸에 「서울가좌」(trace 밖) → 카드 「서울가좌,휘경 행복주택 … 상세 보기」(…21145) 누름 · 세 번 모두 펼친 상세 칸 있음 확인.
- 이용 기록 막기: `initScript`가 `/rest/v1/usage_events`만 바깥으로 안 보낸다(201 빈 응답) — 이용 기록 0행.
- 바이트: trace 원본 `ResourceFinish.encodedDataLength`(헤더 포함 압축 전송량)의 요청별 합.

## 다시 재는 법

```bash
D=$(mktemp -d) && (cd $D && npm init -y >/dev/null && npm i --no-audit --no-fund chrome-devtools-mcp@1.10.1 @modelcontextprotocol/sdk@1.20.2) && for n in 1 2 3; do node scripts/perf-baseline.mjs --cdm $D --out $D/out$n --net 'Slow 4G' --detail 2015122300021145 --detail-word 서울가좌; done
```

값은 `<out>/Slow4G/summary-{load,tab,detail}.txt`의 「Metrics (lab / observed)」(LCP · CLS · INP · LCP 쪼갬)과 `<out>/result.json`(요청 수 · 전송량 · 상위 10)에서 읽어 세 번의 중앙값을 낸다.

## 값(Slow 4G · 세 번 중앙값 · 괄호 = 세 번 값)

| 화면 | LCP | CLS | INP | 요청 | 전송량 |
| --- | --- | --- | --- | --- | --- |
| 첫 화면(빈 캐시 첫 방문) | 8,888 ms(8,888 · 9,048 · 8,397) — TTFB 854 · 렌더 지연 7,926 | 0.09(0.09 · 0.09 · 0.09) | — | 60 | 1,501,979 B(1,502,232 · 1,501,768 · 1,501,979) |
| 공고 탭 누름 | — | 0.00 | 13 ms(13 · 14 · 13) | 0 | 0 B |
| 상세 열기(…21145) | 53 ms 누른 뒤(53 · 51 · 61) | 0.00 | 53 ms(53 · 51 · 62) | 59 | 569,839 B(569,839 · 570,673 · 569,839) |

- 첫 화면 도구 insight: Cache · RenderBlocking(예상 절감 FCP·LCP 1,625 ms — 가운데 회차) · LCPBreakdown · CLSCulprits · NetworkDependencyTree · DOMSize · ThirdParties · ForcedReflow.
- 공고 탭 누름은 네트워크 0 — 목록은 첫 화면에서 받는다.

## 2026-11 판(v341)과 견줄 수 있는 것

- 첫 방문 전송량 2,005,947 B → 1,501,979 B(−503,968 B · −25%) · 요청 60 → 60. 큰 차이는 🔵 **`index.html` 두 번째 받기(456,300 B)가 사라졌다**(이번 trace 세 번 모두 `kkokzip.com/index.html` 요청 0) · 목록 RPC 328,845 → 233,403 B.
- 첫 화면 CLS 0.76(보통) · 0.74(Fast 3G) → 0.09(Slow 4G) — 망이 달라 같은 축은 아니지만 「나쁨」 문턱(0.25) 아래로 내려왔다.
- 상세는 공고가 다르다(…21132 → …21145) — 견주지 않는다.

## 첫 방문 상위 10 요청(가운데 회차 · 전송 바이트)

| # | 바이트 | 요청 |
| --- | --- | --- |
| 1 | 489,657 | `https://kkokzip.com/`(문서) |
| 2 | 233,403 | `rpc/get_announcements_deduped`(목록 RPC) |
| 3 | 223,626 | `fonts/kkokzip-led-700.woff2` |
| 4 | 138,997 | `fonts/kkokzip-sans-400.woff2` |
| 5 | 127,492 | `fonts/kkokzip-sans-700.woff2` |
| 6 | 68,836 | `announcement_policies?select=id,announcement_id,category,seq,…` |
| 7 | 47,068 | `cdn.jsdelivr.net/npm/@supabase/supabase-js@2.112.3/dist/umd/supabase.js` |
| 8 | 32,192 | `announcement_apply_routes?select=announcement_id,route,site_t…` |
| 9 | 19,003 | `announcements?select=announcement_id,title,url,apply_end&…` |
| 10 | 15,982 | `announcement_schedule?select=announcement_id,stage,scope_text…` |

## 상세 열기 상위 10 요청(가운데 회차)

| # | 바이트 | 요청 |
| --- | --- | --- |
| 1 | 93,716 | `announcement_policies?announcement_id=in.(…)`(상세 정책 행 — 사슬 id 여럿) |
| 2 | 43,663 | `complex_geo?select=matched_from,complex_id,lat,lng&lat=not.is…`(쪽 1) |
| 3 | 42,478 | `complex_geo?…`(쪽 2) |
| 4 | 41,298 | `complex_geo?…`(쪽 3) |
| 5 | 34,898 | `t1.kakaocdn.net/mapjsapi/js/main/4.5.31/kakao.js` |
| 6 | 33,330 | 지도 타일 |
| 7 | 33,267 | 지도 타일 |
| 8 | 32,590 | 지도 타일 |
| 9 | 31,106 | 지도 타일 |
| 10 | 30,419 | 지도 타일 |

## 이 값을 읽을 때

- 실험실 값 · 컨테이너는 해외 출구 + 프록시 경유라 TTFB에 한국 사용자보다 긴 왕복이 들어 있다. CrUX(필드)는 「데이터 없음」.
- 세 번의 흔들림: 첫 화면 LCP 8,397~9,048 ms(±4%) · 바이트 ±0.03%. B 병합 뒤 견줄 때 LCP가 ±10% 안이면 흔들림으로 본다.
- `complex_geo` 세 쪽(127 KB)은 상세마다 같은 전 단지 좌표 목록을 받는 꼴이다(2026-11 판도 세 쪽).
