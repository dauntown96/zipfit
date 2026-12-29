# 2026-12-29 — 단지 9815 핀을 LH 공고 지도 좌표로 · 로컬 렌더 대역을 다른 읽기까지 넓힘(안 A)

우편함 「1229 코드·운영 2」. 다운님 승인 2026-12-29. DDL 0 · 화면 파일(index.html · sw.js) 변경 0.

## 일 1 — 단지 9815(진주가좌) 핀 · 운영 데이터 쓰기 한 행

- `complex_geo` id 3919: source juso → lh_page · 좌표 = `complex_lh_coords`(공고 2015122300020575 탭 0) 값 · ent_x · ent_y · road_address · bd_nm · bd_mgt_sn · adm_cd · rn_mgt_sn · udrt_yn · buld_mnnm · buld_slno 비움 · source_url = LH 공고 페이지 · note 에 까닭 · matched_from 그대로.
- 까닭: juso 가 도로명 「진주대로 501」을 대학 캠퍼스 건물로 잡아 단지에서 약 770m 어긋났다. 주소 칸은 이미 있는 lh_page 18행 가운데 17행이 비워 둔 꼴에 맞췄다.
- 바뀐 행 1 · 다른 3,941행 지문 같음. 되돌리기 전용 시험에서 좌표 채움 대상(refill · 단지)에 다시 들지 않음을 먼저 봤다.
- **되돌리기**(좌표 값은 적지 않는다 — source 를 juso 로 돌리고 좌표를 비우면 `complex-geo-fill` 이 다음 런에 주소정보에서 다시 받는다 · 시험에서 refill 대상 1 확인):

```sql
update public.complex_geo set source = 'juso', lat = null, lng = null, ent_x = null, ent_y = null,
  road_address = '경상남도 진주시 진주대로 501 (가좌동)', bd_nm = '경상국립대학교 가좌캠퍼스', bd_mgt_sn = '4817013100101820001098868',
  adm_cd = '4817013100', rn_mgt_sn = '481702332003', udrt_yn = '0', buld_mnnm = 501, buld_slno = 0,
  source_url = 'https://business.juso.go.kr/addrlink/addrLinkApi.do · https://business.juso.go.kr/addrlink/addrCoordApi.do',
  checked_at = '2026-12-28 03:08:04.514028+00',
  note = 'juso 정확 결과 1건 · 좌표 juso_coord · 키워드 road_key 꼴 · 자동 채움 complex-geo-fill 단지 단위(2026-12-28 12:08 KST)'
where id = 3919;
```

## 일 2 — `scripts/render-list-stub.mjs`

- 로컬 렌더 한 바퀴(첫 화면 → 공고 목록 → 카드 2장)의 운영 요청: 목록만 대역일 때 93건 중 이용 기록 3을 뺀 90건이 운영으로 갔다(목록 1 포함). 이제 받아 둔 것이 있으면 다음 바퀴부터 0건이다(다른 프로세스로 열면 좌표 응답이 있는 카드에서 1건쯤).
- 받아 두는 것 = anon 으로 부른 `GET /rest/v1/<표>` 와 `rpc/get_*` 의 200 · 206 응답(30분). 로그인 요청 · 쓰기 · Edge Function · 개인 표는 손대지 않는다. 좌표가 든 응답은 파일로 쓰지 않고 그 프로세스 메모리에만 둔다.
- 받은 시각 = `info.reads.oldest/newest` · 한 줄 요약 `stubSummary(info)`. 끄는 값 = `ZIPFIT_RENDER_LIVE=1`(전부 운영) · `ZIPFIT_RENDER_READS=0`(목록만 대역) · 옵션 `maxAgeMin: 0`(다시 받음).
- 정기 화면 점검(screen-check · 퍼즈 · 페르소나 여정)은 끔 값으로 고정 — 재는 값과 판정 기준은 그대로다.
- 만들다 고친 것: `route.fetch` 로 받으면 공고 id 를 길게 늘어놓은 주소에서 「Header overflow」로 실패해 카드의 「누가」 줄이 비었다 → 처음 요청은 브라우저가 그대로 보내고 응답을 옆에서 담는다.
