// 게임 규칙에서 쓰는 타입 정의. DOM 의존 없음.

/** 상태이상/버프 종류 */
export type StatusKey =
  | 'strength' // 힘: 공격 피해 +N
  | 'dexterity' // 민첩: 얻는 방어도 +N
  | 'weak' // 약화: 주는 공격 피해 -25%, 턴마다 1 감소
  | 'vulnerable' // 취약: 받는 공격 피해 +50%, 턴마다 1 감소
  | 'ritual' // 의식: 턴 종료 시 힘 +N
  | 'metallicize'; // 금속화: 턴 종료 시 방어도 +N

export type Statuses = Partial<Record<StatusKey, number>>;

/**
 * 효과 대상.
 * - self: 효과를 쓰는 쪽 자신
 * - target: 지정한 상대 (플레이어 카드라면 선택한 적, 적 행동이라면 플레이어)
 * - allOpponents: 모든 상대 (플레이어 카드라면 살아 있는 모든 적)
 */
export type EffectTarget = 'self' | 'target' | 'allOpponents';

/** 카드와 적 행동이 공유하는 효과 정의. 공통 처리기(effects.ts)가 실행한다. */
export type Effect =
  | {
      type: 'damage';
      amount: number;
      times?: number;
      target?: Exclude<EffectTarget, 'self'>;
      /** 힘 적용 배수 (기본 1). 예: 대검 휘두르기 */
      strengthMultiplier?: number;
    }
  | { type: 'block'; amount: number }
  | { type: 'applyStatus'; status: StatusKey; amount: number; target: EffectTarget }
  | { type: 'draw'; amount: number }
  | { type: 'gainEnergy'; amount: number }
  | { type: 'heal'; amount: number }
  | { type: 'loseHp'; amount: number };

export type CardType = 'attack' | 'skill' | 'power';
export type CardRarity = 'starter' | 'common' | 'rare';

export interface CardStats {
  cost: number;
  effects: Effect[];
  /** 사용 후 소멸 */
  exhaust?: boolean;
}

export interface CardDef extends CardStats {
  id: string;
  name: string;
  type: CardType;
  rarity: CardRarity;
  /** 강화(+) 버전. 바뀌는 값만 적는다. */
  upgrade: Partial<CardStats>;
}

/** 덱 안의 카드 한 장 */
export interface CardInstance {
  uid: string;
  defId: string;
  upgraded: boolean;
}

export interface EnemyMove {
  name: string;
  effects: Effect[];
}

export type EnemyPattern =
  /** 처음에 opening을 순서대로 쓰고, 그 뒤 moves를 순환 */
  | { type: 'cycle'; opening?: string[]; moves: string[] }
  /** 가중치 랜덤. 같은 행동을 maxRepeat번 넘게 연속으로 쓰지 않는다 */
  | { type: 'random'; weights: Record<string, number>; maxRepeat?: number };

export interface EnemyDef {
  id: string;
  name: string;
  hp: [min: number, max: number];
  moves: Record<string, EnemyMove>;
  pattern: EnemyPattern;
  /** 엘리트·보스처럼 크게 그릴 적 */
  large?: boolean;
}

export interface Combatant {
  hp: number;
  maxHp: number;
  block: number;
  statuses: Statuses;
}

export interface PlayerCombatState extends Combatant {
  energy: number;
}

export interface EnemyState extends Combatant {
  uid: string;
  defId: string;
  name: string;
  /** 다음 행동의 moves 키 */
  nextMove: string;
  moveHistory: string[];
}

/** UI 연출용 이벤트. 액션마다 새로 채워진다. */
export type CombatEvent =
  | { kind: 'damage'; target: TargetRef; amount: number; blocked: number }
  | { kind: 'block'; target: TargetRef; amount: number }
  | { kind: 'heal'; target: TargetRef; amount: number }
  | { kind: 'status'; target: TargetRef; status: StatusKey; amount: number }
  | { kind: 'death'; target: TargetRef }
  | { kind: 'relic'; relicId: string };

/** 'player' 또는 적의 uid */
export type TargetRef = 'player' | string;

export type CombatPhase = 'player' | 'won' | 'lost';

export interface RngState {
  seed: number;
}

export interface CombatState {
  player: PlayerCombatState;
  enemies: EnemyState[];
  drawPile: CardInstance[];
  hand: CardInstance[];
  discardPile: CardInstance[];
  exhaustPile: CardInstance[];
  turn: number;
  phase: CombatPhase;
  rng: RngState;
  log: string[];
  events: CombatEvent[];
  /** 보유 유물 id (전투 중 발동) */
  relics: string[];
}

