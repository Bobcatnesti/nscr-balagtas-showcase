import * as THREE from "three";

/**
 * Cab end face for the Tc cars, in the spirit of the J-TREC Sustina /
 * E233–E235 commuter family: large windshield in a black surround,
 * destination LED above it, twin lamp clusters, coupler cover and a
 * slanted lower skirt. Local +X points out of the train end;
 * the caller rotates the group by PI for the trailing cab.
 *
 * @param {boolean} isLeading true for the +X (Malolos-bound) front cab.
 */
export function buildCabFront(geos, mats, isLeading) {
  const g = new THREE.Group();
  g.name = isLeading ? "cab-front" : "cab-rear";

  const lampMat = isLeading ? mats.headlight : mats.tail;
  const drlMat = isLeading ? mats.headlight : mats.tail;
  const smallLampMat = isLeading ? mats.markerOrange : mats.tail;

  const add = (geo, mat, x, y, z, opts = {}) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (opts.rx || opts.ry || opts.rz) m.rotation.set(opts.rx || 0, opts.ry || 0, opts.rz || 0);
    m.castShadow = opts.cast ?? true;
    m.receiveShadow = opts.receive ?? true;
    m.userData.shadowCast = m.castShadow;
    m.userData.shadowReceive = m.receiveShadow;
    if (opts.renderOrder) m.renderOrder = opts.renderOrder;
    g.add(m);
    return m;
  };

  // Face plate and the diagonal livery band sweeping across it.
  add(geos.frontFace, mats.stainless, 0.015, 2.24, 0);
  add(geos.frontBand, mats.liveryPlain, 0.045, 0, 0, { cast: false });

  // Eagle emblem centred on the band.
  add(geos.eaglePlane, mats.frontAssets.eagle, 0.075, 1.66, 0, { cast: false, receive: false, renderOrder: 4 });

  // Windshield: black surround, glass, wipers.
  add(geos.windshieldSurround, mats.blackRubber, 0.05, 2.82, 0, { cast: false });
  add(geos.windshieldGlass, mats.glass, 0.068, 2.82, 0, { cast: false, receive: false });
  for (const s of [-1, 1]) {
    add(geos.wiper, mats.blackRubber, 0.095, 2.60, s * 0.52, { cast: false, rx: -s * 0.55 });
  }

  // Destination LED above the windshield.
  add(geos.unitBox, mats.blackRubber, 0.045, 3.44, 0, { cast: false });
  // (scale the unit box housing via a dedicated mesh below)
  const ledHousing = g.children[g.children.length - 1];
  ledHousing.scale.set(0.08, 0.30, 1.30);
  add(geos.ledPlane, mats.frontAssets.led, 0.09, 3.44, 0, { cast: false, receive: false });

  // Sustina script centred below the windshield.
  add(geos.sustinaPlane, mats.frontAssets.sustina, 0.06, 2.13, 0, { cast: false, receive: false, renderOrder: 4 });

  // Lamp clusters: housing, DRL strip, main + marker lamps with rims.
  for (const s of [-1, 1]) {
    const housing = add(geos.unitBox, mats.blackRubber, 0.05, 2.02, s * 0.99, { cast: false });
    housing.scale.set(0.10, 0.44, 0.66);
    const drl = add(geos.unitBox, drlMat, 0.105, 2.19, s * 0.99, { cast: false, receive: false });
    drl.scale.set(0.03, 0.05, 0.52);
    add(geos.lampMain, lampMat, 0.105, 2.01, s * 0.85, { cast: false, receive: false });
    add(geos.lampRim, mats.underDark, 0.125, 2.01, s * 0.85, { cast: false, receive: false });
    add(geos.lampSmall, smallLampMat, 0.105, 2.01, s * 1.14, { cast: false, receive: false });
  }

  // Coupler cover with the set-number plate.
  const coverBorder = add(geos.unitBox, mats.blackRubber, 0.05, 1.02, 0);
  coverBorder.scale.set(0.10, 0.62, 1.04);
  const cover = add(geos.unitBox, mats.liveryDarkPlain, 0.085, 1.02, 0);
  cover.scale.set(0.12, 0.54, 0.94);
  add(geos.numberPlane, mats.frontAssets.numberPlate, 0.15, 1.03, 0, { cast: false, receive: false });

  // Slanted lower skirt.
  add(geos.unitBox, mats.blackRubber, 0.02, 0.66, 0, { rz: -0.16 }).scale.set(0.14, 0.55, 2.62);

  // Cab mirrors on stalks at the front corners.
  for (const s of [-1, 1]) {
    const stalk = add(geos.unitBox, mats.underDark, 0.10, 2.96, s * 1.50, { cast: false });
    stalk.scale.set(0.04, 0.04, 0.30);
    const head = add(geos.unitBox, mats.blackRubber, 0.13, 2.90, s * 1.63, { cast: false });
    head.scale.set(0.05, 0.30, 0.17);
  }

  return g;
}
