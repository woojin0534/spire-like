import './ui/style.css';
import { createCombat } from './core/combat';
import { makeDeck } from './core/cards';
import { STARTER_DECK } from './data/cards';
import { ENCOUNTERS } from './data/enemies';
import { mountCombat } from './ui/combat';

// 마일스톤 3: 맵이 생기기 전까지 전투만 연속으로 돌려보는 임시 진입점
const app = document.querySelector<HTMLDivElement>('#app')!;
const all = [...ENCOUNTERS.normal, ...ENCOUNTERS.elite, ...ENCOUNTERS.boss];
let index = 0;

function startNext(): void {
  const enemyIds = all[index % all.length]!;
  const combat = createCombat({
    seed: Date.now() >>> 0,
    deck: makeDeck(STARTER_DECK),
    enemyIds,
    playerHp: 80,
    playerMaxHp: 80,
  });
  const unmount = mountCombat(app, {
    initial: combat,
    title: `전투 테스트 ${(index % all.length) + 1}/${all.length}`,
    onFinish: () => {
      unmount();
      index++;
      startNext();
    },
  });
}

startNext();
