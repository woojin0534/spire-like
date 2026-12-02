// 런 직렬화. 저장소(localStorage)는 UI 쪽에서 다루고, 여기서는 문자열 변환과 검증만 한다.
import { CARDS } from '../data/cards';
import { ENEMIES } from '../data/enemies';
import { EVENTS } from '../data/events';
import { RELICS } from '../data/relics';
import { hashSeed } from './rng';
import type { RunState } from './types';

/** 저장 형식이 바뀌면 올린다. 다른 버전의 저장은 버린다. */
export const SAVE_VERSION = 1;

interface SaveFile {
  version: number;
  savedAt: number;
  run: RunState;
}

export function serializeRun(run: RunState, now = Date.now()): string {
  const file: SaveFile = { version: SAVE_VERSION, savedAt: now, run };
  return JSON.stringify(file);
}

/** 깨졌거나 버전이 다르거나 알 수 없는 데이터를 참조하면 null */
export function deserializeRun(text: string | null): RunState | null {
  if (!text) return null;
  let file: SaveFile;
  try {
    file = JSON.parse(text) as SaveFile;
  } catch {
    return null;
  }
  if (!file || file.version !== SAVE_VERSION || !isValidRun(file.run)) return null;
  const run = file.run;
  // 불러온 직후 지난 연출이 다시 재생되지 않도록
  if (run.screen.type === 'combat') run.screen.combat.events = [];
  return run;
}

function isValidRun(run: unknown): run is RunState {
  if (!run || typeof run !== 'object') return false;
  const r = run as RunState;
  const numbers = [r.seed, r.hp, r.maxHp, r.gold, r.nextCardId, r.rng?.seed];
  if (!numbers.every((n) => typeof n === 'number' && Number.isFinite(n))) return false;
  if (!Array.isArray(r.deck) || !Array.isArray(r.path) || !Array.isArray(r.relics)) return false;
  if (!Array.isArray(r.seenEvents) || !Array.isArray(r.map?.floors)) return false;
  if (!r.deck.every((c) => typeof c?.uid === 'string' && c.defId in CARDS)) return false;
  if (!r.relics.every((id) => id in RELICS)) return false;
  const s = r.screen;
  if (!s || typeof s.type !== 'string') return false;
  switch (s.type) {
    case 'combat':
      return Array.isArray(s.combat?.enemies) && s.combat.enemies.every((e) => e.defId in ENEMIES);
    case 'event':
      return s.eventId in EVENTS;
    case 'map':
    case 'reward':
    case 'rest':
    case 'shop':
    case 'treasure':
    case 'gameover':
      return true;
    default:
      return false;
  }
}

/** 시드를 화면 표시용 문자열로 (36진수 대문자) */
export function seedToText(seed: number): string {
  return (seed >>> 0).toString(36).toUpperCase();
}

/**
 * 입력한 문자열을 시드로.
 * 화면에 표시된 36진수 시드는 그대로 돌아가고, 그 밖의 문자열(한글 등)은 해시한다.
 */
export function seedFromText(text: string): number | null {
  const t = text.trim();
  if (!t) return null;
  if (/^[0-9a-z]{1,7}$/i.test(t)) {
    const n = parseInt(t, 36);
    if (n <= 0xffffffff) return n >>> 0;
  }
  return hashSeed(t);
}
