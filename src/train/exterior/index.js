import * as THREE from "three";
import { QUALITY, TRAIN, TRACK } from "../../core/config.js";
import { SIDE_SEAM_X } from "./livery.js";
import { createSharedGeometries } from "./geometry.js";
import { createExteriorMaterials, makeFallbackEnvironmentTexture } from "./materials.js";
import { buildPantograph } from "./pantograph.js";
import { buildCabFront } from "./cabfront.js";
import { addBogies } from "./bogies.js";

/**
 * PNR EM1000 (EM1001) exterior for the NSCR Balagtas showcase.
 *
 * Formation Tc–M–M–T–T–M–M–Tc, 8 cars at 20 m pitch (160 m total),
 * 19.5 m bodies, four 1.3 m sliding-plug doors per side.
 *
 * Everything is procedural: a swept-profile stainless carbody shared
 * by all cars, CanvasTexture livery/decals (see livery.js — the eagle
 * motif is a simplified geometric treatment, recorded as illustrative),
 * and InstancedMeshes for windows, bogie parts, roof gear and the
 * 128 moving door leaves. No external models, textures or dependencies.
 *
 * Accurate (Tier A): dimensions, formation, door count/width, roof and
 * underfloor equipment layout, cab-face arrangement, fleet markings.
 * Illustrative (Tier B): exact swoosh artwork / eagle shape, interior
 * glimpsed through open doors, small equipment-box placement.
 */

// Car-local X of body centres in train space (20 m pitch).
const CAR_CENTRES = TRAIN.consist.map((_, i) => -TRAIN.length / 2 + TRAIN.carLength / 2 + i * TRAIN.carLength);
const DOOR_OFFSETS = [-6.45, -2.15, 2.15, 6.45];
const DOOR_Y = TRAIN.floorHeight + TRAIN.doorHeight / 2; // 2.10
const SIDE_Z = TRAIN.width / 2; // 1.475
const SEAM_X = SIDE_SEAM_X;
// Car-local X spans between door apertures (edges at door centre ±0.65),
// used to segment wall panels, rub strips and the cantrail so nothing
// bridges an open doorway.
const WALL_SEGMENTS_X = [[-9.65, -7.10], [-5.80, -2.80], [-1.50, 1.50], [2.80, 5.80], [7.10, 9.65]];
const inDoorX = (x, pad = 0) => DOOR_OFFSETS.some((d) => Math.abs(x - d) < 0.65 + pad);

const _dummy = new THREE.Object3D();
const _qIdentity = new THREE.Quaternion();
const _qRotY180 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
const _qSpin = new THREE.Quaternion();
const _Z_AXIS = new THREE.Vector3(0, 0, 1);
const _X_AXIS = new THREE.Vector3(1, 0, 0);

function shadowify(obj, cast, receive) {
  obj.castShadow = cast;
  obj.receiveShadow = receive;
  obj.userData.shadowCast = cast;
  obj.userData.shadowReceive = receive;
  return obj;
}

function pushEntry(list, x, y, z, extra = {}) {
  list.push({ x, y, z, ...extra });
}

/**
 * Cabin interior for one car (train-group coordinates). Everything is
 * instanced by the caller: floor/ceiling/end walls, segmented side
 * walls that stop at the door apertures, transverse 2+2 seat benches
 * in the bays between doors, grab poles and ceiling straps.
 */
function addInterior(collectors, centreX) {
  // Floor (top at floor height 1.15), ceiling (3.08) and end walls.
  pushEntry(collectors.interiorFloors, centreX, 1.12, 0, { sx: 19.3, sy: 0.06, sz: 2.8 });
  pushEntry(collectors.interiorCeilings, centreX, 3.08, 0, { rx: Math.PI / 2, sx: 19.3, sy: 2.8 });
  for (const endSign of [-1, 1]) {
    pushEntry(collectors.interiorEnds, centreX + endSign * 9.62, 2.115, 0, {
      ry: endSign < 0 ? Math.PI / 2 : -Math.PI / 2,
      sx: 2.8, sy: 1.93
    });
  }
  // Side walls in the segments between doors, facing into the cabin.
  for (const side of [-1, 1]) {
    for (const [x0, x1] of WALL_SEGMENTS_X) {
      pushEntry(collectors.interiorWalls, centreX + (x0 + x1) / 2, 2.115, side * 1.40, {
        ry: side > 0 ? Math.PI : 0,
        sx: x1 - x0, sy: 1.93
      });
    }
  }
  // Warm ceiling light strips + longitudinal grab rails with straps.
  for (const s of [-1, 1]) {
    pushEntry(collectors.lightStrips, centreX, 3.065, s * 0.45, { sx: 18.6, sy: 0.025, sz: 0.20 });
    pushEntry(collectors.ceilingRails, centreX, 2.80, s * 0.38, { sx: 17.8 });
    let strapIdx = 0;
    for (let x = -8.55; x <= 8.6; x += 0.9, strapIdx++) {
      pushEntry(collectors.straps, centreX + x, 2.66, s * 0.38, { rz: strapIdx % 2 ? 0.07 : -0.07 });
    }
  }
  // Transverse seat benches in each bay between the doors, alternating
  // facing direction row by row; poles at row ends and door corners.
  const bays = [-4.3, 0, 4.3];
  bays.forEach((bay, bayIdx) => {
    for (const side of [-1, 1]) {
      for (const px of [-1.15, 1.15]) {
        pushEntry(collectors.poles, centreX + bay + px, 2.115, side * 0.40, { sy: 1.93 });
      }
    }
    [-0.55, 0.55].forEach((rowOff, rowIdx) => {
      const facing = (bayIdx * 2 + rowIdx) % 2 === 0 ? 1 : -1;
      const rowX = bay + rowOff;
      for (const side of [-1, 1]) {
        const benchZ = side * 0.92;
        pushEntry(collectors.seatCushions, centreX + rowX, 1.62, benchZ);
        pushEntry(collectors.seatBacks, centreX + rowX - facing * 0.27, 1.97, benchZ, { rz: facing * 0.10 });
        for (const hz of [-0.25, 0.25]) {
          pushEntry(collectors.seatHeadrests, centreX + rowX - facing * 0.33, 2.32, benchZ + hz, { rz: facing * 0.10 });
        }
        pushEntry(collectors.seatPedestals, centreX + rowX, 1.37, benchZ);
      }
    });
  });
  for (const doorX of DOOR_OFFSETS) {
    for (const side of [-1, 1]) {
      for (const px of [-0.55, 0.55]) {
        pushEntry(collectors.poles, centreX + doorX + px, 2.115, side * 1.24, { sy: 1.93 });
      }
    }
  }
}

