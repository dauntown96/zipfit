#!/usr/bin/env python3
"""python3 scripts/dictionary-recheck.test.py — dictionary-recheck.py 의 빠른 502 다시 부르기 · dict_n 사전 칸 키 시험(관리 API 호출 0)."""
import importlib.util
import sys
from pathlib import Path

spec = importlib.util.spec_from_file_location("rc", Path(__file__).with_name("dictionary-recheck.py"))
rc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rc)


class R:
    def __init__(self, code, body=None, text=""):
        self.status_code, self._b, self.text = code, body, text

    def json(self):
        return self._b


def fake(seq):
    calls = {"n": 0}

    def post(*a, **k):
        i = calls["n"]
        calls["n"] += 1
        return seq[min(i, len(seq) - 1)]
    return post, calls


slept = []
rc._SLEEP = lambda s: slept.append(s)
n = 0


def t(name, got, want):
    global n
    assert got == want, f"{name}: {got!r} != {want!r}"
    n += 1
    print("ok", name, "—", got)


rc._POST, c = fake([R(502), R(201, [{"j": {"a": 1}}])])
r = rc.run_sql("select 1", 10)
t("빠른 502 한 번 → 30초 쉬고 다시 · 통과", (r["status"], r["result"], c["n"], slept), ("ok", {"a": 1}, 2, [30]))

slept.clear()
rc._POST, c = fake([R(502), R(502)])
r = rc.run_sql("select 1", 10)
t("빠른 502 두 번 → 오류(502) · 시간 초과 아님", (r["status"], "오류(502)" in r["error"], c["n"], slept), ("error", True, 2, [30]))

slept.clear()
rc._POST, c = fake([R(200, [{"j": 5}])])
r = rc.run_sql("select 1", 10)
t("200 → 다시 부르지 않음", (r["status"], c["n"], slept), ("ok", 1, []))

t("dict_n 잎이 있으면 사전 칸 키 = dict_n", rc.dict_key("purchase-general-rank.sql", {"ug_hu": 9, "dict_n": 9}), "dict_n 9")
t("dict_n 없으면 종전 DICT_KEY", rc.dict_key("rewin-restriction.sql", {"재당첨제한": 3}), "재당첨제한 3")
t("둘 다 없으면 —", rc.dict_key("winner-date-placeholder.sql", {"x": 1}), "—")
# 🔵 2026-12-01(서른아홉째 4) — 열린 카드 모수 표지(-- dict_scope: open_cards): 줄어듦 → 모수 이동 · 표지 없으면 종전 줄어듦 · 값 바뀜은 그대로
import tempfile
with tempfile.TemporaryDirectory() as d:
    dd = Path(d)
    (dd / "open.sql").write_text("-- 머리\n-- dict_scope: open_cards\nselect 1;\n", encoding="utf-8")
    (dd / "plain.sql").write_text("-- 머리\nselect 1;\n", encoding="utf-8")
    ok = lambda res: {"status": "ok", "result": res, "seconds": 0.1, "sha256": "x"}
    base = {"files": {"open.sql": ok({"n_cards": 30}), "plain.sql": ok({"n_cards": 30}), "open2.sql": ok({"med": 5})}}
    (dd / "open2.sql").write_text("-- dict_scope: open_cards\nselect 1;\n", encoding="utf-8")
    _, v = rc.report({"open.sql": ok({"n_cards": 27}), "plain.sql": ok({"n_cards": 27}), "open2.sql": ok({"med": 7})}, base, dd)
    t("표지 있는 파일 줄어듦 → 모수 이동", v["open.sql"]["verdict"], "모수 이동")
    t("표지 없는 파일 → 종전 줄어듦", v["plain.sql"]["verdict"], "줄어듦")
    t("표지 있어도 값 바뀜은 그대로", v["open2.sql"]["verdict"], "값·결론이 바뀜")
t("move-in-date 에 표지", rc.scope_of("move-in-date.sql"), "open_cards")
# 🔵 2026-12-29(「1229 코드·운영 4」 일 3) — --years: 연도 거름만 바꾼다 · 거름 없는 파일은 건너뛴다 · 거름 밖 2026은 멈춘다
t("--years 한 해", rc.parse_years("2027"), (2027, 2027))
t("--years 두 해", rc.parse_years("2026-2027"), (2026, 2027))
for bad in ("27", "2027-2026", "2027;drop"):
    try:
        rc.parse_years(bad); got = "받음"
    except SystemExit:
        got = "거절"
    t(f"--years 「{bad}」", got, "거절")
t("한 해로 바꿈(머리 주석 2026은 버림)", rc.with_years("-- 2026\nselect 1 where a.yr=2026 and yr = 2026", (2027, 2027)), "select 1 where a.yr=2027 and yr=2027")
t("두 해로 바꿈", rc.with_years("select 1 where a.yr=2026 and x", (2026, 2027)), "select 1 where a.yr between 2026 and 2027 and x")
t("연도 거름 없음 → 건너뜀", rc.with_years("select 1", (2027, 2027)), None)
try:
    rc.with_years("select '2026-03' where a.yr=2026", (2027, 2027)); got = "받음"
except ValueError:
    got = "멈춤"
t("거름 밖 2026 → 멈춤", got, "멈춤")
none = sorted(f.name for f in rc.SQL_DIR.glob("*.sql") if rc.with_years(f.read_text(encoding="utf-8"), (2027, 2027)) is None)
t("거름 없는 파일 = 표 전체·열린 카드를 세는 다섯", none, ["common-forms.sql", "local-corp-period-trust.sql", "move-in-date.sql", "sh-recruiting-not-open.sql", "source-page-diff.sql"])
print(f"dictionary-recheck {n}/{n}")
