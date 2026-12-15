# 2026-12-15 — 판 D 지도 단지 점 자료를 DB 함수로 — 2부 화면 받기 길

- 우편함 「코드·운영 — 판 D 지도 단지 점 자료를 DB 함수로 …」(4378aaa7-e155-8104-857c-f331cd6ad755) 2부 · 1부 DB 함수는 #1616(fa700e4 · DB 적용 11:17 KST).
- index.html zf3CxLoad: housing_units(세대 행마다 한 줄 · 120개씩) → complex_geo(150개씩) 두 단계를 rpc/get_map_complex_points 한 번(POST · order=c · 1000행 쪽수)으로. 그리는 코드(zf3MapPaint)는 그대로.
- sw.js CACHE_NAME v394 → v395(원칙 9).
- 전후(로컬 Chromium · main ↔ 가지 · 목록 RPC = 운영 anon 응답 캐시(stubListRpc) · 같은 함수 zf3CxLoad 를 열린 공고 → 마감 포함 순으로 부름 · 비교 = 단지 | 공고 수 | 화면 좌표 toFixed(2) 정렬 md5):
  - 열린 공고 58건 점 351 = 351 · 해시 같음 / 마감 포함 1,115건 점 2,936 = 2,936 · 해시 같음 · 페이지 오류 0.
  - 요청 수(두 경우 합): housing_units 16 + complex_geo 21 = 37 → get_map_complex_points 4.
  - anon REST 실제 요청(열린 58건): 본문 64.2KB → 29.7KB · 전송(gzip) 10.9KB → 7.3KB · 요청 2 → 1. 마감 포함: 본문 572.5KB → 256.1KB · 전송 95.3KB → 60.8KB.
