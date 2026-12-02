import { describe, expect, it } from 'vitest';
import { combatReducer, createCombat } from '../src/core/combat';
import { makeDeck } from '../src/core/cards';
import { createRun, gainRelic, runReducer, SHOP_RELIC_COUNT } from '../src/core/run';
import type { RunState } from '../src/core/types';
import { STARTER_DECK } from '../src/data/cards';
import { RELICS } from '../src/data/relics';

function combatWith(relics: string[], enemyIds = ['beetle']) {
  return createCombat({
    seed: 1,
    deck: makeDeck(STARTER_DECK),
    enemyIds,
    playerHp: 80,
    playerMaxHp: 80,
    relics,
  });
}

describe('유물 데이터', () => {
  it('6~8개, 모든 유물에 발동 조건이 있다', () => {
    const all = Object.values(RELICS);
    expect(all.length).toBeGreaterThanOrEqual(6);
    expect(all.length).toBeLessThanOrEqual(8);
    for (const r of all) expect(r.triggers.length).toBeGreaterThan(0);
  });
});

describe('전투 중 유물', () => {
  it('철갑 방패: 첫 턴에만 방어도 8', () => {
    let s = combatWith(['ironShield']);
    expect(s.player.block).toBe(8);
    expect(s.events).toContainEqual({ kind: 'relic', relicId: 'ironShield' });
    s = combatReducer(s, { type: 'endTurn' }); // 벌레: 웅크리기
    expect(s.player.block).toBe(0);
  });

  it('모래시계: 3턴째에 에너지 4', () => {
    let s = combatWith(['hourglass']);
    expect(s.player.energy).toBe(3);
    s = combatReducer(s, { type: 'endTurn' });
    expect(s.player.energy).toBe(3);
    s = combatReducer(s, { type: 'endTurn' });
    expect(s.turn).toBe(3);
    expect(s.player.energy).toBe(4);
  });

  it('분노의 가면·가죽 장화: 힘·민첩 +1', () => {
    const s = combatWith(['rageMask', 'leatherBoots']);
    expect(s.player.statuses).toEqual({ strength: 1, dexterity: 1 });
  });

  it('준비의 두루마리: 첫 턴 7장', () => {
    expect(combatWith(['prepScroll']).hand).toHaveLength(7);
    const s = combatReducer(combatWith(['prepScroll']), { type: 'endTurn' });
    expect(s.hand).toHaveLength(5);
  });

  it('저주 인형: 모든 적에게 취약 1', () => {
    const s = combatWith(['hexDoll'], ['slime', 'slime']);
    for (const e of s.enemies) expect(e.statuses.vulnerable).toBe(1);
  });

  it('유물이 없으면 아무 일도 없다', () => {
    const s = combatWith([]);
    expect(s.player.block).toBe(0);
    expect(s.events.some((e) => e.kind === 'relic')).toBe(false);
  });
});

/** 전투 화면에서 결과를 강제로 승리로 */
function winCombat(run: RunState, hp = 50): RunState {
  const r = structuredClone(run);
  if (r.screen.type !== 'combat') throw new Error('전투 아님');
  r.screen.combat.phase = 'won';
  r.screen.combat.player.hp = hp;
  return runReducer(r, { type: 'finishCombat' });
}

/** 지정 종류 노드를 1층에 둔 런 */
function runWithFirstNode(type: 'elite' | 'treasure' | 'shop' | 'combat', seed = 1): RunState {
  const run = createRun(seed);
  run.map.floors[0]![0]!.type = type;
  return runReducer(run, { type: 'chooseNode', nodeId: '0-0' });
}

describe('런과 유물', () => {
  it('엘리트를 이기면 유물을 얻는다', () => {
    const run = winCombat(runWithFirstNode('elite'));
    if (run.screen.type !== 'reward') throw new Error();
    expect(run.screen.relic).toBeDefined();
    expect(run.relics).toEqual([run.screen.relic]);
  });

  it('일반 전투는 유물을 주지 않는다', () => {
    const run = winCombat(runWithFirstNode('combat'));
    if (run.screen.type !== 'reward') throw new Error();
    expect(run.screen.relic).toBeUndefined();
    expect(run.relics).toEqual([]);
  });

  it('전투에 런의 유물이 전달된다', () => {
    const run = createRun(1);
    run.relics = ['ironShield'];
    const next = runReducer(run, { type: 'chooseNode', nodeId: '0-0' });
    if (next.screen.type !== 'combat') throw new Error();
    expect(next.screen.combat.player.block).toBe(8);
  });

  it('타오르는 심장: 승리 후 체력 6 회복', () => {
    let run = createRun(1);
    run.relics = ['burningHeart'];
    run = winCombat(runReducer(run, { type: 'chooseNode', nodeId: '0-0' }), 50);
    expect(run.hp).toBe(56);
  });

  it('거인의 심장: 얻는 즉시 최대 체력 +10', () => {
    const run = createRun(1);
    gainRelic(run, 'giantHeart');
    expect([run.hp, run.maxHp]).toEqual([90, 90]);
    gainRelic(run, 'giantHeart'); // 중복 획득 없음
    expect(run.maxHp).toBe(90);
  });

  it('보물 상자는 유물을 준다, 다 모았으면 골드', () => {
    const run = runWithFirstNode('treasure');
    if (run.screen.type !== 'treasure') throw new Error();
    expect(run.relics).toEqual([run.screen.relic]);

    const full = createRun(1);
    full.relics = Object.keys(RELICS);
    full.map.floors[0]![0]!.type = 'treasure';
    const next = runReducer(full, { type: 'chooseNode', nodeId: '0-0' });
    if (next.screen.type !== 'treasure') throw new Error();
    expect(next.screen.relic).toBeUndefined();
    expect(next.gold).toBeGreaterThan(full.gold);
  });

  it('상점 유물: 보유하지 않은 서로 다른 유물, 구매하면 획득', () => {
    const start = createRun(1);
    start.relics = ['ironShield'];
    start.gold = 999;
    start.map.floors[0]![0]!.type = 'shop';
    const run = runReducer(start, { type: 'chooseNode', nodeId: '0-0' });
    if (run.screen.type !== 'shop') throw new Error();
    const ids = run.screen.relics.map((r) => r.relicId);
    expect(ids).toHaveLength(SHOP_RELIC_COUNT);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain('ironShield');

    const price = run.screen.relics[0]!.price;
    const bought = runReducer(run, { type: 'buyRelic', index: 0 });
    expect(bought.relics).toContain(ids[0]);
    expect(bought.gold).toBe(999 - price);
    expect(runReducer(bought, { type: 'buyRelic', index: 0 })).toBe(bought);
  });

  it('골드가 부족하면 유물을 살 수 없다', () => {
    const start = createRun(1);
    start.gold = 10;
    start.map.floors[0]![0]!.type = 'shop';
    const run = runReducer(start, { type: 'chooseNode', nodeId: '0-0' });
    expect(runReducer(run, { type: 'buyRelic', index: 0 })).toBe(run);
  });
});
