# 2026-12-07 — 코드·운영: 「세대 목록 상태」 소급(분석 완료 계열 · 관리 API 데이터 쓰기)

우편함 「코드·운영 — 「세대 목록 상태」 안 B DDL … + 소급(분석 완료분 · id별 나눔) …」 2. 사용자 화면 0(목록 RPC 반환형 그대로 · 화면이 아직 새 칸을 읽지 않음).

## 앞 단계

- PR #1463 squash 병합 `ff14564` (11:58 KST) → DB migrations apply 성공 · `zipfit_ops.schema_migrations` 에 `2026-12-07_01_unit_list_state.sql` 1행 · 칸 넷 있음.
- PR check 의 새 단계 「맞춤 규칙 재생」이 이 PR 에서 실제로 돌아 사본 정의 20/20.

## 규칙(대표 카드 = get_announcements_deduped 1,099 · 사슬 = get_announcement_round_chain_ids)

사슬의 분석 상태가 완료 계열(`완료%`)인 대표만 채우고, 사슬 id 전부에 같은 값을 쓴다.

- unit_list_state: 전세임대 → none(근거 NULL) · 「실주택을 공급하지 않고」 정책 문장 → none(그 행) · 세대 행 > 0 이고 일정 「대상주택게시」 → per_wave · 세대 행 > 0 → listed · 「관리 중인 주택(붙임」 → reference(그 행) · 「계약체결 당일 정해」/「순번에 따라 희망하는 주택을 지정」 → at_contract(그 행) · 어느 규칙에도 안 걸림 → NULL(0건).
- unit_fixed_at: none → NULL · 순번 문장 있음 → 계약(그 행) · 나머지 → 공고(근거 NULL).
- 사슬 겹침 id 220 — 값이 다른 겹침 0. 다른 대표의 사슬 안에 든 대표 76.

## 쓰기

- 고유 id 2,360 을 600 씩 네 요청(`update … from (values …) where unit_list_state is null`) — 600 · 600 · 600 · 560 = 2,360. 요청마다 1초 안팎(30초 끊김 0).
- 트리거: `updated_at` 이 바뀜(최근 15분 2,473 — 수집 포함) · `revised_at` 바뀜 0(원칙 10 — 규칙 칸을 건드리지 않음).

## 셈(대표 카드 기준 · unit_list_state · unit_fixed_at · 쓴 뒤 DB 실측 = 계획 셈)

- listed · 공고 — 전체 424 · 열린 40
- listed · 계약 — 전체 56 · 열린 6
- per_wave · 공고 — 전체 10 · 열린 0
- at_contract · 계약 — 전체 5 · 열린 3
- reference · 계약 — 전체 3 · 열린 2
- none · NULL — 전체 5 · 열린 5
- NULL(미분석) — 전체 596 · 열린 0

- 열린 56 = listed 46 · at_contract 3 · reference 2 · none 5 — 설계 표와 같다.
- 설계 표 listed 490 = 여기 listed 480 + per_wave 10(세대 행 있는 per_wave 를 listed 보다 앞에 둠).
- listed+계약 56 = 설계 셈 53 + 참고 목록 문장·순번 문장이 함께 있는데 세대 행이 있어 listed 로 간 카드 3.

## 확인

- 불변식 v3.37 위반 0 · 운영 점검(11:55 KST 실행 3444) 실패 0 · anon 목록 RPC 200 · 1,099행 · 1.8초 · anon 으로 새 칸 조회 200.
