// 전투 외 화면: 보상, 휴식처, 상점, 이벤트, 보물, 게임 종료
import { cardName } from '../core/cards';
import { currentNode, meetsRequirement, restHealAmount, upgradableCards } from '../core/run';
import { seedFromText, seedToText } from '../core/save';
import type { CardInstance, RunAction, RunState } from '../core/types';
import { EVENTS } from '../data/events';
import { ICON, NODE_ICON, PLAYER_ART } from './art';
import { previewCard, renderCardFace } from './card';
import { esc } from './dom';
import { renderRelicCard } from './relics';
import { renderRunBar } from './runbar';

type Go = (action: RunAction) => void;
type Handlers = Record<string, (arg: string) => void>;

interface ScreenSpec {
  /** 현재 상태로 HTML 생성 (화면 내부 상태가 바뀌면 다시 호출) */
  render: () => string;
  handlers: Handlers;
  /** 키 → [action, arg] */
  keys?: (key: string) => [string, string] | undefined;
}

/** data-action / data-arg 위임 + 키보드 처리 + 다시 그리기 */
function mountScreen(root: HTMLElement, make: (rerender: () => void) => ScreenSpec): () => void {
  const ac = new AbortController();
  const rerender = (): void => {
    root.innerHTML = `<div class="screen simple-screen">${spec.render()}</div>`;
  };
  const spec = make(rerender);
  const run = (action: string, arg: string) => spec.handlers[action]?.(arg);
  root.addEventListener(
    'click',
    (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
      if (!el || (el as HTMLButtonElement).disabled) return;
      if (el.classList.contains('overlay') && e.target !== el) return; // 오버레이 바깥만
      run(el.dataset.action!, el.dataset.arg ?? '');
    },
    { signal: ac.signal },
  );
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const hit = spec.keys?.(e.key);
      if (hit) {
        e.preventDefault();
        run(...hit);
      }
    },
    { signal: ac.signal },
  );
  rerender();
  root.querySelector<HTMLElement>('.panel [data-action]:not([disabled])')?.focus();
  return () => {
    ac.abort();
    root.innerHTML = '';
  };
}

const numberKey = (key: string): number | undefined =>
  /^[1-9]$/.test(key) ? Number(key) - 1 : undefined;

// ───────── 덱에서 카드 고르기 (강화·제거 공용) ─────────

interface DeckPick {
  title: string;
  cards: CardInstance[];
  selected: string | null;
  confirmLabel: string;
  /** 확인 화면에 보여줄 '바뀐 뒤' 카드. 없으면 선택한 카드만 */
  after?: (c: CardInstance) => CardInstance;
}

function renderDeckPick(p: DeckPick): string {
  const chosen = p.cards.find((c) => c.uid === p.selected);
  if (chosen) {
    return `
      <div class="overlay" data-action="pick-cancel">
        <div class="panel" role="dialog" aria-label="${esc(p.title)}">
          <h2>${esc(p.title)}</h2>
          <div class="card-row compare">
            ${renderCardFace(chosen, { attrs: 'tabindex="-1"' })}
            ${p.after ? `<span class="arrow">→</span>${renderCardFace(p.after(chosen), { attrs: 'tabindex="-1"' })}` : ''}
          </div>
          <div class="btn-row">
            <button class="btn" data-action="pick-back">다른 카드</button>
            <button class="btn btn-primary" data-action="pick-confirm">${esc(p.confirmLabel)}</button>
          </div>
        </div>
      </div>`;
  }
  return `
    <div class="overlay" data-action="pick-cancel">
      <div class="panel panel--wide" role="dialog" aria-label="${esc(p.title)}">
        <h2>${esc(p.title)}</h2>
        <div class="card-grid">
          ${p.cards.map((c) => renderCardFace(c, { attrs: `data-action="pick" data-arg="${c.uid}"` })).join('')}
        </div>
        <button class="btn" data-action="pick-cancel">취소</button>
      </div>
    </div>`;
}

