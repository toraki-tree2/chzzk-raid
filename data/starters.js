// 기본 4인 버튜버 파티 — 처음부터 주어지는 스타터 파티
window.CR_STARTERS = [
  {
    id: 'tabi', name: '아라하시 타비', role: 'TANK', roleName: '탱커', element: 'STAR',
    title: '별길을 지키는 수호기사',
    base: { hp: 640, atk: 46, def: 46, spd: 22 },
    passive: {
      name: '수호의 별', dr: 0.12, startShield: 0.08,
      desc: '받는 피해 12% 감소 · 전투 시작 시 아군 전체에 자신 최대HP의 8% 보호막'
    },
    skills: [
      { id: 'basic', name: '별빛 베기', cd: 0, type: 'attack', mult: 1.0, desc: '적에게 공격력의 100% 피해' },
      { id: 's1', name: '혜성 방패', cd: 3, type: 'shield', value: 0.14, desc: '아군 전체에 타비 최대HP의 14% 보호막 부여 (쿨 3턴)' },
      { id: 's2', name: '성운 강타', cd: 4, type: 'attack', mult: 2.0, selfShield: 0.10, desc: '적에게 공격력의 200% 피해 + 자신에게 최대HP의 10% 보호막 (쿨 4턴)' }
    ]
  },
  {
    id: 'mashiro', name: '네네코 마시로', role: 'DEALER', roleName: '딜러', element: 'SOUND',
    title: '고양이 귀의 천상 보컬',
    base: { hp: 430, atk: 82, def: 24, spd: 34 },
    passive: {
      name: '냥냥 본능', crit: 0.18, critDmg: 0.25,
      desc: '치명타 확률 +18% · 치명타 피해 +25%'
    },
    skills: [
      { id: 'basic', name: '캣츠 스크래치', cd: 0, type: 'attack', mult: 1.05, desc: '적에게 공격력의 105% 피해' },
      { id: 's1', name: '나인 라이브 콤보', cd: 2, type: 'attack', hits: 3, mult: 0.72, desc: '적에게 공격력의 72% 피해 3연타 (쿨 2턴)' },
      { id: 's2', name: '미야우 궁극의 일격', cd: 4, type: 'attack', mult: 3.2, desc: '적에게 공격력의 320% 피해 (쿨 4턴)' }
    ]
  },
  {
    id: 'riko', name: '유즈하 리코', role: 'SUPPORT', roleName: '서포터', element: 'FLAME',
    title: '무대 위의 타오르는 프리마돈나',
    base: { hp: 470, atk: 54, def: 28, spd: 30 },
    passive: {
      name: '온기의 멜로디', roundHeal: 0.04,
      desc: '매 라운드 시작 시 가장 HP가 낮은 아군 1명을 최대HP의 4% 회복'
    },
    skills: [
      { id: 'basic', name: '멜로디 샷', cd: 0, type: 'attack', mult: 0.9, desc: '적에게 공격력의 90% 피해' },
      { id: 's1', name: '리코의 자장가', cd: 2, type: 'heal', targets: 2, mult: 2.1, desc: 'HP가 가장 낮은 아군 2명을 공격력의 210% 회복 (쿨 2턴)' },
      { id: 's2', name: '희망의 앙상블', cd: 4, type: 'healAll', mult: 1.35, atkUp: 0.25, turns: 2, desc: '아군 전체를 공격력의 135% 회복 + 2턴간 아군 공격력 +25% (쿨 4턴)' }
    ]
  },
  {
    id: 'hiyori', name: '하나요 히요리', role: 'MAGE', roleName: '마법사', element: 'SPIRIT',
    title: '유령 등불을 밝히는 백귀의 마법사',
    base: { hp: 390, atk: 92, def: 18, spd: 27 },
    passive: {
      name: '백귀의 등불', dmgUp: 0.18,
      desc: '스킬 피해 +18%'
    },
    skills: [
      { id: 'basic', name: '도깨비불', cd: 0, type: 'attack', mult: 1.05, desc: '적에게 공격력의 105% 피해' },
      { id: 's1', name: '유령 등불 폭발', cd: 2, type: 'attack', mult: 1.9, burn: 0.30, burnTurns: 2, desc: '적에게 공격력의 190% 피해 + 2턴 화상(매 턴 공격력의 30%) (쿨 2턴)' },
      { id: 's2', name: '백귀야행 대난동', cd: 4, type: 'attack', mult: 3.6, pierce: 0.30, desc: '적에게 공격력의 360% 피해 (적 방어력 30% 무시) (쿨 4턴)' }
    ]
  }
];
