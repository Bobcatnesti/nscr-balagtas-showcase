import { describe, it, expect } from "vitest";
import { createInitialState, STOP_TOLERANCE_M, PLATFORM_CENTRE_M } from "../src/core/contracts.js";
import {
  createSimulation,
  scoreForStopAccuracy,
  isWithinStopTolerance,
  speedLimitKmhForDistance,
  MIN_CENTRE_M,
  MAX_CENTRE_M
} from "../src/sim/index.js";
import { TRAIN } from "../src/core/config.js";

function makeState(overrides = {}) {
  return createInitialState({ mode: "manual", ...overrides });
}

function step(sim, state, seconds, dt = 0.02) {
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) sim.update(dt, state);
  return state;
}

describe("stop accuracy / scoring", () => {
  it("scores a dead-centre stop 100 and the tolerance edge in the 90s", () => {
    expect(scoreForStopAccuracy(0)).toBe(100);
    expect(scoreForStopAccuracy(0.5)).toBe(92);
    expect(scoreForStopAccuracy(-0.5)).toBe(92);
    expect(scoreForStopAccuracy(2)).toBe(68);
    expect(scoreForStopAccuracy(-10)).toBe(0);
    expect(isWithinStopTolerance(0.5)).toBe(true);
    expect(isWithinStopTolerance(-0.51)).toBe(false);
    expect(isWithinStopTolerance(null)).toBe(false);
  });

  it("records accuracy and score when braking to a stop inside tolerance (manual)", () => {
    const state = makeState({ distance: 399.4, speed: 0.8, throttle: 0, brake: 1 });
    const sim = createSimulation(state);
    step(sim, state, 3);
    expect(state.speed).toBe(0);
    expect(state.stopAccuracy).not.toBeNull();
    expect(Math.abs(state.stopAccuracy)).toBeLessThanOrEqual(STOP_TOLERANCE_M);
    expect(state.score).toBe(scoreForStopAccuracy(state.stopAccuracy));
    expect(state.score).toBeGreaterThanOrEqual(90);
    expect(state.atPlatform).toBe(true);
    expect(state.doorsEnabled).toBe(true);
    sim.dispose();
  });

  it("ATO runs to Balagtas, stops within tolerance and scores highly", () => {
    const state = makeState({ mode: "ato", distance: 80 });
    const sim = createSimulation(state);
    // 320 m run-in: cap 120 km/h, braking-curve approach. Generous budget.
    let stopped = false;
    for (let i = 0; i < 2500 && !stopped; i++) {
      sim.update(0.02, state);
      stopped = state.speed === 0 && Math.abs(state.distance - PLATFORM_CENTRE_M) <= STOP_TOLERANCE_M;
    }
    expect(stopped).toBe(true);
    expect(state.stopAccuracy).not.toBeNull();
    expect(Math.abs(state.stopAccuracy)).toBeLessThanOrEqual(STOP_TOLERANCE_M);
    expect(state.score).toBeGreaterThanOrEqual(90);
    expect(state.doorsEnabled).toBe(true);
    sim.dispose();
  });

  it("ATO sequence: doors open at the platform, then depart only after closing", () => {
    const state = makeState({ mode: "ato", distance: 390 });
    const sim = createSimulation(state);
    let sawDoorsOpen = false;
    let movedAfterClose = false;
    for (let i = 0; i < 4000; i++) {
      sim.update(0.02, state);
      if (state.doors === "open" && state.psd === "open") sawDoorsOpen = true;
      if (sawDoorsOpen && state.doors === "closed" && state.psd === "closed" && state.distance > PLATFORM_CENTRE_M + 5) {
        movedAfterClose = true;
        break;
      }
      // Invariant throughout the sequence: never moving with doors not closed.
      if (state.speed > 0.1) {
        expect(state.doors).toBe("closed");
        expect(state.psd).toBe("closed");
      }
    }
    expect(sawDoorsOpen).toBe(true);
    expect(movedAfterClose).toBe(true);
    sim.dispose();
  });

  it("demo mode arrives at Balagtas and opens doors within a minute", () => {
    const state = makeState({ mode: "demo", distance: 80 });
    const sim = createSimulation(state);
    let opened = false;
    for (let i = 0; i < 3000 && !opened; i++) {
      sim.update(0.02, state);
      opened = state.doors === "open" || state.doors === "opening";
    }
    expect(opened).toBe(true);
    expect(Math.abs(state.distance - PLATFORM_CENTRE_M)).toBeLessThanOrEqual(STOP_TOLERANCE_M);
    sim.dispose();
  });
});

