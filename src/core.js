/* core.js — 상수 · 저장(localStorage) · 스탯/전투력 · 드랍 롤 · 장착 · 제작 · 강화 */
(function () {
  'use strict';
  const CR = (window.CR = window.CR || {});
  const DATA = (CR.data = window.CR_DATA);
  const STARTERS = (CR.starters = window.CR_STARTERS);

  CR.DATA = DATA;
  CR.PLATE_RATE = DATA.dropRates.plate;       // 0.0001 = 0.01%
  CR.UNIQUE_RATE = DATA.dropRates.unique;     // 0.001  = 0.1%
  CR.FRAGMENT_RATE = DATA.dropRates.fragment; // 0.01   = 1%
  CR.CRAFT_COST = DATA.craftCost;             // { unique: 5, plate: 30 }
  CR.MAX_LEVEL = 60;
  CR.MAX_ENHANCE = 40;
  CR.SAVE_KEY = 'chzzk-raid-save-v1';

  const BOSS_MAP = {};
  DATA.bosses.forEach(b => { BOSS_MAP[b.id] = b; });
  const STARTER_MAP = {};
  STARTERS.forEach(s => { STARTER_MAP[s.id] = s; });

  CR.getBoss = id => BOSS_MAP[id] || null;
  CR.getStarter = id => STARTER_MAP[id] || null;
  CR.bosses = DATA.bosses;
  CR.elements = DATA.elements;
  CR.tiers = DATA.tiers;

  // ── 테스트/디버그용 RNG 훅 ────────────────────────────────────
  CR.rng = Math.random;
  function rand() { return CR.rng(); }

  // ── 포맷 유틸 ────────────────────────────────────────────────
  CR.fmt = function (n) { return Number(n || 0).toLocaleString('ko-KR'); };
  CR.pctStr = function (v) {
    const p = v * 100;
    if (p >= 1) return (Math.round(p * 10) / 10).toString().replace(/\.0$/, '') + '%';
    return p.toFixed(2).replace(/0$/, '').replace(/\.$/, '') + '%';
  };
  CR.fmtTime = function (ts) {
    const d = new Date(ts);
    const p = n => String(n).padStart(2, '0');
    return `${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  };

  // ── 성장 공식 ────────────────────────────────────────────────
  CR.expNeeded = function (level) {
    if (level >= CR.MAX_LEVEL) return Infinity;
    return Math.floor(36 * Math.pow(level, 1.32));
  };
  CR.enhanceCost = function (e) {
    return { cheese: Math.floor(40 * Math.pow(e + 1, 1.45)), stones: 1 + Math.floor(e * 1.1) };
  };
  CR.elementMultiplier = function (attEl, defEl) {
    const info = DATA.elements[attEl];
    if (!info) return 1;
    if (info.beats === defEl) return 1.25;
    if (DATA.elements[defEl] && DATA.elements[defEl].beats === attEl) return 0.85;
    return 1;
  };

  // ── 저장 상태 ────────────────────────────────────────────────
  function defaultState() {
    const st = {
      v: 1, cheese: 0, stones: 0,
      members: {}, uniques: {}, plates: {}, fragments: {},
      equip: {}, kills: {},
      totals: { kills: 0, wins: 0, defeats: 0, cheese: 0, stones: 0, plates: 0, uniques: 0, fragments: 0, crafted: 0 },
      dropLog: [],
      settings: { sound: true, speed: 1, autoBattle: false, autoRepeat: false }
    };
    STARTERS.forEach(s => {
      st.members[s.id] = { level: 1, exp: 0, enhance: 0 };
      st.equip[s.id] = { unique: null, plate: null };
    });
    return st;
  }
  CR.defaultState = defaultState;

  function sanitize(raw) {
    const st = defaultState();
    if (!raw || typeof raw !== 'object') return st;
    st.cheese = Math.max(0, Math.floor(+raw.cheese || 0));
    st.stones = Math.max(0, Math.floor(+raw.stones || 0));
    STARTERS.forEach(s => {
      const m = raw.members && raw.members[s.id];
      if (m) {
        st.members[s.id].level = Math.min(CR.MAX_LEVEL, Math.max(1, Math.floor(+m.level || 1)));
        st.members[s.id].exp = Math.max(0, Math.floor(+m.exp || 0));
        st.members[s.id].enhance = Math.min(CR.MAX_ENHANCE, Math.max(0, Math.floor(+m.enhance || 0)));
      }
      const e = raw.equip && raw.equip[s.id];
      if (e) {
        if (e.unique && BOSS_MAP[e.unique] && (raw.uniques && raw.uniques[e.unique] > 0)) st.equip[s.id].unique = e.unique;
        if (e.plate && BOSS_MAP[e.plate] && (raw.plates && raw.plates[e.plate] > 0)) st.equip[s.id].plate = e.plate;
      }
    });
    ['uniques', 'plates', 'fragments', 'kills'].forEach(k => {
      if (raw[k] && typeof raw[k] === 'object') {
        Object.keys(raw[k]).forEach(id => {
          if (BOSS_MAP[id]) st[k][id] = Math.max(0, Math.floor(+raw[k][id] || 0));
        });
      }
    });
    if (raw.totals && typeof raw.totals === 'object') {
      Object.keys(st.totals).forEach(k => { st.totals[k] = Math.max(0, Math.floor(+raw.totals[k] || 0)); });
    }
    if (Array.isArray(raw.dropLog)) {
      st.dropLog = raw.dropLog.filter(x => x && BOSS_MAP[x.bossId] && ['plate', 'unique', 'fragment'].includes(x.type)).slice(0, 300);
    }
    if (raw.settings && typeof raw.settings === 'object') {
      st.settings.sound = raw.settings.sound !== false;
      st.settings.speed = [1, 2, 4].includes(+raw.settings.speed) ? +raw.settings.speed : 1;
      st.settings.autoBattle = raw.settings.autoBattle === true;
      st.settings.autoRepeat = !!raw.settings.autoRepeat;
    }
    // 장착 중복(사본 수 초과) 정리
    ['unique', 'plate'].forEach(kind => {
      const inv = kind === 'unique' ? st.uniques : st.plates;
      const used = {};
      STARTERS.forEach(s => {
        const id = st.equip[s.id][kind];
        if (!id) return;
        used[id] = (used[id] || 0) + 1;
        if (used[id] > (inv[id] || 0)) st.equip[s.id][kind] = null;
      });
    });
    return st;
  }

  CR.loadState = function () {
    try {
      const raw = localStorage.getItem(CR.SAVE_KEY);
      if (!raw) return defaultState();
      return sanitize(JSON.parse(raw));
    } catch (e) {
      return defaultState();
    }
  };
  CR.saveState = function () {
    try { localStorage.setItem(CR.SAVE_KEY, JSON.stringify(CR.state)); } catch (e) { /* ignore */ }
  };
  CR.resetSave = function () {
    try { localStorage.removeItem(CR.SAVE_KEY); } catch (e) {}
    CR.state = defaultState();
    CR.saveState();
  };
  CR.state = CR.loadState();

  // ── 스탯 계산 ────────────────────────────────────────────────
  CR.memberStats = function (memberId, state) {
    state = state || CR.state;
    const s = STARTER_MAP[memberId];
    const ms = state.members[memberId];
    const eq = state.equip[memberId] || { unique: null, plate: null };
    const itemBoss = eq.unique ? BOSS_MAP[eq.unique] : null;
    const plateBoss = eq.plate ? BOSS_MAP[eq.plate] : null;
    const L = ms.level - 1;
    let hp = s.base.hp * (1 + 0.085 * L);
    let atk = s.base.atk * (1 + 0.075 * L);
    let def = s.base.def * (1 + 0.07 * L);
    let spd = s.base.spd + 0.25 * L;
    const enh = 1 + 0.04 * ms.enhance;
    let hpP = 0, atkP = 0, defP = 0, spdAdd = 0;
    if (itemBoss) {
      const stt = itemBoss.item.stats;
      hpP += stt.hpP; atkP += stt.atkP; defP += stt.defP; spdAdd += stt.spd;
    }
    if (plateBoss) {
      const stt = plateBoss.plate.stats;
      hpP += stt.hpP; atkP += stt.atkP; defP += stt.defP; spdAdd += stt.spd;
    }
    hp = Math.round(hp * enh * (1 + hpP / 100));
    atk = Math.round(atk * enh * (1 + atkP / 100));
    def = Math.round(def * enh * (1 + defP / 100));
    spd = Math.round((spd + spdAdd) * 10) / 10;
    const power = Math.round(hp * 0.28 + atk * 2.6 + def * 1.6 + spd * 2.0);
    const effects = [];
    if (itemBoss) effects.push(Object.assign({ kind: 'item', source: itemBoss.id, sourceName: itemBoss.item.name }, itemBoss.item.fx));
    if (plateBoss) effects.push(Object.assign({ kind: 'plate', source: plateBoss.id, sourceName: plateBoss.plate.name }, plateBoss.plate.fx));
    return {
      id: memberId, name: s.name, role: s.role, element: s.element,
      level: ms.level, exp: ms.exp, expNeed: CR.expNeeded(ms.level), enhance: ms.enhance,
      base: s.base, hp, atk, def, spd, power,
      itemBoss, plateBoss, effects,
      hpP, atkP, defP, spdAdd
    };
  };

  CR.partyPower = function (state) {
    state = state || CR.state;
    return STARTERS.reduce((sum, s) => sum + CR.memberStats(s.id, state).power, 0);
  };

  CR.effectiveCooldown = function (skill, cdRed) {
    if (skill.cd <= 0) return 0;
    if (cdRed > 0) return Math.max(1, skill.cd - cdRed);
    return skill.cd;
  };

  // ── 레이드 완료 처리 (보상·경험치·드랍 롤·로그·저장) ─────────
  CR.rollDrops = function () {
    return {
      plate: rand() < CR.PLATE_RATE,
      unique: rand() < CR.UNIQUE_RATE,
      fragment: rand() < CR.FRAGMENT_RATE
    };
  };

  CR.completeRaid = function (bossId, win) {
    const b = BOSS_MAP[bossId];
    const st = CR.state;
    st.totals.raids = (st.totals.raids || 0) + 1;
    if (!win) {
      st.totals.defeats++;
      CR.saveState();
      return { win: false, boss: b };
    }
    const reward = { cheese: b.rewards.cheese, stones: b.rewards.stones, exp: b.rewards.exp };
    st.cheese += reward.cheese;
    st.stones += reward.stones;
    st.totals.cheese += reward.cheese;
    st.totals.stones += reward.stones;

    const levelUps = [];
    STARTERS.forEach(s => {
      const m = st.members[s.id];
      if (m.level >= CR.MAX_LEVEL) { m.exp = 0; return; }
      m.exp += reward.exp;
      let from = m.level, gained = 0;
      while (m.level < CR.MAX_LEVEL && m.exp >= CR.expNeeded(m.level)) {
        m.exp -= CR.expNeeded(m.level);
        m.level++;
        gained++;
      }
      if (m.level >= CR.MAX_LEVEL) m.exp = 0;
      if (gained > 0) levelUps.push({ id: s.id, name: s.name, from, to: m.level });
    });

    const drops = CR.rollDrops();
    const entries = [];
    const now = Date.now();
    if (drops.plate) {
      st.plates[bossId] = (st.plates[bossId] || 0) + 1;
      st.totals.plates++;
      entries.push({ t: now, bossId, type: 'plate', name: b.plate.name, crafted: false });
    }
    if (drops.unique) {
      st.uniques[bossId] = (st.uniques[bossId] || 0) + 1;
      st.totals.uniques++;
      entries.push({ t: now, bossId, type: 'unique', name: b.item.name, crafted: false });
    }
    if (drops.fragment) {
      st.fragments[bossId] = (st.fragments[bossId] || 0) + 1;
      st.totals.fragments++;
      entries.push({ t: now, bossId, type: 'fragment', name: `${b.name}의 아이템 조각`, crafted: false });
    }
    st.kills[bossId] = (st.kills[bossId] || 0) + 1;
    st.totals.kills++;
    st.totals.wins++;
    if (entries.length) {
      st.dropLog = entries.slice().reverse().concat(st.dropLog).slice(0, 300);
    }
    CR.saveState();
    return {
      win: true, boss: b, rewards: reward, levelUps, drops, entries,
      fragments: st.fragments[bossId] || 0
    };
  };

  // ── 장착 ─────────────────────────────────────────────────────
  CR.inventoryKey = kind => (kind === 'unique' ? 'uniques' : 'plates');
  CR.ownedCount = function (bossId, kind, state) {
    state = state || CR.state;
    return state[CR.inventoryKey(kind)][bossId] || 0;
  };
  CR.usedCount = function (bossId, kind, state) {
    state = state || CR.state;
    return STARTERS.reduce((n, s) => n + ((state.equip[s.id] && state.equip[s.id][kind] === bossId) ? 1 : 0), 0);
  };
  CR.equippedBy = function (bossId, kind, state) {
    state = state || CR.state;
    const out = [];
    STARTERS.forEach(s => { if (state.equip[s.id] && state.equip[s.id][kind] === bossId) out.push(s.id); });
    return out;
  };
  CR.equipItem = function (memberId, kind, bossId) {
    const st = CR.state;
    if (!BOSS_MAP[bossId]) return { ok: false };
    const owned = CR.ownedCount(bossId, kind, st);
    if (owned <= 0) return { ok: false, reason: 'not-owned' };
    if (st.equip[memberId][kind] === bossId) return { ok: true };
    const used = CR.usedCount(bossId, kind, st);
    if (used >= owned) {
      const other = CR.equippedBy(bossId, kind, st).find(id => id !== memberId);
      if (other) st.equip[other][kind] = null;
    }
    st.equip[memberId][kind] = bossId;
    CR.saveState();
    return { ok: true };
  };
  CR.unequipItem = function (memberId, kind) {
    CR.state.equip[memberId][kind] = null;
    CR.saveState();
  };
  // 가장 전투력이 높아지는 조합으로 자동 장착 (사본 수 제한 준수, 그리디)
  CR.autoEquipBest = function () {
    const st = CR.state;
    ['unique', 'plate'].forEach(kind => {
      STARTERS.forEach(s => { st.equip[s.id][kind] = null; });
      const basePower = {};
      STARTERS.forEach(s => { basePower[s.id] = CR.memberStats(s.id, st).power; });
      const pairs = [];
      const copies = {};
      DATA.bosses.forEach(b => {
        const c = CR.ownedCount(b.id, kind, st);
        if (c > 0) copies[b.id] = c;
        if (c <= 0) return;
        STARTERS.forEach(s => {
          const saved = st.equip[s.id][kind];
          st.equip[s.id][kind] = b.id;
          const p = CR.memberStats(s.id, st).power;
          st.equip[s.id][kind] = saved;
          pairs.push({ member: s.id, boss: b.id, delta: p - basePower[s.id] });
        });
      });
      pairs.sort((a, b) => b.delta - a.delta);
      const assigned = {};
      STARTERS.forEach(s => { assigned[s.id] = false; });
      pairs.forEach(p => {
        if (p.delta <= 0) return;
        if (assigned[p.member]) return;
        if ((copies[p.boss] || 0) <= 0) return;
        st.equip[p.member][kind] = p.boss;
        copies[p.boss]--;
        assigned[p.member] = true;
      });
    });
    CR.saveState();
  };

  // ── 제작 (조각 천장 루트) ─────────────────────────────────────
  CR.canCraft = function (bossId, kind, state) {
    state = state || CR.state;
    const cost = CR.CRAFT_COST[kind];
    return (state.fragments[bossId] || 0) >= cost;
  };
  CR.craft = function (bossId, kind) {
    const st = CR.state;
    const b = BOSS_MAP[bossId];
    const cost = CR.CRAFT_COST[kind];
    if (!b || !cost) return { ok: false };
    if ((st.fragments[bossId] || 0) < cost) return { ok: false, reason: 'fragments' };
    st.fragments[bossId] -= cost;
    if (kind === 'plate') {
      st.plates[bossId] = (st.plates[bossId] || 0) + 1;
      st.totals.plates++;
      st.totals.crafted++;
      st.dropLog.unshift({ t: Date.now(), bossId, type: 'plate', name: b.plate.name, crafted: true });
    } else {
      st.uniques[bossId] = (st.uniques[bossId] || 0) + 1;
      st.totals.uniques++;
      st.totals.crafted++;
      st.dropLog.unshift({ t: Date.now(), bossId, type: 'unique', name: b.item.name, crafted: true });
    }
    st.dropLog = st.dropLog.slice(0, 300);
    CR.saveState();
    return { ok: true, boss: b, kind, name: kind === 'plate' ? b.plate.name : b.item.name };
  };

  // ── 파티원 강화 (치즈 + 강화석) ──────────────────────────────
  CR.enhanceMember = function (memberId) {
    const st = CR.state;
    const m = st.members[memberId];
    if (!m) return { ok: false };
    if (m.enhance >= CR.MAX_ENHANCE) return { ok: false, reason: 'max' };
    const cost = CR.enhanceCost(m.enhance);
    if (st.cheese < cost.cheese || st.stones < cost.stones) return { ok: false, reason: 'cost', cost };
    st.cheese -= cost.cheese;
    st.stones -= cost.stones;
    m.enhance++;
    CR.saveState();
    return { ok: true, level: m.enhance, cost };
  };

  // ── 도감 요약 ────────────────────────────────────────────────
  CR.collectionSummary = function (state) {
    state = state || CR.state;
    let plate = 0, unique = 0, fragBosses = 0, fragTotal = 0;
    DATA.bosses.forEach(b => {
      if ((state.plates[b.id] || 0) > 0) plate++;
      if ((state.uniques[b.id] || 0) > 0) unique++;
      const f = state.fragments[b.id] || 0;
      if (f > 0) fragBosses++;
      fragTotal += f;
    });
    return { plate, unique, fragBosses, fragTotal, total: DATA.bosses.length };
  };
})();
