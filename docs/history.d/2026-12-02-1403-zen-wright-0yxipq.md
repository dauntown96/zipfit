# 2026-12-02 — 코드·운영 마흔여덟째: 발송기 #마감 갈래 켜기 · CLAUDE.md 우편함 당번 줄 걷기

- 우편함 「코드·운영 — 마흔여덟째: 발송기 #마감 갈래 켜기(cutoff_notice_enabled = true 한 줄) · CLAUDE.md 우편함 당번 줄 걷기(전달 문구 방식 종전대로)」(다운님 reverify v5.15 · 루틴 v2.29 교체 13:41 KST 뒤).
- 할 일 1 — 착수 때(14:03 KST) 대기열 done 248 · dropped 2 · sent·claimed 0 · 도는 회차 0 · `lh_cutoff_notice_matches` 0 · `wave_cutoff_targets()` 0.
- 할 일 2 — 관리 API 데이터 쓰기 한 줄 14:03 KST: `update analysis_dispatch_config set cutoff_notice_enabled = true where id = 1 and cutoff_notice_enabled = false` · 반환 행에서 다른 칸(enabled · grace · max_wait · batch_size · wave_notice_enabled · lh_file_mode · attachment_change_enabled · supplement_enabled · updated_at) 그대로.
- 할 일 3 — 다음 발송기 틱 뒤 대기열 「 #마감」 키 0(맞음 0이라 정상).
- 덧 2(4′) — `CLAUDE.md` 원칙 14 「우편함 당번」 줄 → 「우편함 집기 = 다운님 📤 전달 문구」(다운님 13:57 — 당번 · 「우편함」 한 단어 방식 되돌림) · 정본 라우팅 「요청서·회신」 행의 당번 꼬리를 같은 꼴로. 「우편함 당번」 0 · 「착수 시각」 3 남음.
