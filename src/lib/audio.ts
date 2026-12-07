// Âm thanh tập trung được tổng hợp trực tiếp bằng Web Audio API
// (không cần tải file âm thanh, hoạt động offline, không vướng bản quyền).

export type AmbientKind = "rain" | "cafe" | "nature" | "fire" | "lofi";

export const AMBIENT_OPTIONS: { id: AmbientKind; label: string; emoji: string }[] = [
  { id: "rain", label: "Tiếng mưa", emoji: "🌧️" },
  { id: "cafe", label: "Quán cà phê", emoji: "☕" },
  { id: "nature", label: "Thiên nhiên", emoji: "🌿" },
  { id: "fire", label: "Lửa trại", emoji: "🔥" },
  { id: "lofi", label: "Lofi", emoji: "🎧" },
];

let ctx: AudioContext | null = null;

function getCtx() {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function noiseBuffer(ac: AudioContext, color: "white" | "pink" | "brown", seconds = 4) {
  const len = ac.sampleRate * seconds;
  const buf = ac.createBuffer(2, len, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (color === "white") d[i] = w * 0.5;
      else if (color === "pink") {
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      } else {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      }
    }
  }
  return buf;
}

function loopNoise(ac: AudioContext, color: "white" | "pink" | "brown", dest: AudioNode) {
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac, color);
  src.loop = true;
  src.connect(dest);
  src.start();
  return src;
}

interface Running {
  kind: AmbientKind;
  master: GainNode;
  stop: () => void;
}

let running: Running | null = null;

export function setAmbientVolume(v: number) {
  if (running && ctx) running.master.gain.setTargetAtTime(v, ctx.currentTime, 0.1);
}

export function currentAmbient(): AmbientKind | null {
  return running?.kind ?? null;
}

export function stopAmbient() {
  if (!running || !ctx) return;
  const r = running;
  running = null;
  r.master.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
  setTimeout(() => r.stop(), 600);
}