/** 덱 선택 상태를 관리하는 핸들러 묶음 */
function deckPickHandlers(
  get: () => DeckPick | null,
  set: (p: DeckPick | null) => void,
  rerender: () => void,
  onConfirm: (uid: string) => void,
): Handlers {
  return {
    pick: (uid) => {
      const p = get();
      if (p) set({ ...p, selected: uid });
      rerender();
    },
    'pick-back': () => {
      const p = get();
      if (p) set({ ...p, selected: null });
      rerender();
    },
    'pick-cancel': () => {
      set(null);
      rerender();
    },
    'pick-confirm': () => {
      const uid = get()?.selected;
      if (uid) onConfirm(uid);
    },
  };
}

// ───────── 화면들 ─────────

export function mountReward(root: HTMLElement, run: RunState, go: Go): () => void {
  if (run.screen.type !== 'reward') throw new Error('보상 화면 아님');
  const s = run.screen;
  return mountScreen(root, () => ({
    render: () => `
      ${renderRunBar(run, '전투 보상')}
      <div class="panel reward-panel">
        <h2 class="win">승리!</h2>
        <p class="gold-line">${ICON.coin} 골드 <b>+${s.gold}</b></p>
        ${s.relic ? `<div class="relic-gain"><small>유물 획득</small>${renderRelicCard(s.relic)}</div>` : ''}
        <h3>카드를 한 장 고르세요</h3>
        <div class="card-row">
          ${s.cards
            .map((id, i) =>
              renderCardFace(previewCard(id), {
                attrs: `data-action="take" data-arg="${i}"`,
                key: String(i + 1),
              }),
            )
            .join('')}
        </div>
        <button class="btn" data-action="skip">건너뛰기 <kbd>S</kbd></button>
      </div>`,
    handlers: {
      take: (i) => go({ type: 'takeRewardCard', index: Number(i) }),
      skip: () => go({ type: 'leave' }),
    },
    keys: (k) => {
      const n = numberKey(k);
      if (n !== undefined && n < s.cards.length) return ['take', String(n)];
      if (k === 's' || k === 'S' || k === 'ㄴ') return ['skip', ''];
    },
  }));
}

export function mountRest(root: HTMLElement, run: RunState, go: Go): () => void {
  let pick: DeckPick | null = null;
  const heal = restHealAmount(run);
  const upgradable = upgradableCards(run);
  return mountScreen(root, (rerender) => ({
    render: () => `
      ${renderRunBar(run, '휴식처')}
      <div class="panel node-panel">
        <div class="node-icon map-node--rest">${NODE_ICON.rest}</div>
        <h2>휴식처</h2>
        <p>모닥불이 조용히 타오른다. 무엇을 할까?</p>
        <div class="choice-row">
          <button class="choice" data-action="heal">
            <b>휴식</b><small>체력 ${heal} 회복</small><kbd>1</kbd>
          </button>
          <button class="choice" data-action="smith" ${upgradable.length ? '' : 'disabled'}>
            <b>단련</b><small>카드 1장 강화</small><kbd>2</kbd>
          </button>
        </div>
      </div>
      ${pick ? renderDeckPick(pick) : ''}`,
    handlers: {
      heal: () => go({ type: 'restHeal' }),
      smith: () => {
        pick = {
          title: '강화할 카드',
          cards: upgradable,
          selected: null,
          confirmLabel: '강화',
          after: (c) => ({ ...c, upgraded: true }),
        };
        rerender();
      },
      ...deckPickHandlers(
        () => pick,
        (p) => (pick = p),
        rerender,
        (uid) => go({ type: 'restUpgrade', cardUid: uid }),
      ),
    },
    keys: (k) => {
      if (pick) return k === 'Escape' ? ['pick-cancel', ''] : undefined;
      if (k === '1') return ['heal', ''];
      if (k === '2' && upgradable.length) return ['smith', ''];
    },
  }));
}

