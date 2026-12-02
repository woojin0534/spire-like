// 전투 규칙. combatReducer(state, action) → 새 state.
// 내부에서는 state를 structuredClone한 draft만 수정하므로 입력 state는 절대 바뀌지 않는다.
import { ENEMIES } from '../data/enemies';
import { RELICS } from '../data/relics';
import { cardName, getCardStats, needsTarget, STATUS_INFO } from './cards';
import { createRng, nextInt, shuffle, weightedPick } from './rng';
import type {
  CardInstance,
  Combatant,
  CombatAction,
  CombatState,
  Effect,
  EnemyDef,
  EnemyState,
  RngState,
  StatusKey,
  Statuses,
  TargetRef,
} from './types';

export const PLAYER_ENERGY = 3;
export const HAND_SIZE = 5;
export const MAX_HAND_SIZE = 10;

// ───────────────────────── 계산식 (순수 함수) ─────────────────────────

/** 피해 계산: 기본값 → 힘 → 약화 → 취약, 마지막에 내림. 방어도 차감은 applyDamage에서. */
export function calcAttackDamage(
  base: number,
  attacker: Statuses,
  defender: Statuses,
  strengthMultiplier = 1,
): number {
  let dmg = base + (attacker.strength ?? 0) * strengthMultiplier;
  if ((attacker.weak ?? 0) > 0) dmg *= 0.75;
  if ((defender.vulnerable ?? 0) > 0) dmg *= 1.5;
  return Math.max(0, Math.floor(dmg));
}

export function calcBlock(base: number, statuses: Statuses): number {
  return Math.max(0, base + (statuses.dexterity ?? 0));
}

/** 방어도가 먼저 흡수하고 남은 만큼 체력 감소. 대상 객체를 직접 수정한다. */
export function applyDamage(
  target: Combatant,
  amount: number,
): { hpLoss: number; blocked: number } {
  const blocked = Math.min(target.block, amount);
  target.block -= blocked;
  const hpLoss = Math.min(target.hp, amount - blocked);
  target.hp -= hpLoss;
  return { hpLoss, blocked };
}

// ───────────────────────── 적 행동 선택 ─────────────────────────

export function getEnemyDef(defId: string): EnemyDef {
  const def = ENEMIES[defId];
  if (!def) throw new Error(`알 수 없는 적: ${defId}`);
  return def;
}

export function chooseEnemyMove(def: EnemyDef, history: readonly string[], rng: RngState): string {
  const p = def.pattern;
  if (p.type === 'cycle') {
    const opening = p.opening ?? [];
    const i = history.length;
    if (i < opening.length) return opening[i]!;
    return p.moves[(i - opening.length) % p.moves.length]!;
  }
  // random: 같은 행동을 maxRepeat번 넘게 연속으로 쓰지 않는다
  const maxRepeat = p.maxRepeat ?? Infinity;
  const last = history[history.length - 1];
  let run = 0;
  for (let i = history.length - 1; i >= 0 && history[i] === last; i--) run++;
  const weights = { ...p.weights };
  if (last !== undefined && run >= maxRepeat && Object.keys(weights).length > 1)
    delete weights[last];
  return weightedPick(rng, weights);
}

export interface Intent {
  moveName: string;
  attack?: { damage: number; times: number };
  defend: boolean;
  buff: boolean;
  debuff: boolean;
}

/** 적의 다음 행동을 화면에 보여줄 형태로. 공격 수치는 현재 상태이상을 반영한다. */
export function getIntent(state: CombatState, enemy: EnemyState): Intent {
  const move = getEnemyDef(enemy.defId).moves[enemy.nextMove]!;
  const intent: Intent = { moveName: move.name, defend: false, buff: false, debuff: false };
  for (const e of move.effects) {
    if (e.type === 'damage' && !intent.attack) {
      intent.attack = {
        damage: calcAttackDamage(
          e.amount,
          enemy.statuses,
          state.player.statuses,
          e.strengthMultiplier,
        ),
        times: e.times ?? 1,
      };
    } else if (e.type === 'block') intent.defend = true;
    else if (e.type === 'applyStatus') {
      if (e.target === 'self') intent.buff = true;
      else intent.debuff = true;
    }
  }
  return intent;
}

// ───────────────────────── 전투 생성 ─────────────────────────

