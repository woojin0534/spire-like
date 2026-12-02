/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  test: {
    // npm run sim 일 때만 밸런스 시뮬레이션을 돌린다
    include:
      process.env.SIM || process.env.npm_lifecycle_event === 'sim'
        ? ['tests/**/*.sim.ts']
        : ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