export function mountShop(root: HTMLElement, run: RunState, go: Go): () => void {
  if (run.screen.type !== 'shop') throw new Error('상점 아님');
  const s = run.screen;
  let pick: DeckPick | null = null;
  const canRemove = !s.removeUsed && run.gold >= s.removePrice && run.deck.length > 1;
  return mountScreen(root, (rerender) => ({
    render: () => `
      ${renderRunBar(run, '상점')}
      <div class="panel panel--wide shop-panel">
        <h2>상점</h2>
        <p class="muted">"천천히 골라 보게나."</p>
        <div class="card-row shop-cards">
          ${s.cards
            .map((item, i) => {
              const afford = run.gold >= item.price;
              return renderCardFace(previewCard(item.defId), {
                className: item.sold ? 'is-sold' : afford ? '' : 'is-unplayable',
                disabled: item.sold || !afford,
                attrs: `data-action="buy" data-arg="${i}"`,
                footer: `<span class="price ${afford ? '' : 'is-short'}">${
                  item.sold ? '판매됨' : `${ICON.coin}${item.price}`
                }</span>`,
              });
            })
            .join('')}
        </div>
        ${
          s.relics.length
            ? `<div class="shop-relics">${s.relics
                .map((r, i) => {
                  const afford = run.gold >= r.price;
                  return `<button class="shop-relic ${r.sold ? 'is-sold' : ''}" data-action="buy-relic" data-arg="${i}"
                    ${r.sold || !afford ? 'disabled' : ''}>
                    ${renderRelicCard(r.relicId)}
                    <span class="price ${afford ? '' : 'is-short'}">${r.sold ? '판매됨' : `${ICON.coin}${r.price}`}</span>
                  </button>`;
                })
                .join('')}</div>`
            : ''
        }
        <div class="shop-services">
          <button class="choice" data-action="remove" ${canRemove ? '' : 'disabled'}>
            <b>카드 제거</b>
            <small>${s.removeUsed ? '이미 사용함' : `${ICON.coin}${s.removePrice}`}</small>
          </button>
        </div>
        <button class="btn btn-primary" data-action="leave">떠나기</button>
      </div>
      ${pick ? renderDeckPick(pick) : ''}`,
    handlers: {
      buy: (i) => go({ type: 'buyCard', index: Number(i) }),
      'buy-relic': (i) => go({ type: 'buyRelic', index: Number(i) }),
      remove: () => {
        pick = { title: '제거할 카드', cards: run.deck, selected: null, confirmLabel: '제거' };
        rerender();
      },
      leave: () => go({ type: 'leave' }),
      ...deckPickHandlers(
        () => pick,
        (p) => (pick = p),
        rerender,
        (uid) => go({ type: 'removeCard', cardUid: uid }),
      ),
    },
    keys: (k) => (k === 'Escape' && pick ? ['pick-cancel', ''] : undefined),
  }));
}

