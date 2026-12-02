import { describe, expect, it } from 'vitest';
import { combatReducer, createCombat, endTurnSteps, previewCardValues } from '../src/core/combat';
import { describeCard, describeCardParts, makeCard, makeDeck } from '../src/core/cards';
import { STARTER_DECK } from '../src/data/cards';
import type { CombatState } from '../src/core/types';

function setup(enemyIds = ['slime', 'slime'], seed = 3): CombatState {
  return createCombat({
    seed,
    deck: makeDeck(STARTER_DECK),
    enemyIds,
    playerHp: 80,
    playerMaxHp: 80,
  });
}

describe('endTurnSteps', () => {
  it('마지막 단계가 reducer 결과와 같다 (이벤트 제외)', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const s = setup(['slime', 'bandit'], seed);
      const steps = endTurnSteps(s);
      const expected = combatReducer(s, { type: 'endTurn' });
      const last = steps.at(-1)!.state;
      expect({ ...last, events: [] }).toEqual({ ...expected, events: [] });
      // 이벤트를 모두 이으면 reducer가 남긴 이벤트와 같다
      expect(steps.flatMap((st) => st.state.events)).toEqual(expected.events);
    }
  });

  it('단계 순서: 플레이어 턴 끝 → 살아 있는 적마다 한 번 → 다음 턴 시작', () => {
    const s = setup(['slime', 'slime']);
    s.enemies[1]!.hp = 0;
    const steps = endTurnSteps(s);
    expect(steps.map((st) => st.kind)).toEqual(['playerEnd', 'enemy', 'playerStart']);
    expect(steps[1]!.enemyUid).toBe('e0');
    expect(steps[1]!.moveName).toBeTruthy();
  });

  it('플레이어가 죽으면 그 적의 단계에서 끝난다', () => {
    const s = setup(['slime', 'slime']);
    s.player.hp = 1;
    const steps = endTurnSteps(s);
    expect(steps.at(-1)!.kind).toBe('enemy');
    expect(steps.at(-1)!.state.phase).toBe('lost');
  });

  it('입력 상태를 바꾸지 않는다', () => {
    const s = setup();
    const snap = structuredClone(s);
    endTurnSteps(s);
    expect(s).toEqual(snap);
  });
});

describe('카드 수치 미리보기', () => {
  it('힘·약화·취약·민첩을 반영한다', () => {
    const s = setup(['beetle']);
    const strike = makeCard('strike', 'x');
    const defend = makeCard('defend', 'y');
    expect(previewCardValues(s, strike)).toEqual([6]);
    s.player.statuses = { strength: 2, dexterity: 1 };
    expect(previewCardValues(s, strike)).toEqual([8]);
    expect(previewCardValues(s, defend)).toEqual([6]);
    s.enemies[0]!.statuses = { vulnerable: 1 };
    expect(previewCardValues(s, strike, 'e0')).toEqual([12]);
  });

  it('적이 여럿이고 대상이 없으면 대상 상태이상은 무시', () => {
    const s = setup(['slime', 'slime']);
    s.enemies[0]!.statuses = { vulnerable: 1 };
    expect(previewCardValues(s, makeCard('strike', 'x'))).toEqual([6]);
    expect(previewCardValues(s, makeCard('strike', 'x'), 'e0')).toEqual([9]);
  });

  it('설명 조각에 실제 값과 기본값이 함께 들어간다', () => {
    const parts = describeCardParts(makeCard('bash', 'x'), [12, undefined]);
    expect(parts[0]).toEqual(['피해 ', { value: 12, base: 8 }, '']);
    expect(describeCard(makeCard('bash', 'x'))).toBe('피해 8. 취약 2 부여');
  });
});
