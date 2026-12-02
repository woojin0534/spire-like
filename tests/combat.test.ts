import { describe, expect, it } from 'vitest';
import {
  applyDamage,
  calcAttackDamage,
  chooseEnemyMove,
  combatReducer,
  createCombat,
  getIntent,
  HAND_SIZE,
  PLAYER_ENERGY,
} from '../src/core/combat';
import { makeCard, makeDeck } from '../src/core/cards';
import { createRng } from '../src/core/rng';
import type { CardInstance, CombatState } from '../src/core/types';
import { ENEMIES } from '../src/data/enemies';
import { STARTER_DECK } from '../src/data/cards';

function setup(opts: { deck?: CardInstance[]; enemies?: string[]; seed?: number } = {}) {
  return createCombat({
    seed: opts.seed ?? 1,
    deck: opts.deck ?? makeDeck(STARTER_DECK),
    enemyIds: opts.enemies ?? ['beetle'],
    playerHp: 80,
    playerMaxHp: 80,
  });
}

/** 손패를 원하는 카드로 바꾼 상태를 만든다 */
function withHand(state: CombatState, defIds: string[], upgraded = false): CombatState {
  const s = structuredClone(state);
  s.hand = defIds.map((id, i) => makeCard(id, `h${i}`, upgraded));
  return s;
}

describe('피해 계산', () => {
  it('기본 피해', () => expect(calcAttackDamage(6, {}, {})).toBe(6));
  it('힘은 더한다', () => expect(calcAttackDamage(6, { strength: 3 }, {})).toBe(9));
  it('약화는 25% 감소 후 내림', () => expect(calcAttackDamage(6, { weak: 1 }, {})).toBe(4));
  it('취약은 50% 증가 후 내림', () => expect(calcAttackDamage(7, {}, { vulnerable: 1 })).toBe(10));
  it('순서: 기본 → 힘 → 약화 → 취약', () => {
    // (6+2) * 0.75 * 1.5 = 9
    expect(calcAttackDamage(6, { strength: 2, weak: 1 }, { vulnerable: 2 })).toBe(9);
  });
  it('음수 힘으로 0 아래로 내려가지 않는다', () =>
    expect(calcAttackDamage(3, { strength: -5 }, {})).toBe(0));
  it('힘 배수', () => expect(calcAttackDamage(14, { strength: 2 }, {}, 3)).toBe(20));

  it('방어도가 먼저 흡수한다', () => {
    const t = { hp: 20, maxHp: 20, block: 5, statuses: {} };
    expect(applyDamage(t, 8)).toEqual({ hpLoss: 3, blocked: 5 });
    expect(t).toMatchObject({ hp: 17, block: 0 });
  });
  it('방어도가 충분하면 체력은 그대로', () => {
    const t = { hp: 20, maxHp: 20, block: 10, statuses: {} };
    expect(applyDamage(t, 8)).toEqual({ hpLoss: 0, blocked: 8 });
    expect(t).toMatchObject({ hp: 20, block: 2 });
  });
});

describe('전투 시작', () => {
  it('에너지 3, 손패 5장, 나머지는 뽑을 더미', () => {
    const s = setup();
    expect(s.player.energy).toBe(PLAYER_ENERGY);
    expect(s.hand).toHaveLength(HAND_SIZE);
    expect(s.drawPile).toHaveLength(10 - HAND_SIZE);
    expect(s.turn).toBe(1);
  });

  it('같은 시드면 같은 전투', () => {
    expect(setup({ seed: 5 })).toEqual(setup({ seed: 5 }));
  });

  it('적 체력은 정의된 범위 안', () => {
    const s = setup({ enemies: ['slime', 'slime'] });
    for (const e of s.enemies) {
      const [min, max] = ENEMIES.slime!.hp;
      expect(e.hp).toBeGreaterThanOrEqual(min);
      expect(e.hp).toBeLessThanOrEqual(max);
    }
  });
});

