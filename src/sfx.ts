// 合成音效（文档 §11：茶杯磕桌、盖章与签字声，音量克制）。不用外部音频文件。
export type Sfx = 'tap' | 'stamp' | 'slam' | 'ding' | 'page' | 'blip' | 'sigh';

let ctx: AudioContext | null = null;
let muted = (() => { try { return localStorage.getItem('mediator-room-mute') === '1'; } catch { return false; } })();
export const isMuted = () => muted;
export function setMuted(m: boolean) { muted = m; try { localStorage.setItem('mediator-room-mute', m ? '1' : '0'); } catch { /* ignore */ } }

function ac(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!C) return null;
  ctx ??= new C();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(a: AudioContext, freq: number, dur: number, type: OscillatorType, vol: number, at = 0, slide = 0) {
  const o = a.createOscillator(); const g = a.createGain();
  const t = a.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
}
function noise(a: AudioContext, dur: number, vol: number, at = 0, lowpass = 800) {
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate); const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const s = a.createBufferSource(); s.buffer = buf;
  const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lowpass;
  const g = a.createGain(); g.gain.value = vol;
  s.connect(f).connect(g).connect(a.destination); s.start(a.currentTime + at);
}

export function play(s: Sfx) {
  if (muted) return;
  const a = ac(); if (!a) return;
  switch (s) {
    case 'tap': tone(a, 1800, 0.06, 'triangle', 0.05); tone(a, 2600, 0.05, 'sine', 0.03, 0.01); break; // 茶杯磕桌
    case 'stamp': noise(a, 0.12, 0.25, 0, 500); tone(a, 120, 0.15, 'sine', 0.2); break; // 盖章
    case 'slam': noise(a, 0.25, 0.4, 0, 300); tone(a, 70, 0.3, 'sine', 0.3); break; // 拍桌子
    case 'ding': tone(a, 880, 0.4, 'sine', 0.08); tone(a, 1320, 0.5, 'sine', 0.06, 0.12); break;
    case 'page': noise(a, 0.15, 0.08, 0, 3000); break; // 翻卷宗
    case 'blip': tone(a, 520, 0.03, 'square', 0.015); break; // 打字
    case 'sigh': tone(a, 300, 0.4, 'sine', 0.04, 0, -120); break;
  }
}
