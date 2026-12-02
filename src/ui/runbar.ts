import { seedToText } from '../core/save';
import type { RunState } from '../core/types';
import { ICON } from './art';
import { esc } from './dom';
import { renderRelicBar } from './relics';
import { soundToggleHtml } from './sfx';

/** 맵·노드 화면 상단의 런 정보 막대 */
export function renderRunBar(run: RunState, title: string): string {
  return `
    <header class="topbar">
      <span class="topbar-hp">${ICON.heart}<b>${run.hp}</b>/${run.maxHp}</span>
      <span class="topbar-gold">${ICON.coin}<b>${run.gold}</b></span>
      <span class="topbar-title">${esc(title)}</span>
      <span class="topbar-deck" title="덱">덱 <b>${run.deck.length}</b></span>
      <span class="topbar-seed" title="시드">#${seedToText(run.seed)}</span>
      ${soundToggleHtml()}
    </header>
    ${renderRelicBar(run.relics)}`;
}
