# 2026-12-01 — 표시층 판 S: 상세 「📄 공고문 원문」 비면 받기 · 목록 RPC 이어 받기 주석 지금 값 · a11y 새 꼴 6 조사

우편함 「표시층 — 판 S: 목록 응답 가볍게 안 ① 화면 판 …」(4298aaa7e15581219041) · 다운님 승인 2026-12-01 09:22(목록 응답 가볍게 안 ①).

- `renderAttachments` — 카드 속성 `data-attachment-urls`가 빈 값('')일 때만 `announcements?select=attachment_urls&announcement_id=eq.<id>`를 한 번 받아 그린다(`zfFetchAttachments` · 공고마다 한 번 · 실패 null은 담지 않음 · 실패·0행이면 줄 없음 · 새 문구 0). 속성이 있으면 종전 그대로(요청 0). 그리는 몸은 `zfDrawAttachments`로 떼었다(글자 그대로).
- 사진 칸 「없음」 문구(`loadAnnouncementExtras` — 「· 원문 파일은 위 「공고문 원문」」 꼬리)는 원문 받기가 진행 중이면 그 뒤에 고른다(받기 전에 판정해 꼬리가 빠지지 않게).
- 목록 RPC 이어 받기 주석 — 운영 `max_rows` 지금 2000(관리 API 조회 · anon REST `announcements` content-range 0-1999/3930) · 목록 응답 1,087행(0-1086/1087 — 한 요청). 코드(`ZF_LIST_PAGE` 1000)는 그대로.
- 렌더 실측(로컬 · 목록 RPC = 운영 anon 응답 캐시 · 가로채기로 attachment_urls NULL): 닫힌 표본 3(…20185 · …20163 · …20580) + 화면-열린·서버 접수마감 1(…20997) — 받기 뒤 같은 N · 같은 링크 · 받기 요청 각 1 · 500 주입 때 원문 줄 0(사진 칸 꼬리도 붙지 않음) · 속성 있는 열린 표본 3(…21089 · …21074 · …21134) 요청 0 · 첫 로드 요청 0 · 매칭 결과 5장 같음.
- a11y 12-01 08:55 「대비 미완 처음 보는 꼴 6」(home-390·match-390 span.zf3-pl #b9bcc4 · span.zf3-sep #8a8e97 · detail-390 span.zf-rent-note #5a616b · span.zf-fb-q #3d424a) — axe가 계산 못 함(pseudoContent·nonBmp) · 실제 대비 9.34 · 5.40 · 5.78 · 9.35(모두 AA 4.5 넘음) → 색 고침 0 · 기준선 갱신은 제안만.
- sw.js v352 → v353.
