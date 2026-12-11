import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import "./ui/ui.css";
import { CAMERA, COLORS, QUALITY, SCENE, TRACK } from "./core/config.js";
import { createInitialState } from "./core/contracts.js";
import { createWorld } from "./world/index.js";
import { createCameraRig } from "./world/cameras.js";
import { createTrain } from "./train/exterior/index.js";
import { createCab } from "./train/cab/index.js";
import { createStation } from "./station/index.js";
import { createSimulation } from "./sim/index.js";
import { createUI } from "./ui/index.js";
import { createAudio } from "./audio/index.js";

const app = document.getElementById("app");
const loading = document.getElementById("loading");
const uiRoot = document.getElementById("ui-root");
const errorPanel = document.getElementById("error-panel");
const errorMessage = document.getElementById("error-message");

function showError(error) {
  console.error(error);
  if (errorMessage) errorMessage.textContent = error?.message || String(error);
  if (errorPanel) errorPanel.hidden = false;
  if (loading) loading.classList.add("is-hidden");
}

/* ------------------------------------------------------------------ */
/*  Device capability + adaptive quality                              */
/* ------------------------------------------------------------------ */

const QUALITY_ORDER = ["low", "medium", "high"];
const QUALITY_STORAGE_KEY = "nscr.quality";

function readSavedQuality() {
  try {
    const saved = window.localStorage.getItem(QUALITY_STORAGE_KEY);
    return QUALITY_ORDER.includes(saved) ? saved : null;
  } catch {
    return null;
  }
}

function detectAutoQuality() {
  const ua = navigator.userAgent || "";
  const mobile = /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(ua);
  const cores = navigator.hardwareConcurrency || 8;
  const memory = navigator.deviceMemory || 8;
  const saveData = Boolean(navigator.connection?.saveData);
  if (saveData || cores <= 4 || memory <= 4) return "low";
  if (mobile || cores <= 6 || memory <= 6) return "medium";
  return "high";
}

function detectQualityChoice() {
  const params = new URLSearchParams(window.location.search);
  const param = params.get("quality");
  if (QUALITY_ORDER.includes(param)) return { quality: param, explicit: true };
  if (param === "auto") return { quality: detectAutoQuality(), explicit: false };
  const saved = readSavedQuality();
  if (saved) return { quality: saved, explicit: true };
  return { quality: detectAutoQuality(), explicit: false };
}

/** Classifies a WebGL renderer string into a quality tier hint. */
function classifyGpuName(raw) {
  const name = String(raw || "").toLowerCase();
  if (!name) return null;
  if (/(swiftshader|llvmpipe|software|basic render|microsoft basic|mesa offscreen)/.test(name)) {
    return "low";
  }
  // Older / entry-level GPUs that still report healthy CPU/RAM figures.
  if (
    /(gt 610|gt 620|gt 630|gt 640|gt 705|gt 710|gt 720|gt 730|gt 740|gt 1030|gtx 550|gtx 555|gtx 560|gtx 570|gtx 580|gtx 645|gtx 650|gtx 660|gtx 670|gtx 680|gtx 690|gtx 745|gtx 750|gtx 760|gtx 770|gtx 780|gtx 950|gtx 960|gtx 970|gtx 980|hd 4000|hd 4400|hd 4600|hd 5000|hd 5300|hd 6000|iris 5|mali-4|mali-t|adreno [3-5])/.test(
      name
    )
  ) {
    return "low";
  }
  if (/(rtx|gtx 10[6-9]0|gtx 16[5-9]0|radeon rx (5[6-9]00|6|7)|apple m[1-9]|arc a)/.test(name)) {
    return "high";
  }
  if (/(intel|uhd|hd graphics|mali|adreno|powervr|iris|geforce|radeon|apple m1)/.test(name)) {
    return "medium";
  }
  return null;
}

/** Reads the GPU before creating the main renderer, so MSAA can be skipped early. */
function probeGpuHint() {
  try {
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl2", { powerPreference: "high-performance" }) ||
      canvas.getContext("webgl", { powerPreference: "high-performance" });
    if (!gl) return "low";
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const raw = ext
      ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
      : gl.getParameter(gl.RENDERER);
    const hint = classifyGpuName(raw);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return hint;
  } catch {
    return null;
  }
}

