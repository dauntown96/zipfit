// LH 공고 지도 좌표 ↔ juso 거리 판정 — health-ops `lh_page_far`(⚠️ 안 멈춤 · HARD 밖)
//   2026-12-29(우편함 「1229 코드·운영」 일 3) — 사람이 확인해 juso(화면 핀)가 맞다고 가른 단지를 예외로 뺀다.
//   예외 = 단지 id · 그때 잰 거리(m) · 까닭. 🔴 좌표 값은 적지 않는다(거리만).
//   거리가 그때와 KEEP_M 넘게 달라지면(어느 쪽 좌표가 바뀜) 예외가 풀려 다시 ⚠️ — 확인한 것은 그 두 점이지 그 단지 전부가 아니다.
//   LH 쪽이 맞는 단지는 여기 올리지 않는다 — 화면 핀이 틀린 것이므로 고칠 때까지 ⚠️ 로 남는다.
export const FAR_M = 300
export const KEEP_M = 50
export const FAR_OK = new Map([
  [5904, { m: 1005, why: '영월주천 — juso 핀이 맞다: 같은 도로명 주소의 카카오 장소 「영월주천고령자복지주택아파트」가 juso 에서 41m · LH 핀에서 984m. LH 공고 지도 탭은 이름이 「영월주천 영구임대」로 달라 약 1km 벗어난 자리(2026-12-29 확인)' }],
])

// rows = [{ id, m }] 거리 내림차순
export function judgeLhPageFar(rows, okMap = FAR_OK) {
  const over = rows.filter(r => r.m > FAR_M)
  const excused = r => { const e = okMap.get(Number(r.id)); return !!e && Math.abs(r.m - e.m) <= KEEP_M }
  const far = over.filter(r => !excused(r)), ok = over.filter(excused)
  const okTxt = ok.length ? ` · 확인한 예외 ${ok.length}: ${ok.map(r => `단지 ${r.id} ${r.m}m`).join(' · ')}` : ''
  return {
    status: far.length ? 'warn' : 'pass', far, ok,
    value: far.length ? `${far.length}단지 — ${far.slice(0, 10).map(r => `단지 ${r.id} ${r.m}m`).join(' · ')}(핀은 juso 그대로 · 대조 ${rows.length}단지)${okTxt}`
      : `0(대조 ${rows.length}단지 · 최대 ${rows[0]?.m ?? 0}m)${okTxt}`,
    rule: `같은 단지 juso 좌표와 LH 공고 페이지 탭 좌표가 둘 다 있을 때 거리 ≤ ${FAR_M}m — 넘으면 ⚠️(사람이 어느 쪽이 단지 자리인지 본다 · 안 멈춤) · juso 가 맞다고 확인한 단지는 lh-page-far.mjs FAR_OK(까닭과 함께 · 거리가 ${KEEP_M}m 넘게 달라지면 다시 ⚠️)`,
  }
}
