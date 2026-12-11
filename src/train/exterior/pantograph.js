import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/**
 * Single-arm (Z-frame) pantograph for the motor cars, built around
 * the origin at roof level. The contact strip lands at local
 * y ≈ 1.52 m, i.e. ≈ 5.18 m above rail against the 5.2 m wire.
 *
 * Parts are merged per material into a handful of meshes (one draw
 * call each) instead of ~25 small meshes per pantograph, which keeps
 * the low-end draw-call count down. All transforms are baked into
 * cloned geometries at build time only.
 */
export function buildPantograph(geos, mats) {
  const g = new THREE.Group();
  g.name = "pantograph";

  const buckets = new Map(); // material -> geometries
  const _m = new THREE.Matrix4();
  const _p = new THREE.Vector3();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const _s = new THREE.Vector3();
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    const cloned = geo.clone();
    _e.set(rx, ry, rz);
    _q.setFromEuler(_e);
    _p.set(x, y, z);
    _s.set(sx, sy, sz);
    _m.compose(_p, _q, _s);
    cloned.applyMatrix4(_m);
    if (!buckets.has(mat)) buckets.set(mat, []);
    buckets.get(mat).push(cloned);
  };

  // Base frame, longitudinal rails and holding lugs on the insulators.
  add(geos.pantoBase, mats.pantoMat, 0, 0.10, 0);
  for (const sz of [-0.42, 0.42]) {
    add(geos.unitBox, mats.pantoMat, 0, 0.165, sz, 0, 0, 0, 1.7, 0.045, 0.09);
  }
  for (const sx of [-0.55, 0.55]) {
    for (const sz of [-0.40, 0.40]) {
      add(geos.insulator, mats.insulatorMat, sx, 0.02, sz);
      add(geos.insulator, mats.insulatorMat, sx, 0.135, sz, 0, 0, 0, 0.8, 0.35, 0.8);
      add(geos.unitBox, mats.pantoMat, sx, 0.16, sz, 0, 0, 0, 0.13, 0.05, 0.13);
    }
  }

  // Side frames (two parallel single arms at z = ±0.42).
  // Lower arm leans forward, upper arm returns to the head.
  for (const sz of [-0.42, 0.42]) {
    add(geos.pantoArmLower, mats.pantoMat, -0.20, 0.66, sz, 0, 0, -0.52);
    add(geos.pantoArmUpper, mats.pantoMat, 0.16, 1.24, sz, 0, 0, 0.38);
    // Secondary link rod + diagonal brace from the base.
    add(geos.pantoLink, mats.pantoMat, -0.42, 0.90, sz, 0, 0, 0.62);
    add(geos.pantoLink, mats.pantoMat, -0.36, 0.40, sz, 0, 0, -1.02, 0.8, 0.75, 0.8);
    // Elbow + head springs.
    add(geos.pantoSpring, mats.underDark, 0.10, 1.00, sz, 0, 0, 0.38);
    add(geos.pantoSpring, mats.underDark, -0.02, 1.28, sz, 0, 0, 0.25);
    // Joints.
    add(geos.pantoJoint, mats.underDark, -0.50, 0.18, sz, Math.PI / 2, 0, 0);
    add(geos.pantoJoint, mats.underDark, 0.10, 1.16, sz, Math.PI / 2, 0, 0);
  }

  // Cross rods tying the side frames together.
  add(geos.pantoRodZ, mats.pantoMat, -0.50, 0.18, 0);
  add(geos.pantoRodZ, mats.pantoMat, 0.10, 1.16, 0);

  // Head support + contact strip supports, strip and end horns.
  for (const sz of [-0.42, 0.42]) {
    add(geos.pantoLink, mats.pantoMat, -0.02, 1.42, sz, 0, 0, 0.25);
    add(geos.unitBox, mats.underDark, -0.04, 1.47, sz, 0, 0, 0, 0.05, 0.10, 0.05);
  }
  add(geos.pantoRodZ, mats.pantoMat, -0.04, 1.44, 0);
  add(geos.pantoStrip, mats.carbonMat, -0.04, 1.52, 0);
  for (const s of [-1, 1]) {
    add(geos.pantoHorn, mats.carbonMat, -0.04, 1.49, s * 0.98, s * 0.55, 0, 0);
  }

  // Roof HV bushing + earth cable dropping from the base front corner.
  add(geos.insulator, mats.insulatorMat, 0.92, 0.03, 0.38);
  add(geos.insulator, mats.insulatorMat, 0.92, 0.14, 0.38, 0, 0, 0, 0.8, 0.35, 0.8);
  add(geos.conduit, mats.blackRubber, 0.78, 0.04, 0.34, 0, 0, -0.62, 0.55, 0.7, 0.7);

  for (const [mat, list] of buckets) {
    const merged = mergeGeometries(list, false);
    for (const geo of list) geo.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.shadowCast = true;
    mesh.userData.shadowReceive = true;
    g.add(mesh);
  }

  return g;
}
