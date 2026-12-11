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

function init() {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance",
    alpha: false
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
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
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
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

  const state = createInitialState();

  // Deep-linkable review states: ?camera=cab&time=night&weather=rain&hud=0
  const params = new URLSearchParams(window.location.search);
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

  const resize = () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, QUALITY[state.quality]?.pixelRatio || 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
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
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, preset.pixelRatio));
      renderer.shadowMap.enabled = preset.shadows;
      world.setQuality?.(state.quality);
      station.setQuality?.(state.quality);
      train.setQuality?.(state.quality);
      cab.setQuality?.(state.quality);
      sun.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      resize();
    }
  }

  applyEnvironment();

  const clock = new THREE.Clock();
  let firstFrame = true;

  function frame() {
    const dt = Math.min(0.05, clock.getDelta());
    sim.update(dt, state);

    if (state.timeOfDay !== lastTime || state.weather !== lastWeather) {
      lastTime = state.timeOfDay;
      lastWeather = state.weather;
      applyEnvironment();
    }

    world.update(dt, state);
    station.update(dt, state);
    train.update(dt, state);

    cab.object3D.position.set(
      state.distance + CAMERA.cabForwardOffset,
      0,
      TRACK.northboundZ
    );
    cab.update(dt, state);

    cameraRig.update(dt, state);
    ui.update(dt, state);
    audio.update(dt, state);

    renderer.render(scene, camera);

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
