import { describe, expect, it } from 'vitest';
import {
  applyRunEffects,
  createRun,
  currentNode,
  reachableNodes,
  restHealAmount,
  runReducer,
  SHOP_REMOVE_PRICE,
  START_GOLD,
  START_HP,
} from '../src/core/run';
import { CARDS } from '../src/data/cards';
import { EVENTS } from '../src/data/events';
import type { MapNode, RunScreen, RunState } from '../src/core/types';

function enter(run: RunState, pickNode: (nodes: MapNode[]) => MapNode | undefined): RunState {
  const node = pickNode(reachableNodes(run));
  if (!node) throw new Error('이동할 노드 없음');
  return runReducer(run, { type: 'chooseNode', nodeId: node.id });
}

/** 특정 화면을 직접 띄운 상태 (노드 이동 없이 화면 규칙만 시험) */
function withScreen(screen: RunScreen, patch: Partial<RunState> = {}): RunState {
  return { ...createRun(1), ...patch, screen };
}

/** 전투 화면이면 결과를 강제로 정하고 마무리 */
function forceCombatEnd(run: RunState, phase: 'won' | 'lost', hp = 50): RunState {
  const r = structuredClone(run);
  if (r.screen.type !== 'combat') throw new Error('전투 아님');
  r.screen.combat.phase = phase;
  r.screen.combat.player.hp = phase === 'lost' ? 0 : hp;
  return runReducer(r, { type: 'finishCombat' });
}

/** 어떤 노드든 가장 단순하게 통과시켜 맵으로 돌아온다 */
function passNode(run: RunState): RunState {
  switch (run.screen.type) {
    case 'combat':
      run = forceCombatEnd(run, 'won');
      return run.screen.type === 'reward' ? runReducer(run, { type: 'leave' }) : run;
    case 'rest':
      return runReducer(run, { type: 'restHeal' });
    case 'event':
      run = runReducer(run, {
        type: 'eventChoice',
        index: run.screen.eventId === 'gambler' ? 1 : 0,
      });
      return run.screen.type === 'event' ? runReducer(run, { type: 'leave' }) : run;
    default:
      return runReducer(run, { type: 'leave' });
  }
}

describe('런 진행', () => {
  it('시작 상태', () => {
    const run = createRun(1);
    expect(run.hp).toBe(START_HP);
    expect(run.gold).toBe(START_GOLD);
    expect(run.deck).toHaveLength(10);
    expect(run.screen).toEqual({ type: 'map' });
    expect(reachableNodes(run)).toEqual(run.map.floors[0]);
  });

  it('같은 시드 → 같은 첫 전투', () => {
    expect(enter(createRun(9), (n) => n[0])).toEqual(enter(createRun(9), (n) => n[0]));
  });

  it('갈 수 없는 노드는 무시한다', () => {
    const run = createRun(1);
    expect(runReducer(run, { type: 'chooseNode', nodeId: '5-0' })).toBe(run);
  });

  it('전투 중에는 노드를 고를 수 없고, 진행 중인 전투는 끝낼 수 없다', () => {
    const run = enter(createRun(1), (n) => n[0]);
    expect(reachableNodes(run)).toEqual([]);
    expect(runReducer(run, { type: 'finishCombat' })).toBe(run);
  });

  it('전투 액션은 전투 reducer로 전달된다', () => {
    const run = enter(createRun(1), (n) => n[0]);
    const next = runReducer(run, { type: 'combat', action: { type: 'endTurn' } });
    if (next.screen.type !== 'combat') throw new Error();
    expect(next.screen.combat.turn).toBe(2);
  });

  it('패배하면 게임 오버', () => {
    const run = forceCombatEnd(
      enter(createRun(1), (n) => n[0]),
      'lost',
    );
    expect(run.screen).toEqual({ type: 'gameover', won: false });
    expect(runReducer(run, { type: 'chooseNode', nodeId: '1-0' })).toBe(run);
  });

  it.each([1, 2, 3, 42, 777])('시드 %i: 15층까지 올라가 보스를 이기면 승리', (seed) => {
    let run = createRun(seed);
    for (let floor = 0; floor < 15; floor++) {
      run = enter(run, (n) => n[0]);
      expect(currentNode(run)!.floor).toBe(floor);
      run = passNode(run);
    }
    expect(run.screen).toEqual({ type: 'gameover', won: true });
    expect(run.path).toHaveLength(15);
  });

  it('일반 전투 조합은 연속으로 겹치지 않는다', () => {
    let run = createRun(3);
    let last: string | undefined;
    for (let floor = 0; floor < 14; floor++) {
      run = enter(run, (n) => n.find((x) => x.type === 'combat') ?? n[0]);
      if (run.screen.type === 'combat' && run.screen.nodeType === 'combat') {
        const enc = run.screen.combat.enemies.map((e) => e.defId).join('+');
        expect(enc).not.toBe(last);
        last = enc;
      }
      run = passNode(run);
    }
  });
});

