# 2026-12-14 — 코드·운영 — 집계 셋 원공고 키: 정정 공고가 원공고를 앞서게

- 무엇을: 마이그레이션 `2026-12-14_04_deduped_sites_superseded_original_last.sql`. 정정 전 원공고(MYHOME `before_pblanc_id`로 가리켜진 행)를 뒤로 미는 정렬 키를 `created_at DESC` 앞에 붙였다.
  - `get_announcements_deduped`: `best_location` 1자리 · `best_schedule` array_agg 8자리(winner와 같은 `superseded_pblanc_ids` 키).
  - `get_announcement_sites`: `site_pick` 1자리(`get_announcement_blocks`와 같은 EXISTS 키). `tgt`는 한 announcement_id 안의 고르기라 정정 여부가 같아서 붙이지 않았다.
- 왜: 백로그 4368aaa7e15581c996d5 — 원공고 id가 정정본보다 큰 쌍이 62/62라 일정이 다른 정정이 오면 원공고 값이 이길 수 있다.
- 대조(읽기만 · 옛·새 정의 본문을 SELECT로 나란히): 목록 1109행 diff 0 · 단지(block_count ≥ 2 카드 162) 633행 diff 0.
- check: 불변식 v3.44 0 → 0 · anon 목록 0.97배 · 단지 1.00배 · md5 = rpc 사본.
- 우편함: 「코드·운영 — 집계 셋 원공고 키: 정정 공고가 원공고를 앞서게 (12-14)」.
