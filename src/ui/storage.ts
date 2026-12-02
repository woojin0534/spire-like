// localStorage 저장. 사생활 보호 모드 등으로 저장소를 못 쓰면 조용히 넘어간다.
import { deserializeRun, serializeRun } from '../core/save';
import type { RunState } from '../core/types';

const KEY = 'spire-like:run';

export function saveRun(run: RunState): void {
  try {
    localStorage.setItem(KEY, serializeRun(run));
  } catch {
    // 저장 실패는 게임 진행을 막지 않는다
  }
}

export function loadRun(): RunState | null {
  try {
    return deserializeRun(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

export function clearRun(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // 무시
  }
}
