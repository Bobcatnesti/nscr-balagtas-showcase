/**
 * Shared contracts for the NSCR Balagtas showcase.
 *
 * These are plain-JSDoc types so the whole project can stay framework-free.
 * Treat this file as frozen during a swarm wave. If a contract must change,
 * the lead changes it once and tells every agent.
 */

/** @typedef {"demo" | "manual" | "ato"} DriveMode */
/** @typedef {"cab" | "platform" | "drone" | "cinematic" | "orbit"} CameraMode */
/** @typedef {"closed" | "opening" | "open" | "closing"} DoorState */
/** @typedef {"day" | "golden" | "night"} TimeOfDay */
/** @typedef {"clear" | "rain"} Weather */
/** @typedef {"high" | "medium" | "low"} QualityLevel */

/**
 * @typedef {Object} SimState
 * @property {number} elapsed            Seconds since start.
 * @property {number} delta              Last frame delta, seconds.
 * @property {number} routeLength        Metres of drivable track in this showcase.
 * @property {number} distance           Train centre distance along the route, metres.
 * @property {number} stationDistance    Platform centre distance along the route, metres.
 * @property {number} speed              Metres per second.
 * @property {number} speedLimitKmh      Display/ETCS limit.
 * @property {number} throttle           0..1
 * @property {number} brake              0..1
 * @property {number} acceleration        Current longitudinal acceleration, m/s².
 * @property {DriveMode} mode
 * @property {CameraMode} cameraMode
 * @property {DoorState} doors
 * @property {DoorState} psd
 * @property {number} doorOpenFraction   0..1
 * @property {number} psdOpenFraction    0..1
 * @property {boolean} doorsEnabled      True when stopped at the platform and aligned.
 * @property {boolean} doorInterlock     True when traction is inhibited.
 * @property {boolean} atPlatform
 * @property {number | null} stopAccuracy Metres from platform centre after stopping.
 * @property {number} score              0..100.
 * @property {TimeOfDay} timeOfDay
 * @property {Weather} weather
 * @property {QualityLevel} quality
 * @property {boolean} photoMode
 * @property {boolean} hudVisible
 * @property {boolean} paused
 * @property {boolean} headlights
 * @property {boolean} horn
 * @property {"green" | "yellow" | "red"} signal
 * @property {string} message
 * @property {string[]} eventLog
 */

/** @type {CameraMode[]} */
export const CAMERA_MODES = ["cab", "platform", "drone", "cinematic", "orbit"];

/** @type {DriveMode[]} */
export const DRIVE_MODES = ["manual", "ato", "demo"];

/** @type {TimeOfDay[]} */
export const TIMES_OF_DAY = ["day", "golden", "night"];

/** @type {Weather[]} */
export const WEATHERS = ["clear", "rain"];

/** @type {QualityLevel[]} */
export const QUALITY_LEVELS = ["high", "medium", "low"];

export const STOP_TOLERANCE_M = 0.5;
export const PLATFORM_CENTRE_M = 400;
export const ROUTE_LENGTH_M = 800;

/**
 * Every visual module uses this same shape. Keep it boring and predictable.
 *
 * @typedef {Object} SceneModule
 * @property {import("three").Object3D} object3D
 * @property {(dt: number, state: SimState) => void} update
 * @property {(level: QualityLevel) => void} setQuality
 * @property {() => void} dispose
 */

/**
 * @param {Partial<SimState>} [overrides]
 * @returns {SimState}
 */
export function createInitialState(overrides = {}) {
  return {
    elapsed: 0,
    delta: 0,
    routeLength: ROUTE_LENGTH_M,
    distance: PLATFORM_CENTRE_M,
    stationDistance: PLATFORM_CENTRE_M,
    speed: 0,
    speedLimitKmh: 120,
    throttle: 0,
    brake: 0,
    acceleration: 0,
    mode: "demo",
    cameraMode: "cinematic",
    doors: "closed",
    psd: "closed",
    doorOpenFraction: 0,
    psdOpenFraction: 0,
    doorsEnabled: false,
    doorInterlock: false,
    atPlatform: false,
    stopAccuracy: null,
    score: 100,
    timeOfDay: "day",
    weather: "clear",
    quality: "high",
    photoMode: false,
    hudVisible: true,
    paused: false,
    headlights: true,
    horn: false,
    signal: "green",
    message: "EM1001 at Balagtas · doors opening",
    eventLog: [],
    ...overrides
  };
}

/**
 * @param {SimState} state
 * @param {string} message
 */
export function pushEvent(state, message) {
  state.message = message;
  state.eventLog.push(message);
  if (state.eventLog.length > 12) state.eventLog.shift();
}