function glQualityHint(renderer) {
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const raw = ext
      ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
      : gl.getParameter(gl.RENDERER);
    return classifyGpuName(raw);
  } catch {
    /* WebGL debug info can be blocked; the heuristic default still applies. */
  }
  return null;
}

function init() {
  const params = new URLSearchParams(window.location.search);
  const qualityChoice = detectQualityChoice();
  let initialQuality = qualityChoice.quality;
  let qualityLocked = qualityChoice.explicit;

  // Probe before creating the main context so a weak GPU can start without
  // paying for MSAA or a 2x framebuffer it cannot afford.
  const probeHint = probeGpuHint();
  if (!qualityLocked) {
    if (probeHint === "low") initialQuality = "low";
    else if (probeHint === "medium" && initialQuality === "high") initialQuality = "medium";
  }

  const renderer = new THREE.WebGLRenderer({
    antialias: initialQuality !== "low",
    powerPreference: "high-performance",
    alpha: false
  });

  if (!qualityLocked && !probeHint) {
    const rendererHint = glQualityHint(renderer);
    if (rendererHint === "low") initialQuality = "low";
    else if (rendererHint === "medium" && initialQuality === "high") initialQuality = "medium";
  }

  const initialPreset = QUALITY[initialQuality] || QUALITY.medium;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, initialPreset.pixelRatio));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = initialPreset.shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  app.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COLORS.skyDay);
  scene.fog = new THREE.Fog(COLORS.skyDay, 240, 1250);

  const camera = new THREE.PerspectiveCamera(
    CAMERA.fov,
    window.innerWidth / window.innerHeight,
    CAMERA.near,
    CAMERA.far
  );
  camera.position.set(330, 22, 82);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = environment;
  pmrem.dispose();

  const hemisphere = new THREE.HemisphereLight(0xd6ecff, 0x5c5044, 1.1);
  scene.add(hemisphere);

  const sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
  sun.position.set(260, 180, 120);
  sun.castShadow = initialPreset.shadows;
  sun.shadow.mapSize.set(initialPreset.shadowMapSize, initialPreset.shadowMapSize);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 520;
  sun.shadow.camera.left = -190;
  sun.shadow.camera.right = 190;
  sun.shadow.camera.top = 160;
  sun.shadow.camera.bottom = -140;
  sun.shadow.bias = -0.00035;
  sun.target.position.set(SCENE.platformCentre, 0, 0);
  scene.add(sun);
  scene.add(sun.target);

  const fill = new THREE.DirectionalLight(0x8fb4d8, 0.38);
  fill.position.set(-180, 80, -140);
  scene.add(fill);

  const state = createInitialState({ quality: initialQuality });

  // Deep-linkable review states: ?camera=cab&time=night&weather=rain&hud=0&quality=low
  const cameraParam = params.get("camera");
  if (cameraParam && ["cab", "platform", "drone", "cinematic", "orbit"].includes(cameraParam)) {
    state.cameraMode = cameraParam;
  }
  const timeParam = params.get("time");
  if (timeParam && ["day", "golden", "night"].includes(timeParam)) state.timeOfDay = timeParam;
  const weatherParam = params.get("weather");
  if (weatherParam && ["clear", "rain"].includes(weatherParam)) state.weather = weatherParam;
  const modeParam = params.get("mode");
  if (modeParam && ["demo", "ato", "manual"].includes(modeParam)) state.mode = modeParam;
  if (params.get("hud") === "0") state.hudVisible = false;
  if (params.has("distance")) {
    const distance = Number(params.get("distance"));
    if (Number.isFinite(distance)) state.distance = Math.max(80, Math.min(720, distance));
  }

  const world = createWorld(scene, state);
  const station = createStation(scene, state);
  const train = createTrain(scene, state);
  const cab = createCab(scene, state);
  const cameraRig = createCameraRig(camera, renderer.domElement, state);
  const sim = createSimulation(state);
  const audio = createAudio(state);
  const ui = createUI(uiRoot, state, sim);

  // Exposed for visual QA and integration checks. Harmless in production.
  window.__NSCR = { scene, camera, renderer, state, world, station, train, cab, cameraRig, sim, ui, audio };

  /* ------------------------------------------------------------------ */
  /*  Adaptive performance                                             */
  /* ------------------------------------------------------------------ */

  let renderScale = 1;
  let perfAccum = 0;
  let perfFrames = 0;
  let perfWindows = 0;
  let lowFpsWindows = 0;
  let highFpsWindows = 0;
  let lastAutoQualityAt = 0;

  const perfState = {
    fps: 60,
    scale: 1,
    drawCalls: 0,
    triangles: 0,
    quality: state.quality,
    auto: !qualityLocked
  };
  window.__NSCR.performance = perfState;

  const perfEnabled = params.get("perf") === "1";
  let perfEl = null;
  if (perfEnabled) {
    perfEl = document.createElement("div");
    perfEl.id = "perf-overlay";
    perfEl.setAttribute("aria-hidden", "true");
    perfEl.style.cssText = [
      "position:fixed",
      "right:12px",
      "top:12px",
      "z-index:9999",
      "padding:6px 9px",
      "border-radius:6px",
      "background:rgba(8,14,20,0.78)",
      "color:#d8e6f2",
      "font:11px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace",
      "letter-spacing:0.03em",
      "pointer-events:none",
      "white-space:nowrap"
    ].join(";");
    document.body.appendChild(perfEl);
  }

  function applyPixelRatio() {
    const preset = QUALITY[state.quality] || QUALITY.high;
    const base = Math.min(window.devicePixelRatio || 1, preset.pixelRatio);
    const pr = Math.max(0.65, base * renderScale);
    renderer.setPixelRatio(pr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    perfState.scale = Number(renderScale.toFixed(2));
  }

  function updatePerformance(realDt) {
    if (document.hidden) return;
    perfAccum += realDt;
    perfFrames += 1;
    if (perfAccum < 1) return;

    const fps = perfFrames / perfAccum;
    perfAccum = 0;
    perfFrames = 0;
    perfWindows += 1;
    perfState.fps = Math.round(fps);
    perfState.drawCalls = renderer.info.render.calls;
    perfState.triangles = renderer.info.render.triangles;
    perfState.quality = state.quality;

    if (perfEl) {
      perfEl.textContent =
        `${perfState.fps} FPS · ${perfState.drawCalls} calls · ` +
        `${(perfState.triangles / 1000).toFixed(0)}k tris · ` +
        `${state.quality} · ${renderScale.toFixed(2)}x`;
    }

    // Give shaders and the first few frames time to settle.
    if (perfWindows < 3) return;

    if (fps < 38) {
      lowFpsWindows += 1;
      highFpsWindows = 0;
      if (lowFpsWindows >= 2 && renderScale > 0.65) {
        renderScale = Math.max(0.65, renderScale - 0.1);
        applyPixelRatio();
        lowFpsWindows = 0;
      } else if (
        lowFpsWindows >= 4 &&
        !qualityLocked &&
        state.quality !== "low" &&
        performance.now() - lastAutoQualityAt > 6000
      ) {
        const index = QUALITY_ORDER.indexOf(state.quality);
        if (index > 0) {
          state.quality = QUALITY_ORDER[index - 1];
          lastAutoQualityAt = performance.now();
          lowFpsWindows = 0;
        }
      }
    } else if (fps > 56) {
      highFpsWindows += 1;
      lowFpsWindows = 0;
      if (highFpsWindows >= 8 && renderScale < 1) {
        renderScale = Math.min(1, renderScale + 0.05);
        applyPixelRatio();
        highFpsWindows = 0;
      }
    } else {
      lowFpsWindows = 0;
      highFpsWindows = 0;
    }
  }

  // A manual quality choice from the HUD locks the tier and is remembered.
  uiRoot.addEventListener("change", (event) => {
    if (event.target?.id !== "sel-quality") return;
    qualityLocked = true;
    perfState.auto = false;
    renderScale = 1;
    try {
      window.localStorage.setItem(QUALITY_STORAGE_KEY, state.quality);
    } catch {
      /* Storage can be unavailable in private mode. */
    }
    applyPixelRatio();
  });

  const resize = () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    applyPixelRatio();
  };
  window.addEventListener("resize", resize);

  const resumeAudio = () => audio.resume();
  window.addEventListener("pointerdown", resumeAudio, { once: true });
  window.addEventListener("keydown", resumeAudio, { once: true });

  let lastQuality = state.quality;
  let lastTime = state.timeOfDay;
  let lastWeather = state.weather;

  function applyEnvironment() {
    const isNight = state.timeOfDay === "night";
    const isGolden = state.timeOfDay === "golden";
    const isRain = state.weather === "rain";

    let sky = COLORS.skyDay;
    if (isNight) sky = COLORS.skyNight;
    else if (isGolden) sky = COLORS.skyGolden;
    else if (isRain) sky = 0x788a96;

    scene.background.setHex(sky);
    scene.fog.color.setHex(sky);
    scene.fog.near = isNight ? 120 : isRain ? 150 : 240;
    scene.fog.far = isNight ? 850 : isRain ? 760 : 1250;

    hemisphere.intensity = isNight ? 0.25 : isGolden ? 1.25 : isRain ? 0.8 : 1.1;
    hemisphere.color.setHex(isNight ? 0x27405a : isGolden ? 0xffcfa0 : 0xd6ecff);
    hemisphere.groundColor.setHex(isNight ? 0x101418 : 0x5c5044);

    sun.intensity = isNight ? 0.12 : isGolden ? 2.0 : isRain ? 1.1 : 2.4;
    sun.color.setHex(isNight ? 0x536b96 : isGolden ? 0xffb56e : 0xfff0d8);
    sun.position.set(isGolden ? 520 : 260, isNight ? 120 : isGolden ? 90 : 180, isGolden ? 210 : 120);
    fill.intensity = isNight ? 0.18 : 0.38;

    renderer.toneMappingExposure = isNight ? 0.88 : isGolden ? 1.08 : 1.05;

    if (state.quality !== lastQuality) {
      lastQuality = state.quality;
      const preset = QUALITY[state.quality] || QUALITY.high;
      renderer.shadowMap.enabled = preset.shadows;
      world.setQuality?.(state.quality);
      station.setQuality?.(state.quality);
      train.setQuality?.(state.quality);
      cab.setQuality?.(state.quality);
      sun.castShadow = preset.shadows;
      sun.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      renderer.shadowMap.needsUpdate = true;
      perfState.quality = state.quality;
      applyPixelRatio();
    }
  }

  applyEnvironment();

  let lastFrameTime = performance.now();
  let firstFrame = true;

  function frame(now) {
    const realDt = Math.min(0.25, Math.max(0, (now - lastFrameTime) / 1000));
    lastFrameTime = now;
    const simDt = Math.min(0.05, realDt);
    const moduleDt = Math.min(0.1, realDt);
    const cameraDt = Math.min(0.2, realDt);
    sim.update(simDt, state);

    if (
      state.timeOfDay !== lastTime ||
      state.weather !== lastWeather ||
      state.quality !== lastQuality
    ) {
      lastTime = state.timeOfDay;
      lastWeather = state.weather;
      applyEnvironment();
    }

    world.update(moduleDt, state);
    station.update(moduleDt, state);
    train.update(moduleDt, state);

    cab.object3D.position.set(
      state.distance + CAMERA.cabForwardOffset,
      0,
      TRACK.northboundZ
    );
    cab.update(moduleDt, state);

    cameraRig.update(cameraDt, state);
    ui.update(moduleDt, state);
    audio.update(moduleDt, state);

    renderer.render(scene, camera);
    updatePerformance(realDt);

    if (firstFrame) {
      firstFrame = false;
      window.setTimeout(() => loading?.classList.add("is-hidden"), 550);
    }
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

try {
  init();
} catch (error) {
  showError(error);
}