describe('카드 사용', () => {
  it('타격: 에너지 1 소모, 피해 6, 버린 더미로', () => {
    const s = withHand(setup(), ['strike']);
    const enemyHp = s.enemies[0]!.hp;
    const next = combatReducer(s, { type: 'playCard', cardUid: 'h0', targetUid: 'e0' });
    expect(next.player.energy).toBe(2);
    expect(next.enemies[0]!.hp).toBe(enemyHp - 6);
    expect(next.hand).toHaveLength(0);
    expect(next.discardPile.map((c) => c.uid)).toContain('h0');
    expect(next.events).toContainEqual({ kind: 'damage', target: 'e0', amount: 6, blocked: 0 });
  });

  it('입력 state를 변경하지 않는다', () => {
    const s = withHand(setup(), ['strike']);
    const snapshot = structuredClone(s);
    combatReducer(s, { type: 'playCard', cardUid: 'h0', targetUid: 'e0' });
    expect(s).toEqual(snapshot);
  });

  it('에너지가 부족하면 아무 일도 없다', () => {
    let s = withHand(setup(), ['bash']);
    s = { ...s, player: { ...s.player, energy: 1 } };
    expect(combatReducer(s, { type: 'playCard', cardUid: 'h0', targetUid: 'e0' })).toBe(s);
  });

  it('대상이 필요한 카드는 대상 없이 쓸 수 없다', () => {
    const s = withHand(setup(), ['strike']);
    expect(combatReducer(s, { type: 'playCard', cardUid: 'h0' })).toBe(s);
  });

  it('강타: 피해 8 + 취약 2', () => {
    const s = withHand(setup(), ['bash']);
    const next = combatReducer(s, { type: 'playCard', cardUid: 'h0', targetUid: 'e0' });
    expect(next.enemies[0]!.statuses.vulnerable).toBe(2);
    expect(next.enemies[0]!.hp).toBe(s.enemies[0]!.hp - 8);
  });

  it('취약 상태의 적에게 타격은 9 피해', () => {
    let s = withHand(setup(), ['bash', 'strike']);
    s = combatReducer(s, { type: 'playCard', cardUid: 'h0', targetUid: 'e0' });
    const hp = s.enemies[0]!.hp;
    s = combatReducer(s, { type: 'playCard', cardUid: 'h1', targetUid: 'e0' });
    expect(s.enemies[0]!.hp).toBe(hp - 9);
  });

  it('수비: 방어도 5, 민첩이 있으면 추가', () => {
    let s = withHand(setup(), ['defend']);
    s.player.statuses.dexterity = 2;
    s = combatReducer(s, { type: 'playCard', cardUid: 'h0' });
    expect(s.player.block).toBe(7);
  });

  it('베어가르기는 모든 적에게 피해', () => {
    const s = withHand(setup({ enemies: ['slime', 'slime'] }), ['cleave']);
    const next = combatReducer(s, { type: 'playCard', cardUid: 'h0' });
    next.enemies.forEach((e, i) => expect(e.hp).toBe(s.enemies[i]!.hp - 8));
  });

  it('연타는 두 번 때린다', () => {
    const s = withHand(setup(), ['twinStrike']);
    const next = combatReducer(s, { type: 'playCard', cardUid: 'h0', targetUid: 'e0' });
    expect(next.events.filter((e) => e.kind === 'damage')).toHaveLength(2);
    expect(next.enemies[0]!.hp).toBe(s.enemies[0]!.hp - 10);
  });

  it('소멸 카드는 소멸 더미로, 파워는 전투에서 빠진다', () => {
    let s = withHand(setup(), ['intimidate', 'inflame']);
    s = combatReducer(s, { type: 'playCard', cardUid: 'h0' });
    s = combatReducer(s, { type: 'playCard', cardUid: 'h1' });
    expect(s.exhaustPile.map((c) => c.uid)).toEqual(['h0']);
    expect(s.discardPile.map((c) => c.uid)).not.toContain('h1');
    expect(s.player.statuses.strength).toBe(2);
  });

  it('아드레날린: 에너지 +1, 2장 드로우', () => {
    const s = withHand(setup(), ['adrenaline']);
    const next = combatReducer(s, { type: 'playCard', cardUid: 'h0' });
    expect(next.player.energy).toBe(4);
    expect(next.hand).toHaveLength(2);
  });

  it('강화된 카드는 강화 수치를 쓴다', () => {
    const s = withHand(setup(), ['strike'], true);
    const next = combatReducer(s, { type: 'playCard', cardUid: 'h0', targetUid: 'e0' });
    expect(next.enemies[0]!.hp).toBe(s.enemies[0]!.hp - 9);
  });

  it('적을 모두 처치하면 승리', () => {
    let s = withHand(setup(), ['finisher']);
    s.enemies[0]!.hp = 10;
    s = combatReducer(s, { type: 'playCard', cardUid: 'h0', targetUid: 'e0' });
    expect(s.phase).toBe('won');
    expect(combatReducer(s, { type: 'endTurn' })).toBe(s);
  });

  it('죽은 적은 대상으로 지정할 수 없다', () => {
    let s = withHand(setup({ enemies: ['slime', 'slime'] }), ['finisher', 'strike']);
    s.enemies[0]!.hp = 5;
    s = combatReducer(s, { type: 'playCard', cardUid: 'h0', targetUid: 'e0' });
    expect(s.phase).toBe('player');
    expect(combatReducer(s, { type: 'playCard', cardUid: 'h1', targetUid: 'e0' })).toBe(s);
  });
});

