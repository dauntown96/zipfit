// 비밀 머리 비교(2026-12-08 · 우편함 「코드·운영 — 12-08 일곱째」 S4 · 보안 감사 후속).
//   머리 값과 비밀을 `===` / `!==` 로 견주면 첫 다른 글자에서 멈춰, 응답 시간으로 비밀의 앞자리를 한 글자씩 맞혀 볼 여지가 있다.
//   여기서는 기대값 길이만큼 늘 끝까지 돌며 XOR 을 모은다(길이 차이도 같은 diff 에 섞는다).
//   🔴 비밀 값·받은 값을 로그·응답에 찍지 않는다. 기대값이 비면 늘 false(requireEnv 가 먼저 막지만 한 겹 더).
export function secretEquals(given: string | null | undefined, expected: string): boolean {
  const enc = new TextEncoder()
  const a = enc.encode(given ?? '')
  const b = enc.encode(expected ?? '')
  let diff = a.length ^ b.length
  for (let i = 0; i < b.length; i++) diff |= (a[i] ?? 0) ^ b[i]
  return diff === 0 && b.length > 0
}
