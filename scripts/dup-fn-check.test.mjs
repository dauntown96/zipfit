// scripts/dup-fn-check.mjs 시험(2026-12-29) — node scripts/dup-fn-check.test.mjs
import { dupFunctions } from './dup-fn-check.mjs'
let ok = 0, bad = 0
const t = (name, html, want) => {
  const got = dupFunctions(html).dups.map(d => `${d.name}:${d.lines.join(',')}`).join(' ')
  if (got === want) ok++; else { bad++; console.log(`✗ ${name} — 기대 「${want}」 · 받음 「${got}」`) }
}
t('겹침 없음', '<script>\nfunction a(){}\nfunction b(){}\n</script>', '')
t('같은 script 안 겹침', '<script>\nfunction a(){}\nfunction a(x){}\n</script>', 'a:2,3')
t('다른 script 끼리 겹침', '<script>\nfunction a(){}\n</script>\n<script>\nasync function a(){}\n</script>', 'a:2,5')
t('들여 쓴 전역 선언도 센다', '<script>\nfunction a(){}\n  function a(){}\n</script>', 'a:2,3')
t('함수 안 같은 이름은 아니다', '<script>\nfunction a(){}\nfunction b(){\n  function a(){}\n}\n</script>', '')
t('줄 머리에 붙은 지역 함수도 아니다', '<script>\nfunction a(){}\nfunction b(){\nfunction a(){}\n}\n</script>', '')
t('지역 함수 둘', '<script>\nfunction a(){\n  function s(){}\n}\nfunction b(){\n  function s(){}\n}\n</script>', '')
t('전역 둘 + 지역 하나', '<script>\nfunction a(){}\nfunction b(){\n  function a(){}\n}\nfunction a(){}\n</script>', 'a:2,6')
t('바깥 script 는 안 본다', '<script src="x.js"></script><script>\nfunction a(){}\n</script>', '')
console.log(`dup-fn-check 시험 ${ok}/${ok + bad}`)
process.exit(bad ? 1 : 0)
