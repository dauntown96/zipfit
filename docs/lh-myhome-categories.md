# LH·MYHOME 수집 API 카테고리 실측표

> 2026-12-02 `CLAUDE.md`에서 옮김(우편함 「코드·운영 — 마흔여섯째」 5 · 다이어트 — 매 세션 행동을 바꾸지 않는 참고표). LH 쪽 수집 파라미터를 만지거나 「카테고리 다 커버되나」를 재점검할 때 먼저 읽는다.
> 구현 사실의 정본은 Notion ⑩ 「수집」 · 이 파일은 실측 기록이다.

## 카테고리 표 (2026-07-12 전수조사)

> 카테고리 '39' 누락 사건(공공분양·신혼희망타운 전체가 LH 수집에서 빠져있었음) 이후, LH API가 실제로 제공하는 `UPP_AIS_TP_CD` 전 구간(01~99 샘플링)을 직접 조회해 확정한 목록. **다음에 LH 쪽 수집 파라미터를 만지거나 "카테고리 다 커버되나?" 재점검할 때 이 표를 먼저 대조할 것.**

| UPP_AIS_TP_CD | 내용 | 수집 여부 |
|---|---|---|
| `01` | 토지(부지 매각/임대) | ❌ 제외(주택 아님, 서비스 범위 밖) |
| `05` | 분양주택(일반 매각·잔여세대 등, **2026-08-11 실측 30건** — 현행 수집 윈도우(오늘-90일)와 동일 조건 기준) | ❌ **보류 확정(분양 분석 확장 시점까지)** — 상세 근거는 Notion L1 참고 |
| `06` | 임대주택(행복주택/국민임대/영구임대 등 일반임대) | ✅ 수집 중 |
| `13` | 매입임대 | ✅ 수집 중 |
| `22` | 분양·(구)임대상가(입찰) | ❌ 제외(상가, 주택 아님) |
| `39` | 공공분양(신혼희망타운) | ⚠️ **부분 수집** — `AIS_TP_CD_NM`에 '분양' 포함 시 `fetchNoticeList()`에서 필터 배제. 행복주택 계열만 유입(2026-07-12 추가) |
| 나머지(02,03,04,07~12,14~21,25,30,35,40,45,50,99 등) | 전부 빈 목록 확인 | — |

- 🔴 **`collect-announcements`의 `?mode=probe`는 DB에 한 줄도 쓰지 않고 원본 응답을 보여준다**(`collection_run_log`에도 안 남는다). ⚠️ **페이지 파라미터가 소스마다 다르다 — LH 목록은 `page`, MYHOME은 `mh_page`다**(2026-09-18 실측: `page`로 6회 불렀더니 전부 1쪽이 돌아왔다). `net.http_post`로 Vault `cron_secret_v2`의 `x-cron-secret`을 실어 부른다.
- 조회 방법: `net.http_get()`로 `UPP_AIS_TP_CD`를 하나씩 바꿔가며 `PG_SZ=1`로 호출 → `dsList` 비어있는지/`ALL_CNT` 확인. `collect-announcements`의 `fetchNoticeList()` 카테고리 루프(`for (const tp of [...])`)와 항상 대조.
- **MYHOME(`HWSPR02/rsdtRcritNtcList`) 특성**: 카테고리 파라미터 자체가 없어(`fetchMyHome()`가 항상 전량 수집, 페이지네이션 캡 2000건으로 충분) 우리 쪽 수집 파라미터 문제는 없음. 🔴 **`totalCount` 실측: 2026-07-12 270 → 2026-09-18 530**(옛 값을 지우지 않고 이력으로 둔다 — 늘어나는 추세 자체가 관측이다). 다만 MYHOME 자체 데이터셋이 LH보다 훨씬 작음(2026-07-12 기준 고유 공고 약 130건, 약 1년 롤링 윈도우) — LH가 지역본부별로 훨씬 많은 개별 공고를 올리는 반면 MYHOME은 그 중 일부만 큐레이션해서 보여주는 구조로 추정됨. **"LH만 있음" 그룹이 훨씬 많은 것(296 vs MYHOME만 36 — 2026-07-12 실측)은 우리 수집 로직 버그가 아니라 두 소스의 태생적 커버리지 차이**(LH 샘플 20건 전수를 MYHOME API에 직접 대조해 전부 없음을 확인 — 2026-07-12).
- **LH 수집 창은 둘이다**(2026-10-11 · 3-B ①): `fetchNoticeList(tps, win)` — `main` = 게시 90일 안(종전) · `long` = 게시 91~365일 전 ∧ 마감이 오늘 이후(상시·수시모집 — 종전에는 LH 행이 안 생겨 MYHOME 단독으로만 보였고 첨부를 못 받았다). 장기 창 공고의 상세조회는 정기 창 활성 다음 순위다(캡 90은 그대로). 365일보다 오래 게시된 열린 공고는 여전히 창 밖이다. 확인은 `?mode=probe&win=long&tp=06`.
- **SH(서울주택도시개발공사, 2026-08-19 신설)**: API가 아니라 `housing.seoul.go.kr/site/main/sh/publicLease/list` **HTML 목록 스크래핑**이다(robots 전면 허용 확인). 별도 EF `collect-sh-announcements`가 담당하며 `collect-announcements`와 합치지 말 것 — LH 상세조회 90칸 슬롯이 이미 포화라 잠식하면 안 된다. 컨테이너에서 `housing.seoul.go.kr`·`www.i-sh.co.kr`이 열렸는지는 `docs/network-allowlist.md`가 정본이다 — EF가 실제로 무엇을 긁는지는 종전대로 EF의 `?mode=probe`를 `net.http_post`로 호출해 확인할 것. **스케줄**: pg_cron jobid 8 `zipfit-collect-sh-announcements`, 등록값 `0 0,3,6,9 * * *`(UTC) = **09:00/12:00/15:00/18:00 KST 1일 4회**, `?mode=collect` 호출.
- **재발방지 체크리스트(신규 소스/카테고리 추가 시)**: (1) 이 표에 없는 새 카테고리를 추가하기 전, 위 조회 방법으로 `01~99` 재스캔해 빠진 코드가 없는지 확인 → (2) 새 코드 추가 시 이 표도 함께 갱신 → (3) 추가 직후 `SELECT title, b.announcement_id AS old_id FROM announcements a JOIN announcements b ON b.title=a.title AND b.announcement_id<>a.announcement_id WHERE a.created_at > <추가시각> AND a.source='LH'` 패턴으로 고아화 재발 여부 즉시 전수 확인(2026-07-12 인천계양A3 고아화 사고 때 쓴 쿼리, 이번에 `eligibility_criteria`/`announcement_policies`/`housing_units`가 그룹조회로 전환돼 있어 앞으로는 자동 방지되지만 새로운 단일-ID 조회 로직을 추가할 경우 재확인 필요)
