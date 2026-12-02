// 층별 노드 맵 생성. 같은 시드 → 같은 맵.
import { createRng, nextFloat, nextInt, weightedPick } from './rng';
import type { GameMap, MapNode, NodeType, RngState } from './types';

export const FLOOR_COUNT = 15;
const MIN_NODES = 2;
const MAX_NODES = 4;
/** 엘리트·휴식처가 처음 나올 수 있는 층 (0부터 셈) */
const SPECIAL_MIN_FLOOR = 4;
const TREASURE_FLOOR = 7;
const REST_BEFORE_BOSS_FLOOR = FLOOR_COUNT - 2;
const BOSS_FLOOR = FLOOR_COUNT - 1;

const BASE_WEIGHTS: Record<Exclude<NodeType, 'boss' | 'treasure'>, number> = {
  combat: 46,
  event: 22,
  elite: 10,
  rest: 12,
  shop: 10,
};

/** 연속해서 나오면 안 되는 종류 */
const NO_REPEAT: ReadonlySet<NodeType> = new Set(['elite', 'rest', 'shop']);

export function nodeId(floor: number, col: number): string {
  return `${floor}-${col}`;
}

export function getNode(map: GameMap, id: string): MapNode | undefined {
  const [f, c] = id.split('-').map(Number);
  return map.floors[f!]?.[c!];
}

/**
 * 두 층을 교차 없이 연결한다.
 * (0,0)에서 시작해 위층/아래층 인덱스를 단조 증가시키며 (a-1,b-1)까지 계단식으로 이어서,
 * 모든 노드가 최소 하나의 연결을 갖고 선이 서로 엇갈리지 않는다.
 */
export function connectFloors(rng: RngState, lower: number, upper: number): [number, number][] {
  const edges: [number, number][] = [[0, 0]];
  let i = 0;
  let j = 0;
  while (i < lower - 1 || j < upper - 1) {
    const canI = i < lower - 1;
    const canJ = j < upper - 1;
    const r = nextFloat(rng);
    if (canI && canJ && r < 0.4) {
      i++;
      j++;
    } else if (canI && (!canJ || r < 0.7)) i++;
    else j++;
    edges.push([i, j]);
  }
  return edges;
}

function pickType(rng: RngState, floor: number, parentTypes: readonly NodeType[]): NodeType {
  if (floor === 0) return 'combat';
  if (floor === TREASURE_FLOOR) return 'treasure';
  if (floor === REST_BEFORE_BOSS_FLOOR) return 'rest';
  if (floor === BOSS_FLOOR) return 'boss';
  const weights: Partial<Record<NodeType, number>> = { ...BASE_WEIGHTS };
  if (floor < SPECIAL_MIN_FLOOR) {
    delete weights.elite;
    delete weights.rest;
  }
  // 보스 직전 휴식처 바로 앞에는 휴식처를 두지 않는다
  if (floor === REST_BEFORE_BOSS_FLOOR - 1) delete weights.rest;
  for (const t of parentTypes) if (NO_REPEAT.has(t)) delete weights[t];
  return weightedPick(rng, weights as Record<NodeType, number>);
}

export function generateMap(seed: number): GameMap {
  const rng = createRng(seed);
  const floors: MapNode[][] = [];
  for (let f = 0; f < FLOOR_COUNT; f++) {
    const count = f === BOSS_FLOOR ? 1 : nextInt(rng, MIN_NODES, MAX_NODES);
    floors.push(
      Array.from({ length: count }, (_, c) => ({
        id: nodeId(f, c),
        floor: f,
        col: c,
        // 가로 위치 0~1. 균등 배치 + 약간의 흔들림
        x:
          count === 1
            ? 0.5
            : Math.min(0.95, Math.max(0.05, (c + 0.5) / count + (nextFloat(rng) - 0.5) * 0.06)),
        type: 'combat' as NodeType,
        next: [],
      })),
    );
  }

  for (let f = 0; f < FLOOR_COUNT - 1; f++) {
    const lower = floors[f]!;
    const upper = floors[f + 1]!;
    for (const [i, j] of connectFloors(rng, lower.length, upper.length)) {
      lower[i]!.next.push(upper[j]!.id);
    }
  }

  // 종류는 아래층부터 정해서 부모 종류를 참고한다
  for (let f = 0; f < FLOOR_COUNT; f++) {
    for (const node of floors[f]!) {
      const parents = f === 0 ? [] : floors[f - 1]!.filter((p) => p.next.includes(node.id));
      node.type = pickType(
        rng,
        f,
        parents.map((p) => p.type),
      );
    }
  }
  return { floors };
}
