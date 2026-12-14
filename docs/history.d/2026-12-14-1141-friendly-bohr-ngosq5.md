# 2026-12-14 — #1563 A′ 카카오맵 SDK 지연 주입

- 계기: health-screen #1562·#1563 — 러너에서 `dapi.kakao.com/v2/maps/sdk.js`가 60초 응답 없음 → 점검 첫 열기(waitUntil load) 시한 초과 · 목록 요청 0.
- 원인: `index.html` `<head>` 21행 동기 script. SDK가 멈추면 문서 파싱·그리기·load가 모두 멈춘다 — 점검만이 아니라 이용자도 그 시간 빈 화면.
- 고침(다운님 승인 2026-12-14 11:34 · 꼭집 채널 경유): 21행 script 걷음 → `loadKakao()` 첫 호출 때 `ZF_KAKAO_SDK`를 async script(`#zfKakaoSdk`)로 붙임. 10초 넘기거나 script 오류면 종전 문구로 실패하고 약속을 비워 다음 지도 열기 때 다시 기다린다. `sw.js` CACHE_NAME v381 → v382.
- 로컬 렌더(routeKkokzip + stubListRpc · 390폭):
  - 평소: 나주용산1(…21159) 지도 조각 7~9 · 이름표 · 끝 5.5초(main 6.3~7.0초) · 첫 load 281ms(main 753~1083ms) · …20357 주소 좌표 출처 줄 있음.
  - sdk.js 응답 없음: 브랜치 첫 화면 load 273ms · 카드 20 · 로그인 단추 있음 · 첫 화면 SDK 요청 0 · 상세 지도 칸만 「📍 지도를 불러올 수 없어요」(12초) / main은 page.goto 60초 시한 초과 — #1563 재현.
  - sdk.js 막음(abort): 첫 화면 같음 · 지도 칸 같은 실패 문구 · SDK 요청 2(실패 뒤 다시 열기 1회) 뒤 멈춤.
- 사용자에게 보이는 변화: 평소 0(상세 지도가 SDK를 그때 받음 — 측정상 늦지 않음) · 카카오 장애 때 빈 화면 → 지도 칸만 실패 문구.