/** Transverse roof seams following the body shoulder profile, plus the
 *  twin cable ducts that run along both shoulders. */
function addRoofDetail(collectors, centreX) {
  const halfProfile = [
    [0, 3.655], [0.72, 3.655], [1.20, 3.56], [1.43, 3.32]
  ];
  for (const sx of SEAM_X) {
    for (const sign of [-1, 1]) {
      for (let i = 0; i < halfProfile.length - 1; i++) {
        const [z1, y1] = halfProfile[i];
        const [z2, y2] = halfProfile[i + 1];
        const a = z1 * sign;
        const b = z2 * sign;
        const dz = b - a;
        const dy = y2 - y1;
        const len = Math.hypot(dz, dy);
        let nz = dy / len;
        let ny = -dz / len;
        if (nz < 0) { nz = -nz; ny = -ny; }
        pushEntry(collectors.roofSeams, centreX + sx, (y1 + y2) / 2 + ny * 0.007, (a + b) / 2 + nz * 0.007, {
          rx: Math.atan2(dz, dy),
          sx: 0.018, sy: len + 0.01, sz: 0.010
        });
      }
    }
  }
  for (const sign of [-1, 1]) {
    const dz = 0.48 * sign;
    const dy = -0.095;
    const len = Math.hypot(dz, dy);
    let nz = dy / len;
    let ny = -dz / len;
    if (nz < 0) { nz = -nz; ny = -ny; }
    pushEntry(collectors.cableDucts, centreX, 3.6075 + ny * 0.012, sign * 0.96 + nz * 0.012, {
      rx: Math.atan2(-dy, dz),
      sx: 17.6, sy: 0.045, sz: 0.16
    });
  }
}

/**
 * @param {THREE.Scene} scene
 * @param {import("../../core/contracts.js").SimState} state
 */
