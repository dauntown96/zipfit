# 2026-12-08 — 코드·운영 12-08 묶음: 12-07 장치 문서 연쇄 · 운영 점검 정리 다섯 · 단지 좌표 조사

우편함 「코드·운영 — 12-08 묶음」(4308aaa7e15581eba8fece940fbdc31a). 화면 0 · index.html·sw.js 0 · DB 데이터 쓰기 0 · DDL 0.

## ① 12-07 장치 문서 연쇄
- Notion ② DB 구조: 새 단원 「announcements 세대 목록 상태 칸 — unit_list_state · unit_fixed_at · 근거 정책 행 둘」(칸 넷 뜻 · 채우는 함수 unit_list_state_eval / unit_list_state_fill / zipfit_ops.unit_list_state_fill_pending).
- Notion ⑩-1 「수집 크론은 언제 도나」 표 · ⑥ 「반영」 단원: zipfit-unit-list-state-fill(jobid 86 · '43 * * * *') 줄.
- docs/cron-jobs.sql: zipfit-unit-list-state-fill 의 jobid ? → 86.
- docs/network-allowlist.md: 「꼭집 조사」 환경 줄(Full · 비밀 비움 · 조사 회차만).
- docs/ops-check-backlog.md 14위: 판정 칸이 이미 있음(다운님 2026-11-30 09:40 유지) — 고칠 것 0.
- PR #436(Dependabot setup-node v7 · upload-artifact v7): screen 실패는 Dependabot PR에 SUPABASE_ACCESS_TOKEN 이 없어서(bump 탓 아님) — 같은 13줄(7파일 · setup-node 5 · upload-artifact 8)을 이 가지에 흡수하고 #436 은 흡수로 닫음. PR #1033 은 #1088 로 흡수됐으니 닫음.

## ② 운영 점검 정리 다섯
- source_units_diff(page-units.mjs): 묶음에 ⚠️ 면적·주택형 정책 행이 있는 값 다름은 ⚠️ 대신 ℹ️ 「알림 있음」. 같은 재료(…021066 포함) main warn 1 → 가지 info(⚠️ 0 · 알림 있음 1).
- unit_facts_note(새 ℹ️): facts 원소가 extra_note 에 없는 행 셈. 첫 값 열린 카드 모집예비자수 44/183(10공고) · 대기예비자수 0/59.
- complex_round_unlinked(새 ℹ️): 같은 complex_id 열린·닫힌 제목 키 쌍 중 회차 링크 없는 쌍. 첫 값 쌍 29 · 링크 없음 21(열린 키 12).
- a11y.mjs: 처음 보는 대비 미완 꼴은 손 측정(handContrastInPage — 계산 색 · 조상 바탕 겹침 · 4.5/3:1)으로 통과면 ⚠️ 아님. 배포본 실측 갈래 92 중 ok 76 · low 0 · 못 셈 75. 머리 주석에 playwright 판 쓰는 법.
- unit_note_waitlist 행 걷음 — v11.15 설치본 확인 · 「별도 존재」는 unit_note_ours 값 끝 한 칸으로 0 감시(지금 0행).
- 시험: page-units 10 · a11y-compare 8(새 파일) 통과.

## ③ 조사(읽기만)
- 좌표 없는 단지 34 갈래: A 10(시도 때 키워드에 시군구 없음 → 'none' 30일 막힘) · B 1(천안시 ↔ 천안시 서북구) · C 4(원문 띄어쓰기로 road_key 잘못) · D 1(원문 오탈자) · E 2(juso 0) · F 5(좌표 API 빈 값) · G 10(세대 행 0 고아 단지) · H 1(분석 묶음 18 알려진 건). 열린 카드 걸린 단지 8.
- …21116 고흥도양 18행: 지번 주소라 road_key NULL 은 설계대로 · 좌표 시도 키워드에 「1164-1일원」이 남아 juso 0 → complex-geo-fill keywordOf 가 번지에 붙은 「일원」도 걷게 고침(시험 셋 더함). 'none' 기록 1행이 01-02까지 다시 시도를 막음 — 지우기는 데이터 회차 몫.
- 지도: initMapForHouse 가 matched_from → complex_id(byCid · 2026-11-22) → 카카오 → 시군구 중심 순. 판 L #1319 는 11-30 판 L 가지(modest-bardeen)에 머지돼 들어감.
