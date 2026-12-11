import * as THREE from "three";
import { COLORS, TRAIN } from "../../core/config.js";
import {
  makeCrewDoorTexture,
  makeDoorLeafTexture,
  makeDoorwayTexture,
  makeEagleTexture,
  makeLedTexture,
  makeNumberPlateTexture,
  makeSideLiveryTexture,
  makeSustinaTexture,
  makeWheelFaceTexture
} from "./livery.js";

/**
 * Shared PBR materials for the EM1000 exterior.
 * Stainless is a real metal (metalness ~0.9) driven by a procedural
 * brushed roughness/bump map and the scene environment map, so it
 * picks up sky/platform reflections instead of reading as flat gray.
 */

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeBrushedTexture() {
  const S = 512;
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#8a8a8a";
  ctx.fillRect(0, 0, S, S);
  const rnd = mulberry(1001);
  // Horizontal brushing: long streaks along U (the car length).
  for (let i = 0; i < 2600; i++) {
    const y = rnd() * S;
    const x = rnd() * S;
    const len = 40 + rnd() * 220;
    const v = 96 + Math.floor(rnd() * 80);
    ctx.strokeStyle = `rgba(${v},${v},${v},${0.10 + rnd() * 0.22})`;
    ctx.lineWidth = rnd() < 0.85 ? 1 : 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y);
    ctx.stroke();
  }
  // Faint vertical panel joints every 1/4 of the tile.
  ctx.fillStyle = "rgba(60,60,60,0.35)";
  for (const fx of [0, 0.25, 0.5, 0.75]) ctx.fillRect(fx * S, 0, 2, S);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 2);
  tex.anisotropy = 8;
  return tex;
}

