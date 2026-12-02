// 화면 전환 컨트롤러. 런 상태는 runReducer로만 바꾸고, screen 종류에 맞는 화면을 붙인다.
// 상태가 바뀔 때마다 자동 저장하고, 게임이 끝나면 저장을 지운다.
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
  mountTitle,
  mountTreasure,
} from './screens';
import { play, type Sfx } from './sfx';
import { clearRun, loadRun, saveRun } from './storage';

/** 런 액션별 효과음 */
const ACTION_SFX: Partial<Record<RunAction['type'], Sfx>> = {
  chooseNode: 'step',
  takeRewardCard: 'card',
  buyCard: 'coin',
  buyRelic: 'coin',
  removeCard: 'burn',
  restHeal: 'heal',
  restUpgrade: 'upgrade',
  eventChoice: 'step',
  leave: 'step',
};

export function randomSeed(): number {
  return (Math.random() * 0xffffffff) >>> 0;
}

export function startApp(root: HTMLElement): void {
  let run: RunState | null = null;
  let unmount: (() => void) | null = null;

  function persist(): void {
    if (!run) return;
    if (run.screen.type === 'gameover') clearRun();
    else saveRun(run);
  }

  /** 상태가 바뀌었으면 true */
  function apply(action: RunAction): boolean {
    if (!run) return false;
    const next = runReducer(run, action);
    if (next === run) return false;
    run = next;
    persist();
    return true;
  }

  function go(action: RunAction): void {
    if (!apply(action)) return;
    const sound = ACTION_SFX[action.type];
    if (sound) play(sound);
    show();
  }

  function startNew(seed = randomSeed()): void {
    run = createRun(seed);
    persist();
    show();
  }

  function swap(next: () => () => void): void {
    unmount?.();
    unmount = null;
    window.scrollTo(0, 0);
    unmount = next();
  }

  function showTitle(): void {
    run = null;
    swap(() =>
      mountTitle(root, {
        saved: loadRun(),
        onContinue: () => {
          run = loadRun();
          if (run) show();
          else showTitle();
        },
        onNew: startNew,
      }),
    );
  }

  function show(): void {
    const r = run;
    if (!r) return showTitle();
    const screen = r.screen;
    switch (screen.type) {
      case 'map':
        return swap(() =>
          mountMap(root, { run: r, onChoose: (nodeId) => go({ type: 'chooseNode', nodeId }) }),
        );
      case 'combat': {
        const floor = (currentNode(r)?.floor ?? 0) + 1;
        return swap(() =>
          mountCombat(root, {
            initial: screen.combat,
            title: `${floor}층 · ${NODE_LABEL[screen.nodeType]}`,
            dispatch: (state, action) => {
              apply({ type: 'combat', action });
              return run?.screen.type === 'combat' ? run.screen.combat : state;
            },
            onFinish: () => go({ type: 'finishCombat' }),
          }),
        );
      }
      case 'reward':
        return swap(() => mountReward(root, r, go));
      case 'rest':
        return swap(() => mountRest(root, r, go));
      case 'shop':
        return swap(() => mountShop(root, r, go));
      case 'event':
        return swap(() => mountEvent(root, r, go));
      case 'treasure':
        return swap(() => mountTreasure(root, r, go));
      case 'gameover':
        return swap(() => mountGameOver(root, r, { onRestart: startNew, onTitle: showTitle }));
    }
  }

  showTitle();

  // 개발 모드 전용: 콘솔에서 화면을 바로 띄워 확인할 수 있게 한다
  if (import.meta.env.DEV) {
    Object.assign(window, {
      __run: {
        get: () => run,
        set: (patch: Partial<RunState>) => {
          run = { ...(run ?? createRun(randomSeed())), ...patch };
          persist();
          show();
        },
      },
    });
  }
}
