// 전투 화면. 상태는 core/combat의 reducer로만 바꾸고, 여기서는 그리기·입력·연출만 담당한다.
// 턴 종료 시에는 endTurnSteps로 적 행동을 한 단계씩 보여준다.
import {
  aliveEnemies,
  canPlayCard,
  combatReducer,
  endTurnSteps,
  getEnemyDef,
  getIntent,
  PLAYER_ENERGY,
  previewCardValues,
} from '../core/combat';
import { cardNeedsTarget, getCardStats, STATUS_INFO } from '../core/cards';
import type {
  CardInstance,
  Combatant,
  CombatAction,
  CombatEvent,
  CombatState,
  StatusKey,
} from '../core/types';
import { enemyArt, ICON, PLAYER_ART } from './art';
import { renderCardFace } from './card';
import { esc, prefersReducedMotion } from './dom';
import { renderRelicBar } from './relics';
import { play, soundToggleHtml, type Sfx } from './sfx';

export interface CombatScreenOptions {
  initial: CombatState;
  title?: string;
  /** 액션 처리기. 기본은 combatReducer. 런 안에서는 runReducer를 거쳐 새 전투 상태를 돌려준다. */
  dispatch?: (state: CombatState, action: CombatAction) => CombatState;
  /** 전투가 끝나고 플레이어가 '계속'을 누르면 호출 */
  onFinish: (result: CombatState) => void;
}

const DRAG_THRESHOLD = 8;
const HEAVY_HIT = 15;

