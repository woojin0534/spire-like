// 런 전체 상태 전이: 맵 → 노드(전투 등) → 맵 … → 보스 → 게임 종료
import { STARTER_DECK } from '../data/cards';
import { ENCOUNTERS } from '../data/enemies';
import { makeDeck } from './cards';
import { combatReducer, createCombat } from './combat';
import { generateMap, getNode } from './map';
import { createRng, nextInt, pick } from './rng';
import type { MapNode, RunAction, RunState } from './types';

export const START_HP = 80;
export const START_GOLD = 99;

export function createRun(seed: number): RunState {
  const deck = makeDeck(STARTER_DECK);
  return {
    seed,
    // 맵과 런 진행이 서로의 난수 소비에 영향을 주지 않도록 시드를 나눈다
    rng: createRng(seed ^ 0x5bd1e995),
    hp: START_HP,
    maxHp: START_HP,
    gold: START_GOLD,
    deck,
    nextCardId: deck.length + 1,
    map: generateMap(seed),
    path: [],
    screen: { type: 'map' },
  };
}

export function currentNode(run: RunState): MapNode | undefined {
  const id = run.path[run.path.length - 1];
  return id ? getNode(run.map, id) : undefined;
}

/** 지금 이동할 수 있는 노드들 */
export function reachableNodes(run: RunState): MapNode[] {
  if (run.screen.type !== 'map') return [];
  const cur = currentNode(run);
  if (!cur) return run.map.floors[0] ?? [];
  return cur.next.map((id) => getNode(run.map, id)!);
}

export function runReducer(run: RunState, action: RunAction): RunState {
  switch (action.type) {
    case 'chooseNode': {
      const node = reachableNodes(run).find((n) => n.id === action.nodeId);
      if (!node) return run;
      const d = structuredClone(run);
      d.path.push(node.id);
      enterNode(d, node);
      return d;
    }
    case 'combat': {
      if (run.screen.type !== 'combat') return run;
      const combat = combatReducer(run.screen.combat, action.action);
      if (combat === run.screen.combat) return run;
      return { ...run, screen: { ...run.screen, combat } };
    }
    case 'finishCombat': {
      const s = run.screen;
      if (s.type !== 'combat' || s.combat.phase === 'player') return run;
      const d = structuredClone(run);
      d.hp = s.combat.player.hp;
      if (s.combat.phase === 'lost') d.screen = { type: 'gameover', won: false };
      else if (s.nodeType === 'boss') d.screen = { type: 'gameover', won: true };
      else d.screen = { type: 'map' }; // 보상 화면은 마일스톤 5
      return d;
    }
    case 'leaveNode': {
      if (run.screen.type !== 'node') return run;
      return { ...run, screen: { type: 'map' } };
    }
  }
}

function enterNode(d: RunState, node: MapNode): void {
  switch (node.type) {
    case 'combat':
    case 'elite':
    case 'boss': {
      const pool: readonly (readonly string[])[] =
        node.type === 'combat'
          ? ENCOUNTERS.normal.filter((e) => e.join('+') !== d.lastEncounter)
          : ENCOUNTERS[node.type];
      const enemyIds = pick(d.rng, pool);
      if (node.type === 'combat') d.lastEncounter = enemyIds.join('+');
      d.screen = {
        type: 'combat',
        nodeType: node.type,
        combat: createCombat({
          seed: nextInt(d.rng, 0, 0xffffffff),
          deck: d.deck,
          enemyIds,
          playerHp: d.hp,
          playerMaxHp: d.maxHp,
        }),
      };
      return;
    }
    default:
      d.screen = { type: 'node', nodeType: node.type };
  }
}
