-- eligibility_criteria.basis_notice 칸 신설(2026-12-15 · 우편함 「코드·운영 — 기본기준 11행 적용일·근거 고시 칸(백로그 3f98)」 2).
-- 무엇: 기본기준 행(announcement_id NULL)의 자산·자동차 한도가 기댄 근거 고시 번호(원문 글자 그대로 · 예 「국토교통부 고시 제YYYY-NNN호」).
--   기존 basis_note 는 변경 이력 메모라 고시 칸으로 쓰지 않는다. 원문(공고문 · 공급기관 페이지 · 고시 원문)에 번호가 있을 때만 채운다 — 없으면 NULL.
--   이 파일은 칸만 만든다(행 채움 0). 화면·자격진단은 이 칸을 읽지 않는다(index.html 기본기준 select 는 칸 이름을 적어 읽는다).
-- 권한: 표 단위 권한을 따른다(anon · authenticated SELECT 그대로 · 쓰기 service_role) — 불변식 v3.47 V31 허용 목록에 칸 이름을 더했다.
-- 되돌리기: alter table public.eligibility_criteria drop column basis_notice;
set local lock_timeout = '5s';

alter table public.eligibility_criteria add column basis_notice text;

comment on column public.eligibility_criteria.basis_notice is
  '근거 고시 번호(원문 글자 그대로 · 기본기준 행의 자산·자동차 한도 근거 — 공공주택 입주자 보유 자산 관련 업무처리기준 등) · 원문에 번호가 없으면 NULL · 변경 이력은 basis_note';
