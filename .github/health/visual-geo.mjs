// 시각 고정본의 complex_geo 응답 좌표를 가짜 값으로 바꾼다(2026-12-09 · 우편함 「코드·운영 — 12-09 셋째 묶음」 1).
// 왜: juso 좌표(좌표제공 API 원천 — complex_geo.lat·lng·ent_x·ent_y)는 파일·로그·커밋에 적지 않는다(CLAUDE.md 컨테이너 메모 · 행안부 답).
//    시각 회귀는 카카오 지도를 막아 좌표 값이 그림에 나오지 않는다 — 「좌표가 있다」만 있으면 된다.
// 가짜 값 = complex_id 의 sha1 에서만 뽑는다(원래 좌표를 읽지 않는다 · 반올림·이동 아님) · 범위 = 내륙 상자(위도 35.6~36.8 · 경도 127.2~128.4).
// 고정본 항목에 _geo_fake: true 를 단다 — visual.mjs 견주기가 표지 없는 complex_geo 항목이 있으면 실패한다(다음 --record 가 거르지 않은 경우).
//   node .github/health/visual-geo.mjs --fixture   # 있는 고정본을 한 번 거른다(바깥 호출 0) · 출력은 셈만
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import zlib from 'zlib'
import { fileURLToPath } from 'url'

export const GEO_PATH = '/rest/v1/complex_geo'
const COORD_KEYS = ['lat', 'lng', 'ent_x', 'ent_y']

export function fakePoint (complexId) {
  const h = crypto.createHash('sha1').update('zf-visual-geo:' + String(complexId)).digest()
  const a = h.readUInt32BE(0) / 0xffffffff, b = h.readUInt32BE(4) / 0xffffffff
  return { lat: Math.round((35.6 + a * 1.2) * 1e6) / 1e6, lng: Math.round((127.2 + b * 1.2) * 1e6) / 1e6 }
}

export const isGeoUrl = (u) => String(u).includes(GEO_PATH)

// 응답 본문(JSON 배열 · 객체) → 좌표 칸을 가짜로 바꾼 본문 · 바뀐 행 수. JSON 이 아니면 그대로.
export function scrubGeoBody (body) {
  let v
  try { v = JSON.parse(body) } catch (_) { return { body, rows: 0 } }
  const arr = Array.isArray(v) ? v : (v && typeof v === 'object' ? [v] : [])
  let rows = 0
  for (const r of arr) {
    if (!r || typeof r !== 'object') continue
    if (!COORD_KEYS.some(k => k in r)) continue
    const p = fakePoint(r.complex_id ?? r.id ?? '')
    if ('lat' in r && r.lat != null) r.lat = p.lat
    if ('lng' in r && r.lng != null) r.lng = p.lng
    if ('ent_x' in r) r.ent_x = null   // 투영 좌표는 화면이 안 읽는다 — 비운다
    if ('ent_y' in r) r.ent_y = null
    rows++
  }
  return { body: JSON.stringify(v), rows }
}

// 고정본 항목 하나를 거른다(complex_geo 만) — 표지를 단다.
export function scrubEntry (e) {
  if (!e || !isGeoUrl(e.u)) return 0
  const { body, rows } = scrubGeoBody(e.b || '')
  e.b = body
  e._geo_fake = true
  return rows
}

// 표지 없는 complex_geo 항목(경로 몇 개) — 견주기에서 0 이어야 한다.
export const unscrubbed = (fixture) => Object.values(fixture.entries || {}).filter(e => isGeoUrl(e.u) && !e._geo_fake).map(e => e.u.slice(0, 80))

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url) && process.argv.includes('--fixture')) {
  const F = path.join(path.dirname(fileURLToPath(import.meta.url)), 'visual', 'fixture.json.gz')
  const fx = JSON.parse(zlib.gunzipSync(fs.readFileSync(F)).toString('utf8'))
  let entries = 0, rows = 0
  for (const e of Object.values(fx.entries)) { if (isGeoUrl(e.u)) { entries++; rows += scrubEntry(e) } }
  fs.writeFileSync(F, zlib.gzipSync(JSON.stringify(fx), { level: 9 }))
  console.log(JSON.stringify({ geo_entries: entries, rows_scrubbed: rows, unscrubbed: unscrubbed(fx).length }))
}
