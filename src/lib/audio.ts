// Score for the Lies game.
// If /audio/juigui.mp3 exists it is looped as the main theme; otherwise a
// slow, smoke-and-neon ambient bed is generated with the Web Audio API.
// The main bed sits on `master` so it can fade to silence at a cleared hand,
// while one-shot cues (the clear snap) ride a separate bus and stay audible.

const BGM_URL = '/audio/juigui.mp3';
const CLEAR_URL = '/audio/juigui-clear.mp3';
const BGM_VOL = 0.16;
const BPM = 54;
const BEAT = 60 / BPM;

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

// Am – F – Dm – E, four beats each. A minor keeps the house feeling cold.
const progression = [
  { root: 45, tones: [57, 60, 64] },
  { root: 41, tones: [53, 57, 60] },
  { root: 38, tones: [50, 53, 57] },
  { root: 40, tones: [52, 56, 59] },
];
const motif = [0, 2, 1, -1, 2, 0, -1, 1, 0, 1, 2, -1, 1, 2, 0, -1];

let ctx: AudioContext | undefined;
let master: GainNode | undefined;
let fx: GainNode | undefined;
let delaySend: GainNode | undefined;
let running = false;
let timer = 0;
let loopIndex = 0;
let nextTime = 0;
let fileEl: HTMLAudioElement | undefined;
let fileSrc: string | null = null;
let clearAudio: HTMLAudioElement | undefined;
let clearSourceAvailable = false;
const active = new Set<OscillatorNode>();

if (typeof window !== 'undefined') {
  const hasAudio = (url: string) => fetch(url, { method: 'HEAD' })
    .then(response => response.ok && (response.headers.get('content-type') || '').startsWith('audio/'))
    .catch(() => false);
  void hasAudio(BGM_URL).then(available => { if (available) fileSrc = BGM_URL; });
  void hasAudio(CLEAR_URL).then(available => { clearSourceAvailable = available; });
}

function init() {
  if (ctx) return;
  const Ctor = window.AudioContext || (window as any).webkitAudioContext;
  ctx = new Ctor();
  master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);

  fx = ctx.createGain();
  fx.gain.value = 0.5;
  fx.connect(ctx.destination);

  const delay = ctx.createDelay(1);
  delay.delayTime.value = 0.42;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.3;
  const wet = ctx.createGain();
  wet.gain.value = 0.32;
  delaySend = ctx.createGain();
  delaySend.connect(delay);
  delay.connect(feedback);
  feedback.connect(delay);
  delay.connect(wet);
  wet.connect(master);
}

function resume() {
  if (typeof window === 'undefined') return;
  init();
  if (ctx && ctx.state === 'suspended') void ctx.resume();
}

function stopAll() {
  for (const osc of active) {
    try { osc.stop(); } catch {}
  }
  active.clear();
}

function voice(freq: number, at: number, dur: number, gain: number, type: OscillatorType) {
  if (!ctx || !master || !delaySend) return;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + 0.08);
  env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(env);
  env.connect(master);
  env.connect(delaySend);
  osc.start(at);
  osc.stop(at + dur + 0.05);
  active.add(osc);
  osc.onended = () => active.delete(osc);
}

function playBeat(i: number, at: number) {
  const chord = progression[Math.floor(i / 4) % progression.length];
  const inBar = i % 4;
  if (inBar === 0) {
    voice(midi(chord.root), at, BEAT * 3.7, 0.34, 'sine');
    voice(midi(chord.root + 12), at, BEAT * 1.4, 0.05, 'triangle');
  }
  const step = motif[i];
  if (step >= 0) {
    const note = chord.tones[step % chord.tones.length];
    voice(midi(note), at, BEAT * 1.7, inBar === 0 ? 0.13 : 0.08, 'triangle');
    if (i % 8 === 5) voice(midi(note + 12), at, BEAT * 1.5, 0.035, 'sine');
  }
}

function schedule() {
  if (!ctx || !running) return;
  const horizon = ctx.currentTime + 0.4;
  while (nextTime < horizon) {
    playBeat(loopIndex, nextTime);
    nextTime += BEAT;
    loopIndex = (loopIndex + 1) % 16;
  }
}

