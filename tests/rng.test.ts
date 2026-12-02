import { describe, expect, it } from 'vitest';
import { createRng, hashSeed, nextFloat, nextInt, shuffle, weightedPick } from '../src/core/rng';

describe('rng', () => {
  it('같은 시드는 같은 수열을 만든다', () => {
    const a = createRng(42);
    const b = createRng(42);
    const seqA = Array.from({ length: 10 }, () => nextFloat(a));
    const seqB = Array.from({ length: 10 }, () => nextFloat(b));
    expect(seqA).toEqual(seqB);
  });

  it('다른 시드는 다른 수열을 만든다', () => {
    expect(nextFloat(createRng(1))).not.toBe(nextFloat(createRng(2)));
  });

  it('nextInt는 양 끝을 포함한 범위 안의 정수', () => {
    const rng = createRng(7);
    const seen = new Set<number>();
    for (let i = 0; i < 500; i++) {
      const n = nextInt(rng, 1, 3);
      expect(Number.isInteger(n)).toBe(true);
      seen.add(n);
    }
    expect([...seen].sort()).toEqual([1, 2, 3]);
  });

  it('shuffle은 원본을 바꾸지 않고 같은 원소를 유지한다', () => {
    const src = [1, 2, 3, 4, 5, 6];
    const out = shuffle(createRng(3), src);
    expect(src).toEqual([1, 2, 3, 4, 5, 6]);
    expect([...out].sort()).toEqual(src);
  });

  it('weightedPick은 가중치 0인 항목을 고르지 않는다', () => {
    const rng = createRng(9);
    for (let i = 0; i < 100; i++) expect(weightedPick(rng, { a: 1, b: 0 })).toBe('a');
  });

  it('hashSeed는 결정적이다', () => {
    expect(hashSeed('spire')).toBe(hashSeed('spire'));
    expect(hashSeed('spire')).not.toBe(hashSeed('spirf'));
  });
});
