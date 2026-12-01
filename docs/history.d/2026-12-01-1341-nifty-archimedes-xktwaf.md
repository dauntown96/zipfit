# 2026-12-01 — 코드·운영 서른아홉째: 주간 워크플로 pg_cron 발송 · analysis_status_done search_path · 사전 dict_n · 모수 이동 · 커트라인 site_label · 점검 줄 셋

우편함 「코드·운영 — 서른아홉째」(4298aaa7e155813c9f0df734b006e6f2) · 사용자 화면 변경 0 · index.html·sw.js 0.

- 0장: `schedule:` 워크플로 셋 — dict-gap(월 01:17 UTC) · dictionary-recheck(화 01:33 UTC) · health-ops(2시간 · pg_cron 정본의 예비). 11-30 16:03 UTC 뒤 저장소 전체 schedule 실행 0(dict-gap 마지막 11-30 09:54 · dictionary-recheck 0회). Vault `github_actions_dispatch_token`(Actions 읽기·쓰기)이 저장소 워크플로 전부에 닿아 새 토큰 0.
- 할 일 1 — `public.ops_workflow_dispatch(text)`(허용 목록 dictionary-recheck.yml · dict-gap.yml · 입력 trigger=pg_cron) + cron `zipfit-dictionary-recheck-dispatch`(화 01:33 UTC) · `zipfit-dict-gap-dispatch`(월 01:17 UTC)(마이그레이션 `2026-12-01_04`) · 두 워크플로 머리 `gate` — pg_cron·schedule 실행만 「오늘(KST) 다른 실행이 성공·진행 중」이면 건너뜀 · docs/cron-jobs.sql · ops-check EXPECTED_JOBS 두 줄.
- 할 일 2 — `analysis_status_done` 에 `SET search_path TO ''`(마이그레이션 `2026-12-01_03`).
- 할 일 3 — docs/dictionary/scoring-max-points.sql 결과를 {rows, dict_n} 로 · dict_n = 국민임대 + 매입임대 공고 수 127(78 + 49) · 기준선은 그 파일만.
- 할 일 4 — scripts/dictionary-recheck.py `-- dict_scope: open_cards` 표지 파일의 「줄어듦」 → 「모수 이동」(알림 밖) · move-in-date 에 표지 · 시험 10/10.
- 할 일 5 — `get_announcement_cutoff_rounds` 끝 칸 `building_name`(그 행이 이어진 카드 세대 단지명 · 앞뒤 공백 뗀 것 = 단지 모양 블록의 site_label)(마이그레이션 `2026-12-01_05` · drop 뒤 create · 권한 같게). 요청의 site_label 을 get_announcement_sites 로 냈더니 PR check anon 0.67 → 1.18초(1.76배 ❌)라 같은 값의 세대 단지명으로 바꿈 — 450ms · 기존 칸 md5 같음 · 단지 모양 카드 16장 105행 중 97행이 블록 site_label 과 같음(8행은 …21008 다른 회차 「(N개동)」 단지 — 블록 없음) · …21034 「김해진영 휴먼시아 6단지」 → 「김해진영6」.
- 할 일 6 — ops-check `done_wait_left`(⚠️ · 지금 0) · `myhome_root_url`(ℹ️ · 30일 새 묶음 > 2 면 ⚠️ · 지금 안양도시공사 2행·1묶음) · block-line 결과에 `no_number_ids`.
