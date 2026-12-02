import type { NodeType } from '../core/types';

// 인라인 SVG 그림. 외부 이미지 에셋 없이 캐릭터·적·아이콘을 그린다.

const svg = (body: string, viewBox = '0 0 100 100') =>
  `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${body}</svg>`;

export const PLAYER_ART = svg(`
  <ellipse cx="50" cy="94" rx="26" ry="4" fill="#000" opacity=".35"/>
  <path d="M32 92 L36 58 L64 58 L68 92 Z" fill="#3d4a66"/>
  <path d="M34 60 Q50 50 66 60 L64 76 Q50 82 36 76 Z" fill="#8a97b5"/>
  <circle cx="50" cy="40" r="15" fill="#c9d1e3"/>
  <path d="M35 38 Q50 18 65 38 L65 44 L35 44 Z" fill="#8a97b5"/>
  <rect x="40" y="40" width="20" height="4" rx="2" fill="#1c2233"/>
  <path d="M70 30 L74 30 L74 82 L70 82 Z" fill="#d8dde8"/>
  <rect x="64" y="70" width="16" height="4" rx="1" fill="#b08a3e"/>
  <path d="M22 60 Q20 76 30 84 Q40 76 38 60 Z" fill="#7a2e2e" stroke="#b08a3e" stroke-width="2"/>
`);