describe('턴 진행', () => {
  it('턴 종료: 손패를 버리고, 적이 행동하고, 새 손패 5장', () => {
    const s = setup({ enemies: ['beetle'] }); // 갑각 벌레 첫 행동: 웅크리기(방어 9)
    const next = combatReducer(s, { type: 'endTurn' });
    expect(next.turn).toBe(2);
    expect(next.hand).toHaveLength(5);
    expect(next.discardPile).toHaveLength(5);
    expect(next.enemies[0]!.block).toBe(9);
    expect(next.enemies[0]!.nextMove).toBe('bite');
  });

  it('플레이어 방어도는 턴 시작 시 0이 된다', () => {
    let s = withHand(setup({ enemies: ['beetle'] }), ['defend']);
    s = combatReducer(s, { type: 'playCard', cardUid: 'h0' });
    expect(s.player.block).toBe(5);
    s = combatReducer(s, { type: 'endTurn' }); // 적은 웅크리기만 함
    expect(s.player.block).toBe(0);
  });

  it('적의 공격은 방어도로 막는다', () => {
    let s = setup({ enemies: ['beetle'] });
    s = combatReducer(s, { type: 'endTurn' }); // 웅크리기
    s = withHand(s, ['defend', 'defend']);
    s = combatReducer(s, { type: 'playCard', cardUid: 'h0' });
    s = combatReducer(s, { type: 'playCard', cardUid: 'h1' });
    s = combatReducer(s, { type: 'endTurn' }); // 물어뜯기 11
    expect(s.player.hp).toBe(79);
  });

  it('뽑을 더미가 비면 버린 더미를 섞어서 채운다', () => {
    let s = setup();
    s = combatReducer(s, { type: 'endTurn' }); // 2턴: 남은 5장
    expect(s.drawPile).toHaveLength(0);
    s = combatReducer(s, { type: 'endTurn' }); // 3턴: 버린 10장 셔플
    expect(s.hand).toHaveLength(5);
    expect(s.drawPile.length + s.hand.length + s.discardPile.length).toBe(10);
  });

  it('약화·취약은 자기 턴이 끝날 때 1씩 감소', () => {
    let s = setup({ enemies: ['beetle'] });
    s.player.statuses = { weak: 2, vulnerable: 1 };
    s.enemies[0]!.statuses = { vulnerable: 2 };
    s = combatReducer(s, { type: 'endTurn' });
    expect(s.player.statuses).toEqual({ weak: 1 });
    expect(s.enemies[0]!.statuses).toEqual({ vulnerable: 1 });
  });

  it('의식은 턴 종료 시 힘을 준다 (광신도)', () => {
    let s = setup({ enemies: ['cultist'] });
    expect(s.enemies[0]!.nextMove).toBe('incantation');
    s = combatReducer(s, { type: 'endTurn' });
    expect(s.enemies[0]!.statuses).toEqual({ ritual: 2, strength: 2 });
    expect(getIntent(s, s.enemies[0]!).attack).toEqual({ damage: 8, times: 1 });
  });

  it('금속화는 턴 종료 시 방어도', () => {
    let s = withHand(setup({ enemies: ['cultist'] }), ['ironSkin']);
    s = combatReducer(s, { type: 'playCard', cardUid: 'h0' });
    s = combatReducer(s, { type: 'endTurn' });
    // 금속화 방어도는 다음 턴 시작 시 초기화되므로 이벤트로 확인
    expect(s.events).toContainEqual({ kind: 'block', target: 'player', amount: 3 });
  });

  it('체력이 0이 되면 패배', () => {
    let s = setup({ enemies: ['beetle'] });
    s = combatReducer(s, { type: 'endTurn' });
    s.player.hp = 5;
    s = combatReducer(s, { type: 'endTurn' }); // 물어뜯기 11
    expect(s.phase).toBe('lost');
    expect(s.player.hp).toBe(0);
  });
});

