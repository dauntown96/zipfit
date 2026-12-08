# 2026-12-08 — 코드·운영 12-08 다섯째 PR B: 사전 dict_n 잎 21 · 임대 통계 변동 기록 잇기 · LH 임대기간 수집

- 우편함 「코드·운영 — 12-08 다섯째」 2·4 · 덧 ⑥.
- 사전 SQL 21파일 바깥 한 겹에 `dict_n`(둘째 회신 ⑤ 후보): asset-245m·251m·345m = `n` · move-in-date = `with_doc` · public-rental-50y = 새 잎 `elig_anns`(자격 행 있는 공고 수 — `elig_rows` 는 행 수) · 나머지 16 = `anns`. 셈 잎 없는 4(happy-priority · no-home · rental-type · source-page-diff)는 비움.
  - 같은 회차 전후 실행(`--save-run` 둘 · 14:5x KST): 21파일 기존 잎 바뀜 0 · 새 잎은 `dict_n`(+ public-rental-50y `elig_anns`)뿐. 기준선 파일은 다시 쓰지 않음(주간 재계산은 「수만 늘어남 · 새 잎 1」로 보인다).
- `collect-rental-stats`: `detectAndRecordChanges()` 호출 0(09-02 저장소에 들어올 때부터)을 잇는다 — 실행마다 같은 `source_updated_at` 기존 행(id·키·감시 칸 넷)을 1000행씩 한 번 읽어 두고 upsert 전 배치마다 메모리 비교 → `rental_housing_history`에 500행씩. 새 행은 기록 안 함. 응답에 `changes`. `requireEnv` 셋은 2026-09-12에 이미 들어가 있어 0.
- `collect-announcements`: 상세 `dsEtcInfo[0].LSTR_CTS` → `announcements.lease_term_text`(칸은 PR A #1497) · probe 상세에 `ds_etc_info_keys` · `ds_etc_info_head`(값 앞 200자).
- 화면 0.
