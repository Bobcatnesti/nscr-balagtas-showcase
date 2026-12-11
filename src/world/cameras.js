import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { CAMERA, SCENE, TRACK } from "../core/config.js";

/**
 * Camera rig for the NSCR Balagtas showcase.
 *
 * Modes (state.cameraMode):
 * - cab:        front-of-train eye at (distance + cabForwardOffset, cabEyeHeight,
 *               northbound track z = +2.1), looking down-track, with a very
 *               subtle speed-scaled vibration/handheld sway. Exactly follows
 *               the train; the cab module is never fought.
 * - platform:   standing viewpoint on the +z platform (eye 1.95 m above the
 *               1.1 m platform top, z = 7.9 on the main strip behind the PSD
 *               line, clear of columns/benches/PIDs). The eye parallaxes
 *               along the platform tracking the train and looks down-track
 *               along the train side, so the consist is framed through the
 *               PSD glass instead of being missed by a fixed viewpoint.
 * - drone:      slow elevated orbit (r ~118 m, h ~46 m) centred between the
 *               station and the train, showing station + train + context.
 * - cinematic:  slow hero dolly around the train's front quarter (sweep
 *               between a down-the-length front view and a low 3/4 side
 *               view), target biased to the leading cars, low and outside
 *               the louver line so the sightline passes under the canopy
 *               edge to the train instead of blocking on the roof.
 * - orbit:      free OrbitControls; entry pose sits near the train with the
 *               target biased to the train/platform, clamped to sensible
 *               ranges.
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
  controls.minDistance = 6;
  controls.maxDistance = 340;
  controls.minPolarAngle = 0.05;
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.enablePan = true;
  controls.screenSpacePanning = false;
  controls.enabled = false;

  const UP = new THREE.Vector3(0, 1, 0);
  const ORBIT_MIN = new THREE.Vector3(60, -6, -170);
  const ORBIT_MAX = new THREE.Vector3(760, 32, 170);
  const FOV_BY_MODE = { cab: 62, platform: 55, drone: 55, cinematic: 42, orbit: 58 };

  // scratch objects (no per-frame allocation)
  const desiredPos = new THREE.Vector3();
  const desiredTarget = new THREE.Vector3();
  const desiredQuat = new THREE.Quaternion();
  const orbitTarget = new THREE.Vector3(SCENE.platformCentre, 1.8, 0);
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
    transDuration = duration ?? (mode === "cab" ? 1.35 : mode === "cinematic" ? 1.9 : mode === "platform" ? 1.3 : 1.15);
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
      // +z platform: top y=1.1 (eye y=3.05 is a 1.95 m standing eye), main
      // strip z 3.75..8.4 behind the PSD line (z=3.84) and well in front of
      // the column/bench line (z>=12.3) and under the PIDs (bottom y=3.57).
      // The eye parallaxes with the train (clamped to the platform) and
      // looks along the train's near end, so the consist stays framed.
      const eyeX = THREE.MathUtils.clamp(dist - 52, 332, 452);
      const ahead = dist >= eyeX - 10 ? 34 : -34;
      outPos.set(eyeX, 3.05, 7.9);
      outTarget.set(dist + ahead, 2.05, TRACK.northboundZ);
    } else if (mode === "drone") {
      const cx = THREE.MathUtils.clamp(
        SCENE.platformCentre + (dist - SCENE.platformCentre) * 0.45, 300, 545
      );
      const a = t * 0.045 + 2.1;
      const r = 118 + Math.sin(t * 0.05 + 1.0) * 10;
      outPos.set(
        cx + Math.cos(a) * r,
        46 + Math.sin(t * 0.09) * 4,
        Math.sin(a) * r
      );
      const tx = THREE.MathUtils.clamp(
        SCENE.platformCentre + (dist - SCENE.platformCentre) * 0.55, 260, 580
      );
      outTarget.set(tx, 1.5, 0);
    } else if (mode === "cinematic") {
      // Slow hero sweep: from a front-quarter view down the train's length
      // to a low 3/4 side view, with a gentle push/pull. Target is biased
      // to the leading cars. Beside the station the camera stays inside
      // the canopy over the platform back strip (z 9.5..12.5, clear of the
      // column/bench line at z>=12.3 and of the lift tower outside the
      // back wall) and low (y<=3.4), so the sightline passes under the
      // canopy edge through the PSD glass and the white roof never blocks
      // the train. Away from the station it swings out over the viaduct
      // side. On the +z side only (never crosses the tracks).
      const sweep = 0.5 + 0.5 * Math.sin(t * 0.055);
      const dolly = 0.5 + 0.5 * Math.sin(t * 0.037 + 1.7);
      const sb = THREE.MathUtils.smoothstep(dist, 260, 320) * (1 - THREE.MathUtils.smoothstep(dist, 520, 580));
      const frontOff = 40 - 24 * sweep;
      const sideOff = THREE.MathUtils.lerp(13.5 + 10.5 * sweep, 9.5 + 3 * sweep, sb);
      let h = 3.0 + Math.sin(t * 0.083 + 0.6) * 1.0 + dolly * 0.4;
      h = THREE.MathUtils.lerp(h, Math.min(h, 3.4), sb);
      outPos.set(dist + frontOff, h, sideOff);
      outTarget.set(dist + 8 - sweep * 2, 1.95, 0.7);
    } else {
      // orbit entry pose: near the train, target biased to train/platform
      const tx = THREE.MathUtils.clamp(dist, 280, 560);
      orbitTarget.set(tx, 1.8, 0);
      outPos.set(tx - 52, 16, 60);
      outTarget.copy(orbitTarget);
    }
  }

  function quatTo(pos, target, outQuat) {
    tmpM.lookAt(pos, target, UP);
    outQuat.setFromRotationMatrix(tmpM);
    return outQuat;
  }

  function enterOrbit() {
    controls.target.copy(orbitTarget);
    smoothTarget.copy(orbitTarget);
    controls.enabled = true;
    controls.update();
  }

  function update(dt, current) {
    // Internal step clamp is deliberately larger than the sim dt clamp
    // (0.05 s): at 15-25 FPS transitions/analytic paths must still run in
    // real time. All smoothing below uses 1-exp(-step*lambda), which is
    // unconditionally stable (no overshoot) for any step size, and the
    // cab/platform positions are copied/lerped from continuous targets.
    const step = THREE.MathUtils.clamp(dt || 0, 0, 0.16);
    if (!current.photoMode) modeT += step;
    const mode = current.cameraMode || lastMode;

    if (mode !== lastMode) {
      lastMode = mode;
      beginTransition(mode);
    }

    computeDesired(mode, current, modeT, desiredPos, desiredTarget);

    // keep the smoothed look target converging during transitions too
    const targetLambda = mode === "cab" ? 26 : mode === "platform" ? 6 : mode === "orbit" ? 8 : 2.4;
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
      if (mode === "cab") {
        camera.position.copy(desiredPos);
      } else if (mode === "platform") {
        // glide along the platform with the train (already continuous in
        // distance; this just removes scrub steps)
        camera.position.lerp(desiredPos, 1 - Math.exp(-step * 7));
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