describe('적 행동 패턴', () => {
  it('cycle: opening 후 순환', () => {
    const def = ENEMIES.ogre!;
    const rng = createRng(1);
    const hist: string[] = [];
    for (let i = 0; i < 7; i++) hist.push(chooseEnemyMove(def, hist, rng));
    expect(hist).toEqual(['roar', 'slam', 'swing', 'roar', 'slam', 'swing', 'roar']);
  });

  it('random: maxRepeat를 넘겨 연속으로 쓰지 않는다', () => {
    const def = ENEMIES.slime!; // maxRepeat 2
    const rng = createRng(123);
    const hist: string[] = [];
    for (let i = 0; i < 300; i++) hist.push(chooseEnemyMove(def, hist, rng));
    for (let i = 2; i < hist.length; i++) {
      expect(hist[i] === hist[i - 1] && hist[i] === hist[i - 2]).toBe(false);
    }
    expect(new Set(hist)).toEqual(new Set(['tackle', 'spit']));
  });

  it('의도는 약화·취약을 반영한 수치를 보여준다', () => {
    let s = setup({ enemies: ['beetle'] });
    s = combatReducer(s, { type: 'endTurn' }); // 다음: 물어뜯기 11
    expect(getIntent(s, s.enemies[0]!).attack).toEqual({ damage: 11, times: 1 });
    s.player.statuses.vulnerable = 1;
    expect(getIntent(s, s.enemies[0]!).attack!.damage).toBe(16);
    s.enemies[0]!.statuses.weak = 1;
    expect(getIntent(s, s.enemies[0]!).attack!.damage).toBe(12);
  });
});

describe('전투 시뮬레이션', () => {
  /** 단순 AI: 쓸 수 있는 카드를 앞에서부터 첫 번째 살아있는 적에게 사용 */
  function autoPlay(seed: number, enemies: string[]): CombatState {
    let s = setup({ seed, enemies });
    for (let guard = 0; guard < 500 && s.phase === 'player'; guard++) {
      const target = s.enemies.find((e) => e.hp > 0)!.uid;
      const playable = s.hand.find(
        (c) => combatReducer(s, { type: 'playCard', cardUid: c.uid, targetUid: target }) !== s,
      );
      s = playable
        ? combatReducer(s, { type: 'playCard', cardUid: playable.uid, targetUid: target })
        : combatReducer(s, { type: 'endTurn' });
    }
    return s;
  }

  it.each([
    [['slime', 'slime']],
    [['cultist']],
    [['beetle']],
    [['bandit']],
    [['ogre']],
    [['shadowKnight']],
    [['golem']],
  ])('%j 전투가 승패로 끝난다', (enemies) => {
    const s = autoPlay(7, enemies);
    expect(['won', 'lost']).toContain(s.phase);
    // 카드 총량 보존
    expect(s.hand.length + s.drawPile.length + s.discardPile.length + s.exhaustPile.length).toBe(
      10,
    );
  });

  it('시작 덱으로 일반 적은 이길 수 있다', () => {
    expect(autoPlay(3, ['beetle']).phase).toBe('won');
  });
});
