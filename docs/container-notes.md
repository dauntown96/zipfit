# 컨테이너 메모 — 그 일을 할 때만 쓰는 것

> 2026-12-02 `CLAUDE.md` 「🧰 컨테이너 환경 메모」에서 옮김(우편함 「코드·운영 — 마흔여섯째」 5 · 다이어트). 매 세션 행동을 바꾸지 않고 그 작업(hwp 변환 · Drive 작은 파일 · Notion 파일 올리기 · 국토부 실거래 API)을 할 때만 쓰는 줄이다.
> 🔴 매 세션 지키는 줄(비밀값 · DB 쓰기 경로 · juso 좌표 · `CLAUDE.md` 고치는 도구 등)은 `CLAUDE.md`에 그대로 있다.

- 🔵 **hwp → hwpx는 `python-hwpx`의 `hwpx.hwp5.package.convert(바이트)` → `to_hwpx_bytes(결과.files)`**(run 182 ② 제안 · claude.ai 채택). ⚠️ 모듈 경로는 `hwp5.package`가 아니라 `hwpx.hwp5.package`다(2026-10-12 실측 · 2026-10-13 같은 `/usr/bin/python3`에서 `convert` 있음 재확인).
- ⚠️ **Drive `download_file_content`는 약 14KB 이하 작은 파일을 파일로 떨어뜨리지 않고 대화로 들인다**(B51 원주문막1 평면도) — base64를 되살릴 수 없어 판독 불가다. 서브에이전트에 맡기거나 다른 경로(`fetch-attachment` 등)로 받는다.
- 🔵 **Notion 파일 업로드가 된다**(2026-10-08 실측 18/18 — 환경 네트워크 허용에 `api.notion.com` 추가 뒤 · 그 전 세션은 프록시 403이었다): `notion-create-file-upload`로 받은 업로드 URL에 multipart POST · 🔴 mp4는 `video/mp4`를 명시한다 · 업로드 URL은 약 23분 산다.
- **국토부 아파트 전월세 실거래 API** — 컨테이너 환경변수 `MOLIT_RENT_API_KEY`(이름만 적는다) · `https://apis.data.go.kr/1613000/RTMSDataSvcAptRent/getRTMSDataSvcAptRent`(`LAWD_CD` 5자리 · `DEAL_YMD` YYYYMM) · 🔴 **전북은 새 코드 `52xxx`**(군산 `52130` — 2026-08 totalCount 293, B51 실측) · 금액은 만원 단위 쉼표 문자열(`deposit`·`monthlyRent`).
