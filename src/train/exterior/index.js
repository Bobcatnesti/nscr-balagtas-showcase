import * as THREE from "three";
import { QUALITY, TRAIN, TRACK } from "../../core/config.js";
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
    doorways: [],
    thresholds: [],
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
        // Flat vestibule seen through the opening.
        pushEntry(collectors.doorways, centreX + doorX, DOOR_Y, side * (SIDE_Z + 0.008), {
          ry: side > 0 ? 0 : Math.PI,
          sx: TRAIN.doorWidth,
          sy: TRAIN.doorHeight
        });
        // Threshold step.
        pushEntry(collectors.thresholds, centreX + doorX, TRAIN.floorHeight - 0.02, side * (SIDE_Z + 0.045), {
          sx: TRAIN.doorWidth + 0.06,
          sy: 0.05,
          sz: 0.24
        });
        // Two sliding leaves.
        for (const leafSign of [-1, 1]) {
          const entry = {
            x: centreX + doorX + leafSign * 0.325,
            side,
            sign: leafSign
          };
          leavesAll.push(entry);
          if (Math.abs(doorX) > 4) leavesOuter.push(entry);
          else leavesInner.push(entry);
        }
      }

      // Crew door on the cab end of Tc cars.
      if (type === "Tc") {
        const crew = shadowify(new THREE.Mesh(geos.crewDoor, mats.crewDoor), false, true);
        crew.position.set(cabDir * 8.95, 2.12, side * (SIDE_Z + 0.018));
        if (side < 0) crew.rotation.y = Math.PI;
        car.add(crew);
      }
    }

    pushPassengerWindows(centreX, i, cabDir);

    // --- Roof: walkway, AC pods + fans, antennae ---
    pushEntry(collectors.roofWalks, centreX, TRAIN.roofHeight + 0.012, 0);
    for (const acX of [-4.6, 4.6]) {
      pushEntry(collectors.acPlinths, centreX + acX, TRAIN.roofHeight + 0.01, 0);
      pushEntry(collectors.acPods, centreX + acX, TRAIN.roofHeight + 0.20, 0);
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
  inst(geos.windowUnit, mats.glass, collectors.windows, { receive: false });
  const doorwayMesh = inst(geos.unitPlane, mats.doorway, collectors.doorways, { receive: false });
  if (doorwayMesh) doorwayMesh.renderOrder = 1;
  inst(geos.unitBox, mats.underDark, collectors.thresholds, {});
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

  // --- Moving door leaves (two InstancedMeshes so inner/outer artwork aligns) ---
  const leafMeshInner = new THREE.InstancedMesh(geos.doorLeaf, mats.doorLeafInner, leavesInner.length);
  const leafMeshOuter = new THREE.InstancedMesh(geos.doorLeaf, mats.doorLeafOuter, leavesOuter.length);
  const doorWindowMesh = new THREE.InstancedMesh(geos.windowUnit, mats.glass, leavesAll.length);
  for (const m of [leafMeshInner, leafMeshOuter, doorWindowMesh]) {
    shadowify(m, false, true);
    group.add(m);
  }
  doorWindowMesh.userData.shadowCast = false;

  function updateDoorLeaves(fraction) {
    const f = Math.min(1, Math.max(0, fraction || 0));
    const applyLeaves = (mesh, data) => {
      data.forEach((e, idx) => {
        const pop = e.side * 0.045 * f;
        _dummy.position.set(
          e.x + e.sign * 0.625 * f,
          DOOR_Y,
          e.side * (SIDE_Z + 0.032) + pop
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
      const pop = e.side * 0.045 * f;
      _dummy.position.set(
        e.x + e.sign * 0.625 * f,
        DOOR_Y + 0.42,
        e.side * (SIDE_Z + 0.032 + 0.034) + pop
      );
      _dummy.quaternion.copy(e.side > 0 ? _qIdentity : _qRotY180);
      _dummy.scale.set(0.44, 0.78, 1);
      _dummy.updateMatrix();
      doorWindowMesh.setMatrixAt(idx, _dummy.matrix);
    });
    doorWindowMesh.instanceMatrix.needsUpdate = true;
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
    },

    setQuality(level) {
      const preset = QUALITY[level] || QUALITY.high;
      const shadows = preset.shadows !== false;
      group.traverse((child) => {
        if (child.isMesh) {
          const cast = child.userData.shadowCast ?? child.castShadow;
          const receive = child.userData.shadowReceive ?? child.receiveShadow;
          child.castShadow = shadows && cast;
          child.receiveShadow = shadows && receive;
        }
      });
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
  const addBox = (geo, x, y = 0.80) => {
    const m = shadowify(new THREE.Mesh(geo, mats.underDark), false, true);
    m.position.set(x, y, 0);
    car.add(m);
    return m;
  };

  if (type === "M") {
    // Traction transformer with cooling fins, inverter and battery.
    addBox(geos.transformerBox, 0);
    for (let fx = -1.4; fx <= 1.41; fx += 0.35) {
      for (const s of [-1, 1]) {
        pushEntry(collectors.coolingFins, centreX + fx, 0.80, s * 0.87);
      }
    }
    addBox(geos.equipmentBoxB, 3.6);
    addBox(geos.equipmentBoxC, -3.7);
  } else if (type === "T") {
    addBox(geos.equipmentBoxB, -1.6);
    addBox(geos.equipmentBoxC, 1.6);
    addBox(geos.equipmentBoxC, 3.9, 0.78);
  } else {
    // Tc: battery, auxiliaries and air compressor.
    addBox(geos.equipmentBoxB, -2.0);
    addBox(geos.equipmentBoxC, 0.7);
    addBox(geos.equipmentBoxC, 3.2, 0.78);
  }

  // Air reservoirs slung outboard of the equipment boxes.
  pushEntry(collectors.reservoirs, centreX - 2.3, 0.66, -0.97);
  pushEntry(collectors.reservoirs, centreX + 2.3, 0.66, 0.97);
}
