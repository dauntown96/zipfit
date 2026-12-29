-- 📚 꼭집 주거 사전 — 의료욕구판정대상자 — 의료안심주택 일반공급 1순위(SH) · 2026
-- 재계산 SQL(관리 API에서 그대로 실행 · 읽기만). 범위: 공고일 2026년 · 정책 행(announcement_policies) 문장에 낱말 꼴이 있는 공고 수.
-- 🔵 2026-12-29(우편함 「1229 코드·운영 4」 일 3) — Notion 「재계산 SQL」 칸에서 옮김. 칸이 짝 별표를 기울임으로 읽어 `\s*` 가 `\s` 로 바뀌어 0을 냈다.
-- dict_n = 「의료욕구판정」이 적힌 공고 수 · 만성질환관리제도 = 참고(같은 공고).
-- 확인 2026-12-29 · 결과: {"이름": 1, "만성질환관리제도": 1, "dict_n": 1, "ex": ["SH_314144"]}
with a as(select distinct on(x.announcement_id)x.announcement_id,extract(year from coalesce(x.announcement_date,x.created_at::date))::int yr from announcements x order by x.announcement_id,(x.source='LH')desc,x.created_at desc),p as(select q.announcement_id,regexp_replace(q.content_raw,'\s+',' ','g')t from announcement_policies q join a using(announcement_id) where a.yr=2026 and q.content_raw~'의료욕구|만성질환')select json_build_object('이름',(select count(distinct announcement_id) from p where t~'의료욕구\s*판정'),'만성질환관리제도',(select count(distinct announcement_id) from p where t~'만성질환\s*관리\s*제도'),'dict_n',(select count(distinct announcement_id) from p where t~'의료욕구\s*판정'),'ex',(select json_agg(i) from(select distinct announcement_id i from p where t~'의료욕구\s*판정' order by 1 desc limit 4)q))j;
