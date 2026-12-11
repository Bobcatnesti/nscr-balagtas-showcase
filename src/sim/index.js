import {
  PLATFORM_CENTRE_M,
  ROUTE_LENGTH_M,
  STOP_TOLERANCE_M,
  pushEvent
} from "../core/contracts.js";
import { TRAIN } from "../core/config.js";

/**
 * Driving simulation for the unofficial NSCR Balagtas showcase.
 *
 * Modes:
 *  - manual: W/S (or arrows) notch throttle/brake, Space emergency brake.
 *  - ato:    automatic precision run to Balagtas, dwell with doors/PSD,
 *            then a departure to the showcase end where it holds.
 *  - demo:   showcase loop — arrive, dwell, depart, hold, reset to start.
 *
 * Signalling here is ETCS-inspired only (speed supervision zones, a
 * movement-authority string and a simple signal aspect). It is NOT a
 * certified ETCS/ATO system and must not be presented as one.
 *
 * Optional state fields written by this module (not yet in contracts.js —
 * suggested additions, all backward compatible):
 *  - emergencyBrake  {boolean}
 *  - overspeed       {boolean}
 *  - movementAuthority {string}
 *  - targetSpeedKmh  {number}
 *  - controlPhase    {string}
 */

export const MIN_CENTRE_M = TRAIN.length / 2; // tail stays on route
export const MAX_CENTRE_M = ROUTE_LENGTH_M - TRAIN.length / 2; // nose stays on route
const ATO_DEPART_TARGET_M = 700;
const DEMO_DEPART_TARGET_M = 690;
const DEMO_HOLD_S = 3.5;

const CAMERA_ORDER = ["cab", "platform", "drone", "cinematic", "orbit"];
const DRIVE_MODES = new Set(["manual", "ato", "demo"]);
const CAMERA_MODES = new Set(CAMERA_ORDER);

const KEYS = new Set([
  "KeyW", "KeyS", "KeyA", "KeyD", "Space",
  "KeyC", "KeyR", "KeyP", "KeyH",
  "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
  "Digit1", "Digit2", "Digit3", "Digit4", "Digit5",
  "Numpad1", "Numpad2", "Numpad3", "Numpad4", "Numpad5"
]);

const DIGIT_CAMERAS = {
  Digit1: "cab", Digit2: "platform", Digit3: "drone", Digit4: "cinematic", Digit5: "orbit",
  Numpad1: "cab", Numpad2: "platform", Numpad3: "drone", Numpad4: "cinematic", Numpad5: "orbit"
};

export function clamp(value, lo, hi) {
  return Math.min(hi, Math.max(lo, value));
}

/** 0 m -> 100, 0.5 m (tolerance edge) -> 92, 2 m -> 68, ~6.25 m -> 0. */
export function scoreForStopAccuracy(accuracyM) {
  if (accuracyM === null || accuracyM === undefined || !Number.isFinite(accuracyM)) return 100;
  return clamp(Math.round(100 - Math.abs(accuracyM) * 16), 0, 100);
}

export function isWithinStopTolerance(accuracyM, toleranceM = STOP_TOLERANCE_M) {
  return accuracyM !== null && accuracyM !== undefined && Math.abs(accuracyM) <= toleranceM;
}

/**
 * ETCS-inspired zone limit (km/h) for a centre position, ignoring the
 * door interlock (callers force 0 while doors are not closed).
 */
export function speedLimitKmhForDistance(distance, stationDistance = PLATFORM_CENTRE_M) {
  if (distance <= stationDistance) {
    const remaining = stationDistance - distance;
    if (remaining <= 2) return 0;
    if (remaining < 30) return 25;
    if (remaining < 80) return 45;
    if (remaining < 180) return 80;
    return 120;
  }
  const remainingToEnd = MAX_CENTRE_M - distance;
  if (remainingToEnd <= 2) return 0;
  if (remainingToEnd < 30) return 25;
  if (remainingToEnd < 80) return 45;
  if (remainingToEnd < 180) return 80;
  return 120;
}

/**
 * @param {import("../core/contracts.js").SimState} state
 */
