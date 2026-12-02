// 밸런스 확인용 자동 플레이 봇. 사람보다 단순한 규칙으로 런 전체를 진행한다.
// 결과 수치는 '이 정도 실력이면 어디서 죽는가'를 보는 기준선으로만 쓴다.
import { getCardDef, getCardStats, needsTarget } from '../core/cards';
import { aliveEnemies, calcAttackDamage, canPlayCard, getIntent } from '../core/combat';
import { createRun, meetsRequirement, reachableNodes, runReducer } from '../core/run';
import { createRng, nextFloat } from '../core/rng';
import type { CardInstance, CombatAction, CombatState, RunAction, RunState } from '../core/types';
import { EVENTS } from '../data/events';

// ───────── 전투 ─────────

function incomingDamage(s: CombatState): number {
  return aliveEnemies(s).reduce((sum, e) => {
    const a = getIntent(s, e).attack;
    return sum + (a ? a.damage * a.times : 0);
  }, 0);
}

function cardScore(s: CombatState, card: CardInstance, targetUid: string): number {
  const stats = getCardStats(card);
  const target = s.enemies.find((e) => e.uid === targetUid)!;
  let dmg = 0;
  let block = 0;
  for (const e of stats.effects) {
    if (e.type === 'damage') {
      const per = calcAttackDamage(
        e.amount,
        s.player.statuses,
        target.statuses,
        e.strengthMultiplier,
      );
      const hits = e.target === 'allOpponents' ? aliveEnemies(s).length : 1;
      dmg += per * (e.times ?? 1) * hits;
    }
    if (e.type === 'block') block += e.amount + (s.player.statuses.dexterity ?? 0);
  }
  const cost = Math.max(stats.cost, 0.5);
  if (stats.type === 'power') return 100;
  if (stats.effects.some((e) => e.type === 'gainEnergy')) return 95;
  if (dmg >= target.hp + target.block) return 90; // 처치 가능
  const unblocked = incomingDamage(s) - s.player.block;
  if (block > 0 && unblocked > 0) return 50 + Math.min(block, unblocked) / cost;
  if (dmg > 0) return 40 + dmg / cost;
  return 45; // 드로우·디버프 등
}

export function botCombatAction(s: CombatState): CombatAction {
  const alive = aliveEnemies(s);
  // 가장 약한 적부터
  const target = [...alive].sort((a, b) => a.hp + a.block - (b.hp + b.block))[0]!;
  let best: { uid: string; score: number } | null = null;
  for (const c of s.hand) {
    if (!canPlayCard(s, c.uid, target.uid)) continue;
    const score = cardScore(s, c, target.uid);
    if (!best || score > best.score) best = { uid: c.uid, score };
  }
  if (!best) return { type: 'endTurn' };
  const card = s.hand.find((c) => c.uid === best.uid)!;
  return {
    type: 'playCard',
    cardUid: best.uid,
    targetUid: needsTarget(getCardStats(card).effects) ? target.uid : undefined,
  };
}

// ───────── 런 ─────────

const CARD_VALUE: Record<string, number> = { rare: 3, common: 2, starter: 0 };

export function botRunAction(run: RunState, rand: () => number): RunAction {
  const s = run.screen;
  const hpRatio = run.hp / run.maxHp;
  switch (s.type) {
    case 'map': {
      const nodes = reachableNodes(run);
      const weight = (t: string) =>
        t === 'rest' ? (hpRatio < 0.5 ? 6 : 1) : t === 'elite' ? (hpRatio > 0.7 ? 2 : 0.2) : 1;
      const total = nodes.reduce((a, n) => a + weight(n.type), 0);
      let r = rand() * total;
      const node = nodes.find((n) => (r -= weight(n.type)) < 0) ?? nodes[0]!;
      return { type: 'chooseNode', nodeId: node.id };
    }
    case 'combat':
      if (s.combat.phase !== 'player') return { type: 'finishCombat' };
      return { type: 'combat', action: botCombatAction(s.combat) };
    case 'reward': {
      if (run.deck.length >= 22) return { type: 'leave' };
      let bestIdx = 0;
      s.cards.forEach((id, i) => {
        if (CARD_VALUE[getCardDef(id).rarity]! > CARD_VALUE[getCardDef(s.cards[bestIdx]!).rarity]!)
          bestIdx = i;
      });
      return { type: 'takeRewardCard', index: bestIdx };
    }
    case 'rest': {
      const up =
        run.deck.find((c) => !c.upgraded && getCardDef(c.defId).rarity !== 'starter') ??
        run.deck.find((c) => !c.upgraded && c.defId === 'bash') ??
        run.deck.find((c) => !c.upgraded);
      if (hpRatio < 0.6 || !up) return { type: 'restHeal' };
      return { type: 'restUpgrade', cardUid: up.uid };
    }
    case 'shop': {
      const relic = s.relics.findIndex((r) => !r.sold && r.price <= run.gold);
      if (relic >= 0) return { type: 'buyRelic', index: relic };
      const strike = run.deck.find((c) => c.defId === 'strike');
      if (!s.removeUsed && strike && run.gold >= s.removePrice)
        return { type: 'removeCard', cardUid: strike.uid };
      const card = s.cards.findIndex((c) => !c.sold && c.price <= run.gold);
      if (card >= 0) return { type: 'buyCard', index: card };
      return { type: 'leave' };
    }
    case 'event': {
      if (s.result) return { type: 'leave' };
      const ev = EVENTS[s.eventId]!;
      const idx = ev.options.findIndex(
        (o) =>
          meetsRequirement(run, o.requires) &&
          // 체력이 낮으면 체력을 잃는 선택지는 피한다
          !(hpRatio < 0.4 && o.effects.some((e) => e.type === 'hp' && e.amount < 0)),
      );
      return { type: 'eventChoice', index: idx >= 0 ? idx : ev.options.length - 1 };
    }
    case 'treasure':
      return { type: 'leave' };
    case 'gameover':
      throw new Error('게임이 끝났습니다');
  }
}

export interface RunResult {
  seed: number;
  won: boolean;
  floor: number;
  /** 죽은 전투의 적 조합 */
  diedTo?: string;
  hp: number;
  deckSize: number;
  relics: number;
}

export function simulateRun(seed: number, maxSteps = 20000): RunResult {
  let run = createRun(seed);
  const rng = createRng(seed ^ 0x1234567);
  const rand = () => nextFloat(rng);
  let lastCombat = '';
  for (let i = 0; i < maxSteps; i++) {
    if (run.screen.type === 'gameover') {
      return {
        seed,
        won: run.screen.won,
        floor: run.path.length,
        diedTo: run.screen.won ? undefined : lastCombat,
        hp: run.hp,
        deckSize: run.deck.length,
        relics: run.relics.length,
      };
    }
    if (run.screen.type === 'combat') {
      lastCombat = run.screen.combat.enemies.map((e) => e.defId).join('+');
    }
    const next = runReducer(run, botRunAction(run, rand));
    if (next === run) throw new Error(`봇 액션이 무시됨: ${run.screen.type}`);
    run = next;
  }
  throw new Error(`시드 ${seed}: ${maxSteps}단계 안에 끝나지 않음`);
}
