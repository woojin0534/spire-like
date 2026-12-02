// 화면 전환 컨트롤러. 런 상태는 runReducer로만 바꾸고, screen 종류에 맞는 화면을 붙인다.
import { createRun, currentNode, runReducer } from '../core/run';
import type { RunAction, RunState } from '../core/types';
import { mountCombat } from './combat';
import { mountMap, NODE_LABEL } from './map';
import {
  mountEvent,
  mountGameOver,
  mountRest,
  mountReward,
  mountShop,
  mountTreasure,
} from './screens';

export function randomSeed(): number {
  return (Math.random() * 0xffffffff) >>> 0;
}

export function startApp(root: HTMLElement, seed = randomSeed()): void {
  let run: RunState = createRun(seed);
  let unmount: (() => void) | null = null;

  /** 상태가 바뀌었으면 true */
  function apply(action: RunAction): boolean {
    const next = runReducer(run, action);
    if (next === run) return false;
    run = next;
    return true;
  }

  function go(action: RunAction): void {
    if (apply(action)) show();
  }

  function show(): void {
    unmount?.();
    unmount = null;
    window.scrollTo(0, 0);
    const screen = run.screen;
    switch (screen.type) {
      case 'map':
        unmount = mountMap(root, { run, onChoose: (nodeId) => go({ type: 'chooseNode', nodeId }) });
        return;
      case 'combat': {
        const floor = (currentNode(run)?.floor ?? 0) + 1;
        unmount = mountCombat(root, {
          initial: screen.combat,
          title: `${floor}층 · ${NODE_LABEL[screen.nodeType]}`,
          dispatch: (state, action) => {
            apply({ type: 'combat', action });
            return run.screen.type === 'combat' ? run.screen.combat : state;
          },
          onFinish: () => go({ type: 'finishCombat' }),
        });
        return;
      }
      case 'reward':
        unmount = mountReward(root, run, go);
        return;
      case 'rest':
        unmount = mountRest(root, run, go);
        return;
      case 'shop':
        unmount = mountShop(root, run, go);
        return;
      case 'event':
        unmount = mountEvent(root, run, go);
        return;
      case 'treasure':
        unmount = mountTreasure(root, run, go);
        return;
      case 'gameover':
        unmount = mountGameOver(root, run, () => {
          run = createRun(randomSeed());
          show();
        });
        return;
    }
  }

  show();

  // 개발 모드 전용: 콘솔에서 화면을 바로 띄워 확인할 수 있게 한다
  if (import.meta.env.DEV) {
    Object.assign(window, {
      __run: {
        get: () => run,
        set: (patch: Partial<RunState>) => {
          run = { ...run, ...patch };
          show();
        },
      },
    });
  }
}
