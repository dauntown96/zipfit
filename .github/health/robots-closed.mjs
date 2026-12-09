// robots 가 사이트 전체를 막는 지방공사 호스트(`User-agent: *` `Disallow: /`) — supabase/functions/_shared/board-hosts.ts `robotsSiteBlocked` 의 사본.
// 2026-12-09(우편함 「코드·운영 — 12-09 일곱째 묶음」 덧 2 · 다운님 판정 17:33) — 자동 받기를 닫고 열린 공고는 다운님 업로드 길로 받는다.
// health-ops(node 20)가 .ts 를 못 읽어 사본을 둔다 — scripts/board-hosts.test.mjs 가 표와 같은지 본다(PR check).
export const ROBOTS_CLOSED_HOSTS = ['www.ansanuc.net', 'www.jpdc.co.kr', 'www.sjfmc.or.kr']
