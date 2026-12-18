/* battle.js — 4인 파티 레이드 전투 엔진 & UI (턴제 + 자동전투/배속/반복사냥/드랍연출) */
(function () {
  'use strict';
  const CR = window.CR;
  const $ = id => document.getElementById(id);
  const Battle = (CR.Battle = { active: null });
  // 반복 사냥(같은 보스 연속 도전) 동안 유지되는 세션 드랍 피드/카운터
  let persistent = null;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ── 타이밍 ───────────────────────────────────────────────────
  function delay(b, ms) {
    return new Promise(res => {
      const t = setTimeout(() => {
        const i = b.timers.indexOf(t);
        if (i >= 0) b.timers.splice(i, 1);
        res();
      }, Math.max(8, Math.round(ms / b.speed)));
      b.timers.push(t);
    });
  }
  function clearTimers(b) {
    (b.timers || []).forEach(t => clearTimeout(t));
    b.timers = [];
  }

  // ── 전투 상태 생성 ───────────────────────────────────────────
  function createBattle(bossId, keepSession) {
    const boss = CR.getBoss(bossId);
    const st = CR.state;
    if (!keepSession || !persistent || persistent.bossId !== bossId) {
      persistent = { bossId, session: { kills: 0, fragments: 0, uniques: 0, plates: 0 }, feed: [] };
    }
    const members = CR.starters.map((s, idx) => {
      const ms = CR.memberStats(s.id, st);
      return {
        idx, sid: s.id, name: s.name, role: s.role, roleName: s.roleName, element: s.element,
        hp: ms.hp, maxHp: ms.hp, atk: ms.atk, def: ms.def, spd: ms.spd,
        baseAtk: ms.atk, baseSpd: ms.spd, atkEff: ms.atk, spdEff: ms.spd,
        shield: 0, alive: true, revive: false,
        cds: { basic: 0, s1: 0, s2: 0 },
        buffs: {
          atkUp: { v: 0, t: 0 }, weaken: { v: 0, t: 0 }, burn: { v: 0, t: 0 }
        },
        effects: ms.effects,
        itemBoss: ms.itemBoss, plateBoss: ms.plateBoss,
        dmgUp: s.passive.dmgUp || 0,
        crit: 0.10 + (s.passive.crit || 0),
        critDmg: 1.5 + (s.passive.critDmg || 0),
        dr: s.passive.dr || 0,
        ultUp: 0, cdRed: 0,
        roundHeal: s.passive.roundHeal || 0,
        startShield: s.passive.startShield || 0,
        healRound: 0, lifesteal: 0, fxBurn: 0
      };
    });

    // 파티 아우라 집계
    const A = { dmgUp: 0, atkUp: 0, crit: 0, critDmg: 0, cdRed: 0, dr: 0, double: 0, spdP: 0, burn: [], heal: [], shield: [] };
    for (const m of members) {
      for (const fx of m.effects) {
        const v = fx.value;
        switch (fx.type) {
          case 'auraDmg': A.dmgUp += v / 100; break;
          case 'auraAtk': A.atkUp += v / 100; break;
          case 'auraCrit': A.crit += v / 100; A.critDmg += 0.20; break;
          case 'auraCd': A.cdRed = 1; break;
          case 'auraDef': A.dr += v / 100; break;
          case 'auraDouble': A.double += v / 100; break;
          case 'auraSpd': A.spdP += v / 100; break;
          case 'auraBurn': A.burn.push({ owner: m, v: v / 100 }); break;
          case 'auraHeal': A.heal.push({ owner: m, v: v / 100 }); break;
          case 'auraShield': A.shield.push({ owner: m, v: v / 100 }); break;
          case 'dmgUp': m.dmgUp += v / 100; break;
          case 'crit': m.crit += v / 100; break;
          case 'defUp': m.dr += v / 100; break;
          case 'ultUp': m.ultUp += v / 100; break;
          case 'cdMinus': m.cdRed = Math.max(m.cdRed, 1); break;
          case 'healRound': m.healRound += v / 100; break;
          case 'startShield': m.startShield += v / 100; break;
          case 'lifesteal': m.lifesteal += v / 100; break;
          case 'burn': m.fxBurn += v / 100; break;
          default: break;
        }
      }
      if (m.plateBoss && m.plateBoss.plate.fx.type === 'auraRevive') m.revive = true;
    }
    members.forEach(m => {
      m.atkEff = m.baseAtk * (1 + A.atkUp);
      m.spdEff = m.baseSpd * (1 + A.spdP);
      m.crit += A.crit; m.critDmg += A.critDmg;
      m.dr = Math.min(0.7, m.dr + A.dr);
      m.cdRed = Math.max(m.cdRed, A.cdRed);
    });

    const bs = {
      id: boss.id, boss, name: boss.name, element: boss.element,
      hp: boss.stats.hp, maxHp: boss.stats.hp, atk: boss.stats.atk, def: boss.stats.def, spd: boss.stats.spd,
      shield: 0, atkBuff: { v: 0, t: 0 }, burn: { dmg: 0, turns: 0 },
      enraged: false, turnIdx: 0, patterns: boss.patterns
    };

    return {
      bossId, boss, bs, members, A,
      round: 0, activeIdx: null, waiting: false, choiceResolve: null,
      auto: !!CR.state.settings.autoBattle,
      repeat: !!CR.state.settings.autoRepeat,
      speed: [1, 2, 4].includes(CR.state.settings.speed) ? CR.state.settings.speed : 1,
      cancelled: false, ended: false, outcome: null,
      log: [], feed: persistent.feed,
      session: persistent.session,
      timers: [], speechTimer: null,
      startedAt: Date.now()
    };
  }

  // ── DOM 템플릿 ───────────────────────────────────────────────
  function skillShort(sk) {
    if (sk.type === 'shield') return `아군 보호막 ${Math.round(sk.value * 100)}%`;
    if (sk.type === 'heal') return `2명 회복 ${Math.round(sk.mult * 100)}%`;
    if (sk.type === 'healAll') return `전체 회복 ${Math.round(sk.mult * 100)}% · 공격↑`;
    let s = `${sk.hits ? sk.hits + '연타 ' : ''}${Math.round(sk.mult * 100)}% 피해`;
    if (sk.burn) s += ' · 화상';
    if (sk.pierce) s += ' · 방어무시';
    if (sk.selfShield) s += ' · 보호막';
    return s;
  }

  function memberCardHTML(b, m) {
    const bossAvatarSrc = CR.getBoss(m.sid);
    const s = CR.getStarter(m.sid);
    const auraStyle = m.plateBoss ? `style="--aura:${m.plateBoss.avatar.c2};--aura2:${m.plateBoss.avatar.c1}"` : '';
    return `<div class="pm-card role-${m.role.toLowerCase()} ${m.plateBoss ? 'has-aura' : ''}" id="pm-${m.sid}" data-member="${m.sid}" ${auraStyle}>
      <div class="pm-top">
        <div class="pm-av" id="pm-av-${m.sid}">
          ${CR.avatar(bossAvatarSrc || { id: m.sid, name: m.name, avatar: { c1: '#a78bfa', c2: '#c4b5fd', bg1: '#151829', bg2: '#7c3aed', eye: '#7dd3fc', style: 'short', acc: 'none', emblem: 'star' } })}
          <span class="pm-el" style="--ec:${CR.elements[m.element].color}">${CR.elements[m.element].glyph}</span>
          <div class="float-layer" id="pm-float-${m.sid}"></div>
        </div>
        <div class="pm-info">
          <div class="pm-head">
            <span class="pm-name">${esc(m.name)}</span>
            <span class="role-chip role-${m.role.toLowerCase()}">${m.roleName}</span>
            <span class="pm-elem" style="color:${CR.elements[m.element].color}">${CR.elements[m.element].name}</span>
          </div>
          <div class="hpbar pm-hpbar">
            <div class="hpbar-fill" id="pm-hp-${m.sid}" style="width:100%"></div>
            <span class="hpbar-text" id="pm-hptext-${m.sid}"></span>
          </div>
          <div class="pm-status" id="pm-status-${m.sid}"></div>
        </div>
      </div>
      <div class="pm-skills" id="pm-skills-${m.sid}"></div>
    </div>`;
  }

  function battleHTML(b) {
    const boss = b.boss;
    const c1 = boss.avatar.c1, c2 = boss.avatar.c2;
    const tier = CR.tiers[String(boss.tier)];
    const el = CR.elements[boss.element];
    return `<div class="battle-screen tier-${boss.tier}" id="battle-screen" data-boss="${boss.id}">
      <div class="battle-topbar">
        <button class="btn ghost sm" data-act="retreat" title="전투 포기하고 후퇴">← 후퇴</button>
        <div class="battle-title">
          <span class="tier-badge t${boss.tier}" style="--tc:${tier.color}">T${boss.tier}</span>
          <strong>${esc(boss.name)}</strong>
          <span class="muted hide-sm">${esc(boss.title)}</span>
          <span class="battle-round">라운드 <b id="round-num">0</b></span>
        </div>
        <div class="battle-toggles">
          <div class="speed-group" role="group" aria-label="배속">
            <button data-act="speed" data-speed="1">1x</button>
            <button data-act="speed" data-speed="2">2x</button>
            <button data-act="speed" data-speed="4">4x</button>
          </div>
          <button class="toggle-btn" data-act="toggle-auto" title="자동 전투">자동 전투 <span class="tog-state">OFF</span></button>
          <button class="toggle-btn" data-act="toggle-repeat" title="보스 처치 후 자동으로 같은 보스를 반복 사냥">반복 사냥 <span class="tog-state">OFF</span></button>
        </div>
      </div>

      <div class="battle-rates">
        <span class="rate-pill plate">${CR.icon('gem')} 판떼기 <b>0.01%</b></span>
        <span class="rate-pill unique">${CR.icon('spark')} 고유 아이템 <b>0.1%</b></span>
        <span class="rate-pill fragment">${CR.icon('shard')} 조각 <b>1%</b></span>
        <span class="rate-pill basic">${CR.icon('check')} 확정: 치즈 ${CR.fmt(boss.rewards.cheese)} · 경험치 ${CR.fmt(boss.rewards.exp)} · 강화석 ${boss.rewards.stones}</span>
      </div>

      <div class="battle-main">
        <section class="battle-stage">
          <div class="boss-zone">
            <div class="boss-speech" id="boss-speech"></div>
            <div class="boss-avatar-wrap" style="--c1:${c1};--c2:${c2}">
              <div class="boss-aura"></div>
              <div class="boss-avatar" id="boss-avatar">${CR.avatar(boss)}</div>
              <div class="float-layer" id="boss-float"></div>
            </div>
            <div class="boss-info">
              <div class="boss-name-row">
                <span class="boss-name">${esc(boss.name)}</span>
                <span class="el-badge" style="--ec:${el.color}">${el.glyph} ${el.name}</span>
                <span class="boss-group">${esc(boss.group)}</span>
              </div>
              <div class="hpbar boss-hpbar">
                <div class="hpbar-fill" id="boss-hp-fill" style="width:100%"></div>
                <span class="hpbar-text" id="boss-hp-text"></span>
              </div>
              <div class="boss-status" id="boss-status"></div>
            </div>
            <div class="telegraph" id="telegraph"></div>
          </div>
          <div class="combat-log" id="combat-log" aria-live="polite"></div>
        </section>

        <aside class="battle-side">
          <div class="side-head">
            <h4>${CR.icon('spark')} 드랍 로그</h4>
            <span class="session-count" id="session-kills">처치 0</span>
          </div>
          <div class="session-chips" id="session-chips"></div>
          <div class="drop-feed" id="drop-feed"><div class="feed-empty">아직 드랍이 없어요.<br>보스를 처치하면 드랍이 기록됩니다.</div></div>
          <div class="side-note">희귀 드랍 시 자동 반복이 잠시 멈추고 축하 연출이 재생됩니다.</div>
        </aside>
      </div>

      <div class="turn-banner" id="turn-banner"></div>
      <div class="party-grid" id="party-grid">
        ${b.members.map(m => memberCardHTML(b, m)).join('')}
      </div>
      <div class="quick-result" id="quick-result"></div>
      <div class="battle-overlay" id="battle-overlay"></div>
    </div>`;
  }

  // ── UI 갱신 ─────────────────────────────────────────────────
  function aliveMembers(b) { return b.members.filter(m => m.alive); }
  function nowPattern(b) { return b.bs.patterns[b.bs.turnIdx % b.bs.patterns.length]; }

  function statusChipsHTML(b, m) {
    const out = [];
    if (m.shield > 0) out.push(`<span class="st chip-shield">🛡 보호막 ${CR.fmt(Math.round(m.shield))}</span>`);
    if (m.buffs.atkUp.t > 0) out.push(`<span class="st chip-buff">공격력 +${Math.round(m.buffs.atkUp.v * 100)}%</span>`);
    if (m.buffs.weaken.t > 0) out.push(`<span class="st chip-debuff">약화 -${Math.round(m.buffs.weaken.v * 100)}%</span>`);
    if (m.buffs.burn.t > 0) out.push(`<span class="st chip-burn">화상 ${m.buffs.burn.t}턴</span>`);
    if (m.itemBoss) out.push(`<span class="eq-mini item" title="고유 아이템: ${esc(m.itemBoss.item.name)}">${CR.icon('spark')} ${esc(m.itemBoss.name)}</span>`);
    if (m.plateBoss) out.push(`<span class="eq-mini plate" style="--pc:${m.plateBoss.avatar.c2}" title="판떼기: ${esc(m.plateBoss.plate.name)}">${CR.icon('gem')} ${esc(m.plateBoss.name)} 아우라</span>`);
    return out.join('');
  }

  function skillsHTML(b, m) {
    if (!m.alive) return `<div class="pm-down">쓰러짐 — 다음 라운드에 부활/회복 수단이 필요해요</div>`;
    const s = CR.getStarter(m.sid);
    const usable = b.waiting && !b.auto && b.activeIdx === m.idx && !b.ended;
    return s.skills.map(sk => {
      const cd = m.cds[sk.id] || 0;
      const ready = cd <= 0;
      const eff = CR.effectiveCooldown(sk, m.cdRed);
      const disabled = !usable || !ready;
      const cdLabel = cd > 0 ? `쿨 ${cd}턴` : (sk.cd > 0 ? `쿨 ${eff}턴` : '기본');
      return `<button class="skill-btn ${sk.id === 'basic' ? 'sk-basic' : 'sk-special'} ${ready ? '' : 'on-cd'} ${usable && ready ? 'ready' : ''}"
        data-act="skill" data-member="${m.sid}" data-skill="${sk.id}" ${disabled ? 'disabled' : ''}
        title="${esc(sk.desc)}">
        <span class="sk-name">${esc(sk.name)}</span>
        <span class="sk-short">${esc(skillShort(sk))}</span>
        <span class="sk-cd">${cdLabel}</span>
      </button>`;
    }).join('');
  }

  function renderLogAll(b) {
    const el = $('combat-log');
    if (!el) return;
    el.innerHTML = b.log.map(l => `<div class="log-line ${l.cls}">${l.html}</div>`).join('');
    el.scrollTop = el.scrollHeight;
  }
  function log(b, html, cls) {
    b.log.push({ html, cls: cls || '' });
    if (b.log.length > 90) b.log.shift();
    const el = $('combat-log');
    if (!el) return;
    el.insertAdjacentHTML('beforeend', `<div class="log-line ${cls || ''}">${html}</div>`);
    while (el.children.length > 90) el.removeChild(el.firstChild);
    el.scrollTop = el.scrollHeight;
  }

  function renderFeed(b) {
    const feed = $('drop-feed');
    if (!feed) return;
    const chips = $('session-chips');
    if (chips) {
      chips.innerHTML = `<span class="sc-chip frag">조각 <b>${b.session.fragments}</b></span>
        <span class="sc-chip uniq">아이템 <b>${b.session.uniques}</b></span>
        <span class="sc-chip plate">판떼기 <b>${b.session.plates}</b></span>`;
    }
    const sk = $('session-kills');
    if (sk) sk.textContent = `처치 ${CR.fmt(b.session.kills)}`;
    if (!b.feed.length) {
      feed.innerHTML = `<div class="feed-empty">아직 드랍이 없어요.<br>보스를 처치하면 드랍이 기록됩니다.</div>`;
      return;
    }
    feed.innerHTML = b.feed.slice(0, 24).map(f => {
      const bd = CR.getBoss(f.bossId);
      const ico = f.type === 'plate' ? CR.icon('gem') : f.type === 'unique' ? CR.icon('spark') : CR.icon('shard');
      const typeName = f.type === 'plate' ? '판떼기' : f.type === 'unique' ? '고유 아이템' : '조각';
      return `<div class="feed-item ${f.type} ${f.fresh ? 'fresh' : ''}">
        <span class="fi-ico">${ico}</span>
        <span class="fi-main"><b>${esc(f.name)}</b><small>${esc(bd ? bd.name : '')} · ${typeName}${f.crafted ? ' · 제작' : ''}</small></span>
        <span class="fi-rate">${f.type === 'plate' ? '0.01%' : f.type === 'unique' ? '0.1%' : '1%'}</span>
      </div>`;
    }).join('');
  }

  function updateUI(b) {
    const root = $('battle-screen');
    if (!root) return;
    const bs = b.bs;
    const hpPct = Math.max(0, Math.min(100, (bs.hp / bs.maxHp) * 100));
    const bf = $('boss-hp-fill'); if (bf) bf.style.width = hpPct + '%';
    const bt = $('boss-hp-text'); if (bt) bt.textContent = `${CR.fmt(Math.ceil(bs.hp))} / ${CR.fmt(bs.maxHp)} (${Math.ceil(hpPct)}%)`;
    const ba = $('boss-avatar');
    if (ba) ba.classList.toggle('enraged', bs.enraged);
    const rn = $('round-num'); if (rn) rn.textContent = b.round;
    // boss status
    const bstat = $('boss-status');
    if (bstat) {
      const chips = [];
      if (bs.shield > 0) chips.push(`<span class="st chip-shield">보호막 ${CR.fmt(Math.round(bs.shield))}</span>`);
      if (bs.atkBuff.t > 0) chips.push(`<span class="st chip-buff">공격력 +${Math.round(bs.atkBuff.v * 100)}% (${bs.atkBuff.t}턴)</span>`);
      if (bs.burn.turns > 0) chips.push(`<span class="st chip-burn">화상 ${CR.fmt(bs.burn.dmg)} × ${bs.burn.turns}턴</span>`);
      if (bs.enraged) chips.push(`<span class="st chip-enrage">격노! 공격력 +30%</span>`);
      bstat.innerHTML = chips.join('') || '<span class="muted">상태 정상</span>';
    }
    const tele = $('telegraph');
    if (tele) {
      if (b.ended) {
        tele.innerHTML = b.outcome === 'win' ? `<b class="t-win">보스 격파!</b>` : `<b class="t-lose">전투 종료</b>`;
      } else {
        const p = nowPattern(b);
        tele.innerHTML = `<span class="t-label">다음 패턴</span> <b class="t-name">${esc(p.name)}</b> <span class="t-desc">${esc(p.desc)}</span>`;
      }
    }
    // members
    b.members.forEach(m => {
      const card = $(`pm-${m.sid}`);
      if (!card) return;
      card.classList.toggle('active', b.activeIdx === m.idx && !b.ended);
      card.classList.toggle('dead', !m.alive);
      const fill = $(`pm-hp-${m.sid}`);
      if (fill) fill.style.width = `${Math.max(0, Math.min(100, (m.hp / m.maxHp) * 100))}%`;
      const hpt = $(`pm-hptext-${m.sid}`);
      if (hpt) hpt.textContent = `${CR.fmt(Math.max(0, Math.round(m.hp)))} / ${CR.fmt(m.maxHp)}` + (m.shield > 0 ? ` (+${CR.fmt(Math.round(m.shield))})` : '');
      const stEl = $(`pm-status-${m.sid}`);
      if (stEl) stEl.innerHTML = statusChipsHTML(b, m);
      const skEl = $(`pm-skills-${m.sid}`);
      if (skEl) skEl.innerHTML = skillsHTML(b, m);
    });
    // toggles
    root.querySelectorAll('[data-act="speed"]').forEach(btn => btn.classList.toggle('active', +btn.dataset.speed === b.speed));
    const ta = root.querySelector('[data-act="toggle-auto"]');
    if (ta) { ta.classList.toggle('on', b.auto); ta.querySelector('.tog-state').textContent = b.auto ? 'ON' : 'OFF'; }
    const tr = root.querySelector('[data-act="toggle-repeat"]');
    if (tr) { tr.classList.toggle('on', b.repeat); tr.querySelector('.tog-state').textContent = b.repeat ? 'ON' : 'OFF'; }
    // turn banner
    const tb = $('turn-banner');
    if (tb) {
      if (b.ended) tb.innerHTML = '';
      else if (b.waiting && !b.auto && b.activeIdx != null) {
        const m = b.members[b.activeIdx];
        tb.innerHTML = `<span class="tb-name">${esc(m.name)}</span> 차례 — 스킬을 선택하세요 <span class="muted hide-sm">(쿨타임이 지나면 다시 사용 가능)</span>`;
        tb.classList.add('show');
      } else if (b.auto || b.waiting) {
        tb.innerHTML = `<span class="tb-auto">자동 전투 중…</span>` + (b.repeat ? ' <span class="tb-repeat">반복 사냥 ON</span>' : '');
        tb.classList.add('show');
      } else {
        tb.classList.remove('show');
      }
    }
  }

  // ── 플로팅 숫자/연출 ─────────────────────────────────────────
  function floatNum(b, target, text, cls) {
    const layer = target === 'boss' ? $('boss-float') : $(`pm-float-${target}`);
    if (!layer) return;
    const span = document.createElement('span');
    span.className = 'float-num ' + (cls || '');
    span.textContent = text;
    span.style.left = (26 + Math.random() * 44) + '%';
    span.style.top = (28 + Math.random() * 34) + '%';
    layer.appendChild(span);
    setTimeout(() => span.remove(), 900);
  }
  function shake(el) {
    if (!el) return;
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
  }
  function setSpeech(b, text, hold) {
    const el = $('boss-speech');
    if (!el) return;
    if (!text) { el.classList.remove('show'); return; }
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(b.speechTimer);
    if (hold !== false) b.speechTimer = setTimeout(() => el.classList.remove('show'), 2200 / b.speed + 500);
  }

  // ── 전투 규칙 ────────────────────────────────────────────────
  function healMember(m, amt) {
    if (!m.alive) return;
    m.hp = Math.min(m.maxHp, m.hp + Math.max(0, Math.round(amt)));
  }
  function triggerEnrage(b) {
    const bs = b.bs;
    if (bs.enraged) return;
    bs.enraged = true;
    log(b, `<span class="log-enrage">격노!</span> ${esc(bs.name)}의 공격력이 30% 상승했다!`, 'enrage log-boss');
    setSpeech(b, '…아직 끝나지 않았어! 격노한다!');
    CR.sfx.bossHit();
  }
  function damageBoss(b, dmg) {
    const bs = b.bs;
    dmg = Math.round(dmg);
    if (bs.shield > 0) {
      const ab = Math.min(bs.shield, dmg);
      bs.shield -= ab; dmg -= ab;
    }
    const before = bs.hp;
    bs.hp = Math.max(0, bs.hp - dmg);
    const dealt = before - bs.hp;
    if (bs.hp > 0 && !bs.enraged && bs.hp < bs.maxHp * 0.35) triggerEnrage(b);
    return dealt;
  }
  function handleDeath(b, m) {
    if (m.hp > 0 || !m.alive) return;
    if (m.revive) {
      m.revive = false;
      m.hp = Math.round(m.maxHp * 0.4);
      log(b, `<span class="tag-revive">부활!</span> ${esc(m.name)}이(가) 판떼기 아우라로 부활했다! (HP ${CR.fmt(m.hp)})`, 'buff');
      floatNum(b, m.sid, '부활!', 'revive');
      CR.sfx.heal();
      return;
    }
    m.alive = false; m.hp = 0; m.shield = 0;
    log(b, `<span class="log-down">${esc(m.name)}이(가) 쓰러졌다…</span>`, 'down');
  }
  function damageMember(b, m, raw) {
    if (!m.alive) return 0;
    let d = Math.max(1, Math.round(raw));
    if (m.shield > 0) {
      const ab = Math.min(m.shield, d);
      m.shield -= ab; d -= ab;
    }
    if (d > 0) {
      m.hp -= d;
      floatNum(b, m.sid, '-' + CR.fmt(d), 'bossdmg');
      shake($('pm-av-' + m.sid));
    }
    if (m.hp <= 0) handleDeath(b, m);
    return d;
  }

  function hitBoss(b, m, skill, multScale) {
    const bs = b.bs;
    const scale = multScale || 1;
    const bossDef = bs.def * (1 - (skill.pierce || 0));
    const mit = 150 / (150 + bossDef);
    const em = CR.elementMultiplier(m.element, bs.element);
    const wk = m.buffs.weaken.t > 0 ? m.buffs.weaken.v : 0;
    let dmg = m.atkEff * (1 + m.buffs.atkUp.v) * (1 - wk) * skill.mult * scale * mit * em;
    dmg *= (1 + m.dmgUp + b.A.dmgUp);
    if (skill.cd >= 3) dmg *= (1 + m.ultUp);
    const crit = CR.rng() < m.crit;
    if (crit) dmg *= m.critDmg;
    dmg = Math.max(1, Math.round(dmg));
    const dealt = damageBoss(b, dmg);
    floatNum(b, 'boss', dmg + (crit ? '!' : ''), crit ? 'crit' : (em > 1 ? 'dmg elem-up' : em < 1 ? 'dmg elem-down' : 'dmg'));
    CR.sfx[crit ? 'crit' : 'hit']();
    shake($('boss-avatar'));
    return { dealt, crit, dmg, em };
  }

  async function executeMemberSkill(b, m, skill) {
    const el = CR.elements[m.element];
    const nameHtml = `<b style="color:${el.color}">${esc(m.name)}</b>`;
    if (skill.type === 'shield') {
      CR.sfx.shield();
      const amount = Math.round(m.maxHp * skill.value);
      aliveMembers(b).forEach(a => { a.shield += amount; floatNum(b, a.sid, '+' + amount, 'shield'); });
      log(b, `${nameHtml}의 <em>${esc(skill.name)}</em>! 아군 전체에 보호막 +${CR.fmt(amount)}`, 'skill ally');
      updateUI(b);
      await delay(b, 190);
      return;
    }
    if (skill.type === 'heal' || skill.type === 'healAll') {
      CR.sfx.heal();
      const healAmt = Math.round(m.atkEff * (1 + m.buffs.atkUp.v) * skill.mult);
      if (skill.type === 'heal') {
        const targets = aliveMembers(b).slice().sort((a, c) => a.hp / a.maxHp - c.hp / c.maxHp).slice(0, skill.targets);
        targets.forEach(t => { healMember(t, healAmt); floatNum(b, t.sid, '+' + healAmt, 'heal'); });
        log(b, `${nameHtml}의 <em>${esc(skill.name)}</em>! ${targets.map(t => esc(t.name)).join(' · ')} 회복 +${CR.fmt(healAmt)}`, 'skill ally');
      } else {
        aliveMembers(b).forEach(t => {
          healMember(t, healAmt); floatNum(b, t.sid, '+' + healAmt, 'heal');
          t.buffs.atkUp = { v: skill.atkUp, t: skill.turns };
        });
        log(b, `${nameHtml}의 <em>${esc(skill.name)}</em>! 아군 전체 회복 +${CR.fmt(healAmt)} · 공격력 +${Math.round(skill.atkUp * 100)}%`, 'skill ally');
      }
      updateUI(b);
      await delay(b, 210);
      return;
    }
    // 공격 스킬
    CR.sfx.skill();
    const hits = skill.hits || 1;
    let totalDealt = 0, anyCrit = false;
    for (let h = 0; h < hits; h++) {
      if (b.bs.hp <= 0) break;
      const r = hitBoss(b, m, skill, 1);
      totalDealt += r.dealt;
      anyCrit = anyCrit || r.crit;
      if (hits > 1) await delay(b, 120);
    }
    // 판떼기 아우라: 기본 공격 2연타
    if (skill.cd === 0 && b.A.double > 0 && b.bs.hp > 0 && CR.rng() < b.A.double) {
      const r2 = hitBoss(b, m, skill, 0.8);
      totalDealt += r2.dealt; anyCrit = anyCrit || r2.crit;
      log(b, `<span class="tag-double">아우라 2연타!</span> ${nameHtml} 추가 타격 -${CR.fmt(r2.dealt)}`, 'skill dmg');
    }
    if (m.lifesteal > 0 && totalDealt > 0 && m.alive) {
      const heal = Math.round(totalDealt * m.lifesteal);
      healMember(m, heal);
      floatNum(b, m.sid, '+' + heal, 'heal');
    }
    const burnPct = (m.fxBurn || 0) + (skill.burn || 0);
    if (burnPct > 0 && b.bs.hp > 0) {
      b.bs.burn.dmg = Math.max(b.bs.burn.dmg, Math.round(m.atkEff * burnPct));
      b.bs.burn.turns = Math.max(b.bs.burn.turns, skill.burnTurns || 2);
    }
    if (skill.selfShield) {
      const sh = Math.round(m.maxHp * skill.selfShield);
      m.shield += sh;
      floatNum(b, m.sid, '+' + sh, 'shield');
    }
    const critTxt = anyCrit ? ' <span class="tag-crit">치명타!</span>' : '';
    const hitTxt = hits > 1 ? ` ${hits}연타` : '';
    log(b, `${nameHtml}의 <em>${esc(skill.name)}</em>${hitTxt}!${critTxt} 피해 -${CR.fmt(totalDealt)}`, 'skill dmg');
    updateUI(b);
    await delay(b, 190);
  }

  async function bossTurn(b) {
    const bs = b.bs;
    const pat = bs.patterns[bs.turnIdx % bs.patterns.length];
    b.activeIdx = null;
    setSpeech(b, pat.name + '!');
    log(b, `<span class="log-boss">${esc(bs.name)}</span>의 <em class="boss-move">${esc(pat.name)}</em>! <span class="muted">${esc(pat.desc)}</span>`, 'boss');
    updateUI(b);
    await delay(b, 250);
    if (b.cancelled || b.ended) return;
    const atk = bs.atk * (1 + bs.atkBuff.v) * (bs.enraged ? 1.3 : 1);
    const alive = aliveMembers(b);
    const hitOne = (m, mult) => {
      if (!m || !m.alive) return 0;
      const mit = 150 / (150 + m.def);
      const raw = atk * mult * mit * (1 - Math.min(0.65, m.dr));
      return damageMember(b, m, raw);
    };
    CR.sfx.bossHit();
    if (pat.type === 'aoe') {
      alive.slice().forEach(m => hitOne(m, pat.mult));
    } else if (pat.type === 'heavy') {
      const t = alive.slice().sort((a, c) => (c.atkEff * (1 + c.buffs.atkUp.v)) - (a.atkEff * (1 + a.buffs.atkUp.v)))[0];
      if (t) { hitOne(t, pat.mult); log(b, `→ ${esc(t.name)}에게 집중 공격!`, 'boss-sub'); }
    } else if (pat.type === 'drain') {
      const t = alive.slice().sort((a, c) => (c.atkEff * (1 + c.buffs.atkUp.v)) - (a.atkEff * (1 + a.buffs.atkUp.v)))[0];
      if (t) {
        const dealt = hitOne(t, pat.mult);
        const heal = Math.round(dealt * (pat.heal || 0.6));
        bs.hp = Math.min(bs.maxHp, bs.hp + heal);
        floatNum(b, 'boss', '+' + heal, 'heal');
        log(b, `→ ${esc(t.name)}의 생기를 흡수해 보스 HP +${CR.fmt(heal)}`, 'boss-sub');
      }
    } else if (pat.type === 'double') {
      for (let k = 0; k < (pat.hits || 2); k++) {
        const al = aliveMembers(b);
        if (!al.length) break;
        hitOne(al[Math.floor(CR.rng() * al.length)], pat.mult);
        if (k < (pat.hits || 2) - 1) await delay(b, 130);
      }
    } else if (pat.type === 'buff') {
      bs.atkBuff = { v: pat.value, t: pat.turns };
      floatNum(b, 'boss', '공격력 UP', 'buff');
      log(b, `→ 보스 공격력 +${Math.round(pat.value * 100)}% (${pat.turns}턴)`, 'boss-sub');
    } else if (pat.type === 'shield') {
      const sh = Math.round(bs.maxHp * pat.value);
      bs.shield += sh;
      floatNum(b, 'boss', '+' + sh, 'shield');
      log(b, `→ 보스 보호막 +${CR.fmt(sh)}`, 'boss-sub');
    } else if (pat.type === 'heal') {
      const heal = Math.min(bs.maxHp - bs.hp, Math.round(bs.maxHp * pat.value));
      bs.hp += heal;
      floatNum(b, 'boss', '+' + heal, 'heal');
      log(b, `→ 보스 HP +${CR.fmt(heal)} 회복`, 'boss-sub');
    } else if (pat.type === 'weaken') {
      alive.forEach(m => { m.buffs.weaken = { v: pat.value, t: pat.turns }; });
      log(b, `→ 아군 전체 약화 -${Math.round(pat.value * 100)}% (${pat.turns}턴)`, 'boss-sub');
    } else if (pat.type === 'burnAll') {
      alive.forEach(m => { m.buffs.burn = { v: pat.value, t: pat.turns }; });
      log(b, `→ 아군 전체 화상 (매 턴 최대HP의 ${(pat.value * 100).toFixed(1)}%, ${pat.turns}턴)`, 'boss-sub');
    }
    bs.turnIdx++;
    updateUI(b);
    await delay(b, 200);
  }

  async function roundStart(b) {
    b.round++;
    const bs = b.bs;
    b.members.forEach(m => {
      Object.keys(m.cds).forEach(k => { if (m.cds[k] > 0) m.cds[k]--; });
      ['atkUp', 'weaken'].forEach(k => {
        const bf = m.buffs[k];
        if (bf.t > 0) { bf.t--; if (bf.t === 0) bf.v = 0; }
      });
    });
    // 도트: 아군 화상
    b.members.forEach(m => {
      if (m.alive && m.buffs.burn.t > 0) {
        const dmg = Math.max(1, Math.round(m.maxHp * m.buffs.burn.v * (1 - Math.min(0.5, m.dr))));
        m.hp -= dmg;
        floatNum(b, m.sid, '-' + CR.fmt(dmg), 'burn');
        if (m.hp <= 0) handleDeath(b, m);
        m.buffs.burn.t--;
      }
    });
    // 보스 버프 틱
    if (bs.atkBuff.t > 0) { bs.atkBuff.t--; if (bs.atkBuff.t === 0) bs.atkBuff.v = 0; }
    // 보스 화상 (스킬 화상 + 판떼기 아우라 화상)
    if (bs.burn.turns > 0 && bs.hp > 0) {
      const dmg = bs.burn.dmg;
      damageBoss(b, dmg);
      floatNum(b, 'boss', '-' + CR.fmt(dmg), 'burn');
      bs.burn.turns--;
      if (bs.burn.turns === 0) bs.burn.dmg = 0;
    }
    for (const ab of b.A.burn) {
      if (bs.hp <= 0) break;
      const dmg = Math.max(1, Math.round(ab.owner.atkEff * ab.v));
      damageBoss(b, dmg);
      floatNum(b, 'boss', '-' + CR.fmt(dmg), 'aura');
    }
    // 아군 회복 패시브/아이템
    b.members.forEach(m => {
      if (m.roundHeal > 0) {
        const alive = aliveMembers(b);
        if (alive.length) {
          const t = alive.slice().sort((a, c) => a.hp / a.maxHp - c.hp / c.maxHp)[0];
          const amt = Math.round(t.maxHp * m.roundHeal);
          healMember(t, amt);
          floatNum(b, t.sid, '+' + amt, 'heal');
        }
      }
      if (m.healRound > 0) {
        const amt = Math.round(m.maxHp * m.healRound);
        aliveMembers(b).forEach(a => { healMember(a, amt); floatNum(b, a.sid, '+' + amt, 'heal'); });
      }
    });
    // 판떼기 아우라 회복/보호막
    for (const h of b.A.heal) {
      const amt = Math.round(h.owner.maxHp * h.v);
      aliveMembers(b).forEach(a => { healMember(a, amt); floatNum(b, a.sid, '+' + amt, 'heal'); });
    }
    for (const sh of b.A.shield) {
      const amt = Math.round(sh.owner.maxHp * sh.v);
      aliveMembers(b).forEach(a => { a.shield += amt; floatNum(b, a.sid, '+' + amt, 'shield'); });
    }
    const p = nowPattern(b);
    log(b, `<span class="log-round">— ${b.round}라운드 —</span> 다음 패턴: <b>${esc(p.name)}</b>`, 'round');
    updateUI(b);
    await delay(b, 110);
  }

  // ── AI 스킬 선택 ─────────────────────────────────────────────
  function aiPick(b, m) {
    const s = CR.getStarter(m.sid);
    const sk = {};
    s.skills.forEach(x => { sk[x.id] = x; });
    const ready = id => (m.cds[id] || 0) <= 0;
    if (s.role === 'SUPPORT') {
      const alive = aliveMembers(b);
      const low = alive.filter(a => a.hp / a.maxHp < 0.62);
      const anyLow = alive.some(a => a.hp / a.maxHp < 0.45);
      if (anyLow && ready('s1')) return sk.s1;
      if (ready('s2') && (low.length >= 2 || !ready('s1'))) return sk.s2;
      if (ready('s1') && low.length) return sk.s1;
      return sk.basic;
    }
    if (s.role === 'TANK') {
      const pat = nowPattern(b);
      if (ready('s1') && (pat.type === 'aoe' || pat.type === 'double' || pat.type === 'burnAll')) return sk.s1;
      if (ready('s2')) return sk.s2;
      if (ready('s1') && b.round % 3 === 0) return sk.s1;
      return sk.basic;
    }
    if (ready('s2')) return sk.s2;
    if (ready('s1')) return sk.s1;
    return sk.basic;
  }

  // ── 플레이어 선택 대기 ───────────────────────────────────────
  function waitForChoice(b, m) {
    return new Promise(resolve => {
      b.choiceResolve = (skillId) => {
        if (!b.choiceResolve) return;
        b.choiceResolve = null;
        b.waiting = false;
        resolve(skillId);
      };
      b.waiting = true;
      updateUI(b);
      // 모바일: 현재 차례인 파티원 카드가 화면 밖이면 부드럽게 스크롤해 스킬 버튼을 보여준다
      try {
        const card = document.getElementById('pm-' + m.sid);
        if (card) {
          const r = card.getBoundingClientRect();
          if (r.bottom > window.innerHeight - 8 || r.top < 0) {
            card.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }
      } catch (e) {}
    });
  }

  async function memberTurn(b, m) {
    b.activeIdx = m.idx;
    updateUI(b);
    let skillId;
    if (b.auto) {
      await delay(b, 220);
      if (b.cancelled || b.ended) return;
      if (!m.alive) { b.activeIdx = null; return; }
      skillId = aiPick(b, m).id;
    } else {
      skillId = await waitForChoice(b, m);
      if (b.cancelled || b.ended) return;
    }
    if (!skillId) { b.activeIdx = null; updateUI(b); return; }
    const s = CR.getStarter(m.sid);
    const skill = s.skills.find(k => k.id === skillId) || s.skills[0];
    await executeMemberSkill(b, m, skill);
    m.cds[skill.id] = CR.effectiveCooldown(skill, m.cdRed);
    b.activeIdx = null;
    updateUI(b);
  }

  // ── 메인 루프 ────────────────────────────────────────────────
  async function setupBattleStart(b) {
    // 전투 시작 보호막 (패시브 + 아이템 fx startShield)
    const alive = b.members;
    b.members.forEach(m => {
      if (m.startShield > 0) {
        const amt = Math.round(m.maxHp * m.startShield);
        alive.forEach(a => a.shield += amt);
      }
    });
    log(b, `<span class="log-intro">레이드 시작!</span> ${esc(b.boss.name)} — “${esc(b.boss.lines.intro)}”`, 'intro');
    setSpeech(b, b.boss.lines.intro);
    updateUI(b);
    await delay(b, 350);
  }

  async function runBattle(b) {
    try {
      await setupBattleStart(b);
      if (b.cancelled) return;
      while (!b.cancelled && !b.ended) {
        await roundStart(b);
        if (b.cancelled || b.ended) return;
        if (b.bs.hp <= 0) { await winBattle(b); return; }
        if (!aliveMembers(b).length) { await loseBattle(b); return; }
        const order = aliveMembers(b).slice().sort((a, c) => c.spdEff - a.spdEff);
        for (const m of order) {
          if (b.cancelled || b.ended) return;
          if (!m.alive) continue;
          if (b.bs.hp <= 0) break;
          await memberTurn(b, m);
          if (b.cancelled || b.ended) return;
          if (b.bs.hp <= 0) { await winBattle(b); return; }
        }
        if (b.cancelled || b.ended) return;
        await bossTurn(b);
        if (b.cancelled || b.ended) return;
        if (!aliveMembers(b).length) { await loseBattle(b); return; }
      }
    } catch (err) {
      console.error('battle loop error', err);
    }
  }

  // ── 승리/패배/드랍 연출 ──────────────────────────────────────
  function addFeedEntry(b, e, fresh) {
    b.feed.unshift({
      bossId: e.bossId || b.bossId, type: e.type, name: e.name, crafted: !!e.crafted, fresh: !!fresh
    });
    if (b.feed.length > 30) b.feed.length = 30;
  }

  function showQuickResult(b, result) {
    const el = $('quick-result');
    if (!el) return;
    const r = result.rewards;
    const dropTxt = result.entries.length
      ? result.entries.map(e => `<span class="qr-drop ${e.type}">${e.type === 'plate' ? '판떼기' : e.type === 'unique' ? '고유 아이템' : '조각'} ${esc(e.name)}</span>`).join('')
      : `<span class="muted">드랍 없음</span>`;
    el.innerHTML = `<div class="qr-title">승리! <span>${esc(result.boss.name)}</span></div>
      <div class="qr-rewards"><span>치즈 +${CR.fmt(r.cheese)}</span><span>강화석 +${r.stones}</span><span>경험치 +${CR.fmt(r.exp)}</span></div>
      <div class="qr-drops">${dropTxt}</div>`;
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), Math.max(400, Math.round(900 / b.speed)));
  }

  function celebrationHTML(kind, boss, opts) {
    opts = opts || {};
    const data = kind === 'plate' ? boss.plate : boss.item;
    const stt = data.stats;
    const rate = kind === 'plate' ? '0.01%' : '0.1%';
    const kicker = opts.crafted ? (kind === 'plate' ? '조각 천장 달성! 판떼기 제작 완성!' : '조각 천장 달성! 고유 아이템 제작 완성!')
      : (kind === 'plate' ? '0.01% 전설 강림!' : '0.1% 고유 아이템 획득!');
    const titleWord = kind === 'plate' ? '판떼기' : '고유 아이템';
    const particles = Array.from({ length: 18 }, (_, i) => `<i style="--i:${i};--x:${(i * 37) % 100}%;--d:${(i % 6) * 0.18}s"></i>`).join('');
    return `<div class="celebrate ${kind}">
      <div class="celeb-rays"></div>
      <div class="celeb-particles">${particles}</div>
      <div class="celeb-inner">
        <div class="celeb-kicker">${CR.icon(kind === 'plate' ? 'gem' : 'spark')} ${kicker}</div>
        <div class="celeb-rate">드랍 확률 ${rate} · ${titleWord}</div>
        <div class="celeb-avatar" style="--c1:${boss.avatar.c1};--c2:${boss.avatar.c2}">
          <div class="celeb-avatar-ring"></div>
          ${CR.avatar(boss)}
        </div>
        <div class="celeb-boss">${esc(boss.name)} <span class="tier-badge t${boss.tier}">T${boss.tier}</span></div>
        <div class="celeb-name">${esc(data.name)}</div>
        <div class="celeb-effect">${CR.icon(data.fx.type)} ${esc(data.fx.desc)}</div>
        <div class="celeb-stats">
          <span>HP +${stt.hpP}%</span><span>ATK +${stt.atkP}%</span><span>DEF +${stt.defP}%</span><span>SPD +${stt.spd}</span>
        </div>
        <div class="celeb-note">${kind === 'plate'
          ? '도감에 등록되었습니다! 파티·장비에서 장착하면 막강한 스탯과 보스 아우라가 발동합니다.'
          : '도감에 등록되었습니다! 파티·장비에서 파티원에게 장착해 스탯을 크게 올리세요.'}</div>
        <div class="celeb-actions">${opts.actions || ''}</div>
      </div>
    </div>`;
  }
  CR.celebrationHTML = celebrationHTML;

  function showCelebration(b, result, kind) {
    return new Promise(resolve => {
      const boss = result.boss;
      const isRepeat = b.repeat;
      const actions = isRepeat
        ? `<button class="btn primary big" data-celeb="continue">${CR.icon('bolt')} 계속 사냥하기</button>
           <button class="btn ghost" data-celeb="stop">여기서 멈추고 결과 보기</button>`
        : `<button class="btn primary big" data-celeb="ok">확인${kind === 'plate' ? ' — 전설 판떼기 획득!' : ' — 아이템 획득!'}</button>`;
      const html = celebrationHTML(kind, boss, { actions });
      CR.App.openModal(html, { closable: false, className: 'modal-celebrate' });
      if (kind === 'plate') CR.sfx.plate(); else CR.sfx.rare();
      document.querySelectorAll('[data-celeb]').forEach(btn => {
        btn.addEventListener('click', () => {
          CR.sfx.click();
          const act = btn.dataset.celeb;
          CR.App.closeModal();
          resolve(act);
        });
      });
    });
  }

  function dropRowHTML(boss, kind, result, state) {
    const rate = kind === 'plate' ? '0.01%' : kind === 'unique' ? '0.1%' : '1%';
    const got = result.drops[kind];
    const count = kind === 'plate' ? (state.plates[boss.id] || 0) : kind === 'unique' ? (state.uniques[boss.id] || 0) : (state.fragments[boss.id] || 0);
    const data = kind === 'plate' ? boss.plate : kind === 'unique' ? boss.item : { name: `${boss.name}의 아이템 조각` };
    const name = kind === 'fragment' ? `${boss.name}의 조각` : data.name;
    const sub = kind === 'fragment'
      ? `보유 ${count}개 / 판떼기 제작 ${CR.CRAFT_COST.plate}개 · 고유 아이템 제작 ${CR.CRAFT_COST.unique}개`
      : `${data.fx.desc}`;
    return `<div class="drop-row ${kind} ${got ? 'got' : 'miss'}">
      <span class="dr-rate">${rate}</span>
      <span class="dr-kind">${kind === 'plate' ? '판떼기' : kind === 'unique' ? '고유 아이템' : '조각'}</span>
      <span class="dr-main"><b>${got ? (kind === 'fragment' ? `획득! ${esc(name)}` : esc(name)) : `미획득 — ${esc(name)}`}</b><small>${esc(sub)}</small></span>
      <span class="dr-mark">${got ? '획득!' : '—'}</span>
    </div>`;
  }

  function resultModalHTML(b, result, afterCraftState) {
    const boss = result.boss;
    const state = CR.state;
    const r = result.rewards;
    const lv = result.levelUps.length
      ? `<div class="result-levelups">${result.levelUps.map(l => `<span class="lvup">${CR.icon('bolt')} ${esc(l.name)} <b>Lv.${l.from} → Lv.${l.to}</b></span>`).join('')}</div>`
      : '';
    const rare = result.drops.plate || result.drops.unique;
    return `<div class="result-card win ${rare ? 'rare' : ''}">
      <div class="result-head">
        <div class="result-kicker">${CR.icon('check')} 레이드 승리!</div>
        <h2>${esc(boss.name)} 격파</h2>
        <div class="result-sub">${esc(boss.title)} · T${boss.tier} · 처치 ${CR.fmt(state.kills[boss.id] || 0)}회</div>
      </div>
      <div class="result-rewards">
        <div class="rw"><span>치즈</span><b>+${CR.fmt(r.cheese)}</b></div>
        <div class="rw"><span>경험치</span><b>+${CR.fmt(r.exp)}</b></div>
        <div class="rw"><span>강화석</span><b>+${r.stones}</b></div>
      </div>
      ${lv}
      <div class="drop-table">
        <div class="drop-table-head">드랍 결과 <span class="muted">판떼기 0.01% · 고유 아이템 0.1% · 조각 1%</span></div>
        ${dropRowHTML(boss, 'plate', result, state)}
        ${dropRowHTML(boss, 'unique', result, state)}
        ${dropRowHTML(boss, 'fragment', result, state)}
      </div>
      <div class="result-actions">
        <button class="btn primary" data-res="retry">${CR.icon('bolt')} 같은 보스 다시 도전</button>
        <button class="btn ghost" data-res="party">파티 강화</button>
        <button class="btn ghost" data-res="lobby">로비로</button>
      </div>
    </div>`;
  }

  function showResultModal(b, result) {
    CR.App.openModal(resultModalHTML(b, result), { closable: false, className: 'modal-result' });
    document.querySelectorAll('[data-res]').forEach(btn => {
      btn.addEventListener('click', () => {
        CR.sfx.click();
        const act = btn.dataset.res;
        CR.App.closeModal();
        if (act === 'retry') restartBattle(b.bossId);
        else if (act === 'party') { closeBattle(b, true); CR.App.show('party'); }
        else { closeBattle(b, true); CR.App.show('lobby'); }
      });
    });
    CR.sfx[result.levelUps.length ? 'levelup' : 'click']();
  }

  function defeatModalHTML(b) {
    const boss = b.boss;
    return `<div class="result-card lose">
      <div class="result-head">
        <div class="result-kicker lose">레이드 실패…</div>
        <h2>${esc(boss.name)}에게 패배</h2>
        <div class="result-sub">${esc(boss.title)} · T${boss.tier} · 도달 라운드 ${b.round}</div>
      </div>
      <div class="lose-tip">
        ${CR.icon('bolt')} <b>파티 강화</b>로 레벨·강화를 올리거나, <b>파티·장비</b>에서 고유 아이템·판떼기를 장착해 보세요.<br>
        <span class="muted">원소 상성(별빛→령혼→홍염→서리→음파→별빛)도 확인해 보세요!</span>
      </div>
      <div class="result-actions">
        <button class="btn primary" data-res="retry">다시 도전</button>
        <button class="btn ghost" data-res="party">파티 강화</button>
        <button class="btn ghost" data-res="lobby">로비로</button>
      </div>
    </div>`;
  }

  async function winBattle(b) {
    if (b.ended) return;
    b.ended = true; b.outcome = 'win'; b.activeIdx = null; b.waiting = false;
    const boss = b.boss;
    setSpeech(b, boss.lines.defeat);
    const av = $('boss-avatar');
    if (av) { av.classList.add('defeated'); shake(av); }
    log(b, `<span class="log-win">레이드 승리!</span> ${esc(boss.name)}을(를) 쓰러뜨렸다!`, 'win');
    CR.sfx.victory();
    const result = CR.completeRaid(b.bossId, true);
    b.session.kills++;
    if (result.drops.fragment) b.session.fragments++;
    if (result.drops.unique) b.session.uniques++;
    if (result.drops.plate) b.session.plates++;
    result.entries.forEach(e => addFeedEntry(b, e, true));
    renderFeed(b);
    updateUI(b);
    if (result.drops.fragment && !result.drops.unique && !result.drops.plate) {
      CR.sfx.fragment();
    }
    await delay(b, 280);
    if (b.cancelled) return;
    const rarePlate = result.drops.plate;
    const rareUnique = result.drops.unique;
    if (rarePlate || rareUnique) {
      const action = await showCelebration(b, result, rarePlate ? 'plate' : 'unique');
      if (b.cancelled) return;
      if (action === 'continue') { restartBattle(b.bossId); return; }
      if (action === 'stop') {
        b.repeat = false;
        CR.state.settings.autoRepeat = false;
        CR.saveState();
      }
    } else if (b.repeat) {
      showQuickResult(b, result);
      await delay(b, 900);
      if (b.cancelled) return;
      if (b.repeat) { restartBattle(b.bossId); return; }
    }
    if (!b.cancelled) showResultModal(b, result);
  }

  async function loseBattle(b) {
    if (b.ended) return;
    b.ended = true; b.outcome = 'lose'; b.activeIdx = null; b.waiting = false;
    b.repeat = false;
    CR.state.settings.autoRepeat = false;
    CR.completeRaid(b.bossId, false);
    log(b, `<span class="log-lose">전투 패배…</span> 파티가 전멸했다.`, 'lose');
    CR.sfx.defeat();
    setSpeech(b, '오늘 방송은 여기까지! 다음에 또 도전하자~');
    updateUI(b);
    await delay(b, 350);
    if (b.cancelled) return;
    CR.App.openModal(defeatModalHTML(b), { closable: false, className: 'modal-result' });
    document.querySelectorAll('[data-res]').forEach(btn => {
      btn.addEventListener('click', () => {
        CR.sfx.click();
        const act = btn.dataset.res;
        CR.App.closeModal();
        if (act === 'retry') restartBattle(b.bossId);
        else if (act === 'party') { closeBattle(b, true); CR.App.show('party'); }
        else { closeBattle(b, true); CR.App.show('lobby'); }
      });
    });
  }

  // ── 액션/이벤트 ──────────────────────────────────────────────
  function confirmRetreat(b) {
    CR.App.openModal(`<div class="confirm-card">
      <div class="confirm-icon">${CR.icon('bolt')}</div>
      <h3>전투를 포기하고 후퇴할까요?</h3>
      <p class="muted">진행 중인 레이드의 보상과 드랍은 사라집니다. (처치 수에 포함되지 않아요)</p>
      <div class="confirm-actions">
        <button class="btn primary" data-confirm="no">계속 전투</button>
        <button class="btn danger ghost" data-confirm="yes">후퇴하기</button>
      </div>
    </div>`, { closable: true, className: 'modal-confirm' });
    document.querySelectorAll('[data-confirm]').forEach(btn => {
      btn.addEventListener('click', () => {
        CR.sfx.click();
        CR.App.closeModal();
        if (btn.dataset.confirm === 'yes') {
          closeBattle(b, true);
          CR.App.show('lobby');
        }
      });
    });
  }

  function handleAction(b, ds) {
    const act = ds.act;
    if (act === 'speed') {
      b.speed = +ds.speed || 1;
      CR.state.settings.speed = b.speed;
      CR.saveState();
      CR.sfx.click();
      updateUI(b);
    } else if (act === 'toggle-auto') {
      b.auto = !b.auto;
      CR.state.settings.autoBattle = b.auto;
      CR.saveState();
      CR.sfx.click();
      if (b.auto && b.waiting && b.choiceResolve) {
        const m = b.members[b.activeIdx];
        const pick = aiPick(b, m).id;
        const r = b.choiceResolve;
        r(pick);
      }
      updateUI(b);
    } else if (act === 'toggle-repeat') {
      b.repeat = !b.repeat;
      CR.state.settings.autoRepeat = b.repeat;
      CR.saveState();
      CR.sfx.click();
      updateUI(b);
    } else if (act === 'skill') {
      if (!b.waiting || !b.choiceResolve || b.auto || b.ended) return;
      const m = b.members[b.activeIdx];
      if (!m || m.sid !== ds.member) return;
      const skillId = ds.skill;
      if ((m.cds[skillId] || 0) > 0) return;
      CR.sfx.click();
      b.choiceResolve(skillId);
    } else if (act === 'retreat') {
      confirmRetreat(b);
    }
  }

  function bindBattleEvents(b) {
    const el = $('battle-screen');
    if (!el) return;
    el.addEventListener('click', ev => {
      const btn = ev.target.closest('[data-act]');
      if (!btn || btn.disabled) return;
      if (!el.contains(btn)) return;
      handleAction(b, btn.dataset);
    });
  }

  // ── 시작/종료/재시작 ─────────────────────────────────────────
  function startInternal(bossId, keepSession) {
    CR.App.closeModal();
    const b = createBattle(bossId, keepSession);
    if (Battle.active) { clearTimers(Battle.active); Battle.active.cancelled = true; }
    Battle.active = b;
    const screen = $('screen');
    screen.innerHTML = battleHTML(b);
    document.body.classList.add('in-battle');
    if (CR.App && CR.App.setScreen) CR.App.setScreen('battle');
    bindBattleEvents(b);
    renderFeed(b);
    renderLogAll(b);
    updateUI(b);
    window.scrollTo(0, 0);
    runBattle(b);
    return b;
  }

  function restartBattle(bossId) {
    CR.App.closeModal();
    // 이전 전투 정리 후 동일 보스 새 전투 시작 (세션 드랍 피드/카운터 유지)
    startInternal(bossId, true);
  }

  function closeBattle(b, silent) {
    if (!b) return;
    b.cancelled = true;
    clearTimers(b);
    clearTimeout(b.speechTimer);
    if (b.choiceResolve) { const r = b.choiceResolve; r(null); }
    if (Battle.active === b) Battle.active = null;
    persistent = null;
    document.body.classList.remove('in-battle');
    if (CR.App && CR.App.closeModal) CR.App.closeModal();
  }

  Battle.start = function (bossId) {
    if (!CR.getBoss(bossId)) return;
    if (Battle.active && !Battle.active.cancelled) return;
    startInternal(bossId, false);
  };
  Battle.restart = function () {
    const b = Battle.active;
    if (b) restartBattle(b.bossId);
  };
  Battle.close = function () {
    if (Battle.active) closeBattle(Battle.active, true);
  };
  Battle.isActive = function () {
    return !!(Battle.active && !Battle.active.cancelled);
  };
  Battle.getState = function () { return Battle.active; };
})();
