import { describe, expect, it } from 'vitest';
import { simulateRun } from '../src/sim/bot';

describe('자동 플레이 봇', () => {
  it.each(Array.from({ length: 20 }, (_, i) => i + 1))(
    '시드 %i: 런이 멈추지 않고 끝난다',
    (seed) => {
      const r = simulateRun(seed);
      expect(r.floor).toBeGreaterThan(0);
      expect(r.floor).toBeLessThanOrEqual(15);
    },
  );

  it('밸런스 가드: 단순 봇의 승률이 10~50% 사이', () => {
    // 수치를 크게 바꾸면 여기서 먼저 알 수 있다. 자세한 리포트는 npm run sim
    const results = Array.from({ length: 100 }, (_, i) => simulateRun(i * 2654435761 + 7));
    const rate = results.filter((r) => r.won).length / results.length;
    expect(rate).toBeGreaterThanOrEqual(0.1);
    expect(rate).toBeLessThanOrEqual(0.5);
  });
});
