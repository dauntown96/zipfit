# 2026-12-22 — 첨부·원문 주소 확정 칸 둘과 충주 …21229 정정본 고정(안 A)

- 우편함 「1222 코드·운영 — 충주 카드 …21229의 첨부 둘과 「원문 보기」 링크를 정정본 …21233 것으로」 · 다운님 승인 2026-12-22 11:18 KST 「1번 고정 장치 만들기」.
- 까닭: LH 정정본이 새 번호(…21233)로 따로 올라오고 옛 게시물(…21229)은 옛 파일을 그대로 갖고 있다. 수집이 매 런 `url`·`attachment_urls`를 다시 써서 손으로 고쳐도 되돌아간다.
- `supabase/migrations/2026-12-22_01_confirmed_attachments_url.sql`: `announcements.attachment_urls_confirmed jsonb` · `url_confirmed text` + `protect_detail_columns()`가 접수일 확정 칸처럼 먼저 세움. NULL인 행은 동작 그대로. 파일 안 시험: 확정값 없는 행 · 있는 행(이력 행 0) · 풀기 · 빈 배열 거절 · 전 행 해시 그대로.
- 불변식 새 판 `v3.51`: V31 공개 칸 허용 목록 `announcements`에 두 칸. 수집기·화면·목록 RPC 변경 0.
- 적용 뒤 데이터 쓰기(관리 API · …21229 한 행): 확정 칸 둘 · `attachment_urls`(fileid 70064744 · 70064748) · `url`(panId …21233) · `revision_note` 「6p. 동호지정 주택 안내 명단 수정」 + 같은 트랜잭션에서 분석 행 `attachment_reviewed_at`(재확인 몫이 생기지 않게). 결과는 우편함 「2차 회신」.
- 다른 공고에 다시 쓰는 법: 그 행의 `attachment_urls_confirmed`(`attachment_urls`와 같은 꼴 배열)·`url_confirmed`에 정정본 값을 넣는다. 첨부가 바뀌면 이력 한 줄이 생기므로 정정 내용을 이미 반영한 공고만 `attachment_reviewed_at`을 함께 갱신한다.
- ⚠️ 고정한 동안 LH의 새 첨부 변경은 보이지 않는다 — 접수가 끝나면 푼다. 되돌리기·풀기: `docs/rollback/2026-12-22_confirmed_attachments.sql`.
