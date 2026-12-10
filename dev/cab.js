import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { createInitialState } from "../src/core/contracts.js";
import { createCab } from "../src/train/cab/index.js";
import { createWorld } from "../src/world/index.js";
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
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.05, 1600);
camera.position.set(SCENE.platformCentre + 78, 2.65, TRACK.northboundZ);

scene.add(new THREE.HemisphereLight(0xd6ecff, 0x5c5044, 1.4));
const sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
sun.position.set(260, 180, 120);
scene.add(sun);

const state = createInitialState({ distance: SCENE.platformCentre, cameraMode: "cab" });
const world = createWorld(scene, state);
const cab = createCab(scene, state);
cab.object3D.position.set(state.distance + 78, 0, TRACK.northboundZ);
cab.object3D.visible = true;

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(SCENE.platformCentre + 84, 2.7, TRACK.northboundZ);
controls.enableDamping = true;
controls.dampingFactor = 0.06;

const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  world.update(dt, state);
  cab.update(dt, state);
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
