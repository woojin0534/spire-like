// 화면 전환 컨트롤러. 런 상태는 runReducer로만 바꾸고, screen 종류에 맞는 화면을 붙인다.
import { currentNode, createRun, runReducer } from '../core/run';
import type { RunAction, RunState } from '../core/types';
import { NODE_ICON } from './art';
import { mountCombat } from './combat';
import { esc } from './dom';
import { mountMap, NODE_LABEL } from './map';
import { renderRunBar } from './runbar';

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
      case 'node':
        unmount = mountSimple(
          root,
          `${renderRunBar(run, NODE_LABEL[screen.nodeType])}
          <div class="panel node-panel">
            <div class="node-icon map-node--${screen.nodeType}">${NODE_ICON[screen.nodeType]}</div>
            <h2>${esc(NODE_LABEL[screen.nodeType])}</h2>
            <p>준비 중입니다. (마일스톤 5)</p>
            <button class="btn btn-primary" data-action="leave">지나가기</button>
          </div>`,
          { leave: () => go({ type: 'leaveNode' }) },
        );
        return;
      case 'gameover':
        unmount = mountSimple(
          root,
          `${renderRunBar(run, screen.won ? '승리' : '패배')}
          <div class="panel node-panel">
            <h2 class="${screen.won ? 'win' : 'lose'}">${screen.won ? '첨탑 정복!' : '원정 실패'}</h2>
            <p>${run.path.length}층까지 도달 · 덱 ${run.deck.length}장 · 골드 ${run.gold}</p>
            <button class="btn btn-primary" data-action="restart">새 원정 시작</button>
          </div>`,
          {
            restart: () => {
              run = createRun(randomSeed());
              show();
            },
          },
        );
        return;
    }
  }

  show();
}

/** 버튼 몇 개짜리 단순 화면. data-action 값으로 핸들러를 찾는다. Enter는 첫 번째 핸들러. */
function mountSimple(
  root: HTMLElement,
  html: string,
  handlers: Record<string, () => void>,
): () => void {
  root.innerHTML = `<div class="screen simple-screen">${html}</div>`;
  const ac = new AbortController();
  root.addEventListener(
    'click',
    (e) => {
      const a = (e.target as HTMLElement).closest<HTMLElement>('[data-action]')?.dataset.action;
      if (a && handlers[a]) handlers[a]();
    },
    { signal: ac.signal },
  );
  root.querySelector<HTMLElement>('[data-action]')?.focus();
  return () => {
    ac.abort();
    root.innerHTML = '';
  };
}
