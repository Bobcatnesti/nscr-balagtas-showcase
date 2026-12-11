import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { CAMERA, SCENE, TRACK } from "../core/config.js";

/**
 * Camera rig for the NSCR Balagtas showcase.
 *
 * Modes (state.cameraMode):
 * - cab:        front-of-train eye at (distance + cabForwardOffset, cabEyeHeight,
 *               northbound track z = +2.1), looking down-track, with a very
 *               subtle speed-scaled vibration/handheld sway.
 * - platform:   standing viewpoint on the Balagtas southbound-side platform
 *               (+z platform, eye ~1.95 m above the 1.1 m platform top at
 *               x=366, z=11.2), tracking the train through the PSD glass line
 *               without intersecting PSDs, benches or columns.
 * - drone:      slow elevated orbit (r ~88 m, h ~42 m) around the station,
 *               biased slightly toward the train.
 * - cinematic:  slow dollying orbit (r ~66 m, h ~10-17 m) with a tighter lens.
 * - orbit:      free OrbitControls around the platform centre, damped and
 *               clamped to sensible ranges.
 *
 * All mode changes glide: the current pose is snapshotted and position +
 * quaternion are blended (smootherstep) toward the (possibly moving) target
 * mode's desired pose, so there are no hard jumps — including into the cab
 * of a moving train. In photoMode the analytic camera paths freeze (the cab
 * still follows the train) so framing can be held for screenshots.
 *
 * @param {THREE.PerspectiveCamera} camera
 * @param {HTMLElement} domElement
 * @param {import("../core/contracts.js").SimState} state
 */
