# 2026-12-20 — 자동 run 791 · …21216 경남 기숙사형 청년주택(여성전용) 신규 분석

- 깨어남: 발송기 「ZipFit 분석 발송 run 791 · 이번 몫 1건 · 남은 대기 7건 · 사유 returned」(run 790 미착수 회수분) · 루틴 지시 v2.32 · 스킬 analysis v11.16 · reverify v5.15 · record v2.13(착수 때 · 압축 없음) · 우편함 「운영 — 데이터 쓰기」 진행 요청 0장 · 막는 이슈 0(열린 #1657 health-ops-soft · #1636 dictionary-recheck).
- 잡은 몫: `2015122300021216` 「[경남지역본부] 기숙사형 청년주택(여성전용) 예비입주자 모집공고」(공고 12-17 · 접수 12-28~12-30) · 원문 ID = 자신(`original_lh_id`) · 묶음 = LH 행 + MYHOME `21686_경상남도`.
- 원문: Drive `[임시] 2015122300021216` 폴더 새로 확보(ensure_folder) · 문지기 경유 업로드 4(모두 `uploaded`) — 공고문 hwpx(sha 41a27ae7…) · PDF 22쪽(sha 9a7b14a9…) · 공급주택목록 xlsx 시트 1 · 6행(sha 727e82c0…) · QnA hwpx(sha 43f9ca37…). 전문 읽음(PDF·hwpx·QnA·목록). 목록에 개인 보안 칸 없음.
- DB 데이터 쓰기 1트랜잭션(16:40 KST · 관리 API · 생존 가드 + analysis_write_guard(…, 791) · 원문 ID·대표 다시 확인 · 되돌리기 시험 16:39 통과 · 저장소 불변식 v3.49 위반 0 → 0):
  - 정책 92(공고문 55 · QnA 33 · ⚠️ 3 — 정책 문장은 hwpx · PDF 대조 통과 행은 PDF 이름·쪽 · 표 행은 hwpx 이름·쪽 NULL) · 꼭 볼 것 2(중복신청 불가 · 성별분리) · section_path·depth 채움 · table_cells 9(table_cells_match fill만) · 쉽게 쓴 말(요점) 89/89(걸림 0 · 같은 원문 요점 다시 씀 56 · 새로 씀 33).
  - 일정 7(공고 · 접수 · 서류대상발표 · 자격검증 · 결과발표 · 계약 · 입주) · 서류제출 단계 제외 1(⚠️ 「서류제출 기간 종료일」 — p.1 「2026.1.8.(금)」 ↔ p.5 「’27.1.8.(금)」 · schedule.md 6절) · 경로 1(인터넷·모바일).
  - 자격 3(1·2·3순위 · 소득 100% · 가구원 가산 20/10 · 공급대상 키 · 선례 따름 …21150) · 세대 6(창원장군동3가(상우더헤라우스) · 단독(1인) 4 · 공동(2인) 2 · 보증금 600,000 · 월 79,000~98,000) · 갤러리 0(LH 홍보물 버튼 파일 0).
  - announcements.mymy_applicable = true(묶음 2행 · 원문 「“MyMy서비스” 적용 공고입니다」) · 짝 키 0 · 최하층 행 0 · selection_method NULL(원문 전산추첨 ↔ QnA 「가점」 갈림 ⚠️).
  - announcement_analysis 「완료」(batch_label 2026-12-20-자동run791) · 새 category 매핑 2개 5행(policy_category_unmapped 0) · complex_link_announcements 변경 0.
  - 형제 스냅샷 …20194(같은 건물 남성전용 6/25) 세대 3 · 정책 6 · 자격 3 불변.
- 분석률 51/56(16:41 KST · 07:41 UTC) — 분자 +1(이 공고).