export type CombatAction =
  { type: 'playCard'; cardUid: string; targetUid?: string } | { type: 'endTurn' };

// ───────────────────────── 맵 / 런 ─────────────────────────

export type NodeType = 'combat' | 'elite' | 'rest' | 'shop' | 'event' | 'treasure' | 'boss';

export interface MapNode {
  /** `${floor}-${col}` */
  id: string;
  floor: number;
  col: number;
  /** 화면상 가로 위치 (0~1) */
  x: number;
  type: NodeType;
  /** 위층에서 이어지는 노드 id */
  next: string[];
}

export interface GameMap {
  /** floors[0]이 1층, 마지막이 보스 층 */
  floors: MapNode[][];
}

export interface ShopCard {
  defId: string;
  price: number;
  sold: boolean;
}

export interface ShopRelic {
  relicId: string;
  price: number;
  sold: boolean;
}

export type RunScreen =
  | { type: 'map' }
  | { type: 'combat'; nodeType: 'combat' | 'elite' | 'boss'; combat: CombatState }
  /** 전투 보상: 골드는 이미 지급됨. 카드 3장 중 1장 또는 건너뛰기 */
  /** relic: 엘리트 보상으로 이미 지급된 유물 */
  | { type: 'reward'; gold: number; cards: string[]; relic?: string }
  | { type: 'rest' }
  | {
      type: 'shop';
      cards: ShopCard[];
      relics: ShopRelic[];
      removePrice: number;
      removeUsed: boolean;
    }
  /** result가 있으면 선택을 마친 상태 */
  | { type: 'event'; eventId: string; result?: string[] }
  /** 유물이 다 떨어지면 골드만 */
  | { type: 'treasure'; gold: number; relic?: string }
  | { type: 'gameover'; won: boolean };

/** 이벤트 등 런 단위 효과 */
export type RunEffect =
  /** 양수 획득, 음수 잃음 */
  | { type: 'gold'; amount: number }
  /** 양수 회복, 음수 피해 */
  | { type: 'hp'; amount: number }
  | { type: 'maxHp'; amount: number }
  /** cardId가 없으면 해당 등급(기본 일반)에서 무작위 */
  | { type: 'addCard'; cardId?: string; rarity?: 'common' | 'rare' }
  | { type: 'upgradeRandom'; count: number }
  | { type: 'chance'; chance: number; success: RunEffect[]; fail: RunEffect[] };

export interface EventOption {
  label: string;
  /** 선택 조건 */
  requires?: { gold?: number };
  effects: RunEffect[];
  /** 선택 후 보여줄 문장 */
  outcome?: string;
}

export interface EventDef {
  id: string;
  title: string;
  text: string;
  options: EventOption[];
}

export interface RunState {
  seed: number;
  rng: RngState;
  hp: number;
  maxHp: number;
  gold: number;
  deck: CardInstance[];
  /** 새 카드 uid 발급용 */
  nextCardId: number;
  map: GameMap;
  /** 지나온 노드 id (마지막이 현재 위치) */
  path: string[];
  screen: RunScreen;
  /** 직전 일반 전투 조합 (연속 중복 방지) */
  lastEncounter?: string;
  /** 이미 본 이벤트 */
  seenEvents: string[];
  relics: string[];
}

export type RunAction =
  | { type: 'chooseNode'; nodeId: string }
  | { type: 'combat'; action: CombatAction }
  | { type: 'finishCombat' }
  | { type: 'takeRewardCard'; index: number }
  | { type: 'restHeal' }
  | { type: 'restUpgrade'; cardUid: string }
  | { type: 'buyCard'; index: number }
  | { type: 'buyRelic'; index: number }
  | { type: 'removeCard'; cardUid: string }
  | { type: 'eventChoice'; index: number }
  /** 보상 건너뛰기, 상점·이벤트·보물에서 떠나기 */
  | { type: 'leave' };

// ───────────────────────── 유물 ─────────────────────────

export type RelicTrigger =
  /** 전투 첫 턴 시작 시 (방어도 초기화 뒤, 드로우 전) */
  | { on: 'combatStart'; effects: Effect[] }
  /** 매 턴 시작 시. every가 있으면 N턴마다 */
  | { on: 'turnStart'; every?: number; effects: Effect[] }
  /** 전투 승리 후 */
  | { on: 'combatWin'; runEffects: RunEffect[] }
  /** 얻는 즉시 */
  | { on: 'pickup'; runEffects: RunEffect[] };

export interface RelicDef {
  id: string;
  name: string;
  desc: string;
  rarity: 'common' | 'rare';
  triggers: RelicTrigger[];
}
