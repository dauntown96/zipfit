// 트리거 바인딩 = supabase/rpc/triggers.sql 사본(2026-11-30 · 우편함 「코드·운영 — 스물여덟째」 2 · 백로그 「트리거 정의는 사본 대조 밖이다」).
//   fn_copy 는 트리거가 부르는 함수 본문만 본다 — 어느 표에 · 언제(BEFORE/AFTER) · 무슨 조건(WHEN)으로 걸리는지는 사본 대조 밖이었다.
//   대조: DB pg_get_triggerdef 한 줄씩 ↔ 사본의 「CREATE TRIGGER …;」 한 줄씩(md5 · 끝 「;」·앞뒤 빈칸 무시) — 양쪽 차집합 0이어야 통과.
//   범위는 fn_copy 와 같다 — public · zipfit_ops 스키마 · 내부 트리거(제약 트리거 등 tgisinternal) 제외.
//   🔴 꺼진 트리거(tgenabled 'D')도 걸린다 — 정의 글자는 같아도 안 돈다(글자 대조로는 안 보이는 꼴).
import { createHash } from 'node:crypto'

export const TRIGGER_COPY_SQL = `
  select coalesce(json_agg(json_build_object('name', n.nspname || '.' || c.relname || '.' || t.tgname,
           'def', pg_get_triggerdef(t.oid), 'en', t.tgenabled) order by n.nspname, c.relname, t.tgname), '[]'::json) j
  from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace
  where not t.tgisinternal and n.nspname in ('public', 'zipfit_ops')`

const norm = s => String(s).trim().replace(/;\s*$/, '').trim()
const md5 = s => createHash('md5').update(norm(s), 'utf8').digest('hex')
const nameOf = def => (norm(def).match(/^CREATE (?:CONSTRAINT )?TRIGGER (\S+)/) || [])[1] || norm(def).slice(0, 40)

// 사본 파일 글자 → 「CREATE TRIGGER」 줄 목록(주석·빈 줄 밖)
export function parseTriggerCopy(text) {
  return String(text).split('\n').map(l => l.trim()).filter(l => /^CREATE (CONSTRAINT )?TRIGGER /.test(l))
}

// rows = TRIGGER_COPY_SQL 결과 · lines = parseTriggerCopy 결과 → { n, bad: [글자] }
export function judgeTriggerCopy(rows, lines) {
  const db = new Map(), cp = new Map(), bad = []
  for (const r of rows || []) db.set(md5(r.def), r)
  for (const l of lines || []) {
    const h = md5(l)
    if (cp.has(h)) bad.push(`${nameOf(l)}: 사본에 같은 줄 두 번`)
    cp.set(h, l)
  }
  for (const [h, r] of db) {
    if (!cp.has(h)) bad.push(`${r.name}: DB ${h.slice(0, 8)}… ≠ 사본`)
    if (r.en === 'D') bad.push(`${r.name}: 꺼짐(tgenabled D)`)
  }
  for (const [h, l] of cp) if (!db.has(h)) bad.push(`${nameOf(l)}: 사본 ${h.slice(0, 8)}… DB에 없음`)
  return { n: db.size, bad }
}