export interface CreateCombatOptions {
  seed: number;
  deck: readonly CardInstance[];
  enemyIds: readonly string[];
  playerHp: number;
  playerMaxHp: number;
  relics?: readonly string[];
}

export function createCombat(opts: CreateCombatOptions): CombatState {
  const rng = createRng(opts.seed);
  const enemies: EnemyState[] = opts.enemyIds.map((id, i) => {
    const def = getEnemyDef(id);
    const hp = nextInt(rng, def.hp[0], def.hp[1]);
    return {
      uid: `e${i}`,
      defId: id,
      name: def.name,
      hp,
      maxHp: hp,
      block: 0,
      statuses: {},
      nextMove: chooseEnemyMove(def, [], rng),
      moveHistory: [],
    };
  });
  const draft: CombatState = {
    player: {
      hp: opts.playerHp,
      maxHp: opts.playerMaxHp,
      block: 0,
      statuses: {},
      energy: 0,
    },
    enemies,
    drawPile: shuffle(rng, opts.deck),
    hand: [],
    discardPile: [],
    exhaustPile: [],
    turn: 0,
    phase: 'player',
    rng,
    log: [`전투 시작: ${enemies.map((e) => e.name).join(', ')}`],
    events: [],
    relics: [...(opts.relics ?? [])],
  };
  startPlayerTurn(draft);
  return draft;
}

// ───────────────────────── reducer ─────────────────────────

export function combatReducer(state: CombatState, action: CombatAction): CombatState {
  if (state.phase !== 'player') return state;
  switch (action.type) {
    case 'playCard': {
      if (!canPlayCard(state, action.cardUid, action.targetUid)) return state;
      const draft = structuredClone(state);
      draft.events = [];
      playCard(draft, action.cardUid, action.targetUid);
      return draft;
    }
    case 'endTurn': {
      const draft = structuredClone(state);
      draft.events = [];
      runEndTurn(draft);
      return draft;
    }
  }
}

/** 턴 종료를 연출용으로 쪼갠 한 단계 */
export interface TurnStep {
  kind: 'playerEnd' | 'enemy' | 'playerStart';
  /** kind가 enemy일 때 행동한 적 */
  enemyUid?: string;
  moveName?: string;
  /** 이 단계까지 진행한 상태. events에는 이 단계에서 생긴 것만 들어 있다 */
  state: CombatState;
}

/**
 * combatReducer(state, endTurn)과 같은 결과를 단계별 스냅숏으로 돌려준다.
 * UI가 적 행동을 하나씩 보여줄 때 쓴다. 마지막 단계의 state가 최종 상태다.
 */
export function endTurnSteps(state: CombatState): TurnStep[] {
  if (state.phase !== 'player') return [];
  const d = structuredClone(state);
  d.events = [];
  const steps: TurnStep[] = [];
  runEndTurn(d, (kind, enemy) => {
    steps.push({
      kind,
      ...(enemy ? { enemyUid: enemy.uid, moveName: enemy.moveName } : {}),
      state: structuredClone(d),
    });
    d.events = [];
  });
  return steps;
}

type StepHook = (kind: TurnStep['kind'], enemy?: { uid: string; moveName: string }) => void;

function runEndTurn(d: CombatState, onStep?: StepHook): void {
  endPlayerTurn(d);
  onStep?.('playerEnd');
  if (d.phase === 'player') enemyTurn(d, onStep);
  if (d.phase === 'player') {
    startPlayerTurn(d);
    onStep?.('playerStart');
  }
}

/** 카드에 표시할 실제 수치. effects와 같은 순서, 수치가 없는 효과는 undefined */
export function previewCardValues(
  state: CombatState,
  card: CardInstance,
  targetUid?: string,
): (number | undefined)[] {
  const stats = getCardStats(card);
  const alive = aliveEnemies(state);
  const target =
    state.enemies.find((e) => e.uid === targetUid && e.hp > 0) ??
    (alive.length === 1 ? alive[0] : undefined);
  return stats.effects.map((e) => {
    if (e.type === 'damage') {
      return calcAttackDamage(
        e.amount,
        state.player.statuses,
        target?.statuses ?? {},
        e.strengthMultiplier,
      );
    }
    if (e.type === 'block') return calcBlock(e.amount, state.player.statuses);
    return undefined;
  });
}

