# 2026-12-09 — 코드·운영 12-09 넷째 묶음: 전북개발공사(jbdc) 문지기 경로 · 부산 21654 대기열 0 까닭 · 운영 점검 attach_unqueued

우편함 「코드·운영 — 12-09 넷째 묶음: 지방공사 원문 받기 — 전북개발공사(jbdc) 문지기 경로 열기(21653 군산) + 부산 21654(청년 매입 · 접수 12-09~12-11) 미분석인데 대기열 0인 까닭 — 병합까지(12-12 15:00)」.

## 1. jbdc 문지기 경로 — 멈춤(코드 변경 0)
- 실측(컨테이너 curl · 읽기만): 글 보기 = GET `https://www.jbdc.co.kr/sale_lease/sale_lease.do?bbsId=BBSMSTR_000000000011&nttId=16140&mode=view` 200(로그인 없음) · 첨부 셋 `fn_egov_downFile('FILE_000000000018610','0'|'1'|'2')` → `/cmm/fms/FileDown.do?atchFileId=…&fileSn=N` HEAD 200(본문 받지 않음) · robots.txt는 그 길을 막지 않음 · http는 https로 302.
- 막힘: 서버 TLS가 ECDHE 없는 RSA 키 교환 암호 넷만 받는다(TLS 1.2 `AES128-GCM-SHA256` · `AES128-SHA256` · `AES256-GCM-SHA384` · `AES256-SHA256` — openssl 암호별 시도 · TLS 1.3 · ECDHE 전부 handshake failure 40). Edge Function의 Deno fetch(rustls)는 RSA 키 교환을 지원하지 않는다 → `fetch-attachment` host_probe(서울 `ap-northeast-2`)가 글 보기 주소에서 31ms 만에 `network:TypeError`(이 회차 1회 호출) · `zipfit_ops.host_probe_log` jbdc 줄도 12-05~12-09 매일 같은 오류.
- 그래서 `board-hosts.ts`에 paths를 더해도 받기는 열리지 않는다 — 더하지 않았다(열림처럼 보이는 줄을 남기지 않음). 21653 Drive `[임시]` 파일 수 0.

## 2. 부산 21654가 대기열에 없는 까닭
- 막힌 자리: `analysis_dispatch_tick` reps.in_win = `apply_end ≥ 오늘(KST)+3`(⑨ 5-2 분모 · `supabase/rpc/analysis_dispatch_tick.sql` 257행). 21654는 12-09 13:50 KST 들어옴 · 마감 12-11 → 들어온 때부터 창 밖(12-11 < 12-12).
- 아닌 것: grace(설정 0분) · bmc 받기 경로(게시판 단계가 첨부 3을 채움 — 같은 문지기 경유) · 묶음 키 · 대표 고르기(대표 `21654_부산광역시_사상구`).
- 규칙(DB 함수)이라 고치지 않았다(원칙 23) — 발송기가 집는 때는 없다. 대기열 · 분석 행 0.

## 3. 운영 점검 `attach_unqueued`(⚠️ · 이슈 없음 · gate HARD 밖)
- 대표 ∧ apply_start ≤ 오늘 ≤ apply_end ∧ 묶음 첨부 > 0 ∧ 완료 계열 분석 0 ∧ 묶음 구성원 대기열 waiting·sent·claimed 0 · 값에 「창 밖」(apply_end < 오늘+3) 표지.
- 첫 값(관리 API · 같은 SQL · 15:4x KST): `1: 21654_부산광역시_사상구(부산도시공사 · ~2026-12-11 · 창 밖)`.
- 파일: `.github/health/ops-check.mjs` 한 파일.
