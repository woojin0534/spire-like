// 카드 정의 조회와 설명문 생성. 설명은 effect 데이터에서 만들어 숫자가 어긋나지 않게 한다.
import { CARDS } from '../data/cards';
import type { CardDef, CardInstance, CardStats, Effect, StatusKey } from './types';

export const STATUS_INFO: Record<StatusKey, { name: string; debuff: boolean; desc: string }> = {
  strength: { name: '힘', debuff: false, desc: '공격 피해가 수치만큼 증가합니다.' },
  dexterity: { name: '민첩', debuff: false, desc: '카드로 얻는 방어도가 수치만큼 증가합니다.' },
  weak: { name: '약화', debuff: true, desc: '주는 공격 피해가 25% 감소합니다. 턴마다 1 감소.' },
  vulnerable: {
    name: '취약',
    debuff: true,
    desc: '받는 공격 피해가 50% 증가합니다. 턴마다 1 감소.',
  },
  ritual: { name: '의식', debuff: false, desc: '턴 종료 시 힘을 수치만큼 얻습니다.' },
  metallicize: { name: '금속화', debuff: false, desc: '턴 종료 시 방어도를 수치만큼 얻습니다.' },
};

export function getCardDef(defId: string): CardDef {
  const def = CARDS[defId];
  if (!def) throw new Error(`알 수 없는 카드: ${defId}`);
  return def;
}

/** 강화 여부를 반영한 최종 수치 */
export function getCardStats(card: CardInstance): CardDef & CardStats {
  const def = getCardDef(card.defId);
  return card.upgraded ? { ...def, ...def.upgrade } : def;
}

export function cardName(card: CardInstance): string {
  return getCardDef(card.defId).name + (card.upgraded ? '+' : '');
}

export function needsTarget(effects: readonly Effect[]): boolean {
  return effects.some((e) =>
    e.type === 'damage'
      ? (e.target ?? 'target') === 'target'
      : 'target' in e && e.target === 'target',
  );
}

export function cardNeedsTarget(card: CardInstance): boolean {
  return needsTarget(getCardStats(card).effects);
}

export function describeEffect(e: Effect): string {
  switch (e.type) {
    case 'damage': {
      const all = e.target === 'allOpponents' ? '모든 적에게 ' : '';
      const times = e.times && e.times > 1 ? ` x${e.times}` : '';
      const mult = e.strengthMultiplier ? ` (힘 효과 ${e.strengthMultiplier}배)` : '';
      return `${all}피해 ${e.amount}${times}${mult}`;
    }
    case 'block':
      return `방어도 ${e.amount}`;
    case 'applyStatus': {
      const name = STATUS_INFO[e.status].name;
      if (e.target === 'self') {
        if (e.status === 'ritual') return `턴 종료 시 힘 +${e.amount}`;
        if (e.status === 'metallicize') return `턴 종료 시 방어도 +${e.amount}`;
        return `${name} +${e.amount}`;
      }
      const all = e.target === 'allOpponents' ? '모든 적에게 ' : '';
      return `${all}${name} ${e.amount} 부여`;
    }
    case 'draw':
      return `카드 ${e.amount}장 뽑기`;
    case 'gainEnergy':
      return `에너지 +${e.amount}`;
    case 'heal':
      return `체력 ${e.amount} 회복`;
    case 'loseHp':
      return `체력 ${e.amount} 잃음`;
  }
}

export function describeCard(card: CardInstance): string {
  const stats = getCardStats(card);
  const lines = stats.effects.map(describeEffect);
  if (stats.exhaust) lines.push('소멸');
  return lines.join('. ');
}

/** 덱 카드 인스턴스 생성. uid는 런 안에서만 유일하면 된다. */
export function makeCard(defId: string, uid: string, upgraded = false): CardInstance {
  getCardDef(defId);
  return { uid, defId, upgraded };
}

/** id 목록으로 덱 생성 (uid: c1, c2, …) */
export function makeDeck(defIds: readonly string[]): CardInstance[] {
  return defIds.map((id, i) => makeCard(id, `c${i + 1}`));
}
