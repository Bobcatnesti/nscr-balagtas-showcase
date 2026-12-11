/**
 * Procedural Web Audio bed. No external samples.
 *
 * Layers (all synthesised, all through one master gain + compressor):
 *  - VVVF-style traction whine: sawtooth fundamental tracking speed plus a
 *    quiet 3rd harmonic, through a tracking bandpass.
 *  - Track/wind noise: looped filtered noise, gain follows speed.
 *  - Brake squeal/air: narrow bandpass noise while braking above walking pace.
 *  - Station/city ambience: low looped noise, louder near the platform.
 *  - Rain bed: highpassed noise, only when weather is rain.
 *  - Door chime + short air/servo burst on opening/closing transitions.
 *  - Horn: persistent detuned saw chord, gated by state.horn.
 *
 * Nothing is created until resume() is called from a user gesture
 * (main.js wires pointerdown/keydown once). Safe to construct and update
 * in headless/test environments with no AudioContext.
 *
 * @param {import("../core/contracts.js").SimState} state
 */
export function createAudio(state) {
  const win = typeof window !== "undefined" ? window : null;
  let context = null;
  let master = null;
  let disposed = false;

  let vvvf = null;
  let vvvfHarmonic = null;
  let vvvfGain = null;
  let vvvfFilter = null;

  let trackGain = null;
  let brakeGain = null;
  let ambientGain = null;
  let rainGain = null;
  let hornGain = null;

  let noiseBuffer = null;
  let lastDoors = state.doors;
  let lastMessage = state.message;

  function makeNoiseBuffer(ctx, seconds = 4) {
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      // Slightly brown-leaning noise; loop click masked by low gain/filter.
      last = (last + 0.03 * white) / 1.03;
      data[i] = last * 3.2;
    }
    return buffer;
  }

  function loopedNoise({ type, frequency, q = 0.7, gain = 0 }) {
    const source = context.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;
    source.playbackRate.value = 0.9 + Math.random() * 0.2;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const g = context.createGain();
    g.gain.value = gain;
    source.connect(filter).connect(g).connect(master);
    source.start();
    return g;
  }

  function build() {
    if (context || disposed) return;
    const AudioContextCtor = win?.AudioContext || win?.webkitAudioContext;
    if (!AudioContextCtor) return;

    context = new AudioContextCtor();

    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.ratio.value = 6;
    compressor.connect(context.destination);

    master = context.createGain();
    master.gain.value = 0.5;
    master.connect(compressor);

    noiseBuffer = makeNoiseBuffer(context, 4);

    // Station / city ambience bed.
    ambientGain = loopedNoise({ type: "lowpass", frequency: 380, gain: 0.02 });
    // Rain bed.
    rainGain = loopedNoise({ type: "bandpass", frequency: 2400, q: 0.4, gain: 0 });
    // Track / wind noise (speed-driven).
    trackGain = loopedNoise({ type: "lowpass", frequency: 750, gain: 0 });
    // Brake squeal (narrow band, usually silent).
    brakeGain = loopedNoise({ type: "bandpass", frequency: 2850, q: 9, gain: 0 });

    // VVVF traction whine.
    vvvfFilter = context.createBiquadFilter();
    vvvfFilter.type = "bandpass";
    vvvfFilter.frequency.value = 520;
    vvvfFilter.Q.value = 0.9;
    vvvfGain = context.createGain();
    vvvfGain.gain.value = 0.0001;
    vvvfFilter.connect(vvvfGain).connect(master);

    vvvf = context.createOscillator();
    vvvf.type = "sawtooth";
    vvvf.frequency.value = 38;
    vvvf.connect(vvvfFilter);
    vvvf.start();

    vvvfHarmonic = context.createOscillator();
    vvvfHarmonic.type = "sine";
    vvvfHarmonic.frequency.value = 114;
    const harmonicGain = context.createGain();
    harmonicGain.gain.value = 0.35;
    vvvfHarmonic.connect(harmonicGain).connect(vvvfFilter);
    vvvfHarmonic.start();

    // Horn chord (persistent, gated by gain). Two-tone-ish commuter horn.
    hornGain = context.createGain();
    hornGain.gain.value = 0.0001;
    const hornFilter = context.createBiquadFilter();
    hornFilter.type = "lowpass";
    hornFilter.frequency.value = 1400;
    hornFilter.connect(hornGain).connect(master);
    for (const freq of [311, 370, 466]) {
      const osc = context.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = freq;
      osc.detune.value = (Math.random() - 0.5) * 6;
      osc.connect(hornFilter);
      osc.start();
    }
  }

  function chime() {
    if (!context || !master) return;
    const now = context.currentTime;
    [880, 1174.66].forEach((freq, index) => {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const start = now + index * 0.14;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.11, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);
      osc.connect(gain).connect(master);
      osc.start(start);
      osc.stop(start + 0.65);
    });
  }

  function airBurst() {
    if (!context || !master || !noiseBuffer) return;
    const now = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = noiseBuffer;
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1800;
    filter.Q.value = 0.8;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    source.connect(filter).connect(gain).connect(master);
    source.start(now, Math.random() * 2);
    source.stop(now + 0.4);
  }

  function setGain(param, value, timeConstant = 0.15) {
    if (param) param.setTargetAtTime(Math.max(0.0001, value), context.currentTime, timeConstant);
  }

  function update(_dt, current) {
    if (!context || disposed || !master) return;
    // If the context was suspended by the browser/OS, stay quiet until resumed.
    const now = context.currentTime;
    const speed = Math.max(0, current.speed);
    const kmh = speed * 3.6;

    // VVVF whine tracks speed; louder under power.
    const fundamental = 34 + speed * 8.6; // ~34 Hz idle .. ~320 Hz at 120 km/h
    vvvf?.frequency.setTargetAtTime(fundamental, now, 0.08);
    vvvfHarmonic?.frequency.setTargetAtTime(fundamental * 3, now, 0.08);
    vvvfFilter?.frequency.setTargetAtTime(320 + speed * 24, now, 0.1);
    const power = Math.min(1, current.throttle + speed / 40);
    setGain(vvvfGain.gain, speed > 0.4 ? 0.012 + power * 0.04 : 0.0001, 0.12);

    // Track noise.
    setGain(trackGain.gain, Math.min(0.09, speed * 0.0028), 0.25);
    // Brake squeal/air while braking at speed.
    const braking = current.brake > 0.25 && speed > 2 && current.speedLimitKmh > 0;
    setGain(brakeGain.gain, braking ? 0.012 + current.brake * 0.01 : 0.0001, 0.08);
    // Ambience: a little louder at the platform, quieter at night.
    const nearPlatform = Math.abs(current.distance - current.stationDistance) < 140;
    setGain(ambientGain.gain, current.timeOfDay === "night" ? (nearPlatform ? 0.02 : 0.01) : nearPlatform ? 0.035 : 0.018, 0.5);
    // Rain bed.
    setGain(rainGain.gain, current.weather === "rain" ? 0.075 : 0.0001, 0.6);
    // Horn gate.
    setGain(hornGain.gain, current.horn ? 0.16 : 0.0001, current.horn ? 0.03 : 0.09);
    // Duck slightly while paused so the bed does not drone on.
    master.gain.setTargetAtTime(current.paused ? 0.16 : 0.5, now, 0.2);

    if (lastDoors !== current.doors && (current.doors === "opening" || current.doors === "closing")) {
      chime();
      airBurst();
    }
    lastDoors = current.doors;
    lastMessage = current.message;
  }

  async function resume() {
    if (disposed) return;
    build();
    if (context && context.state === "suspended") {
      try {
        await context.resume();
      } catch {
        // Still suspended (no gesture yet) — next gesture retries via main.js wiring.
      }
    }
  }

  function dispose() {
    disposed = true;
    if (context) {
      try {
        void context.close();
      } catch {
        // Already closed.
      }
    }
    context = null;
    master = null;
    vvvf = vvvfHarmonic = vvvfGain = vvvfFilter = null;
    trackGain = brakeGain = ambientGain = rainGain = hornGain = null;
    noiseBuffer = null;
  }

  return { update, resume, dispose };
}