function playFile() {
  if (!ctx || !master || !fileSrc) return;
  if (!fileEl) {
    fileEl = new Audio(fileSrc);
    fileEl.loop = true;
    fileEl.preload = 'auto';
    const source = ctx.createMediaElementSource(fileEl);
    source.connect(master);
  }
  try { fileEl.currentTime = 0; } catch {}
  void fileEl.play().catch(() => {});
}

function start() {
  if (typeof window === 'undefined') return;
  resume();
  if (!ctx || !master) return;

  clearInterval(timer);
  running = true;

  if (fileSrc) {
    playFile();
  } else {
    stopAll();
    loopIndex = 0;
    nextTime = ctx.currentTime + 0.08;
    schedule();
    timer = window.setInterval(schedule, 140);
  }

  const now = ctx.currentTime;
  master.gain.cancelScheduledValues(now);
  master.gain.setValueAtTime(0.0001, now);
  master.gain.linearRampToValueAtTime(BGM_VOL, now + 1.4);
}

function stop(fade = 1.2) {
  if (!ctx || !master) return;
  clearInterval(timer);
  running = false;
  const now = ctx.currentTime;
  master.gain.cancelScheduledValues(now);
  master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), now);
  master.gain.linearRampToValueAtTime(0.0001, now + fade);
  window.setTimeout(() => {
    if (running) return;
    stopAll();
    fileEl?.pause();
  }, fade * 1000 + 60);
}

// Short filtered noise and damped resonances keep the two cues percussive.
function impact(at: number, duration: number, frequency: number, volume: number, resonances: number[]) {
  if (!ctx || !fx) return;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    const time = i / ctx.sampleRate;
    const noise = Math.random() * 2 - 1;
    const body = resonances.reduce((sum, hz) => sum + Math.sin(2 * Math.PI * hz * time), 0);
    samples[i] = noise * Math.exp(-time / 0.008) * 0.65
      + body * Math.exp(-time / 0.014) * 0.15;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = frequency;
  const gain = ctx.createGain();
  gain.gain.value = volume;
  source.connect(filter).connect(gain).connect(fx);
  source.start(at);
}

function flip() {
  resume();
  if (!ctx) return;
  const now = ctx.currentTime;
  impact(now + 0.035, 0.06, 360, 0.65, [580, 1080, 1770]);
  impact(now + 0.19, 0.09, 450, 0.46, [690, 1240, 2010]);
}

function snap() {
  resume();
  if (!ctx || !fx) return;
  const at = ctx.currentTime + 0.34;
  function synthesizedSnap() {
    impact(at, 0.085, 1150, 1.05, [1350, 2440]);
    impact(at + 0.012, 0.09, 1850, 0.48, [3120]);
  }
  if (!clearSourceAvailable) {
    synthesizedSnap();
    return;
  }
  if (!clearAudio) {
    clearAudio = new Audio(CLEAR_URL);
    ctx.createMediaElementSource(clearAudio).connect(fx);
  }
  clearAudio.currentTime = 0;
  void clearAudio.play().catch(synthesizedSnap);
}

function unease() {
  resume();
  if (!ctx || !fx) return;
  const at = ctx.currentTime + 0.04;
  impact(at,0.13,115,0.21,[137,163,421]);
  impact(at+0.19,0.12,160,0.16,[149,181,490]);
  for (const frequency of [58, 61.7]) {
    const pulse = ctx.createOscillator();
    const envelope = ctx.createGain();
    pulse.type = 'triangle';
    pulse.frequency.value = frequency;
    envelope.gain.setValueAtTime(0,at);
    envelope.gain.linearRampToValueAtTime(0.055,at+0.2);
    envelope.gain.linearRampToValueAtTime(0,at+0.88);
    pulse.connect(envelope).connect(fx);
    pulse.start(at);
    pulse.stop(at+0.9);
  }
}

export const audio = { start, stop, flip, snap, unease };
