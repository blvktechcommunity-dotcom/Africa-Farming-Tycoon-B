// Tiny WebAudio synth SFX — no assets, instant, mobile-friendly.
let ctx: AudioContext | null = null;
let muted = false;
let master: GainNode | null = null;

export function setMuted(m: boolean) {
  muted = m;
  if (master) master.gain.value = m ? 0 : 0.5;
}
export function isMuted() {
  return muted;
}

function ac(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, dur: number, type: OscillatorType = "sine", vol = 0.6, slide = 0, delay = 0) {
  const c = ac();
  if (!c || !master || muted) return;
  const t0 = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide !== 0) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g);
  g.connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

function noise(dur: number, vol = 0.4, filterFreq = 1200, delay = 0) {
  const c = ac();
  if (!c || !master || muted) return;
  const t0 = c.currentTime + delay;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = filterFreq;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f);
  f.connect(g);
  g.connect(master);
  src.start(t0);
}

export const sfx = {
  unlock() {
    ac();
  },
  click() {
    tone(660, 0.07, "triangle", 0.35);
  },
  till() {
    noise(0.18, 0.5, 500);
    tone(120, 0.15, "sine", 0.5, -40);
  },
  plant() {
    tone(420, 0.09, "triangle", 0.5, 120);
    tone(640, 0.1, "triangle", 0.4, 80, 0.07);
  },
  water() {
    noise(0.3, 0.45, 2400);
    tone(300, 0.2, "sine", 0.2, 150);
  },
  harvest() {
    tone(523, 0.12, "triangle", 0.55);
    tone(659, 0.12, "triangle", 0.55, 0, 0.09);
    tone(784, 0.2, "triangle", 0.6, 0, 0.18);
  },
  coin() {
    tone(988, 0.09, "square", 0.22);
    tone(1319, 0.22, "square", 0.2, 0, 0.08);
  },
  error() {
    tone(180, 0.2, "sawtooth", 0.3, -60);
  },
  levelup() {
    tone(392, 0.14, "triangle", 0.5);
    tone(523, 0.14, "triangle", 0.5, 0, 0.12);
    tone(659, 0.14, "triangle", 0.5, 0, 0.24);
    tone(1047, 0.3, "triangle", 0.55, 0, 0.36);
  },
  moo() {
    tone(140, 0.35, "sawtooth", 0.3, -30);
  },
  cluck() {
    tone(700, 0.06, "square", 0.25, 200);
    tone(500, 0.08, "square", 0.22, -100, 0.07);
  },
  rain() {
    noise(0.5, 0.12, 4000);
  },
  sleep() {
    tone(330, 0.25, "sine", 0.4, -80);
    tone(262, 0.3, "sine", 0.4, -60, 0.2);
  },
  buy() {
    tone(587, 0.1, "triangle", 0.5);
    tone(880, 0.18, "triangle", 0.5, 0, 0.09);
  },
};