const ENEMY_ART: Record<string, string> = {
  slime: svg(`
    <ellipse cx="50" cy="92" rx="34" ry="5" fill="#000" opacity=".35"/>
    <path d="M14 90 Q12 50 50 40 Q88 50 86 90 Z" fill="#5fb860"/>
    <path d="M24 70 Q30 52 46 48" stroke="#a6e3a1" stroke-width="4" fill="none" stroke-linecap="round"/>
    <circle cx="40" cy="68" r="5" fill="#1c2b1c"/><circle cx="62" cy="68" r="5" fill="#1c2b1c"/>
    <path d="M44 80 Q51 85 58 80" stroke="#1c2b1c" stroke-width="3" fill="none"/>
  `),
  cultist: svg(`
    <ellipse cx="50" cy="94" rx="24" ry="4" fill="#000" opacity=".35"/>
    <path d="M28 94 L38 40 Q50 20 62 40 L72 94 Z" fill="#4b2a5e"/>
    <path d="M38 42 Q50 22 62 42 Q50 58 38 42 Z" fill="#1a0f22"/>
    <circle cx="45" cy="42" r="2.5" fill="#ff6b6b"/><circle cx="55" cy="42" r="2.5" fill="#ff6b6b"/>
    <path d="M42 60 L58 60 L50 74 Z" fill="#c9a227"/>
  `),
  beetle: svg(`
    <ellipse cx="50" cy="92" rx="34" ry="5" fill="#000" opacity=".35"/>
    <path d="M18 80 Q20 44 50 40 Q80 44 82 80 Q50 92 18 80 Z" fill="#2f5f7a"/>
    <path d="M50 42 L50 86" stroke="#173447" stroke-width="3"/>
    <path d="M26 60 Q38 52 48 54 M74 60 Q62 52 52 54" stroke="#6fb3d6" stroke-width="3" fill="none"/>
    <path d="M36 42 Q30 28 22 26 M64 42 Q70 28 78 26" stroke="#173447" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M18 84 L10 92 M82 84 L90 92 M30 88 L26 96 M70 88 L74 96" stroke="#173447" stroke-width="3"/>
  `),
  bandit: svg(`
    <ellipse cx="50" cy="94" rx="24" ry="4" fill="#000" opacity=".35"/>
    <path d="M32 94 L36 56 L64 56 L68 94 Z" fill="#5b4632"/>
    <circle cx="50" cy="40" r="14" fill="#d9a77a"/>
    <path d="M36 40 L64 40 L64 46 L36 46 Z" fill="#2a2a2a"/>
    <path d="M36 34 Q50 20 64 34 Z" fill="#7a2e2e"/>
    <path d="M70 52 L86 36" stroke="#d8dde8" stroke-width="4" stroke-linecap="round"/>
    <path d="M66 56 L72 50" stroke="#6b4a2a" stroke-width="6" stroke-linecap="round"/>
  `),
  ogre: svg(`
    <ellipse cx="50" cy="95" rx="36" ry="4" fill="#000" opacity=".35"/>
    <path d="M16 94 L22 50 Q50 36 78 50 L84 94 Z" fill="#6f7d3c"/>
    <circle cx="50" cy="34" r="18" fill="#8a9a4a"/>
    <path d="M38 46 L40 52 L43 46 M57 46 L60 52 L62 46" fill="#f0ead6"/>
    <circle cx="43" cy="32" r="3" fill="#2a0a0a"/><circle cx="57" cy="32" r="3" fill="#2a0a0a"/>
    <path d="M36 26 L46 29 M64 26 L54 29" stroke="#2a2a1a" stroke-width="3"/>
    <path d="M84 30 L90 86" stroke="#6b4a2a" stroke-width="8" stroke-linecap="round"/>
    <circle cx="85" cy="28" r="9" fill="#5b4632"/>
  `),
  shadowKnight: svg(`
    <ellipse cx="50" cy="95" rx="30" ry="4" fill="#000" opacity=".4"/>
    <path d="M26 94 L32 52 L68 52 L74 94 Z" fill="#1d1b2e"/>
    <path d="M30 54 Q50 44 70 54 L68 70 Q50 76 32 70 Z" fill="#3a3658"/>
    <path d="M36 22 Q50 10 64 22 L64 48 L36 48 Z" fill="#2c2944"/>
    <path d="M40 32 L60 32 L60 36 L40 36 Z" fill="#9d7cff"/>
    <path d="M18 40 L18 88 L30 80 L30 46 Z" fill="#2c2944" stroke="#9d7cff" stroke-width="1.5"/>
    <path d="M76 20 L80 20 L80 86 L76 86 Z" fill="#6b5fa8"/>
  `),
  golem: svg(`
    <ellipse cx="50" cy="96" rx="40" ry="4" fill="#000" opacity=".4"/>
    <rect x="22" y="44" width="56" height="44" rx="6" fill="#7b6f63"/>
    <rect x="34" y="14" width="32" height="30" rx="5" fill="#8d8174"/>
    <rect x="40" y="25" width="7" height="5" fill="#ffb347"/><rect x="53" y="25" width="7" height="5" fill="#ffb347"/>
    <rect x="6" y="46" width="16" height="36" rx="5" fill="#6a5f55"/>
    <rect x="78" y="46" width="16" height="36" rx="5" fill="#6a5f55"/>
    <path d="M30 56 L44 62 L36 72 M70 54 L58 66" stroke="#4e463e" stroke-width="2" fill="none"/>
    <circle cx="50" cy="64" r="6" fill="#ffb347" opacity=".8"/>
    <rect x="26" y="88" width="16" height="8" fill="#6a5f55"/><rect x="58" y="88" width="16" height="8" fill="#6a5f55"/>
  `),
};

export function enemyArt(defId: string): string {
  return ENEMY_ART[defId] ?? ENEMY_ART.slime!;
}

