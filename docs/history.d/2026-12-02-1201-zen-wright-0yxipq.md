# 2026-12-02 — 코드·운영 마흔다섯째: 발송기 #마감 갈래 · GH 공지 목록 표 · 선순위 마감 다리 ⚠️ · 커트라인 unit_types 겹침 빼기

- 우편함 「코드·운영 — 마흔다섯째: 발송기 #마감 갈래(켜기 칸) · GH 공지 목록 표·수집 · 맞음 ∧ ⚠️ 없음 24시간 ⚠️ · 커트라인 unit_types 겹침 빼기」.
- 할 일 1 마이그레이션 2026-12-02_04 — `analysis_dispatch_config.cutoff_notice_enabled boolean not null default false`(상수 기본값 칸) + `analysis_dispatch_tick` #마감 갈래(wave_cutoff_targets ∩ lh_cutoff_notice_matches → 키 「<대표 ID> #마감」 · note = 공지 제목 · 게시일 · bbsSn · 켜기 참일 때만). 켜지 않음.
  파일 안 하위 트랜잭션 시험(끝에 예외로 되돌림): 켜기 거짓 몫 0 · 참 waiting 1 · ⚠️ 선순위 마감 행 뒤 dropped.
- 할 일 2 마이그레이션 2026-12-02_05 — 새 표 `gh_notice_rows`(RLS 켬 · 정책·권한 0 · service_role) + EF `collect-gh-announcements` collect 런마다 공지사항 목록 1쪽 GET 한 번(간격 2초 뒤 · 예산 없으면 건너뜀) upsert · 파서 `parseNoticeList`(시험 4 · 실물 1쪽 14행 · 고정 4) · 보안 허용 목록 한 줄.
- 할 일 3 `.github/health/ops-check.mjs` `lh_cutoff_notice` — 맞음 ∧ 그 카드가 아직 대상(⚠️ 선순위 마감 행 없음) ∧ 맞은 지 24시간 넘음 → ⚠️ · 대기열 진입 셈을 「 #마감」 키로 · `SIMULATE=cutoff_notice_stale`.
- 할 일 4 마이그레이션 2026-12-02_06 — `get_announcement_cutoff_rounds` 합친 unit_types 순서 유지 distinct(겹친 배열 22행 → 0 · 화면 대역 전후 바뀐 카드 0).
