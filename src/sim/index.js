import {
  PLATFORM_CENTRE_M,
  ROUTE_LENGTH_M,
  STOP_TOLERANCE_M,
  pushEvent
} from "../core/contracts.js";
import { CAMERA, TRAIN } from "../core/config.js";

const KEYS = new Set([
  "KeyW",
  "KeyS",
  "KeyA",
  "KeyD",
  "Space",
  "KeyC",
  "KeyR",
  "KeyP",
  "KeyH",
  "Digit1",
  "Digit2",
  "Digit3",
  "Digit4",
  "Digit5"
]);

const CAMERA_ORDER = ["cab", "platform", "drone", "cinematic", "orbit"];

/**
 * Lightweight showcase simulation. The sim agent should replace/expand this,
 * but keep the same exported API so main.js and UI keep working.
 *
 * @param {import("../core/contracts.js").SimState} state
 */
export function createSimulation(state) {
  let demoTimer = 0;
  let demoPhase = "run-in";
  let lastDoorState = state.doors;
  let disposed = false;

  const initial = {
    distance: state.distance,
    mode: state.mode,
    cameraMode: state.cameraMode,
    timeOfDay: state.timeOfDay,
    weather: state.weather,
    quality: state.quality
  };

  function say(message) {
    pushEvent(state, message);
  }

  function stopAtPlatform() {
    state.speed = 0;
    state.throttle = 0;
    state.brake = 1;
    state.stopAccuracy = state.distance - state.stationDistance;
    state.score = Math.max(0, Math.round(100 - Math.abs(state.stopAccuracy) * 40));
    say(
      Math.abs(state.stopAccuracy) <= STOP_TOLERANCE_M
        ? `Stopped at Balagtas · ${state.stopAccuracy.toFixed(2)} m`
        : `Stop missed by ${Math.abs(state.stopAccuracy).toFixed(2)} m`
    );
  }

  function openDoors() {
    if (state.speed > 0.08) {
      say("Doors interlocked while moving");
      return;
    }
    if (Math.abs(state.distance - state.stationDistance) > STOP_TOLERANCE_M) {
      say("Align with the platform before opening doors");
      return;
    }
    if (state.doors === "closed" || state.doors === "closing") {
      state.doors = "opening";
      state.psd = "opening";
      say("Doors releasing · PSD interlock active");
    }
  }

  function closeDoors() {
    if (state.doors === "open" || state.doors === "opening") {
      state.doors = "closing";
      state.psd = "closing";
      say("Doors closing");
    }
  }

  function toggleDoors() {
    if (state.doors === "closed" || state.doors === "closing") openDoors();
    else closeDoors();
  }

  function cycleCamera() {
    const index = CAMERA_ORDER.indexOf(state.cameraMode);
    state.cameraMode = CAMERA_ORDER[(index + 1) % CAMERA_ORDER.length];
  }

  function reset() {
    state.distance = 80;
    state.speed = 0;
    state.throttle = 0;
    state.brake = 1;
    state.doors = "closed";
    state.psd = "closed";
    state.doorOpenFraction = 0;
    state.psdOpenFraction = 0;
    state.doorsEnabled = false;
    state.doorInterlock = false;
    state.atPlatform = false;
    state.stopAccuracy = null;
    state.score = 100;
    state.message = "EM1001 ready at Malanday";
    state.eventLog = [];
    demoTimer = 0;
    demoPhase = "run-in";
    lastDoorState = "closed";
  }

  function setMode(mode) {
    state.mode = mode;
    demoTimer = 0;
    if (mode === "manual") {
      state.throttle = 0;
      state.brake = 1;
      say("Manual driving · W/S throttle, Space brake, D doors");
    } else if (mode === "ato") {
      say("ATO · automatic run to Balagtas");
    } else {
      say("Demo · automatic arrival and departure");
    }
  }

  function setCamera(mode) {
    state.cameraMode = mode;
  }

  function onKeyDown(event) {
    if (event.repeat) return;
    const tag = event.target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (!KEYS.has(event.code)) return;
    event.preventDefault();

    if (event.code === "KeyC") cycleCamera();
    else if (event.code === "KeyD") toggleDoors();
    else if (event.code === "KeyR") reset();
    else if (event.code === "KeyP") state.paused = !state.paused;
    else if (event.code === "KeyH") {
      state.horn = true;
      say("Horn");
      window.setTimeout(() => {
        state.horn = false;
      }, 500);
    } else if (event.code === "Digit1") state.cameraMode = "cab";
    else if (event.code === "Digit2") state.cameraMode = "platform";
    else if (event.code === "Digit3") state.cameraMode = "drone";
    else if (event.code === "Digit4") state.cameraMode = "cinematic";
    else if (event.code === "Digit5") state.cameraMode = "orbit";
    else if (event.code === "KeyW" || event.code === "ArrowUp") {
      state.mode = "manual";
      state.throttle = Math.min(1, state.throttle + 0.2);
      state.brake = Math.max(0, state.brake - 0.2);
    } else if (event.code === "KeyS" || event.code === "ArrowDown") {
      state.mode = "manual";
      state.brake = Math.min(1, state.brake + 0.2);
      state.throttle = Math.max(0, state.throttle - 0.2);
    } else if (event.code === "Space") {
      state.mode = "manual";
      state.throttle = 0;
      state.brake = 1;
      say("Emergency brake");
    }
  }

  function onKeyUp(event) {
    if (event.code === "Space") {
      // Keep the emergency brake applied until the driver takes power again.
    }
  }

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);

  /**
   * @param {number} dt
   * @param {import("../core/contracts.js").SimState} current
   */
  function update(dt, current) {
    if (disposed) return;
    current.delta = dt;
    if (!current.paused) current.elapsed += dt;

    if (current.paused) {
      updateDoorFractions(dt, current);
      return;
    }

    if (current.mode === "demo") updateDemo(dt, current);
    else if (current.mode === "ato") updateAto(dt, current);
    else updateManual(dt, current);

    integrate(dt, current);
    updateStationLogic(current);
    updateDoorFractions(dt, current);
    updateLights(current);
  }

  function updateManual(dt, current) {
    const service = current.brake * TRAIN.serviceBrake;
    if (current.doorInterlock) {
      current.acceleration = Math.min(0, current.acceleration);
      return;
    }
    const traction = current.throttle * TRAIN.acceleration;
    current.acceleration = traction - service;
    if (current.speed <= 0.02 && current.brake > 0) {
      current.acceleration = 0;
    }
  }

  function updateAto(dt, current) {
    current.mode = "ato";
    const target = current.stationDistance;
    const distanceToStop = target - current.distance;
    if (distanceToStop <= 0.2 && Math.abs(current.speed) < 0.15) {
      stopAtPlatform();
      if (current.doors === "closed") {
        window.setTimeout(() => openDoors(), 900);
      }
      return;
    }
    const desired = Math.min(
      TRAIN.maxSpeed,
      Math.sqrt(Math.max(0, 2 * TRAIN.serviceBrake * Math.max(0, distanceToStop - 0.25)))
    );
    const error = desired - current.speed;
    current.throttle = Math.max(0, Math.min(1, error * 0.28));
    current.brake = Math.max(0, Math.min(1, -error * 0.2));
    current.acceleration = current.throttle * TRAIN.acceleration - current.brake * TRAIN.serviceBrake;
  }

  function updateDemo(dt, current) {
    demoTimer += dt;
    if (demoPhase === "run-in") {
      const distanceToStop = current.stationDistance - current.distance;
      const desired = Math.min(16.6, Math.sqrt(Math.max(0, 2 * 1.0 * Math.max(0, distanceToStop - 0.6))));
      const error = desired - current.speed;
      current.throttle = Math.max(0, Math.min(1, error * 0.25));
      current.brake = Math.max(0, Math.min(1, -error * 0.24));
      current.acceleration = current.throttle * TRAIN.acceleration - current.brake * TRAIN.serviceBrake;
      if (distanceToStop <= 0.35 && current.speed < 0.25) {
        stopAtPlatform();
        demoPhase = "dwell";
        demoTimer = 0;
      }
    } else if (demoPhase === "dwell") {
      current.throttle = 0;
      current.brake = 1;
      current.speed = 0;
      if (demoTimer > 1.4 && current.doors === "closed") openDoors();
      if (demoTimer > 8.5) {
        closeDoors();
        demoPhase = "depart";
        demoTimer = 0;
      }
    } else if (demoPhase === "depart") {
      if (current.psd === "closed" && current.doors === "closed") {
        current.throttle = 0.55;
        current.brake = 0;
        current.acceleration = 0.5;
      } else {
        current.throttle = 0;
        current.brake = 1;
      }
      if (current.distance > 690) {
        current.throttle = 0;
        current.brake = 1;
        if (current.speed < 0.2) {
          demoPhase = "reset";
          demoTimer = 0;
        }
      }
    } else if (demoPhase === "reset") {
      current.speed = 0;
      if (demoTimer > 3.5) reset();
    }
  }

  function integrate(dt, current) {
    const max = TRAIN.maxSpeed;
    current.speed += current.acceleration * dt;
    if (current.speed < 0) current.speed = 0;
    if (current.speed > max) {
      current.speed = max;
      current.acceleration = 0;
    }
    current.distance += current.speed * dt;
    if (current.distance < 0) {
      current.distance = 0;
      current.speed = 0;
    }
    if (current.distance > ROUTE_LENGTH_M) {
      current.distance = ROUTE_LENGTH_M;
      current.speed = 0;
    }
    if (current.speed < 0.03 && current.brake > 0.5) {
      current.speed = 0;
    }
  }

  function updateStationLogic(current) {
    const delta = current.distance - PLATFORM_CENTRE_M;
    current.atPlatform = Math.abs(delta) <= STOP_TOLERANCE_M;
    current.doorsEnabled = current.atPlatform && current.speed < 0.08;
    current.doorInterlock = current.doors !== "closed" || current.psd !== "closed";

    if (current.stopAccuracy === null && current.speed < 0.05 && current.atPlatform) {
      current.stopAccuracy = delta;
      current.score = Math.max(0, Math.round(100 - Math.abs(delta) * 40));
    }
    if (!current.atPlatform && current.speed > 0.2) {
      current.stopAccuracy = null;
    }
  }

  function updateDoorFractions(dt, current) {
    if (current.doors === "opening") {
      current.doorOpenFraction = Math.min(1, current.doorOpenFraction + dt * 0.9);
      if (current.doorOpenFraction >= 1) current.doors = "open";
    } else if (current.doors === "closing") {
      current.doorOpenFraction = Math.max(0, current.doorOpenFraction - dt * 0.9);
      if (current.doorOpenFraction <= 0) current.doors = "closed";
    }

    const psdTarget = current.doors === "open" || current.doors === "opening" ? 1 : 0;
    const psdSpeed = current.doors === "closing" ? 0.75 : 0.9;
    if (current.psdOpenFraction < psdTarget) {
      current.psdOpenFraction = Math.min(psdTarget, current.psdOpenFraction + dt * psdSpeed);
      current.psd = current.psdOpenFraction >= 1 ? "open" : "opening";
    } else if (current.psdOpenFraction > psdTarget) {
      current.psdOpenFraction = Math.max(psdTarget, current.psdOpenFraction - dt * psdSpeed);
      current.psd = current.psdOpenFraction <= 0 ? "closed" : "closing";
    }

    if (lastDoorState !== current.doors) {
      lastDoorState = current.doors;
    }
    current.doorInterlock = current.doors !== "closed" || current.psd !== "closed";
  }

  function updateLights(current) {
    current.headlights = current.timeOfDay === "night" || current.weather === "rain" || current.headlights;
    current.speedLimitKmh = 120;
    current.signal = current.distance < 360 ? "green" : current.distance < 410 ? "yellow" : "green";
  }

  function dispose() {
    disposed = true;
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
  }

  return {
    update,
    reset,
    setMode,
    setCamera,
    openDoors,
    closeDoors,
    toggleDoors,
    cycleCamera,
    dispose,
    initial
  };
}
