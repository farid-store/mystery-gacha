// Efek suara sederhana memakai WebAudio (tanpa file audio).
import type { Rarity } from "@/lib/gacha-constants";

const KEY = "mg_mute";
let ctx: AudioContext | null = null;

export function isMuted(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function setMuted(m: boolean) {
  try {
    localStorage.setItem(KEY, m ? "1" : "0");
  } catch {
    /* abaikan */
  }
}

function ac(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const C =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, delay = 0, slideTo?: number) {
  const c = ac();
  if (!c || isMuted()) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, vol: number, delay = 0, highpass = 1800) {
  const c = ac();
  if (!c || isMuted()) return;
  const t = c.currentTime + delay;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = "highpass";
  f.frequency.value = highpass;
  const g = c.createGain();
  g.gain.value = vol;
  src.connect(f);
  f.connect(g);
  g.connect(c.destination);
  src.start(t);
}

// Dipanggil dari ketukan pengguna agar browser mengizinkan audio.
export function playBlip() {
  tone(520, 0.08, "sine", 0.08);
  tone(780, 0.1, "sine", 0.08, 0.07);
}

export function playTear() {
  noise(0.45, 0.22);
  tone(180, 0.3, "sawtooth", 0.05, 0, 60);
}

const NOTES: Record<Rarity, number[]> = {
  common: [392, 523],
  rare: [392, 523, 659],
  epic: [392, 523, 659, 784],
  legendary: [392, 523, 659, 784, 1047, 1319],
};

export function playReveal(rarity: Rarity) {
  NOTES[rarity].forEach((f, i) => tone(f, 0.38, "triangle", 0.11, i * 0.09));
  if (rarity === "epic" || rarity === "legendary") {
    noise(0.5, 0.08, 0.1, 5000);
    tone(130, 0.7, "sine", 0.14, 0, 70);
  }
  if (rarity === "legendary") {
    tone(1568, 0.8, "sine", 0.06, 0.45);
    noise(0.7, 0.06, 0.5, 7000);
  }
}
