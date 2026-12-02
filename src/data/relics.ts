import type { RelicDef } from '../core/types';

const defs: RelicDef[] = [
  {
    id: 'ironShield',
    name: '철갑 방패',
    desc: '전투 시작 시 방어도 8을 얻습니다.',
    rarity: 'common',
    triggers: [{ on: 'combatStart', effects: [{ type: 'block', amount: 8 }] }],
  },
  {
    id: 'hourglass',
    name: '모래시계',
    desc: '3턴마다 에너지 +1.',
    rarity: 'rare',
    triggers: [{ on: 'turnStart', every: 3, effects: [{ type: 'gainEnergy', amount: 1 }] }],
  },
  {
    id: 'rageMask',
    name: '분노의 가면',
    desc: '전투 시작 시 힘 +1.',
    rarity: 'common',
    triggers: [
      {
        on: 'combatStart',
        effects: [{ type: 'applyStatus', status: 'strength', amount: 1, target: 'self' }],
      },
    ],
  },
  {
    id: 'leatherBoots',
    name: '가죽 장화',
    desc: '전투 시작 시 민첩 +1.',
    rarity: 'common',
    triggers: [
      {
        on: 'combatStart',
        effects: [{ type: 'applyStatus', status: 'dexterity', amount: 1, target: 'self' }],
      },
    ],
  },
  {
    id: 'burningHeart',
    name: '타오르는 심장',
    desc: '전투에서 승리하면 체력 6을 회복합니다.',
    rarity: 'common',
    triggers: [{ on: 'combatWin', runEffects: [{ type: 'hp', amount: 6 }] }],
  },
  {
    id: 'giantHeart',
    name: '거인의 심장',
    desc: '얻을 때 최대 체력 +10.',
    rarity: 'common',
    triggers: [{ on: 'pickup', runEffects: [{ type: 'maxHp', amount: 10 }] }],
  },
  {
    id: 'prepScroll',
    name: '준비의 두루마리',
    desc: '전투 첫 턴에 카드를 2장 더 뽑습니다.',
    rarity: 'common',
    triggers: [{ on: 'combatStart', effects: [{ type: 'draw', amount: 2 }] }],
  },
  {
    id: 'hexDoll',
    name: '저주 인형',
    desc: '전투 시작 시 모든 적에게 취약 1.',
    rarity: 'rare',
    triggers: [
      {
        on: 'combatStart',
        effects: [{ type: 'applyStatus', status: 'vulnerable', amount: 1, target: 'allOpponents' }],
      },
    ],
  },
];

export const RELICS: Readonly<Record<string, RelicDef>> = Object.fromEntries(
  defs.map((d) => [d.id, d]),
);

export const RELIC_PRICE = { common: [140, 170], rare: [220, 260] } as const;
