// 전투 화면. 상태는 core/combat의 reducer로만 바꾸고, 여기서는 그리기와 입력만 담당한다.
import { aliveEnemies, canPlayCard, combatReducer, getIntent, PLAYER_ENERGY } from '../core/combat';
import { cardNeedsTarget, describeCard, getCardStats, STATUS_INFO } from '../core/cards';
import type {
  CardInstance,
  Combatant,
  CombatAction,
  CombatEvent,
  CombatState,
  StatusKey,
} from '../core/types';
import { CARD_ART, enemyArt, ICON, PLAYER_ART } from './art';
import { esc, prefersReducedMotion } from './dom';

export interface CombatScreenOptions {
  initial: CombatState;
  title?: string;
  /** 액션 처리기. 기본은 combatReducer. 런 안에서는 runReducer를 거쳐 새 전투 상태를 돌려준다. */
  dispatch?: (state: CombatState, action: CombatAction) => CombatState;
  /** 전투가 끝나고 플레이어가 '계속'을 누르면 호출 */
  onFinish: (result: CombatState) => void;
}

const TYPE_LABEL = { attack: '공격', skill: '스킬', power: '파워' } as const;
const DRAG_THRESHOLD = 8;

export function mountCombat(root: HTMLElement, opts: CombatScreenOptions): () => void {
  let state = opts.initial;
  let selected: string | null = null;
  let pileView: 'draw' | 'discard' | 'exhaust' | null = null;
  let drag: {
    uid: string;
    el: HTMLElement;
    startX: number;
    startY: number;
    active: boolean;
    pointerId: number;
  } | null = null;

  function dispatch(action: CombatAction): void {
    const next = (opts.dispatch ?? combatReducer)(state, action);
    if (next === state) return;
    state = next;
    selected = null;
    render();
    animate(state.events);
  }

  function playCard(uid: string, targetUid?: string): void {
    dispatch({ type: 'playCard', cardUid: uid, targetUid });
  }

  /** 카드를 고르면: 대상이 필요 없거나 적이 하나뿐이면 바로 사용, 아니면 선택 상태로 */
  function chooseCard(uid: string): void {
    const card = state.hand.find((c) => c.uid === uid);
    if (!card || !canPlayCard(state, uid, aliveEnemies(state)[0]?.uid)) {
      flashUnplayable(uid);
      return;
    }
    if (!cardNeedsTarget(card)) return playCard(uid);
    const alive = aliveEnemies(state);
    if (alive.length === 1) return playCard(uid, alive[0]!.uid);
    selected = selected === uid ? null : uid;
    render();
  }

  function flashUnplayable(uid: string): void {
    const el = root.querySelector<HTMLElement>(`.card[data-uid="${uid}"]`);
    if (!el || prefersReducedMotion()) return;
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
  }

  // ───────── 렌더링 ─────────

  function render(): void {
    const { player } = state;
    const targeting = selected !== null;
    root.innerHTML = `
      <div class="combat ${targeting ? 'is-targeting' : ''}">
        <header class="topbar">
          <span class="topbar-hp">${ICON.heart}<b>${player.hp}</b>/${player.maxHp}</span>
          <span class="topbar-title">${esc(opts.title ?? '전투')}</span>
          <span class="topbar-turn">${state.turn}턴</span>
        </header>

        <section class="battlefield">
          <div class="unit unit--player" data-ref="player">
            <div class="unit-art">${PLAYER_ART}</div>
            ${renderBars(player)}
          </div>
          <div class="enemies">
            ${state.enemies.map((e, i) => renderEnemy(e, i)).join('')}
          </div>
        </section>

        <p class="hint" aria-live="polite">${
          targeting ? '대상을 고르세요 (적 클릭 또는 숫자키, Esc 취소)' : '&nbsp;'
        }</p>

        <section class="controls">
          <div class="energy" title="에너지">
            ${ICON.energy}<b>${player.energy}</b><small>/${PLAYER_ENERGY}</small>
          </div>
          <div class="hand" style="--n:${state.hand.length}">
            ${state.hand.map((c, i) => renderCard(c, i)).join('')}
          </div>
          <button class="btn btn-end" data-action="end-turn">턴 종료 <kbd>E</kbd></button>
        </section>

        <footer class="piles">
          <button class="pile" data-pile="draw">뽑을 더미 <b>${state.drawPile.length}</b></button>
          <button class="pile" data-pile="discard">버린 더미 <b>${state.discardPile.length}</b></button>
          <button class="pile" data-pile="exhaust">소멸 <b>${state.exhaustPile.length}</b></button>
        </footer>

        ${pileView ? renderPile(pileView) : ''}
        ${state.phase !== 'player' ? renderResult() : ''}
      </div>`;
  }

  function renderBars(c: Combatant): string {
    const pct = Math.max(0, (c.hp / c.maxHp) * 100);
    return `
      <div class="hpbar ${c.block > 0 ? 'has-block' : ''}">
        <div class="hpbar-fill" style="width:${pct}%"></div>
        <span class="hpbar-text">${c.hp}/${c.maxHp}</span>
        ${c.block > 0 ? `<span class="block-badge" title="방어도">${ICON.defend}<b>${c.block}</b></span>` : ''}
      </div>
      <div class="statuses">${renderStatuses(c.statuses)}</div>`;
  }

  function renderStatuses(s: Partial<Record<StatusKey, number>>): string {
    return (Object.entries(s) as [StatusKey, number][])
      .filter(([, v]) => v !== 0)
      .map(([k, v]) => {
        const info = STATUS_INFO[k];
        return `<span class="status ${info.debuff ? 'status--debuff' : 'status--buff'}" title="${esc(
          `${info.name} ${v}: ${info.desc}`,
        )}">${esc(info.name)} <b>${v}</b></span>`;
      })
      .join('');
  }

  function renderEnemy(e: CombatState['enemies'][number], index: number): string {
    if (e.hp <= 0) return `<div class="unit unit--enemy is-dead" data-ref="${e.uid}"></div>`;
    const intent = getIntent(state, e);
    const parts: string[] = [];
    if (intent.attack) {
      const t = intent.attack.times > 1 ? `×${intent.attack.times}` : '';
      parts.push(
        `<span class="intent-attack">${ICON.attack}<b>${intent.attack.damage}${t}</b></span>`,
      );
    }
    if (intent.defend) parts.push(`<span class="intent-defend">${ICON.defend}</span>`);
    if (intent.buff) parts.push(`<span class="intent-buff">${ICON.buff}</span>`);
    if (intent.debuff) parts.push(`<span class="intent-debuff">${ICON.debuff}</span>`);
    return `
      <button class="unit unit--enemy" data-ref="${e.uid}" data-target="${e.uid}"
        aria-label="${esc(`${index + 1}. ${e.name}, 체력 ${e.hp}/${e.maxHp}, 다음 행동 ${intent.moveName}`)}">
        <div class="intent" title="${esc(intent.moveName)}">${parts.join('')}</div>
        <div class="unit-art">${enemyArt(e.defId)}</div>
        <div class="unit-name">${esc(e.name)}<span class="target-key">${index + 1}</span></div>
        ${renderBars(e)}
      </button>`;
  }

  function renderCard(c: CardInstance, i: number): string {
    const stats = getCardStats(c);
    const playable = canPlayCard(state, c.uid, aliveEnemies(state)[0]?.uid);
    const key = i < 10 ? String((i + 1) % 10) : '';
    return `
      <button class="card card--${stats.type} ${c.upgraded ? 'is-upgraded' : ''} ${
        playable ? '' : 'is-unplayable'
      } ${selected === c.uid ? 'is-selected' : ''}"
        data-uid="${c.uid}" style="--i:${i}"
        aria-label="${esc(`${stats.name}${c.upgraded ? '+' : ''}, 비용 ${stats.cost}, ${describeCard(c)}`)}">
        <span class="card-cost">${stats.cost}</span>
        <span class="card-name">${esc(stats.name)}${c.upgraded ? '+' : ''}</span>
        <span class="card-art">${CARD_ART[stats.type]}</span>
        <span class="card-type">${TYPE_LABEL[stats.type]}</span>
        <span class="card-desc">${esc(describeCard(c))}</span>
        ${key ? `<kbd class="card-key">${key}</kbd>` : ''}
      </button>`;
  }

  function renderPile(kind: 'draw' | 'discard' | 'exhaust'): string {
    const title = { draw: '뽑을 더미', discard: '버린 더미', exhaust: '소멸한 카드' }[kind];
    const cards = {
      // 뽑을 더미는 순서를 숨기기 위해 정렬해서 보여준다
      draw: [...state.drawPile].sort((a, b) => a.defId.localeCompare(b.defId)),
      discard: state.discardPile,
      exhaust: state.exhaustPile,
    }[kind];
    return `
      <div class="overlay" data-action="close-pile">
        <div class="panel" role="dialog" aria-label="${title}">
          <h2>${title} (${cards.length})</h2>
          <div class="card-grid">${
            cards.length ? cards.map((c, i) => renderCard(c, i)).join('') : '<p>비어 있음</p>'
          }</div>
          <button class="btn" data-action="close-pile">닫기</button>
        </div>
      </div>`;
  }

  function renderResult(): string {
    const won = state.phase === 'won';
    return `
      <div class="overlay overlay--result">
        <div class="panel">
          <h2 class="${won ? 'win' : 'lose'}">${won ? '승리!' : '패배…'}</h2>
          <p>${won ? `남은 체력 ${state.player.hp}/${state.player.maxHp}` : '원정이 끝났습니다.'}</p>
          <button class="btn btn-primary" data-action="finish">계속</button>
        </div>
      </div>`;
  }

  // ───────── 연출 ─────────

  function animate(events: readonly CombatEvent[]): void {
    const reduced = prefersReducedMotion();
    const counts = new Map<string, number>();
    for (const ev of events) {
      const unit = root.querySelector<HTMLElement>(`[data-ref="${ev.target}"]`);
      if (!unit) continue;
      const n = counts.get(ev.target) ?? 0;
      counts.set(ev.target, n + 1);
      if (ev.kind === 'damage') {
        popup(unit, ev.amount > 0 ? `-${ev.amount}` : ev.blocked > 0 ? '막음' : '0', 'dmg', n);
        if (ev.amount > 0 && !reduced) restartAnim(unit, 'hit');
      } else if (ev.kind === 'block') popup(unit, `+${ev.amount}`, 'block', n);
      else if (ev.kind === 'heal' && ev.amount > 0) popup(unit, `+${ev.amount}`, 'heal', n);
      else if (ev.kind === 'status') {
        popup(
          unit,
          `${STATUS_INFO[ev.status].name} ${ev.amount > 0 ? '+' : ''}${ev.amount}`,
          'status',
          n,
        );
      }
    }
  }

  function popup(unit: HTMLElement, text: string, kind: string, order: number): void {
    const el = document.createElement('span');
    el.className = `popup popup--${kind}`;
    el.textContent = text;
    el.style.setProperty('--delay', `${order * 120}ms`);
    el.style.setProperty('--dx', `${((order % 3) - 1) * 18}px`);
    unit.appendChild(el);
    setTimeout(() => el.remove(), 1400 + order * 120);
  }

  function restartAnim(el: HTMLElement, cls: string): void {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  // ───────── 입력 ─────────

  function enemyAt(x: number, y: number): string | null {
    for (const el of document.elementsFromPoint(x, y)) {
      const t = (el as HTMLElement).closest?.<HTMLElement>('[data-target]');
      if (t) return t.dataset.target ?? null;
    }
    return null;
  }

  function onPointerDown(e: PointerEvent): void {
    if (pileView || state.phase !== 'player') return;
    const cardEl = (e.target as HTMLElement).closest<HTMLElement>('.hand .card');
    if (!cardEl || e.button !== 0) return;
    e.preventDefault();
    drag = {
      uid: cardEl.dataset.uid!,
      el: cardEl,
      startX: e.clientX,
      startY: e.clientY,
      active: false,
      pointerId: e.pointerId,
    };
    cardEl.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: PointerEvent): void {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.active && Math.hypot(dx, dy) > DRAG_THRESHOLD) {
      drag.active = true;
      drag.el.classList.add('is-dragging');
      selected = null;
      root.querySelector('.combat')?.classList.remove('is-targeting');
    }
    if (!drag.active) return;
    drag.el.style.setProperty('--drag-x', `${dx}px`);
    drag.el.style.setProperty('--drag-y', `${dy}px`);
    const over = enemyAt(e.clientX, e.clientY);
    root.querySelectorAll<HTMLElement>('[data-target]').forEach((el) => {
      el.classList.toggle('is-hover-target', el.dataset.target === over);
    });
  }

  function onPointerUp(e: PointerEvent): void {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const d = drag;
    drag = null;
    if (!d.active) return chooseCard(d.uid);

    const card = state.hand.find((c) => c.uid === d.uid);
    const handTop = root.querySelector('.hand')!.getBoundingClientRect().top;
    if (card && cardNeedsTarget(card)) {
      const target = enemyAt(e.clientX, e.clientY);
      if (target && canPlayCard(state, d.uid, target)) return playCard(d.uid, target);
    } else if (card && e.clientY < handTop - 20 && canPlayCard(state, d.uid)) {
      return playCard(d.uid);
    }
    render(); // 제자리로
  }

  function onClick(e: MouseEvent): void {
    const t = e.target as HTMLElement;
    const action = t.closest<HTMLElement>('[data-action]')?.dataset.action;
    if (action === 'end-turn') return dispatch({ type: 'endTurn' });
    if (action === 'finish') return opts.onFinish(state);
    if (action === 'close-pile') {
      if (t.closest('.panel') && !t.closest('button')) return;
      pileView = null;
      return render();
    }
    const pile = t.closest<HTMLElement>('[data-pile]')?.dataset.pile;
    if (pile) {
      pileView = pile as typeof pileView;
      return render();
    }
    // 키보드(Enter/Space)로 누른 카드
    const cardEl = t.closest<HTMLElement>('.hand .card');
    if (cardEl && e.detail === 0) return chooseCard(cardEl.dataset.uid!);

    const enemy = t.closest<HTMLElement>('[data-target]')?.dataset.target;
    if (enemy && selected) return playCard(selected, enemy);
  }

  function onKey(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (pileView) {
      if (e.key === 'Escape') {
        pileView = null;
        render();
      }
      return;
    }
    if (state.phase !== 'player') {
      if (e.key === 'Enter') opts.onFinish(state);
      return;
    }
    if (e.key === 'Escape' && selected) {
      selected = null;
      render();
      return;
    }
    if (e.key === 'e' || e.key === 'E' || e.key === 'ㄷ') {
      dispatch({ type: 'endTurn' });
      return;
    }
    if (/^[0-9]$/.test(e.key)) {
      const n = e.key === '0' ? 10 : Number(e.key);
      if (selected) {
        // 대상 선택 중: 숫자 = 적 번호
        const enemy = state.enemies[n - 1];
        if (enemy && enemy.hp > 0) playCard(selected, enemy.uid);
        return;
      }
      const card = state.hand[n - 1];
      if (card) chooseCard(card.uid);
    }
  }

  const ac = new AbortController();
  const opt = { signal: ac.signal };
  root.addEventListener('pointerdown', onPointerDown, opt);
  root.addEventListener('pointermove', onPointerMove, opt);
  root.addEventListener('pointerup', onPointerUp, opt);
  root.addEventListener(
    'pointercancel',
    () => {
      drag = null;
      render();
    },
    opt,
  );
  root.addEventListener('click', onClick, opt);
  window.addEventListener('keydown', onKey, opt);
  render();

  return () => {
    ac.abort();
    root.innerHTML = '';
  };
}
