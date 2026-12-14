# 2026-12-14 — 블록 RPC: 정정 전 원공고를 정정본 뒤로(하남 장기전세 세대 표기)

- 계기: 하남 장기전세 `2015122300021192` 묶음에서 정정 전 원공고 MYHOME `21661_1/_2`(세대 0)와 정정본 `21662_1/_2`(세대 3 · `before_pblanc_id='21661'`)가 `created_at`까지 같아, `get_announcement_blocks`의 꼬리키 `id DESC`가 원공고를 골랐다 → 화면 「단지 구분 전 전체」.
- 고침: `multi_blocks`·`single_repr` 정렬에 키 하나 — 같은 묶음의 다른 MYHOME 행이 `before_pblanc_id`로 이 행의 pblancId(첫 토막)를 지목하면 뒤로. 고르는 주소는 그대로라 블록 수(= `get_announcements_deduped` 블록 수 규칙) 불변.
- 실측(읽기만): 정정본·원공고 같은 주소 쌍 235 · 동률로 원공고가 이기던 쌍 33(11묶음 — 열린 3) · 정정본이 원공고보다 늦게 수집된 쌍 0. 대표가 바뀌는 블록 26 — 세대가 생기는 것은 하남 2블록(0 → 2·1)뿐, 나머지 24는 ID·라벨만 정정본으로.
- 로컬 `migrate.py check`: 통과 · 불변식 v3.43 0 → 0 · anon 0.73~0.82배 · 다시 쓰기 0.
- 파일: `supabase/migrations/2026-12-14_03_blocks_superseded_original_last.sql` · `supabase/rpc/get_announcement_blocks.sql`.
