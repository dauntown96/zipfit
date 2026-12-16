-- eligibility_criteria.basis_notice 칸 설명 맞춤(2026-12-16 · 우편함 「코드·운영 — 데이터 쓰기: 기본기준 9행 basis_notice 「국토교통부고시 제2026-293호」 + 출처 줄 + 칸 설명 맞춤」 4 · 다운님 판정 2026-12-16 09:04 「조건 달아 넣기」).
-- 무엇: 2026-12-15_05 의 칸 뜻 「원문(공고문 · 공급기관 페이지 · 고시 원문)에 번호가 있을 때만」이 L0 원문 정의보다 넓었다(81c8 검증 ㉢).
--   이 칸의 뜻 = 금액 산식의 현행 근거 고시 번호(공식 상위 출처 · 표기는 국가법령정보센터 글자 그대로). 금액 자체의 근거는 계속 basis 공고(basis_announcement_id).
--   설명만 바꾼다 — 칸·권한·행 값 변경 0. 화면·자격진단은 이 칸을 읽지 않는다.
-- 되돌리기: 2026-12-15_05 의 comment on column 문장을 다시 돈다.
set local lock_timeout = '5s';

comment on column public.eligibility_criteria.basis_notice is
  '금액 산식의 현행 근거 고시 번호(공식 상위 출처 · 표기는 국가법령정보센터 글자 그대로). 금액 자체의 근거는 basis 공고 · 출처·확인일과 변경 이력은 basis_note · 없으면 NULL';
