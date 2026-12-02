import type { EnemyDef } from '../core/types';

const defs: EnemyDef[] = [
  // ── 일반 ──
  {
    id: 'slime',
    name: '산성 슬라임',
    hp: [22, 26],
    moves: {
      tackle: { name: '몸통 박치기', effects: [{ type: 'damage', amount: 8 }] },
      spit: {
        name: '산성 침',
        effects: [
          { type: 'damage', amount: 6 },
          { type: 'applyStatus', status: 'weak', amount: 1, target: 'target' },
        ],
      },
    },
    pattern: { type: 'random', weights: { tackle: 40, spit: 60 }, maxRepeat: 2 },
  },
  {
    id: 'cultist',
    name: '광신도',
    hp: [44, 48],
    moves: {
      incantation: {
        name: '주문 영창',
        effects: [{ type: 'applyStatus', status: 'ritual', amount: 2, target: 'self' }],
      },
      darkBolt: { name: '어둠의 화살', effects: [{ type: 'damage', amount: 6 }] },
    },
    pattern: { type: 'cycle', opening: ['incantation'], moves: ['darkBolt'] },
  },
  {
    id: 'beetle',
    name: '갑각 벌레',
    hp: [38, 42],
    moves: {
      curl: { name: '웅크리기', effects: [{ type: 'block', amount: 9 }] },
      bite: { name: '물어뜯기', effects: [{ type: 'damage', amount: 11 }] },
      pinch: { name: '집게질', effects: [{ type: 'damage', amount: 5, times: 2 }] },
    },
    pattern: { type: 'cycle', moves: ['curl', 'bite', 'pinch'] },
  },
  {
    id: 'bandit',
    name: '약탈자',
    hp: [34, 38],
    moves: {
      stab: { name: '찌르기', effects: [{ type: 'damage', amount: 9 }] },
      smoke: {
        name: '연막',
        effects: [
          { type: 'block', amount: 6 },
          { type: 'applyStatus', status: 'vulnerable', amount: 1, target: 'target' },
        ],
      },
      sharpen: {
        name: '칼 갈기',
        effects: [{ type: 'applyStatus', status: 'strength', amount: 2, target: 'self' }],
      },
    },
    pattern: { type: 'random', weights: { stab: 50, smoke: 30, sharpen: 20 }, maxRepeat: 1 },
  },

  // ── 엘리트 ──
  {
    id: 'ogre',
    large: true,
    name: '오우거 족장',
    hp: [82, 86],
    moves: {
      roar: {
        name: '포효',
        effects: [
          { type: 'applyStatus', status: 'strength', amount: 2, target: 'self' },
          { type: 'block', amount: 10 },
        ],
      },
      slam: { name: '내려찍기', effects: [{ type: 'damage', amount: 16 }] },
      swing: { name: '휘두르기', effects: [{ type: 'damage', amount: 6, times: 2 }] },
    },
    pattern: { type: 'cycle', opening: ['roar'], moves: ['slam', 'swing', 'roar'] },
  },
  {
    id: 'shadowKnight',
    large: true,
    name: '그림자 기사',
    hp: [68, 72],
    moves: {
      slash: { name: '검격', effects: [{ type: 'damage', amount: 13 }] },
      hex: {
        name: '저주',
        effects: [
          { type: 'applyStatus', status: 'weak', amount: 2, target: 'target' },
          { type: 'applyStatus', status: 'vulnerable', amount: 2, target: 'target' },
        ],
      },
      guard: {
        name: '방패 반격',
        effects: [
          { type: 'block', amount: 14 },
          { type: 'damage', amount: 6 },
        ],
      },
    },
    pattern: { type: 'random', weights: { slash: 45, hex: 20, guard: 35 }, maxRepeat: 1 },
  },

  // ── 보스 ──
  {
    id: 'golem',
    large: true,
    name: '고대 골렘',
    hp: [160, 160],
    moves: {
      activate: {
        name: '가동',
        effects: [
          { type: 'block', amount: 14 },
          { type: 'applyStatus', status: 'strength', amount: 2, target: 'self' },
        ],
      },
      crush: { name: '분쇄', effects: [{ type: 'damage', amount: 24 }] },
      barrage: { name: '연속 타격', effects: [{ type: 'damage', amount: 6, times: 3 }] },
      tremor: {
        name: '지진',
        effects: [
          { type: 'damage', amount: 8 },
          { type: 'applyStatus', status: 'weak', amount: 2, target: 'target' },
        ],
      },
    },
    pattern: {
      type: 'cycle',
      opening: ['activate'],
      moves: ['barrage', 'tremor', 'crush', 'activate'],
    },
  },
];

export const ENEMIES: Readonly<Record<string, EnemyDef>> = Object.fromEntries(
  defs.map((d) => [d.id, d]),
);

/** 전투 조합 (적 id 목록) */
export const ENCOUNTERS = {
  /** 1~4층 일반 전투 */
  normal: [['slime', 'slime'], ['cultist'], ['beetle'], ['bandit']],
  /** 5층부터 일반 전투 */
  hard: [
    ['slime', 'bandit'],
    ['beetle', 'slime'],
    ['cultist', 'slime'],
    ['bandit', 'bandit'],
  ],
  elite: [['ogre'], ['shadowKnight']],
  boss: [['golem']],
} as const satisfies Record<string, readonly (readonly string[])[]>;

/** 이 층부터 어려운 일반 전투 (0부터 셈) */
export const HARD_ENCOUNTER_FLOOR = 4;
