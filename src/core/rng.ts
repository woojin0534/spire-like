// 시드 기반 난수 (mulberry32). 같은 시드 → 같은 수열.
// RngState는 상태 객체 안에 저장되어 직렬화(저장/불러오기)가 가능하다.
// 아래 함수들은 전달받은 rng를 직접 전진시키므로, reducer 안에서 복제본(draft)에만 사용한다.
import type { RngState } from './types';

export function createRng(seed: number): RngState {
  return { seed: seed >>> 0 };
}

/** [0, 1) 실수 */
export function nextFloat(rng: RngState): number {
  rng.seed = (rng.seed + 0x6d2b79f5) >>> 0;
  let t = rng.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** [min, max] 정수 */
export function nextInt(rng: RngState, min: number, max: number): number {
  return min + Math.floor(nextFloat(rng) * (max - min + 1));
}

export function pick<T>(rng: RngState, items: readonly T[]): T {
  if (items.length === 0) throw new Error('pick: 빈 배열');
  return items[nextInt(rng, 0, items.length - 1)] as T;
}

export function weightedPick<T extends string>(rng: RngState, weights: Record<T, number>): T {
  const entries = Object.entries(weights) as [T, number][];
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = nextFloat(rng) * total;
  for (const [key, w] of entries) {
    r -= w;
    if (r < 0) return key;
  }
  return entries[entries.length - 1]![0];
}

/** Fisher–Yates. 새 배열을 반환한다. */
export function shuffle<T>(rng: RngState, items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = nextInt(rng, 0, i);
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}

/** 문자열 시드를 숫자로 (FNV-1a) */
export function hashSeed(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
