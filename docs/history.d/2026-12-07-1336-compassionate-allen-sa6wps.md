# 2026-12-07 — 표시층 #1459 보완: 금액 꼭집 꼴 경계 /자산|소득|자격/ + zfNoListKind 를 unit_list_state 칸으로(화면 바뀜 0)

우편함 「표시층 — #1459 보완 …」 · 다운님 승인 2026-12-07 11:31(B 권장안 일괄). PR #1459 가지에 이어 쌓음 — 병합하지 않음. 착수 때 origin/main 머지(#1463 칸 넷 DDL · #1464 · #1465 소급).

- 1) `ZF_WON_GLOSS_CAT` = `/자산|소득|자격/`. 열린 카드(get_announcements_deduped · 마감 ≥ 오늘) 1억 이상 「N만원」 자리 21곳·13공고 → 38곳·19공고(전체 105·28). 새로 걸린 category 6(공급유형별 자격요건등 · 신청자격 및 순위 · 입주자격 완화 주요내용 · 자격검증/자격조회 범위… · 입주자격) · 새로 걸린 17곳 전부 총자산·부동산 가액(임대보증금 0).
- 2) `zfNoListKind`: `announcements.unit_list_state` 한 칸 먼저(none → deposit · at_contract → seq · 그 밖 → null) · NULL·실패면 옛 길(정책 행 like 넷 — `zfNoListKindByPolicy`로 떼어 그대로). 옛 길 대 새 매핑 전수 대조(세대 0 공고 3,481): 다름 98 = none·전세임대 76(부르는 쪽이 isJeonseLeaseCard 로 먼저 거름 — 화면 0) + at_contract 22(열린 12 = MYHOME 지역 갈래 21604_*·21605_* — 목록이 LH 대표 …21086·…21105로 접어 카드 0 · 닫힌 10). 열린 세대 0 카드 10장 렌더 전후 같음.
- 3) sw.js CACHE_NAME v371 그대로(check 「CACHE 판 검사」 = main v370 + 1 — 처음 v372로 올렸다가 check 실패 뒤 되돌림).