describe('전투 보상', () => {
  it('승리하면 골드가 들어오고 서로 다른 카드 3장이 제시된다', () => {
    const run = forceCombatEnd(
      enter(createRun(1), (n) => n[0]),
      'won',
      61,
    );
    expect(run.hp).toBe(61);
    if (run.screen.type !== 'reward') throw new Error();
    expect(run.screen.gold).toBeGreaterThanOrEqual(12);
    expect(run.gold).toBe(START_GOLD + run.screen.gold);
    expect(new Set(run.screen.cards).size).toBe(3);
    for (const id of run.screen.cards) expect(CARDS[id]!.rarity).not.toBe('starter');
  });

  it('카드를 고르면 덱에 추가되고 맵으로', () => {
    const run = forceCombatEnd(
      enter(createRun(1), (n) => n[0]),
      'won',
    );
    if (run.screen.type !== 'reward') throw new Error();
    const picked = run.screen.cards[1]!;
    const next = runReducer(run, { type: 'takeRewardCard', index: 1 });
    expect(next.deck).toHaveLength(11);
    expect(next.deck.at(-1)).toMatchObject({ defId: picked, upgraded: false });
    expect(new Set(next.deck.map((c) => c.uid)).size).toBe(11);
    expect(next.screen).toEqual({ type: 'map' });
  });

  it('건너뛰면 덱은 그대로', () => {
    const run = forceCombatEnd(
      enter(createRun(1), (n) => n[0]),
      'won',
    );
    const next = runReducer(run, { type: 'leave' });
    expect(next.deck).toHaveLength(10);
    expect(next.screen).toEqual({ type: 'map' });
  });

  it('잘못된 인덱스는 무시', () => {
    const run = withScreen({ type: 'reward', gold: 10, cards: ['cleave'] });
    expect(runReducer(run, { type: 'takeRewardCard', index: 5 })).toBe(run);
  });
});

describe('휴식처', () => {
  it('최대 체력의 30%를 회복한다', () => {
    const run = withScreen({ type: 'rest' }, { hp: 30 });
    const next = runReducer(run, { type: 'restHeal' });
    expect(next.hp).toBe(54);
    expect(next.screen).toEqual({ type: 'map' });
  });

  it('최대 체력을 넘지 않는다', () => {
    const run = withScreen({ type: 'rest' }, { hp: 75 });
    expect(restHealAmount(run)).toBe(5);
    expect(runReducer(run, { type: 'restHeal' }).hp).toBe(80);
  });

  it('카드 강화', () => {
    const run = withScreen({ type: 'rest' });
    const next = runReducer(run, { type: 'restUpgrade', cardUid: 'c10' });
    expect(next.deck.find((c) => c.uid === 'c10')!.upgraded).toBe(true);
    expect(next.screen).toEqual({ type: 'map' });
    // 이미 강화된 카드는 다시 강화할 수 없다
    const again = { ...next, screen: { type: 'rest' as const } };
    expect(runReducer(again, { type: 'restUpgrade', cardUid: 'c10' })).toBe(again);
  });
});

describe('상점', () => {
  const shop = (gold = 200) =>
    withScreen(
      {
        type: 'shop',
        cards: [
          { defId: 'cleave', price: 50, sold: false },
          { defId: 'inflame', price: 150, sold: false },
        ],
        relics: [],
        removePrice: SHOP_REMOVE_PRICE,
        removeUsed: false,
      },
      { gold },
    );

  it('카드 구매: 골드 차감, 덱 추가, 품절', () => {
    const next = runReducer(shop(), { type: 'buyCard', index: 0 });
    expect(next.gold).toBe(150);
    expect(next.deck.at(-1)!.defId).toBe('cleave');
    if (next.screen.type !== 'shop') throw new Error();
    expect(next.screen.cards[0]!.sold).toBe(true);
    expect(runReducer(next, { type: 'buyCard', index: 0 })).toBe(next);
  });

  it('골드가 부족하면 살 수 없다', () => {
    const run = shop(100);
    expect(runReducer(run, { type: 'buyCard', index: 1 })).toBe(run);
  });

  it('카드 제거는 한 번만', () => {
    const next = runReducer(shop(), { type: 'removeCard', cardUid: 'c1' });
    expect(next.deck).toHaveLength(9);
    expect(next.deck.some((c) => c.uid === 'c1')).toBe(false);
    expect(next.gold).toBe(200 - SHOP_REMOVE_PRICE);
    expect(runReducer(next, { type: 'removeCard', cardUid: 'c2' })).toBe(next);
  });

  it('상점 진입 시 일반 4장 + 희귀 1장, 가격은 등급에 맞게', () => {
    for (let seed = 1; seed < 40; seed++) {
      let run = createRun(seed);
      // 상점이 나올 때까지 진행
      for (let f = 0; f < 14 && run.screen.type !== 'shop'; f++) {
        run = enter(run, (n) => n.find((x) => x.type === 'shop') ?? n[0]);
        if (run.screen.type !== 'shop') run = passNode(run);
      }
      if (run.screen.type !== 'shop') continue;
      const cards = run.screen.cards;
      expect(cards).toHaveLength(5);
      const rarities = cards.map((c) => CARDS[c.defId]!.rarity);
      expect(rarities.filter((r) => r === 'rare')).toHaveLength(1);
      for (const c of cards) {
        if (CARDS[c.defId]!.rarity === 'rare') expect(c.price).toBeGreaterThanOrEqual(130);
        else expect(c.price).toBeLessThanOrEqual(60);
      }
      return;
    }
    throw new Error('상점을 찾지 못함');
  });
});

