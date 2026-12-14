# 2026-12-14 — 코드·운영 — V13 예외(run 672) + 💡 권한 점검 2건

우편함 「코드·운영 — V13 예외(run 672) + 💡 권한 점검 2건 (12-14)」(4368aaa7e155810e8cef) · 다운님 승인 12-14 11:44 「1~4 모두 네 권장대로」.

- (가) 표 다시 쓰기 실측 감지 — `.github/db/migrate.py` check 가 되돌리기 전용 트랜잭션 안에서 적용 전·후 `pg_class.relfilenode`(public · zipfit_ops 표·구체화 뷰)를 견줘, 바뀐 표를 크기와 함께 ⚠️로 적는다(실패 아님 · 글 꼴 `TABLE_REWRITE_WARN`과 같은 자리 · 글 꼴 ⚠️ 없이 잡히면 「🔎 글 꼴 ⚠️ 없이 실측으로만 잡힘」). 💡 4298aaa7e155813a96e4.
  - 시험(로컬 `migrate.py check` · 시험 파일은 커밋 안 함): 동적 SQL 안 `add column … default clock_timestamp()`(zipfit_ops.z1_site_move_log) → 「⚠️ 실측 표 다시 쓰기 1표 — 2.7MB · 🔎 글 꼴 ⚠️ 없이」 · 기본값 없는 `add column` → 「✅ 0」 · 두 번 모두 운영 지문 전후 같음.
- (나) 불변식 v3.42 V31 — 공개 역할(anon · authenticated)이 SELECT 할 수 있는 public 표·뷰 칸이 허용 목록 `allow_select_cols`(2026-12-14 실측 27관계 · 363칸 · 두 역할 같음) 밖이면 위반. 💡 4308aaa7e1558173b4a6.
  - 되돌리기 전용 시험: `rental_housing_history`에 칸 하나 + 새 공개 표 하나 → 4줄(역할 2 × 2) 잡음 · 시험 뒤 칸·표 남은 것 0.
- run 672(…21192 하남 장기전세) 판정 「나」 — 분석 묶음이 블록 `21662_1_경기도_하남시`(세대 2) · `21662_2_경기도_하남시`(세대 1)에 쓴 뒤 v3.41 V13 위반 2 → v3.42 `v13_keep`에 두 블록 → 위반 0.