function makeSkirtTexture() {
  const W = 1024;
  const H = 128;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#565e66";
  ctx.fillRect(0, 0, W, H);
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "rgba(255,255,255,0.14)");
  grad.addColorStop(1, "rgba(0,0,0,0.30)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  // Vent slots.
  ctx.fillStyle = "#22272d";
  for (let i = 0; i < 8; i++) {
    const x = 40 + i * 122;
    for (let r = 0; r < 2; r++) {
      ctx.beginPath();
      ctx.roundRect(x, 26 + r * 34, 86, 10, 5);
      ctx.fill();
    }
  }
  ctx.fillStyle = "rgba(20,24,29,0.55)";
  ctx.fillRect(0, 0, W, 3);
  ctx.fillRect(0, H - 3, W, 3);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Tiny procedural equirect environment (sky gradient + sun blob +
 * dark building silhouettes) used ONLY if the host scene has no
 * environment yet (e.g. the dev page). The main app sets a
 * RoomEnvironment before creating the train, which takes precedence.
 */
export function makeFallbackEnvironmentTexture() {
  const W = 1024;
  const H = 512;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "#7fb2dd");
  grad.addColorStop(0.42, "#d9e8f2");
  grad.addColorStop(0.52, "#f2e3c8");
  grad.addColorStop(0.58, "#8b8172");
  grad.addColorStop(1, "#4a443c");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  // Sun blob.
  const sun = ctx.createRadialGradient(W * 0.68, H * 0.30, 4, W * 0.68, H * 0.30, 130);
  sun.addColorStop(0, "rgba(255,250,230,1)");
  sun.addColorStop(0.25, "rgba(255,240,200,0.8)");
  sun.addColorStop(1, "rgba(255,240,200,0)");
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, W, H);
  // Dark building silhouettes near the horizon for reflection streaks.
  const rnd = mulberry(77);
  ctx.fillStyle = "rgba(52,58,64,0.85)";
  let x = 0;
  while (x < W) {
    const bw = 30 + rnd() * 90;
    const bh = 24 + rnd() * 80;
    if (rnd() > 0.25) ctx.fillRect(x, H * 0.52 - bh, bw, bh);
    x += bw + 6 + rnd() * 26;
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function std(opts) {
  return new THREE.MeshStandardMaterial(opts);
}

export function createExteriorMaterials() {
  const brushed = makeBrushedTexture();

  const stainless = std({
    color: COLORS.stainless,
    metalness: 0.88,
    roughness: 0.62,
    roughnessMap: brushed,
    bumpMap: brushed,
    bumpScale: 0.08,
    envMapIntensity: 1.15
  });

  const stainlessDark = std({
    color: 0x8f97a1,
    metalness: 0.78,
    roughness: 0.46,
    envMapIntensity: 0.9
  });

  const roof = std({
    color: COLORS.roof,
    metalness: 0.35,
    roughness: 0.62,
    envMapIntensity: 0.8
  });

  const glass = std({
    color: COLORS.windowTint,
    metalness: 0.92,
    roughness: 0.09,
    envMapIntensity: 1.5
  });

  const rubberSeal = std({ color: 0x15181c, metalness: 0.05, roughness: 0.92 });
  const blackRubber = std({ color: 0x1b1f24, metalness: 0.08, roughness: 0.88 });
  const underDark = std({ color: COLORS.underframe, metalness: 0.35, roughness: 0.72 });
  const bogieMat = std({ color: 0x272d34, metalness: 0.55, roughness: 0.58, envMapIntensity: 0.7 });
  const wheelMat = std({ color: 0x23272c, metalness: 0.72, roughness: 0.45, envMapIntensity: 0.8 });
  const brakeMat = std({ color: 0x4a3a30, metalness: 0.45, roughness: 0.8 });
  const insulatorMat = std({ color: 0xd8d3c4, metalness: 0.02, roughness: 0.42 });
  const pantoMat = std({ color: 0x39414a, metalness: 0.72, roughness: 0.42, envMapIntensity: 0.9 });
  const carbonMat = std({ color: 0x111315, metalness: 0.25, roughness: 0.55 });
  const acMat = std({ color: 0xb9bfc6, metalness: 0.45, roughness: 0.52, envMapIntensity: 0.85 });
  const acFanMat = std({ color: 0x22262c, metalness: 0.3, roughness: 0.7 });

  const liveryPlain = std({
    color: COLORS.livery,
    metalness: 0.22,
    roughness: 0.36,
    envMapIntensity: 0.9
  });
  const liveryDarkPlain = std({
    color: COLORS.liveryDark,
    metalness: 0.22,
    roughness: 0.4,
    envMapIntensity: 0.85
  });

  const skirtMat = std({
    map: makeSkirtTexture(),
    metalness: 0.55,
    roughness: 0.55,
    envMapIntensity: 0.8
  });

  // Door leaves: inner doors (band top ~1.86 m) and outer doors (~2.16 m)
  // get their own artwork so the swoosh aligns with the carside when closed.
  const doorLeafInner = std({
    map: makeDoorLeafTexture(-2.15),
    metalness: 0.55,
    roughness: 0.38,
    envMapIntensity: 0.9
  });
  const doorLeafOuter = std({
    map: makeDoorLeafTexture(-6.45),
    metalness: 0.55,
    roughness: 0.38,
    envMapIntensity: 0.9
  });
  const crewDoor = std({
    map: makeCrewDoorTexture(),
    metalness: 0.55,
    roughness: 0.4,
    envMapIntensity: 0.9
  });

  const doorway = std({
    map: makeDoorwayTexture(),
    metalness: 0.05,
    roughness: 0.85,
    emissive: 0xffffff,
    emissiveMap: null,
    envMapIntensity: 0.25
  });
  doorway.emissiveMap = doorway.map;
  doorway.emissiveIntensity = 0.38;

  const wheelFace = std({
    map: makeWheelFaceTexture(),
    metalness: 0.6,
    roughness: 0.5,
    envMapIntensity: 0.8
  });

  const decalSide = (tex) =>
    std({
      map: tex,
      transparent: true,
      depthWrite: false,
      metalness: 0.3,
      roughness: 0.42,
      envMapIntensity: 0.75,
      polygonOffset: true,
      polygonOffsetFactor: -2
    });

  const sideDecals = {
    mid: decalSide(makeSideLiveryTexture({ cabEnd: "none" })),
    cabLeft: decalSide(makeSideLiveryTexture({ cabEnd: "left" })),
    cabRight: decalSide(makeSideLiveryTexture({ cabEnd: "right" }))
  };

  const headlight = std({
    color: 0xfff4da,
    emissive: 0xffe9c0,
    emissiveIntensity: 2.1,
    metalness: 0.1,
    roughness: 0.25
  });
  const tail = std({
    color: 0x7a130d,
    emissive: 0xff2a1c,
    emissiveIntensity: 1.5,
    metalness: 0.1,
    roughness: 0.3
  });
  const markerOrange = std({
    color: 0x8a3d08,
    emissive: 0xff8c26,
    emissiveIntensity: 1.1,
    metalness: 0.1,
    roughness: 0.35
  });

  const frontAssets = {
    led: new THREE.MeshBasicMaterial({ map: makeLedTexture("MALOLOS") }),
    eagle: std({
      map: makeEagleTexture(),
      transparent: true,
      depthWrite: false,
      metalness: 0.2,
      roughness: 0.45,
      polygonOffset: true,
      polygonOffsetFactor: -2
    }),
    numberPlate: std({
      map: makeNumberPlateTexture(TRAIN.setNumber),
      metalness: 0.3,
      roughness: 0.45
    }),
    sustina: std({
      map: makeSustinaTexture(),
      transparent: true,
      depthWrite: false,
      metalness: 0.2,
      roughness: 0.45,
      polygonOffset: true,
      polygonOffsetFactor: -2
    })
  };

  return {
    stainless,
    stainlessDark,
    roof,
    glass,
    rubberSeal,
    blackRubber,
    underDark,
    bogieMat,
    wheelMat,
    brakeMat,
    insulatorMat,
    pantoMat,
    carbonMat,
    acMat,
    acFanMat,
    liveryPlain,
    liveryDarkPlain,
    skirtMat,
    doorLeafInner,
    doorLeafOuter,
    crewDoor,
    doorway,
    wheelFace,
    sideDecals,
    headlight,
    tail,
    markerOrange,
    frontAssets
  };
}
