/**
 * Tiny procedural audio bed. No external samples, no licensing surprises.
 * The sim/UI agent may replace this with a richer implementation.
 *
 * @param {import("../core/contracts.js").SimState} state
 */
export function createAudio(state) {
  let context = null;
  let master = null;
  let ambientGain = null;
  let rainGain = null;
  let vvvf = null;
  let vvvfGain = null;
  let lastDoors = state.doors;
  let disposed = false;

  function makeNoiseBuffer(ctx, seconds = 3) {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    }
    return buffer;
  }

  function build() {
    if (context) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    context = new AudioContext();
    master = context.createGain();
    master.gain.value = 0.45;
    master.connect(context.destination);

    const ambient = context.createBufferSource();
    ambient.buffer = makeNoiseBuffer(context, 4);
    ambient.loop = true;
    const ambientFilter = context.createBiquadFilter();
    ambientFilter.type = "lowpass";
    ambientFilter.frequency.value = 420;
    ambientGain = context.createGain();
    ambientGain.gain.value = 0.018;
    ambient.connect(ambientFilter).connect(ambientGain).connect(master);
    ambient.start();

    const rain = context.createBufferSource();
    rain.buffer = makeNoiseBuffer(context, 5);
    rain.loop = true;
    const rainFilter = context.createBiquadFilter();
    rainFilter.type = "highpass";
    rainFilter.frequency.value = 1200;
    rainGain = context.createGain();
    rainGain.gain.value = 0;
    rain.connect(rainFilter).connect(rainGain).connect(master);
    rain.start();

    vvvf = context.createOscillator();
    vvvf.type = "sawtooth";
    vvvf.frequency.value = 42;
    const vvvfFilter = context.createBiquadFilter();
    vvvfFilter.type = "bandpass";
    vvvfFilter.frequency.value = 480;
    vvvfFilter.Q.value = 0.8;
    vvvfGain = context.createGain();
    vvvfGain.gain.value = 0.0001;
    vvvf.connect(vvvfFilter).connect(vvvfGain).connect(master);
    vvvf.start();
  }

  function chime() {
    if (!context) return;
    const now = context.currentTime;
    [880, 1174.7].forEach((freq, index) => {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now + index * 0.13);
      gain.gain.exponentialRampToValueAtTime(0.12, now + index * 0.13 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + index * 0.13 + 0.6);
      osc.connect(gain).connect(master);
      osc.start(now + index * 0.13);
      osc.stop(now + index * 0.13 + 0.7);
    });
  }

  function update(_dt, current) {
    if (!context || disposed) return;
    const speed = Math.max(0, current.speed);
    const targetFreq = 38 + speed * 9.5;
    vvvf.frequency.setTargetAtTime(targetFreq, context.currentTime, 0.08);
    const targetGain = Math.min(0.055, 0.0001 + speed * 0.0022);
    vvvfGain.gain.setTargetAtTime(targetGain, context.currentTime, 0.12);
    ambientGain.gain.setTargetAtTime(current.timeOfDay === "night" ? 0.012 : 0.022, context.currentTime, 0.4);
    rainGain.gain.setTargetAtTime(current.weather === "rain" ? 0.07 : 0, context.currentTime, 0.6);
    if (lastDoors !== current.doors && (current.doors === "opening" || current.doors === "closing")) {
      chime();
    }
    lastDoors = current.doors;
  }

  async function resume() {
    build();
    if (context && context.state === "suspended") await context.resume();
  }

  function dispose() {
    disposed = true;
    try {
      context?.close();
    } catch {
      // Nothing to do.
    }
    context = null;
  }

  return { update, resume, dispose };
}