export function mountEvent(root: HTMLElement, run: RunState, go: Go): () => void {
  if (run.screen.type !== 'event') throw new Error('이벤트 아님');
  const s = run.screen;
  const ev = EVENTS[s.eventId]!;
  return mountScreen(root, () => ({
    render: () => `
      ${renderRunBar(run, '이벤트')}
      <div class="panel node-panel event-panel">
        <div class="node-icon map-node--event">${NODE_ICON.event}</div>
        <h2>${esc(ev.title)}</h2>
        <p>${esc(ev.text)}</p>
        ${
          s.result
            ? `<ul class="result">${s.result.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
               <button class="btn btn-primary" data-action="leave">계속</button>`
            : `<div class="option-list">${ev.options
                .map((o, i) => {
                  const ok = meetsRequirement(run, o.requires);
                  const need = o.requires?.gold
                    ? ` <small>(골드 ${o.requires.gold} 필요)</small>`
                    : '';
                  return `<button class="option" data-action="choose" data-arg="${i}" ${ok ? '' : 'disabled'}>
                    <kbd>${i + 1}</kbd> ${esc(o.label)}${ok ? '' : need}</button>`;
                })
                .join('')}</div>`
        }
      </div>`,
    handlers: {
      choose: (i) => go({ type: 'eventChoice', index: Number(i) }),
      leave: () => go({ type: 'leave' }),
    },
    keys: (k) => {
      if (s.result) return k === 'Enter' ? ['leave', ''] : undefined;
      const n = numberKey(k);
      if (n !== undefined && ev.options[n] && meetsRequirement(run, ev.options[n].requires)) {
        return ['choose', String(n)];
      }
    },
  }));
}

export function mountTreasure(root: HTMLElement, run: RunState, go: Go): () => void {
  if (run.screen.type !== 'treasure') throw new Error('보물 아님');
  const s = run.screen;
  return mountScreen(root, () => ({
    render: () => `
      ${renderRunBar(run, '보물')}
      <div class="panel node-panel">
        <div class="node-icon map-node--treasure">${NODE_ICON.treasure}</div>
        <h2>보물 상자</h2>
        ${
          s.relic
            ? `<div class="relic-gain"><small>유물 획득</small>${renderRelicCard(s.relic)}</div>`
            : `<p class="gold-line">${ICON.coin} 골드 <b>+${s.gold}</b></p>`
        }
        <button class="btn btn-primary" data-action="leave">계속</button>
      </div>`,
    handlers: { leave: () => go({ type: 'leave' }) },
  }));
}

export interface GameOverOptions {
  onRestart: (seed?: number) => void;
  onTitle: () => void;
}

export function mountGameOver(root: HTMLElement, run: RunState, opts: GameOverOptions): () => void {
  if (run.screen.type !== 'gameover') throw new Error('게임 종료 아님');
  const won = run.screen.won;
  const upgraded = run.deck.filter((c) => c.upgraded).length;
  return mountScreen(root, () => ({
    render: () => `
      ${renderRunBar(run, won ? '승리' : '패배')}
      <div class="panel node-panel">
        <h2 class="${won ? 'win' : 'lose'}">${won ? '첨탑 정복!' : '원정 실패'}</h2>
        <p>${run.path.length}층 도달 · 덱 ${run.deck.length}장 (강화 ${upgraded}) · 유물 ${run.relics.length} · 골드 ${run.gold}</p>
        <p class="muted">시드 <b>${seedToText(run.seed)}</b></p>
        <details class="deck-list"><summary>최종 덱</summary>
          <p>${run.deck.map((c) => esc(cardName(c))).join(', ')}</p>
        </details>
        <div class="btn-row">
          <button class="btn btn-primary" data-action="restart">새 원정</button>
          <button class="btn" data-action="same-seed">같은 시드로 다시</button>
          <button class="btn" data-action="title">타이틀로</button>
        </div>
      </div>`,
    handlers: {
      restart: () => opts.onRestart(),
      'same-seed': () => opts.onRestart(run.seed),
      title: opts.onTitle,
    },
  }));
}

export interface TitleOptions {
  saved: RunState | null;
  onContinue: () => void;
  onNew: (seed?: number) => void;
}

export function mountTitle(root: HTMLElement, opts: TitleOptions): () => void {
  const saved = opts.saved;
  const floor = saved ? (currentNode(saved)?.floor ?? -1) + 1 : 0;
  // 전투 중 저장이면 전투 안의 체력이 실제 체력
  const hp = saved?.screen.type === 'combat' ? saved.screen.combat.player.hp : saved?.hp;
  return mountScreen(root, () => ({
    render: () => `
      <div class="title">
        <div class="title-art">${PLAYER_ART}</div>
        <h1>첨탑 원정대</h1>
        <p class="muted">카드로 싸우며 15층 첨탑의 꼭대기까지</p>
        <div class="panel title-panel">
          ${
            saved
              ? `<button class="btn btn-primary btn-wide" data-action="continue">
                  이어하기 <small>${floor ? `${floor}층` : '출발 전'} · 체력 ${hp}/${saved.maxHp}</small>
                </button>`
              : ''
          }
          <form class="seed-form" onsubmit="return false">
            <label for="seed-input">시드 (비우면 무작위)</label>
            <div class="seed-row">
              <input id="seed-input" name="seed" maxlength="24" autocomplete="off"
                placeholder="예: ${seedToText(1234567)}" />
              <button class="btn ${saved ? '' : 'btn-primary'}" type="submit" data-action="new">새 원정</button>
            </div>
          </form>
          ${saved ? '<p class="muted small">새 원정을 시작하면 진행 중인 원정은 사라집니다.</p>' : ''}
        </div>
        <p class="muted small help">조작: 카드 클릭·드래그 · 숫자키로 카드 선택 · E 턴 종료</p>
      </div>`,
    handlers: {
      continue: opts.onContinue,
      new: () => {
        const text = root.querySelector<HTMLInputElement>('#seed-input')?.value ?? '';
        opts.onNew(seedFromText(text) ?? undefined);
      },
    },
  }));
}
