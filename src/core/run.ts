// 런 전체 상태 전이: 맵 → 노드(전투·휴식처·상점·이벤트·보물) → 맵 … → 보스 → 게임 종료
// 입력 state는 바꾸지 않고, structuredClone한 draft만 수정해 돌려준다.
import { CARDS, REWARD_POOL, STARTER_DECK } from '../data/cards';
import { ENCOUNTERS, HARD_ENCOUNTER_FLOOR } from '../data/enemies';
import { EVENTS } from '../data/events';
import { RELIC_PRICE, RELICS } from '../data/relics';
import { cardName, getCardDef, makeCard, makeDeck } from './cards';
import { combatReducer, createCombat } from './combat';
import { generateMap, getNode } from './map';
import { createRng, nextFloat, nextInt, pick, shuffle } from './rng';
import type { CardInstance, MapNode, RunAction, RunEffect, RunState } from './types';

export const START_HP = 80;
export const START_GOLD = 99;
export const REST_HEAL_RATIO = 0.3;
export const REWARD_CARD_COUNT = 3;
export const SHOP_CARD_COUNT = 5;
export const SHOP_REMOVE_PRICE = 75;
export const SHOP_RELIC_COUNT = 2;

/** 노드 종류별 전투 보상 */
const COMBAT_REWARD = {
  combat: { gold: [12, 20], rareChance: 0.1 },
  elite: { gold: [28, 38], rareChance: 0.35 },
} as const;
const CARD_PRICE = { common: [45, 60], rare: [130, 160], starter: [0, 0] } as const;

export function createRun(seed: number): RunState {
  const deck = makeDeck(STARTER_DECK);
  return {
    seed,
    // 맵과 런 진행이 서로의 난수 소비에 영향을 주지 않도록 시드를 나눈다
    rng: createRng(seed ^ 0x5bd1e995),
    hp: START_HP,
    maxHp: START_HP,
    gold: START_GOLD,
    deck,
    nextCardId: deck.length + 1,
    map: generateMap(seed),
    path: [],
    screen: { type: 'map' },
    seenEvents: [],
    relics: [],
  };
}

export function currentNode(run: RunState): MapNode | undefined {
  const id = run.path[run.path.length - 1];
  return id ? getNode(run.map, id) : undefined;
}

/** 지금 이동할 수 있는 노드들 */
export function reachableNodes(run: RunState): MapNode[] {
  if (run.screen.type !== 'map') return [];
  const cur = currentNode(run);
  if (!cur) return run.map.floors[0] ?? [];
  return cur.next.map((id) => getNode(run.map, id)!);
}

export function restHealAmount(run: RunState): number {
  return Math.min(Math.floor(run.maxHp * REST_HEAL_RATIO), run.maxHp - run.hp);
}

export function upgradableCards(run: RunState): CardInstance[] {
  return run.deck.filter((c) => !c.upgraded);
}