export function mountCombat(root: HTMLElement, opts: CombatScreenOptions): () => void {
  let state = opts.initial;
  let selected: string | null = null;
  let hoverTarget: string | null = null;
  let pileView: 'draw' | 'discard' | 'exhaust' | null = null;
  /** 연출 중에는 입력을 받지 않는다 */
  let busy = false;
  let showResult = state.phase !== 'player';
  /** 이번 렌더에서 쓰러지는 연출을 보여줄 적 */
  let dying = new Set<string>();
  let alive = true;
  let drag: {
    uid: string;
    el: HTMLElement;
    startX: number;
    startY: number;
    active: boolean;
    pointerId: number;
  } | null = null;

  // 카드 비행·배너 등은 화면 다시 그리기와 상관없이 남도록 body에 둔다
  const fx = document.createElement('div');
  fx.className = 'fx-layer';
  document.body.appendChild(fx);

  const reduced = prefersReducedMotion();
  const wait = (ms: number) =>
    new Promise<void>((resolve) => setTimeout(resolve, reduced ? Math.min(ms, 120) : ms));

  function setState(next: CombatState): void {
    dying = new Set(
      next.events.flatMap((e) => (e.kind === 'death' && e.target !== 'player' ? [e.target] : [])),
    );
    state = next;
  }

  // ───────── 액션 ─────────

  function playCard(uid: string, targetUid?: string): void {
    if (busy) return;
    const cardEl = root.querySelector<HTMLElement>(`.hand .card[data-uid="${uid}"]`);
    const card = state.hand.find((c) => c.uid === uid);
    const next = (opts.dispatch ?? combatReducer)(state, {
      type: 'playCard',
      cardUid: uid,
      targetUid,
    });
    if (next === state || !card) return;
    const from = cardEl?.getBoundingClientRect();
    const type = getCardStats(card).type;
    selected = null;
    hoverTarget = null;
    setState(next);
    render();
    if (from) flyCard(cardEl!, from, targetUid);
    play('card');
    if (type === 'attack') lunge('player');
    setTimeout(() => alive && afterEvents(next.events), reduced ? 0 : 160);
  }

  async function endTurn(): Promise<void> {
    if (busy || state.phase !== 'player') return;
    busy = true;
    selected = null;
    const steps = endTurnSteps(state);
    const final = (opts.dispatch ?? combatReducer)(state, { type: 'endTurn' });
    root.querySelector('.hand')?.classList.add('is-discarding');
    await wait(220);
    for (const step of steps) {
      if (!alive) return;
      if (step.kind === 'playerEnd') {
        setState(step.state);
        render();
        afterEvents(step.state.events);
        if (step.state.phase === 'player') {
          banner('적의 차례', 'enemy');
          play('enemyTurn');
          await wait(650);
        }
      } else if (step.kind === 'enemy') {
        setState(step.state);
        render();
        lunge(step.enemyUid!, step.moveName);
        afterEvents(step.state.events);
        await wait(720);
      } else {
        setState(step.state);
        render({ dealing: true });
        banner(`${step.state.turn}턴 · 나의 차례`, 'player');
        play('turn');
        afterEvents(step.state.events);
        await wait(300);
      }
    }
    if (!alive) return;
    // 런 상태와 화면이 같은 결과를 보도록 최종 상태로 맞춘다 (화면은 이미 같으므로 다시 그리지 않음)
    state = { ...final, events: [] };
    dying = new Set();
    busy = false;
    root.querySelector('.combat')?.classList.remove('is-busy');
    const endBtn = root.querySelector<HTMLButtonElement>('.btn-end');
    if (endBtn) endBtn.disabled = false;
  }

  /** 카드를 고르면: 대상이 필요 없거나 적이 하나뿐이면 바로 사용, 아니면 선택 상태로 */
  function chooseCard(uid: string): void {
    if (busy) return;
    const card = state.hand.find((c) => c.uid === uid);
    if (!card || !canPlayCard(state, uid, aliveEnemies(state)[0]?.uid)) {
      flashUnplayable(uid);
      return;
    }
    if (!cardNeedsTarget(card)) return playCard(uid);
    const list = aliveEnemies(state);
    if (list.length === 1) return playCard(uid, list[0]!.uid);
    selected = selected === uid ? null : uid;
    render();
  }

  function flashUnplayable(uid: string): void {
    play('deny');
    const el = root.querySelector<HTMLElement>(`.card[data-uid="${uid}"]`);
    if (el && !reduced) restartAnim(el, 'shake');
  }

  // ───────── 렌더링 ─────────

  function render(o: { dealing?: boolean } = {}): void {
    const { player } = state;
    const targeting = selected !== null;
    const large = state.enemies.some((e) => getEnemyDef(e.defId).large);
    const lowHp = player.hp > 0 && player.hp <= player.maxHp * 0.3;
    root.innerHTML = `
      <div class="combat ${targeting ? 'is-targeting' : ''} ${large ? 'combat--large' : ''} ${
        lowHp ? 'is-low-hp' : ''
      } ${busy ? 'is-busy' : ''}">
        <div class="ambience" aria-hidden="true"></div>
        <header class="topbar">
          <span class="topbar-hp">${ICON.heart}<b>${player.hp}</b>/${player.maxHp}</span>
          <span class="topbar-title">${esc(opts.title ?? '전투')}</span>
          <span class="topbar-turn">${state.turn}턴</span>
          ${soundToggleHtml()}
        </header>
        ${renderRelicBar(state.relics)}

        <section class="battlefield">
          <div class="unit unit--player" data-ref="player">
            <div class="unit-art"><div class="sprite">${PLAYER_ART}</div></div>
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
          <div class="energy ${player.energy === 0 ? 'is-empty' : ''}" title="에너지">
            ${ICON.energy}<b>${player.energy}</b><small>/${PLAYER_ENERGY}</small>
          </div>
          <div class="hand ${o.dealing && !reduced ? 'is-dealing' : ''}" style="--n:${state.hand.length}">
            ${state.hand.map((c, i) => renderCard(c, i)).join('')}
          </div>
          <button class="btn btn-end" data-action="end-turn" ${busy ? 'disabled' : ''}>
            턴 종료 <kbd>E</kbd>
          </button>
        </section>

        <footer class="piles">
          <button class="pile" data-pile="draw">뽑을 더미 <b>${state.drawPile.length}</b></button>
          <button class="pile" data-pile="discard">버린 더미 <b>${state.discardPile.length}</b></button>
          <button class="pile" data-pile="exhaust">소멸 <b>${state.exhaustPile.length}</b></button>
        </footer>

        ${pileView ? renderPile(pileView) : ''}
        ${showResult ? renderResult() : ''}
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
        return `<span class="status ${info.debuff ? 'status--debuff' : 'status--buff'}" tabindex="0"
          data-tip="${esc(`${info.name} ${v}: ${info.desc}`)}">${esc(info.name)} <b>${v}</b></span>`;
      })
      .join('');
  }

  function renderEnemy(e: CombatState['enemies'][number], index: number): string {
    const large = getEnemyDef(e.defId).large ? 'unit--large' : '';
    if (e.hp <= 0) {
      // 방금 쓰러진 적은 사라지는 연출, 그 전에 쓰러진 적은 자리만 차지
      return dying.has(e.uid)
        ? `<div class="unit unit--enemy ${large} is-dying" data-ref="${e.uid}">
            <div class="intent"></div><div class="unit-art"><div class="sprite">${enemyArt(e.defId)}</div></div>
          </div>`
        : `<div class="unit unit--enemy ${large} is-dead" data-ref="${e.uid}"></div>`;
    }
    const intent = getIntent(state, e);
    const parts: string[] = [];
    if (intent.attack) {
      const t = intent.attack.times > 1 ? `×${intent.attack.times}` : '';
      const danger = intent.attack.damage * intent.attack.times >= HEAVY_HIT ? 'is-danger' : '';
      parts.push(
        `<span class="intent-attack ${danger}">${ICON.attack}<b>${intent.attack.damage}${t}</b></span>`,
      );
    }
    if (intent.defend) parts.push(`<span class="intent-defend">${ICON.defend}</span>`);
    if (intent.buff) parts.push(`<span class="intent-buff">${ICON.buff}</span>`);
    if (intent.debuff) parts.push(`<span class="intent-debuff">${ICON.debuff}</span>`);
    const hover = hoverTarget === e.uid ? 'is-hover-target' : '';
    return `
      <button class="unit unit--enemy ${large} ${hover}" data-ref="${e.uid}" data-target="${e.uid}"
        aria-label="${esc(`${index + 1}. ${e.name}, 체력 ${e.hp}/${e.maxHp}, 다음 행동 ${intent.moveName}`)}">
        <div class="intent" data-tip="${esc(`다음 행동: ${intent.moveName}`)}">${parts.join('')}</div>
        <div class="unit-art"><div class="sprite" style="--bob:${(index * 0.37) % 1}">${enemyArt(e.defId)}</div></div>
        <div class="unit-name">${esc(e.name)}<span class="target-key">${index + 1}</span></div>
        ${renderBars(e)}
      </button>`;
  }

  function renderCard(c: CardInstance, i: number): string {
    const playable = canPlayCard(state, c.uid, aliveEnemies(state)[0]?.uid);
    return renderCardFace(c, {
      className: `${playable ? 'is-playable' : 'is-unplayable'} ${selected === c.uid ? 'is-selected' : ''}`,
      key: i < 10 ? String((i + 1) % 10) : undefined,
      attrs: `data-uid="${c.uid}" style="--i:${i}"`,
      values: previewCardValues(state, c, hoverTarget ?? undefined),
    });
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
        <div class="panel panel--wide" role="dialog" aria-label="${title}">
          <h2>${title} (${cards.length})</h2>
          <div class="card-grid">${
            cards.length
              ? cards.map((c) => renderCardFace(c, { attrs: 'tabindex="-1"' })).join('')
              : '<p class="muted">비어 있음</p>'
          }</div>
          <button class="btn" data-action="close-pile">닫기</button>
        </div>
      </div>`;
  }

  function renderResult(): string {
    const won = state.phase === 'won';
    return `
      <div class="overlay overlay--result">
        <div class="panel result-panel">
          <h2 class="${won ? 'win' : 'lose'}">${won ? '승리' : '패배'}</h2>
          <p>${won ? `남은 체력 ${state.player.hp}/${state.player.maxHp}` : '원정이 여기서 끝났습니다.'}</p>
          <button class="btn btn-primary" data-action="finish">계속 <kbd>Enter</kbd></button>
        </div>
      </div>`;
  }

  // ───────── 연출 ─────────

  /** 이벤트에 맞춰 팝업·흔들림·효과음, 전투가 끝났으면 결과 창 */
  function afterEvents(events: readonly CombatEvent[]): void {
    if (!alive) return;
    const counts = new Map<string, number>();
    const sounds = new Set<Sfx>();
    for (const ev of events) {
      if (ev.kind === 'relic') {
        const icon = root.querySelector<HTMLElement>(`.relic[data-relic="${ev.relicId}"]`);
        if (icon) restartAnim(icon, 'flash');
        sounds.add('relic');
        continue;
      }
      const unit = root.querySelector<HTMLElement>(`[data-ref="${ev.target}"]`);
      if (!unit) continue;
      const n = counts.get(ev.target) ?? 0;
      counts.set(ev.target, n + 1);
      switch (ev.kind) {
        case 'damage': {
          const heavy = ev.amount >= HEAVY_HIT;
          popup(
            unit,
            ev.amount > 0 ? String(ev.amount) : ev.blocked > 0 ? '막음' : '0',
            ev.amount > 0 ? (heavy ? 'dmg popup--heavy' : 'dmg') : 'blocked',
            n,
          );
          if (ev.amount > 0) {
            if (!reduced) restartAnim(unit, 'hit');
            sounds.add(heavy ? 'heavyHit' : 'hit');
            if (ev.target === 'player' && heavy && !reduced) {
              const c = root.querySelector<HTMLElement>('.combat');
              if (c) restartAnim(c, 'screen-shake');
            }
          } else sounds.add('block');
          break;
        }
        case 'block':
          popup(unit, `+${ev.amount}`, 'block', n);
          sounds.add('block');
          break;
        case 'heal':
          if (ev.amount > 0) popup(unit, `+${ev.amount}`, 'heal', n);
          sounds.add('heal');
          break;
        case 'status': {
          const debuff = STATUS_INFO[ev.status].debuff;
          popup(
            unit,
            `${STATUS_INFO[ev.status].name} ${ev.amount > 0 ? '+' : ''}${ev.amount}`,
            'status',
            n,
          );
          sounds.add(debuff ? 'debuff' : 'buff');
          break;
        }
        case 'death':
          sounds.add('death');
          break;
      }
    }
    sounds.forEach(play);

    if (state.phase !== 'player' && !showResult) {
      setTimeout(
        () => {
          if (!alive) return;
          showResult = true;
          busy = false;
          play(state.phase === 'won' ? 'win' : 'lose');
          render();
          root.querySelector<HTMLElement>('[data-action="finish"]')?.focus();
        },
        reduced ? 200 : 900,
      );
    }
  }

  function popup(unit: HTMLElement, text: string, kind: string, order: number): void {
    const el = document.createElement('span');
    el.className = `popup popup--${kind}`;
    el.textContent = text;
    el.style.setProperty('--delay', `${order * 110}ms`);
    el.style.setProperty('--dx', `${((order % 3) - 1) * 22}px`);
    unit.appendChild(el);
    setTimeout(() => el.remove(), 1500 + order * 110);
  }

  function restartAnim(el: HTMLElement, cls: string): void {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  function lunge(ref: string, moveName?: string): void {
    const unit = root.querySelector<HTMLElement>(`[data-ref="${ref}"]`);
    if (!unit) return;
    if (!reduced) restartAnim(unit, ref === 'player' ? 'lunge-right' : 'lunge-left');
    if (moveName) {
      const tag = document.createElement('span');
      tag.className = 'move-name';
      tag.textContent = moveName;
      unit.appendChild(tag);
      setTimeout(() => tag.remove(), 900);
    }
  }

  /** 사용한 카드가 대상(또는 화면 가운데)으로 날아가며 사라진다 */
  function flyCard(source: HTMLElement, from: DOMRect, targetUid?: string): void {
    if (reduced) return;
    const ghost = source.cloneNode(true) as HTMLElement;
    ghost.classList.add('card-ghost');
    ghost.classList.remove('is-selected', 'is-dragging');
    ghost.style.left = `${from.left}px`;
    ghost.style.top = `${from.top}px`;
    ghost.style.width = `${from.width}px`;
    ghost.style.height = `${from.height}px`;
    fx.appendChild(ghost);
    const target = targetUid
      ? root.querySelector<HTMLElement>(`[data-ref="${targetUid}"] .unit-art`)
      : null;
    const to = target?.getBoundingClientRect();
    const tx = to ? to.left + to.width / 2 : window.innerWidth / 2;
    const ty = to ? to.top + to.height / 2 : window.innerHeight * 0.4;
    const dx = tx - (from.left + from.width / 2);
    const dy = ty - (from.top + from.height / 2);
    ghost
      .animate(
        [
          { transform: 'translate(0,0) scale(1)', opacity: 1 },
          {
            transform: `translate(${dx * 0.6}px,${dy * 0.6}px) scale(0.9) rotate(-4deg)`,
            opacity: 1,
            offset: 0.6,
          },
          { transform: `translate(${dx}px,${dy}px) scale(0.35) rotate(8deg)`, opacity: 0 },
        ],
        { duration: 300, easing: 'cubic-bezier(.3,.7,.4,1)' },
      )
      .finished.finally(() => ghost.remove());
  }

  function banner(text: string, who: 'player' | 'enemy'): void {
    const el = document.createElement('div');
    el.className = `turn-banner turn-banner--${who}`;
    el.textContent = text;
    el.setAttribute('role', 'status');
    fx.appendChild(el);
    setTimeout(() => el.remove(), reduced ? 700 : 1100);
  }

  // ───────── 입력 ─────────

  function enemyAt(x: number, y: number): string | null {
    for (const el of document.elementsFromPoint(x, y)) {
      const t = (el as HTMLElement).closest?.<HTMLElement>('[data-target]');
      if (t) return t.dataset.target ?? null;
    }
    return null;
  }

  /** 대상 위에 있을 때 카드 숫자를 그 대상 기준으로 다시 계산 */
  function setHoverTarget(uid: string | null): void {
    if (uid === hoverTarget) return;
    hoverTarget = uid;
    root.querySelectorAll<HTMLElement>('[data-target]').forEach((el) => {
      el.classList.toggle('is-hover-target', el.dataset.target === uid);
    });
    // 손패 숫자만 갱신 (드래그 중인 카드 요소는 유지)
    for (const c of state.hand) {
      const el = root.querySelector<HTMLElement>(`.hand .card[data-uid="${c.uid}"] .card-desc`);
      const fresh = document.createElement('div');
      fresh.innerHTML = renderCardFace(c, {
        values: previewCardValues(state, c, uid ?? undefined),
      });
      const desc = fresh.querySelector('.card-desc');
      if (el && desc) el.innerHTML = desc.innerHTML;
    }
  }

  function onPointerDown(e: PointerEvent): void {
    if (busy || pileView || state.phase !== 'player') return;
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
    if (!drag) {
      // 대상 선택 중이면 마우스를 올린 적 기준으로 숫자 갱신
      if (selected) setHoverTarget(enemyAt(e.clientX, e.clientY));
      return;
    }
    if (e.pointerId !== drag.pointerId) return;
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
    const card = state.hand.find((c) => c.uid === drag!.uid);
    setHoverTarget(card && cardNeedsTarget(card) ? enemyAt(e.clientX, e.clientY) : null);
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
    hoverTarget = null;
    render(); // 제자리로
  }

  function onClick(e: MouseEvent): void {
    const t = e.target as HTMLElement;
    const action = t.closest<HTMLElement>('[data-action]')?.dataset.action;
    if (action === 'end-turn') return void endTurn();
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
      if (e.key === 'Enter' && showResult) {
        // 다음 화면에서 포커스된 버튼이 같은 Enter로 눌리지 않도록
        e.preventDefault();
        opts.onFinish(state);
      }
      return;
    }
    if (busy) return;
    if (e.key === 'Escape' && selected) {
      selected = null;
      hoverTarget = null;
      render();
      return;
    }
    if (e.key === 'e' || e.key === 'E' || e.key === 'ㄷ') {
      void endTurn();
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
      hoverTarget = null;
      render();
    },
    opt,
  );
  root.addEventListener('click', onClick, opt);
  window.addEventListener('keydown', onKey, opt);

  render({ dealing: state.turn === 1 && state.phase === 'player' });
  if (state.turn === 1 && state.phase === 'player') banner('전투 시작', 'player');
  afterEvents(state.events); // 첫 턴 유물 발동 등

  return () => {
    alive = false;
    ac.abort();
    fx.remove();
    root.innerHTML = '';
  };
}