export function createTrain(scene, state) {
  const group = new THREE.Group();
  group.name = "EM1001";
  group.position.set(state?.distance ?? 400, 0, TRACK.northboundZ);
  scene.add(group);

  // Stainless PBR needs an environment. The main app already sets a
  // RoomEnvironment; only fall back to a tiny procedural sky if absent
  // (e.g. the standalone dev page).
  let ownedEnvironment = null;
  if (!scene.environment) {
    ownedEnvironment = makeFallbackEnvironmentTexture();
    scene.environment = ownedEnvironment;
  }

  const geos = createSharedGeometries();
  const mats = createExteriorMaterials();

  const collectors = {
    windows: [],
    windowFrames: [],
    thresholds: [],
    thresholdEdges: [],
    seams: [],
    rivets: [],
    stripsLight: [],
    stripsDark: [],
    roofSeams: [],
    cableDucts: [],
    acVents: [],
    doorJambs: [],
    doorHeaders: [],
    doorTracks: [],
    headerSigns: [],
    doorIndicators: [],
    interiorWalls: [],
    interiorEnds: [],
    interiorFloors: [],
    interiorCeilings: [],
    lightStrips: [],
    seatCushions: [],
    seatBacks: [],
    seatHeadrests: [],
    seatPedestals: [],
    poles: [],
    straps: [],
    ceilingRails: [],
    motors: [],
    gearboxes: [],
    calipers: [],
    sandBoxes: [],
    tankBands: [],
    underBeams: [],
    boxLids: [],
    conduits: [],
    warningDecals: [],
    crewGlass: [],
    carNumbers: Array.from({ length: TRAIN.carCount }, () => []),
    wheels: [],
    wheelFaces: [],
    hubs: [],
    brakeDiscs: [],
    bogieFrames: [],
    bogieSides: [],
    axleBoxes: [],
    springs: [],
    dampers: [],
    acPods: [],
    acPlinths: [],
    acFans: [],
    acFanHubs: [],
    reservoirs: [],
    skirts: [],
    roofWalks: [],
    antennaFins: [],
    antennaDomes: [],
    coolingFins: []
  };

  const leavesInner = [];
  const leavesOuter = [];
  const leavesAll = [];

  const pushPassengerWindows = (carCentreX, carIndex, cabDir) => {
    const type = TRAIN.consist[carIndex];
    for (const side of [-1, 1]) {
      const ry = side > 0 ? 0 : Math.PI;
      const zFrame = side * (SIDE_Z + 0.007);
      const zGlass = side * (SIDE_Z + 0.016);
      const addWin = (lx, w, h, y) => {
        pushEntry(collectors.windowFrames, carCentreX + lx, y, zFrame, { ry, sx: w * 1.10, sy: h * 1.14 });
        pushEntry(collectors.windows, carCentreX + lx, y, zGlass, { ry, sx: w, sy: h });
      };

      // End-bay windows (the cab end of a Tc carries the crew door instead).
      for (const endSign of [-1, 1]) {
        const isCabEnd = type === "Tc" && endSign === cabDir;
        if (isCabEnd) addWin(endSign * 8.95, 0.50, 0.72, 2.64);
        else addWin(endSign * 8.35, 1.60, 0.82, 2.72);
      }
      // Paired picture windows between the passenger doors.
      for (const bay of [-4.3, 0, 4.3]) {
        addWin(bay - 0.66, 1.08, 0.82, 2.72);
        addWin(bay + 0.66, 1.08, 0.82, 2.72);
      }
    }
  };

  for (let i = 0; i < TRAIN.carCount; i++) {
    const type = TRAIN.consist[i];
    const centreX = CAR_CENTRES[i];
    const cabDir = i === 0 ? -1 : i === TRAIN.carCount - 1 ? 1 : 0;

    const car = new THREE.Group();
    car.name = `car-${i + 1}-${type}`;
    car.position.x = centreX;
    group.add(car);

    // --- Carbody ---
    const body = shadowify(new THREE.Mesh(geos.body, mats.stainless), true, true);
    car.add(body);

    // --- Livery decals + crew door + doorways + door leaves data ---
    for (const side of [-1, 1]) {
      const isCabCar = type === "Tc";
      let decalMat;
      if (!isCabCar) decalMat = mats.sideDecals.mid;
      else if (i === TRAIN.carCount - 1) decalMat = side > 0 ? mats.sideDecals.cabRight : mats.sideDecals.cabLeft;
      else decalMat = side > 0 ? mats.sideDecals.cabLeft : mats.sideDecals.cabRight;

      const decal = new THREE.Mesh(geos.sideDecal, decalMat);
      decal.position.set(0, 2.15, side * (SIDE_Z + 0.012));
      if (side < 0) decal.rotation.y = Math.PI;
      decal.renderOrder = 3;
      shadowify(decal, false, true);
      car.add(decal);

      for (const doorX of DOOR_OFFSETS) {
        // Threshold step + yellow nosing edge.
        pushEntry(collectors.thresholds, centreX + doorX, TRAIN.floorHeight - 0.02, side * (SIDE_Z + 0.045), {
          sx: TRAIN.doorWidth + 0.06,
          sy: 0.05,
          sz: 0.24
        });
        pushEntry(collectors.thresholdEdges, centreX + doorX, TRAIN.floorHeight + 0.012, side * (SIDE_Z + 0.135), {
          sx: TRAIN.doorWidth,
          sy: 0.014,
          sz: 0.05
        });
        // Door frame: rubber jambs both sides (cover the shell aperture
        // edge), a stainless header, sliding track above with standoffs,
        // a low floor guide, the interior header sign and the exterior
        // door indicator lamp (animated with the door fraction).
        for (const js of [-1, 1]) {
          pushEntry(collectors.doorJambs, centreX + doorX + js * 0.685, DOOR_Y, side * (SIDE_Z - 0.007), {
            sx: 0.09, sy: 1.94, sz: 0.075
          });
          pushEntry(collectors.doorTracks, centreX + doorX + js * 0.88, 3.115, side * (SIDE_Z + 0.0), {
            sx: 0.05, sy: 0.035, sz: 0.05
          });
        }
        pushEntry(collectors.doorHeaders, centreX + doorX, 3.02, side * (SIDE_Z - 0.013), {
          sx: 1.46, sy: 0.22, sz: 0.11
        });
        pushEntry(collectors.doorTracks, centreX + doorX, 3.115, side * (SIDE_Z + 0.020), {
          sx: 1.98, sy: 0.035, sz: 0.025
        });
        pushEntry(collectors.doorTracks, centreX + doorX, TRAIN.floorHeight + 0.02, side * (SIDE_Z + 0.040), {
          sx: TRAIN.doorWidth + 0.55, sy: 0.028, sz: 0.03
        });
        pushEntry(collectors.headerSigns, centreX + doorX, 2.98, side * (SIDE_Z - 0.074), {
          ry: side > 0 ? Math.PI : 0,
          sx: 1.05, sy: 0.20
        });
        pushEntry(collectors.doorIndicators, centreX + doorX, 3.09, side * (SIDE_Z + 0.047), {
          sx: 0.20, sy: 0.055, sz: 0.025
        });
        pushEntry(collectors.warningDecals, centreX + doorX + 0.95, 1.52, side * (SIDE_Z + 0.019), {
          ry: side > 0 ? 0 : Math.PI,
          sx: 0.22, sy: 0.22
        });
        // Two sliding leaves (0.66 m wide, centres ±0.33 from the door
        // centre so they meet the jambs with no gap when closed).
        for (const leafSign of [-1, 1]) {
          const entry = {
            x: centreX + doorX + leafSign * 0.33,
            side,
            sign: leafSign
          };
          leavesAll.push(entry);
          if (Math.abs(doorX) > 4) leavesOuter.push(entry);
          else leavesInner.push(entry);
        }
      }

      // Crew door on the cab end of Tc cars, with a real glass pane over
      // the painted recess.
      if (type === "Tc") {
        const crew = shadowify(new THREE.Mesh(geos.crewDoor, mats.crewDoor), false, true);
        crew.position.set(cabDir * 8.95, 2.12, side * (SIDE_Z + 0.018));
        if (side < 0) crew.rotation.y = Math.PI;
        car.add(crew);
        pushEntry(collectors.crewGlass, centreX + cabDir * 8.95, 2.64, side * (SIDE_Z + 0.053), {
          ry: side > 0 ? 0 : Math.PI,
          sx: 0.50, sy: 0.72
        });
      }

      // Per-car fleet number low on the band near the inner end.
      pushEntry(collectors.carNumbers[i], centreX - 8.95, 1.70, side * (SIDE_Z + 0.019), {
        ry: side > 0 ? 0 : Math.PI,
        sx: 0.95, sy: 0.24
      });
    }

    pushPassengerWindows(centreX, i, cabDir);

    // --- Cabin interior (real geometry behind the door apertures) ---
    addInterior(collectors, centreX);

    // --- Side skin detail: panel seams, rivets, rub/sill strips, cantrail ---
    for (const side of [-1, 1]) {
      const ry = side > 0 ? 0 : Math.PI;
      for (const sx of SEAM_X) {
        pushEntry(collectors.seams, centreX + sx, 2.11, side * (SIDE_Z + 0.0155), {
          sx: 0.016, sy: 1.76, sz: 0.008
        });
        for (let y = 1.45; y < 2.95; y += 0.32) {
          pushEntry(collectors.rivets, centreX + sx + 0.055, y, side * (SIDE_Z + 0.018), { ry });
        }
      }
      for (const sx of [-2.3, 0, 2.3]) {
        pushEntry(collectors.seams, centreX + sx, 0.82, side * 1.325, { sx: 0.016, sy: 0.40, sz: 0.008 });
      }
      for (const [x0, x1] of WALL_SEGMENTS_X) {
        const mid = centreX + (x0 + x1) / 2;
        const len = x1 - x0;
        pushEntry(collectors.stripsLight, mid, 1.24, side * (SIDE_Z + 0.015), { sx: len, sy: 0.045, sz: 0.018 });
        pushEntry(collectors.stripsLight, mid, 2.26, side * (SIDE_Z + 0.015), { sx: len, sy: 0.035, sz: 0.016 });
        pushEntry(collectors.stripsLight, mid, 2.96, side * (SIDE_Z + 0.015), { sx: len, sy: 0.030, sz: 0.014 });
        pushEntry(collectors.stripsDark, mid, 3.045, side * (SIDE_Z + 0.003), { sx: len, sy: 0.055, sz: 0.030 });
      }
      for (let x = -9.55; x < 9.6; x += 0.32) {
        if (inDoorX(x, 0.12)) continue;
        pushEntry(collectors.rivets, centreX + x, 1.37, side * (SIDE_Z + 0.018), { ry });
        pushEntry(collectors.rivets, centreX + x, 2.90, side * (SIDE_Z + 0.018), { ry });
      }
    }

    // --- Roof seams following the shoulder profile + cable ducts ---
    addRoofDetail(collectors, centreX);

    // --- Roof: walkway, AC pods + fans, antennae ---
    pushEntry(collectors.roofWalks, centreX, TRAIN.roofHeight + 0.012, 0);
    for (const acX of [-4.6, 4.6]) {
      pushEntry(collectors.acPlinths, centreX + acX, TRAIN.roofHeight + 0.01, 0);
      pushEntry(collectors.acPods, centreX + acX, TRAIN.roofHeight + 0.20, 0);
      for (const s of [-1, 1]) {
        pushEntry(collectors.acVents, centreX + acX, TRAIN.roofHeight + 0.22, s * 0.935);
      }
      for (const fx of [-0.75, 0.75]) {
        pushEntry(collectors.acFans, centreX + acX + fx, TRAIN.roofHeight + 0.385, 0);
        pushEntry(collectors.acFanHubs, centreX + acX + fx, TRAIN.roofHeight + 0.40, 0);
      }
    }
    if (type === "Tc") {
      pushEntry(collectors.antennaFins, centreX + cabDir * 7.9, TRAIN.roofHeight + 0.13, 0.35);
      pushEntry(collectors.antennaFins, centreX - cabDir * 7.9, TRAIN.roofHeight + 0.13, -0.35);
      pushEntry(collectors.antennaDomes, centreX + cabDir * 6.9, TRAIN.roofHeight + 0.02, -0.45);
    } else {
      pushEntry(collectors.antennaFins, centreX + 8.6, TRAIN.roofHeight + 0.13, 0.55, { sx: 0.6, sy: 0.8, sz: 0.7 });
    }

    // --- Pantograph on motor cars ---
    if (type === "M") {
      const panto = buildPantograph(geos, mats);
      panto.position.set(0, TRAIN.roofHeight + 0.01, 0);
      car.add(panto);
    }

    // --- Bogies + underfloor ---
    addBogies(collectors, centreX);
    addUnderfloor(car, type, centreX, geos, mats, collectors);

    // --- Side skirts between the bogies ---
    for (const side of [-1, 1]) {
      pushEntry(collectors.skirts, centreX, 0.82, side * 1.29, { sx: 6.9, sy: 0.44, sz: 0.06 });
    }

    // --- Cab front on the Tc ends ---
    if (type === "Tc") {
      const front = buildCabFront(geos, mats, cabDir > 0);
      front.position.x = cabDir * (TRAIN.bodyLength / 2);
      if (cabDir < 0) front.rotation.y = Math.PI;
      car.add(front);
    }
  }

  // --- Inter-car gangways + couplers ---
  for (let i = 0; i < TRAIN.carCount - 1; i++) {
    const gapX = (CAR_CENTRES[i] + CAR_CENTRES[i + 1]) / 2;
    const bellows = shadowify(new THREE.Mesh(geos.gangway, mats.blackRubber), true, true);
    bellows.position.set(gapX, 2.18, 0);
    group.add(bellows);
    for (const off of [-0.17, 0.17]) {
      const rib = shadowify(new THREE.Mesh(geos.gangwayRib, mats.blackRubber), true, true);
      rib.position.set(gapX + off, 2.18, 0);
      group.add(rib);
    }
    const coupler = shadowify(new THREE.Mesh(geos.coupler, mats.underDark), false, true);
    coupler.position.set(gapX, 0.98, 0);
    group.add(coupler);
  }

  // --- Turn collector arrays into InstancedMeshes ---
  const inst = (geo, mat, entries, { cast = false, receive = true } = {}) => {
    if (!entries.length) return null;
    const mesh = new THREE.InstancedMesh(geo, mat, entries.length);
    entries.forEach((e, idx) => {
      _dummy.position.set(e.x, e.y, e.z);
      _dummy.rotation.set(e.rx || 0, e.ry || 0, e.rz || 0);
      _dummy.scale.set(e.sx ?? 1, e.sy ?? 1, e.sz ?? 1);
      _dummy.updateMatrix();
      mesh.setMatrixAt(idx, _dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    shadowify(mesh, cast, receive);
    group.add(mesh);
    return mesh;
  };

  inst(geos.windowUnit, mats.rubberSeal, collectors.windowFrames, { receive: false });
  inst(geos.windowUnit, mats.sideGlass, collectors.windows, { receive: false });
  inst(geos.windowUnit, mats.glass, collectors.crewGlass, { receive: false });
  inst(geos.unitBox, mats.underDark, collectors.thresholds, {});
  inst(geos.unitBox, mats.thresholdEdgeMat, collectors.thresholdEdges, { receive: false });
  inst(geos.unitBox, mats.rubberSeal, collectors.doorJambs, {});
  inst(geos.unitBox, mats.stainlessDark, collectors.doorHeaders, {});
  inst(geos.unitBox, mats.underDark, collectors.doorTracks, {});
  inst(geos.unitPlane, mats.headerSign, collectors.headerSigns, { receive: false });
  inst(geos.unitBox, mats.doorIndicator, collectors.doorIndicators, { receive: false });
  inst(geos.unitBox, mats.seamMat, collectors.seams, {});
  const rivetMesh = inst(geos.rivet, mats.seamMat, collectors.rivets, { receive: false });
  inst(geos.unitBox, mats.stainlessDark, collectors.stripsLight, {});
  inst(geos.unitBox, mats.seamMat, collectors.stripsDark, {});
  const roofSeamMesh = inst(geos.unitBox, mats.stainlessDark, collectors.roofSeams, {});
  inst(geos.unitBox, mats.underDark, collectors.cableDucts, {});
  inst(geos.acVent, mats.acFanMat, collectors.acVents, { cast: true });
  const warningMesh = inst(geos.unitPlane, mats.warningDecal, collectors.warningDecals, { receive: false });
  if (warningMesh) warningMesh.renderOrder = 4;
  // Cabin interior (no shadow casting/receiving: lit by hemisphere,
  // emissive maps and the two animated point lights below).
  inst(geos.unitPlane, mats.interiorWall, collectors.interiorWalls, { receive: false });
  inst(geos.unitPlane, mats.interiorEnd, collectors.interiorEnds, { receive: false });
  inst(geos.unitBox, mats.interiorFloor, collectors.interiorFloors, { receive: false });
  inst(geos.unitPlane, mats.interiorCeiling, collectors.interiorCeilings, { receive: false });
  inst(geos.unitBox, mats.lightStripMat, collectors.lightStrips, { receive: false });
  inst(geos.seatCushion, mats.seatMat, collectors.seatCushions, { receive: false });
  inst(geos.seatBack, mats.seatBackMat, collectors.seatBacks, { receive: false });
  const headrestMesh = inst(geos.seatHeadrest, mats.seatBackMat, collectors.seatHeadrests, { receive: false });
  inst(geos.seatPedestal, mats.underDark, collectors.seatPedestals, { receive: false });
  inst(geos.pole, mats.poleMat, collectors.poles, { receive: false });
  const strapMesh = inst(geos.strap, mats.strapMat, collectors.straps, { receive: false });
  inst(geos.conduit, mats.poleMat, collectors.ceilingRails, { receive: false });
  inst(geos.wheel, mats.wheelMat, collectors.wheels, { cast: true });
  const wheelFaceMesh = inst(geos.wheelFace, mats.wheelFace, collectors.wheelFaces, { cast: true, receive: false });
  inst(geos.hub, mats.underDark, collectors.hubs, { cast: true });
  inst(geos.brakeDisc, mats.brakeMat, collectors.brakeDiscs, { cast: true });
  inst(geos.bogieFrame, mats.bogieMat, collectors.bogieFrames, { cast: true });
  inst(geos.bogieSide, mats.bogieMat, collectors.bogieSides, { cast: true });
  inst(geos.axleBox, mats.underDark, collectors.axleBoxes, { cast: true });
  inst(geos.spring, mats.blackRubber, collectors.springs, { cast: true });
  inst(geos.damper, mats.bogieMat, collectors.dampers, { cast: true });
  inst(geos.acPlinth, mats.acMat, collectors.acPlinths, { cast: true });
  inst(geos.acPod, mats.acMat, collectors.acPods, { cast: true });
  inst(geos.acFan, mats.acFanMat, collectors.acFans, { cast: true });
  inst(geos.acHub, mats.underDark, collectors.acFanHubs, { cast: true });
  inst(geos.reservoir, mats.underDark, collectors.reservoirs, { cast: true });
  inst(geos.unitBox, mats.skirtMat, collectors.skirts, { cast: true });
  inst(geos.roofWalk, mats.underDark, collectors.roofWalks, {});
  inst(geos.antennaFin, mats.acMat, collectors.antennaFins, { cast: true });
  inst(geos.antennaDome, mats.acMat, collectors.antennaDomes, { cast: true });
  inst(geos.coolingFin, mats.underDark, collectors.coolingFins, {});
  inst(geos.motor, mats.bogieMat, collectors.motors, { cast: true });
  inst(geos.gearbox, mats.underDark, collectors.gearboxes, { cast: true });
  inst(geos.caliper, mats.brakeMat, collectors.calipers, { cast: true });
  const sandBoxMesh = inst(geos.sandBox, mats.underDark, collectors.sandBoxes, { cast: true });
  inst(geos.tankBand, mats.underDark, collectors.tankBands, {});
  inst(geos.unitBox, mats.underDark, collectors.underBeams, {});
  inst(geos.unitBox, mats.stainlessDark, collectors.boxLids, {});
  inst(geos.conduit, mats.blackRubber, collectors.conduits, {});
  for (let ci = 0; ci < TRAIN.carCount; ci++) {
    const nm = inst(geos.unitPlane, mats.carNumberMats[ci], collectors.carNumbers[ci], { receive: false });
    if (nm) nm.renderOrder = 4;
  }

  // Quality LOD registry: medium hides the finest detail, low hides a
  // bit more (interior lights are switched off separately in
  // setQuality). Everything removed is cosmetic only.
  const lodMediumHidden = [rivetMesh, strapMesh, headrestMesh, warningMesh, roofSeamMesh].filter(Boolean);
  const lodLowHidden = [sandBoxMesh].filter(Boolean);

  // --- Moving door leaves (two InstancedMeshes so inner/outer artwork aligns) ---
  const leafMeshInner = new THREE.InstancedMesh(geos.doorLeaf, mats.doorLeafInner, leavesInner.length);
  const leafMeshOuter = new THREE.InstancedMesh(geos.doorLeaf, mats.doorLeafOuter, leavesOuter.length);
  const doorWindowMesh = new THREE.InstancedMesh(geos.windowUnit, mats.glass, leavesAll.length);
  const doorFrameMesh = new THREE.InstancedMesh(geos.windowUnit, mats.rubberSeal, leavesAll.length);
  const doorSealMesh = new THREE.InstancedMesh(geos.doorSeal, mats.rubberSeal, leavesAll.length);
  for (const m of [leafMeshInner, leafMeshOuter, doorWindowMesh, doorFrameMesh, doorSealMesh]) {
    shadowify(m, false, true);
    group.add(m);
  }
  doorWindowMesh.userData.shadowCast = false;
  doorFrameMesh.userData.shadowCast = false;

  function updateDoorLeaves(fraction) {
    const f = Math.min(1, Math.max(0, fraction || 0));
    // Plug doors pop outward first (fully out by f≈0.33), then slide;
    // that staging keeps the leaf clear of jambs/header/track at every
    // intermediate fraction.
    const pRaw = Math.min(1, f * 3);
    const popT = pRaw * pRaw * (3 - 2 * pRaw);
    const pop = 0.055 * popT;
    const slide = 0.68 * f;
    const applyLeaves = (mesh, data) => {
      data.forEach((e, idx) => {
        _dummy.position.set(
          e.x + e.sign * slide,
          DOOR_Y,
          e.side * (SIDE_Z + 0.032 + pop)
        );
        _dummy.quaternion.copy(e.side > 0 ? _qIdentity : _qRotY180);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        mesh.setMatrixAt(idx, _dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    };
    applyLeaves(leafMeshInner, leavesInner);
    applyLeaves(leafMeshOuter, leavesOuter);

    leavesAll.forEach((e, idx) => {
      const leafX = e.x + e.sign * slide;
      const centreZ = e.side * (SIDE_Z + 0.032 + pop);
      _dummy.quaternion.copy(e.side > 0 ? _qIdentity : _qRotY180);
      // Centre meeting seal: offset 12 mm toward its own leaf from the
      // meeting edge so the pair abuts without overlapping faces.
      _dummy.position.set(leafX - e.sign * 0.318, DOOR_Y, centreZ);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      doorSealMesh.setMatrixAt(idx, _dummy.matrix);
      // Window frame bead sits on the leaf face, glass just proud of it.
      _dummy.position.set(leafX, DOOR_Y + 0.42, centreZ + e.side * 0.0315);
      _dummy.scale.set(0.54, 0.94, 1);
      _dummy.updateMatrix();
      doorFrameMesh.setMatrixAt(idx, _dummy.matrix);
      _dummy.position.set(leafX, DOOR_Y + 0.42, centreZ + e.side * 0.0375);
      _dummy.scale.set(0.48, 0.86, 1);
      _dummy.updateMatrix();
      doorWindowMesh.setMatrixAt(idx, _dummy.matrix);
    });
    doorWindowMesh.instanceMatrix.needsUpdate = true;
    doorFrameMesh.instanceMatrix.needsUpdate = true;
    doorSealMesh.instanceMatrix.needsUpdate = true;
  }
  updateDoorLeaves(0);

  function updateWheelFaces(distance) {
    if (!wheelFaceMesh) return;
    const angle = -distance / 0.43;
    collectors.wheelFaces.forEach((e, idx) => {
      _dummy.position.set(e.x, e.y, e.z);
      _dummy.quaternion.copy(e.side > 0 ? _qIdentity : _qRotY180);
      _qSpin.setFromAxisAngle(_Z_AXIS, angle);
      _dummy.quaternion.multiply(_qSpin);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      wheelFaceMesh.setMatrixAt(idx, _dummy.matrix);
    });
    wheelFaceMesh.instanceMatrix.needsUpdate = true;
  }
  updateWheelFaces(state?.distance ?? 400);

  // Two warm cabin point lights (front/middle/rear thirds of the
  // 160 m set are carried by the emissive ceiling/walls). Intensity
  // follows the door fraction; disabled entirely on low quality.
  const interiorLights = [];
  for (const lx of [-40, 40]) {
    const pl = new THREE.PointLight(0xffd9a8, 0, 55, 1.4);
    pl.position.set(lx, 2.8, 0);
    group.add(pl);
    interiorLights.push(pl);
  }
  let interiorLightFactor = 1;

  let lastDoorFraction = 0;
  let lastWheelDistance = state?.distance ?? 400;

  return {
    object3D: group,

    update(_dt, current) {
      group.position.x = current.distance;
      group.position.z = TRACK.northboundZ;
      group.visible = current.cameraMode !== "cab";

      const fraction = current.doorOpenFraction || 0;
      if (Math.abs(fraction - lastDoorFraction) > 0.0004) {
        updateDoorLeaves(fraction);
        lastDoorFraction = fraction;
      }
      if (Math.abs(current.distance - lastWheelDistance) > 0.002) {
        updateWheelFaces(current.distance);
        lastWheelDistance = current.distance;
      }

      const on = current.headlights !== false;
      const night = current.timeOfDay === "night";
      mats.headlight.emissiveIntensity = on ? (night ? 3.6 : 2.1) : 0.1;
      mats.tail.emissiveIntensity = on ? (night ? 2.8 : 1.5) : 0.15;
      mats.frontAssets.led.color.setScalar(on ? 1 : 0.4);

      // Cabin warmth grows as the doors open (and after dark); the
      // indicator lamps light green whenever the doors are moving/open.
      const cabin = fraction * interiorLightFactor;
      for (const pl of interiorLights) pl.intensity = cabin * (night ? 26 : 13);
      mats.interiorCeiling.emissiveIntensity = 0.35 + fraction * 0.85 + (night ? 0.35 : 0);
      mats.lightStripMat.emissiveIntensity = 0.7 + fraction * 1.5 + (night ? 0.8 : 0);
      mats.interiorWall.emissiveIntensity = 0.14 + fraction * 0.16 + (night ? 0.10 : 0);
      mats.doorIndicator.emissiveIntensity = fraction > 0.02 ? 2.4 : 0.25;
    },

    setQuality(level) {
      const preset = QUALITY[level] || QUALITY.high;
      const shadows = preset.shadows !== false;
      const isLow = level === "low";
      const isMedium = level === "medium";
      group.traverse((child) => {
        if (child.isMesh) {
          const cast = child.userData.shadowCast ?? child.castShadow;
          const receive = child.userData.shadowReceive ?? child.receiveShadow;
          child.castShadow = shadows && cast;
          child.receiveShadow = shadows && receive;
          if (child.userData.lodDetail) child.visible = !isLow;
        }
      });
      // Cosmetic-detail LOD: medium drops rivets/straps/headrests/
      // warnings/roof seams; low additionally drops sand boxes and the
      // cabin point lights. Doors, interior, pantograph, lights and
      // livery stay fully functional at every level.
      for (const m of lodMediumHidden) m.visible = !isLow && !isMedium;
      for (const m of lodLowHidden) m.visible = !isLow;
      interiorLightFactor = isLow ? 0 : isMedium ? 0.7 : 1;
      for (const pl of interiorLights) pl.visible = !isLow;
      const anisotropy = preset.anisotropy || 1;
      const seenMats = new Set();
      group.traverse((child) => {
        if (!child.isMesh) return;
        const list = Array.isArray(child.material) ? child.material : [child.material];
        for (const m of list) {
          if (!m || seenMats.has(m)) continue;
          seenMats.add(m);
          for (const key of ["map", "roughnessMap", "bumpMap", "emissiveMap"]) {
            const tex = m[key];
            if (tex && tex.anisotropy !== anisotropy) {
              tex.anisotropy = anisotropy;
              tex.needsUpdate = true;
            }
          }
        }
      });
    },

    dispose() {
      scene.remove(group);
      if (ownedEnvironment && scene.environment === ownedEnvironment) {
        scene.environment = null;
      }
      ownedEnvironment?.dispose?.();
      const seenGeo = new Set();
      const seenMat = new Set();
      const seenTex = new Set();
      group.traverse((child) => {
        if (child.isInstancedMesh) child.dispose?.();
        if (!child.isMesh) return;
        if (child.geometry && !seenGeo.has(child.geometry)) {
          seenGeo.add(child.geometry);
          child.geometry.dispose();
        }
        const list = Array.isArray(child.material) ? child.material : [child.material];
        for (const m of list) {
          if (!m || seenMat.has(m)) continue;
          seenMat.add(m);
          for (const key of Object.keys(m)) {
            const v = m[key];
            if (v && v.isTexture && !seenTex.has(v)) {
              seenTex.add(v);
              v.dispose();
            }
          }
          m.dispose();
        }
      });
    }
  };
}

function addUnderfloor(car, type, centreX, geos, mats, collectors) {
  const addBox = (geo, x, y = 0.80, lidW = 0, lidD = 0, lidTopY = 0) => {
    const m = shadowify(new THREE.Mesh(geo, mats.underDark), false, true);
    m.position.set(x, y, 0);
    car.add(m);
    if (lidW > 0) {
      pushEntry(collectors.boxLids, centreX + x, lidTopY + 0.025, 0, { sx: lidW, sy: 0.05, sz: lidD });
    }
    return m;
  };

  if (type === "M") {
    // Traction transformer with cooling fins, inverter and battery.
    addBox(geos.transformerBox, 0, 0.80, 3.28, 1.73, 1.10);
    for (let fx = -1.4; fx <= 1.41; fx += 0.35) {
      for (const s of [-1, 1]) {
        pushEntry(collectors.coolingFins, centreX + fx, 0.80, s * 0.87);
      }
    }
    addBox(geos.equipmentBoxB, 3.6, 0.80, 2.08, 1.53, 1.04);
    addBox(geos.equipmentBoxC, -3.7, 0.80, 1.58, 1.33, 1.01);
  } else if (type === "T") {
    addBox(geos.equipmentBoxB, -1.6, 0.80, 2.08, 1.53, 1.04);
    addBox(geos.equipmentBoxC, 1.6, 0.80, 1.58, 1.33, 1.01);
    addBox(geos.equipmentBoxC, 3.9, 0.78, 1.58, 1.33, 0.99);
  } else {
    // Tc: battery, auxiliaries and air compressor.
    addBox(geos.equipmentBoxB, -2.0, 0.80, 2.08, 1.53, 1.04);
    addBox(geos.equipmentBoxC, 0.7, 0.80, 1.58, 1.33, 1.01);
    addBox(geos.equipmentBoxC, 3.2, 0.78, 1.58, 1.33, 0.99);
  }

  // Longitudinal underframe beams and cable conduits tying the boxes
  // together between the bogies.
  for (const s of [-1, 1]) {
    pushEntry(collectors.underBeams, centreX, 0.98, s * 0.85, { sx: 18.6, sy: 0.16, sz: 0.10 });
    pushEntry(collectors.conduits, centreX, 1.02, s * 0.55, { sx: 13.5 });
  }

  // Air reservoirs slung outboard of the equipment boxes, with straps.
  pushEntry(collectors.reservoirs, centreX - 2.3, 0.66, -0.97);
  pushEntry(collectors.reservoirs, centreX + 2.3, 0.66, 0.97);
  for (const [tx, tz] of [[-2.3, -0.97], [2.3, 0.97]]) {
    for (const off of [-0.5, 0.5]) {
      pushEntry(collectors.tankBands, centreX + tx + off, 0.66, tz);
    }
  }
}
