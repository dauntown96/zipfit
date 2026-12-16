# 2026-12-16 — 건강 화면 점검: 카카오맵 SDK 요청 줄 + 「SDK 로드 실패」 단독이면 ⚠️ 경고(Ⓑ)

- 우편함 「1216 코드·운영 — 건강 화면 점검: 카카오맵 SDK 요청 응답을 결과 파일에 한 줄 + 「SDK 로드 실패」 단독이면 ⚠️ 경고로(Ⓑ)」 · 계기 #1567(5ea5375) 뒤 console fail 여섯 번째(12-16 09:52 · 09:58 · 14:41 — 이슈 #1637 · #1646).
- `.github/health/screen-check.mjs`만 고침(index.html 0 · DB 0 · 사용자 화면 0).
  - `dapi.kakao.com/v2/maps/sdk.js` 요청마다 상태 코드 또는 실패 사유 · 걸린 시간 · 연 쪽을 결과 파일 `extra.kakao_sdk`에 남김(주소는 쿼리 뺌 · 처음 10건) + 항목 `kakao_sdk`(ℹ️ 기록만) 한 줄.
  - 콘솔 오류가 화면의 「카카오맵 SDK 로드 실패」 줄뿐이면 `console`을 ❌ 대신 ⚠️(`extra.console_sdk_only = true`) · 다른 줄이 끼면 종전대로 ❌ · 줄을 빼지 않음.
  - 기존 키(`console_errors` · 항목 id `console`)는 그대로 · 키만 더함.
