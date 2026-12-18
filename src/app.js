/* app.js — 화면 라우터 · 레이드 로비 · 파티/장비 · 제작소 · 도감/기록 · 모달/토스트 */
(function () {
  'use strict';
  const CR = window.CR;
  const DATA = CR.data;
  const $ = id => document.getElementById(id);
  const App = (CR.App = {
    screen: 'lobby', tierFilter: 0, codexTier: 0, codexFilter: 'all', craftFilter: 0, logFilter: 'all',
    modalClosable: false
  });
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = CR.fmt;

  // ── 공통 조각 ────────────────────────────────────────────────
  function tierBadge(t) {
    const info = CR.tiers[String(t)];
    return `<span class="tier-badge t${t}" style="--tc:${info.color}">T${t}</span>`;
  }
  function elChip(el) {
    const e = CR.elements[el];
    return `<span class="el-chip" style="--ec:${e.color}">${e.glyph} ${e.name}</span>`;
  }
  function starterAvatar(id) {
    const b = CR.getBoss(id);
    if (b) return CR.avatar(b);
    return '';
  }
  function powerCompare(boss, myPower) {
    if (myPower >= boss.power * 1.10) return { cls: 'easy', label: '여유' };
    if (myPower >= boss.power * 0.90) return { cls: 'ok', label: '도전 가능' };
    return { cls: 'hard', label: '위험' };
  }
  function equipStatsLine(stats) {
    return `<span>HP +${stats.hpP}%</span><span>ATK +${stats.atkP}%</span><span>DEF +${stats.defP}%</span><span>SPD +${stats.spd}</span>`;
  }
  function elMatchChip(starter, boss) {
    const m = CR.elementMultiplier(starter.element, boss.element);
    if (m > 1) return `<span class="match up">유리 ×1.25</span>`;
    if (m < 1) return `<span class="match down">불리 ×0.85</span>`;
    return `<span class="match neutral">보통</span>`;
  }
  function partyStripHTML() {
    const st = CR.state;
    return `<div class="party-strip">${CR.starters.map(s => {
      const ms = CR.memberStats(s.id, st);
      return `<div class="ps-card" data-nav="party" role="button" tabindex="0">
        <div class="ps-av">${starterAvatar(s.id)}</div>
        <div class="ps-info">
          <span class="ps-name">${esc(s.name)}</span>
          <span class="ps-meta">Lv.${ms.level} · ${s.roleName} · <b>${fmt(ms.power)}</b></span>
        </div>
      </div>`;
    }).join('')}</div>`;
  }

  // ── 헤더/네비 ────────────────────────────────────────────────
  function updateHeader() {
    const st = CR.state;
    const w = $('wallet');
    if (w) {
      const power = CR.partyPower();
      w.innerHTML = `<span class="w-item cheese" title="치즈 (골드)">${CR.icon('cheese')} <b>${fmt(st.cheese)}</b></span>
        <span class="w-item stone" title="강화석">${CR.icon('stone')} <b>${fmt(st.stones)}</b></span>
        <span class="w-item power" title="파티 전투력">${CR.icon('bolt')} <b>${fmt(power)}</b></span>
        <button class="icon-btn" data-act="sound-toggle" title="효과음 켜기/끄기" aria-label="효과음 전환">${CR.icon(st.settings.sound ? 'soundOn' : 'soundOff')}</button>`;
    }
  }
  function updateNav() {
    document.querySelectorAll('[data-nav]').forEach(el => {
      if (el.classList.contains('tab') || el.classList.contains('bnav')) {
        el.classList.toggle('active', el.dataset.nav === App.screen);
      }
    });
  }

  // ── 모달/토스트 ──────────────────────────────────────────────
  App.openModal = function (html, opts) {
    opts = opts || {};
    App.modalClosable = !!opts.closable;
    const root = $('modal-root');
    root.innerHTML = `<div class="modal-backdrop ${opts.className || ''}" role="presentation"><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`;
    document.body.classList.add('modal-open');
  };
  App.closeModal = function () {
    const root = $('modal-root');
    if (root) root.innerHTML = '';
    document.body.classList.remove('modal-open');
    App.modalClosable = false;
  };
  App.toast = function (msg, cls) {
    const root = $('toast-root');
    if (!root) return;
    const el = document.createElement('div');
    el.className = 'toast ' + (cls || '');
    el.innerHTML = msg;
    root.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 280); }, 2400);
  };
  const toast = App.toast;

  // ── 레이드 로비 ──────────────────────────────────────────────
  function bossCardHTML(b) {
    const st = CR.state;
    const myPower = CR.partyPower();
    const cmp = powerCompare(b, myPower);
    const plateOwned = (st.plates[b.id] || 0) > 0;
    const uniqOwned = (st.uniques[b.id] || 0) > 0;
    const frags = st.fragments[b.id] || 0;
    const kills = st.kills[b.id] || 0;
    return `<article class="boss-card tier-${b.tier} ${plateOwned ? 'has-plate' : ''}" data-id="${b.id}" tabindex="0" aria-label="${esc(b.name)} 레이드">
      <div class="bc-av">${CR.avatar(b)}<span class="bc-no">#${String(b.no).padStart(2, '0')}</span>${tierBadge(b.tier)}</div>
      <div class="bc-body">
        <div class="bc-top">${elChip(b.element)}<span class="bc-group">${esc(b.group)}</span></div>
        <h3 class="bc-name">${esc(b.name)}</h3>
        <p class="bc-title">${esc(b.title)}</p>
        <div class="bc-power">
          <span>권장 전투력 <b>${fmt(b.power)}</b></span>
          <span class="diff ${cmp.cls}">${cmp.label}</span>
        </div>
        <div class="bc-drops">
          <span class="drop-chip plate ${plateOwned ? 'owned' : ''}" title="판떼기 0.01%">${plateOwned ? CR.icon('check') + ' 판떼기 보유' : '판떼기 0.01%'}</span>
          <span class="drop-chip unique ${uniqOwned ? 'owned' : ''}" title="고유 아이템 0.1%">${uniqOwned ? CR.icon('check') + ' 아이템 보유' : '아이템 0.1%'}</span>
          <span class="drop-chip fragment ${frags > 0 ? 'owned' : ''}" title="조각 1%">조각 ${frags}개</span>
        </div>
        <div class="bc-rate-line">드랍률: 판떼기 <b>0.01%</b> · 고유 아이템 <b>0.1%</b> · 조각 <b>1%</b></div>
        <div class="bc-foot">
          <span class="bc-kills">처치 ${fmt(kills)}회</span>
          <button class="btn primary sm" data-act="open-boss" data-id="${b.id}">레이드 출격</button>
        </div>
      </div>
    </article>`;
  }

  function lobbyHTML() {
    const st = CR.state;
    const myPower = CR.partyPower();
    const sum = CR.collectionSummary();
    const tierFilter = App.tierFilter || 0;
    const list = DATA.bosses.filter(b => !tierFilter || b.tier === tierFilter).slice().sort((a, b) => a.tier - b.tier || a.power - b.power || a.no - b.no);
    const beatable = DATA.bosses.filter(b => b.power <= myPower * 1.05).slice().sort((a, b) => b.tier - a.tier || b.power - a.power);
    const rec = beatable.find(b => !(st.plates[b.id] > 0)) || beatable[0] || null;
    const tierCounts = { 0: DATA.bosses.length };
    [1, 2, 3, 4].forEach(t => { tierCounts[t] = DATA.bosses.filter(b => b.tier === t).length; });
    const tierTabs = [0, 1, 2, 3, 4].map(t => `<button class="filter-btn ${tierFilter === t ? 'active' : ''}" data-act="tier-filter" data-tier="${t}">${t === 0 ? '전체' : `T${t} ${CR.tiers[String(t)].name}`} <span>${tierCounts[t]}</span></button>`).join('');

    return `<div class="screen lobby-screen">
      <section class="hero">
        <div class="hero-bg" aria-hidden="true"></div>
        <div class="hero-main">
          <div class="hero-kicker">${CR.icon('bolt')} 치지직 버튜버 레이드 파밍 RPG</div>
          <h1>기본 4인 버튜버 파티로<br><span class="neon">치지직 레전드</span>를 레이드하라!</h1>
          <p class="hero-desc">처음부터 주어지는 <b>아라하시 타비 · 네네코 마시로 · 유즈하 리코 · 하나요 히요리</b> 4인 파티로 45명의 치지직 버튜버 레이드 보스를 사냥하세요.
            보스를 쓰러뜨리면 <b class="gold">0.01% 전설 판떼기</b>, <b class="pink">0.1% 고유 아이템</b>, <b class="sky">1% 아이템 조각</b>이 확률 드랍됩니다.</p>
          <div class="hero-rates">
            <div class="hr-item plate">${CR.icon('gem')}<div><b>0.01%</b><span>판떼기</span></div></div>
            <div class="hr-item unique">${CR.icon('spark')}<div><b>0.1%</b><span>고유 아이템</span></div></div>
            <div class="hr-item fragment">${CR.icon('shard')}<div><b>1%</b><span>아이템 조각</span></div></div>
            <div class="hr-item basic">${CR.icon('check')}<div><b>매 처치 확정</b><span>치즈 · 경험치 · 강화석</span></div></div>
          </div>
          <div class="hero-actions">
            <button class="btn primary big" data-act="hero-go">${CR.icon('bolt')} 레이드 목록 보기</button>
            <button class="btn ghost big" data-nav="party">파티·장비 관리</button>
          </div>
        </div>
        <aside class="hero-side">
          <div class="hero-stat-card">
            <div class="hsc-head"><span>내 파티 전투력</span><b class="neon">${fmt(myPower)}</b></div>
            ${partyStripHTML()}
          </div>
          <div class="hero-collection">
            <div class="hc-item plate"><span>판떼기</span><b>${sum.plate} / ${sum.total}</b></div>
            <div class="hc-item unique"><span>고유 아이템</span><b>${sum.unique} / ${sum.total}</b></div>
            <div class="hc-item fragment"><span>보유 조각</span><b>${fmt(sum.fragTotal)}</b></div>
            <div class="hc-item kills"><span>총 처치</span><b>${fmt(st.totals.kills)}</b></div>
          </div>
          ${rec ? `<div class="hero-rec">
            <div class="rec-label">${CR.icon('spark')} 지금 도전 추천</div>
            <div class="rec-body">
              <div class="rec-av">${CR.avatar(rec)}</div>
              <div class="rec-info"><b>${esc(rec.name)}</b><small>${tierBadge(rec.tier)} ${esc(rec.title)}</small></div>
              <button class="btn primary sm" data-act="open-boss" data-id="${rec.id}">출격</button>
            </div>
          </div>` : ''}
        </aside>
      </section>

      <section class="lobby-list" id="boss-grid">
        <div class="section-head">
          <div>
            <h2>${CR.icon('sword')} 레이드 보스 선택</h2>
            <p class="muted">티어별 보스 · 보스 카드를 누르면 패턴과 드랍 정보를 확인할 수 있어요.</p>
          </div>
          <div class="filter-row">${tierTabs}</div>
        </div>
        <div class="boss-grid">
          ${list.map(bossCardHTML).join('')}
        </div>
      </section>
    </div>`;
  }

  // ── 보스 브리핑/도감 상세 모달 ───────────────────────────────
  function dropDetailHTML(b, kind) {
    const st = CR.state;
    const rate = kind === 'plate' ? '0.01%' : kind === 'unique' ? '0.1%' : '1%';
    const owned = kind === 'plate' ? (st.plates[b.id] || 0) : kind === 'unique' ? (st.uniques[b.id] || 0) : (st.fragments[b.id] || 0);
    const label = kind === 'plate' ? '판떼기' : kind === 'unique' ? '고유 아이템' : '아이템 조각';
    const ico = kind === 'plate' ? CR.icon('gem') : kind === 'unique' ? CR.icon('spark') : CR.icon('shard');
    if (kind === 'fragment') {
      const costU = CR.CRAFT_COST.unique, costP = CR.CRAFT_COST.plate;
      return `<div class="dod fragment">
        <div class="dod-head"><span class="rate">${rate}</span><b>${ico} ${label}</b><span class="owned">보유 ${owned}개</span></div>
        <div class="dod-desc">${esc(b.name)}의 조각 — 전용 아이템·판떼기로 확정 제작 가능</div>
        <div class="dod-craft">
          <button class="btn sm ${owned >= costU ? 'primary' : 'ghost'}" data-act="craft" data-id="${b.id}" data-kind="unique" ${owned >= costU ? '' : 'disabled'}>고유 아이템 제작 (조각 ${owned}/${costU})</button>
          <button class="btn sm ${owned >= costP ? 'primary' : 'ghost'}" data-act="craft" data-id="${b.id}" data-kind="plate" ${owned >= costP ? '' : 'disabled'}>판떼기 제작 (조각 ${owned}/${costP})</button>
        </div>
      </div>`;
    }
    const data = kind === 'plate' ? b.plate : b.item;
    return `<div class="dod ${kind}">
      <div class="dod-head"><span class="rate">${rate}</span><b>${ico} ${label}</b><span class="owned ${owned > 0 ? 'got' : ''}">${owned > 0 ? `✓ 보유 ${owned}개` : '미보유'}</span></div>
      <div class="dod-name">${esc(data.name)}</div>
      <div class="dod-stats">${equipStatsLine(data.stats)}</div>
      <div class="dod-desc">${esc(data.fx.desc)}</div>
    </div>`;
  }

  function openBossModal(bossId) {
    const b = CR.getBoss(bossId);
    if (!b) return;
    const st = CR.state;
    const myPower = CR.partyPower();
    const cmp = powerCompare(b, myPower);
    const pats = b.patterns.map((p, i) => `<div class="pat-row"><span class="pat-idx">${i + 1}</span><div><b>${esc(p.name)}</b><small>${esc(p.desc)}</small></div></div>`).join('');
    const partyRows = CR.starters.map(s => {
      const ms = CR.memberStats(s.id, st);
      return `<div class="bm-pm"><span class="bm-pm-name" style="color:${CR.elements[s.element].color}">${CR.elements[s.element].glyph} ${esc(s.name)}</span><span class="muted">Lv.${ms.level}</span>${elMatchChip(s, b)}</div>`;
    }).join('');
    const kills = st.kills[b.id] || 0;
    const modeLabel = App.screen === 'codex' ? '도감 상세' : '레이드 브리핑';
    const html = `<div class="boss-modal tier-${b.tier}">
      <button class="modal-x" data-act="close-modal" aria-label="닫기">✕</button>
      <div class="bm-head">
        <div class="bm-av">${CR.avatar(b)}</div>
        <div class="bm-headinfo">
          <div class="bm-tags">${tierBadge(b.tier)} ${elChip(b.element)} <span class="bm-group">${esc(b.group)}</span><span class="bm-mode">${modeLabel}</span></div>
          <h2>${esc(b.name)}</h2>
          <p class="bm-title">${esc(b.title)}</p>
          <div class="bm-powerline">
            <span>권장 전투력 <b>${fmt(b.power)}</b></span>
            <span>내 파티 <b>${fmt(myPower)}</b></span>
            <span class="diff ${cmp.cls}">${cmp.label}</span>
            <span class="muted">처치 ${fmt(kills)}회</span>
          </div>
        </div>
      </div>
      <div class="bm-quote">“${esc(b.lines.intro)}”</div>
      <div class="bm-grid">
        <div class="bm-col">
          <h4>${CR.icon('sword')} 보스 패턴</h4>
          <div class="pat-list">${pats}</div>
          <h4>${CR.icon('shield')} 파티 상성</h4>
          <div class="bm-party">${partyRows}</div>
          <div class="bm-rewards">
            <span>${CR.icon('cheese')} 치즈 +${fmt(b.rewards.cheese)}</span>
            <span>${CR.icon('bolt')} 경험치 +${fmt(b.rewards.exp)}</span>
            <span>${CR.icon('stone')} 강화석 +${b.rewards.stones}</span>
          </div>
        </div>
        <div class="bm-col">
          <h4>${CR.icon('spark')} 드랍 테이블 <span class="muted">판떼기 0.01% · 아이템 0.1% · 조각 1%</span></h4>
          ${dropDetailHTML(b, 'plate')}
          ${dropDetailHTML(b, 'unique')}
          ${dropDetailHTML(b, 'fragment')}
        </div>
      </div>
      <div class="bm-actions">
        <button class="btn primary big" data-act="start-raid" data-id="${b.id}">${CR.icon('bolt')} 레이드 출격</button>
        <button class="btn ghost" data-act="close-modal">닫기</button>
      </div>
    </div>`;
    App.openModal(html, { closable: true, className: 'modal-boss' });
    CR.sfx.open();
  }

  // ── 파티 & 장비 ──────────────────────────────────────────────
  function memberCardDetailHTML(s) {
    const st = CR.state;
    const ms = CR.memberStats(s.id, st);
    const mst = st.members[s.id];
    const el = CR.elements[s.element];
    const expPct = mst.level >= CR.MAX_LEVEL ? 100 : Math.min(100, (mst.exp / ms.expNeed) * 100);
    const cost = CR.enhanceCost(mst.enhance);
    const canEnh = mst.enhance < CR.MAX_ENHANCE && st.cheese >= cost.cheese && st.stones >= cost.stones;
    const itemSlot = ms.itemBoss
      ? `<div class="eslot filled unique"><span class="es-ico">${CR.icon('spark')}</span><div class="es-info"><small>고유 아이템 · ${esc(ms.itemBoss.name)}</small><b>${esc(ms.itemBoss.item.name)}</b><em>${esc(ms.itemBoss.item.fx.desc)}</em></div>
          <div class="es-btns"><button class="btn xs ghost" data-act="equip-open" data-member="${s.id}" data-kind="unique">교체</button><button class="btn xs ghost danger" data-act="unequip" data-member="${s.id}" data-kind="unique">해제</button></div></div>`
      : `<div class="eslot empty"><span class="es-ico">${CR.icon('spark')}</span><div class="es-info"><small>고유 아이템</small><b>장착 슬롯 비어 있음</b><em>0.1% 드랍 또는 조각 제작으로 획득</em></div>
          <div class="es-btns"><button class="btn xs primary" data-act="equip-open" data-member="${s.id}" data-kind="unique">장착</button></div></div>`;
    const plateSlot = ms.plateBoss
      ? `<div class="eslot filled plate" style="--pc:${ms.plateBoss.avatar.c2}"><span class="es-ico">${CR.icon('gem')}</span><div class="es-info"><small>판떼기 · ${esc(ms.plateBoss.name)}</small><b>${esc(ms.plateBoss.plate.name)}</b><em>${esc(ms.plateBoss.plate.fx.desc)}</em></div>
          <div class="es-btns"><button class="btn xs ghost" data-act="equip-open" data-member="${s.id}" data-kind="plate">교체</button><button class="btn xs ghost danger" data-act="unequip" data-member="${s.id}" data-kind="plate">해제</button></div></div>`
      : `<div class="eslot empty"><span class="es-ico">${CR.icon('gem')}</span><div class="es-info"><small>판떼기</small><b>장착 슬롯 비어 있음</b><em>0.01% 전설 드랍 · 보스 아우라 발동</em></div>
          <div class="es-btns"><button class="btn xs primary" data-act="equip-open" data-member="${s.id}" data-kind="plate">장착</button></div></div>`;
    const plateAura = ms.plateBoss ? `style="--aura:${ms.plateBoss.avatar.c2};--aura2:${ms.plateBoss.avatar.c1}"` : '';
    return `<section class="member-card role-${s.role.toLowerCase()} ${ms.plateBoss ? 'has-aura' : ''}" ${plateAura} id="member-${s.id}">
      <div class="mc-head">
        <div class="mc-av">${starterAvatar(s.id)}<span class="mc-el" style="--ec:${el.color}">${el.glyph}</span></div>
        <div class="mc-title">
          <div class="mc-name-row"><h3>${esc(s.name)}</h3><span class="role-chip role-${s.role.toLowerCase()}">${s.roleName}</span>${elChip(s.element)}</div>
          <p class="mc-sub">${esc(s.title)}</p>
          <div class="mc-lv-row"><span class="lv-badge">Lv.${mst.level}</span><span class="enh-badge">강화 +${mst.enhance}</span><span class="mc-power">${CR.icon('bolt')} 전투력 <b>${fmt(ms.power)}</b></span></div>
          <div class="expbar" title="경험치"><div class="expbar-fill" style="width:${expPct}%"></div><span>${mst.level >= CR.MAX_LEVEL ? 'MAX' : `EXP ${fmt(mst.exp)} / ${fmt(ms.expNeed)}`}</span></div>
        </div>
      </div>
      <div class="mc-stats">
        <div><span>HP</span><b>${fmt(ms.hp)}</b></div>
        <div><span>ATK</span><b>${fmt(ms.atk)}</b></div>
        <div><span>DEF</span><b>${fmt(ms.def)}</b></div>
        <div><span>SPD</span><b>${ms.spd}</b></div>
      </div>
      <div class="mc-enhance">
        <div class="enh-info"><b>${CR.icon('hammer')} 강화 +${mst.enhance} → +${Math.min(CR.MAX_ENHANCE, mst.enhance + 1)}</b><small>전 스탯 +4% (현재 +${mst.enhance * 4}%) · 필요: 치즈 ${fmt(cost.cheese)} · 강화석 ${cost.stones}</small></div>
        <button class="btn sm ${canEnh ? 'primary' : 'ghost'}" data-act="enhance" data-member="${s.id}" ${mst.enhance >= CR.MAX_ENHANCE || !canEnh ? 'disabled' : ''}>${mst.enhance >= CR.MAX_ENHANCE ? '최대 강화' : '강화하기'}</button>
      </div>
      <div class="mc-passive"><span class="passive-tag">패시브</span><b>${esc(s.passive.name)}</b> — ${esc(s.passive.desc)}</div>
      <div class="mc-skills">
        ${s.skills.map(sk => `<div class="mc-skill"><div class="msk-head"><b>${esc(sk.name)}</b><span class="msk-cd">${sk.cd > 0 ? `쿨 ${sk.cd}턴` : '기본 공격'}</span></div><small>${esc(sk.desc)}</small></div>`).join('')}
      </div>
      <div class="mc-equip">
        ${itemSlot}
        ${plateSlot}
      </div>
    </section>`;
  }

  function partyHTML() {
    const st = CR.state;
    const power = CR.partyPower();
    return `<div class="screen party-screen">
      <div class="page-head">
        <div><h1>${CR.icon('shield')} 파티 &amp; 장비</h1>
        <p class="muted">획득한 <b>고유 아이템</b>과 <b class="gold">판떼기</b>를 4인 파티원에게 장착해 전투력을 올리세요. 강화석과 치즈로 레벨·강화도 함께 성장시킬 수 있어요.</p></div>
        <div class="page-head-side">
          <div class="power-badge">${CR.icon('bolt')} 파티 전투력 <b>${fmt(power)}</b></div>
          <button class="btn ghost" data-act="auto-equip">${CR.icon('spark')} 최적 장비 자동 장착</button>
        </div>
      </div>
      <div class="member-grid">
        ${CR.starters.map(memberCardDetailHTML).join('')}
      </div>
    </div>`;
  }

  function openEquipModal(memberId, kind) {
    const st = CR.state;
    const s = CR.getStarter(memberId);
    const kindLabel = kind === 'unique' ? '고유 아이템' : '판떼기';
    const inv = kind === 'unique' ? st.uniques : st.plates;
    const ownedIds = DATA.bosses.filter(b => (inv[b.id] || 0) > 0);
    const cur = st.equip[memberId][kind];
    const curPower = CR.memberStats(memberId, st).power;
    const list = ownedIds.slice().sort((a, b) => b.tier - a.tier || a.no - b.no).map(b => {
      const data = kind === 'unique' ? b.item : b.plate;
      const saved = st.equip[memberId][kind];
      st.equip[memberId][kind] = b.id;
      const newPower = CR.memberStats(memberId, st).power;
      st.equip[memberId][kind] = saved;
      const delta = newPower - curPower;
      const used = CR.usedCount(b.id, kind, st);
      const count = inv[b.id] || 0;
      const equippedHere = cur === b.id;
      const equippedOther = CR.equippedBy(b.id, kind, st).filter(x => x !== memberId && x !== null);
      const otherNames = equippedOther.map(id => CR.getStarter(id).name).join(', ');
      return `<div class="equip-row ${equippedHere ? 'current' : ''}">
        <div class="er-av">${CR.avatar(b)}</div>
        <div class="er-info">
          <div class="er-top">${tierBadge(b.tier)} <b>${esc(data.name)}</b><small>${esc(b.name)}</small></div>
          <div class="er-stats">${equipStatsLine(data.stats)}</div>
          <div class="er-fx">${esc(data.fx.desc)}</div>
          <div class="er-meta">보유 ${count}개 · 사용중 ${used}개 ${otherNames ? `· 장착 중: ${esc(otherNames)}` : ''}</div>
        </div>
        <div class="er-action">
          <span class="er-delta ${delta > 0 ? 'up' : delta < 0 ? 'down' : ''}">${equippedHere ? '장착 중' : (delta >= 0 ? '+' : '') + fmt(delta)}</span>
          <button class="btn sm ${equippedHere ? 'ghost' : 'primary'}" data-act="equip" data-member="${memberId}" data-kind="${kind}" data-boss="${b.id}" ${equippedHere ? 'disabled' : ''}>${equippedHere ? '장착 중' : '장착'}</button>
        </div>
      </div>`;
    }).join('');
    const html = `<div class="equip-modal">
      <button class="modal-x" data-act="close-modal" aria-label="닫기">✕</button>
      <div class="em-head"><div class="em-av">${starterAvatar(memberId)}</div>
        <div><h3>${esc(s.name)} — ${kindLabel} 장착</h3><p class="muted">현재 전투력 ${fmt(curPower)} · 보유한 ${kindLabel} ${ownedIds.length}종</p></div>
      </div>
      ${cur ? `<button class="btn ghost sm em-unequip" data-act="unequip" data-member="${memberId}" data-kind="${kind}">현재 장착 해제</button>` : ''}
      <div class="equip-list">
        ${list || `<div class="empty-box">아직 보유한 ${kindLabel}이(가) 없어요.<br><span class="muted">해당 보스 레이드에서 ${kind === 'plate' ? '0.01%' : '0.1%'} 확률로 드랍되며, 제작소에서 조각으로 확정 제작할 수도 있어요.</span></div>`}
      </div>
    </div>`;
    App.openModal(html, { closable: true, className: 'modal-equip' });
    CR.sfx.open();
  }

  // ── 제작소 ───────────────────────────────────────────────────
  function workshopHTML() {
    const st = CR.state;
    const tierFilter = App.craftFilter || 0;
    const list = DATA.bosses.filter(b => !tierFilter || b.tier === tierFilter);
    const costU = CR.CRAFT_COST.unique, costP = CR.CRAFT_COST.plate;
    const rows = list.map(b => {
      const frags = st.fragments[b.id] || 0;
      const ownU = st.uniques[b.id] || 0, ownP = st.plates[b.id] || 0;
      const pU = Math.min(100, (frags / costU) * 100), pP = Math.min(100, (frags / costP) * 100);
      return `<div class="craft-card tier-${b.tier}">
        <div class="cc-head">
          <div class="cc-av">${CR.avatar(b)}</div>
          <div class="cc-info">
            <div class="cc-tags">${tierBadge(b.tier)} ${elChip(b.element)}<span class="muted">${esc(b.group)}</span></div>
            <h3>${esc(b.name)}</h3>
            <p class="bc-title">${esc(b.title)}</p>
          </div>
          <div class="cc-frags"><span>${CR.icon('shard')} 보유 조각</span><b>${frags}</b></div>
        </div>
        <div class="cc-craft-row">
          <div class="cc-item">
            <div class="cci-top"><b>${CR.icon('spark')} ${esc(b.item.name)}</b><span class="cci-own">${ownU > 0 ? `보유 ${ownU}개` : '미보유'} · ${frags}/${costU}</span></div>
            <div class="progbar"><div class="progbar-fill unique" style="width:${pU}%"></div></div>
            <div class="cci-bottom"><small>${esc(b.item.fx.desc)}</small>
              <button class="btn sm ${frags >= costU ? 'primary' : 'ghost'}" data-act="craft" data-id="${b.id}" data-kind="unique" ${frags >= costU ? '' : 'disabled'}>고유 아이템 제작 (조각 ${costU})</button></div>
          </div>
          <div class="cc-item">
            <div class="cci-top"><b>${CR.icon('gem')} ${esc(b.plate.name)}</b><span class="cci-own">${ownP > 0 ? `보유 ${ownP}개` : '미보유'} · ${frags}/${costP}</span></div>
            <div class="progbar"><div class="progbar-fill plate" style="width:${pP}%"></div></div>
            <div class="cci-bottom"><small>${esc(b.plate.fx.desc)}</small>
              <button class="btn sm ${frags >= costP ? 'primary' : 'ghost'}" data-act="craft" data-id="${b.id}" data-kind="plate" ${frags >= costP ? '' : 'disabled'}>판떼기 제작 (조각 ${costP})</button></div>
          </div>
        </div>
      </div>`;
    }).join('');
    const tierTabs = [0, 1, 2, 3, 4].map(t => `<button class="filter-btn ${tierFilter === t ? 'active' : ''}" data-act="craft-tier" data-tier="${t}">${t === 0 ? '전체' : `T${t}`}</button>`).join('');
    return `<div class="screen workshop-screen">
      <div class="page-head">
        <div><h1>${CR.icon('hammer')} 조각 제작소</h1>
        <p class="muted">보스 레이드에서 <b class="sky">1%</b> 확률로 떨어지는 <b>아이템 조각</b>을 모아 원하는 보스의 고유 아이템·판떼기를 <b>확정 제작</b>하세요. 극악 확률 파밍의 천장 루트입니다!</p></div>
        <div class="page-head-side"><div class="power-badge sky">${CR.icon('shard')} 보유 조각 합계 <b>${fmt(CR.collectionSummary().fragTotal)}</b></div></div>
      </div>
      <div class="craft-guide">
        <div class="cg-step"><span class="cg-n">1%</span><b>조각 드랍</b><small>모든 보스 레이드 처치 시</small></div>
        <div class="cg-arrow">→</div>
        <div class="cg-step"><span class="cg-n">${costU}개</span><b>고유 아이템 제작</b><small>해당 보스 전용 · 0.1% 드랍과 동일</small></div>
        <div class="cg-arrow">→</div>
        <div class="cg-step gold"><span class="cg-n">${costP}개</span><b>판떼기 제작</b><small>해당 보스 전용 · 0.01% 전설 확정!</small></div>
      </div>
      <div class="filter-row section-filter">${tierTabs}</div>
      <div class="craft-grid">${rows}</div>
    </div>`;
  }

  // ── 도감 & 기록 ──────────────────────────────────────────────
  function codexHTML() {
    const st = CR.state;
    const sum = CR.collectionSummary();
    const pPct = Math.round((sum.plate / sum.total) * 1000) / 10;
    const uPct = Math.round((sum.unique / sum.total) * 1000) / 10;
    const fPct = Math.round((sum.fragBosses / sum.total) * 1000) / 10;
    const tierFilter = App.codexTier || 0;
    const filter = App.codexFilter || 'all';

    let list = DATA.bosses.filter(b => !tierFilter || b.tier === tierFilter);
    if (filter === 'plate') list = list.filter(b => (st.plates[b.id] || 0) > 0);
    else if (filter === 'unique') list = list.filter(b => (st.uniques[b.id] || 0) > 0);
    else if (filter === 'fragment') list = list.filter(b => (st.fragments[b.id] || 0) > 0);
    else if (filter === 'missing') list = list.filter(b => !((st.plates[b.id] || 0) > 0) || !((st.uniques[b.id] || 0) > 0));

    const cards = list.map(b => {
      const pOwn = (st.plates[b.id] || 0), uOwn = (st.uniques[b.id] || 0), fN = st.fragments[b.id] || 0;
      return `<article class="codex-card tier-${b.tier} ${pOwn > 0 ? 'complete' : ''}" data-id="${b.id}" tabindex="0">
        <div class="cx-av">${CR.avatar(b)}${pOwn > 0 ? `<span class="cx-star">${CR.icon('gem')}</span>` : ''}</div>
        <div class="cx-body">
          <div class="cx-top">${tierBadge(b.tier)} ${elChip(b.element)}</div>
          <b class="cx-name">${esc(b.name)}</b>
          <small class="cx-title">${esc(b.title)}</small>
          <div class="cx-icons">
            <span class="cx-ic plate ${pOwn > 0 ? 'on' : ''}" title="판떼기 0.01%">${CR.icon('gem')}<i>${pOwn > 0 ? pOwn : '—'}</i></span>
            <span class="cx-ic unique ${uOwn > 0 ? 'on' : ''}" title="고유 아이템 0.1%">${CR.icon('spark')}<i>${uOwn > 0 ? uOwn : '—'}</i></span>
            <span class="cx-ic fragment ${fN > 0 ? 'on' : ''}" title="아이템 조각 1%">${CR.icon('shard')}<i>${fN}</i></span>
            <span class="cx-kills">처치 ${fmt(st.kills[b.id] || 0)}</span>
          </div>
        </div>
      </article>`;
    }).join('');

    const tierTabs = [0, 1, 2, 3, 4].map(t => `<button class="filter-btn ${tierFilter === t ? 'active' : ''}" data-act="codex-tier" data-tier="${t}">${t === 0 ? '전체' : `T${t}`}</button>`).join('');
    const filters = [['all', '전체'], ['plate', '판떼기 보유'], ['unique', '아이템 보유'], ['fragment', '조각 보유'], ['missing', '미수집']]
      .map(([k, label]) => `<button class="filter-btn ${filter === k ? 'active' : ''}" data-act="codex-filter" data-filter="${k}">${label}</button>`).join('');
    const logFilter = App.logFilter || 'all';
    const log = st.dropLog.filter(e => logFilter === 'all' || e.type === logFilter);
    const logRows = log.slice(0, 80).map(e => {
      const b = CR.getBoss(e.bossId);
      const ico = e.type === 'plate' ? CR.icon('gem') : e.type === 'unique' ? CR.icon('spark') : CR.icon('shard');
      const label = e.type === 'plate' ? '판떼기' : e.type === 'unique' ? '고유 아이템' : '조각';
      return `<div class="log-row ${e.type}">
        <span class="lr-time">${CR.fmtTime(e.t)}</span>
        <span class="lr-type">${ico} ${label}</span>
        <span class="lr-name"><b>${esc(e.name)}</b> <small>${esc(b ? b.name : '')}${e.crafted ? ' · 조각 제작' : ''}</small></span>
        <span class="lr-rate">${e.type === 'plate' ? '0.01%' : e.type === 'unique' ? '0.1%' : '1%'}</span>
      </div>`;
    }).join('');
    const logFilters = [['all', '전체'], ['plate', '판떼기'], ['unique', '고유 아이템'], ['fragment', '조각']]
      .map(([k, label]) => `<button class="filter-btn sm ${logFilter === k ? 'active' : ''}" data-act="log-filter" data-filter="${k}">${label}</button>`).join('');

    return `<div class="screen codex-screen">
      <div class="page-head">
        <div><h1>${CR.icon('book')} 수집 도감 &amp; 드랍 기록</h1>
        <p class="muted">45명의 치지직 버튜버 레이드 보스를 사냥하며 <b class="gold">판떼기(0.01%)</b> · <b class="pink">고유 아이템(0.1%)</b> · <b class="sky">조각(1%)</b>을 전부 수집해 보세요.</p></div>
        <div class="page-head-side"><button class="btn ghost sm danger" data-act="reset-save">${CR.icon('lock')} 데이터 초기화</button></div>
      </div>

      <div class="codex-summary">
        <div class="cs-card plate"><div class="cs-top"><span>${CR.icon('gem')} 판떼기 수집률</span><b>${pPct}%</b></div><div class="progbar big"><div class="progbar-fill plate" style="width:${pPct}%"></div></div><small>${sum.plate} / ${sum.total}종 · 0.01% 전설</small></div>
        <div class="cs-card unique"><div class="cs-top"><span>${CR.icon('spark')} 고유 아이템 수집률</span><b>${uPct}%</b></div><div class="progbar big"><div class="progbar-fill unique" style="width:${uPct}%"></div></div><small>${sum.unique} / ${sum.total}종 · 0.1% 고유</small></div>
        <div class="cs-card fragment"><div class="cs-top"><span>${CR.icon('shard')} 조각 보유</span><b>${fmt(sum.fragTotal)}개</b></div><div class="progbar big"><div class="progbar-fill fragment" style="width:${fPct}%"></div></div><small>${sum.fragBosses} / ${sum.total}종 보유 · 1% 드랍</small></div>
        <div class="cs-card stats">
          <div class="cs-stat"><span>총 처치</span><b>${fmt(st.totals.kills)}</b></div>
          <div class="cs-stat"><span>승리 / 패배</span><b>${fmt(st.totals.wins)} / ${fmt(st.totals.defeats)}</b></div>
          <div class="cs-stat"><span>누적 치즈</span><b>${fmt(st.totals.cheese)}</b></div>
          <div class="cs-stat"><span>누적 강화석</span><b>${fmt(st.totals.stones)}</b></div>
          <div class="cs-stat"><span>조각 제작</span><b>${fmt(st.totals.crafted)}</b></div>
          <div class="cs-stat"><span>레이드 횟수</span><b>${fmt(st.totals.raids || 0)}</b></div>
        </div>
      </div>

      <section class="codex-collection">
        <div class="section-head">
          <div><h2>${CR.icon('book')} 보스 도감 <span class="count-badge">${list.length}명</span></h2><p class="muted">카드를 누르면 상세 정보와 조각 제작 버튼을 볼 수 있어요.</p></div>
        </div>
        <div class="filter-row">${tierTabs}</div>
        <div class="filter-row sub">${filters}</div>
        <div class="codex-grid">${cards || '<div class="empty-box">조건에 맞는 보스가 없어요.</div>'}</div>
      </section>

      <section class="drop-log-section">
        <div class="section-head">
          <div><h2>${CR.icon('spark')} 전체 드랍 기록 <span class="count-badge">${fmt(st.dropLog.length)}건</span></h2><p class="muted">지금까지 획득한 희귀 드랍·제작 내역이 시간순으로 저장됩니다. (최대 300건)</p></div>
        </div>
        <div class="filter-row sub">${logFilters}</div>
        <div class="log-list">${logRows || '<div class="empty-box">아직 드랍 기록이 없어요. 첫 레이드에 도전해 보세요!</div>'}</div>
      </section>
    </div>`;
  }

  // ── 액션 핸들러 ──────────────────────────────────────────────
  function doEnhance(memberId) {
    const res = CR.enhanceMember(memberId);
    if (!res.ok) {
      if (res.reason === 'cost') {
        const m = CR.state.members[memberId];
        const c = res.cost || CR.enhanceCost(m.enhance);
        toast(`재료가 부족해요 — 치즈 ${fmt(c.cheese)} · 강화석 ${c.stones} 필요`, 'warn');
      } else {
        toast('이미 최대 강화에 도달했어요.', 'info');
      }
      return;
    }
    CR.sfx.levelup();
    toast(`${esc(CR.getStarter(memberId).name)} 강화 +${res.level}! 전 스탯 +${res.level * 4}%`, 'good');
    App.render();
  }

  function doCraft(bossId, kind) {
    const res = CR.craft(bossId, kind);
    if (!res.ok) {
      if (res.reason === 'fragments') {
        const cost = CR.CRAFT_COST[kind];
        toast(`${res.boss ? res.boss.name : ''} 조각이 부족해요. (필요 ${cost}개)`, 'warn');
      }
      return;
    }
    App.render();
    updateHeader();
    const boss = res.boss;
    App.openModal(CR.celebrationHTML(kind, boss, {
      crafted: true,
      actions: `<button class="btn primary big" data-act="close-modal">확인 — ${CR.icon('check')}</button>`
    }), { closable: false, className: 'modal-celebrate' });
    CR.sfx.craft();
    setTimeout(() => { CR.sfx[kind === 'plate' ? 'plate' : 'rare'](); }, 220);
  }

  function confirmReset() {
    App.openModal(`<div class="confirm-card">
      <div class="confirm-icon danger">${CR.icon('lock')}</div>
      <h3>모든 저장 데이터를 초기화할까요?</h3>
      <p class="muted">파티 레벨·강화·치즈·강화석·고유 아이템·판떼기·조각·도감·드랍 기록이 모두 사라지고 처음부터 다시 시작합니다. 이 작업은 되돌릴 수 없어요.</p>
      <div class="confirm-actions">
        <button class="btn ghost" data-act="close-modal">취소</button>
        <button class="btn danger" data-act="reset-confirm">초기화하기</button>
      </div>
    </div>`, { closable: true, className: 'modal-confirm' });
  }

  function handleGlobalAction(el) {
    const act = el.dataset.act;
    switch (act) {
      case 'open-boss': openBossModal(el.dataset.id); return;
      case 'start-raid': {
        const id = el.dataset.id;
        App.closeModal();
        CR.sfx.open();
        CR.Battle.start(id);
        return;
      }
      case 'close-modal': App.closeModal(); return;
      case 'enhance': doEnhance(el.dataset.member); return;
      case 'equip-open': openEquipModal(el.dataset.member, el.dataset.kind); return;
      case 'equip': {
        const { member, kind, boss } = el.dataset;
        const res = CR.equipItem(member, kind, boss);
        if (res.ok) {
          CR.sfx.shield();
          toast(`${esc(CR.getBoss(boss)[kind === 'unique' ? 'item' : 'plate'].name)} 장착!`, 'good');
          App.render(); updateHeader();
          openEquipModal(member, kind);
        }
        return;
      }
      case 'unequip': {
        const { member, kind } = el.dataset;
        CR.unequipItem(member, kind);
        CR.sfx.click();
        App.render(); updateHeader();
        if (el.closest('.equip-modal')) openEquipModal(member, kind);
        return;
      }
      case 'auto-equip': {
        CR.autoEquipBest();
        CR.sfx.shield();
        toast('보유 장비로 최적의 자동 장착을 완료했어요!', 'good');
        App.render(); updateHeader();
        return;
      }
      case 'craft': doCraft(el.dataset.id, el.dataset.kind); return;
      case 'tier-filter': App.tierFilter = +el.dataset.tier; CR.sfx.click(); App.render(); return;
      case 'craft-tier': App.craftFilter = +el.dataset.tier; CR.sfx.click(); App.render(); return;
      case 'codex-tier': App.codexTier = +el.dataset.tier; CR.sfx.click(); App.render(); return;
      case 'codex-filter': App.codexFilter = el.dataset.filter; CR.sfx.click(); App.render(); return;
      case 'log-filter': App.logFilter = el.dataset.filter; CR.sfx.click(); App.render(); return;
      case 'sound-toggle': {
        CR.state.settings.sound = !CR.state.settings.sound;
        CR.saveState();
        if (CR.state.settings.sound) CR.sfx.click();
        updateHeader();
        toast(CR.state.settings.sound ? '효과음 켜짐' : '효과음 꺼짐', 'info');
        return;
      }
      case 'reset-save': confirmReset(); return;
      case 'reset-confirm': {
        CR.resetSave();
        App.closeModal();
        toast('저장 데이터가 초기화되었습니다.', 'info');
        App.show('lobby');
        return;
      }
      case 'hero-go': {
        const el2 = $('boss-grid');
        if (el2) el2.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      default: return;
    }
  }

  // ── 라우터/초기화 ────────────────────────────────────────────
  App.render = function () {
    updateHeader();
    if (App.screen === 'battle') { updateNav(); return; }
    document.body.classList.remove('in-battle');
    const screen = $('screen');
    if (!screen) return;
    if (App.screen === 'party') screen.innerHTML = partyHTML();
    else if (App.screen === 'workshop') screen.innerHTML = workshopHTML();
    else if (App.screen === 'codex') screen.innerHTML = codexHTML();
    else screen.innerHTML = lobbyHTML();
    updateNav();
  };
  App.show = function (name) {
    if (CR.Battle && CR.Battle.isActive() && name !== 'battle') CR.Battle.close();
    App.screen = name;
    App.render();
    window.scrollTo(0, 0);
  };
  App.setScreen = function (name) {
    App.screen = name;
    updateNav();
  };

  // ── 전역 이벤트 ──────────────────────────────────────────────
  document.addEventListener('click', ev => {
    const nav = ev.target.closest('[data-nav]');
    if (nav) {
      ev.preventDefault();
      CR.sfx.click();
      if (App.screen === 'battle' && CR.Battle.isActive()) return;
      App.show(nav.dataset.nav);
      return;
    }
    if (ev.target.closest('#battle-screen')) return; // 전투 화면은 battle.js가 처리
    const actEl = ev.target.closest('[data-act]');
    if (actEl && !actEl.disabled) {
      handleGlobalAction(actEl);
      return;
    }
    const card = ev.target.closest('.boss-card[data-id], .codex-card[data-id]');
    if (card) { openBossModal(card.dataset.id); return; }
    if (ev.target.classList && ev.target.classList.contains('modal-backdrop') && App.modalClosable) App.closeModal();
  });
  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape' && App.modalClosable) App.closeModal();
    if (App.screen !== 'battle' && (ev.key === 'Enter' || ev.key === ' ')) {
      const card = document.activeElement && document.activeElement.closest && document.activeElement.closest('.boss-card[data-id], .codex-card[data-id]');
      if (card) { ev.preventDefault(); openBossModal(card.dataset.id); }
    }
  });

  // 부팅
  document.addEventListener('DOMContentLoaded', () => {
    App.render();
  });
  if (document.readyState === 'interactive' || document.readyState === 'complete') {
    App.render();
  }
})();