export const ICON = {
  attack: svg(
    `<path d="M4 20 L16 8 L18 2 L22 6 L16 8 M4 20 L8 16 M6 14 L10 18" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
    '0 0 24 24',
  ),
  defend: svg(
    `<path d="M12 2 L20 5 L20 11 Q20 18 12 22 Q4 18 4 11 L4 5 Z" fill="currentColor"/>`,
    '0 0 24 24',
  ),
  buff: svg(
    `<path d="M12 3 L20 13 L15 13 L15 21 L9 21 L9 13 L4 13 Z" fill="currentColor"/>`,
    '0 0 24 24',
  ),
  debuff: svg(
    `<path d="M12 3 Q20 6 18 13 Q16 18 11 17 Q7 16 8 12 Q9 9 12 10" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round"/>`,
    '0 0 24 24',
  ),
  energy: svg(
    `<path d="M13 2 L5 14 L11 14 L10 22 L19 9 L13 9 Z" fill="currentColor"/>`,
    '0 0 24 24',
  ),
  coin: svg(
    `<circle cx="12" cy="12" r="9" fill="currentColor"/><circle cx="12" cy="12" r="6" fill="none" stroke="#0004" stroke-width="1.6"/>`,
    '0 0 24 24',
  ),
  heart: svg(
    `<path d="M12 21 Q3 14 3 8 Q3 3 8 3 Q11 3 12 6 Q13 3 16 3 Q21 3 21 8 Q21 14 12 21 Z" fill="currentColor"/>`,
    '0 0 24 24',
  ),
};

