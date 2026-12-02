import { describe, expect, it } from 'vitest';
import { CARDS, REWARD_POOL, STARTER_DECK } from '../src/data/cards';
import { cardNeedsTarget, describeCard, getCardStats, makeCard } from '../src/core/cards';

describe('카드 데이터', () => {
  it('시작 덱은 타격5 수비4 강타1', () => {
    const count = (id: string) => STARTER_DECK.filter((x) => x === id).length;
    expect(STARTER_DECK).toHaveLength(10);
    expect([count('strike'), count('defend'), count('bash')]).toEqual([5, 4, 1]);
  });

  it('보상 카드 풀은 약 20장이고 일반·희귀 등급이 모두 있다', () => {
    expect(REWARD_POOL.length).toBeGreaterThanOrEqual(18);
    const rarities = new Set(REWARD_POOL.map((id) => CARDS[id]!.rarity));
    expect(rarities).toEqual(new Set(['common', 'rare']));
    const types = new Set(REWARD_POOL.map((id) => CARDS[id]!.type));
    expect(types).toEqual(new Set(['attack', 'skill', 'power']));
  });

  it.each(Object.keys(CARDS))('%s: 강화 버전이 기본과 다르다', (id) => {
    const base = getCardStats(makeCard(id, 'x'));
    const up = getCardStats(makeCard(id, 'x', true));
    expect(up.upgrade).toBeDefined();
    expect(JSON.stringify({ c: up.cost, e: up.effects, x: up.exhaust })).not.toBe(
      JSON.stringify({ c: base.cost, e: base.effects, x: base.exhaust }),
    );
  });

  it('설명문은 effect 수치에서 만들어진다', () => {
    expect(describeCard(makeCard('bash', 'x'))).toBe('피해 8. 취약 2 부여');
    expect(describeCard(makeCard('bash', 'x', true))).toBe('피해 10. 취약 3 부여');
    expect(describeCard(makeCard('intimidate', 'x'))).toBe('모든 적에게 약화 1 부여. 소멸');
  });

  it('대상 지정 여부', () => {
    expect(cardNeedsTarget(makeCard('strike', 'x'))).toBe(true);
    expect(cardNeedsTarget(makeCard('trip', 'x'))).toBe(true);
    expect(cardNeedsTarget(makeCard('cleave', 'x'))).toBe(false);
    expect(cardNeedsTarget(makeCard('defend', 'x'))).toBe(false);
  });
});
