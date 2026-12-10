/**
 * Canonical dimensions and scene constants for the showcase.
 *
 * Coordinate convention:
 *   1 unit = 1 metre
 *   +X = down-track toward Malolos
 *   +Y = up
 *   +Z = to the right of a train travelling toward +X
 *   Origin = Balagtas platform centre, track centreline, top of rail at y = 0.
 */

export const SCENE = Object.freeze({
  routeLength: 800,
  platformCentre: 400,
  platformStart: 310,
  platformEnd: 490,
  stationCode: "RL09",
  stationName: "Balagtas",
  originLat: 14.82521,
  originLon: 120.90603
});

export const TRAIN = Object.freeze({
  setNumber: "EM1001",
  class: "PNR EM1000",
  carCount: 8,
  carLength: 20,
  bodyLength: 19.5,
  width: 2.95,
  roofHeight: 3.655,
  floorHeight: 1.15,
  doorsPerSide: 4,
  doorWidth: 1.3,
  doorHeight: 1.9,
  maxSpeedKmh: 120,
  maxSpeed: 120 / 3.6,
  acceleration: 0.92,
  serviceBrake: 1.2,
  emergencyBrake: 1.3,
  length: 160,
  consist: ["Tc", "M", "M", "T", "T", "M", "M", "Tc"]
});

export const TRACK = Object.freeze({
  gauge: 1.435,
  halfGauge: 0.7175,
  trackCentreSpacing: 4.2,
  northboundZ: 2.1,
  southboundZ: -2.1,
  railHeight: 0.176,
  sleeperSpacing: 0.65,
  catenaryHeight: 5.2,
  viaductHeight: 9.6
});

export const STATION = Object.freeze({
  platformLength: 180,
  platformWidth: 9.5,
  platformHeight: 1.1,
  platformEdgeOffset: 1.65,
  psdHeight: 2.4,
  canopyHeight: 6.2,
  concourseHeight: 4.2
});

export const COLORS = Object.freeze({
  livery: 0xe2522e,
  liveryDark: 0xb83a20,
  liveryHighlight: 0xf08a55,
  stainless: 0xc9ced5,
  stainlessDark: 0x7d858f,
  roof: 0x9aa2ac,
  underframe: 0x20262d,
  window: 0x101820,
  windowTint: 0x1b2a36,
  door: 0xd8dde3,
  platform: 0xb9b4aa,
  tactile: 0xd6a63a,
  canopy: 0xf2f0e8,
  canopyEdge: 0xd7d3c8,
  steel: 0x59636d,
  concrete: 0xb7b4ad,
  concreteDark: 0x8a8882,
  ballast: 0x77746e,
  grass: 0x53644a,
  asphalt: 0x34383d,
  skyDay: 0x9cc7e2,
  skyGolden: 0xe7a56f,
  skyNight: 0x08111c,
  signalGreen: 0x54d98c,
  signalYellow: 0xffc857,
  signalRed: 0xff5c5c
});

export const QUALITY = Object.freeze({
  high: {
    label: "High",
    pixelRatio: 2,
    shadows: true,
    shadowMapSize: 2048,
    bloom: true,
    ssao: true,
    rainCount: 7000,
    anisotropy: 8,
    trainLodDistance: 220
  },
  medium: {
    label: "Medium",
    pixelRatio: 1.5,
    shadows: true,
    shadowMapSize: 1024,
    bloom: true,
    ssao: false,
    rainCount: 3500,
    anisotropy: 4,
    trainLodDistance: 140
  },
  low: {
    label: "Low",
    pixelRatio: 1,
    shadows: false,
    shadowMapSize: 512,
    bloom: false,
    ssao: false,
    rainCount: 1200,
    anisotropy: 1,
    trainLodDistance: 90
  }
});

export const CAMERA = Object.freeze({
  cabEyeHeight: 2.65,
  cabForwardOffset: 78,
  platformEye: { x: 400, y: 5.2, z: 18 },
  droneHeight: 42,
  droneRadius: 88,
  cinematicRadius: 66,
  near: 0.08,
  far: 1800,
  fov: 58
});