describe("door / PSD interlock", () => {
  it("refuses doors while moving", () => {
    const state = makeState({ distance: 400, speed: 3, brake: 0 });
    const sim = createSimulation(state);
    expect(sim.openDoors()).toBe(false);
    expect(state.doors).toBe("closed");
    expect(state.message).toContain("interlocked");
    sim.dispose();
  });

  it("refuses doors when stopped but misaligned", () => {
    const state = makeState({ distance: 380, speed: 0, brake: 1 });
    const sim = createSimulation(state);
    sim.update(0.02, state);
    expect(state.doorsEnabled).toBe(false);
    expect(sim.openDoors()).toBe(false);
    expect(state.doors).toBe("closed");
    sim.dispose();
  });

  it("opens train doors before PSDs, inhibits traction, then releases after closing", () => {
    const state = makeState({ distance: 400, speed: 0, brake: 1 });
    const sim = createSimulation(state);
    sim.update(0.02, state);
    expect(state.doorsEnabled).toBe(true);

    expect(sim.openDoors()).toBe(true);
    step(sim, state, 0.4);
    // Train doors move first; PSD must still be (mostly) shut early on.
    expect(state.doorOpenFraction).toBeGreaterThan(0);
    expect(state.psdOpenFraction).toBeLessThan(state.doorOpenFraction);

    step(sim, state, 3);
    expect(state.doors).toBe("open");
    expect(state.psd).toBe("open");
    expect(state.doorInterlock).toBe(true);

    // Traction inhibited while open (manual, full throttle demand).
    state.throttle = 1;
    state.brake = 0;
    step(sim, state, 1);
    expect(state.speed).toBe(0);
    expect(state.throttle).toBe(0);

    expect(sim.closeDoors()).toBe(true);
    step(sim, state, 4);
    expect(state.doors).toBe("closed");
    expect(state.psd).toBe("closed");
    expect(state.doorOpenFraction).toBe(0);
    expect(state.psdOpenFraction).toBe(0);
    expect(state.doorInterlock).toBe(false);

    // Traction works again once closed.
    state.mode = "manual";
    state.throttle = 1;
    state.brake = 0;
    step(sim, state, 1);
    expect(state.speed).toBeGreaterThan(0);
    sim.dispose();
  });
});

describe("route bounds and physics limits", () => {
  it("keeps train centre within the drivable route at both ends", () => {
    expect(MIN_CENTRE_M).toBe(TRAIN.length / 2);
    expect(MAX_CENTRE_M).toBe(800 - TRAIN.length / 2);

    const low = makeState({ distance: 10, speed: 0, brake: 1 });
    const simLow = createSimulation(low);
    simLow.update(0.02, low);
    expect(low.distance).toBeGreaterThanOrEqual(MIN_CENTRE_M);
    simLow.dispose();

    const high = makeState({ distance: 718, speed: 30, throttle: 1, brake: 0 });
    const simHigh = createSimulation(high);
    step(simHigh, high, 2);
    expect(high.distance).toBeLessThanOrEqual(MAX_CENTRE_M);
    expect(high.distance).toBeGreaterThanOrEqual(MIN_CENTRE_M);
    simHigh.dispose();
  });

  it("never exceeds 120 km/h and accelerates at most at the rated 0.92 m/s² (manual)", () => {
    const state = makeState({ distance: 100, speed: 0, throttle: 1, brake: 0 });
    const sim = createSimulation(state);
    for (let i = 0; i < 3000; i++) {
      sim.update(0.02, state);
      expect(state.speed).toBeLessThanOrEqual(TRAIN.maxSpeed + 1e-9);
      expect(state.speed * 3.6).toBeLessThanOrEqual(120 + 1e-6);
      if (state.speed > 0 && state.distance < 300) {
        expect(state.acceleration).toBeLessThanOrEqual(TRAIN.acceleration + 1e-9);
      }
      expect(state.distance).toBeGreaterThanOrEqual(MIN_CENTRE_M);
      expect(state.distance).toBeLessThanOrEqual(MAX_CENTRE_M);
    }
    sim.dispose();
  });

  it("zone speed limits step down on approach to the platform", () => {
    expect(speedLimitKmhForDistance(80)).toBe(120);
    expect(speedLimitKmhForDistance(300)).toBe(80);
    expect(speedLimitKmhForDistance(350)).toBe(45);
    expect(speedLimitKmhForDistance(385)).toBe(25);
    expect(speedLimitKmhForDistance(400)).toBe(0);
  });
});

