import type { EventDef } from '../core/types';

const defs: EventDef[] = [
  {
    id: 'wanderingSmith',
    title: '떠돌이 대장장이',
    text: '모루를 짊어진 노인이 길가에 앉아 있다. "골드만 주면 자네 장비를 손봐 주지."',
    options: [
      {
        label: '골드 40을 내고 맡긴다',
        requires: { gold: 40 },
        effects: [
          { type: 'gold', amount: -40 },
          { type: 'upgradeRandom', count: 2 },
        ],
        outcome: '노인의 망치질이 끝나자 무기가 한결 가벼워졌다.',
      },
      { label: '그냥 지나간다', effects: [], outcome: '노인은 어깨를 으쓱했다.' },
    ],
  },
  {
    id: 'bloodAltar',
    title: '피의 제단',
    text: '검붉게 물든 제단이 낮게 웅웅거린다. 무언가를 바치면 응답할 것 같다.',
    options: [
      {
        label: '피를 바친다',
        effects: [
          { type: 'hp', amount: -10 },
          { type: 'addCard', rarity: 'rare' },
        ],
        outcome: '제단이 피를 삼키고, 손에 낯선 힘이 남았다.',
      },
      {
        label: '기도한다',
        effects: [{ type: 'hp', amount: 12 }],
        outcome: '따뜻한 기운이 상처를 감싼다.',
      },
    ],
  },
  {
    id: 'goldenIdol',
    title: '황금 우상',
    text: '덫이 가득한 방 한가운데 황금 우상이 놓여 있다.',
    options: [
      {
        label: '우상을 낚아챈다',
        effects: [
          { type: 'gold', amount: 70 },
          { type: 'hp', amount: -8 },
        ],
        outcome: '천장에서 떨어진 돌에 맞았지만 우상은 손에 넣었다.',
      },
      { label: '건드리지 않는다', effects: [], outcome: '현명한 선택일지도 모른다.' },
    ],
  },
  {
    id: 'spring',
    title: '맑은 샘',
    text: '바위 틈에서 맑은 물이 솟는다. 바닥에는 동전 몇 닢이 반짝인다.',
    options: [
      {
        label: '물을 마신다',
        effects: [{ type: 'hp', amount: 20 }],
        outcome: '목을 축이자 기운이 돌아왔다.',
      },
      {
        label: '동전을 던지고 소원을 빈다',
        requires: { gold: 25 },
        effects: [
          { type: 'gold', amount: -25 },
          { type: 'maxHp', amount: 7 },
        ],
        outcome: '샘이 은은하게 빛났다. 몸이 단단해진 느낌이다.',
      },
    ],
  },
  {
    id: 'gambler',
    title: '해골 도박꾼',
    text: '해골이 주사위를 흔든다. "한 판 어때? 이기면 두 배, 지면 꽝이지."',
    options: [
      {
        label: '골드 40을 건다',
        requires: { gold: 40 },
        effects: [
          {
            type: 'chance',
            chance: 0.5,
            success: [{ type: 'gold', amount: 40 }],
            fail: [{ type: 'gold', amount: -40 }],
          },
        ],
      },
      { label: '사양한다', effects: [], outcome: '해골이 덜그럭거리며 웃었다.' },
    ],
  },
  {
    id: 'woundedKnight',
    title: '쓰러진 기사',
    text: '갑옷이 부서진 기사가 벽에 기대 있다. "이 검술… 자네에게 전해 주겠네."',
    options: [
      {
        label: '상처를 돌봐 준다 (체력 6 잃음)',
        effects: [
          { type: 'hp', amount: -6 },
          { type: 'addCard' },
          { type: 'upgradeRandom', count: 1 },
        ],
        outcome: '기사는 고맙다며 기술 하나를 가르쳐 주었다.',
      },
      { label: '못 본 척한다', effects: [], outcome: '등 뒤로 기침 소리가 들렸다.' },
    ],
  },
];

export const EVENTS: Readonly<Record<string, EventDef>> = Object.fromEntries(
  defs.map((d) => [d.id, d]),
);
