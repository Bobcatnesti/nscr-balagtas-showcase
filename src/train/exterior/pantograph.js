import * as THREE from "three";

/**
 * Single-arm (Z-frame) pantograph for the motor cars, built around
 * the origin at roof level. The contact strip lands at local
 * y ≈ 1.52 m, i.e. ≈ 5.18 m above rail against the 5.2 m wire.
 */
export function buildPantograph(geos, mats) {
  const g = new THREE.Group();
  g.name = "pantograph";

  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    m.userData.shadowCast = true;
    m.userData.shadowReceive = true;
    g.add(m);
    return m;
  };

  // Base frame + insulators.
  add(geos.pantoBase, mats.pantoMat, 0, 0.10, 0);
  for (const sx of [-0.55, 0.55]) {
    for (const sz of [-0.40, 0.40]) {
      add(geos.insulator, mats.insulatorMat, sx, 0.02, sz);
    }
  }

  // Side frames (two parallel single arms at z = ±0.42).
  // Lower arm leans forward, upper arm returns to the head.
  for (const sz of [-0.42, 0.42]) {
    add(geos.pantoArmLower, mats.pantoMat, -0.20, 0.66, sz, 0, 0, -0.52);
    add(geos.pantoArmUpper, mats.pantoMat, 0.16, 1.24, sz, 0, 0, 0.38);
    // Secondary link rod.
    add(geos.pantoLink, mats.pantoMat, -0.42, 0.90, sz, 0, 0, 0.62);
    // Joints.
    add(geos.pantoJoint, mats.underDark, -0.50, 0.18, sz, Math.PI / 2, 0, 0);
    add(geos.pantoJoint, mats.underDark, 0.10, 1.16, sz, Math.PI / 2, 0, 0);
  }

  // Cross rods tying the side frames together.
  add(geos.pantoRodZ, mats.pantoMat, -0.50, 0.18, 0);
  add(geos.pantoRodZ, mats.pantoMat, 0.10, 1.16, 0);

  // Head support + contact strip + end horns.
  for (const sz of [-0.42, 0.42]) {
    add(geos.pantoLink, mats.pantoMat, -0.02, 1.42, sz, 0, 0, 0.25);
  }
  add(geos.pantoRodZ, mats.pantoMat, -0.04, 1.44, 0);
  add(geos.pantoStrip, mats.carbonMat, -0.04, 1.52, 0);
  for (const s of [-1, 1]) {
    add(geos.pantoHorn, mats.carbonMat, -0.04, 1.49, s * 0.98, s * 0.55, 0, 0);
  }

  return g;
}
