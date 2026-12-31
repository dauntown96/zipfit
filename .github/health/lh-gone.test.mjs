// lh-gone.mjs 시험 — node .github/health/lh-gone.test.mjs [--live]
//   기본: 판정 글자만(DB 0). --live: 가짜 공고 표(VALUES)를 물린 SQL 을 관리 API 로 돌린다(읽기만 · 운영 행을 만들지도 고치지도 않는다).
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { lhGoneSql, judgeLhGone, supersededSql } from './lh-gone.mjs'

let n = 0
const t = (name, f) => { f(); n++; console.log(`ok ${name}`) }
const j = x => ({ ok_at: 'x', open: 5, n: 0, ids: [], ...x })
t('뺀 것이 있어도 남은 것이 없으면 통과 · 뺀 id 를 적는다', () => {
  const r = judgeLhGone(j({ sup: ['A'] })); assert.equal(r.status, 'pass'); assert.match(r.value, /이어받아 뺌 1: A/)
})
t('남은 것이 하나라도 있으면 경고', () => {
  const r = judgeLhGone(j({ n: 1, ids: [{ id: 'B', days: 3 }], sup: ['A'] })); assert.equal(r.status, 'warn'); assert.match(r.value, /^1: B\(3일째/)
})
t('sup 칸이 없어도 돈다', () => assert.equal(judgeLhGone(j({})).status, 'pass'))

if (process.argv.includes('--live')) {
  const row = o => ({ id: 1, key: 'K', rev: false, fad: '2030-01-01', end: '2030-01-20', st: '공고중', hid: false, seen: 0, det: 0, ...o })
  const days = d => d == null ? 'null::timestamptz' : `now() - interval '${d * 1440} minutes'`
  const fake = rows => `ann_t as (select * from (values ${rows.map(o => { const r = row(o); return `('LH','T','${r.key}','${r.id}',${r.rev},'${r.fad}'::date,'${r.end}'::date,'${r.st}',${r.hid},${days(r.seen)},${days(r.det)})` }).join(',')})
    v(source,title,title_dedup_key,announcement_id,is_revised,first_announcement_date,apply_end,status,hidden_from_listing,last_seen_at,detail_fetch_last_attempt))`
  const dir = mkdtempSync(join(tmpdir(), 'lh-gone-'))
  const run = sql => { const f = join(dir, 'q.sql'); writeFileSync(f, sql); return JSON.parse(execFileSync('python3', ['scripts/zf-call.py', 'sql', f], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })) }
  const gone = rows => { const x = run(lhGoneSql().replaceAll('public.announcements', 'ann_t').replace(/^\s*with /, `with ${fake(rows)}, `))[0].j; return [x.ids.map(i => i.id).join(), x.sup.join()] }
  const late = rows => run(`with ${fake(rows)} select coalesce(string_agg(a.announcement_id, ',' order by a.announcement_id), '') x from ann_t a
    where a.detail_fetch_last_attempt < now() - interval '90 minutes' and not ${supersededSql('a', { fresh: "now() - interval '1 day'" }).replaceAll('public.announcements', 'ann_t')}`)[0].x
  const O = { id: 1, seen: 5, det: 5 }, R = { id: 2, rev: true }
  const both = (name, rows, g, l) => t(name, () => { assert.deepEqual(gone(rows), g); assert.equal(late(rows), l) })
  both('정정본이 목록에 있으면 원공고를 뺀다', [O, R], ['', '1'], '')
  both('마감을 옮긴 정정(첫 공고일 같음)도 뺀다', [O, { ...R, end: '2030-02-01' }], ['', '1'], '')
  both('혼자 사라지면 경고', [O], ['1', ''], '1')
  both('정정본까지 사라지면 둘 다 경고', [O, { ...R, seen: 3, det: 3 }], ['1,2', ''], '1,2')
  both('같은 제목이어도 정정 행이 아니면 경고', [O, { ...R, rev: false }], ['1', ''], '1')
  both('같은 제목 다른 회차 정정이면 경고', [O, { ...R, fad: '2030-03-01', end: '2030-03-20' }], ['1', ''], '1')
  both('제목이 다르면 경고', [O, { ...R, key: 'Z' }], ['1', ''], '1')
  both('정정본이 이미 마감이면 경고', [O, { ...R, st: '접수마감' }], ['1', ''], '1')
  both('정정본이 숨겨졌으면 경고', [O, { ...R, hid: true }], ['1', ''], '1')
  both('정정본이 사라지고 원공고가 남으면 정정본을 경고', [{ id: 1 }, { ...R, seen: 5, det: 5 }], ['2', ''], '2')
  t('원공고가 목록에 있는데 상세 시도만 밀리면 경고', () => assert.equal(late([{ id: 1, seen: 0, det: 1 }, R]), '1'))
}
console.log(`통과 ${n}`)
