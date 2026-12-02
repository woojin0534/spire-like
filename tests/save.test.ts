import { describe, expect, it } from 'vitest';
import { createRun, runReducer } from '../src/core/run';
import {
  deserializeRun,
  SAVE_VERSION,
  seedFromText,
  seedToText,
  serializeRun,
} from '../src/core/save';

describe('저장/불러오기', () => {
  it('맵 화면 런을 그대로 복원한다', () => {
    const run = createRun(77);
    expect(deserializeRun(serializeRun(run))).toEqual(run);
  });

  it('전투 중 런도 복원되고, 이어서 진행하면 같은 결과', () => {
    let run = createRun(5);
    run = runReducer(run, { type: 'chooseNode', nodeId: run.map.floors[0]![0]!.id });
    run = runReducer(run, { type: 'combat', action: { type: 'endTurn' } });
    const loaded = deserializeRun(serializeRun(run))!;
    expect(loaded.screen.type).toBe('combat');
    // 연출 이벤트만 비워진다
    if (loaded.screen.type !== 'combat' || run.screen.type !== 'combat') throw new Error();
    expect(loaded.screen.combat.events).toEqual([]);
    expect({ ...loaded.screen.combat, events: run.screen.combat.events }).toEqual(
      run.screen.combat,
    );
    const a = runReducer(run, { type: 'combat', action: { type: 'endTurn' } });
    const b = runReducer(loaded, { type: 'combat', action: { type: 'endTurn' } });
    if (a.screen.type !== 'combat' || b.screen.type !== 'combat') throw new Error();
    expect(b.screen.combat.player).toEqual(a.screen.combat.player);
    expect(b.screen.combat.hand).toEqual(a.screen.combat.hand);
  });

  it.each([
    ['빈 값', null],
    ['깨진 JSON', '{not json'],
    ['다른 버전', JSON.stringify({ version: SAVE_VERSION + 1, run: createRun(1) })],
    ['run 없음', JSON.stringify({ version: SAVE_VERSION })],
  ])('%s → null', (_, text) => {
    expect(deserializeRun(text)).toBeNull();
  });

  it('모르는 카드나 유물이 있으면 null', () => {
    const run = createRun(1);
    expect(
      deserializeRun(
        serializeRun({ ...run, deck: [{ uid: 'x', defId: 'nope', upgraded: false }] }),
      ),
    ).toBeNull();
    expect(deserializeRun(serializeRun({ ...run, relics: ['nope'] }))).toBeNull();
  });
});

describe('시드 문자열', () => {
  it('표시한 시드를 다시 입력하면 같은 시드', () => {
    for (const seed of [0, 1, 123456, 0xffffffff, 2864434397]) {
      expect(seedFromText(seedToText(seed))).toBe(seed);
    }
  });

  it('소문자도 같다', () => {
    expect(seedFromText('abc')).toBe(seedFromText('ABC'));
  });

  it('그 밖의 문자열은 해시', () => {
    const s = seedFromText('첨탑 원정');
    expect(s).toBeTypeOf('number');
    expect(s).toBe(seedFromText('  첨탑 원정 '));
  });

  it('빈 문자열은 null', () => {
    expect(seedFromText('   ')).toBeNull();
  });
});
