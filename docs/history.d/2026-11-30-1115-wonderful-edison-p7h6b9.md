# 2026-11-30 — 코드·운영 스물아홉째 할 일 1: 정책 행 원문 절 경로 칸 둘(section_path · depth)

- 마이그레이션 `2026-11-30_02_policy_section_path_depth.sql` — `announcement_policies.section_path text` · `depth smallint`(check 1~9 또는 NULL) · 칸 설명 둘. 기본값·트리거·색인 0 · 기존 행 전부 NULL.
- 경로 구분 글자 「 › 」(U+203A 앞뒤 빈칸 · docs/detail-reading-1.md 4장 안) — 11:2x 정책 행 17,681 중 category·content_raw에 「›」 0행(「>」 535 · 「/」 6,013).
- 0장 1: 이 표를 통째로 읽는 뷰·함수 0(뷰 `policy_category_unmapped`는 칸을 골라 읽음 · 표를 부르는 함수 여섯 모두 칸 지정) · 화면 `index.html` 정책 목록 한 곳이 `select` 없이 받는다 — 칸 둘(NULL)이 응답에 더해질 뿐 렌더는 칸 이름으로 읽는다.
- 가드: 칸 없음 확인 → 추가 → 행 수·옛 칸 md5 전후 같음 ∧ 새 칸 NULL 아닌 행 0. 되돌리기 전용 시험(관리 API 11:4x KST): 옛 INSERT 꼴(칸 목록 지정 · 새 칸 없음) 통과 · 새 칸 넣은 INSERT 통과 · depth 0 거절 · 칸 설명 있음.
- 우편함 「코드·운영 — 스물아홉째」(4288aaa7e15581f188de) 할 일 1 · 다운님 판정 2026-11-30 10:54 「D3 안 (가)」.