export function canPlayCard(state: CombatState, cardUid: string, targetUid?: string): boolean {
  if (state.phase !== 'player') return false;
  const card = state.hand.find((c) => c.uid === cardUid);
  if (!card) return false;
  const stats = getCardStats(card);
  if (stats.cost > state.player.energy) return false;
  if (needsTarget(stats.effects)) {
    const target = state.enemies.find((e) => e.uid === targetUid);
    if (!target || target.hp <= 0) return false;
  }
  return true;
}

export function aliveEnemies(state: CombatState): EnemyState[] {
  return state.enemies.filter((e) => e.hp > 0);
}

// ───────────────────────── 내부 단계 (draft를 직접 수정) ─────────────────────────

function startPlayerTurn(d: CombatState): void {
  d.turn += 1;
  d.player.block = 0;
  d.player.energy = PLAYER_ENERGY;
  d.log.push(`── ${d.turn}턴 ──`);
  triggerRelics(d);
  if (d.phase === 'player') drawCards(d, HAND_SIZE);
}

/** 턴 시작 시 유물 발동 (첫 턴이면 전투 시작 유물도) */
function triggerRelics(d: CombatState): void {
  for (const id of d.relics) {
    const def = RELICS[id];
    if (!def) continue;
    for (const t of def.triggers) {
      const fires =
        (t.on === 'combatStart' && d.turn === 1) ||
        (t.on === 'turnStart' && (!t.every || d.turn % t.every === 0));
      if (!fires || !('effects' in t)) continue;
      d.events.push({ kind: 'relic', relicId: id });
      d.log.push(`유물 발동: ${def.name}`);
      runEffects(d, 'player', t.effects);
    }
  }
}

function drawCards(d: CombatState, count: number): void {
  for (let i = 0; i < count; i++) {
    if (d.drawPile.length === 0) {
      if (d.discardPile.length === 0) return;
      d.drawPile = shuffle(d.rng, d.discardPile);
      d.discardPile = [];
      d.log.push('버린 더미를 섞어 뽑을 더미로');
    }
    const card = d.drawPile.shift()!;
    if (d.hand.length >= MAX_HAND_SIZE) d.discardPile.push(card);
    else d.hand.push(card);
  }
}

function playCard(d: CombatState, cardUid: string, targetUid?: string): void {
  const idx = d.hand.findIndex((c) => c.uid === cardUid);
  const card = d.hand.splice(idx, 1)[0]!;
  const stats = getCardStats(card);
  d.player.energy -= stats.cost;
  const target = d.enemies.find((e) => e.uid === targetUid);
  d.log.push(`플레이어: ${cardName(card)}${target ? ` → ${target.name}` : ''}`);

  runEffects(d, 'player', stats.effects, targetUid);

  if (stats.type === 'power') {
    // 파워는 사용하면 전투에서 빠진다
  } else if (stats.exhaust) d.exhaustPile.push(card);
  else d.discardPile.push(card);
}

function endPlayerTurn(d: CombatState): void {
  d.discardPile.push(...d.hand);
  d.hand = [];
  endOfTurnStatuses(d, 'player');
}

function enemyTurn(d: CombatState, onStep?: StepHook): void {
  for (const enemy of d.enemies) {
    if (enemy.hp <= 0) continue;
    enemy.block = 0;
    const def = getEnemyDef(enemy.defId);
    const move = def.moves[enemy.nextMove]!;
    d.log.push(`${enemy.name}: ${move.name}`);
    runEffects(d, enemy.uid, move.effects, 'player');
    if (d.phase !== 'player') {
      onStep?.('enemy', { uid: enemy.uid, moveName: move.name });
      return;
    }
    endOfTurnStatuses(d, enemy.uid);
    enemy.moveHistory.push(enemy.nextMove);
    enemy.nextMove = chooseEnemyMove(def, enemy.moveHistory, d.rng);
    onStep?.('enemy', { uid: enemy.uid, moveName: move.name });
  }
}

function endOfTurnStatuses(d: CombatState, who: TargetRef): void {
  const c = getCombatant(d, who);
  const s = c.statuses;
  if (s.metallicize) gainBlock(d, who, s.metallicize);
  if (s.ritual) addStatus(d, who, 'strength', s.ritual);
  for (const key of ['weak', 'vulnerable'] as const) {
    const v = s[key];
    if (v !== undefined) {
      if (v <= 1) delete s[key];
      else s[key] = v - 1;
    }
  }
}

