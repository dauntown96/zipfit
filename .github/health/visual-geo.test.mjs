// node --test .github/health/visual-geo.test.mjs — 시각 고정본 좌표 거름(2026-12-09)
// 🔴 입력 좌표는 지어낸 값(10.x · 20.x — 한국 밖)만 쓴다. 운영 좌표를 시험에 적지 않는다.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'fs'
import zlib from 'zlib'
import path from 'path'
import { fileURLToPath } from 'url'
import { fakePoint, scrubGeoBody, scrubEntry, unscrubbed, isGeoUrl } from './visual-geo.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))

test('가짜 점 — complex_id 로만 정해지고 내륙 상자 안', () => {
  const a = fakePoint(5873), b = fakePoint(5873), c = fakePoint(8700)
  assert.deepEqual(a, b)
  assert.notDeepEqual(a, c)
  for (const p of [a, c, fakePoint('x'), fakePoint(1)]) {
    assert.ok(p.lat >= 35.6 && p.lat <= 36.8 && p.lng >= 127.2 && p.lng <= 128.4)
  }
})

test('본문 거름 — 좌표만 바뀌고 다른 칸은 그대로 · 빈 좌표는 빈 채로', () => {
  const body = JSON.stringify([
    { complex_id: 11, matched_from: 'road', lat: 10.123456, lng: 20.654321, source: 'juso' },
    { complex_id: 12, lat: null, lng: null, source: 'juso' },
    { complex_id: 13, lat: 10.5, lng: 20.5, ent_x: 999.1, ent_y: 888.2 },
  ])
  const { body: out, rows } = scrubGeoBody(body)
  const v = JSON.parse(out)
  assert.equal(rows, 3)
  assert.deepEqual({ lat: v[0].lat, lng: v[0].lng }, fakePoint(11))
  assert.equal(v[0].matched_from, 'road'); assert.equal(v[0].source, 'juso')
  assert.equal(v[1].lat, null); assert.equal(v[1].lng, null)
  assert.equal(v[2].ent_x, null); assert.equal(v[2].ent_y, null)
  assert.ok(!out.includes('10.123456') && !out.includes('20.654321'))
})

test('JSON 아닌 본문 · 좌표 없는 행은 그대로', () => {
  assert.deepEqual(scrubGeoBody('not json'), { body: 'not json', rows: 0 })
  assert.equal(scrubGeoBody('[{"complex_id":1}]').rows, 0)
  assert.equal(scrubGeoBody('[]').rows, 0)
})

test('다음 고정본 생성 — record 가 만든 항목 꼴을 거르면 가짜 좌표 · 표지', () => {
  // visual.mjs record 길과 같은 꼴의 항목(운영 응답 대신 지어낸 본문)
  const e = { m: 'GET', u: '/rest/v1/complex_geo?select=matched_from,complex_id,lat,lng,source&complex_id=in.(41)', s: 200, t: 'application/json',
    b: JSON.stringify([{ matched_from: 'x', complex_id: 41, lat: 10.111111, lng: 20.222222, source: 'juso' }]) }
  const fixture = { entries: { k1: e, k2: { m: 'POST', u: '/rest/v1/rpc/get_announcements_deduped', b: '[]' } } }
  assert.deepEqual(unscrubbed(fixture).length, 1)
  assert.equal(scrubEntry(e), 1)
  assert.equal(e._geo_fake, true)
  assert.deepEqual(unscrubbed(fixture), [])
  const r = JSON.parse(e.b)[0]
  assert.deepEqual({ lat: r.lat, lng: r.lng }, fakePoint(41))
  assert.equal(scrubEntry(fixture.entries.k2), 0)   // complex_geo 밖은 손대지 않는다
  assert.equal(fixture.entries.k2._geo_fake, undefined)
})

test('저장소 고정본 — complex_geo 항목 전부 표지 · 좌표는 가짜 점', () => {
  const fx = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(HERE, 'visual', 'fixture.json.gz'))).toString('utf8'))
  assert.deepEqual(unscrubbed(fx), [])
  let rows = 0
  for (const e of Object.values(fx.entries)) {
    if (!isGeoUrl(e.u)) continue
    for (const r of JSON.parse(e.b)) {
      if (r.lat == null) continue
      assert.deepEqual({ lat: r.lat, lng: r.lng }, fakePoint(r.complex_id))
      rows++
    }
  }
  assert.ok(rows > 0)
})
