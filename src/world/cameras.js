import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { CAMERA, SCENE, TRACK } from "../core/config.js";

/**
 * Placeholder camera rig. The world agent should replace it with a richer rig
 * while keeping createCameraRig(camera, domElement, state) and update(dt, state).
 *
 * @param {THREE.PerspectiveCamera} camera
 * @param {HTMLElement} domElement
 * @param {import("../core/contracts.js").SimState} state
 */
export function createCameraRig(camera, domElement, state) {
  const controls = new OrbitControls(camera, domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.target.set(SCENE.platformCentre, 2.2, 0);
  controls.minDistance = 12;
  controls.maxDistance = 260;
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.enabled = false;

  const clock = { t: 0 };
  const lookAt = new THREE.Vector3();
  const target = new THREE.Vector3();
  let lastMode = state.cameraMode;

  function update(dt, current) {
    clock.t += dt;
    const mode = current.cameraMode;
    if (mode !== lastMode) {
      lastMode = mode;
      controls.enabled = mode === "orbit";
      if (mode === "orbit") {
        camera.position.set(SCENE.platformCentre - 70, 32, 100);
        controls.target.set(SCENE.platformCentre, 2, 0);
        controls.update();
      }
    }

    if (mode === "cab") {
      camera.position.set(
        current.distance + CAMERA.cabForwardOffset,
        CAMERA.cabEyeHeight,
        TRACK.northboundZ
      );
      camera.lookAt(current.distance + 82, 2.7, TRACK.northboundZ);
    } else if (mode === "platform") {
      camera.position.set(400, 5.4, 18);
      camera.lookAt(400, 2.3, TRACK.northboundZ);
    } else if (mode === "drone") {
      const angle = clock.t * 0.075 + 2.2;
      camera.position.set(
        SCENE.platformCentre + Math.cos(angle) * CAMERA.droneRadius,
        CAMERA.droneHeight,
        Math.sin(angle) * CAMERA.droneRadius
      );
      camera.lookAt(SCENE.platformCentre, 1.8, 0);
    } else if (mode === "cinematic") {
      const angle = clock.t * 0.055 + 0.7;
      camera.position.set(
        SCENE.platformCentre + Math.cos(angle) * CAMERA.cinematicRadius,
        13 + Math.sin(clock.t * 0.14) * 2.5,
        Math.sin(angle) * CAMERA.cinematicRadius
      );
      camera.lookAt(SCENE.platformCentre, 3.4, 0);
    } else if (mode === "orbit") {
      controls.update();
    }

    if (mode === "cab") {
      // Subtle handheld feel in the cab; keep it very small.
      camera.position.y += Math.sin(clock.t * 9.0) * 0.006;
    }
  }

  function setMode(mode) {
    state.cameraMode = mode;
  }

  function dispose() {
    controls.dispose();
  }

  return { update, setMode, dispose, controls };
}
