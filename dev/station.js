import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { createInitialState } from "../src/core/contracts.js";
import { createStation } from "../src/station/index.js";
import { createWorld } from "../src/world/index.js";
import { createTrain } from "../src/train/exterior/index.js";
import { SCENE, TRACK } from "../src/core/config.js";

const app = document.getElementById("app");
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9cc7e2);
scene.fog = new THREE.Fog(0x9cc7e2, 200, 1100);
const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 1800);
camera.position.set(300, 24, 80);

scene.add(new THREE.HemisphereLight(0xd6ecff, 0x5c5044, 1.2));
const sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
sun.position.set(260, 180, 120);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -180;
sun.shadow.camera.right = 180;
sun.shadow.camera.top = 120;
sun.shadow.camera.bottom = -100;
scene.add(sun);

const state = createInitialState({ distance: SCENE.platformCentre, cameraMode: "orbit" });
const world = createWorld(scene, state);
const station = createStation(scene, state);
const train = createTrain(scene, state);
train.object3D.position.x = SCENE.platformCentre;

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(SCENE.platformCentre, 2, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI * 0.49;

const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  world.update(dt, state);
  station.update(dt, state);
  train.update(dt, state);
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
frame();

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
