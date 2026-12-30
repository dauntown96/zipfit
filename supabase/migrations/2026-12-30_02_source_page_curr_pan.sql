-- 원문 키 정기 대조에 정정본 번호 한 칸(2026-12-30 · 우편함 「1230 코드·운영 5」 일 5 · 근거 「1230 조사 1」 일 2).
-- LH 옛 공고 페이지는 정정본이 새 번호로 올라오면 스크립트 변수 currPanId 에 그 번호를 적는다(currPanKdCd = '02' 정정공고).
-- check-source-pages 가 이미 받는 같은 GET 응답에서 읽어 둔다(호출 +0). 잇는 일은 하지 않는다 — health-ops source_corr_split 이 ⚠️ 만 낸다.
-- 빈 칸 하나 더하기라 표를 다시 쓰지 않는다. 화면·RPC 는 이 표를 읽지 않는다(권한 그대로: postgres · service_role).
-- 되돌리기: alter table public.source_page_checks drop column page_curr_pan_id;  (먼저 check-source-pages 를 앞 판으로 되돌린다 — 칸이 없으면 대조 행 저장이 실패한다)
DO $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'source_page_checks' and column_name = 'page_curr_pan_id') then
    raise exception 'GUARD source_page_checks.page_curr_pan_id exists';
  end if;
end $$;

alter table public.source_page_checks add column page_curr_pan_id text;

comment on column public.source_page_checks.page_curr_pan_id is
  'LH 공고 페이지가 알려 주는 정정본 번호(스크립트 변수 currPanId · currPanKdCd 02 일 때만) — 읽었는데 정정본 없음은 빈 글자 · 변수를 못 찾음 · SH · 오류 행은 NULL (check-source-pages · 2026-12-30)';
