export type GameSoundType =
  | 'join'
  | 'ready'
  | 'start'
  | 'invite'
  | 'finish'
  | 'click'
  | 'shoot'
  | 'shotgun'
  | 'sniper'
  | 'hit'
  | 'kill'
  | 'loot'
  | 'shield'
  | 'dash'
  | 'zone'
  | 'step'
  | 'victory'
  | 'defeat';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!sharedAudioCtx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function playGameSound(type: GameSoundType, enabled = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  const tone = (
    freq: number,
    endFreq: number,
    duration: number,
    gainVal: number,
    wave: OscillatorType = 'sine',
    delay = 0
  ) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(Math.max(40, freq), now + delay);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + delay + duration);
    }
    gain.gain.setValueAtTime(0.0001, now + delay);
    gain.gain.linearRampToValueAtTime(gainVal, now + delay + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + delay);
    osc.stop(now + delay + duration + 0.02);
  };

  switch (type) {
    case 'join':
      tone(440, 587, 0.14, 0.06, 'sine', 0);
      tone(659, 659, 0.16, 0.05, 'triangle', 0.08);
      break;
    case 'ready':
      tone(523, 659, 0.11, 0.06, 'triangle', 0);
      tone(784, 784, 0.14, 0.05, 'sine', 0.07);
      break;
    case 'start':
      tone(392, 523, 0.12, 0.07, 'triangle', 0);
      tone(523, 659, 0.12, 0.07, 'triangle', 0.09);
      tone(659, 784, 0.2, 0.08, 'sine', 0.18);
      break;
    case 'invite':
      tone(698, 880, 0.12, 0.05, 'sine', 0);
      break;
    case 'finish':
      tone(523, 523, 0.12, 0.06, 'sine', 0);
      tone(659, 659, 0.12, 0.06, 'sine', 0.1);
      tone(784, 1046, 0.26, 0.07, 'triangle', 0.2);
      break;
    case 'shoot':
      tone(560, 140, 0.08, 0.05, 'sawtooth', 0);
      break;
    case 'shotgun':
      tone(280, 75, 0.14, 0.08, 'square', 0);
      tone(190, 60, 0.16, 0.06, 'sawtooth', 0.02);
      break;
    case 'sniper':
      tone(980, 180, 0.16, 0.07, 'sawtooth', 0);
      tone(320, 90, 0.2, 0.06, 'triangle', 0.03);
      break;
    case 'hit':
      tone(240, 110, 0.07, 0.06, 'square', 0);
      break;
    case 'kill':
      tone(523, 784, 0.1, 0.07, 'triangle', 0);
      tone(784, 1046, 0.16, 0.07, 'sine', 0.08);
      break;
    case 'loot':
      tone(587, 880, 0.09, 0.05, 'sine', 0);
      tone(880, 1175, 0.11, 0.05, 'triangle', 0.06);
      break;
    case 'shield':
      tone(330, 660, 0.18, 0.05, 'sine', 0);
      break;
    case 'dash':
      tone(260, 520, 0.1, 0.04, 'triangle', 0);
      break;
    case 'zone':
      tone(180, 130, 0.22, 0.04, 'sawtooth', 0);
      break;
    case 'step':
      tone(220, 180, 0.05, 0.03, 'triangle', 0);
      break;
    case 'victory':
      tone(523, 523, 0.13, 0.07, 'triangle', 0);
      tone(659, 659, 0.13, 0.07, 'triangle', 0.11);
      tone(784, 784, 0.13, 0.07, 'triangle', 0.22);
      tone(1046, 1046, 0.32, 0.09, 'sine', 0.34);
      break;
    case 'defeat':
      tone(392, 349, 0.18, 0.06, 'triangle', 0);
      tone(349, 294, 0.2, 0.06, 'triangle', 0.15);
      tone(294, 196, 0.32, 0.06, 'sine', 0.32);
      break;
    case 'click':
    default:
      tone(600, 520, 0.04, 0.03, 'triangle', 0);
      break;
  }
}
