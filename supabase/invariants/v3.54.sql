-- ZipFit 불변식 검사 (v3.54 · 2026-12-30)
--   v3.54: (2026-12-30 · 우편함 「1230 코드·운영 8」 일 2 · 「1230 코드·운영 7」 일 3 안 가) V28 · V24b 를 가볍게 — 무엇이 위반인지는 그대로다.
--          V28: 표 칸을 바로 읽어 먼저 거르고 table_cells_problems 를 행마다 한 번만 부른다(종전 = 정책 전 행을 to_jsonb 로 바꿔 칸을 찾음).
--          V24b: 같은 묶음 키 안에서 같은 순위가 둘 이상인 공고만 get_announcement_round_ids 로 확인한다(종전 = 순위가 있는 공고 전부).
--          🔴 V24b 의 v24b_kr 은 get_announcement_group_ids 의 묶음 키(link_map · title_dedup_key)를 옮겨 적은 것이다 — 그 함수의 키 규칙이 바뀌면 여기도 함께 고친다.
--             안 고치면 겹침을 놓칠 수 있다(거짓 위반은 안 난다 — 마지막 판정은 여전히 함수가 한다). 그 밖 검사는 v3.53 과 한 글자도 다르지 않다(V26 은 여전히 꺼 둠).
--   v3.53: (2026-12-28 · 우편함 「1228 코드·운영 2 — 점검·도구 셋」 일 1 · 백로그 43d8aaa7e15581ebbb0add0b305abbc7) V13 에 조건 예외 v13_multi 를 더하고 v13_keep 14 → 6.
--          MYHOME 다블록 공고의 세대 행은 단지마다 블록 ID 에 둔다(다운님 2026-12-07). 그 꼴이면 목록에 올리지 않아도 통과한다 — 다섯을 모두 만족할 때만:
--          ⓐ 산물이 세대 행 · 이미지 행뿐 ⓑ 세대 주소가 전부 그 블록 precise_address 와 글자까지 같고 단지명이 하나 ⓒ 이미지의 단지 표지(site_label 또는 unit_key 머리)가 그 단지명
--          ⓓ 원문 ID(zipfit_ops.original_lh_id)에 세대 행이 0(한 공고에 두 모양이 섞이지 않게) ⓔ 같은 panId · 같은 마감일 MYHOME 블록이 둘 이상.
--          목록에서 뺀 여덟 = 21662_1·_2(하남) · 21678_1·_2 · 21679_2·_3(양산) · 21687_1·_2(충주). 남은 여섯은 이 꼴이 아니다(세대 행 0 다섯 · 시군구 묶음 주소 하나).
--          뺀 여덟은 V14c · V26 의 예외에서도 빠진다(일정·상태 행은 원문 ID 에 둔다 — 지금 0행). 그 밖 검사는 v3.52 와 한 글자도 다르지 않다(V26 은 여전히 꺼 둠).
--   v3.52: (2026-12-28 · 우편함 「1228 코드·운영 — 「꼭 볼 것」이 지난 회차 접수일을 보임」 · 백로그 43d8aaa7e15581bbada9f03f02801051) V24b 의 축을 「카드 묶음 전체」에서 「카드 묶음 안 같은 회차」로 좁힌다.
--          get_announcement_group_ids 는 같은 단지 지난 회차까지 묶어, 지난 회차가 순위 1~3 을 쥐면 새 회차에 순위를 쓸 수 없었다(run 694 …21205 · run 797 …21215).
--          같은 회차 = get_announcement_round_ids 의 same_round(화면 「꼭 볼 것」이 행을 고르는 축과 같은 함수 · 묶음의 부분집합이라 새로 걸리는 것은 없다).
--          같은 회차의 정정본·MYHOME 블록끼리 겹치면 여전히 위반이다. 그 밖 검사는 v3.51 과 한 글자도 다르지 않다(V26 은 여전히 꺼 둠).
--   v3.51: (2026-12-22 · 우편함 「1222 코드·운영 — 충주 카드 …21229의 첨부 둘과 「원문 보기」 링크 …」 안 A · 마이그레이션 2026-12-22_01) V31 허용 목록 announcements 에
--          attachment_urls_confirmed · url_confirmed 추가 — 그 한 줄뿐이다.
--   v3.50: (2026-12-21 · 우편함 「1221 분석 묶음 — 충주 …21229 다블록 세대 4행 …」 1-1 · 다운님 09:56 승인) v13_keep 에 21687_1 · 21687_2 _충청북도_충주시
--          (run 796 …21229 — 블록에 세대 행 · 하남 run 672 · 양산 run 690·691 과 같은 길) 둘을 더한다 — 그 밖 검사는 v3.49 와 한 글자도 다르지 않다(V26 은 여전히 꺼 둠).
--   v3.49: (2026-12-16 · 우편함 「1216 코드·운영 — DB: 정책 행에 「서로 다른 값」 구조값 칸 하나(value_conflict)」 · 마이그레이션 2026-12-16_02) V31 허용 목록 announcement_policies 에 value_conflict 추가 — 그 한 줄뿐이다.
--   v3.48: (2026-12-16 · 우편함 「코드·운영 — 코드: 양산 두 공고 블록 넷 v13_keep 등록(불변식 새 판)」 · 다운님 09:16 승인) v13_keep 에 21679_2 · 21679_3 · 21678_1 · 21678_2 _경상남도_양산시
--          (run 690 …21219 · run 691 …21220 — 블록에 세대 행 · 하남 run 672 판정 「나」와 같은 길) 넷을 더한다 — 그 밖 검사는 v3.47 과 한 글자도 다르지 않다(V26 은 여전히 꺼 둠).
--   v3.47: (2026-12-15 · 우편함 「코드·운영 — 기본기준 11행 적용일·근거 고시 칸(백로그 3f98)」 · 마이그레이션 2026-12-15_05) V31 허용 목록 eligibility_criteria 에 basis_notice 추가 — 그 한 줄뿐이다.
--   v3.46: (2026-12-15 · 우편함 「코드·운영 — 판 D 지도 단지 점 자료를 DB 함수로」 · 마이그레이션 2026-12-15_04) allow_exec_funcs 에 get_map_complex_points 추가 — 그 한 줄뿐이다.
--   v3.45: (2026-12-15 · 우편함 「코드·운영 — announcement_holdings 표 신설 DDL PR + 옛 공고 13건 코드 단지 소급」 1부 · 마이그레이션 2026-12-15_02)
--          V31 허용 목록에 새 공개 표 announcement_holdings 17칸(anon · authenticated — LH 보유주택목록 참고 표 · 원문 값만 · 개인정보 0)을 더한다.
--          그 밖 검사는 v3.44 와 한 글자도 다르지 않다(V26 은 여전히 꺼 둠).
--   v3.44: (2026-12-14 · 우편함 「코드·운영 — V20 예외: 가산 표가 다른 공급유형용일 때 출산 칸 요구 안 함 (19940)」 · 다운님 15:25 승인) V20 근거 글에 예외 하나 —
--          근거 글(vr 값 하나 · 정책 행 하나)의 표 첫 칸 머리가 「…(신혼부부·한부모) / 」처럼 괄호 안이 공급유형 낱말
--          (신혼부부 · 한부모 · 청년 · 대학생 · 고령자 · 신생아 · 다자녀 · 주거급여수급자)뿐이고, 그 낱말 어느 것도 그 행 supply_form 에 없으면
--          그 글은 그 행의 근거로 세지 않는다(다른 공급유형용 가산 표 · …19940 아동양육가구·장애인가구 ↔ 「행복주택 (신혼부부·한부모)」 표).
--          머리가 없거나 낱말 하나라도 supply_form 에 있으면 지금처럼 센다. vr 은 전체 글 조건(출산·출생 ∧ 금액)을 그대로 두고, 금액이 든 vr 값 중
--          예외 아닌 것이 하나는 있어야 센다. 작성 때 실측: 근거 걸림 294행 → 292행(빠지는 것 = …19940 2행뿐 · 그 두 행 자산 칸을 3.37억으로 둔 모의) · 위반 0 → 0.
--          그 밖 검사는 v3.43 과 한 글자도 다르지 않다(V26 은 여전히 꺼 둠).
--   v3.43: (2026-12-14 · 우편함 「코드·운영 — saved_announcements 권한 확인 (12-14)」 · 마이그레이션 2026-12-14_02) V31 허용 목록에 역할 칸을 더한다 —
--          allow_select_cols(relname, cols, roles) · roles 는 쉼표로(기본 anon,authenticated). saved_announcements 는 authenticated 만 —
--          anon 표 SELECT 를 거둔 뒤(그 마이그레이션) anon 이 다시 읽을 수 있게 되면 V31 이 잡는다(적용 전 실행 = anon 4칸 위반 4 · 뒤 0).
--          그 밖 검사는 v3.42 와 한 글자도 다르지 않다(V26 은 여전히 꺼 둠).
--   v3.42: (2026-12-14 · 우편함 「코드·운영 — V13 예외(run 672) + 💡 권한 점검 2건」 1(나)·2 · 💡 4308aaa7e1558173b4a6) 두 가지.
--          ① V31 — 공개 역할(anon · authenticated)이 public 표·뷰의 칸을 SELECT 할 수 있는데 그 칸이 허용 목록 allow_select_cols 밖이면 위반
--          (역할 × 표 × 칸 = 한 줄). 목록 = 2026-12-14 실측 27관계 · 363칸(두 역할 같음 · complex_geo 는 칸 GRANT 6칸 · 나머지는 표 SELECT 로 전 칸).
--          뜻: 표 SELECT 가 걸린 표에 새 칸을 더하면 그 칸이 저절로 공개되는데, 그걸 병합 전 check(불변식 증가)에서 잡는다 — 공개해도 되는 칸이면
--          같은 PR 에서 새 판으로 목록에 더하고, 아니면 그 표를 칸 GRANT 로 바꾼다(complex_geo 꼴 · 마이그레이션 2026-12-08_06). 새 공개 표·뷰도 같다.
--          V30(complex_geo 다섯+source 칸)은 그대로 둔다 — 좌표제공 원값 축이라 따로 읽힌다.
--          ② v13_keep 에 21662_1_경기도_하남시 · 21662_2_경기도_하남시(run 672 …21192 하남 장기전세 판정 「나」 — 블록에 세대 3행 · 2026-12-14).
--          그 밖 검사는 v3.41 과 한 글자도 다르지 않다(V26 은 여전히 꺼 둠).
--   v3.41: (2026-12-09 · 우편함 「코드·운영 — 12-09 묶음」 1 · 백로그 4308aaa7e1558156ac96) V30 공개 칸에 source 를 더한다 — 상세 지도 출처 줄이
--          좌표 갈래(juso · lh_page · pending)를 알아야 해서(마이그레이션 2026-12-09_01 · 칸 GRANT +1). 좌표제공 원값 ent_x · ent_y 는 그대로 막는다.
--          그 밖 검사는 v3.40 과 한 글자도 다르지 않다(V26 은 여전히 꺼 둠).
--   v3.40: (2026-12-08 · 우편함 「코드·운영 — 12-08 일곱째(보안 감사 후속)」 S1) V30 — 공개 역할(anon · authenticated)이 complex_geo 의
--          화면 다섯 칸(id · matched_from · complex_id · lat · lng) 밖 칸을 SELECT 할 수 있으면 위반(역할 × 칸 = 한 줄 · 행안부 좌표제공 원값
--          ent_x · ent_y 가 공개로 새지 않게 — 마이그레이션 2026-12-08_06 이 칸 수준 GRANT 로 바꿈 · 적용 전 2역할 × 15칸 = 30 → 적용 뒤 0).
--          그 밖 검사는 v3.39 와 한 글자도 다르지 않다(V26 은 여전히 꺼 둠).
--   v3.39: (2026-12-08 · 우편함 「코드·운영 — 12-08 넷째(목록 RPC 단독 · 원칙 29)」) allow_exec_funcs 에 listing_analysis_done_ids 추가 — 그 한 줄뿐이다.
--   v3.38: (2026-12-07 · 우편함 「코드·운영 — ① 세대 목록 상태 규칙 … ③ 세대 비고 「우리 문장」 꼴 불변식」 3 · 분석 묶음 4회차 ⑦ 채택) V29 — 세대 비고
--          (housing_units.extra_note)에 분석이 덧붙인 꼴(「⚠️」 · 「표기 주의」 · 낱말 확인 · 추정 · 임의 · 반영 · 유지)이 든 행이 있으면 위반(행 하나 = 한 줄).
--          health-ops ℹ️ unit_note_ours 정규식에서 「별도 존재」만 뺐다 — 그 낱말은 원문 「대기중인 예비자수」를 옮긴 줄(「현재 대기중 예비자 n명 별도 존재」 11공고 33행)에만
--          있어 우리 판단 문장이 아니다(ℹ️ 셈에는 그대로 남는다). 허용 꼴: 길잡이 문장 「… 정책 안내 「…」을 확인해 주세요」(…20627 — 「확인해 주세요」를 지운 뒤 본다).
--          요청서의 임시 허용(…20386 · …20794 · …20360 — 분석 묶음 5회차 전까지)은 넣지 않았다 — 작성 때(15:1x KST) 세 공고 세대 비고에 이미 꼴 0(5회차가 고침).
--          새 분석이 같은 꼴을 다시 쓰면 위반 수가 늘어 쓰기 가드·PR check 에 걸린다. 그 밖 검사는 v3.37 과 한 글자도 다르지 않다(V26 은 여전히 꺼 둠).
--   v3.37: (2026-12-03 · 우편함 「코드·운영 — 쉰일곱째」 · 쉰여섯째 회신 ⑧ 1) V28 — 정책 행 table_cells(원문 표 격자 · 마이그레이션 2026-12-03_01)가
--          채워진 행에서 public.table_cells_problems(table_cells, content_raw) 가 빈 배열이 아니면 위반(모양 · 칸 수 > rows×cols · 격자 밖 · 구멍 · 겹침 ·
--          칸 글자가 content_raw 에 없음). health-ops ℹ️ table_cells_fill 과 같은 정의. 칸은 to_jsonb 로 읽는다(V19 꼴) · 함수는 적용 뒤라 있다
--          (호출 이름은 구문 분석 때 풀리므로 함수가 없는 DB 에서는 이 판이 실패한다 — 그래서 v3.36 과 다른 PR 로 냈다). 분석 쓰기 가드(analysis_write_guard)에는 걸지 않는다 — 소급 회차 뒤 판단.
--          그 밖 검사는 v3.36 과 한 글자도 다르지 않다(V26 은 여전히 꺼 둠).
--   v3.36: (2026-12-02 · 우편함 「코드·운영 — 마흔넷째」 6 · 백로그 「완료 계열 상태 한 벌」) ⑫ 완료 계열 조건 `aa.status like '완료%'` →
--          `public.analysis_status_done(aa.status, true)`(2026-12-01_02 — 완료 · 완료(보조 누락) · 완료(판정 대기) · 완료(소급) · CHECK 값 여섯 기준 뜻 같음).
--          그 밖 검사는 v3.35 와 한 글자도 다르지 않다(V26 은 여전히 꺼 둠).
--   v3.35: (2026-11-30 · 우편함 「코드·운영 — 서른셋째」) V10a 의 route 허용값을 글자 목록('인터넷·모바일','현장','전체','우편','이메일')으로 박지 않고
--          DB CHECK(announcement_apply_routes_route_check)에서 읽는다 — CTE route_ok(pg_get_constraintdef 의 '…'::text 값들).
--          계기: 서른둘째(#1356 · 마이그레이션 2026-11-30_05)가 CHECK 에 「인터넷」을 더했는데 v3.34 목록이 그대로라 GH_850 800·801·802 · GH_855 1162·1163 이
--          V10a 기준선 위반 5(분석 묶음 D3 2차 회신 ②). CHECK 를 읽으면 다음에 값이 늘어도 판을 새로 낼 필요가 없다.
--          V10d — 그 CHECK 를 못 읽으면(제약 이름 바뀜·지워짐) 한 줄 위반(V10a 가 조용히 모든 값을 받거나 막지 않게).
--          그 밖 검사는 v3.34 와 한 글자도 다르지 않다(V26 은 여전히 꺼 둠).
--   v3.34: (2026-11-25 · 우편함 「코드·운영 — 스물넷째」 1 · 스물셋째 검증 2 ⑤) V27 을 걷었다 — 같은 식은 health-ops ⚠️ `this_round_open_null`(.github/health/this-round.mjs)로 옮김.
--          까닭: 분석 스킬이 this_round_open 을 아직 몰라, 불변식(위반 수가 늘지 않음 가드)으로 두면 새 「금회 한정」 공고의 분석 쓰기가 위반 +1 로 막힌다(「안 멈춤」과 어긋남).
--          그 밖 검사는 v3.32 와 한 글자도 다르지 않다(V26 은 여전히 꺼 둠 — 켜는 판은 v3.35 이후).
--   v3.33: (2026-11-25 · 우편함 「코드·운영 — 스물셋째: 「금회 한정 순위」」 할 일 3) V27 — 「금회 한정」 정책 행이 있는 공고인데 순위(rank) 있는 자격 행의
--          this_round_open(마이그레이션 2026-11-25_03)이 모두 NULL 이면 위반(공고 하나 = 한 줄).
--          「금회 한정」 = 같은 공고 정책 행 content_raw 가 「금회 모집(공급·접수)은 n순위에 한함(하·합)」 또는 「n(,m)순위 : 이번(금회) 공고는 모집하지 않음」.
--          조건부(「선순위 신청자가 모집호수를 초과하면 후순위는 …」)는 이 식에 안 걸린다. rank 가 하나도 없는 공고(행복 계층 · 국민 단일 행)는 셈 밖(쓸 행이 없다).
--          2026-11-25 실측: 식에 맞는 공고 5(…20366 · …20625 · …20786 · …20874 · …21098) — 거짓 걸림 0 · 그중 rank 있음 2(…20625 · …20874 — 같은 날 소급 9행으로 위반 0).
--          그 밖 검사는 v3.32 와 한 글자도 다르지 않다(V26 은 여전히 꺼 둠 — 켜는 판은 v3.34 이후).
--   v3.32: (2026-11-25 · 우편함 「코드·운영 — 스무째: ㎡당 월세 시·도×유형 사분위 RPC」) allow_exec_funcs 에 get_rent_per_sqm_quartiles 추가 — 그 한 줄뿐이다.
--          화면이 anon 으로 부를 ㎡당 사분위 스냅숏 읽기(SECURITY DEFINER · 인자 없음 · 집계 숫자만 · 마이그레이션 2026-11-25_01 · v3.18 과 같은 꼴).
--          그 밖 검사는 v3.31 과 한 글자도 다르지 않다(V26 은 여전히 꺼 둠 — 켜는 판은 v3.33 이후).
--   v3.31: (2026-11-23 · 우편함 「코드·운영 — 열넷째 묶음(단독 · 원칙 29)」) allow_exec_funcs 에 listing_pending_rechecks 추가 — 그 한 줄뿐이다.
--          목록 RPC 가 anon 으로 부르는 재확인 몫 목록(SECURITY DEFINER · 공고 id · 갈래만 · 마이그레이션 2026-11-23_03 · v3.15 listing_hidden_keys 와 같은 꼴).
--          그 밖 검사는 v3.30 과 한 글자도 다르지 않다(V26 은 여전히 꺼 둠 — 켜는 판은 v3.32 이후).
--   v3.30: V10c · V16 의 「열린 공고」 오늘을 KST 로(우편함 「코드·운영 — 넷째 묶음」 D · 순위표 19위) — 종전 current_date 는 DB 세션 시간대(UTC · 서울 DB 2026-11-22 실측)라
--          KST 00~09시에 돌면 어제 마감된 공고를 열린 쪽에 넣었다. 그 밖 검사는 v3.29 와 한 글자도 다르지 않다(V26 은 여전히 꺼 둠 — 켜는 판은 v3.31).
--   v3.29: V26 — 블록 ID 상태 행(우편함 「코드·운영 — ㎡당 나군 식(6공고) · … 링크로 접힌 별개 공고문 표지 …」 3 · 규약 29 「상태는 원문 ID 에만」).
--          announcement_analysis 행이 LH 아닌 행 ID 에 있고 그 ID 의 원문 ID(zipfit_ops.original_lh_id)가 따로 있으면 위반.
--          예외: 제외 목록 v13_keep(단지명을 정할 수 없는 블록 — V13 과 같은 목록) · zipfit_ops.linked_separate_notices(같은 게시물에 링크로 접힌
--          마감일 다른 별개 공고문 — 마이그레이션 2026-11-11_04 · claude.ai 판정 「규약 29 예외 인정」 2026-11-11).
--          🔴 **꺼 둔 채로 쓴다**(v26_on = false) — 블록 상태 행 이전(역전파 9회차)이 끝나기 전이라 켜면 그 남은 행이 위반이 된다(2026-11-11 15:4x KST 7행 · 예외 3 밖).
--             9회차가 끝나면 v26_on 을 true 로 바꾸는 판 하나(v3.30)로 켠다. 그 밖 검사는 v3.28과 한 글자도 다르지 않다.
--   v3.28: 단지 키(마이그레이션 2026-11-11_02 · 우편함 「코드·운영 — 단지 키 DDL …」 7) 세 줄. 표·칸은 to_jsonb·to_regclass 로 읽어 적용 전 측정에도 돈다(V19 꼴).
--          V25a — 같은 road_key(「<시도> <도로명> <번호>」 — 시도가 키에 들어 있다)로 묶인 complexes 의 sigungu_nm 이 둘 이상이면 위반
--                 (조사 검증 조건 — 키에 시군구 글자를 넣지 않으므로 같은 시도 같은 도로명·번호가 다른 시군구에 걸치면 잘못 합친 것 · 행정 재편은 별칭 예외로 푼다).
--          V25b — housing_units.complex_id 가 가리키는 complex 의 kind 와 그 행 공고 유형 축이 어긋나면 위반(매입 공고 행 → build · 매입 아닌 공고 행 → buy).
--                 매입 = announcements.housing_type_family 「매입임대」 또는 housing_type 에 「매입」·「전세임대」·「집주인」. other 는 보지 않는다.
--          V25c — complex_aliases lh_code 값과 complexes.lh_sbd_lgo_no 가 LH 단지 코드 꼴(C 또는 D + 숫자 5자리 — lh_cutoff_scores C 1,201 · D 150 실측)이 아니면 위반.
--          세 표가 비어 있으면(지금 — 채움 0) 세 줄 모두 0행. 그 밖 검사는 v3.27과 한 글자도 다르지 않다.
--   v3.27: V24b — 정책 행 key_rank 가 카드 묶음(get_announcement_group_ids — 화면 카드 하나 = 같은 묶음 공고들) 안에서 같은 순위로 둘 이상이면 위반.
--          V24 는 공고 하나 안만 본다(부분 유일 색인과 같은 축) — 원문 ID·정정본·MYHOME 블록이 한 카드로 묶이면 순위가 카드에서 겹칠 수 있다.
--          순위는 대표 ID 정책 행에만 둔다(#960 회신 ⑦ 1 · claude.ai 판정) — 화면이 key_rank 를 읽기 전에 까는 바닥(우편함 「코드·운영 — 0장 다섯」 4).
--          key_rank 행이 있는 공고에서만 묶음을 부른다(지금 0행 → 묶음 호출 0). 그 밖 검사는 v3.26과 한 글자도 다르지 않다.
--   v3.26: V24 — 정책 행 key_rank(꼭 볼 것 순위 · 마이그레이션 2026-11-10_04)가 같은 공고 안에서 겹치거나 1~3 밖이면 위반.
--          칸은 to_jsonb(p) ->> 'key_rank' 로 읽는다(적용 전 측정에도 돈다 — V19 와 같은 꼴). 표에 부분 유일 색인·CHECK 도 있다 — 이 줄은 그 둘이 빠져도 잡는 그물이다.
--          그 밖 검사는 v3.25와 한 글자도 다르지 않다.
--   v3.25: V9가 「건물::unit_type」 키도 받는다 — 분석 스킬 v11.4 「묶음 안 특정 형만의 평면 → 건물::unit_type · 묶음 전체 평면 → 건물::unit_group」.
--          종전 V9는 coalesce(unit_group, unit_type)만 대조해 unit_group이 있는 세대의 unit_type 키(연천전곡1 …20996 46A)를 위반으로 잡았다.
--          그 밖 검사는 v3.24와 한 글자도 다르지 않다.
--   v2:   V1이 컬럼 단위 GRANT를 못 보던 구멍을 메움 · usage_events 허용목록 추가
--   v3:   V8 보관 기간 감시 신설(삭제 잡 jobid 14가 조용히 죽는 것을 잡는다)
--   v3.1: allow_exec_funcs 에 get_announcement_price_summary 추가 — 그 한 줄뿐이다.
--         🔴 실제 문제가 아니라 허용목록이 낡았던 것이다. 카드 1층 요약이 anon 으로 부르므로
--            열려 있는 것이 맞다(2026-09-14 신설, supabase/rpc/get_announcement_price_summary.sql).
--   v3.2: V7에서 기본기준 매입임대/전세형 한 행(id 39d44cc1-…)의 car_limit NULL만 예외로 둔다 — V7의 조건과 detail 두 곳뿐이다.
--         🔴 조건을 넓히지 않았다. 그 행의 asset_limit NULL, 다른 행의 car_limit NULL은 여전히 위반이다.
--            근거와 예외 조건은 V7 주석에 있다(2026-09-23 B22).
--         🔴 v3.1·v3 파일은 v7 과 v8 사이에 쉼표가 없어 그대로는 42601(syntax error at or near "v8")로 죽는다.
--            v3.2에서 쉼표를 넣었다. 옛 파일은 README 규약대로 고치지 않고 둔다(2026-09-23 B22 실측).
--   v3.3: 공고 분석 스킬 v9.3 불변식 10·11을 DB 전체 검사로 더한다(2026-09-29 EF 회차 6).
--         V9  = 불변식 10 — announcement_extras.unit_key 가 같은 announcement_id 세대 행 묶음
--               (건물 머리 키 또는 「건물 머리 키::주택형」)에 닿는가.
--         V10a = 불변식 11 — 경로 표 행의 period·site·phase·note_text 가 근거 정책 행 content_raw 의 부분 문자열인가 ·
--               근거 행이 있고 category 가 「모집일정」인가(스킬 규칙 12-2) · route 3값.
--         V10c = 불변식 11 「갈리는 공고에 경로 0행」의 근사 — 🔴 단지 축만 본다: 같은 그룹 모집일정 행에
--               「단지명 :」 줄이 서로 다른 값 둘 이상인데 그룹에 경로 행이 0인 활성 공고. 순위·경로 축은 원문 문장이
--               제각각이라 SQL로 가르지 않았다(과잉 탐지를 막으려 좁혔다 — 이 검사가 0이어도 순위 축 누락은 남을 수 있다).
--   v3.4: 공고 분석 스킬 v9.4 불변식 12를 DB 전체 검사로 더한다(2026-09-29 B66).
--         V12 = 완료 계열(announcement_analysis.status 가 「완료」로 시작) 공고 중 announcement_promo_files 행이 있는데
--               같은 그룹(get_announcement_group_ids)의 announcement_extras 가 0인 공고. 🔴 고치지 않고 목록만 낸다 —
--               연결은 분석 회차 몫이다. 그룹으로 세는 까닭: 규약 29로 세대 행(과 이미지)이 블록 ID에 살 수 있다.
--   v3.5: V12 를 「목록 주소에 맞는 홍보물」로 좁힌다(2026-10-01 · B73 검증 — 다운님·claude.ai 판정).
--         홍보물 행 주소(dng_hs_adr, 없으면 row_address)와 같은 그룹 세대 행 주소(housing_units.address)를 맞춰,
--         맞는 홍보물이 하나라도 있는데 그룹 이미지가 0인 공고만 센다. 목록 밖 건물의 홍보물(제주 …0835 소노빌 ·
--         외도일동 — 세대 행은 이도일동 벨라시티프리미어)은 위반이 아니다(잇지 않는 것이 맞다 — B68 판정 두 번째 적용).
--         맞추는 키 = 첫 「(」 앞 도로명 주소에서 공백을 모두 뺀 것(「서울특별시강남구언주로69길23-4」). 괄호 안 동·건물명과
--         끝 공백·띄어쓰기 차이는 보지 않는다. 🔴 주소 꼴이 달라 맞지 않는 홍보물(지번만 적힌 행 등)은 이 검사에서 빠진다 —
--         넓게 잡던 v3.4 보다 덜 잡는 쪽으로 좁혔다(목록 세대 행 주소가 없는 공고는 V12 대상이 아니다).
--   v3.6: allow_exec_funcs 에 get_revision_analysis_done 추가 — 그 한 줄뿐이다(2026-10-01 · 우편함 「코드 — 발송기 진전 없는 되돌림 막기 ·
--         정정본 분석 그룹의 거짓 「정정 전」 배너」 2). 정정 카드의 「정정 전 공고 기준」 배너 판정 재료로 화면이 anon 으로 부른다
--         (SECURITY DEFINER · 참/거짓 하나 — 마이그레이션 2026-10-01_05 · supabase/rpc/get_revision_analysis_done.sql). v3.1 과 같은 꼴이다.
--   v3.7: (2026-10-06 · 우편함 「코드 — Z-1 원문 키 사이클(DB) …」 PR-B ① 칸만) 두 가지.
--         ① allow_exec_funcs 에 get_announcement_sites 추가 — 카드 상세 단지 목록을 화면이 anon 으로 부른다(v3.1·v3.6 과 같은 꼴 ·
--            마이그레이션 2026-10-06_03 · supabase/rpc/get_announcement_sites.sql).
--         ② V13 「산물 있는 블록 ID」 — LH 원문(panId)이 있는 MYHOME 분할 행에 산물(세대·자격·정책·경로·이미지)이 있으면 위반.
--            제외: 이전 제외 목록 v13_keep(단지명을 정할 수 없는 블록 6 — 2026-10-06 실측) · LH 원문 없는 MYHOME(지방공사 — 원문 ID 가 없다).
--            🔴 **꺼 둔 채로 쓴다**(v13_on = false). ③ 이전 전까지는 블록 ID 산물이 정상이라 켜면 수백 행이 위반이 된다 —
--            ③ 병합과 함께 v3.8 에서 켜고, 그때 제외 목록을 ③ 실측으로 다시 쓴다(claude.ai 판정 2026-10-06).
--   v3.8: (2026-10-07 · 우편함 「코드 — Z-1 ③ 블록 ID 산물 → 원문 ID 이전(LH 102) …」 3) V13 을 켠다(v13_on = true) · 제외 목록을 다시 쓴다.
--         ③ 이전(관리 API 한 트랜잭션 · 기록 zipfit_ops.z1_site_move_log)으로 LH 원문이 있는 MYHOME 분할 행의 산물을 원문 ID 로 옮겼다.
--         제외 목록 v13_keep 은 이전 실측(claude.ai 판정 (가))으로 다시 썼다 — 54블록: 단지명을 정할 수 없는 블록 6(v3.7 그대로) ·
--         url panId 의 LH 행이 같은 카드 그룹 밖인 블록 8 · 옮기면 단지 모양 화면이 바뀌는 카드 그룹 40(Z-2 의 RPC 고침 뒤 옮긴다).
--         새 분석이 블록 ID 에 쓰면(스킬 v9.7 규약 29 위반) 이 줄이 잡는다.
--   v3.9: (2026-10-08 · 우편함 「코드 — Z-2 원문 ID 한 정의 · …」 ② 이전) 제외 목록 v13_keep 을 54 → 6 으로 줄인다 — 그 한 곳뿐이다.
--         Z-2 ① PR-A(원문 ID 한 정의 zipfit_ops.original_lh_id · 단지 모양 회차 거름·주소 정규화) · PR-B(같은 게시물 panId 링크) 뒤
--         ② 이전(관리 API · 카드 그룹마다 한 트랜잭션 · 기록 zipfit_ops.z1_site_move_log)으로 남은 48블록을 원문 ID 로 옮겼다 —
--         단지 모양 카드 그룹 40 + 앞 회차 panId 3(→ …20712) + 영암 2(→ …20393 · 링크 뒤) + 당진·예산 3(→ …20198 · 숨김 해제와 한 트랜잭션).
--         남는 6 = 단지명을 정할 수 없는 블록(v3.7 그대로 — 원문을 보고 단지를 정해야 한다 · 분석 회차 몫).
--   v3.10: (2026-10-12 · 우편함 「코드 — 일정 표 2단계 ①: DDL …」 2·4) 일정 표 announcement_schedule 신설과 함께 셋 · 경로 표 route 에 「우편」.
--         V14a = 일정 행의 stage_text·period_text·scope_text 가 근거 정책 행(policy_id) content_raw 의 부분 문자열인가 ·
--                근거 행 announcement_id 와 같은가. 비교는 V10a 와 같은 strpos(원문 그대로 — 정규화 없음).
--         V14b = period_text 첫 요일 「(월)」~「(일)」이 start_date 의 요일과 같은가(연도 보충 검산 — start_date 가 있을 때만).
--         V14c = 블록 ID 에 일정 행이 있으면 위반 — V13 과 같은 조건(v13_on · 제외 목록 v13_keep)으로 일정 표 하나를 더 본다.
--         V10a 의 route 허용값에 「우편」을 더한다(마이그레이션 2026-10-12_04 의 CHECK 와 같게 — 스킬 12-3 「현장·우편 전용」).
--   v3.11: (2026-10-13 · 우편함 「코드 — 국면 B′ ③ 지방공사」 3) allow_exec_funcs 에 get_last_collected_at 추가 — 그 한 줄뿐이다.
--         출처별 마지막 성공 수집 시각(시각 세 줄)을 화면이 anon 으로 부를 재료다 — 런 기록 표는 anon 이 못 읽어 SECURITY DEFINER
--         (마이그레이션 2026-10-13_01 · supabase/rpc/get_last_collected_at.sql). v3.1·v3.6·v3.7 ① 과 같은 꼴이다.
--   v3.12: (2026-10-14 · 우편함 「코드 — 백업 관문 축 · 불변식 「정책 행 우리 문장 0」 · …」 2) V15 하나를 더한다.
--         V15 = 정책 행 content_raw 에 우리 판단 문장의 표지(v15_words)가 있으면 위반 — 🔴·🔵 · 「확정:」 · 「애초에」 ·
--               「로 읽으시기 바랍니다」. 비교는 strpos(정규식 아님 — 낱말을 글자 그대로). 허용 목록 없음.
--               원문 = 공고문·공급기관 페이지·후속 공지(CLAUDE.md 원칙 30)라 우리 목소리가 정책 행에 들어가면 안 된다 —
--               run 198 뒤 네 줄을 손으로 걷었고(2026-10-14) 새 분석이 다시 넣는 것을 이 줄이 막는다. 2026-10-14 운영 DB 0행.
--               🔴 「⚠️」는 넣지 않았다 — 지금 9행에 있고(원문 표와의 차이를 적은 메모) 무엇을 남길지는 판정 몫이다.
--   v3.13: (2026-10-14 · 우편함 「코드 — 표지 일정 칸이 다른 회차 형제에서 …」 2) V15b 하나를 더한다 — V15 는 그대로다.
--         V15b = category 가 「⚠️」로 시작하지 않는 정책 행(일반 행 · category NULL 포함)의 content_raw 에 「⚠️」가 있으면 위반. 허용 목록 없음.
--               「⚠️」 category 행 자체는 보지 않는다 — 원문 갈림을 알리는 정식 장치다(검증 판정 · 코드 「백업 관문 축 …」 ②).
--               2026-10-14 일반 행 ⚠️ 9행을 걷어 ⚠️ category 행으로 옮겼고(운영 「⚠️ 메모 9행 정리」) 새 분석이 다시 넣는 것을 이 줄이 막는다.
--               2026-10-14 운영 DB 0행.
--   v3.14: (2026-10-15 · 우편함 「코드 — 불변식 「서로 다른 접수 창 ≥ 2 ∧ 경로 0」 · …」 1) V16 하나를 더한다 — 나머지는 그대로다.
--         V16 = 일정 표(announcement_schedule) 접수 행 중 scope_text 가 순위·차수 글자(「순위」·「차수」·「숫자+차」)인 행의
--               서로 다른 창 (start_date, end_date) 이 같은 회차 그룹(get_announcement_group_ids)에서 둘 이상인데,
--               그 그룹의 경로 표(announcement_apply_routes)가 0행이고 그룹에 접수 마감이 오늘 이후인 행이 있으면 위반(스킬 규칙 12-3 —
--               순위로 날짜가 갈리면 경로 표에도 넣는다 · 안 넣으면 카드 날짜 아래 순위별 줄이 뜨지 않는다).
--               🔴 세는 단위는 「서로 다른 창」이다 — 순위 행 수·정형 문장(「신청순위별로 신청접수일이 서로 다르며」)·「1차 … 심사」 낱말로
--               세지 않는다(조사 「스킬 v10.2 재료 실측」 표 2 경계 사례 · …20879 는 순위 행 둘이 같은 날 창 하나 — claude.ai 판정 2026-10-15).
--               V10c(단지 축 근사 · 정책 행 「단지명 :」)가 못 보던 순위 축을 일정 표로 본다. 2026-10-15 운영 DB 0행
--               (순위 창 둘 이상 6공고 — 모두 경로 표 있음).
--   v3.15: (2026-10-16 · 우편함 「코드 — 관리자 페이지 (가) 첫 판 …」) allow_exec_funcs 에 넷을 더한다 — 그 한 곳뿐이다(v3.1·v3.6·v3.7 과 같은 꼴).
--         listing_hidden_keys — 목록 RPC 가 anon 으로 부르는 숨김 키 목록(SECURITY DEFINER · 키만 · 사유·누가 없음).
--         ops_is_admin · ops_status_board · ops_listing_hide — authenticated 만 EXECUTE(anon·PUBLIC 닫음) · 관리자(zipfit_ops.admins)가 아니면
--         ops_is_admin 은 거짓 · 나머지 둘은 예외. 마이그레이션 2026-10-16_03 · supabase/rpc/ 같은 이름 사본.
--   v3.16: (2026-10-29 · 우편함 「코드·운영(브랜치만 · 병합 0) — 런칭 뒤 묶음」 4 · 백로그 「권한 불변식 SQL — 공개 역할에 열린 쓰기·실행 경로 …」) 넷.
--         ① allow_exec_funcs 에 get_announcement_round_ids 추가(같은 회차 ID — 화면이 anon 으로 부를 재료 · 마이그레이션 2026-10-29_01).
--         ② V1 이 보는 relkind 를 r·p 에서 r·p·v·m·f 로 넓힌다 — 뷰·구체화 뷰·외부 표도 쓰기 권한을 본다(2026-10-29 운영 DB 0개 · 생기면 잡는다).
--         ③ V17 기본 권한 — postgres 가 public·zipfit_ops(또는 전역)에 둔 기본 권한(pg_default_acl)이 anon·authenticated 에 표 SELECT 밖
--            (INSERT·UPDATE·DELETE·TRUNCATE·REFERENCES·TRIGGER)·함수 EXECUTE·시퀀스 권한을 주면 위반. 새 표·함수가 열린 채 태어나는 길을 본다
--            (CLAUDE.md 원칙 15 「새 테이블은 쓰기 권한 없이 태어난다」의 장치). 🔴 supabase_admin 기본 권한은 보지 않는다 — postgres 가 그 역할의
--            멤버가 아니라 고칠 수 없고 지금 public 에 열려 있다(원칙 15 ⚠️ · 만든 객체는 V1·V2 가 잡는다). storage 스키마도 보지 않는다(버킷 0 — V4).
--         ④ V18 스키마 권한 — anon·authenticated 가 public·zipfit_ops 에 CREATE 를 갖거나 zipfit_ops 에 USAGE 를 가지면 위반.
--         허용 목록(V1)은 그대로 — saved_announcements(authenticated INSERT·DELETE) + usage_events(anon·authenticated INSERT · 컬럼 단위).
--         2026-10-29 11:20·11:26 KST 운영 DB 실측: 넷 모두 0행(V1 쓰기 경로 = 허용 목록 그대로 · 시퀀스 0 · postgres 기본 권한 public = 표 anon·authenticated r 만 · 함수·시퀀스 닫힘 · 스키마 CREATE 0 · zipfit_ops USAGE 0).
--   v3.17: (2026-10-29 · 우편함 「코드·운영(브랜치만 · 병합 0) — 회차 링크 표 B′」 4) allow_exec_funcs 에 get_announcement_round_chain_ids 추가 — 그 한 줄뿐이다.
--         회차 링크 표 announcement_round_links(마이그레이션 2026-10-29_03)의 권한·RLS 는 V1(쓰기 0)·V5(RLS)·V6(정책)이 본다.
--         표 데이터 줄(양끝 공고 있음)은 표가 생긴 뒤 별도 판에 — 적용 전 기준값 측정이 새 표를 못 읽는다(v3.10 선례).
--   v3.18: (2026-11-05 · 우편함 「표시층 — 커트라인 시안 A」) allow_exec_funcs 에 get_announcement_cutoff_rounds 추가 — 그 한 줄뿐이다.
--          카드 「지난 회차」(LH 합격점수)를 화면이 anon 으로 부른다(SECURITY DEFINER · 필요 칸만 · 마이그레이션 2026-11-05_01 ·
--          supabase/rpc/get_announcement_cutoff_rounds.sql). v3.1·v3.6·v3.11·v3.17 과 같은 꼴이다.
--   v3.19: (2026-11-05 · 우편함 「코드·운영 — 대상주택 공지 감지 설계 · 접수 경로 이메일 …」 2장) 경로 표 route 값 목록에 '이메일' — 그 한 줄(두 자리)뿐이다.
--          마이그레이션 2026-11-05_03 의 route CHECK 와 같은 다섯 값.
--   v3.20: (2026-11-09 · 우편함 「코드·운영 — 쉽게 쓴 말 저장 칸」 1장) V19 — 정책 행 content_plain(마이그레이션 2026-11-09_06)이
--          ⚠️ 행(category 첫 글자 U+26A0)에 있거나 · content_raw 가 빈 행에 있으면 위반. 그 한 CTE 뿐이다.
--          🔴 칸을 to_jsonb(p) ->> 'content_plain' 으로 읽는다 — check 의 적용 전 기준값 측정 때는 칸이 없어 직접 이름으로 읽으면
--             42703 으로 죽는다(v3.10 선례 「적용 전 기준값 측정이 새 표를 못 읽는다」). jsonb 로 읽으면 칸이 없을 때 NULL(위반 0)이다.
--   v3.21: (2026-11-09 · 우편함 「코드·운영(데이터 쓰기) — 출산 가산 숫자 칸 채우기 …」 2 · 기준 위반 ① 재발 막기) V20 — 열린 공고(접수 끝 ≥ 오늘)의 자격 행 중
--          asset_limit = 3.45억 ∧ asset_limit_birth1 빈 칸인데, 그 행 verification_requirements 나 같은 공고 정책 행에 출산(출생) 낱말과 함께
--          출산 자산 가산 금액(「37,900」·「379,000,000」 꼴 — 3.45억 + 10%p)이 있으면 위반. 화면(zfLimitsFor)은 숫자 칸만 읽어 출산자녀 가구 한도가 기준값으로 떨어진다.
--          🔴 열린 공고·3.45억으로 좁혔다 — 닫힌 공고까지 세면 2026-11-09 90행(59공고)이 이미 걸려 「위반 0」 관문을 못 넘는다(그 목록은 우편함 회신 · 다른 회차).
--          비율만 있고 금액이 없는 꼴(오산세교2 …20896)은 이 줄 밖(판정 대기). 2026-11-09 …20730 숫자 칸을 채운 뒤 0 · 되돌리기 전용으로 비우면 그 행 1.
--   v3.22: (2026-11-09 · 우편함 「코드·운영(데이터 쓰기) — 출산 가산 숫자 칸 2차 …」 4) V20 넓힘 — 열린 공고·3.45억 한정을 걷는다.
--          자격 행 asset_limit = A(> 0) ∧ asset_limit_birth1 빈 칸인데, 그 행 vr 나 같은 공고 정책 행(출산·출생 낱말)에 「1명」 금액
--          round(A × 1.1, 백만원)(원 꼴 「270,000,000」 또는 만원 꼴 「27,000」)이 있으면 위반 — 2.37억 → 2.61억 · 2.45억 → 2.70억 · 2.51억 → 2.76억 · 1.08억 → 1.19억 · 3.45억 → 3.79억.
--          🔵 분리 행 꼴은 밖 — 같은 공고에 asset_limit 이 그 1명 금액인 다른 자격 행이 있으면(거창 …20933 · 남원노암 …20988 꼴) 세지 않는다.
--          2026-11-09 열린 6행(전주평화 …19241 · 김제검산1 …19412) · 닫힌 128행(…20730 판의 90 + 넓혀 드러난 38)을 원문 금액으로 채운 뒤 0(태백장성 …20730 1행은 #932)(되돌림 docs/rollback/2026-11-09_birth_bonus_closed_90.sql).
--   v3.23: (2026-11-09 · 우편함 「코드·운영(데이터 쓰기) — 세대 행 extracted_facts 「모집예비자수」 채우기 · 출산 가산 근거 불변식 V21 …」 2장) V21 — 출산 숫자 칸
--          (asset_limit_birth1·_birth2·car_limit_birth1·_birth2)의 값(> 0)이 근거 없이 서 있으면 위반. 근거 = ① 그 행 vr 또는 같은 공고 정책 행 원문에
--          그 금액(원 꼴 「379,000,000」 또는 만원으로 나누어떨어지면 만원 꼴 「37,900」 · 쉼표 있어도 없어도)이 있다 ② 같은 공고 다른 자격 행의 같은 칸이 같은 값.
--          🔴 표준 쌍 허용목록을 두지 않는다 — 근거 축만 넓혔다. 2026-11-09 1,818칸 중 14칸이 근거 없음 → 형제 행 8칸 · 원문 표 문장을 vr 에 옮긴 6칸(…20679 · …20723 · …20794 p4) 뒤 0.
--   v3.24: (2026-11-10 · 우편함 「코드·운영 — 11-09 정돈 셋 …」 ②) 칸 꼴 둘. V22 — 가구원수 소득 가산 칸(income_pct_household1_bonus·_2_bonus)은
--          가산 %p 꼴이라 30 넘으면 위반(최종 % 를 잘못 넣은 꼴을 잡는다 · 2026-11-10 314행 최대 20). V23 — 출산 소득 칸(income_pct_birth1·_birth2)은
--          최종 % 꼴이라 같은 행 기준 소득 %(income_pct)보다 커야 한다 — 둘 다 NULL 아니고 출산 칸 ≤ 기준이면 위반(가산 %p 를 넣은 꼴 · 2026-11-10 221행 중 0).
-- 읽기 전용. 위반이 있으면 그 행만 나온다. 아무 행도 안 나오면 통과.
with
allow_write_tables(relname, privs) as (
  values ('saved_announcements', 'DELETE,INSERT'),
         ('usage_events',        'INSERT')          -- 화면이 직접 쓰는 로그 (컬럼 단위 GRANT)
),
-- 정책 0이어도 괜찮은 테이블 (내부 로그 — 화면이 읽지 않는다)
--   ⚠️ 비워 두면 V6가 collection_run_log를 잡는다. 넣을지는 아래 주석 참조
allow_empty_policy(relname) as (
  select null::text where false   -- 지금은 비어 있다(=예외 없음)
),
-- 공개 역할이 SELECT 해도 되는 칸(v3.42 · V31) — 2026-12-14 실측 그대로 · 표마다 칸 이름을 쉼표로(칸 순서 = attnum)
allow_select_cols(relname, cols, roles) as (
  select v.relname, v.cols, case when v.relname = 'saved_announcements' then 'authenticated' else 'anon,authenticated' end   -- v3.43 역할 칸
  from (values
  ('announcement_apply_routes', 'id,announcement_id,policy_id,route,site_text,period_text,note_text,place_text,start_date,end_date,sort_order,'
           || 'extracted_by,created_at,phase_text,site_label,target_text'),
  ('announcement_complexes', 'announcement_id,complex_id,source,created_at'),
  ('announcement_holdings', 'announcement_id,source_file,content_sha256,row_no,sido_nm,sigungu_nm,address_raw,units_held,area_min,area_max,'
           || 'deposit_min,deposit_max,rent_min,rent_max,has_elevator,basis_text,basis_date'),
  ('announcement_extras', 'id,announcement_id,extra_type,building_address,dong_ho,file_url,file_hash,created_at,unit_key,unit_key_source,'
           || 'site_label,source_url,content_sha256,rotate_deg'),
  ('announcement_policies', 'id,announcement_id,announcement_label,category,content_raw,source_file,created_at,site_label,seq,content_plain,'
           || 'content_plain_at,content_plain_check,key_rank,source_page,section_path,depth,table_cells,value_conflict'),
  ('announcement_post_links', 'lh_announcement_id,linked_announcement_id,linked_group_key,evidence_kind,evidence,rule_version,created_at'),
  ('announcement_round_links', 'earlier_announcement_id,later_announcement_id,added_by,evidence,created_at'),
  ('announcement_schedule', 'id,announcement_id,policy_id,stage,stage_text,period_text,start_date,end_date,scope_text,site_label,sort_order,'
           || 'extracted_by,created_at'),
  ('announcements', 'id,source,announcement_id,title,region,housing_type,supply_org,apply_start,apply_end,status,url,is_target,'
           || 'is_metro,is_notified,collected_at,updated_at,created_at,is_revised,original_id,announcement_date,area_min,'
           || 'area_max,rent_min,rent_max,deposit_min,deposit_max,total_units,move_in_date,target_type,heating_type,sido_nm,'
           || 'sigungu_nm,mymy_applicable,recruit_multiplier,application_method,supply_form,housing_change_allowed,'
           || 'pair_announcement_key,operator_type,recruitment_zone,subscription_account_required,included_appliances,'
           || 'precise_address,is_relaxed_recruitment,relaxation_detail,selection_method,subscription_months_required,'
           || 'subscription_payments_required,contract_before_verification,rent_exemption_until,rent_exemption_note,'
           || 'revision_note,revised_at,before_pblanc_id,special_notes,revised_at_source,housing_type_family,'
           || 'doc_submit_announce_date,doc_submit_start,doc_submit_end,winner_announce_date,contract_start,contract_end,'
           || 'building_name,attachment_urls,detail_fetch_fail_count,detail_fetch_last_attempt,hidden_from_listing,'
           || 'first_announcement_date,schedule_varies,apply_start_confirmed,apply_end_confirmed,last_seen_at,title_dedup_key,'
           || 'apply_end_list,apply_end_detail,unit_list_state,unit_list_policy_id,unit_fixed_at,unit_fixed_policy_id,'
           || 'lease_term_text,attachment_urls_confirmed,url_confirmed'),
  ('complex_aliases', 'id,complex_id,alias_type,alias_value,source,evidence,added_by,confirmed,created_at'),
  ('complex_geo', 'id,matched_from,complex_id,source,lat,lng'),
  ('complexes', 'id,kind,supplier,sido_nm,sigungu_nm,road_key,display_name,lh_sbd_lgo_no,lat,lng,created_at'),
  ('document_templates', 'id,doc_category,housing_type,recruitment_mode,supply_form,eligibility_basis,verification_scope,'
           || 'requirement_level,content_hash,sample_source,first_seen_date,last_confirmed_date,note'),
  ('eligibility_criteria', 'id,region,housing_type,supply_form,rank,income_pct,income_pct_dual_income,asset_limit,car_limit,'
           || 'source_announcement_id,created_at,announcement_id,subscription_months_required,subscription_payments_required,'
           || 'income_limit_exempt,asset_limit_exempt,verification_requirements,eligibility_schema_type,effective_date,'
           || 'basis_announcement_id,age_min,age_max,basis_note,income_pct_birth1,income_pct_birth2,asset_limit_birth1,'
           || 'asset_limit_birth2,car_limit_birth1,car_limit_birth2,manual_check_note,age_exception_note,'
           || 'income_pct_household1_bonus,income_pct_household2_bonus,income_base,site_label,seq,this_round_open,basis_notice'),
  ('housing_type_map', 'source_table,source,housing_type,std_type,mapped_by,note,created_at'),
  ('housing_type_std', 'name,sort_order,is_housing,description'),
  ('housing_units', 'id,announcement_label,announcement_id,region_office,sido_nm,sigungu_nm,building_name,address,area_sqm,'
           || 'floor_info,deposit,monthly_rent,unit_type,conversion_date,extra_note,source_file,created_at,has_elevator,'
           || 'deposit_priority1,rent_priority1,recruit_count,total_units,unit_group,supply_target,group_recruit_count,'
           || 'extracted_facts,extracted_by,seq,complex_id'),
  ('kukmin_rent_per_sqm_rank', 'announcement_id,title,complex_key,complex_name,sido,sigungu,area_label,rent_per_sqm,area_rank,area_complexes,'
           || 'is_low'),
  ('median_income_monthly', 'standard_year,household_size,income_100,source_title,source_url,source_note,checked_on,applies_from'),
  ('policy_category_classes', 'category,axis,class_name,mapped_by,created_at'),
  ('policy_classes', 'axis,name,sort_order,description'),
  ('policy_row_classes', 'policy_id,axis,class_name,reason,created_at'),
  ('rental_housing_history', 'id,stat_id,detected_at,단지명,형명,field_name,old_value,new_value'),
  ('rental_housing_stats', 'id,collected_at,source_updated_at,임대종류,광역시도,시군구,도로명주소,단지명,형명,세대수,주택유형,임대사업자,준공일자,건물형태,난방방식,공급면적_전용,공급면적_공용,'
           || '임대보증금,월임대료,전환보증금'),
  ('saved_announcements', 'id,user_id,announcement_id,created_at'),
  ('scoring_criteria', 'id,region,housing_type,criteria_item,criteria_detail,points,source_announcement_id,created_at'),
  ('supply_org_period_trust', 'supply_org,period_trust,checked_posts,wrong_posts,last_checked_on,note,recorded_by,created_at,updated_at'),
  ('urban_worker_monthly_income', 'standard_year,household_size,income_100,source_title,source_url,source_note,checked_on,applies_from')
  ) v(relname, cols)
),
allow_exec_funcs(proname) as (
  values
    ('announcement_dedup_key'), ('get_announcements_deduped'),
    ('get_announcement_group_ids'), ('get_announcement_blocks'),
    ('get_document_templates_for'), ('get_rental_stats_summary'),
    ('compute_announcement_flags'), ('protect_created_at'),
    ('protect_detail_columns'), ('set_revised_at'), ('update_updated_at'),
    ('get_announcement_price_summary'), ('get_revision_analysis_done'),
    ('get_announcement_sites'), ('get_last_collected_at'),
    ('listing_hidden_keys'), ('ops_is_admin'), ('ops_status_board'), ('ops_listing_hide'),
    ('get_announcement_round_ids'), ('get_announcement_round_chain_ids'),
    ('get_announcement_cutoff_rounds'), ('listing_pending_rechecks'), ('listing_analysis_done_ids'),
    ('get_rent_per_sqm_quartiles'), ('get_map_complex_points')
),

-- ① public 테이블 쓰기 권한이 허용목록 밖
v1 as (
  select 'V1 테이블 쓰기' as check_name,
         c.relname as subject,
         string_agg(distinct g.priv, ',' order by g.priv) as detail
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  cross join lateral (select unnest(array['INSERT','UPDATE','DELETE','TRUNCATE']) as priv) p
  cross join lateral (
    -- 🔴 INSERT·UPDATE는 컬럼 단위 GRANT가 있을 수 있어 has_any_column_privilege로 본다.
    --    has_table_privilege는 컬럼 단위를 못 보고 false를 돌려준다(2026-09-14 실측).
    --    DELETE·TRUNCATE는 컬럼 권한이 없어 has_any_column_privilege가 22023으로 죽는다.
    select p.priv
    where case when p.priv in ('INSERT','UPDATE')
               then has_any_column_privilege('anon', c.oid, p.priv)
                 or has_any_column_privilege('authenticated', c.oid, p.priv)
               else has_table_privilege('anon', c.oid, p.priv)
                 or has_table_privilege('authenticated', c.oid, p.priv) end
  ) g(priv)
  where n.nspname = 'public' and c.relkind in ('r','p','v','m','f')
  group by c.relname
  having c.relname not in (select relname from allow_write_tables)
      or string_agg(distinct g.priv, ',' order by g.priv)
         is distinct from (select privs from allow_write_tables a where a.relname = c.relname)
),

-- ② public 함수 EXECUTE가 허용목록 밖
v2 as (
  select 'V2 함수 EXECUTE' as check_name,
         p.proname as subject,
         case when p.prosecdef then 'SECURITY DEFINER' else 'INVOKER' end as detail
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and (has_function_privilege('anon', p.oid, 'EXECUTE')
      or has_function_privilege('authenticated', p.oid, 'EXECUTE'))
    and p.proname not in (select proname from allow_exec_funcs)
),

-- ③ 시퀀스 권한
v3 as (
  select 'V3 시퀀스 권한' as check_name,
         c.relname as subject,
         string_agg(distinct g.priv, ',' order by g.priv) as detail
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  cross join lateral (select unnest(array['SELECT','UPDATE','USAGE']) as priv) p
  cross join lateral (
    select p.priv
    where has_sequence_privilege('anon', c.oid, p.priv)
       or has_sequence_privilege('authenticated', c.oid, p.priv)
  ) g(priv)
  where n.nspname = 'public' and c.relkind = 'S'
  group by c.relname
),

-- ④ storage 버킷 (생기면 storage 기본 권한을 먼저 닫는다)
v4 as (
  select 'V4 storage 버킷' as check_name, b.name as subject,
         case when b.public then 'public' else 'private' end as detail
  from storage.buckets b
),

-- ⑤ RLS 없는 public 테이블
v5 as (
  select 'V5 RLS 미적용' as check_name, c.relname as subject, 'relrowsecurity=false' as detail
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
),

-- ⑥ RLS는 켰는데 정책이 0개 + anon에 SELECT가 열려 있다 (읽기가 조용히 빈다)
--    🔴 anon SELECT가 없으면 정책 0은 정상이다 — 두 조건이 함께여야 증상이다
v6 as (
  select 'V6 RLS 정책 0' as check_name, c.relname as subject,
         'policies=0 + anon SELECT' as detail
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
    and has_table_privilege('anon', c.oid, 'SELECT')
    and not exists (select 1 from pg_policy p where p.polrelid = c.oid)
    and c.relname not in (select relname from allow_empty_policy)
),

-- ⑦ 기본기준 행에 한도가 비었는데 수기확인 메모도 없다
v7 as (
  select 'V7 기본기준 한도' as check_name,
         coalesce(housing_type,'(null)') || '/' || coalesce(supply_form,'(null)') || '/' || coalesce(rank::text,'-') as subject,
         concat_ws(' ',
           case when asset_limit is null then 'asset_limit=NULL' end,
           case when car_limit   is null
                     and not (id = '39d44cc1-1ba2-4282-9cfd-15a5b53a99c4'
                              and housing_type = '매입임대' and supply_form = '전세형')
                then 'car_limit=NULL' end) as detail
  from eligibility_criteria
  where announcement_id is null
    and manual_check_note is null
    and (asset_limit is null
         -- 🔴 v3.2 예외 — 기본기준 매입임대/전세형 한 행만. 원문에 자동차 개별 기준이 없다:
         --    basis 「2.신혼·신생아Ⅱ입주자모집공고문(2026.06.30).pdf」 p.4 「총자산 36,200만원 이하,」 ·
         --    p.5 「• 총자산가액 = 부동산가액+자동차가액+ 금융자산가액+기타자산가액-부채 / • 자동차가액은 총자산에 합산」.
         --    그 basis 공고(2015122300020255)의 기준 행도 car_limit NULL이다(2026-09-23 B22, 다운님 판정).
         --    id 로 특정한다 — housing_type·supply_form 만으로 걸면 같은 이름의 행이 새로 생겼을 때 예외가 번진다.
         or (car_limit is null
             and not (id = '39d44cc1-1ba2-4282-9cfd-15a5b53a99c4'
                      and housing_type = '매입임대' and supply_form = '전세형')))
),
-- ⑧ 보관 기간 — usage_events 최고령 행이 1년 + 유예(7일)보다 오래됐으면 위반
--   🔵 having이 0행 문제를 저절로 푼다: 표가 비면 min()이 NULL이고 NULL < x 는 NULL이라 행이 안 나온다.
--   ⚠️ 유예는 삭제(정확히 1년)가 아니라 감시에 둔다 — 삭제에 유예를 두면 처리방침이 약속한 1년을 넘겨 보관하게 된다.
v8 as (
  select 'V8 보관기간' as check_name,
         min(occurred_at)::text as subject,
         (now() - min(occurred_at))::text as detail
  from public.usage_events
  having min(occurred_at) < now() - interval '1 year 7 days'
),
-- ⑨ unit_key 가 같은 공고 세대 행 묶음에 닿지 않는다 (스킬 불변식 10)
v9 as (
  select 'V9 unit_key 닿지 않음' as check_name,
         x.announcement_id || ' · ' || x.id::text as subject,
         'unit_key=' || x.unit_key || ' · source=' || coalesce(x.unit_key_source,'(null)') as detail
  from announcement_extras x
  where x.unit_key is not null
    and not exists (
      select 1 from housing_units h
      where h.announcement_id = x.announcement_id
        and x.unit_key in (
          coalesce(nullif(btrim(h.building_name),''), h.address, '주소 정보 없음'),
          coalesce(nullif(btrim(h.building_name),''), h.address, '주소 정보 없음') || '::' || coalesce(h.unit_group, h.unit_type),
          coalesce(nullif(btrim(h.building_name),''), h.address, '주소 정보 없음') || '::' || h.unit_type))   -- v3.25: 묶음 안 특정 형 평면도(스킬 v11.4 「건물::unit_type」)
),
-- ⑩-a′ 경로 route 허용값 = DB CHECK 값(v3.35) — 글자 목록을 박지 않는다.
route_ok as (
  select (select array_agg(m[1] order by m[1])
            from pg_constraint c
            cross join lateral regexp_matches(pg_get_constraintdef(c.oid), '''([^'']+)''::text', 'g') m
           where c.conrelid = 'public.announcement_apply_routes'::regclass
             and c.conname = 'announcement_apply_routes_route_check') as a
),
v10d as (
  select 'V10d 경로 CHECK 읽기' as check_name, 'announcement_apply_routes_route_check' as subject,
         '제약을 못 읽음 — V10a route 대조가 비었다(제약 이름 바뀜·지워짐)' as detail
  from route_ok where a is null or cardinality(a) = 0
),
-- ⑩-a 경로 표 행이 근거 모집일정 행의 부분 문자열이 아니다 (스킬 불변식 11)
v10a as (
  select 'V10a 경로 부분문자열' as check_name,
         r.announcement_id || ' · ' || r.id::text as subject,
         concat_ws(' ',
           case when p.id is null then 'policy_id 없음' end,
           case when p.id is not null and p.category <> '모집일정' then 'category=' || p.category end,
           case when p.id is not null and strpos(p.content_raw, r.period_text) = 0 then 'period_text' end,
           case when p.id is not null and r.site_text  is not null and strpos(p.content_raw, r.site_text)  = 0 then 'site_text' end,
           case when p.id is not null and r.phase_text is not null and strpos(p.content_raw, r.phase_text) = 0 then 'phase_text' end,
           case when p.id is not null and r.note_text  is not null and strpos(p.content_raw, r.note_text)  = 0 then 'note_text' end,
           case when not (r.route = any (coalesce((select a from route_ok), array[r.route]))) then 'route=' || r.route end) as detail
  from announcement_apply_routes r
  left join announcement_policies p on p.id = r.policy_id
  where p.id is null or p.category <> '모집일정'
     or strpos(p.content_raw, r.period_text) = 0
     or (r.site_text  is not null and strpos(p.content_raw, r.site_text)  = 0)
     or (r.phase_text is not null and strpos(p.content_raw, r.phase_text) = 0)
     or (r.note_text  is not null and strpos(p.content_raw, r.note_text)  = 0)
     or not (r.route = any (coalesce((select a from route_ok), array[r.route])))
),
-- ⑩-c 단지별 일정인데 경로 0행 — 단지 축 근사(위 머리 주석)
sites as (
  select p.announcement_id, (regexp_match(p.content_raw, '^단지명\s*:\s*(.+)$', 'n'))[1] as site
  from announcement_policies p
  where p.category = '모집일정'
),
cand as (
  select distinct s.announcement_id from sites s where s.site is not null
),
grp as (
  select c.announcement_id rep, g gid from cand c cross join lateral get_announcement_group_ids(c.announcement_id) g
),
v10c as (
  select 'V10c 단지별 일정인데 경로 0행' as check_name,
         min(grp.rep) as subject,
         string_agg(distinct s.site, ' | ') as detail
  from grp join sites s on s.announcement_id = grp.gid and s.site is not null
  join announcements a on a.announcement_id = grp.rep
  where coalesce(a.apply_end_confirmed, a.apply_end) >= (now() at time zone 'Asia/Seoul')::date
  group by grp.rep
  having count(distinct s.site) >= 2
     and not exists (select 1 from announcement_apply_routes r join get_announcement_group_ids(grp.rep) gg on gg = r.announcement_id)
),
-- ⑫ 완료 계열 매입 공고에 목록 세대 행 주소와 맞는 홍보물이 있는데 이미지 0 (스킬 불변식 12 · v3.5)
-- 그룹 ID 는 공고마다 한 번만 펼친다(홍보물 행마다 부르면 수백 번이다 — v3.4 V12 주석의 관리 API 한도).
promo_addr as (
  select distinct pa.announcement_id, regexp_replace(split_part(hu.address, '(', 1), '\s', '', 'g') as k
  from (select distinct announcement_id from announcement_promo_files) pa
  cross join lateral get_announcement_group_ids(pa.announcement_id) g(gid)
  join housing_units hu on hu.announcement_id = g.gid
  where hu.address is not null
),
promo as (
  select pf.announcement_id, count(*) as files from announcement_promo_files pf
  join promo_addr ad on ad.announcement_id = pf.announcement_id
   and ad.k = regexp_replace(split_part(coalesce(nullif(btrim(pf.dng_hs_adr), ''), pf.row_address, ''), '(', 1), '\s', '', 'g')
  group by pf.announcement_id
),
v12 as (
  select 'V12 목록 주소 홍보물 있는데 이미지 0' as check_name,
         pr.announcement_id as subject,
         'status=' || aa.status || ' · 목록 주소 홍보물 ' || pr.files || '파일 · 접수마감 ' || coalesce(a.apply_end_confirmed, a.apply_end)::text as detail
  from promo pr
  join announcement_analysis aa on aa.announcement_id = pr.announcement_id and public.analysis_status_done(aa.status, true)
  join announcements a on a.announcement_id = pr.announcement_id
  where not exists (
    -- 그룹 ID 를 먼저 펼친 뒤 id 같음으로 찾는다 — `x.announcement_id in (select get_…(…))` 꼴은
    -- 표 전체를 돌며 함수를 부르게 돼 관리 API 한도를 넘겼다(2026-09-29 실측).
    select 1 from get_announcement_group_ids(pr.announcement_id) g(gid)
    join announcement_extras x on x.announcement_id = g.gid)
),
-- ⑬ 산물 있는 블록 ID (v3.7 신설 · v3.8 켬 · 위 머리 주석)
--    블록 ID = LH 원문 행(announcement_id = MYHOME url 의 panId)이 있는 MYHOME 행. 그 ID 에 산물이 있으면 「원문 ID 하나에 둔다」(Z) 위반.
v13_on(on_) as (
  values (true)
),
v13_keep(aid) as (   -- Z-2 ② 이전 뒤 실측(2026-10-08) — 6블록. 단지명을 정할 수 없는 블록(비세대 산물 ∧ 블록 세대 단지명 ≠ 1)
  values
  ('20652_1_서울특별시_영등포구'),
  ('20686_2_경기도_김포시'),
  ('20686_3_경기도_김포시'),
  ('20690_2_경기도_김포시'),
  ('20690_3_경기도_김포시'),
  ('21187_경상남도')
),
v13_pan(pan, apply_end) as materialized (   -- v3.53 같은 panId · 같은 마감일 MYHOME 블록이 둘 이상인 LH 공고(다블록)
  select b.pan, b.apply_end
  from (select substring(url from 'panId=([0-9]+)') as pan, apply_end from announcements where source = 'MYHOME') b
  join announcements l on l.source = 'LH' and l.announcement_id = b.pan
  group by 1, 2
  having count(*) >= 2
),
v13_cand(aid) as materialized (   -- 싼 조건 ⓐⓑⓒⓔ 를 먼저 — 아래 ⓓ 의 원문 ID 함수를 남은 몇 블록에만 부른다
  select h.aid
  from (select announcement_id as aid, min(building_name) as bn, min(address) as ad
          from housing_units
         group by 1
        having count(*) = count(address) and count(distinct address) = 1
           and count(*) = count(building_name) and count(distinct building_name) = 1) h
  join announcements m on m.announcement_id = h.aid and m.source = 'MYHOME' and m.precise_address = h.ad
  join v13_pan b on b.pan = substring(m.url from 'panId=([0-9]+)') and b.apply_end = m.apply_end
  where not exists (select 1 from eligibility_criteria e where e.announcement_id = h.aid)
    and not exists (select 1 from announcement_policies p where p.announcement_id = h.aid)
    and not exists (select 1 from announcement_apply_routes r where r.announcement_id = h.aid)
    and not exists (select 1 from announcement_extras x where x.announcement_id = h.aid
                      and coalesce(nullif(btrim(x.site_label), ''), split_part(x.unit_key, '::', 1), '') <> h.bn)
),
v13_orig(aid, orig) as materialized (
  select c.aid, zipfit_ops.original_lh_id(c.aid) from v13_cand c
),
v13_multi(aid) as (   -- MYHOME 다블록 세대 행(다운님 2026-12-07) — 머리 주석 ⓐ~ⓔ 를 모두 만족하는 블록
  select o.aid from v13_orig o
  where not exists (select 1 from housing_units u where u.announcement_id = o.orig)
),
v13 as (
  select 'V13 산물 있는 블록 ID' as check_name,
         x.aid as subject,
         string_agg(x.tbl || ' ' || x.n, ' · ' order by x.tbl) as detail
  from (
    select announcement_id as aid, 'housing_units' as tbl, count(*) as n from housing_units group by 1
    union all select announcement_id, 'eligibility_criteria', count(*) from eligibility_criteria group by 1
    union all select announcement_id, 'announcement_policies', count(*) from announcement_policies group by 1
    union all select announcement_id, 'announcement_apply_routes', count(*) from announcement_apply_routes group by 1
    union all select announcement_id, 'announcement_extras', count(*) from announcement_extras group by 1
  ) x
  join announcements m on m.announcement_id = x.aid and m.source = 'MYHOME'
  where (select on_ from v13_on)
    and x.aid not in (select aid from v13_keep)
    and x.aid not in (select aid from v13_multi)
    and exists (select 1 from announcements l
                where l.source = 'LH' and l.announcement_id = substring(m.url from 'panId=([0-9]+)'))
  group by x.aid
),
-- ⑭ 일정 표(v3.10 신설 · 위 머리 주석)
v14a as (
  select 'V14a 일정 부분문자열' as check_name,
         s.announcement_id || ' · ' || s.id::text as subject,
         concat_ws(' ',
           case when p.announcement_id <> s.announcement_id then 'announcement_id≠근거(' || p.announcement_id || ')' end,
           case when strpos(p.content_raw, s.stage_text)  = 0 then 'stage_text' end,
           case when strpos(p.content_raw, s.period_text) = 0 then 'period_text' end,
           case when s.scope_text is not null and strpos(p.content_raw, s.scope_text) = 0 then 'scope_text' end) as detail
  from announcement_schedule s
  join announcement_policies p on p.id = s.policy_id
  where p.announcement_id <> s.announcement_id
     or strpos(p.content_raw, s.stage_text)  = 0
     or strpos(p.content_raw, s.period_text) = 0
     or (s.scope_text is not null and strpos(p.content_raw, s.scope_text) = 0)
),
v14b as (
  select 'V14b 일정 요일' as check_name,
         s.announcement_id || ' · ' || s.id::text as subject,
         'period_text 요일=' || w.d || ' · start_date=' || s.start_date::text || '(' ||
           substr('월화수목금토일', extract(isodow from s.start_date)::int, 1) || ')' as detail
  from announcement_schedule s
  cross join lateral (select (regexp_match(s.period_text, '\(\s*([월화수목금토일])\s*\)'))[1] as d) w
  where s.start_date is not null and w.d is not null
    and strpos('월화수목금토일', w.d) <> extract(isodow from s.start_date)::int
),
v14c as (
  select 'V14c 일정 행 있는 블록 ID' as check_name,
         s.announcement_id as subject,
         'announcement_schedule ' || count(*) as detail
  from announcement_schedule s
  join announcements m on m.announcement_id = s.announcement_id and m.source = 'MYHOME'
  where (select on_ from v13_on)
    and s.announcement_id not in (select aid from v13_keep)
    and exists (select 1 from announcements l
                where l.source = 'LH' and l.announcement_id = substring(m.url from 'panId=([0-9]+)'))
  group by s.announcement_id
),

-- ⑮ 정책 행 content_raw 에 우리 판단 문장(v3.12) — 낱말을 글자 그대로(strpos) 찾는다. 허용 목록 없음.
v15_words(w) as (
  values ('🔴'), ('🔵'), ('확정:'), ('애초에'), ('로 읽으시기 바랍니다')
),
v15 as (
  select 'V15 정책 행 우리 판단 문장' as check_name,
         p.announcement_id || ' · ' || p.id::text as subject,
         'category=' || coalesce(p.category, '') || ' · 낱말 ' || string_agg(w.w, ',' order by w.w) as detail
  from announcement_policies p
  join v15_words w on strpos(p.content_raw, w.w) > 0
  group by p.announcement_id, p.id, p.category
),

-- ⑮b 일반 정책 행 content_raw 에 「⚠️」(v3.13) — category 가 「⚠️」로 시작하는 행만 「⚠️」를 쓸 수 있다. 허용 목록 없음.
--   비교 글자는 U+26A0 한 글자(U&'\26A0') — 「⚠️」(U+26A0 U+FE0F)와 FE0F 없는 「⚠」를 함께 잡는다(2026-10-14 ⚠️ category 138행은 전부 FE0F 꼴).
v15b as (
  select 'V15b 일반 정책 행 ⚠️' as check_name,
         p.announcement_id || ' · ' || p.id::text as subject,
         'category=' || coalesce(p.category, '') as detail
  from announcement_policies p
  where strpos(p.content_raw, U&'\26A0') > 0
    and coalesce(left(p.category, 1), '') <> U&'\26A0'
),

-- ⑯ 순위·차수 접수 창이 둘 이상인데 경로 0행(v3.14) — 일정 표 기준 · 세는 단위 = 서로 다른 창(start_date, end_date).
--   그룹 ID 는 후보 공고마다 한 번만 펼친다(V12 와 같은 까닭 — 관리 API 한도).
v16_cand as (
  select distinct s.announcement_id from announcement_schedule s
  where s.stage = '접수' and s.start_date is not null and s.scope_text ~ '순위|차수|[0-9]\s*차'
),
v16_grp as (
  select c.announcement_id as rep, g as gid from v16_cand c cross join lateral get_announcement_group_ids(c.announcement_id) g
),
v16 as (
  select 'V16 순위·차수 접수 창 둘 이상인데 경로 0행' as check_name,
         gr.rep as subject,
         count(distinct (s.start_date, s.end_date)) || '창 · ' ||
           string_agg(distinct s.scope_text || ' ' || s.start_date || '~' || coalesce(s.end_date::text, ''), ' | ') as detail
  from v16_grp gr
  join announcement_schedule s on s.announcement_id = gr.gid
   and s.stage = '접수' and s.start_date is not null and s.scope_text ~ '순위|차수|[0-9]\s*차'
  where exists (select 1 from v16_grp g2 join announcements a on a.announcement_id = g2.gid
                where g2.rep = gr.rep and coalesce(a.apply_end_confirmed, a.apply_end) >= (now() at time zone 'Asia/Seoul')::date)
    and not exists (select 1 from v16_grp g3 join announcement_apply_routes r on r.announcement_id = g3.gid
                    where g3.rep = gr.rep)
  group by gr.rep
  having count(distinct (s.start_date, s.end_date)) >= 2
),

-- ⑰ 기본 권한(v3.16) — postgres 가 둔 기본 권한이 공개 역할에 표 SELECT 밖·함수·시퀀스를 열어 둔다
v17 as (
  select 'V17 기본 권한' as check_name,
         coalesce(n.nspname, '(전역)') || '/' || d.defaclobjtype::text as subject,
         string_agg(pg_get_userbyid(x.grantee) || '=' || x.privilege_type, ',' order by pg_get_userbyid(x.grantee), x.privilege_type) as detail
  from pg_default_acl d
  left join pg_namespace n on n.oid = d.defaclnamespace
  cross join lateral aclexplode(d.defaclacl) x
  where pg_get_userbyid(d.defaclrole) = 'postgres'
    and (n.nspname is null or n.nspname in ('public', 'zipfit_ops'))
    and pg_get_userbyid(x.grantee) in ('anon', 'authenticated')
    and not (d.defaclobjtype = 'r' and x.privilege_type = 'SELECT')
  group by 2
),

-- ⑱ 스키마 권한(v3.16) — 공개 역할이 public·zipfit_ops 에 만들 수 있거나 zipfit_ops 를 쓸 수 있다
v18 as (
  select 'V18 스키마 권한' as check_name, n.nspname || ':' || r.rn as subject,
         concat_ws(',', case when has_schema_privilege(r.rn, n.oid, 'CREATE') then 'CREATE' end,
                        case when n.nspname = 'zipfit_ops' and has_schema_privilege(r.rn, n.oid, 'USAGE') then 'USAGE' end) as detail
  from pg_namespace n cross join (values ('anon'), ('authenticated')) r(rn)
  where n.nspname in ('public', 'zipfit_ops')
    and (has_schema_privilege(r.rn, n.oid, 'CREATE')
      or (n.nspname = 'zipfit_ops' and has_schema_privilege(r.rn, n.oid, 'USAGE')))
),

-- ⑲ 쉽게 쓴 말(v3.20) — ⚠️ 행에 content_plain · content_raw 빈 행에 content_plain
v19 as (
  select 'V19 쉽게 쓴 말 자리' as check_name,
         p.announcement_id || ' · ' || p.id::text as subject,
         case when coalesce(left(p.category, 1), '') = U&'\26A0' then '⚠️ 행에 content_plain' else 'content_raw 빈 행에 content_plain' end as detail
  from announcement_policies p
  where to_jsonb(p) ->> 'content_plain' is not null
    and (coalesce(left(p.category, 1), '') = U&'\26A0' or coalesce(btrim(p.content_raw), '') = '')
),

-- ⑳ 출산 자산 가산 금액이 있는데 숫자 칸 빈 칸(v3.21 · v3.22 넓힘) — 기준 A 의 1명 금액 round(A × 1.1, 백만원)이 vr·정책 행에 · 분리 행 꼴 밖
v20c as (
  select ec.*, (round(ec.asset_limit * 1.1 / 1000000) * 1000000)::bigint as tgt
  from eligibility_criteria ec
  where ec.asset_limit > 0 and ec.asset_limit_birth1 is null and ec.announcement_id is not null
),
v20p as (
  select c.*, '(^|[^0-9,])(' || regexp_replace(to_char(c.tgt, 'FM999,999,999,999'), ',', ',?', 'g') || '|'
                            || regexp_replace(to_char(c.tgt / 10000, 'FM999,999'), ',', ',?', 'g') || ')([^0-9]|$)' as pat
  from v20c c
),
v20 as (
  select 'V20 출산 자산 가산 금액 있는데 숫자 칸 빈 칸' as check_name,
         p.announcement_id || ' · ' || p.id::text as subject,
         concat_ws(' · ', '기준 ' || p.asset_limit || ' → 1명 ' || p.tgt,
                   case when coalesce(p.verification_requirements::text, '') ~ '출산|출생' and coalesce(p.verification_requirements::text, '') ~ p.pat then 'vr' end,
                   case when exists (select 1 from announcement_policies q where q.announcement_id = p.announcement_id
                                      and q.content_raw ~ '출산|출생' and q.content_raw ~ p.pat) then '정책 행' end) as detail
  from v20p p
  where ((coalesce(p.verification_requirements::text, '') ~ '출산|출생' and coalesce(p.verification_requirements::text, '') ~ p.pat
          and exists (select 1 from jsonb_each_text(case when jsonb_typeof(p.verification_requirements) = 'object' then p.verification_requirements else '{}'::jsonb end) x(k, v)
                       where x.v ~ p.pat and not (p.supply_form is not null and substring(x.v from '(?:^|\n)[^/\n]*\(((?:신혼부부|한부모|청년|대학생|고령자|신생아|다자녀|주거급여수급자)(?:\s*[·,]\s*(?:신혼부부|한부모|청년|대학생|고령자|신생아|다자녀|주거급여수급자))*)\) / ') is not null
                         and not exists (select 1 from regexp_split_to_table(substring(x.v from '(?:^|\n)[^/\n]*\(((?:신혼부부|한부모|청년|대학생|고령자|신생아|다자녀|주거급여수급자)(?:\s*[·,]\s*(?:신혼부부|한부모|청년|대학생|고령자|신생아|다자녀|주거급여수급자))*)\) / '), '\s*[·,]\s*') w where strpos(p.supply_form, w) > 0))))   -- v3.44 다른 공급유형용 가산 표 예외
      or exists (select 1 from announcement_policies q where q.announcement_id = p.announcement_id
                  and q.content_raw ~ '출산|출생' and q.content_raw ~ p.pat
                  and not (p.supply_form is not null and substring(q.content_raw from '(?:^|\n)[^/\n]*\(((?:신혼부부|한부모|청년|대학생|고령자|신생아|다자녀|주거급여수급자)(?:\s*[·,]\s*(?:신혼부부|한부모|청년|대학생|고령자|신생아|다자녀|주거급여수급자))*)\) / ') is not null
                         and not exists (select 1 from regexp_split_to_table(substring(q.content_raw from '(?:^|\n)[^/\n]*\(((?:신혼부부|한부모|청년|대학생|고령자|신생아|다자녀|주거급여수급자)(?:\s*[·,]\s*(?:신혼부부|한부모|청년|대학생|고령자|신생아|다자녀|주거급여수급자))*)\) / '), '\s*[·,]\s*') w where strpos(p.supply_form, w) > 0))))   -- v3.44
    and not exists (select 1 from eligibility_criteria s where s.announcement_id = p.announcement_id and s.id <> p.id and s.asset_limit = p.tgt)
),
v21v as (
  select ec.id, ec.announcement_id, x.col, x.val,
         coalesce(ec.verification_requirements::text, '') || ' ' || coalesce((select string_agg(p.content_raw, ' ') from announcement_policies p where p.announcement_id = ec.announcement_id), '') as ev
  from eligibility_criteria ec
  cross join lateral (values ('asset_limit_birth1', ec.asset_limit_birth1), ('asset_limit_birth2', ec.asset_limit_birth2),
                             ('car_limit_birth1', ec.car_limit_birth1), ('car_limit_birth2', ec.car_limit_birth2)) x(col, val)
  where ec.announcement_id is not null and x.val is not null and x.val > 0
),
v21 as (
  select 'V21 출산 숫자 칸 값이 근거 금액과 다름' as check_name, v.announcement_id || ' · ' || v.id::text || ' · ' || v.col as subject, v.val::text as detail
  from v21v v
  where not exists (select 1 from eligibility_criteria s where s.announcement_id = v.announcement_id and s.id <> v.id
                      and (to_jsonb(s) ->> v.col) is not null and (to_jsonb(s) ->> v.col)::bigint = v.val)
    and v.ev !~ ('(^|[^0-9,])(' || regexp_replace(to_char(v.val, 'FM999,999,999,999'), ',', ',?', 'g')
                 || case when v.val % 10000 = 0 then '|' || regexp_replace(to_char(v.val / 10000, 'FM999,999'), ',', ',?', 'g') else '' end || ')([^0-9]|$)')
),
v22 as (
  select 'V22 가구원수 소득 가산 칸이 가산 %p 꼴 아님(> 30)' as check_name, ec.announcement_id || ' · ' || ec.id::text || ' · ' || x.col as subject, x.val::text as detail
  from eligibility_criteria ec
  cross join lateral (values ('income_pct_household1_bonus', ec.income_pct_household1_bonus), ('income_pct_household2_bonus', ec.income_pct_household2_bonus)) x(col, val)
  where x.val is not null and x.val > 30
),
v23 as (
  select 'V23 출산 소득 칸이 최종 % 꼴 아님(≤ 기준 소득 %)' as check_name, ec.announcement_id || ' · ' || ec.id::text || ' · ' || x.col as subject, x.val::text || ' ≤ ' || ec.income_pct::text as detail
  from eligibility_criteria ec
  cross join lateral (values ('income_pct_birth1', ec.income_pct_birth1), ('income_pct_birth2', ec.income_pct_birth2)) x(col, val)
  where ec.income_pct is not null and x.val is not null and x.val <= ec.income_pct
),
v24 as (
  select 'V24 꼭 볼 것 순위(key_rank) 겹침·범위 밖' as check_name, k.announcement_id || ' · 순위 ' || k.r as subject,
         case when k.r !~ '^[123]$' then '1~3 밖' else '같은 공고 같은 순위 ' || k.n || '행' end as detail
  from (select p.announcement_id, to_jsonb(p) ->> 'key_rank' as r, count(*) as n
          from announcement_policies p where to_jsonb(p) ->> 'key_rank' is not null group by 1, 2) k
  where k.n > 1 or k.r !~ '^[123]$'
),
v24b_lm as (   -- get_announcement_group_ids 의 link_map 과 같은 규칙(함께 고친다)
  select distinct on (l.linked_announcement_id) l.linked_announcement_id as aid, lh.title_dedup_key as lh_key
    from announcement_post_links l join announcements lh on lh.announcement_id = l.lh_announcement_id
   where lh.title is not null and lh.hidden_from_listing is not true
   order by l.linked_announcement_id, l.lh_announcement_id
),
v24b_kr as materialized (
  select p.announcement_id, p.key_rank::text as r, coalesce(lm.lh_key, a.title_dedup_key) as k
    from announcement_policies p join announcements a on a.announcement_id = p.announcement_id
    left join v24b_lm lm on lm.aid = a.announcement_id
   where p.key_rank is not null
),
v24b_sus as materialized (
  select distinct kr.announcement_id from v24b_kr kr
   where kr.k in (select x.k from v24b_kr x group by x.k, x.r having count(*) > 1)
),
v24b as (
  select 'V24b 꼭 볼 것 순위(key_rank) 카드 묶음 같은 회차 안 겹침' as check_name, h.ids[1] || ' 묶음 · 순위 ' || h.r as subject,
         '같은 회차 ' || cardinality(h.ids) || '공고 중 ' || h.aids || ' 에 같은 순위 ' || h.n || '행' as detail
  from (select g.ids, kr.r, count(*) as n, string_agg(distinct kr.announcement_id, ', ') as aids
          from (select distinct (select array_agg(x.announcement_id order by x.announcement_id) from get_announcement_round_ids(a.announcement_id) x where x.same_round) as ids
                  from v24b_sus a) g
          join (select p.announcement_id, p.key_rank::text as r from announcement_policies p where p.key_rank is not null) kr
            on kr.announcement_id = any(g.ids)
         group by 1, 2) h
  where h.n > 1
),
v25a as (
  select 'V25a 단지 키 같은 도로명 다른 시군구' as check_name, c.k as subject, '시군구 ' || c.s as detail
  from (select x ->> 'road_key' as k, string_agg(distinct x ->> 'sigungu_nm', ', ') as s, count(distinct x ->> 'sigungu_nm') as n
          from (select to_jsonb(c0) as x from complexes c0 where to_regclass('public.complexes') is not null) q
         where x ->> 'road_key' is not null and x ->> 'sigungu_nm' is not null group by 1) c
  where c.n > 1
),
v25b as (
  select 'V25b 세대 행 단지 kind ↔ 공고 매입 축 어긋남' as check_name, h.x ->> 'announcement_id' || ' · hu ' || (h.x ->> 'id') as subject,
         'complex ' || c.id || ' kind ' || c.kind || ' · 공고 ' || coalesce(a.housing_type, '-') || ' / ' || coalesce(a.housing_type_family, '-') as detail
  from (select to_jsonb(h0) as x from housing_units h0) h
  join complexes c on c.id = (h.x ->> 'complex_id')::bigint
  join lateral (select a0.housing_type, a0.housing_type_family,
                       (coalesce(a0.housing_type_family, '') = '매입임대' or coalesce(a0.housing_type, '') ~ '매입|전세임대|집주인') as is_buy
                  from announcements a0 where a0.announcement_id = h.x ->> 'announcement_id' order by a0.source limit 1) a on true
  where h.x ->> 'complex_id' is not null
    and ((c.kind = 'build' and a.is_buy) or (c.kind = 'buy' and not a.is_buy))
),
v26_on(on_) as (
  values (false)
),
v26 as (
  select 'V26 블록 ID 상태 행' as check_name, b.aid as subject,
         '원문 ID ' || b.orig || ' · 상태 ' || b.status as detail
  from (select aa.announcement_id as aid, aa.status, zipfit_ops.original_lh_id(aa.announcement_id) as orig
          from announcement_analysis aa
          join announcements m on m.announcement_id = aa.announcement_id and m.source <> 'LH'
         where (select on_ from v26_on)) b
  where b.orig is not null and b.orig <> b.aid
    and b.aid not in (select aid from v13_keep)
    and b.aid not in (select linked_announcement_id from zipfit_ops.linked_separate_notices)
),
v25c as (
  select 'V25c LH 단지 코드 꼴 아님' as check_name, z.t || ' · ' || z.v as subject, '꼴은 C/D + 숫자 5자리' as detail
  from (select 'complex_aliases lh_code' as t, ca.alias_value as v from complex_aliases ca where ca.alias_type = 'lh_code'
        union all select 'complexes.lh_sbd_lgo_no', c.lh_sbd_lgo_no from complexes c where c.lh_sbd_lgo_no is not null) z
  where z.v !~ '^[CD][0-9]{5}$'
),

-- ㉘ 정책 행 표 격자(v3.37) — table_cells 채운 행의 table_cells_problems ≠ {}
v28 as (
  select 'V28 정책 행 표 격자 어긋남' as check_name,
         p.announcement_id || ' · ' || p.id::text as subject,
         array_to_string(x.problems, ' · ') as detail
  from announcement_policies p
  cross join lateral (select public.table_cells_problems(p.table_cells, p.content_raw) as problems offset 0) x
  where p.table_cells is not null and jsonb_typeof(p.table_cells) <> 'null'
    and cardinality(x.problems) > 0
),

-- ㉙ 세대 비고 속 우리 문장 꼴(v3.38) — 길잡이 「확인해 주세요」를 지운 뒤 ⚠️ · 표기 주의 · 확인 · 추정 · 임의 · 반영 · 유지
v29 as (
  select 'V29 세대 비고 속 우리 문장 꼴' as check_name,
         h.announcement_id || ' · ' || h.id::text as subject,
         substring(regexp_replace(h.extra_note, '확인해\s*주세요', '', 'g') from '.{0,20}(⚠️|표기\s*주의|확인|추정|임의|반영|유지).{0,20}') as detail
  from housing_units h
  where h.extra_note is not null
    and regexp_replace(h.extra_note, '확인해\s*주세요', '', 'g') ~ '⚠️|표기\s*주의|확인|추정|임의|반영|유지'
),

-- ㉚ complex_geo 공개 칸(v3.40) — 화면이 anon 으로 읽는 다섯 칸 밖을 공개 역할이 SELECT 하면 위반
v30 as (
  select 'V30 complex_geo 공개 칸' as check_name,
         r.rolname || '.' || a.attname as subject,
         'SELECT' as detail
  from pg_attribute a
  cross join (values ('anon'), ('authenticated')) r(rolname)
  where a.attrelid = 'public.complex_geo'::regclass and a.attnum > 0 and not a.attisdropped
    and a.attname not in ('id', 'matched_from', 'complex_id', 'lat', 'lng', 'source')
    and has_column_privilege(r.rolname, a.attrelid, a.attnum, 'SELECT')
),

-- ㉛ 공개 칸 허용 목록(v3.42) — 공개 역할이 SELECT 할 수 있는 public 표·뷰 칸이 allow_select_cols 밖이면 위반(새 칸이 저절로 공개되는 꼴)
v31 as (
  select 'V31 공개 칸 허용 목록 밖' as check_name,
         r.rolname || '.' || c.relname || '.' || a.attname as subject,
         case when l.relname is null then '표가 목록에 없음' when not (r.rolname = any(string_to_array(l.roles, ','))) then '역할이 목록에 없음' else '칸이 목록에 없음' end as detail
  from pg_class c
  join pg_namespace ns on ns.oid = c.relnamespace
  join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
  cross join (values ('anon'), ('authenticated')) r(rolname)
  left join allow_select_cols l on l.relname = c.relname
  where ns.nspname = 'public' and c.relkind in ('r','p','v','m','f')
    and has_column_privilege(r.rolname, c.oid, a.attnum, 'SELECT')
    and (l.relname is null or not (a.attname = any(string_to_array(l.cols, ','))) or not (r.rolname = any(string_to_array(l.roles, ','))))
)

select * from v1
union all select * from v2
union all select * from v3
union all select * from v4
union all select * from v5
union all select * from v6
union all select * from v7
union all select * from v8
union all select * from v9
union all select * from v10a
union all select * from v10d
union all select * from v10c
union all select * from v12
union all select * from v13
union all select * from v14a
union all select * from v14b
union all select * from v14c
union all select * from v15
union all select * from v15b
union all select * from v16
union all select * from v17
union all select * from v18
union all select * from v19
union all select * from v20
union all select * from v21
union all select * from v22
union all select * from v23
union all select * from v24
union all select * from v24b
union all select * from v25a
union all select * from v25b
union all select * from v25c
union all select * from v26
union all select * from v28
union all select * from v29
union all select * from v30
union all select * from v31
order by 1, 2;
