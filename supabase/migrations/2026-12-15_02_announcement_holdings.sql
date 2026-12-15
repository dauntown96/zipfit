-- announcement_holdings 표 신설(2026-12-15 · 우편함 「코드·운영 — announcement_holdings 표 신설 DDL PR + 옛 공고 13건 코드 단지 소급」 1부 ·
--   조사 0장 「LH 보유주택목록 · 대기 예비자 참고 표」 0장-3 설계 안 · 다운님 승인 2026-12-15 09:49 — 채우는 길 ① 분석 스킬).
-- 무엇: LH 보유주택목록 xlsx(머리에 「보유호수」 열이 있는 파일) 한 행 = 한 행. 세대 행(housing_units — 모집 세대)과 섞지 않는다(보유호수 ≠ 모집 세대).
--   칸은 설계 안 그대로 · 시군구 합계는 저장하지 않고 행 합으로 낸다(원문 총계 칸이 행 범위를 잘라 틀린 파일이 있다) · 대기 예비자수는 넣지 않는다(공고문 표 = 정책 행이 정본).
-- 유일 키 (announcement_id, content_sha256, row_no) — 같은 원문 파일을 다시 넣지 못하게. announcement_id 는 FK 없음(announcements 유일 = (source, announcement_id)).
-- 권한: RLS 켬 · 공개 읽기(anon · authenticated SELECT + 정책 「read announcement_holdings」 — 원칙 15: anon 만 적지 않음) · 쓰기 service_role 만.
-- 이 파일은 표만 만든다 — 채우기는 분석 묶음 몫(행 0). 기존 표 변경 0.
-- 되돌리기: drop table public.announcement_holdings;
set local lock_timeout = '5s';

create table public.announcement_holdings (
  announcement_id text not null,
  source_file text not null,
  content_sha256 text not null check (content_sha256 ~ '^[0-9a-f]{64}$'),
  row_no integer not null check (row_no > 0),
  sido_nm text,
  sigungu_nm text,
  address_raw text not null,
  units_held integer check (units_held >= 0),
  area_min numeric,
  area_max numeric,
  deposit_min bigint,
  deposit_max bigint,
  rent_min bigint,
  rent_max bigint,
  has_elevator boolean,
  basis_text text,
  basis_date date,
  primary key (announcement_id, content_sha256, row_no)
);
comment on table public.announcement_holdings is 'LH 보유주택목록(보유호수 열 있는 xlsx) 한 행 = 한 행 — 참고 목록 · 모집 세대(housing_units)와 다르다 · 시군구 합계는 행 합으로(2026-12-15)';
comment on column public.announcement_holdings.source_file is '원문 파일 이름';
comment on column public.announcement_holdings.content_sha256 is '원문 파일 sha256(소문자 16진 64자) — 같은 원문 다시 넣기 막음';
comment on column public.announcement_holdings.row_no is '원문 연번';
comment on column public.announcement_holdings.sido_nm is '파일 이름 괄호 · 머리 1줄의 시도(원문)';
comment on column public.announcement_holdings.sigungu_nm is '파일 이름 괄호 · 머리 1줄의 시군구(원문)';
comment on column public.announcement_holdings.address_raw is '주소 칸 원문 그대로(건물명 분리 안 함 — 원칙 37)';
comment on column public.announcement_holdings.units_held is '보유호수(원문)';
comment on column public.announcement_holdings.area_min is '전용면적 최소 ㎡';
comment on column public.announcement_holdings.area_max is '전용면적 최대 ㎡';
comment on column public.announcement_holdings.deposit_min is '임대보증금 최소 원';
comment on column public.announcement_holdings.deposit_max is '임대보증금 최대 원';
comment on column public.announcement_holdings.rent_min is '월임대료 최소 원';
comment on column public.announcement_holdings.rent_max is '월임대료 최대 원';
comment on column public.announcement_holdings.has_elevator is '승강기 Y/N';
comment on column public.announcement_holdings.basis_text is '원문 둘째·셋째 줄(「현재 보유 현황 … 공가 상황에 따라 달라집니다」 · 「모집공고일 현재 기준 …」)';
comment on column public.announcement_holdings.basis_date is '기준일 — 원문에 날짜가 따로 없으면 공고일(원문 「모집공고일 현재 기준」)';

alter table public.announcement_holdings enable row level security;
create policy "read announcement_holdings" on public.announcement_holdings for select to anon, authenticated using (true);
revoke all on table public.announcement_holdings from public, anon, authenticated;
grant select on table public.announcement_holdings to anon, authenticated;
grant select, insert, update, delete on table public.announcement_holdings to service_role;