function getCombatant(d: CombatState, ref: TargetRef): Combatant {
  if (ref === 'player') return d.player;
  const e = d.enemies.find((x) => x.uid === ref);
  if (!e) throw new Error(`대상 없음: ${ref}`);
  return e;
}

function nameOf(d: CombatState, ref: TargetRef): string {
  return ref === 'player' ? '플레이어' : (d.enemies.find((e) => e.uid === ref)?.name ?? ref);
}

function resolveTargets(
  d: CombatState,
  source: TargetRef,
  target: 'self' | 'target' | 'allOpponents',
  chosen?: TargetRef,
): TargetRef[] {
  if (target === 'self') return [source];
  if (source !== 'player') return ['player'];
  if (target === 'allOpponents') return aliveEnemies(d).map((e) => e.uid);
  const e = d.enemies.find((x) => x.uid === chosen && x.hp > 0);
  return e ? [e.uid] : [];
}

function gainBlock(d: CombatState, who: TargetRef, amount: number): void {
  if (amount <= 0) return;
  getCombatant(d, who).block += amount;
  d.events.push({ kind: 'block', target: who, amount });
}

function addStatus(d: CombatState, who: TargetRef, status: StatusKey, amount: number): void {
  const c = getCombatant(d, who);
  c.statuses[status] = (c.statuses[status] ?? 0) + amount;
  d.events.push({ kind: 'status', target: who, status, amount });
  d.log.push(`  ${nameOf(d, who)}: ${STATUS_INFO[status].name} +${amount}`);
}

/** 공통 효과 처리기. 카드와 적 행동이 모두 이 함수로 실행된다. */
function runEffects(
  d: CombatState,
  source: TargetRef,
  effects: readonly Effect[],
  chosenTarget?: TargetRef,
): void {
  const actor = getCombatant(d, source);
  for (const e of effects) {
    if (d.phase !== 'player') return;
    switch (e.type) {
      case 'damage': {
        const times = e.times ?? 1;
        for (let i = 0; i < times; i++) {
          for (const t of resolveTargets(d, source, e.target ?? 'target', chosenTarget)) {
            const victim = getCombatant(d, t);
            if (victim.hp <= 0) continue;
            const dmg = calcAttackDamage(
              e.amount,
              actor.statuses,
              victim.statuses,
              e.strengthMultiplier,
            );
            const { hpLoss, blocked } = applyDamage(victim, dmg);
            d.events.push({ kind: 'damage', target: t, amount: hpLoss, blocked });
            d.log.push(
              `  ${nameOf(d, t)}에게 피해 ${hpLoss}${blocked ? ` (방어 ${blocked})` : ''}`,
            );
            checkDeath(d, t);
          }
          if (d.phase !== 'player') return;
        }
        break;
      }
      case 'block': {
        const amount = source === 'player' ? calcBlock(e.amount, actor.statuses) : e.amount;
        gainBlock(d, source, amount);
        break;
      }
      case 'applyStatus':
        for (const t of resolveTargets(d, source, e.target, chosenTarget)) {
          addStatus(d, t, e.status, e.amount);
        }
        break;
      case 'draw':
        drawCards(d, e.amount);
        break;
      case 'gainEnergy':
        d.player.energy += e.amount;
        break;
      case 'heal': {
        const healed = Math.min(e.amount, actor.maxHp - actor.hp);
        actor.hp += healed;
        d.events.push({ kind: 'heal', target: source, amount: healed });
        break;
      }
      case 'loseHp': {
        const loss = Math.min(e.amount, actor.hp);
        actor.hp -= loss;
        d.events.push({ kind: 'damage', target: source, amount: loss, blocked: 0 });
        checkDeath(d, source);
        break;
      }
    }
  }
}

function checkDeath(d: CombatState, who: TargetRef): void {
  const c = getCombatant(d, who);
  if (c.hp > 0) return;
  d.events.push({ kind: 'death', target: who });
  if (who === 'player') {
    d.phase = 'lost';
    d.log.push('플레이어 사망');
    return;
  }
  d.log.push(`  ${nameOf(d, who)} 처치`);
  if (aliveEnemies(d).length === 0) {
    d.phase = 'won';
    d.log.push('전투 승리');
  }
}
