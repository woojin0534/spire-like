import { describe, expect, it } from 'vitest';
import { createRun, currentNode, reachableNodes, runReducer, START_HP } from '../src/core/run';
import type { MapNode, RunState } from '../src/core/types';

function enter(run: RunState, pickNode: (nodes: MapNode[]) => MapNode | undefined): RunState {
  const node = pickNode(reachableNodes(run));
  if (!node) throw new Error('이동할 노드 없음');
  return runReducer(run, { type: 'chooseNode', nodeId: node.id });
}

/** 전투 화면이면 결과를 강제로 정하고 마무리 */
function forceCombatEnd(run: RunState, phase: 'won' | 'lost', hp = 50): RunState {
  if (run.screen.type !== 'combat') throw new Error('전투 아님');
  const r = structuredClone(run);
  if (r.screen.type !== 'combat') throw new Error();
  r.screen.combat.phase = phase;
  r.screen.combat.player.hp = phase === 'lost' ? 0 : hp;
  return runReducer(r, { type: 'finishCombat' });
}

describe('런', () => {
  it('시작 상태', () => {
    const run = createRun(1);
    expect(run.hp).toBe(START_HP);
    expect(run.deck).toHaveLength(10);
    expect(run.screen).toEqual({ type: 'map' });
    expect(reachableNodes(run)).toEqual(run.map.floors[0]);
  });

  it('같은 시드 → 같은 첫 전투', () => {
    const a = enter(createRun(9), (n) => n[0]);
    const b = enter(createRun(9), (n) => n[0]);
    expect(a).toEqual(b);
  });

  it('갈 수 없는 노드는 무시한다', () => {
    const run = createRun(1);
    expect(runReducer(run, { type: 'chooseNode', nodeId: '5-0' })).toBe(run);
  });

  it('1층 노드를 고르면 전투가 시작되고, 이기면 체력이 반영된 채 맵으로', () => {
    let run = enter(createRun(1), (n) => n[0]);
    expect(run.screen.type).toBe('combat');
    expect(currentNode(run)!.floor).toBe(0);
    run = forceCombatEnd(run, 'won', 61);
    expect(run.screen).toEqual({ type: 'map' });
    expect(run.hp).toBe(61);
    // 다음 이동 후보는 현재 노드의 next
    expect(reachableNodes(run).map((n) => n.id)).toEqual(currentNode(run)!.next);
  });

  it('전투 중에는 노드를 고를 수 없다', () => {
    const run = enter(createRun(1), (n) => n[0]);
    expect(reachableNodes(run)).toEqual([]);
  });

  it('진행 중인 전투는 끝낼 수 없다', () => {
    const run = enter(createRun(1), (n) => n[0]);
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

  it('15층까지 올라가 보스를 이기면 승리', () => {
    let run = createRun(42);
    for (let floor = 0; floor < 15; floor++) {
      run = enter(run, (n) => n[0]);
      expect(currentNode(run)!.floor).toBe(floor);
      if (run.screen.type === 'combat') run = forceCombatEnd(run, 'won');
      else run = runReducer(run, { type: 'leaveNode' });
    }
    expect(run.screen).toEqual({ type: 'gameover', won: true });
    expect(run.path).toHaveLength(15);
  });

  it('일반 전투 조합은 연속으로 겹치지 않는다', () => {
    let run = createRun(3);
    let last: string | undefined;
    for (let floor = 0; floor < 14; floor++) {
      run = enter(run, (n) => n.find((x) => x.type === 'combat') ?? n[0]);
      if (run.screen.type === 'combat') {
        const enc = run.screen.combat.enemies.map((e) => e.defId).join('+');
        if (run.screen.nodeType === 'combat') {
          expect(enc).not.toBe(last);
          last = enc;
        }
        run = forceCombatEnd(run, 'won');
      } else run = runReducer(run, { type: 'leaveNode' });
    }
  });
});