export function createCameraRig(camera, domElement, state) {
  const controls = new OrbitControls(camera, domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.target.set(SCENE.platformCentre, 2, 0);
  controls.minDistance = 8;
  controls.maxDistance = 320;
  controls.minPolarAngle = 0.06;
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.enablePan = true;
  controls.screenSpacePanning = false;
  controls.enabled = false;

  const UP = new THREE.Vector3(0, 1, 0);
  const ORBIT_TARGET = new THREE.Vector3(SCENE.platformCentre, 2, 0);
  const ORBIT_MIN = new THREE.Vector3(80, -6, -140);
  const ORBIT_MAX = new THREE.Vector3(720, 45, 140);
  const FOV_BY_MODE = { cab: 62, platform: 58, drone: 58, cinematic: 45, orbit: 58 };

  // scratch objects (no per-frame allocation)
  const desiredPos = new THREE.Vector3();
  const desiredTarget = new THREE.Vector3();
  const desiredQuat = new THREE.Quaternion();
  const smoothTarget = new THREE.Vector3(SCENE.platformCentre, 2, 0);
  const startPos = new THREE.Vector3();
  const startQuat = new THREE.Quaternion();
  const tmpM = new THREE.Matrix4();

  let lastMode = state.cameraMode || "cinematic";
  let transitioning = true; // intro glide from however the lead placed the camera
  let transT = 0;
  let transDuration = 1.7;
  let modeT = 0; // path clock; freezes in photoMode

  startPos.copy(camera.position);
  startQuat.copy(camera.quaternion);

  function beginTransition(mode, duration) {
    startPos.copy(camera.position);
    startQuat.copy(camera.quaternion);
    transT = 0;
    transDuration = duration ?? (mode === "cab" ? 1.35 : 1.15);
    transitioning = true;
    controls.enabled = false;
  }

  function computeDesired(mode, current, t, outPos, outTarget) {
    const dist = current.distance ?? 0;
    if (mode === "cab") {
      const speedN = THREE.MathUtils.clamp((current.speed ?? 0) / 33, 0, 1);
      const vib = 0.35 + speedN * 1.3;
      outPos.set(
        dist + CAMERA.cabForwardOffset,
        CAMERA.cabEyeHeight + Math.sin(t * 23.0) * 0.0035 * vib + Math.sin(t * 5.1) * 0.002,
        TRACK.northboundZ + Math.sin(t * 1.7) * 0.0035
      );
      outTarget.set(
        dist + CAMERA.cabForwardOffset + 57,
        2.42 + Math.sin(t * 19.0) * 0.012 * vib,
        TRACK.northboundZ + Math.sin(t * 0.9) * 0.35 + Math.sin(t * 13.0) * 0.02 * vib
      );
    } else if (mode === "platform") {
      // On the +z platform: x=366 is between platform columns/benches in the
      // placeholder layout, z=11.2 is behind the PSD line (z=3.83) and in
      // front of the outer column line, y=3.05 is a standing eye height.
      outPos.set(366, 3.05, 11.2);
      outTarget.set(dist, 2.35, TRACK.northboundZ);
    } else if (mode === "drone") {
      const a = t * 0.055 + 2.35;
      const r = CAMERA.droneRadius;
      outPos.set(
        SCENE.platformCentre + Math.cos(a) * r,
        CAMERA.droneHeight + Math.sin(t * 0.19) * 3,
        Math.sin(a) * r
      );
      const tx = THREE.MathUtils.clamp(
        SCENE.platformCentre + (dist - SCENE.platformCentre) * 0.35, 250, 550
      );
      outTarget.set(tx, 1.6, 0);
    } else if (mode === "cinematic") {
      const a = t * 0.042 + 0.85;
      const r = CAMERA.cinematicRadius + Math.sin(t * 0.07) * 6;
      outPos.set(
        SCENE.platformCentre + Math.cos(a) * r,
        13.5 + Math.sin(t * 0.11) * 3.2,
        Math.sin(a) * r
      );
      const tx = THREE.MathUtils.clamp(
        SCENE.platformCentre + (dist - SCENE.platformCentre) * 0.5, 240, 560
      );
      outTarget.set(tx, 2.9, 0);
    } else {
      // orbit entry pose
      outPos.set(SCENE.platformCentre - 64, 30, 88);
      outTarget.copy(ORBIT_TARGET);
    }
  }

  function quatTo(pos, target, outQuat) {
    tmpM.lookAt(pos, target, UP);
    outQuat.setFromRotationMatrix(tmpM);
    return outQuat;
  }

  function enterOrbit() {
    controls.target.copy(ORBIT_TARGET);
    smoothTarget.copy(ORBIT_TARGET);
    controls.enabled = true;
    controls.update();
  }

  function update(dt, current) {
    const step = THREE.MathUtils.clamp(dt || 0, 0, 0.05);
    if (!current.photoMode) modeT += step;
    const mode = current.cameraMode || lastMode;

    if (mode !== lastMode) {
      lastMode = mode;
      beginTransition(mode);
    }

    computeDesired(mode, current, modeT, desiredPos, desiredTarget);

    // keep the smoothed look target converging during transitions too
    const targetLambda = mode === "cab" ? 26 : mode === "platform" ? 5 : mode === "orbit" ? 6 : 2.2;
    smoothTarget.lerp(desiredTarget, 1 - Math.exp(-step * targetLambda));

    if (transitioning) {
      transT += step / Math.max(transDuration, 0.001);
      const raw = THREE.MathUtils.clamp(transT, 0, 1);
      // smootherstep easing (zero velocity at both ends)
      const e = raw * raw * raw * (raw * (raw * 6 - 15) + 10);
      quatTo(desiredPos, desiredTarget, desiredQuat);
      camera.position.lerpVectors(startPos, desiredPos, e);
      camera.quaternion.slerpQuaternions(startQuat, desiredQuat, e);
      if (raw >= 1) {
        transitioning = false;
        if (mode === "orbit") enterOrbit();
        else if (mode === "cab") smoothTarget.copy(desiredTarget);
      }
    } else if (mode === "orbit") {
      controls.target.clamp(ORBIT_MIN, ORBIT_MAX);
      controls.update();
    } else {
      if (mode === "cab" || mode === "platform") {
        camera.position.copy(desiredPos);
      } else {
        // drone / cinematic: analytic paths are already smooth; a light
        // damping pass removes any residual step from mode entry.
        camera.position.lerp(desiredPos, 1 - Math.exp(-step * 3.2));
      }
      if (mode === "cab") {
        quatTo(desiredPos, desiredTarget, desiredQuat);
        camera.quaternion.copy(desiredQuat);
      } else {
        camera.lookAt(smoothTarget);
      }
    }

    // lens feel per mode (gentle, reversible)
    const targetFov = FOV_BY_MODE[mode] ?? CAMERA.fov;
    if (Math.abs(camera.fov - targetFov) > 0.01) {
      camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-step * 3));
      camera.updateProjectionMatrix();
    }
  }

  function setMode(mode) {
    state.cameraMode = mode;
    if (mode !== lastMode) {
      lastMode = mode;
      beginTransition(mode);
    }
  }

  function dispose() {
    controls.dispose();
  }

  return { update, setMode, dispose, controls };
}
