// 효과음. 외부 음원 없이 Web Audio로 짧게 합성한다.
// AudioContext는 브라우저 정책상 사용자 입력 이후에 처음 만든다.

export type Sfx =
  | 'card'
  | 'hit'
  | 'heavyHit'
  | 'block'
  | 'buff'
  | 'debuff'
  | 'death'
  | 'turn'
  | 'enemyTurn'
  | 'win'
  | 'lose'
  | 'coin'
  | 'step'
  | 'heal'
  | 'upgrade'
  | 'burn'
  | 'relic'
  | 'deny';

const MUTE_KEY = 'spire-like:muted';
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = readMuted();

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function isMuted(): boolean {
  return muted;
}

export function setMuted(value: boolean): void {
  muted = value;
  try {
    localStorage.setItem(MUTE_KEY, value ? '1' : '0');
  } catch {
    // 무시
  }
  document.querySelectorAll<HTMLElement>('[data-sound-toggle]').forEach(syncToggle);
}

function audio(): { ctx: AudioContext; out: GainNode } | null {
  if (muted) return null;
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0.32;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return { ctx, out: master! };
}

interface ToneOpts {
  type?: OscillatorType;
  from: number;
  to?: number;
  dur: number;
  vol?: number;
  delay?: number;
}

function tone(o: ToneOpts): void {
  const a = audio();
  if (!a) return;
  const t0 = a.ctx.currentTime + (o.delay ?? 0);
  const osc = a.ctx.createOscillator();
  const g = a.ctx.createGain();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.from, t0);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + o.dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(o.vol ?? 0.5, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
  osc.connect(g).connect(a.out);
  osc.start(t0);
  osc.stop(t0 + o.dur + 0.02);
}

function noise(dur: number, vol: number, freq: number, delay = 0): void {
  const a = audio();
  if (!a) return;
  const t0 = a.ctx.currentTime + delay;
  const len = Math.floor(a.ctx.sampleRate * dur);
  const buf = a.ctx.createBuffer(1, len, a.ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.ctx.createBufferSource();
  src.buffer = buf;
  const filter = a.ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = freq;
  const g = a.ctx.createGain();
  g.gain.value = vol;
  src.connect(filter).connect(g).connect(a.out);
  src.start(t0);
}

const PLAYERS: Record<Sfx, () => void> = {
  card: () => noise(0.09, 0.35, 3200),
  hit: () => {
    noise(0.12, 0.6, 1400);
    tone({ type: 'square', from: 180, to: 70, dur: 0.12, vol: 0.25 });
  },
  heavyHit: () => {
    noise(0.25, 0.9, 900);
    tone({ type: 'sawtooth', from: 120, to: 40, dur: 0.3, vol: 0.4 });
  },
  block: () => {
    tone({ type: 'triangle', from: 900, to: 600, dur: 0.12, vol: 0.3 });
    tone({ type: 'triangle', from: 1350, dur: 0.08, vol: 0.15, delay: 0.02 });
  },
  buff: () => {
    tone({ type: 'triangle', from: 440, to: 880, dur: 0.18, vol: 0.25 });
  },
  debuff: () => {
    tone({ type: 'sawtooth', from: 400, to: 160, dur: 0.22, vol: 0.18 });
  },
  death: () => {
    tone({ type: 'sawtooth', from: 300, to: 50, dur: 0.5, vol: 0.3 });
    noise(0.4, 0.4, 600, 0.05);
  },
  turn: () => {
    tone({ type: 'triangle', from: 523, dur: 0.12, vol: 0.25 });
    tone({ type: 'triangle', from: 784, dur: 0.18, vol: 0.25, delay: 0.08 });
  },
  enemyTurn: () => {
    tone({ type: 'triangle', from: 311, dur: 0.14, vol: 0.22 });
    tone({ type: 'triangle', from: 233, dur: 0.2, vol: 0.22, delay: 0.09 });
  },
  win: () => {
    [523, 659, 784, 1047].forEach((f, i) =>
      tone({ type: 'triangle', from: f, dur: 0.25, vol: 0.25, delay: i * 0.1 }),
    );
  },
  lose: () => {
    [392, 330, 262, 196].forEach((f, i) =>
      tone({ type: 'triangle', from: f, dur: 0.35, vol: 0.22, delay: i * 0.16 }),
    );
  },
  coin: () => {
    tone({ type: 'square', from: 988, dur: 0.06, vol: 0.15 });
    tone({ type: 'square', from: 1319, dur: 0.16, vol: 0.15, delay: 0.06 });
  },
  step: () => noise(0.06, 0.25, 800),
  heal: () => {
    [523, 659, 784].forEach((f, i) =>
      tone({ type: 'sine', from: f, dur: 0.3, vol: 0.2, delay: i * 0.07 }),
    );
  },
  upgrade: () => {
    tone({ type: 'square', from: 660, to: 1320, dur: 0.25, vol: 0.15 });
    noise(0.15, 0.2, 5000, 0.05);
  },
  burn: () => noise(0.4, 0.4, 2000),
  relic: () => tone({ type: 'sine', from: 1200, to: 1800, dur: 0.15, vol: 0.18 }),
  deny: () => tone({ type: 'square', from: 140, dur: 0.1, vol: 0.15 }),
};

export function play(name: Sfx): void {
  if (muted) return;
  try {
    PLAYERS[name]();
  } catch {
    // 소리 실패는 무시
  }
}

// ───────── 음소거 버튼 ─────────

const ICON_ON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9 L8 9 L13 5 L13 19 L8 15 L4 15 Z" fill="currentColor"/><path d="M16 9 Q18 12 16 15 M18.5 7 Q22 12 18.5 17" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>`;
const ICON_OFF = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9 L8 9 L13 5 L13 19 L8 15 L4 15 Z" fill="currentColor"/><path d="M16 9 L21 15 M21 9 L16 15" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;

export function soundToggleHtml(): string {
  return `<button class="sound-toggle" data-sound-toggle aria-pressed="${!muted}"
    aria-label="효과음 ${muted ? '켜기' : '끄기'}" title="효과음 ${muted ? '켜기' : '끄기'}">${
      muted ? ICON_OFF : ICON_ON
    }</button>`;
}

function syncToggle(el: HTMLElement): void {
  el.setAttribute('aria-pressed', String(!muted));
  el.setAttribute('aria-label', `효과음 ${muted ? '켜기' : '끄기'}`);
  el.title = `효과음 ${muted ? '켜기' : '끄기'}`;
  el.innerHTML = muted ? ICON_OFF : ICON_ON;
}

/** 어느 화면에서든 음소거 버튼이 동작하도록 한 번만 등록 */
export function installSoundToggle(): void {
  document.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-sound-toggle]');
    if (!btn) return;
    e.stopPropagation();
    setMuted(!muted);
    play('step');
  });
}
