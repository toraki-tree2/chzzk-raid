/* avatar.js — 보스 고유 SVG 아바타 생성기 + 엠블럼/아이콘 SVG.
   boss.imageUrl 이 있으면 <img>로 대체 가능(추후 일러스트 교체용). */
(function () {
  'use strict';
  const CR = (window.CR = window.CR || {});

  // ── 색상 유틸 ────────────────────────────────────────────────
  function hexToRgb(hex) {
    let h = String(hex || '#888888').replace('#', '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgbToHex(r, g, b) {
    const f = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
    return '#' + f(r) + f(g) + f(b);
  }
  function mix(hex, target, amt) {
    const [r, g, b] = hexToRgb(hex);
    const t = target === 'white' ? [255, 255, 255] : [12, 14, 24];
    return rgbToHex(r + (t[0] - r) * amt, g + (t[1] - g) * amt, b + (t[2] - b) * amt);
  }
  CR.mixColor = mix;

  // ── 아이콘(24x24 뷰박스) ─────────────────────────────────────
  const ICONS = {
    flame: '<path d="M12 2c2 5 7 7 7 12a7 7 0 0 1-14 0c0-4 3-6 4-10 1 3 2 3 3-2z"/>',
    star: '<path d="M12 2l2.9 6.6 7.1.7-5.4 4.7 1.6 7-6.2-3.7L5.8 21l1.6-7L2 9.3l7.1-.7z"/>',
    snow: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2v20M3.3 7l17.4 10M20.7 7L3.3 17"/><path d="M9 4l3 2 3-2M9 20l3-2 3 2M4 10l3 1-1 3M20 14l-3-1 1-3M20 10l-3 1 1 3M4 14l3-1-1-3"/></g>',
    note: '<path d="M9 18V5l10-2v13"/><circle cx="6.5" cy="18" r="3"/><circle cx="16.5" cy="16" r="3"/>',
    heart: '<path d="M12 21C5 15 2 11 2 7.5A5 5 0 0 1 12 5a5 5 0 0 1 10 2.5C22 11 19 15 12 21z"/>',
    shield: '<path d="M12 2l8 3v7c0 5-4 8-8 10-4-2-8-5-8-10V5z"/>',
    cloud: '<path d="M7 18a4 4 0 0 1-.5-8 5.5 5.5 0 0 1 10.5-1A3.8 3.8 0 0 1 18 18z"/>',
    flower: '<g><circle cx="12" cy="6" r="3.4"/><circle cx="17.7" cy="10" r="3.4"/><circle cx="15.5" cy="16.8" r="3.4"/><circle cx="8.5" cy="16.8" r="3.4"/><circle cx="6.3" cy="10" r="3.4"/></g><circle cx="12" cy="12" r="2.6" fill="#111"/>',
    clock: '<g fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/></g>',
    ghost: '<path d="M5 21V11a7 7 0 0 1 14 0v10l-2.6-2-2.4 2-2-2-2 2-2.4-2z"/><circle cx="9.2" cy="10.5" r="1.4" fill="#111"/><circle cx="14.8" cy="10.5" r="1.4" fill="#111"/>',
    shell: '<path d="M12 21C5 15 3 9 12 3c9 6 7 12 0 18z"/><g fill="none" stroke="#111" stroke-width="1.3" opacity=".55"><path d="M12 4v16M8 6l4 15M16 6l-4 15"/></g>',
    megaphone: '<path d="M3 10v4l5 1 11 5V4L8 9z"/><path d="M8 15l1 5 3-1-1-4z"/>',
    bat: '<path d="M12 8c-3-4-8-4-10-1 2 1 3 2 3 4 2-1 4 0 5 2 1-1 2-1 2-1s1 0 2 1c1-2 3-3 5-2 0-2 1-3 3-4-2-3-7-3-10 1z"/><circle cx="12" cy="12" r="3"/>',
    brush: '<path d="M19 3l2 2-9 11-3-3z"/><path d="M8 13c-3 1-4 4-5 8 4-1 7-2 8-5z"/>',
    compass: '<g fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/></g><path d="M16 8l-2.5 5.5L8 16l2.5-5.5z"/>',
    sprout: '<path d="M12 21v-9"/><path d="M12 12C12 7 8 4 3 4c0 5 4 8 9 8zM12 12c0-4 3-7 8-7 0 4-3 7-8 7z"/>',
    moon: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19a2 2 0 0 1 2-2h13v4H6a2 2 0 0 1-2-2z" opacity=".6"/>',
    gamepad: '<path d="M6 7h12a5 5 0 0 1 5 5.5l-.6 4A2.5 2.5 0 0 1 18 18l-2.3-2H8.3L6 18a2.5 2.5 0 0 1-4.4-1.5l-.6-4A5 5 0 0 1 6 7z"/><path d="M7 10v4M5 12h4" stroke="#111" stroke-width="1.6"/><circle cx="16.5" cy="11" r="1.2" fill="#111"/><circle cx="18.5" cy="13" r="1.2" fill="#111"/>',
    fork: '<path d="M6 2v8a3 3 0 0 0 6 0V2M9 2v20M17 2c-2 3-2 6 0 9v11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    alarm: '<g fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 1.5M5 4L2.5 6.5M19 4l2.5 2.5"/></g>',
    bell: '<path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4z"/><path d="M10 21a2 2 0 0 0 4 0z"/>',
    crown: '<path d="M3 18L1.5 7l6 4L12 3l4.5 8 6-4L21 18z"/>',
    gem: '<path d="M7 3h10l4 6-9 12L3 9z"/><path d="M3 9h18M9 3l3 18 3-18" fill="none" stroke="#111" stroke-width="1.1" opacity=".5"/>',
    shard: '<path d="M13 2L5 13l5 1-2 8 9-12-5-1z"/>',
    sword: '<path d="M20 2l2 2-11 11-2-2zM7 14l3 3-4 4-3-3z"/>',
    spark: '<path d="M12 1l2 8 9 3-9 3-2 8-2-8-9-3 9-3z"/>',
    check: '<path d="M4 12l5 5L20 6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
    lock: '<path d="M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2"/>',
    bolt: '<path d="M13 2L4 14h6l-1 8 9-12h-6z"/>',
    cheese: '<path d="M2 16L21 7v9.5a1.5 1.5 0 0 1-1.5 1.5h-16A1.5 1.5 0 0 1 2 16.5z"/><circle cx="8" cy="16" r="1.4" fill="#111" opacity=".55"/><circle cx="13" cy="14" r="1.2" fill="#111" opacity=".55"/><circle cx="17" cy="17" r="1" fill="#111" opacity=".55"/>',
    stone: '<path d="M12 2l7 5-3 13H8L5 7z"/><path d="M5 7h14M12 2v18" fill="none" stroke="#111" stroke-width="1.2" opacity=".45"/>',
    hammer: '<path d="M14 3l7 7-3 3-2-2-8 8-3-3 8-8-2-2z"/>',
    soundOn: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/></g>',
    soundOff: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5"/></g>',
    dmgUp: '<path d="M13 2L4 14h6l-1 8 9-12h-6z"/>',
    crit: '<path d="M12 2l2.6 6.4L21 9l-5 4.3L17.5 20 12 16.4 6.5 20 8 13.3 3 9l6.4-.6z"/>',
    healRound: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
    startShield: '<path d="M12 2l8 3v7c0 5-4 8-8 10-4-2-8-5-8-10V5z"/>',
    lifesteal: '<path d="M12 2C8 8 5 11 5 15a7 7 0 0 0 14 0c0-4-3-7-7-13z"/>',
    burn: '<path d="M12 2c2 5 7 7 7 12a7 7 0 0 1-14 0c0-4 3-6 4-10 1 3 2 3 3-2z"/>',
    defUp: '<path d="M12 2l8 3v7c0 5-4 8-8 10-4-2-8-5-8-10V5z"/>',
    ultUp: '<path d="M12 1l2 8 9 3-9 3-2 8-2-8-9-3 9-3z"/>',
    cdMinus: '<g fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/><path d="M4 4l3 1"/></g>'
  };
  // 판떼기 아우라 효과 아이콘 별칭
  const FX_ALIAS = {
    auraDmg: 'dmgUp', auraAtk: 'sword', auraCrit: 'crit', auraShield: 'shield', auraHeal: 'healRound',
    auraBurn: 'burn', auraCd: 'cdMinus', auraRevive: 'heart', auraDef: 'defUp', auraDouble: 'sword', auraSpd: 'bolt'
  };

  function icon(name, color, cls) {
    const key = FX_ALIAS[name] || name;
    const body = ICONS[key] || ICONS.star;
    return `<svg class="ico ${cls || ''}" viewBox="0 0 24 24" fill="${color || 'currentColor'}" color="${color || 'currentColor'}" aria-hidden="true">${body}</svg>`;
  }
  CR.icon = icon;

  function emblemInner(key, color) {
    const body = ICONS[key] || ICONS.star;
    const needStroke = key === 'snow' || key === 'clock' || key === 'compass' || key === 'fork' || key === 'alarm' || key === 'lock' || key === 'cdMinus' || key === 'check';
    return `<g fill="${needStroke ? 'none' : color}" stroke="${needStroke ? color : 'none'}" color="${color}">${body}</g>`;
  }
  CR.emblemSVG = function (key, color) {
    return `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><g fill="${color}">${ICONS[key] || ICONS.star}</g></svg>`;
  };

  // ── 아바타 파츠 ─────────────────────────────────────────────
  const SKIN = '#ffe3d0';
  const SKIN_SHADE = '#f3c3a8';

  function hairBack(style, id) {
    const g = `url(#hair-${id})`;
    switch (style) {
      case 'twin':
        return `<ellipse cx="40" cy="132" rx="17" ry="40" fill="${g}" transform="rotate(9 40 132)"/>
          <ellipse cx="160" cy="132" rx="17" ry="40" fill="${g}" transform="rotate(-9 160 132)"/>
          <path d="M54 100C50 54 76 38 100 38s50 16 46 62l-2 38H56z" fill="${g}"/>
          <circle cx="45" cy="96" r="7" fill="var(--out)"/>
          <circle cx="155" cy="96" r="7" fill="var(--out)"/>`;
      case 'long':
        return `<path d="M50 98C46 46 76 34 100 34s54 12 50 64l4 78c-8 8-18 8-26 0l-2-40H74l-2 40c-8 8-18 8-26 0z" fill="${g}"/>`;
      case 'wavy':
        return `<path d="M50 98C46 46 76 34 100 34s54 12 50 64c5 22-5 30 2 50 5 16-4 32-20 30 0-16-6-26-6-40H74c0 14-6 24-6 40-16 2-25-14-20-30 7-20-3-28 2-50z" fill="${g}"/>`;
      case 'bob':
        return `<path d="M52 106C50 56 76 38 100 38s50 18 48 68l2 28c-8 8-18 8-24 4H74c-6 4-16 4-24-4z" fill="${g}"/>`;
      case 'pony':
        return `<path d="M56 98C54 54 78 38 100 38s46 16 44 60l-2 22H58z" fill="${g}"/>
          <path d="M140 74c26-14 40 10 28 38-8 20-22 32-34 44 6-28-4-48 4-70z" fill="${g}"/>
          <circle cx="146" cy="80" r="7" fill="var(--out)"/>`;
      case 'drill':
        return `<circle cx="42" cy="106" r="17" fill="${g}"/><circle cx="40" cy="132" r="15" fill="${g}"/><circle cx="44" cy="156" r="11" fill="${g}"/>
          <circle cx="158" cy="106" r="17" fill="${g}"/><circle cx="160" cy="132" r="15" fill="${g}"/><circle cx="156" cy="156" r="11" fill="${g}"/>
          <path d="M54 100C50 54 76 38 100 38s50 16 46 62l-2 34H56z" fill="${g}"/>`;
      case 'bun':
        return `<circle cx="100" cy="38" r="18" fill="${g}"/><circle cx="100" cy="54" r="6" fill="var(--out)"/>
          <path d="M54 100C52 56 76 40 100 40s48 16 46 60l-2 22H56z" fill="${g}"/>`;
      case 'short':
      default:
        return `<path d="M58 98C56 58 78 42 100 42s44 16 42 56l-2 18H60z" fill="${g}"/>`;
    }
  }

  function hairFront(style, id, c1) {
    const g = `url(#hair-${id})`;
    const sideLen = (style === 'long' || style === 'wavy' || style === 'twin' || style === 'drill') ? 150 : (style === 'bob' ? 128 : 108);
    return `<path d="M55 94C57 52 80 38 100 38s43 14 45 56c-7-17-17-24-29-20-5-12-15-15-20-3-10-8-23-1-29 14-4-3-8 0-12 9z" fill="${g}"/>
      <path d="M56 90c-5 14-5 28 0 ${sideLen - 90}c5-16 7-32 8-46z" fill="${g}"/>
      <path d="M144 90c5 14 5 28 0 ${sideLen - 90}c-5-16-7-32-8-46z" fill="${g}"/>
      <path d="M84 48c4 7 4 14 1 20" fill="none" stroke="${mix(c1, 'white', 0.45)}" stroke-width="3" stroke-linecap="round" opacity=".8"/>`;
  }

  function accessory(acc, b) {
    const c1 = b.avatar.c1, c2 = b.avatar.c2, eye = b.avatar.eye;
    const gold = '#fde68a', goldD = '#f59e0b';
    switch (acc) {
      case 'halo':
        return `<ellipse cx="100" cy="30" rx="32" ry="8" fill="none" stroke="${gold}" stroke-width="6"/>
          <ellipse cx="100" cy="30" rx="32" ry="8" fill="none" stroke="#fffbe6" stroke-width="1.6"/>`;
      case 'catears':
        return `<path d="M60 62L48 16l40 26z" fill="${c1}" stroke="${mix(c1, 'black', .2)}" stroke-width="2"/>
          <path d="M140 62l12-46-40 26z" fill="${c1}" stroke="${mix(c1, 'black', .2)}" stroke-width="2"/>
          <path d="M60 54L54 28l22 14zM140 54l6-26-22 14z" fill="#ffb3c7"/>`;
      case 'foxears':
        return `<path d="M60 60L44 12l42 30zM140 60l16-48-42 30z" fill="${c1}"/>`;
      case 'horns':
        return `<path d="M64 58C48 44 46 26 58 14c2 16 8 26 22 36z" fill="${c2}" stroke="${mix(c2, 'black', .25)}" stroke-width="2"/>
          <path d="M136 58c16-14 18-32 6-44-2 16-8 26-22 36z" fill="${c2}" stroke="${mix(c2, 'black', .25)}" stroke-width="2"/>`;
      case 'witch':
        return `<path d="M60 52L104 4l12 4L140 52z" fill="#241a3d" stroke="${c2}" stroke-width="2"/>
          <ellipse cx="100" cy="52" rx="48" ry="9" fill="#241a3d" stroke="${c2}" stroke-width="2"/>
          <path d="M72 44h56l3 8H69z" fill="${c2}"/><circle cx="112" cy="36" r="4" fill="${gold}"/>`;
      case 'crown':
        return `<path d="M66 54L72 20l14 19L100 12l14 27 14-19 6 34z" fill="${gold}" stroke="${goldD}" stroke-width="2.5" stroke-linejoin="round"/>
          <circle cx="100" cy="34" r="4" fill="${eye}"/><circle cx="76" cy="42" r="3" fill="${eye}"/><circle cx="124" cy="42" r="3" fill="${eye}"/>`;
      case 'headset':
        return `<path d="M50 98C46 38 154 38 150 98" fill="none" stroke="#1f2937" stroke-width="8"/>
          <rect x="38" y="86" width="18" height="30" rx="8" fill="${c2}" stroke="#111827" stroke-width="3"/>
          <rect x="144" y="86" width="18" height="30" rx="8" fill="${c2}" stroke="#111827" stroke-width="3"/>
          <path d="M47 116c2 18 16 24 32 22" fill="none" stroke="#111827" stroke-width="4" stroke-linecap="round"/>
          <circle cx="81" cy="138" r="6" fill="${c2}" stroke="#111827" stroke-width="3"/>`;
      case 'ribbon':
        return `<path d="M62 56C42 38 30 46 34 64c4 16 18 14 30 0zM62 56c6-24 24-28 30-14 4 12-12 20-30 14z" fill="${c2}" stroke="${mix(c2, 'black', .2)}" stroke-width="2"/>
          <circle cx="63" cy="57" r="7" fill="${mix(c2, 'white', .3)}"/>`;
      case 'flower':
        return `<g transform="translate(58 56)"><circle cx="0" cy="-8" r="7" fill="#fff"/><circle cx="8" cy="-2" r="7" fill="#fff"/><circle cx="5" cy="8" r="7" fill="#fff"/><circle cx="-5" cy="8" r="7" fill="#fff"/><circle cx="-8" cy="-2" r="7" fill="#fff"/><circle cx="0" cy="0" r="6" fill="${gold}"/></g>`;
      case 'clock':
        return `<circle cx="158" cy="58" r="17" fill="#fff7e0" stroke="${goldD}" stroke-width="4"/>
          <path d="M158 50v8l6 4" fill="none" stroke="#7c3aed" stroke-width="3" stroke-linecap="round"/>
          <circle cx="158" cy="39" r="4" fill="none" stroke="${goldD}" stroke-width="3"/>
          <path d="M140 72c-10 8-14 18-14 28" fill="none" stroke="${goldD}" stroke-width="2" stroke-dasharray="3 4"/>`;
      case 'ghost':
        return `<g transform="translate(42 46)" opacity=".95">
          <path d="M0 26V8a12 12 0 0 1 24 0v18l-4-3-4 3-4-3-4 3-4-3z" fill="#ddd6fe" stroke="#a78bfa" stroke-width="2"/>
          <circle cx="8" cy="10" r="2" fill="#4c1d95"/><circle cx="16" cy="10" r="2" fill="#4c1d95"/>
          <path d="M12 2c2-6 8-8 12-6-4 2-6 5-6 8z" fill="#c084fc"/></g>`;
      case 'shell':
        return `<g transform="translate(46 46)"><path d="M14 0C4 6 2 14 14 24 26 14 24 6 14 0z" fill="#fff" stroke="${c2}" stroke-width="2.5"/>
          <path d="M14 2v20M8 5c2 6 2 12 0 17M20 5c-2 6-2 12 0 17" fill="none" stroke="${c2}" stroke-width="1.6"/></g>`;
      case 'tambourine':
        return `<g transform="translate(158 58)"><circle r="19" fill="#fff7e0" stroke="${goldD}" stroke-width="5"/>
          <circle cx="-11" cy="0" r="3.5" fill="${c2}"/><circle cx="11" cy="0" r="3.5" fill="${c2}"/><circle cx="0" cy="-11" r="3.5" fill="${c2}"/><circle cx="0" cy="11" r="3.5" fill="${c2}"/>
          <path d="M-16 12c-4 6-4 12 0 16M16 12c4 6 4 12 0 16" fill="none" stroke="${c2}" stroke-width="2.5"/></g>`;
      case 'star':
        return `<g fill="${gold}"><path d="M56 46l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z"/>
          <path d="M150 40l2 5 5 1-4 3 1 5-4-2-5 2 1-5-4-3 5-1z" opacity=".9"/>
          <circle cx="70" cy="30" r="2.5"/><circle cx="138" cy="28" r="2"/></g>`;
      case 'snowflake':
        return `<g transform="translate(156 50)" fill="none" stroke="#e0f2fe" stroke-width="3" stroke-linecap="round">
          <path d="M0-15V15M-13-7.5L13 7.5M13-7.5L-13 7.5"/><path d="M-4-10l4 3 4-3M-4 10l4-3 4 3M-10-2l3-3 3 2M10 2l-3 3-3-2"/></g>
          <path d="M162 100l8 2-7 4-3-4z" fill="#e0f2fe" opacity=".8"/>`;
      case 'feather':
        return `<g transform="translate(150 50) rotate(24)"><path d="M0 0C6-22 26-32 40-24 28-16 24-4 22 10 12 8 4 6 0 0z" fill="#e0f2fe" stroke="#93c5fd" stroke-width="2"/>
          <path d="M2-2L28-18" stroke="#93c5fd" stroke-width="2"/></g>`;
      case 'wings':
        return `<path d="M52 70C28 46 10 46 10 62c0 14 16 22 34 26 2 10 8 18 18 22 0-14 0-26-10-40z" fill="#e0f2fe" opacity=".92" stroke="#93c5fd" stroke-width="2"/>
          <path d="M148 70c24-24 42-24 42-8 0 14-16 22-34 26-2 10-8 18-18 22 0-14 0-26 10-40z" fill="#e0f2fe" opacity=".92" stroke="#93c5fd" stroke-width="2"/>`;
      case 'shield':
        return `<g transform="translate(38 36)"><path d="M14 0l12 5v11c0 8-6 12-12 15C8 28 2 24 2 16V5z" fill="${c2}" stroke="${gold}" stroke-width="3"/>
          <path d="M14 8l2.4 5 5.6.6-4.2 3.7 1.3 5.5L14 19.9 8.9 22.8l1.3-5.5L6 13.6l5.6-.6z" fill="${gold}"/></g>`;
      case 'moon':
        return `<path d="M64 28c-20 4-30 26-18 44 10 16 32 20 46 8-22 0-34-18-28-36 2-6 4-12 0-16z" fill="${gold}" opacity=".95"/>`;
      case 'sprout':
        return `<path d="M100 42c-2-14-12-22-26-22 2 14 12 22 26 22zM100 42c2-14 12-22 26-22-2 14-12 22-26 22z" fill="#4ade80" stroke="#16a34a" stroke-width="2"/>
          <path d="M100 42v10" stroke="#16a34a" stroke-width="4" stroke-linecap="round"/>`;
      case 'flame':
        return `<path d="M62 50c-10-14-4-30 8-36-2 12 6 14 10 22 6-4 6-12 4-18 12 8 16 24 6 34-8 8-20 8-28-2z" fill="#fb923c" stroke="#ea580c" stroke-width="2"/>
          <path d="M70 46c-4-6 0-14 6-18 0 8 8 10 4 18-2 4-8 4-10 0z" fill="#fde047"/>`;
      case 'bell':
        return `<g transform="translate(100 148)"><path d="M-11 4V-4a11 11 0 0 1 22 0V4l4 4h-30z" fill="${gold}" stroke="${goldD}" stroke-width="2.5"/><circle cx="0" cy="10" r="4" fill="${goldD}"/></g>`;
      case 'none':
      default:
        return '';
    }
  }

  function sparkles(c1, c2) {
    return `<g opacity=".8">
      <circle cx="28" cy="38" r="2.2" fill="${c2}"/><circle cx="172" cy="30" r="1.8" fill="#fff"/>
      <circle cx="24" cy="160" r="1.8" fill="#fff"/><circle cx="176" cy="150" r="2.2" fill="${c2}"/>
      <path d="M172 76l1.6 4.4 4.4 1.6-4.4 1.6-1.6 4.4-1.6-4.4-4.4-1.6 4.4-1.6z" fill="#fff" opacity=".7"/>
      <path d="M28 96l1.2 3.3 3.3 1.2-3.3 1.2-1.2 3.3-1.2-3.3-3.3-1.2 3.3-1.2z" fill="${c2}" opacity=".8"/>
    </g>`;
  }

  function eyes(eyeColor, style) {
    const ex1 = 78, ex2 = 122, ey = 102;
    const spark = `<circle cx="${ex1 - 3}" cy="${ey - 4}" r="2.6" fill="#fff"/><circle cx="${ex1 + 3}" cy="${ey + 4}" r="1.4" fill="#fff" opacity=".8"/>
      <circle cx="${ex2 - 3}" cy="${ey - 4}" r="2.6" fill="#fff"/><circle cx="${ex2 + 3}" cy="${ey + 4}" r="1.4" fill="#fff" opacity=".8"/>`;
    return `<g>
      <ellipse cx="${ex1}" cy="${ey}" rx="11" ry="13" fill="#fff"/>
      <ellipse cx="${ex2}" cy="${ey}" rx="11" ry="13" fill="#fff"/>
      <circle cx="${ex1}" cy="${ey + 1}" r="8.4" fill="${eyeColor}"/>
      <circle cx="${ex2}" cy="${ey + 1}" r="8.4" fill="${eyeColor}"/>
      <circle cx="${ex1}" cy="${ey + 1}" r="4" fill="#1b1630"/>
      <circle cx="${ex2}" cy="${ey + 1}" r="4" fill="#1b1630"/>
      ${spark}
      <path d="M66 92q12-8 24-2M110 90q12-6 24 2" fill="none" stroke="#2a2136" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M67 84q11-5 20-1M113 83q10-4 20 1" fill="none" stroke="${mix('#2a2136', 'white', .35)}" stroke-width="2" stroke-linecap="round" opacity=".6"/>
    </g>`;
  }

  CR.avatar = function (boss, opts) {
    opts = opts || {};
    if (boss.imageUrl) {
      return `<img class="av-img ${opts.cls || ''}" src="${boss.imageUrl}" alt="${boss.name}" loading="lazy">`;
    }
    const a = boss.avatar || {};
    const id = boss.id;
    const c1 = a.c1 || '#a78bfa', c2 = a.c2 || '#c4b5fd', bg1 = a.bg1 || '#151829', bg2 = a.bg2 || c2;
    const eye = a.eye || '#60a5fa';
    const hairLight = mix(c1, 'white', 0.30);
    const outDark = mix(c2, 'black', 0.35);
    const mouth = a.acc === 'catears'
      ? `<path d="M92 122q4 5 8 0q4 5 8 0" fill="none" stroke="#c2687a" stroke-width="3" stroke-linecap="round"/>`
      : `<path d="M91 121q9 9 18 0" fill="none" stroke="#c2687a" stroke-width="3.2" stroke-linecap="round"/>`;
    const accHTML = accessory(a.acc, boss);

    return `<svg class="av-svg ${opts.cls || ''}" viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${boss.name} 아바타" style="--out:${c2}">
      <defs>
        <radialGradient id="bg-${id}" cx="50%" cy="34%" r="82%">
          <stop offset="0%" stop-color="${bg2}"/><stop offset="58%" stop-color="${bg1}"/><stop offset="100%" stop-color="${mix(bg1, 'black', .45)}"/>
        </radialGradient>
        <linearGradient id="hair-${id}" x1="0" y1="0" x2="0.2" y2="1">
          <stop offset="0%" stop-color="${hairLight}"/><stop offset="55%" stop-color="${c1}"/><stop offset="100%" stop-color="${mix(c1, 'black', .22)}"/>
        </linearGradient>
        <linearGradient id="out-${id}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${c2}"/><stop offset="100%" stop-color="${outDark}"/>
        </linearGradient>
        <clipPath id="clip-${id}"><rect x="0" y="0" width="200" height="200" rx="34"/></clipPath>
      </defs>
      <g clip-path="url(#clip-${id})">
        <rect width="200" height="200" fill="url(#bg-${id})"/>
        <circle cx="100" cy="96" r="80" fill="#fff" opacity=".055"/>
        <circle cx="100" cy="96" r="64" fill="none" stroke="${c2}" stroke-opacity=".28" stroke-width="2" stroke-dasharray="3 7"/>
        ${sparkles(c1, c2)}
        <path d="M40 200Q44 160 78 151h44q34 9 38 49z" fill="url(#out-${id})"/>
        <path d="M84 150q16 19 32 0l-6-8H90z" fill="#fff" opacity=".9"/>
        <rect x="92" y="126" width="16" height="24" rx="8" fill="${SKIN_SHADE}"/>
        ${hairBack(a.style, id)}
        <ellipse cx="54" cy="106" rx="7" ry="10" fill="${SKIN}"/>
        <ellipse cx="146" cy="106" rx="7" ry="10" fill="${SKIN}"/>
        <ellipse cx="100" cy="101" rx="45" ry="43" fill="${SKIN}"/>
        <ellipse cx="100" cy="128" rx="26" ry="12" fill="${SKIN_SHADE}" opacity=".35"/>
        <ellipse cx="68" cy="118" rx="9" ry="5" fill="#ff8fa3" opacity=".5"/>
        <ellipse cx="132" cy="118" rx="9" ry="5" fill="#ff8fa3" opacity=".5"/>
        ${eyes(eye, a.style)}
        ${mouth}
        ${hairFront(a.style, id, c1)}
        ${accHTML}
        <g transform="translate(154 158)">
          <circle r="19" fill="#0b0e18" stroke="${c2}" stroke-width="3"/>
          <g transform="translate(-10 -10) scale(0.84)" color="${c2}" fill="${c2}">${emblemInner(a.emblem || 'star', c2)}</g>
        </g>
      </g>
      <rect x="2" y="2" width="196" height="196" rx="32" fill="none" stroke="${c2}" stroke-opacity=".5" stroke-width="3"/>
      <rect x="6" y="6" width="188" height="188" rx="29" fill="none" stroke="#fff" stroke-opacity=".08" stroke-width="1.5"/>
    </svg>`;
  };
})();
