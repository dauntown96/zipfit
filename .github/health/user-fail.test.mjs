// user-fail.mjs 시험(2026-12-29 · 우편함 「1229 코드·운영 3」 일 2) — node .github/health/user-fail.test.mjs · UA 는 공개된 꼴의 보기이고 로그에서 옮긴 값이 아니다.
import { whoOf, judgeUserFail } from './user-fail.mjs'
let ok = 0, bad = 0
const t = (n, c) => { if (c) ok++; else { bad++; console.log('✗', n) } }
const line = ua => `0.0.0.0 - anon [22/Dec/2026:02:23:00 +0000] "POST /rpc/get_announcements_deduped HTTP/1.1" 500 100 "https://kkokzip.com/" "${ua}"`
const W = 'Mozilla/5.0 (Linux; Android 15; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko)'
const I = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)'
const cases = {
  human: [
    `${W} Chrome/131.0.0.0 Mobile Safari/537.36`, `${I} Version/18.1 Mobile/15E148 Safari/604.1`,
    `${W} Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 KAKAOTALK 25.1.0`, `${I} Mobile/15E148 KAKAOTALK 25.1.0`,
    `${W} Chrome/131.0.0.0 Mobile Safari/537.36 NAVER(inapp; search; 2000; 12.8.4)`, `${W} Chrome/131.0.0.0 Mobile Safari/537.36 DaumApps/7.9 DaumDevice/mobile`,
    `${W} SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36`, `${W} Instagram 360.0`, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/131.0.0.0 Whale/4.29',
    'Mozilla/5.0 (Linux; Android 13; CUBOT P80) Chrome/120 Mobile', `${W} Chrome/131 okhttp/4.12`,   // 기기 이름의 bot · 브라우저 UA 안의 도구 글자
    '', '-', 'SomethingNew/1.0',                                                                      // 비었거나 처음 보는 것 = 사람 쪽
  ],
  headless: ['Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36'],
  script: ['curl/8.5.0', 'python-requests/2.32', 'Python-urllib/3.13', 'Python/3.12 aiohttp/3.9', 'Deno/2.1.4 (variant; SupabaseEdgeRuntime/1.67)', 'node', 'undici', 'pg_net/0.14.0', 'Wget/1.21'],
  bot: ['Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', `${W} Chrome/131.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1)`, 'Mozilla/5.0 (compatible; Yeti/1.1; +https://naver.me/spd)', 'facebookexternalhit/1.1; kakaotalk-scrap/1.0'],
}
for (const [who, uas] of Object.entries(cases)) for (const ua of uas) t(`${who} ← ${ua || '(빈 UA)'} 인데 ${whoOf(line(ua))}`, whoOf(line(ua)) === who)
const a = judgeUserFail({ human: '0', headless: '3', script: '6', bot: '1', last_human: '1970-01-01 00:00:00' })
t('사람 0 이면 도구·자동·봇이 있어도 통과', a.status === 'pass' && a.value === '사람 브라우저 0 · 자동 브라우저 3 · 도구 6 · 봇 1 · 합 10')
const b = judgeUserFail({ human: 1, headless: 0, script: 0, bot: 0, last_human: '2026-12-16 07:08:11.123456' })
t('사람 1 이면 ⚠️ · 마지막 시각 KST(launch-gates.sql 이 읽는 꼴)', b.status === 'warn' && /^사람 브라우저 1\(마지막 12-16 16:08 KST\)/.test(b.value))
t('빈 결과 = 0', judgeUserFail(undefined).status === 'pass')
console.log(`user-fail 시험 ${ok}/${ok + bad}`)
process.exit(bad ? 1 : 0)