describe('이벤트', () => {
  it.each(Object.keys(EVENTS))('%s: 모든 선택지가 처리된다', (eventId) => {
    EVENTS[eventId]!.options.forEach((_, index) => {
      const run = withScreen({ type: 'event', eventId }, { gold: 100, hp: 50 });
      const next = runReducer(run, { type: 'eventChoice', index });
      if (next.screen.type !== 'event') throw new Error();
      expect(next.screen.result!.length).toBeGreaterThan(0);
      // 선택은 한 번만
      expect(runReducer(next, { type: 'eventChoice', index })).toBe(next);
      expect(runReducer(next, { type: 'leave' }).screen).toEqual({ type: 'map' });
    });
  });

  it('선택 전에는 떠날 수 없다', () => {
    const run = withScreen({ type: 'event', eventId: 'goldenIdol' });
    expect(runReducer(run, { type: 'leave' })).toBe(run);
  });

  it('조건을 만족하지 못하면 선택할 수 없다', () => {
    const run = withScreen({ type: 'event', eventId: 'wanderingSmith' }, { gold: 10 });
    expect(runReducer(run, { type: 'eventChoice', index: 0 })).toBe(run);
  });

  it('체력이 0이 되면 게임 오버', () => {
    const run = withScreen({ type: 'event', eventId: 'bloodAltar' }, { hp: 5 });
    expect(runReducer(run, { type: 'eventChoice', index: 0 }).screen).toEqual({
      type: 'gameover',
      won: false,
    });
  });

  it('같은 런에서 이벤트가 겹치지 않는다 (모두 볼 때까지)', () => {
    const run = createRun(5);
    const seen = new Set<string>();
    let r = run;
    for (let i = 0; i < Object.keys(EVENTS).length; i++) {
      // 이벤트 노드에 들어간 상황을 흉내: enterNode는 내부 함수라 seenEvents로 확인
      r = { ...r, screen: { type: 'map' }, path: [], map: forceEventStart(r) };
      r = runReducer(r, { type: 'chooseNode', nodeId: '0-0' });
      if (r.screen.type !== 'event') throw new Error();
      expect(seen.has(r.screen.eventId)).toBe(false);
      seen.add(r.screen.eventId);
    }
  });
});

/** 1층 첫 노드를 이벤트로 바꾼 맵 */
function forceEventStart(run: RunState) {
  const map = structuredClone(run.map);
  map.floors[0]![0]!.type = 'event';
  return map;
}

describe('런 효과', () => {
  it('골드는 0 아래로 내려가지 않는다', () => {
    const d = { ...createRun(1), gold: 10 };
    expect(applyRunEffects(d, [{ type: 'gold', amount: -40 }])).toEqual(['골드 -10']);
    expect(d.gold).toBe(0);
  });

  it('최대 체력 증가는 현재 체력도 올린다', () => {
    const d = { ...createRun(1), hp: 50 };
    applyRunEffects(d, [{ type: 'maxHp', amount: 7 }]);
    expect([d.hp, d.maxHp]).toEqual([57, 87]);
  });

  it('무작위 강화는 강화되지 않은 카드만 고른다', () => {
    const d = createRun(1);
    d.deck.forEach((c, i) => (c.upgraded = i > 0));
    applyRunEffects(d, [{ type: 'upgradeRandom', count: 2 }]);
    expect(d.deck.every((c) => c.upgraded)).toBe(true);
  });
});
