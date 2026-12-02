// 밸런스 리포트: npm run sim
import { it } from 'vitest';
import { simulateRun } from '../src/sim/bot';

const RUNS = Number(process.env.SIM_RUNS ?? 300);

it(`봇 ${RUNS}판 시뮬레이션`, () => {
  const results = Array.from({ length: RUNS }, (_, i) => simulateRun(i * 2654435761 + 7));
  const wins = results.filter((r) => r.won).length;
  const deaths = new Map<string, number>();
  const floors = new Map<number, number>();
  for (const r of results) {
    if (r.won) continue;
    deaths.set(r.diedTo!, (deaths.get(r.diedTo!) ?? 0) + 1);
    floors.set(r.floor, (floors.get(r.floor) ?? 0) + 1);
  }
  const lines = [
    `승률 ${((wins / RUNS) * 100).toFixed(1)}% (${wins}/${RUNS})`,
    `평균 도달 층 ${(results.reduce((a, r) => a + r.floor, 0) / RUNS).toFixed(1)}`,
    `승리 시 평균 남은 체력 ${(
      results.filter((r) => r.won).reduce((a, r) => a + r.hp, 0) / Math.max(wins, 1)
    ).toFixed(1)}`,
    '',
    '사망 원인:',
    ...[...deaths].sort((a, b) => b[1] - a[1]).map(([k, v]) => `  ${k.padEnd(18)} ${v}`),
    '',
    '사망 층:',
    ...[...floors]
      .sort((a, b) => a[0] - b[0])
      .map(([k, v]) => `  ${String(k).padStart(2)}층 ${'#'.repeat(v)}`),
  ];
  process.stdout.write(`\n${lines.join('\n')}\n`);
});