/** 카드 종류별 가운데 그림 */
export const CARD_ART: Record<'attack' | 'skill' | 'power', string> = {
  attack: svg(
    `<path d="M14 50 L44 20 L50 8 L56 14 L44 20 M14 50 L22 42 M18 38 L26 46" stroke="#f3d7d7" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
    '0 0 64 60',
  ),
  skill: svg(
    `<path d="M32 6 L52 13 L52 28 Q52 46 32 56 Q12 46 12 28 L12 13 Z" fill="none" stroke="#d6e4f3" stroke-width="4"/>`,
    '0 0 64 60',
  ),
  power: svg(
    `<circle cx="32" cy="30" r="18" fill="none" stroke="#f1dca2" stroke-width="4"/><path d="M32 8 L32 18 M32 42 L32 52 M10 30 L20 30 M44 30 L54 30" stroke="#f1dca2" stroke-width="4" stroke-linecap="round"/>`,
    '0 0 64 60',
  ),
};

const n = (body: string) => svg(body, '0 0 24 24');

/** 맵 노드 아이콘 */
export const NODE_ICON: Record<NodeType, string> = {
  combat: n(
    `<path d="M5 19 L15 9 M15 9 L17 4 L20 7 L15 9 M19 19 L9 9 M9 9 L7 4 L4 7 L9 9 M4 17 L7 20 M20 17 L17 20" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  ),
  elite: n(
    `<path d="M4 4 L8 9 M20 4 L16 9" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M6 11 Q6 5 12 5 Q18 5 18 11 L18 15 L15 15 L15 19 L9 19 L9 15 L6 15 Z" fill="currentColor"/><circle cx="9.5" cy="11" r="1.6" fill="#1a1424"/><circle cx="14.5" cy="11" r="1.6" fill="#1a1424"/>`,
  ),
  rest: n(
    `<path d="M12 3 Q17 9 14 13 Q16 11 15.5 9 Q19 13 16 17 L8 17 Q5 13 9 9 Q9 12 11 12 Q9 7 12 3 Z" fill="currentColor"/><path d="M4 21 L20 18 M4 18 L20 21" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
  ),
  shop: n(
    `<path d="M9 6 Q9 3 12 3 Q15 3 15 6" stroke="currentColor" stroke-width="2" fill="none"/><path d="M5 7 L19 7 L18 21 L6 21 Z" fill="currentColor"/><text x="12" y="18" text-anchor="middle" font-size="9" font-weight="900" fill="#1a1424">G</text>`,
  ),
  event: n(
    `<text x="12" y="19" text-anchor="middle" font-size="19" font-weight="900" fill="currentColor">?</text>`,
  ),
  treasure: n(
    `<path d="M3 10 Q3 5 12 5 Q21 5 21 10 Z" fill="currentColor"/><rect x="3" y="10" width="18" height="10" rx="1" fill="currentColor"/><rect x="10" y="9" width="4" height="5" rx="1" fill="#1a1424"/>`,
  ),
  boss: n(
    `<path d="M3 8 L7 12 L12 5 L17 12 L21 8 L19 19 L5 19 Z" fill="currentColor"/><circle cx="12" cy="14" r="2" fill="#1a1424"/>`,
  ),
};

/** 유물 아이콘 */
export const RELIC_ICON: Record<string, string> = {
  ironShield: n(
    `<path d="M12 2 L20 5 L20 11 Q20 18 12 22 Q4 18 4 11 L4 5 Z" fill="#8a97b5" stroke="#d8dde8" stroke-width="1.2"/><path d="M12 5 L12 19 M7 10 L17 10" stroke="#3d4a66" stroke-width="2"/>`,
  ),
  hourglass: n(
    `<path d="M6 3 L18 3 M6 21 L18 21" stroke="#c9a227" stroke-width="2.2" stroke-linecap="round"/><path d="M7 3 Q7 10 12 12 Q17 10 17 3 Z M7 21 Q7 14 12 12 Q17 14 17 21 Z" fill="#9fd3ff" opacity=".85" stroke="#c9a227" stroke-width="1.2"/><path d="M9 19 L15 19 L12 15 Z" fill="#e8c26a"/>`,
  ),
  rageMask: n(
    `<path d="M4 6 Q12 2 20 6 Q20 16 12 21 Q4 16 4 6 Z" fill="#b33a3a" stroke="#ff8a8a" stroke-width="1"/><path d="M7 10 L10.5 11.5 M17 10 L13.5 11.5" stroke="#1a0a0a" stroke-width="2" stroke-linecap="round"/><path d="M9 16 Q12 14 15 16" stroke="#1a0a0a" stroke-width="1.8" fill="none"/>`,
  ),
  leatherBoots: n(
    `<path d="M8 3 L14 3 L14 13 L20 16 Q21 20 18 20 L6 20 Q5 20 5 18 L8 13 Z" fill="#8a5a32" stroke="#c9905a" stroke-width="1"/><path d="M8 7 L14 7" stroke="#5b3a1e" stroke-width="1.6"/>`,
  ),
  burningHeart: n(
    `<path d="M12 21 Q3 14 3 8.5 Q3 4 7.5 4 Q10.5 4 12 7 Q13.5 4 16.5 4 Q21 4 21 8.5 Q21 14 12 21 Z" fill="#e05a5a"/><path d="M12 17 Q9 14 11 11 Q11 13 12.5 13 Q12 10 14 8.5 Q16 12 14 15.5 Q13 17 12 17 Z" fill="#ffd37a"/>`,
  ),
  giantHeart: n(
    `<path d="M12 21 Q3 14 3 8.5 Q3 4 7.5 4 Q10.5 4 12 7 Q13.5 4 16.5 4 Q21 4 21 8.5 Q21 14 12 21 Z" fill="#a33" stroke="#ff8a8a" stroke-width="1.2"/><path d="M12 9 L12 16 M8.5 12.5 L15.5 12.5" stroke="#fff" stroke-width="2" stroke-linecap="round"/>`,
  ),
  prepScroll: n(
    `<rect x="5" y="4" width="14" height="16" rx="2" fill="#e8dcb8"/><rect x="3" y="3" width="18" height="3" rx="1.5" fill="#b08a3e"/><rect x="3" y="18" width="18" height="3" rx="1.5" fill="#b08a3e"/><path d="M8 9 L16 9 M8 12 L16 12 M8 15 L13 15" stroke="#7a5a2a" stroke-width="1.4"/>`,
  ),
  hexDoll: n(
    `<circle cx="12" cy="7" r="4.5" fill="#c9a77a"/><path d="M8 11 L16 11 L17 20 L7 20 Z" fill="#a58660"/><path d="M5 13 L19 13" stroke="#a58660" stroke-width="2.4" stroke-linecap="round"/><path d="M10 6 L11 7 M11 6 L10 7 M13 6 L14 7 M14 6 L13 7" stroke="#2a1a0a" stroke-width="1"/><path d="M15 3 L19 15" stroke="#d8dde8" stroke-width="1.2"/><circle cx="15" cy="3" r="1.2" fill="#e05a5a"/>`,
  ),
};