describe("contract / state invariants", () => {
  it("createInitialState matches the frozen contract defaults", () => {
    const state = createInitialState();
    expect(state.stationDistance).toBe(PLATFORM_CENTRE_M);
    expect(state.routeLength).toBe(800);
    expect(state.distance).toBeGreaterThanOrEqual(MIN_CENTRE_M);
    expect(state.distance).toBeLessThanOrEqual(MAX_CENTRE_M);
    expect(state.doors).toBe("closed");
    expect(state.doorOpenFraction).toBe(0);
    expect(["demo", "manual", "ato"]).toContain(state.mode);
    expect(["cab", "platform", "drone", "cinematic", "orbit"]).toContain(state.cameraMode);
  });

  it("derived fields stay consistent every frame across modes", () => {
    const state = makeState({ mode: "demo", distance: 80 });
    const sim = createSimulation(state);
    for (let i = 0; i < 600; i++) {
      sim.update(0.05, state);
      expect(state.speed).toBeGreaterThanOrEqual(0);
      expect(state.speed).toBeLessThanOrEqual(TRAIN.maxSpeed);
      expect(state.distance).toBeGreaterThanOrEqual(MIN_CENTRE_M);
      expect(state.distance).toBeLessThanOrEqual(MAX_CENTRE_M);
      expect(state.throttle).toBeGreaterThanOrEqual(0);
      expect(state.throttle).toBeLessThanOrEqual(1);
      expect(state.brake).toBeGreaterThanOrEqual(0);
      expect(state.brake).toBeLessThanOrEqual(1);
      expect(state.doorOpenFraction).toBeGreaterThanOrEqual(0);
      expect(state.doorOpenFraction).toBeLessThanOrEqual(1);
      expect(state.psdOpenFraction).toBeGreaterThanOrEqual(0);
      expect(state.psdOpenFraction).toBeLessThanOrEqual(1);
      expect(state.score).toBeGreaterThanOrEqual(0);
      expect(state.score).toBeLessThanOrEqual(100);
      expect(state.doorInterlock).toBe(
        state.doors !== "closed" || state.psd !== "closed" || state.doorOpenFraction > 0 || state.psdOpenFraction > 0
      );
      if (state.doorsEnabled) {
        expect(state.speed).toBeLessThan(0.08);
        expect(Math.abs(state.distance - state.stationDistance)).toBeLessThanOrEqual(STOP_TOLERANCE_M);
      }
      if (state.speed > 0.1) {
        expect(state.doors).toBe("closed");
        expect(state.psd).toBe("closed");
      }
      // hudVisible is owned externally (e.g. ?hud=0 in main.js); the sim must
      // not overwrite it. photoMode is separate and the UI hides HUD for either.
      expect(state.hudVisible).toBe(true);
      expect(["green", "yellow", "red"]).toContain(state.signal);
    }
    sim.dispose();
  });

  it("paused state freezes motion and elapsed time", () => {
    const state = makeState({ distance: 150, speed: 5, throttle: 1, brake: 0, paused: true });
    const sim = createSimulation(state);
    const elapsed = state.elapsed;
    step(sim, state, 1);
    expect(state.distance).toBe(150);
    expect(state.speed).toBe(5);
    expect(state.elapsed).toBe(elapsed);
    sim.dispose();
  });

  it("reset restores the start position and clears the stop", () => {
    const state = makeState({ distance: 400, speed: 0, brake: 1 });
    const sim = createSimulation(state);
    sim.update(0.02, state);
    sim.openDoors();
    step(sim, state, 2);
    sim.reset();
    expect(state.distance).toBe(MIN_CENTRE_M);
    expect(state.speed).toBe(0);
    expect(state.doors).toBe("closed");
    expect(state.psd).toBe("closed");
    expect(state.stopAccuracy).toBeNull();
    expect(state.score).toBe(100);
    expect(state.doorInterlock).toBe(false);
    sim.dispose();
  });

  it("preserves an externally-set hudVisible=false (main.js ?hud=0 deep link)", () => {
    const state = makeState({ hudVisible: false, distance: 400 });
    const sim = createSimulation(state);
    step(sim, state, 1);
    expect(state.hudVisible).toBe(false);
    sim.dispose();
  });

  it("ATO deep-link started at the platform dwells and opens doors in place", () => {
    const state = makeState({ mode: "ato", distance: 400 });
    const sim = createSimulation(state);
    let opened = false;
    for (let i = 0; i < 600 && !opened; i++) {
      sim.update(0.02, state);
      opened = state.doors === "open";
    }
    expect(opened).toBe(true);
    expect(state.distance).toBe(PLATFORM_CENTRE_M);
    sim.dispose();
  });

  it("camera cycling and digit-style setCamera stay within the contract set", () => {
    const state = makeState();
    const sim = createSimulation(state);
    const seen = new Set();
    for (let i = 0; i < 5; i++) seen.add(sim.cycleCamera());
    expect(seen.size).toBe(5);
    expect(sim.setCamera("cab")).toBe("cab");
    expect(sim.setCamera("not-a-camera")).toBe("cab");
    expect(sim.setMode("ato")).toBe("ato");
    expect(sim.setMode("bogus")).toBe("ato");
    sim.dispose();
  });
});