export function playAmbient(kind: AmbientKind, volume: number) {
  const ac = getCtx();
  if (!ac) return;
  stopAmbient();
  const master = ac.createGain();
  master.gain.value = 0;
  master.connect(ac.destination);
  master.gain.setTargetAtTime(volume, ac.currentTime, 0.3);
  const nodes: AudioScheduledSourceNode[] = [];
  const timers: ReturnType<typeof setTimeout>[] = [];
  let alive = true;

  const every = (minMs: number, maxMs: number, fn: () => void) => {
    const tick = () => {
      if (!alive) return;
      fn();
      timers.push(setTimeout(tick, minMs + Math.random() * (maxMs - minMs)));
    };
    timers.push(setTimeout(tick, Math.random() * maxMs));
  };

  const blip = (freq: number, dur: number, gain: number, type: OscillatorType = "sine", sweepTo?: number) => {
    const t = ac.currentTime;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (sweepTo) o.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.05);
  };

  const burst = (dur: number, gain: number, hp: number) => {
    const t = ac.currentTime;
    const src = ac.createBufferSource();
    src.buffer = noiseBuffer(ac, "white", 0.2);
    const f = ac.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = hp;
    const g = ac.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(master);
    src.start(t);
    src.stop(t + dur + 0.02);
  };

  if (kind === "rain") {
    const hp = ac.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 300;
    const lp = ac.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 5000;
    const g = ac.createGain();
    g.gain.value = 0.9;
    hp.connect(lp).connect(g).connect(master);
    nodes.push(loopNoise(ac, "pink", hp));
    const rumble = ac.createBiquadFilter();
    rumble.type = "lowpass";
    rumble.frequency.value = 180;
    const rg = ac.createGain();
    rg.gain.value = 0.5;
    rumble.connect(rg).connect(master);
    nodes.push(loopNoise(ac, "brown", rumble));
    every(60, 260, () => burst(0.03, 0.12 + Math.random() * 0.1, 2500));
  } else if (kind === "cafe") {
    const lp = ac.createBiquadFilter();
    lp.type = "bandpass";
    lp.frequency.value = 500;
    lp.Q.value = 0.6;
    const g = ac.createGain();
    g.gain.value = 0.9;
    lp.connect(g).connect(master);
    nodes.push(loopNoise(ac, "brown", lp));
    // tiếng trò chuyện mơ hồ
    const chatter = ac.createBiquadFilter();
    chatter.type = "bandpass";
    chatter.frequency.value = 900;
    chatter.Q.value = 2;
    const cg = ac.createGain();
    cg.gain.value = 0.15;
    const lfo = ac.createOscillator();
    lfo.frequency.value = 3.3;
    const lfoG = ac.createGain();
    lfoG.gain.value = 0.1;
    lfo.connect(lfoG).connect(cg.gain);
    lfo.start();
    nodes.push(lfo);
    chatter.connect(cg).connect(master);
    nodes.push(loopNoise(ac, "pink", chatter));
    every(1500, 5000, () => blip(2400 + Math.random() * 1800, 0.4, 0.05, "sine"));
  } else if (kind === "nature") {
    const bp = ac.createBiquadFilter();
    bp.type = "lowpass";
    bp.frequency.value = 700;
    const g = ac.createGain();
    g.gain.value = 0.5;
    const lfo = ac.createOscillator();
    lfo.frequency.value = 0.08;
    const lfoG = ac.createGain();
    lfoG.gain.value = 0.3;
    lfo.connect(lfoG).connect(g.gain);
    lfo.start();
    nodes.push(lfo);
    bp.connect(g).connect(master);
    nodes.push(loopNoise(ac, "pink", bp));
    every(1200, 4500, () => {
      const base = 2600 + Math.random() * 2000;
      const n = 2 + Math.floor(Math.random() * 4);
      for (let i = 0; i < n; i++) {
        timers.push(setTimeout(() => alive && blip(base, 0.09, 0.05, "sine", base * (1.2 + Math.random() * 0.4)), i * 120));
      }
    });
  } else if (kind === "fire") {
    const lp = ac.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 400;
    const g = ac.createGain();
    g.gain.value = 1.1;
    lp.connect(g).connect(master);
    nodes.push(loopNoise(ac, "brown", lp));
    every(40, 400, () => burst(0.015 + Math.random() * 0.03, 0.08 + Math.random() * 0.25, 1500 + Math.random() * 2500));
  } else if (kind === "lofi") {
    const lp = ac.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 1400;
    lp.connect(master);
    const vinyl = ac.createBiquadFilter();
    vinyl.type = "highpass";
    vinyl.frequency.value = 3000;
    const vg = ac.createGain();
    vg.gain.value = 0.06;
    vinyl.connect(vg).connect(master);
    nodes.push(loopNoise(ac, "pink", vinyl));
    const chords = [
      [57, 60, 64, 67], // Am7
      [53, 57, 60, 64], // Fmaj7
      [48, 52, 55, 59], // Cmaj7
      [55, 59, 62, 65], // G7
    ];
    const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
    const beat = 60 / 72;
    let step = 0;
    let next = ac.currentTime + 0.1;
    const schedule = () => {
      if (!alive) return;
      while (next < ac.currentTime + 0.5) {
        const bar = Math.floor(step / 8);
        const s = step % 8;
        if (s === 0) {
          for (const m of chords[bar % chords.length]) {
            const o = ac.createOscillator();
            const g = ac.createGain();
            o.type = "triangle";
            o.frequency.value = mtof(m);
            o.detune.value = (Math.random() - 0.5) * 12;
            g.gain.setValueAtTime(0, next);
            g.gain.linearRampToValueAtTime(0.045, next + 0.08);
            g.gain.exponentialRampToValueAtTime(0.001, next + beat * 4);
            o.connect(g).connect(lp);
            o.start(next);
            o.stop(next + beat * 4 + 0.1);
          }
        }
        // kick
        if (s === 0 || s === 5) {
          const o = ac.createOscillator();
          const g = ac.createGain();
          o.frequency.setValueAtTime(110, next);
          o.frequency.exponentialRampToValueAtTime(40, next + 0.15);
          g.gain.setValueAtTime(0.35, next);
          g.gain.exponentialRampToValueAtTime(0.001, next + 0.25);
          o.connect(g).connect(master);
          o.start(next);
          o.stop(next + 0.3);
        }
        // snare mềm
        if (s === 2 || s === 6) {
          const src = ac.createBufferSource();
          src.buffer = noiseBuffer(ac, "pink", 0.3);
          const f = ac.createBiquadFilter();
          f.type = "bandpass";
          f.frequency.value = 1800;
          const g = ac.createGain();
          g.gain.setValueAtTime(0.12, next);
          g.gain.exponentialRampToValueAtTime(0.001, next + 0.18);
          src.connect(f).connect(g).connect(master);
          src.start(next);
          src.stop(next + 0.2);
        }
        step++;
        next += beat / 2;
      }
      timers.push(setTimeout(schedule, 150));
    };
    schedule();
  }

  running = {
    kind,
    master,
    stop: () => {
      alive = false;
      timers.forEach(clearTimeout);
      nodes.forEach((n) => {
        try {
          n.stop();
        } catch {
          /* đã dừng */
        }
      });
      master.disconnect();
    },
  };
}

/** Âm báo kết thúc phiên */
export function playChime() {
  const ac = getCtx();
  if (!ac) return;
  const notes = [659.25, 783.99, 1046.5];
  notes.forEach((f, i) => {
    const t = ac.currentTime + i * 0.18;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = "sine";
    o.frequency.value = f;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.25, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
    o.connect(g).connect(ac.destination);
    o.start(t);
    o.stop(t + 1.3);
  });
}

/** Mở khóa AudioContext sau thao tác người dùng (trình duyệt yêu cầu) */
export function unlockAudio() {
  getCtx();
}
