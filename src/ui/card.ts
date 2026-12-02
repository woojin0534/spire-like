// 카드 한 장의 모양. 전투·보상·상점·덱 보기에서 함께 쓴다.
import { describeCard, getCardStats } from '../core/cards';
import type { CardInstance } from '../core/types';
import { CARD_ART } from './art';
import { esc } from './dom';

const TYPE_LABEL = { attack: '공격', skill: '스킬', power: '파워' } as const;

export interface CardFaceOptions {
  /** 추가 클래스 */
  className?: string;
  /** 키보드 단축키 표시 */
  key?: string;
  /** 추가 HTML 속성 (data-* 등) */
  attrs?: string;
  /** 카드 아래 덧붙일 내용 (가격 등) */
  footer?: string;
  disabled?: boolean;
}

export function renderCardFace(card: CardInstance, opts: CardFaceOptions = {}): string {
  const stats = getCardStats(card);
  const name = `${stats.name}${card.upgraded ? '+' : ''}`;
  const classes = [
    'card',
    `card--${stats.type}`,
    `card--${stats.rarity}`,
    card.upgraded ? 'is-upgraded' : '',
    opts.className ?? '',
  ].join(' ');
  return `
    <button class="${classes}" ${opts.attrs ?? ''} ${opts.disabled ? 'disabled' : ''}
      aria-label="${esc(`${name}, 비용 ${stats.cost}, ${describeCard(card)}`)}">
      <span class="card-cost">${stats.cost}</span>
      <span class="card-name">${esc(name)}</span>
      <span class="card-art">${CARD_ART[stats.type]}</span>
      <span class="card-type">${TYPE_LABEL[stats.type]}${stats.rarity === 'rare' ? ' · 희귀' : ''}</span>
      <span class="card-desc">${esc(describeCard(card))}</span>
      ${opts.key ? `<kbd class="card-key">${esc(opts.key)}</kbd>` : ''}
      ${opts.footer ?? ''}
    </button>`;
}

/** 정의 id만으로 미리보기 카드 */
export function previewCard(defId: string, upgraded = false): CardInstance {
  return { uid: `preview-${defId}`, defId, upgraded };
}
