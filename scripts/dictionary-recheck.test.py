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
print(f"dictionary-recheck {n}/{n}")
