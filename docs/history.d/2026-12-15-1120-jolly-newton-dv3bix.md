# 2026-12-15 — 자동 — run 681 · 충북 신혼·신생아 매입임대Ⅱ(전세형) 예비입주자 분석

- 깨어난 방식: 발송기 호출 run 681(이번 몫 1건 · 남은 대기 2건 · 사유 next) · 루틴 지시 v2.32 · 스킬 analysis v11.16 · reverify v5.15 · record v2.13(착수 때 불러옴 · 압축 없음)
- 후속 처리: 0(📮 진행 중 보기 — 「운영 — 데이터 쓰기」 진행 요청 없음)
- 대상: 2015122300021204 「[충북지역본부]신혼·신생아 매입임대주택Ⅱ(전세형) 예비입주자 모집공고(261215)」(공고 2026-12-15 · 접수 12-28~12-30 인터넷·모바일) · 원문 ID = 자신 · 대표 = 자신(쓰기 직전 다시 확인 같음)
- 원문: 공고문 PDF 15쪽(2쪽 맞붙임) · hwpx · QnA hwpx · 공급대상주택목록 xlsx 1시트 — fetch-attachment 문지기 경유 upload 4(uploaded · sha 일치) · Drive `[임시] 2015122300021204`(ensure_folder로 만듦)
- 선례: 서울 4차 …21157(run 606) 정책 행 꼴 · ⚠️ 「신청 후 신청내용 변경 가능 여부」 꼴 — 본부가 달라 표 칸마다 이 공고 hwpx 셀로 다시 대조 · QnA 41문항 중 40행은 서울과 원문 글자 같아 요점 다시 씀
- 상태: 완료 · 쓰기 11:18 KST 한 트랜잭션(생존 가드 · analysis_write_guard 통과 · 피할 창 밖) · 되돌리기 시험 11:16·11:17 KST(저장소 불변식 v3.45 새 위반 0 — 그 사이 병합된 #1616 get_map_complex_points는 기존 위반으로 잡힘)
- 반영: housing_units 7(서원 6 · 흥덕 1 · 기본 칸 = 80%초과 벌 · priority1 = 80%이하 벌) · eligibility_criteria 5(1~5순위 · 130%/200% · 총자산 3.62억 · 출산 3.96억/4.31억) · announcement_policies 100(⚠️ 1 · QnA 41 · table_cells 3 · key_rank 2 · 쉽게 쓴 말(요점) 99/99) · announcement_schedule 8 · announcement_apply_routes 1(인터넷·모바일) · 이미지 0(LH 홍보물 등록 0)
- 공고 칸: mymy_applicable true(p.1 선언 문장) · pair_announcement_key chungbuk_20261215_sinhonsingenga(이 공고 그룹만 — 짝 …21202 신혼·신생아Ⅰ은 분석 때 같은 키) · 최하층 행 0
- 글자 층: 글자겹침 「3-1」「3-2」 → ③-1·③-2 · 입주순위 표 사용자 영역 글머리 → • · 「유산·낙태」·「소득·자산」 · QnA 메모 필드 둘 미적재
- 검사: 호수 7 = 목록 7행 · 전환 해당 없음(전세형) · complex_link_announcements unit 7 · new_complex 5 · 새 category 매핑 0
- 분석률(analysis_rate.sql · 02:18 UTC): 57/59(이번에 완료로 닫은 1 = 분자 증가분)
- 우편함: 「자동 — run 681 · 2026-12-15 11:19 KST · 대상 1」
