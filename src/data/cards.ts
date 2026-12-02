import type { CardDef } from '../core/types';

const defs: CardDef[] = [
  // ── 시작 덱 ──
  {
    id: 'strike',
    name: '타격',
    type: 'attack',
    rarity: 'starter',
    cost: 1,
    effects: [{ type: 'damage', amount: 6 }],
    upgrade: { effects: [{ type: 'damage', amount: 9 }] },
  },
  {
    id: 'defend',
    name: '수비',
    type: 'skill',
    rarity: 'starter',
    cost: 1,
    effects: [{ type: 'block', amount: 5 }],
    upgrade: { effects: [{ type: 'block', amount: 8 }] },
  },
  {
    id: 'bash',
    name: '강타',
    type: 'attack',
    rarity: 'starter',
    cost: 2,
    effects: [
      { type: 'damage', amount: 8 },
      { type: 'applyStatus', status: 'vulnerable', amount: 2, target: 'target' },
    ],
    upgrade: {
      effects: [
        { type: 'damage', amount: 10 },
        { type: 'applyStatus', status: 'vulnerable', amount: 3, target: 'target' },
      ],
    },
  },

  // ── 일반 ──
  {
    id: 'twinStrike',
    name: '연타',
    type: 'attack',
    rarity: 'common',
    cost: 1,
    effects: [{ type: 'damage', amount: 5, times: 2 }],
    upgrade: { effects: [{ type: 'damage', amount: 7, times: 2 }] },
  },
  {
    id: 'cleave',
    name: '베어가르기',
    type: 'attack',
    rarity: 'common',
    cost: 1,
    effects: [{ type: 'damage', amount: 8, target: 'allOpponents' }],
    upgrade: { effects: [{ type: 'damage', amount: 11, target: 'allOpponents' }] },
  },
  {
    id: 'quickSlash',
    name: '빠른 베기',
    type: 'attack',
    rarity: 'common',
    cost: 1,
    effects: [
      { type: 'damage', amount: 8 },
      { type: 'draw', amount: 1 },
    ],
    upgrade: {
      effects: [
        { type: 'damage', amount: 11 },
        { type: 'draw', amount: 1 },
      ],
    },
  },
  {
    id: 'flurry',
    name: '난도질',
    type: 'attack',
    rarity: 'common',
    cost: 1,
    effects: [{ type: 'damage', amount: 2, times: 4 }],
    upgrade: { effects: [{ type: 'damage', amount: 3, times: 4 }] },
  },
  {
    id: 'weakStrike',
    name: '약점 강타',
    type: 'attack',
    rarity: 'common',
    cost: 1,
    effects: [
      { type: 'damage', amount: 7 },
      { type: 'applyStatus', status: 'weak', amount: 1, target: 'target' },
    ],
    upgrade: {
      effects: [
        { type: 'damage', amount: 9 },
        { type: 'applyStatus', status: 'weak', amount: 2, target: 'target' },
      ],
    },
  },
  {
    id: 'shieldBash',
    name: '돌진',
    type: 'attack',
    rarity: 'common',
    cost: 1,
    effects: [
      { type: 'block', amount: 5 },
      { type: 'damage', amount: 5 },
    ],
    upgrade: {
      effects: [
        { type: 'block', amount: 7 },
        { type: 'damage', amount: 7 },
      ],
    },
  },
  {
    id: 'bloodStrike',
    name: '피의 일격',
    type: 'attack',
    rarity: 'common',
    cost: 0,
    effects: [
      { type: 'loseHp', amount: 3 },
      { type: 'damage', amount: 10 },
    ],
    upgrade: {
      effects: [
        { type: 'loseHp', amount: 3 },
        { type: 'damage', amount: 14 },
      ],
    },
  },
  {
    id: 'trip',
    name: '다리 걸기',
    type: 'skill',
    rarity: 'common',
    cost: 0,
    effects: [{ type: 'applyStatus', status: 'vulnerable', amount: 2, target: 'target' }],
    upgrade: {
      effects: [{ type: 'applyStatus', status: 'vulnerable', amount: 3, target: 'target' }],
    },
  },
  {
    id: 'intimidate',
    name: '위협 함성',
    type: 'skill',
    rarity: 'common',
    cost: 0,
    exhaust: true,
    effects: [{ type: 'applyStatus', status: 'weak', amount: 1, target: 'allOpponents' }],
    upgrade: {
      effects: [{ type: 'applyStatus', status: 'weak', amount: 2, target: 'allOpponents' }],
    },
  },
  {
    id: 'breather',
    name: '숨 고르기',
    type: 'skill',
    rarity: 'common',
    cost: 1,
    effects: [{ type: 'draw', amount: 2 }],
    upgrade: { effects: [{ type: 'draw', amount: 3 }] },
  },
  {
    id: 'ironWill',
    name: '강철 의지',
    type: 'skill',
    rarity: 'common',
    cost: 2,
    effects: [{ type: 'block', amount: 13 }],
    upgrade: { effects: [{ type: 'block', amount: 18 }] },
  },
  {
    id: 'counterStance',
    name: '반격 태세',
    type: 'skill',
    rarity: 'common',
    cost: 1,
    effects: [
      { type: 'block', amount: 6 },
      { type: 'applyStatus', status: 'weak', amount: 1, target: 'target' },
    ],
    upgrade: {
      effects: [
        { type: 'block', amount: 9 },
        { type: 'applyStatus', status: 'weak', amount: 2, target: 'target' },
      ],
    },
  },
  {
    id: 'ironSkin',
    name: '강철 피부',
    type: 'power',
    rarity: 'common',
    cost: 1,
    effects: [{ type: 'applyStatus', status: 'metallicize', amount: 3, target: 'self' }],
    upgrade: {
      effects: [{ type: 'applyStatus', status: 'metallicize', amount: 4, target: 'self' }],
    },
  },
  {
    id: 'footwork',
    name: '발놀림',
    type: 'power',
    rarity: 'common',
    cost: 1,
    effects: [{ type: 'applyStatus', status: 'dexterity', amount: 2, target: 'self' }],
    upgrade: { effects: [{ type: 'applyStatus', status: 'dexterity', amount: 3, target: 'self' }] },
  },

  // ── 희귀 ──
  {
    id: 'heavyBlade',
    name: '대검 휘두르기',
    type: 'attack',
    rarity: 'rare',
    cost: 2,
    effects: [{ type: 'damage', amount: 14, strengthMultiplier: 3 }],
    upgrade: { effects: [{ type: 'damage', amount: 14, strengthMultiplier: 5 }] },
  },
  {
    id: 'finisher',
    name: '회심의 일격',
    type: 'attack',
    rarity: 'rare',
    cost: 2,
    effects: [{ type: 'damage', amount: 24 }],
    upgrade: { effects: [{ type: 'damage', amount: 32 }] },
  },
  {
    id: 'adrenaline',
    name: '아드레날린',
    type: 'skill',
    rarity: 'rare',
    cost: 0,
    exhaust: true,
    effects: [
      { type: 'gainEnergy', amount: 1 },
      { type: 'draw', amount: 2 },
    ],
    upgrade: {
      effects: [
        { type: 'gainEnergy', amount: 2 },
        { type: 'draw', amount: 2 },
      ],
    },
  },
  {
    id: 'shockwave',
    name: '충격파',
    type: 'skill',
    rarity: 'rare',
    cost: 2,
    exhaust: true,
    effects: [
      { type: 'applyStatus', status: 'weak', amount: 3, target: 'allOpponents' },
      { type: 'applyStatus', status: 'vulnerable', amount: 3, target: 'allOpponents' },
    ],
    upgrade: {
      effects: [
        { type: 'applyStatus', status: 'weak', amount: 4, target: 'allOpponents' },
        { type: 'applyStatus', status: 'vulnerable', amount: 4, target: 'allOpponents' },
      ],
    },
  },
  {
    id: 'secondWind',
    name: '재정비',
    type: 'skill',
    rarity: 'rare',
    cost: 1,
    exhaust: true,
    effects: [
      { type: 'heal', amount: 6 },
      { type: 'block', amount: 6 },
    ],
    upgrade: {
      effects: [
        { type: 'heal', amount: 9 },
        { type: 'block', amount: 9 },
      ],
    },
  },
  {
    id: 'inflame',
    name: '투지',
    type: 'power',
    rarity: 'rare',
    cost: 1,
    effects: [{ type: 'applyStatus', status: 'strength', amount: 2, target: 'self' }],
    upgrade: { effects: [{ type: 'applyStatus', status: 'strength', amount: 3, target: 'self' }] },
  },
  {
    id: 'berserkerSoul',
    name: '광전사의 혼',
    type: 'power',
    rarity: 'rare',
    cost: 3,
    effects: [{ type: 'applyStatus', status: 'ritual', amount: 2, target: 'self' }],
    upgrade: { cost: 2 },
  },
];

export const CARDS: Readonly<Record<string, CardDef>> = Object.fromEntries(
  defs.map((d) => [d.id, d]),
);

export const STARTER_DECK: readonly string[] = [
  ...Array<string>(5).fill('strike'),
  ...Array<string>(4).fill('defend'),
  'bash',
];

/** 보상으로 나올 수 있는 카드 id */
export const REWARD_POOL: readonly string[] = defs
  .filter((d) => d.rarity !== 'starter')
  .map((d) => d.id);
