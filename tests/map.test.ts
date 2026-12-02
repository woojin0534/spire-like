import { describe, expect, it } from 'vitest';
import { connectFloors, FLOOR_COUNT, generateMap, getNode } from '../src/core/map';
import { createRng } from '../src/core/rng';
import type { GameMap } from '../src/core/types';

const SEEDS = Array.from({ length: 50 }, (_, i) => i * 7919 + 1);

function reachableFromStart(map: GameMap): Set<string> {
  const seen = new Set<string>(map.floors[0]!.map((n) => n.id));
  for (const floor of map.floors) {
    for (const n of floor) if (seen.has(n.id)) n.next.forEach((id) => seen.add(id));
  }
  return seen;
}

describe('connectFloors', () => {
  it.each([
    [2, 4],
    [4, 2],
    [3, 3],
    [4, 1],
  ])('%i → %i: 모든 노드가 연결되고 선이 교차하지 않는다', (a, b) => {
    for (const seed of SEEDS) {
      const edges = connectFloors(createRng(seed), a, b);
      expect(new Set(edges.map(([i]) => i)).size).toBe(a);
      expect(new Set(edges.map(([, j]) => j)).size).toBe(b);
      for (const [i1, j1] of edges) {
        for (const [i2, j2] of edges) {
          // 교차: i1 < i2 인데 j1 > j2
          expect(i1 < i2 && j1 > j2).toBe(false);
        }
      }
    }
  });
});

describe('generateMap', () => {
  it('같은 시드 → 같은 맵', () => {
    expect(generateMap(123)).toEqual(generateMap(123));
    expect(generateMap(123)).not.toEqual(generateMap(124));
  });

  it.each(SEEDS)('시드 %i: 구조 규칙을 지킨다', (seed) => {
    const map = generateMap(seed);
    expect(map.floors).toHaveLength(FLOOR_COUNT);

    map.floors.forEach((floor, f) => {
      if (f === FLOOR_COUNT - 1) {
        expect(floor).toHaveLength(1);
        expect(floor[0]!.type).toBe('boss');
      } else {
        expect(floor.length).toBeGreaterThanOrEqual(2);
        expect(floor.length).toBeLessThanOrEqual(4);
        // 위층으로 가는 길이 반드시 있다
        for (const n of floor) expect(n.next.length).toBeGreaterThan(0);
      }
      for (const n of floor) {
        expect(n.x).toBeGreaterThanOrEqual(0);
        expect(n.x).toBeLessThanOrEqual(1);
        for (const id of n.next) expect(getNode(map, id)!.floor).toBe(f + 1);
      }
    });

    // 모든 노드는 1층에서 도달 가능
    const all = map.floors.flat();
    expect(reachableFromStart(map).size).toBe(all.length);

    // 층 규칙
    expect(map.floors[0]!.every((n) => n.type === 'combat')).toBe(true);
    expect(map.floors[7]!.every((n) => n.type === 'treasure')).toBe(true);
    expect(map.floors[13]!.every((n) => n.type === 'rest')).toBe(true);
    for (let f = 0; f < 4; f++) {
      expect(map.floors[f]!.some((n) => n.type === 'elite' || n.type === 'rest')).toBe(false);
    }

    // 엘리트·휴식처·상점은 연속으로 이어지지 않는다
    for (const n of all) {
      for (const id of n.next) {
        const child = getNode(map, id)!;
        if (['elite', 'shop'].includes(n.type)) expect(child.type).not.toBe(n.type);
        if (n.type === 'rest' && child.floor !== 13) expect(child.type).not.toBe('rest');
      }
    }
  });

  it('여러 시드에 걸쳐 모든 노드 종류가 등장한다', () => {
    const types = new Set(
      SEEDS.flatMap((s) =>
        generateMap(s)
          .floors.flat()
          .map((n) => n.type),
      ),
    );
    expect(types).toEqual(
      new Set(['combat', 'elite', 'rest', 'shop', 'event', 'treasure', 'boss']),
    );
  });
});
