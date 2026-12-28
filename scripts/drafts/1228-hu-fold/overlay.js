// 🟡 시안 — 배포되지 않는다(2026-12-28 · 우편함 「1228 표시층 3 — 매입임대 세대 목록 접기 시안」).
// index.html 을 고치지 않고, 렌더할 때 브라우저 안에서만 세대 목록 함수 둘을 덮어쓴다(render.mjs 가 넣는다).
// 데이터 · 매핑 · 지도 · 사진 칩 · 보증금 조절은 저장소 index.html 코드 그대로 돈다.
// window.HB_DRAFT = 1  안 1: 건물 › 같은 면적·같은 값(접기) › 동호수
//                   2  안 2: 건물을 펼치면 공통값 한 번 + 값마다 한 줄(셋째 접기 없음)
(() => {
  const V = window.HB_DRAFT;
  const esc = escapeHtml;
  const origRow = renderHousingUnitRow, origList = renderHousingUnitList;
  const J = v => JSON.stringify(v == null ? null : v);
  const uniq = a => [...new Set(a)];

  // 🔴 묶음 키 = 동호수·주소를 뺀 「지금 카드가 그리는 칸 전부」. 하나라도 다르면 따로 선다 — 묶어서 가려지는 값이 없게.
  const keyOf = u => [huAreaText(u.area_sqm), u.deposit, u.monthly_rent, u.deposit_priority1, u.rent_priority1, u.unit_type, u.has_elevator,
    u.extra_note, u.supply_target, u.recruit_count, u.conversion_date, u.zfRoundLabel, u.zfPastOnly ? 1 : 0, J(u.zfDiff), J(u.extracted_facts)].map(J).join('|');
  function valueGroups(units){
    const m = new Map();
    units.forEach(u => { const k = keyOf(u); if(!m.has(k)) m.set(k, []); m.get(k).push(u); });
    const gs = [...m.values()];
    gs.forEach(g => g.sort((a, b) => String(a.floor_info || '').localeCompare(String(b.floor_info || ''), 'ko', { numeric: true })));
    // 면적 작은 것부터 · 같은 면적이면 월세 낮은 것부터(금액 빈 것은 뒤)
    const n = v => v == null ? Infinity : Number(v);
    return gs.sort((a, b) => n(a[0].area_sqm) - n(b[0].area_sqm) || (n(a[0].monthly_rent) === n(b[0].monthly_rent) ? 0 : n(a[0].monthly_rent) - n(b[0].monthly_rent)));
  }
  const range = (vals, f, unit) => { const lo = Math.min(...vals), hi = Math.max(...vals); return lo === hi ? f(lo) + unit : f(lo) + '~' + f(hi) + unit; };
  function money(units, d, r){
    const dep = units.map(u => u[d]).filter(v => v != null).map(Number), rent = units.map(u => u[r]).filter(v => v != null).map(Number);
    const won = v => v.toLocaleString();
    return [dep.length ? '보증금 ' + range(dep, won, '원') : '', !rent.length ? '' : rent.every(v => v === 0) ? '월세없음' : '월 ' + range(rent, won, '원')].filter(Boolean).join(' · ');
  }
  // 건물 머리 — 값이 있는 세대의 범위 + 빈 세대 수를 따로(범위에 섞지 않는다)
  function headLines(units){
    const areas = units.map(u => u.area_sqm).filter(v => v != null).map(Number);
    const base = money(units, 'deposit', 'monthly_rent'), dual = money(units, 'deposit_priority1', 'rent_priority1');
    const noBoth = units.filter(u => u.deposit == null && u.monthly_rent == null).length;
    const noDep = units.filter(u => u.deposit == null && u.monthly_rent != null).length, noRent = units.filter(u => u.deposit != null && u.monthly_rent == null).length;
    const miss = [noBoth && `보증금·월임대료 ${ZF_UNKNOWN_PRICE} ${noBoth}건`, noDep && `보증금 ${ZF_UNKNOWN_PRICE} ${noDep}건`, noRent && `월임대료 ${ZF_UNKNOWN_PRICE} ${noRent}건`].filter(Boolean);
    const area = areas.length ? '전용 ' + range(areas, v => v.toFixed(2), '㎡') : '';
    // 값 조각은 줄 가운데서 끊기지 않게 통째로 넘긴다. 안 2 는 면적과 첫 조건을 한 줄로 잇는다(접힌 높이를 줄이려고).
    const nw = t => t.split(' · ').map(x => `<span class="hb-nw">${esc(x)}</span>`).join(' · ');
    const lines = V === 2 ? [[area, base].filter(Boolean).join(' · ')] : [area, base];
    return lines.concat(dual ? '또는 ' + dual : '').filter(Boolean).map(t => `<span class="hb-l">${nw(t)}</span>`).join('')
      + miss.map(t => `<span class="hb-l hb-miss">${esc(t)}</span>`).join('');
  }
  const hoHtml = (g, addrCommon) => {
    const items = g.map(u => [addrCommon ? '' : u.address || '', u.floor_info || ''].filter(Boolean).join(' · '));
    if(!items.some(Boolean)) return '';
    return `<div class="hb-hos"><span class="hu-label">동호수</span>${items.map(t => `<span class="hb-ho">${esc(t)}</span>`).join('')}</div>`;
  };
  const dom = html => { const t = document.createElement('template'); t.innerHTML = html; return t.content; };
  // 묶음의 대표 행 — 동호수는 묶음 전체를 이어 붙여 「보증금 조절해 보기」 고르기 칸 이름에도 모두 남긴다.
  const repOf = g => Object.assign({}, g[0], { floor_info: g.map(u => u.floor_info).filter(Boolean).join(', ') || null });
  const chipsOf = (u, skipRound) => [...dom(origRow(u)).querySelectorAll('.hu-addr > .chip')].filter(c => !(skipRound && c.classList.contains('hu-round-badge'))).map(c => c.outerHTML).join('');

  // ── 안 1 ──
  function body1(units){
    const addrOne = uniq(units.map(u => u.address)).length === 1, gs = valueGroups(units);
    return (addrOne ? `<p class="hb-addr">${esc(units[0].address || '주소 정보 없음')}</p>` : '') + gs.map(g => {
      const u = repOf(g), row = dom(origRow(u));
      row.querySelectorAll('.hu-item').forEach(x => { if((x.querySelector('.hu-label') || {}).textContent === '동호수') x.remove(); });
      const ad = row.querySelector('.hu-addr'), chips = [...ad.children].map(c => c.outerHTML).join('');
      ad.outerHTML = (chips ? `<div class="hb-chips">${chips}</div>` : '') + hoHtml(g, addrOne);
      const box = document.createElement('div'); box.appendChild(row);
      return `<details class="hb-v" data-n="${g.length}"${gs.length === 1 ? ' open' : ''}><summary><span class="hb-t"><b>전용 ${esc(huAreaText(u.area_sqm) || '-')}</b>${u.supply_target ? ` <span>${esc(u.supply_target)}</span>` : ''}</span><span class="hb-n">${g.length}건</span>`
        + priceLines(u) + `</summary>${box.innerHTML}</details>`;
    }).join('');
  }
  const priceLines = u => huPriceText(u).split(' 또는 ').map((t, i) => `<span class="hb-l${/확인 필요/.test(t) ? ' hb-miss' : ''}">${i ? '또는 ' : ''}${esc(t)}${i ? '' : huSqmText(u)}</span>`).join('');

  // ── 안 2 ──
  function body2(units){
    const one = f => uniq(units.map(u => J(f(u)))).length === 1;
    const addrOne = one(u => u.address), typeOne = one(u => u.unit_type), elOne = one(u => u.has_elevator), rdOne = one(u => u.zfRoundLabel);
    const segs = u => String(u.extra_note || '').split(/;\s*/).map(s => s.trim()).filter(Boolean);
    const common = segs(units[0]).filter(s => units.every(u => segs(u).includes(s)));
    const ctx = u => { const p = zfReserveCommon([u], '모집예비자수'); return zfNoteCtxOf([u], [u.recruit_count], p && p.value); };
    const f = (l, v) => `<span class="hu-item"><span class="hu-label">${l}</span><span class="hu-value">${esc(v)}</span></span>`;
    const typeF = u => u.unit_type ? f('주택유형', u.unit_type) : '', elF = u => u.has_elevator != null ? f('승강기', u.has_elevator ? '있음' : '없음') : '';
    const u0 = units[0], dual = units.some(u => u.deposit_priority1 != null || u.rent_priority1 != null);
    const cNote = common.length ? renderExtraNoteHtml(common.join('; '), ctx(u0)) : '';
    const top = `<div class="hb2-c">${addrOne ? `<p class="hb-addr">${esc(u0.address || '주소 정보 없음')}</p>` : ''}`
      + `<div class="hu-fields">${typeOne ? typeF(u0) : ''}${elOne ? elF(u0) : ''}${rdOne && u0.zfRoundLabel ? chipsOf(u0).match(/<span class="chip hu-round-badge.*?<\/span>/)?.[0] || '' : ''}</div>`
      + (cNote ? `<div class="hb2-note"><span class="hu-label">비고</span>${cNote}</div>` : '')
      + (dual ? '<p class="hb2-dual">어느 조건이 적용되는지는 비고·공고문에서 확인하세요</p>' : '') + '</div>';
    return top + `<div class="hb2-rows">` + valueGroups(units).map(g => {
      const u = repOf(g), rest = segs(u).filter(s => !common.includes(s));
      const n = rest.length ? renderExtraNoteHtml(rest.join('; '), ctx(u)) : '';
      const own = (typeOne ? '' : typeF(u)) + (elOne ? '' : elF(u)) + (u.conversion_date ? f('분양전환', u.conversion_date) : '');
      return `<div class="hb2-r" data-n="${g.length}"><div class="hb2-h"><b>전용 ${esc(huAreaText(u.area_sqm) || '-')}</b>${u.supply_target ? ` <span>${esc(u.supply_target)}</span>` : ''}${chipsOf(u, rdOne)}<span class="hb-n">${g.length}건</span></div>`
        + `<div class="hb2-p">${priceLines(u)}</div>${hoHtml(g, addrOne)}${own ? `<div class="hu-fields">${own}</div>` : ''}${n ? `<div class="hb2-note">${n}</div>` : ''}`
        + `${renderHuDiffHtml(u.zfDiff)}${zfMaxConvHtml(u)}${zfCv2Slot(u)}</div>`;
    }).join('') + '</div>';
  }
  const body = units => (V === 1 ? body1 : body2)(units);
  const fits = units => Array.isArray(units) && units.length && !units.some(u => u.unit_group);
  const head = (g, extra) => `<span class="hb-t"><b>${esc(g.building_name || g.address || g.label)}</b></span>${extra || ''}<span class="hb-n">${g.units.length}건</span>${headLines(g.units)}`;

  // 「다른 회차 보기」 — 같은 꼴(회차 머리 아래 건물 접기). 이번 회차 안쪽은 아래 renderHousingGroupRows 가 body 를 직접 부른다.
  window.renderHousingUnitList = function(units, annGrouped){
    if(!fits(units) || annGrouped) return origList(units, annGrouped);
    (window.HB_PAST = window.HB_PAST || []).push(units);   // 판정용
    return `<div class="hb-list" data-past="${window.HB_PAST.length - 1}">` + groupHousingUnits(units).map(g => `<details class="hu-group hb-b"><summary class="hb-s">${head(g)}</summary><div class="hu-group-body">${body(g.units)}</div></details>`).join('') + '</div>';
  };
  const origRows = renderHousingGroupRows;
  window.renderHousingGroupRows = function(id, count, mapOnly){
    const groups = huGroupsCache[id], listEl = document.getElementById('hu-list-' + id);
    if(mapOnly || !groups || !listEl || !fits(groups.flatMap(g => g.units))) return origRows(id, count, mapOnly);
    const title = listEl.closest('.hu-wrap').querySelector('.hu-title');
    if(!title.querySelector('.hb-bn')) title.insertAdjacentHTML('beforeend', ` <span class="hb-bn">· 건물 ${groups.length}곳</span>`);
    origRows(id, count, mapOnly);                       // 지도·강조·머리 줄은 종전 그대로
    listEl.querySelectorAll(':scope > .hu-group').forEach((el, i) => {
      const g = groups[i], d = document.createElement('details');
      d.className = 'hu-group hb-b';
      d.innerHTML = `<summary class="hb-s" id="hu-group-head-${id}-${i}">${head(g, zfRentLowHeadHtml(id, g) + zfUnitChipSlot(g.label))}</summary><div class="hu-group-body" id="hu-group-body-${id}-${i}"></div>`;
      d.addEventListener('toggle', () => {
        if(!d.open) return;
        const b = d.querySelector('.hu-group-body');
        if(!b.dataset.rendered){ b.dataset.rendered = '1'; b.innerHTML = body(g.units); zfFillUnitChips(id); }
        setActiveHousingGroup(id, i);
        const addr = g.address || g.building_name;
        if(addr) initMapForHouse({ addr, name: g.building_name || '', cid: zfGrpCid(g) }, huMapTargetId[id] || id);
      });
      el.replaceWith(d);
    });
    if(huActiveGroup[id] != null) setActiveHousingGroup(id, huActiveGroup[id]);
    zfFillUnitChips(id);
  };

  // 접기 머리 누름·키가 카드(누르면 상세가 닫힘)로 올라가지 않게 — 지금 화면의 event.stopPropagation() 과 같은 뜻
  const stop = e => { if(e.target.closest && e.target.closest('.hb-s,.hb-v>summary')) e.stopPropagation(); };
  const guard = () => document.querySelectorAll('.hu-wrap:not([data-hb])').forEach(w => { w.dataset.hb = '1'; ['click', 'keydown', 'keyup'].forEach(t => w.addEventListener(t, stop)); });
  new MutationObserver(guard).observe(document.documentElement, { childList: true, subtree: true });

  const st = document.createElement('style');
  st.textContent = `
.hb-bn{font-weight:600;color:var(--ink-2)}
.hb-list{display:flex;flex-direction:column;gap:8px}
details.hb-b{background:var(--paper);border:1px solid var(--line);border-radius:var(--r-s);overflow:hidden}
.hb-s,.hb-v>summary{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:2px 8px;min-height:var(--hit);padding:8px 10px;cursor:pointer;list-style:none;font-size:calc(12px*var(--fs,1));color:var(--ink)}
.hb-s::-webkit-details-marker,.hb-v>summary::-webkit-details-marker{display:none}
.hb-s{background:var(--surface)} .hb-s.hu-group-active{background:var(--surface-2)}
.hb-s:focus-visible,.hb-v>summary:focus-visible{outline:2px solid var(--focus);outline-offset:-2px}
.hb-t{grid-column:1;overflow-wrap:anywhere;font-size:calc(13px*var(--fs,1))} .hb-t b{font-weight:700}
.hb-n{grid-column:3;color:var(--ink-2);white-space:nowrap;font-size:var(--t-xs);font-variant-numeric:tabular-nums}
summary>.hb-n::after{content:' ▾'} details[open]>summary>.hb-n::after{content:' ▴'}
.hb-s>.hu-x-slot,.hb-s>:not(.hb-t):not(.hb-n):not(.hb-l){grid-column:2}
.hb-l{grid-column:1/-1;color:var(--ink-2);font-size:calc(12px*var(--fs,1));line-height:1.45;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.hb-l .hu-sqm{color:var(--ink-3)}
.hb-nw{white-space:nowrap}
.hu-wrap :is(.hu-diff-head,.policy-round-head,.hu-past-only){color:var(--ink-2)}
.hu-wrap .hu-past-only{background:var(--surface-2)}
.hb2-r .hu-diff{gap:0 8px;margin-top:3px} .hb2-r .hu-diff-item{all:unset;font-size:var(--t-xs);font-weight:600;color:var(--ink)}
.hb-miss{color:var(--warn);font-weight:700}
.hb-b .hu-group-body{background:var(--paper);border-top:1px solid var(--line-2);padding:8px 10px}
.hb-addr{margin:0 0 4px;font-size:calc(12px*var(--fs,1));color:var(--ink-2);overflow-wrap:anywhere}
.hb-b .hu-label{color:var(--ink-3)} .hb-b .hu-value{color:var(--ink)}
.hb-hos{display:flex;flex-wrap:wrap;gap:4px 6px;align-items:baseline;font-size:calc(12px*var(--fs,1));margin:4px 0}
.hb-ho{border:1px solid var(--line-2);border-radius:var(--r-s);padding:1px 6px;color:var(--ink);font-variant-numeric:tabular-nums;overflow-wrap:anywhere;min-width:0}
.hb-v{border:1px solid var(--line-2);border-radius:var(--r-s)} .hb-v[open]{border-color:var(--line)}
.hb-v .hu-row{background:none!important;border:0;border-top:1px solid var(--line-2);border-radius:0}
.hb-chips{display:flex;flex-wrap:wrap;gap:4px} .hb-chips .chip{margin:0}
.hb2-c{padding-bottom:8px} .hb2-dual{margin:4px 0 0;font-size:var(--t-xs);color:var(--ink-3)}
.hb2-note{display:flex;flex-wrap:wrap;gap:0 10px;margin-top:3px;font-size:var(--t-xs);color:var(--ink-2);align-items:baseline}
.hb2-note .hu-note-badge{all:unset;font-size:var(--t-xs);color:var(--ink-2)} .hb2-note .hu-note-item{margin:0;display:flex;flex-wrap:wrap;gap:0 6px;align-items:baseline}
.hb2-note .hu-note-long,.hb2-note .hu-note-price{color:var(--ink-2);font-size:var(--t-xs);margin:0}
.hb2-r{border-top:1px solid var(--line);padding:9px 0} .hb2-r:last-child{padding-bottom:2px}
.hb2-h{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 8px;font-size:calc(13px*var(--fs,1));color:var(--ink)} .hb2-h .hb-n{margin-left:auto} .hb2-h .chip{margin:0}
.hb2-p{display:flex;flex-direction:column} .hb2-p .hb-l{color:var(--ink)} .hb2-p .hb-miss{color:var(--warn)}
@media(min-width:1200px){.hb2-p{flex-direction:row;flex-wrap:wrap;gap:0 10px}}`;
  document.head.appendChild(st);
})();
