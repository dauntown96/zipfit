## DB 변경 PR 체크 — 통과

- 변경 파일 199개 · 적용 기록 198개 · **이번에 적용될 것 1개**: `2026-12-14_03_blocks_superseded_original_last.sql`
- 되돌리기 전용 실행: HTTP 400 · 35723ms
- ✅ 실측 표 다시 쓰기 0 — 적용 전·후 relfilenode 같음(public · zipfit_ops 표·구체화 뷰)
- ✅ 운영 DB 지문 전후 같음 `6d9f1af5b60c…` — 체크가 DB를 바꾸지 않았다
- ✅ 불변식 v3.43 위반 0 → 0
- ✅ anon 역할 전 22ms(26·22·21) · Function Scan → 후 18ms(18·17·22) · Function Scan · **0.82배** · 2행 — `select * from get_announcement_blocks('2015122300021192')` (한도 3000ms · 실패 = 1.5배 넘음 ∧ 100ms 넘게 늘어남 · 중앙값 3회)
- ✅ anon 역할 전 51ms(53·51·51) · Function Scan → 후 37ms(37·37·43) · Function Scan · **0.73배** · 2행 — `select * from get_announcement_sites('2015122300021192')` (한도 3000ms · 실패 = 1.5배 넘음 ∧ 100ms 넘게 늘어남 · 중앙값 3회)
- ✅ anon 역할 전 21ms(23·21·21) · Function Scan → 후 17ms(16·17·17) · Function Scan · **0.81배** · 4행 — `select * from get_announcement_blocks('2015122300020726')` (한도 3000ms · 실패 = 1.5배 넘음 ∧ 100ms 넘게 늘어남 · 중앙값 3회)

| 함수 | | 적용 뒤 모습(되돌리기 전용 트랜잭션 안) |
|---|---|---|
| `get_announcement_blocks` | ✅ | md5 607584ac… = rpc 사본 · ACL·SECURITY DEFINER = 선언 |
