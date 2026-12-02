-- 오후 화면 점검 한 번(2026-12-02 · 우편함 「코드·운영 — 마흔넷째」 7 · 마흔셋째 ⑦ 3).
--   까닭: 화면 점검 정기 실행이 08:50 KST 하나라 「오늘 끝나는 마지막 아닌 창 · 끝 시각 뒤」 표본(route_gap 끝 시각 · 마흔셋째 3)이 오후 병합이 있는 날만 생긴다.
--   두 안 중 작은 쪽 — 같은 함수 ops_screen_dispatch() 를 매일 08:10 UTC(KST 17:10 · 매입 현장 접수 16:00 끝 · 인터넷 17:00 끝 뒤)에 한 번 더 부르는 잡 하나(함수 변경 0).
--   비용: 배포본 헤드리스 하루 1회 더(러너 약 10분 · 목록 RPC 몇 회) · 발송 기록은 같은 ops_dispatch_log(target health-screen.yml) — health-ops screen_dispatch 는 마지막 발송만 본다.
--   되돌리기: select cron.unschedule('zipfit-health-screen-dispatch-pm');
select cron.schedule('zipfit-health-screen-dispatch-pm', '10 8 * * *', $cmd$ select public.ops_screen_dispatch(); $cmd$);
