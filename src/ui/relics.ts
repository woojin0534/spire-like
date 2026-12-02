// 유물 아이콘 줄
import { RELICS } from '../data/relics';
import { RELIC_ICON } from './art';
import { esc } from './dom';

export function relicTitle(id: string): string {
  const def = RELICS[id];
  return def ? `${def.name}: ${def.desc}` : id;
}

export function renderRelicIcon(id: string, extra = ''): string {
  return `<span class="relic ${extra}" data-relic="${esc(id)}" tabindex="0" role="img"
    title="${esc(relicTitle(id))}" aria-label="${esc(relicTitle(id))}">${RELIC_ICON[id] ?? ''}</span>`;
}

export function renderRelicBar(relics: readonly string[]): string {
  if (relics.length === 0) return '';
  return `<div class="relic-bar">${relics.map((id) => renderRelicIcon(id)).join('')}</div>`;
}

/** 유물 하나를 이름·설명과 함께 크게 */
export function renderRelicCard(id: string): string {
  const def = RELICS[id];
  if (!def) return '';
  return `<div class="relic-card">
    ${renderRelicIcon(id, 'relic--big')}
    <div><b>${esc(def.name)}</b><small>${esc(def.desc)}</small></div>
  </div>`;
}