export function runReducer(run: RunState, action: RunAction): RunState {
  const s = run.screen;
  switch (action.type) {
    case 'chooseNode': {
      const node = reachableNodes(run).find((n) => n.id === action.nodeId);
      if (!node) return run;
      return produce(run, (d) => {
        d.path.push(node.id);
        enterNode(d, node);
      });
    }

    case 'combat': {
      if (s.type !== 'combat') return run;
      const combat = combatReducer(s.combat, action.action);
      if (combat === s.combat) return run;
      return { ...run, screen: { ...s, combat } };
    }

    case 'finishCombat': {
      if (s.type !== 'combat' || s.combat.phase === 'player') return run;
      return produce(run, (d) => {
        d.hp = s.combat.player.hp;
        if (s.combat.phase === 'lost') {
          d.screen = { type: 'gameover', won: false };
          return;
        }
        for (const id of d.relics) {
          for (const t of RELICS[id]?.triggers ?? []) {
            if (t.on === 'combatWin') applyRunEffects(d, t.runEffects);
          }
        }
        if (s.nodeType === 'boss') {
          d.screen = { type: 'gameover', won: true };
          return;
        }
        const cfg = COMBAT_REWARD[s.nodeType];
        const gold = nextInt(d.rng, cfg.gold[0], cfg.gold[1]);
        d.gold += gold;
        const cards = rollRewardCards(d, cfg.rareChance);
        const relic = s.nodeType === 'elite' ? rollRelic(d) : undefined;
        if (relic) gainRelic(d, relic);
        d.screen = { type: 'reward', gold, cards, ...(relic ? { relic } : {}) };
      });
    }

    case 'takeRewardCard': {
      if (s.type !== 'reward') return run;
      const defId = s.cards[action.index];
      if (!defId) return run;
      return produce(run, (d) => {
        addCard(d, defId);
        d.screen = { type: 'map' };
      });
    }

    case 'restHeal': {
      if (s.type !== 'rest') return run;
      return produce(run, (d) => {
        d.hp += restHealAmount(d);
        d.screen = { type: 'map' };
      });
    }

    case 'restUpgrade': {
      if (s.type !== 'rest') return run;
      const idx = run.deck.findIndex((c) => c.uid === action.cardUid && !c.upgraded);
      if (idx < 0) return run;
      return produce(run, (d) => {
        d.deck[idx]!.upgraded = true;
        d.screen = { type: 'map' };
      });
    }

    case 'buyCard': {
      if (s.type !== 'shop') return run;
      const item = s.cards[action.index];
      if (!item || item.sold || item.price > run.gold) return run;
      return produce(run, (d) => {
        if (d.screen.type !== 'shop') return;
        d.gold -= item.price;
        d.screen.cards[action.index]!.sold = true;
        addCard(d, item.defId);
      });
    }

    case 'buyRelic': {
      if (s.type !== 'shop') return run;
      const item = s.relics[action.index];
      if (!item || item.sold || item.price > run.gold) return run;
      return produce(run, (d) => {
        if (d.screen.type !== 'shop') return;
        d.gold -= item.price;
        d.screen.relics[action.index]!.sold = true;
        gainRelic(d, item.relicId);
      });
    }

    case 'removeCard': {
      if (s.type !== 'shop' || s.removeUsed || s.removePrice > run.gold) return run;
      const idx = run.deck.findIndex((c) => c.uid === action.cardUid);
      if (idx < 0) return run;
      return produce(run, (d) => {
        if (d.screen.type !== 'shop') return;
        d.gold -= s.removePrice;
        d.deck.splice(idx, 1);
        d.screen.removeUsed = true;
      });
    }

    case 'eventChoice': {
      if (s.type !== 'event' || s.result) return run;
      const option = EVENTS[s.eventId]?.options[action.index];
      if (!option || !meetsRequirement(run, option.requires)) return run;
      return produce(run, (d) => {
        const lines = option.outcome ? [option.outcome] : [];
        lines.push(...applyRunEffects(d, option.effects));
        d.screen = d.hp <= 0 ? { type: 'gameover', won: false } : { ...s, result: lines };
      });
    }

    case 'leave': {
      const canLeave =
        s.type === 'reward' ||
        s.type === 'shop' ||
        s.type === 'treasure' ||
        (s.type === 'event' && s.result !== undefined);
      if (!canLeave) return run;
      return { ...run, screen: { type: 'map' } };
    }
  }
}

export function meetsRequirement(run: RunState, req?: { gold?: number }): boolean {
  return !req || run.gold >= (req.gold ?? 0);
}

// ───────────────────────── 내부 ─────────────────────────

function produce(run: RunState, recipe: (draft: RunState) => void): RunState {
  const d = structuredClone(run);
  recipe(d);
  return d;
}

function enterNode(d: RunState, node: MapNode): void {
  switch (node.type) {
    case 'combat':
    case 'elite':
    case 'boss': {
      const pool: readonly (readonly string[])[] =
        node.type === 'combat'
          ? ENCOUNTERS[node.floor >= HARD_ENCOUNTER_FLOOR ? 'hard' : 'normal'].filter(
              (e) => e.join('+') !== d.lastEncounter,
            )
          : ENCOUNTERS[node.type];
      const enemyIds = pick(d.rng, pool);
      if (node.type === 'combat') d.lastEncounter = enemyIds.join('+');
      d.screen = {
        type: 'combat',
        nodeType: node.type,
        combat: createCombat({
          seed: nextInt(d.rng, 0, 0xffffffff),
          deck: d.deck,
          enemyIds,
          playerHp: d.hp,
          playerMaxHp: d.maxHp,
          relics: d.relics,
        }),
      };
      return;
    }
    case 'rest':
      d.screen = { type: 'rest' };
      return;
    case 'shop':
      d.screen = {
        type: 'shop',
        cards: rollShopCards(d),
        relics: rollShopRelics(d),
        removePrice: SHOP_REMOVE_PRICE,
        removeUsed: false,
      };
      return;
    case 'event': {
      const all = Object.keys(EVENTS);
      const unseen = all.filter((id) => !d.seenEvents.includes(id));
      const eventId = pick(d.rng, unseen.length ? unseen : all);
      d.seenEvents.push(eventId);
      d.screen = { type: 'event', eventId };
      return;
    }
    case 'treasure': {
      const relic = rollRelic(d);
      if (relic) {
        gainRelic(d, relic);
        d.screen = { type: 'treasure', gold: 0, relic };
      } else {
        const gold = nextInt(d.rng, 50, 80);
        d.gold += gold;
        d.screen = { type: 'treasure', gold };
      }
      return;
    }
  }
}

