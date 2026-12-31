// 대기열에서 조용히 사라진 후보 가름(2026-12-31 · 우편함 「1231 코드·운영 3」 3) — 후보·산 대기열 행은 ops-check.mjs 의 dispatch_orphan 질의가 낸다.
//   산 행(waiting·sent·claimed)이 있는 것 = 같은 공고 번호 ∨ 같은 묶음 키 ∧ 같은 마감(대기열의 고유 키 (group_key, apply_end) 그대로).
//   왜 둘째 줄: 분석을 기다리는 동안 정정본이 들어오면 대표가 정정본으로 바뀌지만 대기열 행은 원공고 번호로 남는다(발송기는 뺐던 행만 번호를 고쳐 쓴다).
//     2026-12-30 19:25 — 원공고 …21268 행이 살아 있는데 대표 …21274 가 「누락」으로 걸렸다. 루틴(run 841)은 그 행으로 …21274 를 분석했다.
//   🔴 키가 글자 그대로 같을 때만이다 — 정정·첨부·차수 몫(키 뒤 ' #정정 …')이나 마감이 다른 회차의 행은 일반 몫을 대신하지 않는다.
const day = v => String(v ?? '').slice(0, 10)
export function judgeOrphan({ cands, queue }) {
  const ids = new Set(queue.map(q => String(q.id))), keys = new Set(queue.map(q => `${q.k}|${day(q.e)}`))
  return cands.filter(c => !ids.has(String(c.id)) && !keys.has(`${c.k}|${day(c.e)}`)).map(c => c.id)
}
