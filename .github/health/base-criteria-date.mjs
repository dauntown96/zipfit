// 기본기준 행 적용일 ↔ 유형 다수값이 바뀐 첫 공고일(2026-12-15 · 우편함 「코드·운영 — 기본기준 11행 적용일·근거 고시 칸(백로그 3f98)」 3) — health-ops ⚠️(안 멈춤 · HARD 밖).
//   왜: 기본기준 행(eligibility_criteria announcement_id NULL)은 자격진단 폴백 한도다. 근거 고시 「공공주택 입주자 보유 자산 관련 업무처리기준」이
//       바뀌면 공고 행 금액은 새 값으로 들어오는데 기본기준 행은 조용히 낡는다(백로그 3f98).
//   재료(SQL): 기본기준 행 중 asset_limit 있는 행마다 같은 유형 공고 행 — housing_type 에 기본기준 유형 글자가 들고(「일반 매입임대」 같은 다른 상품 줄은 뺌)
//       공급 갈래가 맞는 행(청년 · 대학생 · 전세형 · 일반 = 그 셋·기숙사·고령 밖). 공고마다 가장 작은 asset_limit(출산자녀 가산 전 기본 단계) 하나 · 날짜 = 첫 공고일.
//   셈(JS): 공고가 MIN_PER_MONTH(3) 이상인 달마다 다수값(같으면 작은 값 · 그런 달이 없으면 모든 달) → 마지막 달 다수값 W → W 가 다수값인 마지막 연속 달들의 첫 달 안에서 W 인 첫 공고일 C.
//       C > effective_date 이면 ⚠️(다수값이 적용일 뒤에 바뀜 — 금액이 낡았거나 적용일이 이르다). effective_date NULL 은 셈 밖(값에 「적용일 없음」으로만).
//   금액을 고치지 않는다 — 경고만. 기본기준 금액·적용일을 바꾸는 것은 원문 대조 회차 몫이다.
//   기준선 2026-12-15: 아래 회신 표 참고(우편함 같은 회차).
export const BASE_DATE_SQL = `with b as (select e.id, e.housing_type h, e.supply_form s, e.asset_limit v, e.effective_date d from public.eligibility_criteria e
     where e.announcement_id is null and e.source_announcement_id = '기본기준' and e.asset_limit is not null),
  r as (select b.id, e.announcement_id aid, e.asset_limit v,
               (select coalesce(a.first_announcement_date, a.announcement_date) from public.announcements a where a.announcement_id = e.announcement_id order by a.source limit 1) ad
          from b join public.eligibility_criteria e on e.announcement_id is not null and e.asset_limit is not null and e.asset_limit_exempt is not true
           and position(b.h in e.housing_type) > 0 and e.housing_type !~ ('^일반\\s*' || b.h)
           and case b.s when '청년' then (e.housing_type || ' ' || coalesce(e.supply_form, '')) ~ '청년' and (e.housing_type || ' ' || coalesce(e.supply_form, '')) !~ '대학생'
                        when '대학생' then (e.housing_type || ' ' || coalesce(e.supply_form, '')) ~ '대학생'
                        when '전세형' then (e.housing_type || ' ' || coalesce(e.supply_form, '')) ~ '전세'
                        else (e.housing_type || ' ' || coalesce(e.supply_form, '')) !~ '(청년|대학생|전세|기숙사|고령)' end),
  p as (select id, aid, ad, min(v) v from r where ad is not null group by id, aid, ad)
  select json_build_object('base', (select coalesce(json_agg(json_build_object('id', left(b.id::text, 8), 'h', b.h, 's', b.s, 'v', b.v, 'd', b.d) order by b.h, b.s), '[]'::json) from b),
    'ann', (select coalesce(json_object_agg(id8, xs), '{}'::json) from (select left(id::text, 8) id8, json_agg(json_build_array(ad, v) order by ad, aid) xs from p group by id) z)) j`

export const MIN_PER_MONTH = 3
// xs = [[YYYY-MM-DD, 금액], …](날짜 오름차순) → { w: 마지막 달 다수값, c: 그 다수값이 이어진 첫 달의 첫 공고일, months } · 공고 0이면 null
export function majorityChange(xs) {
  if (!xs || !xs.length) return null
  const byMonth = new Map()
  for (const [d, v] of xs) {
    const m = String(d).slice(0, 7)
    if (!byMonth.has(m)) byMonth.set(m, [])
    byMonth.get(m).push([String(d), Number(v)])
  }
  const all = [...byMonth.keys()].sort()
  const thick = all.filter(m => byMonth.get(m).length >= MIN_PER_MONTH)
  const months = thick.length ? thick : all   // 공고 한두 건인 달(옛 금액 한 건 등)이 다수값 바뀜으로 읽히지 않게
  const maj = months.map(m => {
    const cnt = new Map()
    for (const [, v] of byMonth.get(m)) cnt.set(v, (cnt.get(v) || 0) + 1)
    return [...cnt.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0]
  })
  const w = maj[maj.length - 1]
  let i = maj.length - 1
  while (i > 0 && maj[i - 1] === w) i--
  // 셈한 달 내내 W 였으면(바뀜을 못 봄) 모든 달에서 W 인 첫 공고일 — 공고가 적던 달만 있다고 바뀐 날로 읽지 않게(통합공공임대 꼴)
  const pool = i === 0 ? xs.map(([d, v]) => [String(d), Number(v)]) : byMonth.get(months[i])
  const c = pool.filter(([, v]) => v === w).map(([d]) => d).sort()[0]
  return { w, c, months: months.length }
}

export function judgeBaseDate(j) {
  const won = v => (v == null ? '-' : (Number(v) / 1e6).toLocaleString('ko-KR') + '백만')
  const rows = (j.base || []).map(b => ({ ...b, m: majorityChange((j.ann || {})[b.id]) }))
  const warn = rows.filter(r => r.d && r.m && r.m.c > r.d)
  const noDate = rows.filter(r => !r.d)
  const noAnn = rows.filter(r => !r.m)
  const tag = r => `${r.h}/${r.s}`
  return {
    status: warn.length ? 'warn' : 'pass',
    n: warn.length,
    value: `${warn.length}${warn.length ? ': ' + warn.map(r => `${tag(r)} 적용일 ${r.d} < 다수값 ${won(r.m.w)} 첫 공고 ${r.m.c}${r.m.w !== Number(r.v) ? ` (기본기준 ${won(r.v)})` : ''}`).join(' · ') : ''}`
      + ` · 셈 ${rows.length - noAnn.length}/${rows.length}행` + (noDate.length ? ` · 적용일 없음 ${noDate.map(tag).join('·')}` : '') + (noAnn.length ? ` · 공고 0 ${noAnn.map(tag).join('·')}` : ''),
    rule: '⚠️ 안 멈춤 — 기본기준 행(자산 한도 있는 행)마다 같은 유형·공급 갈래 공고의 달별 다수값(공고마다 가장 작은 asset_limit)을 보고, 마지막 다수값이 처음 선 공고일 > effective_date 이면 경고(고시가 바뀌어 폴백 한도가 낡았을 수 있음 · 백로그 3f98) · 금액은 고치지 않는다(원문 대조 회차) · .github/health/base-criteria-date.mjs',
    rows,
  }
}