/** 아직 없는 유물 하나 (exclude 제외). 남은 게 없으면 undefined */
function rollRelic(d: RunState, exclude: readonly string[] = []): string | undefined {
  const pool = Object.keys(RELICS).filter((id) => !d.relics.includes(id) && !exclude.includes(id));
  return pool.length ? pick(d.rng, pool) : undefined;
}

function rollShopRelics(d: RunState) {
  const out: { relicId: string; price: number; sold: boolean }[] = [];
  for (let i = 0; i < SHOP_RELIC_COUNT; i++) {
    const relicId = rollRelic(
      d,
      out.map((r) => r.relicId),
    );
    if (!relicId) break;
    const [lo, hi] = RELIC_PRICE[RELICS[relicId]!.rarity];
    out.push({ relicId, price: nextInt(d.rng, lo, hi), sold: false });
  }
  return out;
}

/** 유물 획득 + 즉시 발동 효과 */
export function gainRelic(d: RunState, relicId: string): void {
  if (d.relics.includes(relicId)) return;
  d.relics.push(relicId);
  for (const t of RELICS[relicId]?.triggers ?? []) {
    if (t.on === 'pickup') applyRunEffects(d, t.runEffects);
  }
}

function addCard(d: RunState, defId: string, upgraded = false): CardInstance {
  const card = makeCard(defId, `c${d.nextCardId++}`, upgraded);
  d.deck.push(card);
  return card;
}

const byRarity = (rarity: 'common' | 'rare') =>
  REWARD_POOL.filter((id) => CARDS[id]!.rarity === rarity);

/** 서로 다른 카드 n장. 장마다 rareChance 확률로 희귀 */
function rollRewardCards(d: RunState, rareChance: number, n = REWARD_CARD_COUNT): string[] {
  const out: string[] = [];
  while (out.length < n) {
    const rarity = nextFloat(d.rng) < rareChance ? 'rare' : 'common';
    const choices = byRarity(rarity).filter((id) => !out.includes(id));
    out.push(pick(d.rng, choices));
  }
  return out;
}

function rollShopCards(d: RunState) {
  // 일반 4장 + 희귀 1장
  const commons = shuffle(d.rng, byRarity('common')).slice(0, SHOP_CARD_COUNT - 1);
  const rare = pick(d.rng, byRarity('rare'));
  return [...commons, rare].map((defId) => {
    const [lo, hi] = CARD_PRICE[getCardDef(defId).rarity];
    return { defId, price: nextInt(d.rng, lo, hi), sold: false };
  });
}

/** 런 효과 적용. 결과 문장 목록을 돌려준다. */
export function applyRunEffects(d: RunState, effects: readonly RunEffect[]): string[] {
  const lines: string[] = [];
  for (const e of effects) {
    switch (e.type) {
      case 'gold': {
        const delta = Math.max(e.amount, -d.gold);
        d.gold += delta;
        lines.push(delta >= 0 ? `골드 +${delta}` : `골드 ${delta}`);
        break;
      }
      case 'hp': {
        if (e.amount >= 0) {
          const healed = Math.min(e.amount, d.maxHp - d.hp);
          d.hp += healed;
          lines.push(`체력 ${healed} 회복`);
        } else {
          const loss = Math.min(-e.amount, d.hp);
          d.hp -= loss;
          lines.push(`체력 ${loss} 잃음`);
        }
        break;
      }
      case 'maxHp':
        d.maxHp += e.amount;
        d.hp += Math.max(0, e.amount);
        lines.push(`최대 체력 +${e.amount}`);
        break;
      case 'addCard': {
        const defId = e.cardId ?? pick(d.rng, byRarity(e.rarity ?? 'common'));
        const card = addCard(d, defId);
        lines.push(`카드 획득: ${cardName(card)}`);
        break;
      }
      case 'upgradeRandom': {
        const targets = shuffle(d.rng, upgradableCards(d)).slice(0, e.count);
        for (const t of targets) {
          d.deck.find((c) => c.uid === t.uid)!.upgraded = true;
          lines.push(`카드 강화: ${cardName({ ...t, upgraded: true })}`);
        }
        if (targets.length === 0) lines.push('강화할 카드가 없다');
        break;
      }
      case 'chance': {
        const ok = nextFloat(d.rng) < e.chance;
        lines.push(ok ? '성공!' : '실패…');
        lines.push(...applyRunEffects(d, ok ? e.success : e.fail));
        break;
      }
    }
  }
  return lines;
}