export function createSimulation(state) {
  const win = typeof window !== "undefined" ? window : null;
  let current = state;

  // --- internal machine state (not on the shared state object) ---
  let disposed = false;
  let atoPhase = "approach";
  let demoPhase = "run-in";
  let phaseTimer = 0;
  let doorIntentOpen = state.doors === "open" || state.doors === "opening";
  let wasMoving = false;
  let stopRecorded = false;
  let lastOverspeedWarnAt = -Infinity;
  let demoDwellDoorAttempted = false;
  let hornTimer = null;
  let prevGamepadDoor = false;
  const keysHeld = new Set();

  const initial = {
    distance: state.distance,
    mode: state.mode,
    cameraMode: state.cameraMode,
    timeOfDay: state.timeOfDay,
    weather: state.weather,
    quality: state.quality
  };

  // Optional fields (see header). Initialise without clobbering values
  // another module may have supplied.
  if (current.emergencyBrake === undefined) current.emergencyBrake = false;
  if (current.overspeed === undefined) current.overspeed = false;
  if (current.movementAuthority === undefined) current.movementAuthority = "";
  if (current.targetSpeedKmh === undefined) current.targetSpeedKmh = 120;
  if (current.controlPhase === undefined) current.controlPhase = "";

  function say(message) {
    pushEvent(current, message);
  }

  function setAtoPhase(phase) {
    if (atoPhase !== phase) {
      atoPhase = phase;
      phaseTimer = 0;
    }
  }

  function setDemoPhase(phase) {
    if (demoPhase !== phase) {
      demoPhase = phase;
      phaseTimer = 0;
      if (phase === "dwell") demoDwellDoorAttempted = false;
    }
  }

  function phaseForPosition(mode) {
    if (current.distance < current.stationDistance - 2) return mode === "demo" ? "run-in" : "approach";
    if (Math.abs(current.distance - current.stationDistance) <= 2) return mode === "demo" ? "dwell" : "dwell-wait";
    return "depart";
  }

  // ---------------------------------------------------------------- doors
  function recomputeAlignment() {
    const delta = Math.abs(current.distance - current.stationDistance);
    current.atPlatform = delta <= STOP_TOLERANCE_M;
    current.doorsEnabled = current.atPlatform && current.speed < 0.08;
    current.doorInterlock =
      current.doors !== "closed" || current.psd !== "closed" ||
      current.doorOpenFraction > 0 || current.psdOpenFraction > 0;
  }

  function openDoors() {
    if (current.speed > 0.08) {
      say("Doors interlocked while moving");
      return false;
    }
    if (Math.abs(current.distance - current.stationDistance) > STOP_TOLERANCE_M) {
      say("Align with the platform before opening doors");
      return false;
    }
    if (doorIntentOpen) return true;
    doorIntentOpen = true;
    if (current.doorOpenFraction < 1) current.doors = "opening";
    current.doorInterlock = true;
    say("Doors releasing · PSD follows");
    return true;
  }

  function closeDoors() {
    if (!doorIntentOpen && current.doors === "closed" && current.psd === "closed") return false;
    doorIntentOpen = false;
    if (current.psdOpenFraction > 0) current.psd = "closing";
    else if (current.doorOpenFraction > 0) current.doors = "closing";
    current.doorInterlock = true;
    say("Doors closing · traction held");
    return true;
  }

  function toggleDoors() {
    return doorIntentOpen || current.doors === "open" || current.doors === "opening"
      ? closeDoors()
      : openDoors();
  }

  function updateDoorFractions(dt) {
    // Opening: train doors first, PSD only once train doors are (nearly) open.
    // Closing: PSD first, then train doors. Traction inhibited throughout.
    if (doorIntentOpen) {
      if (current.doorOpenFraction < 1) {
        current.doorOpenFraction = Math.min(1, current.doorOpenFraction + dt / 1.1);
        current.doors = current.doorOpenFraction >= 1 ? "open" : "opening";
      } else {
        current.doors = "open";
        if (current.psdOpenFraction < 1) {
          current.psdOpenFraction = Math.min(1, current.psdOpenFraction + dt / 0.9);
          current.psd = current.psdOpenFraction >= 1 ? "open" : "opening";
        }
      }
    } else if (current.psdOpenFraction > 0) {
      current.psdOpenFraction = Math.max(0, current.psdOpenFraction - dt / 0.9);
      current.psd = current.psdOpenFraction <= 0 ? "closed" : "closing";
    } else {
      current.psd = "closed";
      if (current.doorOpenFraction > 0) {
        current.doorOpenFraction = Math.max(0, current.doorOpenFraction - dt / 1.1);
        current.doors = current.doorOpenFraction <= 0 ? "closed" : "closing";
      } else {
        current.doors = "closed";
      }
    }
    current.doorInterlock =
      current.doors !== "closed" || current.psd !== "closed" ||
      current.doorOpenFraction > 0 || current.psdOpenFraction > 0;
  }

  // ---------------------------------------------------------------- stops
  function recordStop() {
    const accuracy = current.distance - current.stationDistance;
    current.stopAccuracy = accuracy;
    current.score = scoreForStopAccuracy(accuracy);
    stopRecorded = true;
    wasMoving = false;
    say(
      isWithinStopTolerance(accuracy)
        ? `Stopped at Balagtas · ${accuracy >= 0 ? "+" : "−"}${Math.abs(accuracy).toFixed(2)} m · score ${current.score}`
        : `Stop accuracy ${accuracy >= 0 ? "+" : "−"}${Math.abs(accuracy).toFixed(2)} m · doors not aligned`
    );
  }

  function stopAtPlatform({ snap = false } = {}) {
    if (snap && isWithinStopTolerance(current.distance - current.stationDistance)) {
      current.distance = current.stationDistance;
    }
    current.speed = 0;
    current.throttle = 0;
    current.brake = 1;
    current.acceleration = 0;
    if (!stopRecorded) recordStop();
  }

  // ---------------------------------------------------------------- limits
  function computeLimits() {
    const kmh = current.speed * 3.6;
    let limit;
    if (current.doorInterlock) {
      limit = 0;
    } else {
      limit = Math.min(120, speedLimitKmhForDistance(current.distance, current.stationDistance));
    }
    current.speedLimitKmh = limit;
    current.targetSpeedKmh = limit;
    current.overspeed = current.speed > 0.05 && kmh > limit + 5;

    const toStation = current.stationDistance - current.distance;
    const toEnd = MAX_CENTRE_M - current.distance;
    if (current.doorInterlock) {
      current.signal = "red";
      current.movementAuthority = "Balagtas · held by door interlock";
    } else if (limit === 0) {
      current.signal = "red";
      current.movementAuthority =
        current.distance <= current.stationDistance
          ? `Balagtas stop point · hold`
          : "Showcase limit · hold";
    } else if (current.overspeed || (toStation > 2 && toStation < 150) || (current.distance >= current.stationDistance && toEnd < 150)) {
      current.signal = "yellow";
      current.movementAuthority =
        current.distance < current.stationDistance
          ? `Balagtas stop · ${Math.round(toStation)} m`
          : `Route ahead · end ${Math.round(toEnd)} m`;
    } else {
      current.signal = "green";
      current.movementAuthority =
        current.distance < current.stationDistance
          ? `Balagtas stop · ${Math.round(toStation)} m`
          : `Route ahead · end ${Math.round(toEnd)} m`;
    }
    current.controlPhase = current.mode === "demo" ? `demo:${demoPhase}` : current.mode === "ato" ? `ato:${atoPhase}` : "manual";
  }

  function applyEtcsSupervision() {
    if (!current.overspeed || current.doorInterlock) return;
    const excess = current.speed * 3.6 - current.speedLimitKmh;
    current.throttle = 0;
    current.emergencyBrake = excess > 15;
    current.brake = excess > 15 ? 1 : Math.max(current.brake, 0.75);
    current.acceleration =
      -current.brake * (current.emergencyBrake ? TRAIN.emergencyBrake : TRAIN.serviceBrake);
    if (current.elapsed - lastOverspeedWarnAt > 4) {
      lastOverspeedWarnAt = current.elapsed;
      say(`ETCS-style overspeed · limit ${Math.round(current.speedLimitKmh)} km/h`);
    }
  }

  // ---------------------------------------------------------------- camera / mode
  function cycleCamera() {
    const index = CAMERA_ORDER.indexOf(current.cameraMode);
    current.cameraMode = CAMERA_ORDER[(index + 1) % CAMERA_ORDER.length];
    return current.cameraMode;
  }

  function setCamera(mode) {
    if (CAMERA_MODES.has(mode)) current.cameraMode = mode;
    return current.cameraMode;
  }

  function setMode(mode) {
    if (!DRIVE_MODES.has(mode)) return current.mode;
    current.mode = mode;
    phaseTimer = 0;
    keysHeld.clear();
    current.emergencyBrake = false;
    if (mode === "demo") {
      demoPhase = phaseForPosition("demo");
      say("Demo · automatic arrival and departure");
    } else if (mode === "ato") {
      atoPhase = phaseForPosition("ato");
      say("ATO · automatic run to Balagtas");
    } else {
      current.throttle = 0;
      current.brake = Math.max(current.brake, 0.6);
      say("Manual driving · W/S throttle, Space brake, D doors");
    }
    return current.mode;
  }

  function reset() {
    current.distance = MIN_CENTRE_M;
    current.speed = 0;
    current.throttle = 0;
    current.brake = 1;
    current.acceleration = 0;
    current.emergencyBrake = false;
    current.overspeed = false;
    current.doors = "closed";
    current.psd = "closed";
    current.doorOpenFraction = 0;
    current.psdOpenFraction = 0;
    doorIntentOpen = false;
    current.doorsEnabled = false;
    current.doorInterlock = false;
    current.atPlatform = false;
    current.stopAccuracy = null;
    current.score = 100;
    current.horn = false;
    if (hornTimer !== null) {
      clearTimeout(hornTimer);
      hornTimer = null;
    }
    keysHeld.clear();
    wasMoving = false;
    stopRecorded = false;
    demoPhase = "run-in";
    atoPhase = "approach";
    phaseTimer = 0;
    current.eventLog = [];
    say("EM1001 ready at Malanday");
  }

  function hornBlast(durationMs = 550) {
    current.horn = true;
    if (hornTimer !== null) clearTimeout(hornTimer);
    hornTimer = setTimeout(() => {
      current.horn = false;
      hornTimer = null;
    }, durationMs);
    hornTimer?.unref?.();
  }

  // ---------------------------------------------------------------- keyboard
  function isTextInputTarget(event) {
    const target = event?.target;
    if (!target) return false;
    const tag = target.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable === true;
  }

  function notchUp(step = 0.2) {
    current.mode = "manual";
    current.emergencyBrake = false;
    current.throttle = clamp(current.throttle + step, 0, 1);
    current.brake = clamp(current.brake - step, 0, 1);
  }

  function notchDown(step = 0.2) {
    current.mode = "manual";
    current.throttle = clamp(current.throttle - step, 0, 1);
    current.brake = clamp(current.brake + step, 0, 1);
  }

  function onKeyDown(event) {
    if (isTextInputTarget(event)) return;
    if (event.code === "Space" || event.code === "KeyW" || event.code === "KeyS" ||
        event.code === "ArrowUp" || event.code === "ArrowDown") {
      keysHeld.add(event.code);
    }
    if (event.repeat) return;
    if (!KEYS.has(event.code)) return;
    event.preventDefault?.();

    switch (event.code) {
      case "KeyC": cycleCamera(); break;
      case "KeyD": toggleDoors(); break;
      case "KeyR": reset(); break;
      case "KeyP": current.paused = !current.paused; break;
      case "KeyH": hornBlast(); say("Horn"); break;
      case "KeyW":
      case "ArrowUp": notchUp(); break;
      case "KeyS":
      case "ArrowDown":
      case "ArrowLeft": notchDown(); break;
      case "Space":
        current.mode = "manual";
        current.throttle = 0;
        current.brake = 1;
        current.emergencyBrake = true;
        say("Emergency brake");
        break;
      default:
        if (DIGIT_CAMERAS[event.code]) setCamera(DIGIT_CAMERAS[event.code]);
        break;
    }
  }

  function onKeyUp(event) {
    keysHeld.delete(event.code);
    if (event.code === "Space" && !isTextInputTarget(event)) {
      event.preventDefault?.();
      // Brake stays applied as a service/holding brake until power is taken.
      current.emergencyBrake = false;
      current.brake = Math.max(current.brake, 1);
    }
  }

  win?.addEventListener("keydown", onKeyDown);
  win?.addEventListener("keyup", onKeyUp);

  // ---------------------------------------------------------------- gamepad (optional)
  function pollGamepad(dt) {
    let pads = null;
    try {
      pads = globalThis.navigator?.getGamepads?.();
    } catch {
      return;
    }
    if (!pads) return;
    const pad = [...pads].find((p) => p && p.connected);
    if (!pad) return;
    const axisY = pad.axes?.[1] ?? 0;
    const throttleBtn = pad.buttons?.[7]?.value ?? 0;
    const brakeBtn = Math.max(pad.buttons?.[6]?.value ?? 0, pad.buttons?.[0]?.value ?? 0);
    const doorBtn = pad.buttons?.[1]?.pressed === true;

    const active = Math.abs(axisY) > 0.18 || throttleBtn > 0.05 || brakeBtn > 0.05 || doorBtn;
    if (!active) {
      prevGamepadDoor = doorBtn;
      return;
    }
    if (current.mode !== "manual") current.mode = "manual";
    if (axisY < -0.18) notchUp(dt * 0.9);
    else if (axisY > 0.18) notchDown(dt * 1.4);
    if (throttleBtn > 0.05) {
      current.throttle = clamp(Math.max(current.throttle, throttleBtn), 0, 1);
      current.brake = clamp(current.brake - dt * 2, 0, 1);
      current.emergencyBrake = false;
    }
    if (brakeBtn > 0.05) {
      current.brake = clamp(Math.max(current.brake, brakeBtn), 0, 1);
      current.throttle = clamp(current.throttle - dt * 2, 0, 1);
    }
    if (doorBtn && !prevGamepadDoor) toggleDoors();
    prevGamepadDoor = doorBtn;
  }

  // ---------------------------------------------------------------- controllers
  function applyHeldKeys(dt) {
    if (keysHeld.has("KeyW") || keysHeld.has("ArrowUp")) notchUp(dt * 0.7);
    if (keysHeld.has("KeyS") || keysHeld.has("ArrowDown") || keysHeld.has("ArrowLeft")) notchDown(dt * 1.4);
  }

  function updateManual(dt) {
    applyHeldKeys(dt);
    pollGamepad(dt);
    if (current.doorInterlock || doorIntentOpen) {
      current.throttle = 0;
      current.brake = 1;
      current.acceleration = current.speed > 0.02 ? -TRAIN.serviceBrake : 0;
      return;
    }
    const brakeDecel = current.emergencyBrake ? TRAIN.emergencyBrake : TRAIN.serviceBrake;
    current.acceleration = current.throttle * TRAIN.acceleration - current.brake * brakeDecel;
    if (current.speed <= 0.02 && current.brake > 0 && current.throttle <= current.brake) {
      current.acceleration = 0;
    }
  }

  function followSpeed(desired, feedforwardAccel = 0) {
    // P on speed error + feedforward along the braking curve. The
    // feedforward term matters: a pure P loop lags the curve by a
    // constant speed error and overshoots the stop point.
    const wanted = clamp((desired - current.speed) * 0.75 + feedforwardAccel, -1.0, TRAIN.acceleration * 0.85);
    if (wanted >= 0.02) {
      current.throttle = clamp(wanted / TRAIN.acceleration, 0, 0.85);
      current.brake = 0;
      current.emergencyBrake = false;
    } else if (wanted <= -0.02) {
      current.throttle = 0;
      current.brake = clamp(-wanted / TRAIN.serviceBrake, 0, 0.85);
    } else {
      current.throttle = 0;
      current.brake = current.speed < 0.15 ? 1 : 0;
    }
    current.acceleration =
      current.throttle * TRAIN.acceleration - current.brake * TRAIN.serviceBrake;
  }

  function curveCommand(distanceToTarget, decel, capMps) {
    const curve = Math.sqrt(Math.max(0, 2 * decel * Math.max(0, distanceToTarget - 0.15)));
    const limitMps = !current.doorInterlock && current.speedLimitKmh > 0
      ? current.speedLimitKmh / 3.6
      : Infinity;
    const cap = Math.min(capMps, limitMps);
    return {
      desired: Math.min(cap, curve),
      feedforward: curve <= cap ? -decel : 0
    };
  }

  function heldStopped() {
    current.throttle = 0;
    current.brake = 1;
    current.acceleration = 0;
    current.speed = 0;
    current.emergencyBrake = false;
  }

  function updateAto(dt) {
    phaseTimer += dt;
    const station = current.stationDistance;

    if (atoPhase === "approach") {
      const toStop = station - current.distance;
      if (toStop < -STOP_TOLERANCE_M && current.speed < 0.1) {
        heldStopped();
        setAtoPhase("missed");
        say(`ATO overshot Balagtas by ${Math.abs(toStop).toFixed(2)} m · reset (R) or take manual`);
        return;
      }
      if (toStop <= 0.45 && current.speed <= 0.45) {
        stopAtPlatform({ snap: true });
        setAtoPhase("dwell-wait");
        return;
      }
      if (current.doorInterlock) {
        heldStopped();
        return;
      }
      const { desired, feedforward } = curveCommand(toStop, 0.65, TRAIN.maxSpeed);
      current.targetSpeedKmh = desired * 3.6;
      followSpeed(desired, feedforward);
    } else if (atoPhase === "dwell-wait") {
      heldStopped();
      if (phaseTimer > 0.9) {
        openDoors();
        setAtoPhase("dwell");
      }
    } else if (atoPhase === "dwell") {
      heldStopped();
      if (phaseTimer > 7.5) {
        closeDoors();
        setAtoPhase("closing");
      }
    } else if (atoPhase === "closing") {
      heldStopped();
      if (current.doors === "closed" && current.psd === "closed") {
        setAtoPhase("depart");
        say("ATO departing Balagtas");
      }
    } else if (atoPhase === "depart") {
      if (current.doorInterlock) {
        heldStopped();
        return;
      }
      const toTarget = ATO_DEPART_TARGET_M - current.distance;
      if (toTarget <= 0.5 && current.speed <= 0.5) {
        heldStopped();
        if (isWithinStopTolerance(toTarget, 1)) current.distance = ATO_DEPART_TARGET_M;
        setAtoPhase("hold");
        say("ATO holding at showcase route end · press R to restart");
        return;
      }
      const { desired, feedforward } = curveCommand(Math.max(0, toTarget), 0.65, 22);
      current.targetSpeedKmh = desired * 3.6;
      followSpeed(desired, feedforward);
    } else {
      // missed / hold
      heldStopped();
    }
  }

  function updateDemo(dt) {
    phaseTimer += dt;
    const station = current.stationDistance;

    if (demoPhase === "run-in") {
      const toStop = station - current.distance;
      if (toStop <= 0.45 && current.speed <= 0.5) {
        stopAtPlatform({ snap: true });
        setDemoPhase("dwell");
        return;
      }
      if (current.doorInterlock) {
        heldStopped();
        return;
      }
      const { desired, feedforward } = curveCommand(toStop, 0.85, 16.6);
      current.targetSpeedKmh = desired * 3.6;
      followSpeed(desired, feedforward);
    } else if (demoPhase === "dwell") {
      heldStopped();
      if (phaseTimer > 1.2 && !doorIntentOpen && !demoDwellDoorAttempted) {
        demoDwellDoorAttempted = true;
        openDoors();
      }
      if (phaseTimer > 8.5) {
        closeDoors();
        setDemoPhase("depart");
      }
    } else if (demoPhase === "depart") {
      if (current.doorInterlock) {
        heldStopped();
        return;
      }
      const toTarget = DEMO_DEPART_TARGET_M - current.distance;
      if (toTarget <= 0.5 && current.speed <= 0.5) {
        heldStopped();
        setDemoPhase("hold-end");
        return;
      }
      const { desired, feedforward } = curveCommand(Math.max(0, toTarget), 0.8, 18);
      current.targetSpeedKmh = desired * 3.6;
      followSpeed(desired, feedforward);
    } else if (demoPhase === "hold-end") {
      heldStopped();
      if (phaseTimer > DEMO_HOLD_S) {
        reset();
        say("Demo loop restarting");
      }
    }
  }

  // ---------------------------------------------------------------- integration
  function integrate(dt) {
    current.speed += current.acceleration * dt;
    if (current.speed < 0) current.speed = 0;
    if (current.speed > TRAIN.maxSpeed) {
      current.speed = TRAIN.maxSpeed;
      if (current.acceleration > 0) current.acceleration = 0;
    }
    // No reverse gear; a held brake at standstill stays at standstill.
    if (current.speed < 0.03 && current.brake >= 0.5) current.speed = 0;

    current.distance += current.speed * dt;
    if (current.distance < MIN_CENTRE_M) {
      current.distance = MIN_CENTRE_M;
      current.speed = 0;
    }
    if (current.distance > MAX_CENTRE_M) {
      current.distance = MAX_CENTRE_M;
      current.speed = 0;
    }
    current.throttle = clamp(current.throttle, 0, 1);
    current.brake = clamp(current.brake, 0, 1);
  }

  function updateStationLogic() {
    recomputeAlignment();
    const delta = current.distance - current.stationDistance;

    if (current.speed > 0.25) {
      wasMoving = true;
      if (Math.abs(delta) > 5 && stopRecorded) {
        stopRecorded = false;
        current.stopAccuracy = null;
      }
    }

    const cameToStop = wasMoving && current.speed <= 0.05;
    if (cameToStop && !stopRecorded && Math.abs(delta) <= 20) {
      recordStop();
    }
    if (current.speed <= 0.05) wasMoving = false;
  }

  function updateEnvironment() {
    current.headlights =
      current.timeOfDay === "night" || current.timeOfDay === "golden" || current.weather === "rain";
    // hudVisible is intentionally NOT touched here: main.js may set it from
    // the ?hud=0 deep-link param, and photoMode is a separate flag that the
    // UI combines with hudVisible when deciding to hide the HUD.
  }

  /**
   * @param {number} dt
   * @param {import("../core/contracts.js").SimState} nextState
   */
  function update(dt, nextState) {
    if (disposed) return;
    if (nextState) current = nextState;
    if (current.emergencyBrake === undefined) current.emergencyBrake = false;
    if (current.overspeed === undefined) current.overspeed = false;
    if (current.movementAuthority === undefined) current.movementAuthority = "";
    if (current.targetSpeedKmh === undefined) current.targetSpeedKmh = 120;
    if (current.controlPhase === undefined) current.controlPhase = "";
    const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
    current.delta = step;

    if (current.paused) {
      computeLimits();
      return;
    }
    current.elapsed += step;

    if (current.mode === "demo") updateDemo(step);
    else if (current.mode === "ato") updateAto(step);
    else updateManual(step);

    recomputeAlignment();
    computeLimits();
    applyEtcsSupervision();
    integrate(step);
    updateStationLogic();
    updateDoorFractions(step);
    recomputeAlignment();
    computeLimits();
    updateEnvironment();
  }

  function dispose() {
    disposed = true;
    win?.removeEventListener("keydown", onKeyDown);
    win?.removeEventListener("keyup", onKeyUp);
    if (hornTimer !== null) {
      clearTimeout(hornTimer);
      hornTimer = null;
    }
    keysHeld.clear();
  }

  // Deep-link starts (?mode=ato&distance=400 etc. in main.js) should enter
  // the automatic sequences at the phase matching the start position.
  if (state.mode === "demo") demoPhase = phaseForPosition("demo");
  if (state.mode === "ato") atoPhase = phaseForPosition("ato");

  // Sync derived fields once so first frame / UI reads are consistent.
  recomputeAlignment();
  computeLimits();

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
