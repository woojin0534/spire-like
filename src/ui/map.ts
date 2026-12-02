// 맵 화면. 아래(1층)에서 위(보스)로 올라간다.
import { getNode } from '../core/map';
import { currentNode, reachableNodes } from '../core/run';
import type { MapNode, NodeType, RunState } from '../core/types';
import { NODE_ICON } from './art';
import { esc } from './dom';
import { renderRunBar } from './runbar';

export const NODE_LABEL: Record<NodeType, string> = {
  combat: '전투',
  elite: '엘리트',
  rest: '휴식처',
  shop: '상점',
  event: '이벤트',
  treasure: '보물',
  boss: '보스',
};

const ROW = 72; // 층 간격(px)
const PAD = 48;

export interface MapScreenOptions {
  run: RunState;
  onChoose: (nodeId: string) => void;
}

export function mountMap(root: HTMLElement, opts: MapScreenOptions): () => void {
  const { run } = opts;
  const floors = run.map.floors;
  const height = PAD * 2 + (floors.length - 1) * ROW;
  const yOf = (n: MapNode) => height - PAD - n.floor * ROW;
  const reachable = reachableNodes(run);
  const reachableIds = new Set(reachable.map((n) => n.id));
  const visited = new Set(run.path);
  const cur = currentNode(run);
  const onPath = new Set(run.path.slice(1).map((id, i) => `${run.path[i]}>${id}`));

  const edges = floors
    .flat()
    .flatMap((n) =>
      n.next.map((id) => {
        const m = getNode(run.map, id)!;
        const cls = onPath.has(`${n.id}>${m.id}`)
          ? 'edge is-path'
          : n.id === cur?.id
            ? 'edge is-next'
            : 'edge';
        return `<line class="${cls}" x1="${n.x * 100}" y1="${yOf(n)}" x2="${m.x * 100}" y2="${yOf(m)}"/>`;
      }),
    )
    .join('');

  const nodes = floors
    .flat()
    .map((n) => {
      const state = reachableIds.has(n.id)
        ? 'is-reachable'
        : n.id === cur?.id
          ? 'is-current'
          : visited.has(n.id)
            ? 'is-visited'
            : '';
      const key = reachable.indexOf(n);
      const label = `${n.floor + 1}층 ${NODE_LABEL[n.type]}`;
      return `
        <button class="map-node map-node--${n.type} ${state}" data-node="${n.id}"
          style="left:${n.x * 100}%;top:${yOf(n)}px" ${reachableIds.has(n.id) ? '' : 'tabindex="-1"'}
          aria-label="${esc(label)}${reachableIds.has(n.id) ? ' (이동 가능)' : ''}" title="${esc(label)}">
          ${NODE_ICON[n.type]}
          ${key >= 0 && key < 9 ? `<kbd class="node-key">${key + 1}</kbd>` : ''}
        </button>`;
    })
    .join('');

  const floorLabels = floors
    .map(
      (_, f) => `<span class="floor-label" style="top:${height - PAD - f * ROW}px">${f + 1}</span>`,
    )
    .join('');

  root.innerHTML = `
    <div class="screen map-screen">
      ${renderRunBar(run, cur ? `${cur.floor + 1}층` : '출발')}
      <p class="hint">${reachable.length ? '다음으로 갈 곳을 고르세요' : ''}</p>
      <div class="map-scroll">
        <div class="map" style="height:${height}px">
          ${floorLabels}
          <svg class="map-edges" viewBox="0 0 100 ${height}" preserveAspectRatio="none">${edges}</svg>
          ${nodes}
        </div>
      </div>
      <ul class="legend">
        ${(Object.keys(NODE_LABEL) as NodeType[])
          .map((t) => `<li class="map-node--${t}"><i>${NODE_ICON[t]}</i>${NODE_LABEL[t]}</li>`)
          .join('')}
      </ul>
    </div>`;

  // 현재 위치가 보이도록 스크롤 (레이아웃이 잡힌 뒤)
  const scroller = root.querySelector<HTMLElement>('.map-scroll')!;
  const focusY = reachable[0] ? yOf(reachable[0]) : cur ? yOf(cur) : height;
  requestAnimationFrame(() => {
    scroller.scrollTop = focusY - scroller.clientHeight * 0.6;
  });

  const ac = new AbortController();
  root.addEventListener(
    'click',
    (e) => {
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-node]')?.dataset.node;
      if (id && reachableIds.has(id)) opts.onChoose(id);
    },
    { signal: ac.signal },
  );
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const n = Number(e.key);
      const node = reachable[n - 1];
      if (n >= 1 && node) opts.onChoose(node.id);
    },
    { signal: ac.signal },
  );
  return () => {
    ac.abort();
    root.innerHTML = '';
  };
}
