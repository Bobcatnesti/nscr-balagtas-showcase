import * as THREE from "three";
import { COLORS, SCENE, STATION, TRACK, QUALITY } from "../core/config.js";

function mulberry32(seed) {
  return function random() {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Placeholder world: viaduct, twin track, catenary, context blocks.
 * The world agent should replace this with a higher-fidelity module while
 * keeping the exported shape identical.
 *
 * @param {THREE.Scene} scene
 * @param {import("../core/contracts.js").SimState} state
 */
export function createWorld(scene, state) {
  const group = new THREE.Group();
  group.name = "NSCRWorld";
  const random = mulberry32(1001);
  const quality = QUALITY[state.quality] || QUALITY.high;

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(2200, 1400, 1, 1),
    new THREE.MeshStandardMaterial({ color: COLORS.grass, roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(400, -TRACK.viaductHeight, 0);
  ground.receiveShadow = true;
  group.add(ground);

  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(880, 7),
    new THREE.MeshStandardMaterial({ color: COLORS.asphalt, roughness: 0.95 })
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(400, -TRACK.viaductHeight + 0.02, 18);
  group.add(road);

  const deckMaterial = new THREE.MeshStandardMaterial({
    color: COLORS.concrete,
    roughness: 0.86
  });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(SCENE.routeLength + 80, 1.0, 11.6), deckMaterial);
  deck.position.set(400, -0.55, 0);
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);

  const pierMaterial = new THREE.MeshStandardMaterial({
    color: COLORS.concreteDark,
    roughness: 0.9
  });
  const pierGeometry = new THREE.BoxGeometry(1.8, TRACK.viaductHeight - 1.0, 2.4);
  for (let x = 20; x <= 780; x += 30) {
    const pier = new THREE.Mesh(pierGeometry, pierMaterial);
    pier.position.set(x, -TRACK.viaductHeight / 2 - 0.5, 0);
    pier.castShadow = true;
    group.add(pier);
  }

  const slabMaterial = new THREE.MeshStandardMaterial({
    color: COLORS.ballast,
    roughness: 1
  });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(SCENE.routeLength + 80, 0.24, 9.6), slabMaterial);
  slab.position.set(400, -0.12, 0);
  slab.receiveShadow = true;
  group.add(slab);

  const railMaterial = new THREE.MeshStandardMaterial({
    color: 0x9aa0a6,
    metalness: 0.95,
    roughness: 0.26
  });
  for (const trackZ of [TRACK.southboundZ, TRACK.northboundZ]) {
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(SCENE.routeLength + 80, TRACK.railHeight, 0.09),
        railMaterial
      );
      rail.position.set(400, TRACK.railHeight / 2, trackZ + side * TRACK.halfGauge);
      rail.castShadow = true;
      group.add(rail);
    }
  }

  const sleeperGeometry = new THREE.BoxGeometry(0.26, 0.14, 2.6);
  const sleeperMaterial = new THREE.MeshStandardMaterial({
    color: 0x6b665f,
    roughness: 0.95
  });
  const sleeperCountPerTrack = Math.floor(SCENE.routeLength / TRACK.sleeperSpacing);
  const sleepers = new THREE.InstancedMesh(
    sleeperGeometry,
    sleeperMaterial,
    sleeperCountPerTrack * 2
  );
  const matrix = new THREE.Matrix4();
  let sleeperIndex = 0;
  for (const trackZ of [TRACK.southboundZ, TRACK.northboundZ]) {
    for (let i = 0; i < sleeperCountPerTrack; i++) {
      matrix.makeTranslation(
        i * TRACK.sleeperSpacing + 4,
        0.02,
        trackZ
      );
      sleepers.setMatrixAt(sleeperIndex++, matrix);
    }
  }
  sleepers.instanceMatrix.needsUpdate = true;
  sleepers.receiveShadow = true;
  group.add(sleepers);

  const mastMaterial = new THREE.MeshStandardMaterial({
    color: COLORS.steel,
    metalness: 0.5,
    roughness: 0.55
  });
  const wireMaterial = new THREE.LineBasicMaterial({ color: 0x2c333a });

  for (let x = 20; x <= 780; x += 48) {
    for (const side of [-1, 1]) {
      const mast = new THREE.Mesh(new THREE.BoxGeometry(0.18, 7.2, 0.18), mastMaterial);
      mast.position.set(x, 3.3, side * 6.1);
      mast.castShadow = true;
      group.add(mast);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 5.0), mastMaterial);
      arm.position.set(x, 6.65, side * 3.7);
      group.add(arm);
    }
  }

  for (const trackZ of [TRACK.southboundZ, TRACK.northboundZ]) {
    const points = [];
    for (let x = 0; x <= SCENE.routeLength; x += 8) {
      points.push(new THREE.Vector3(x, TRACK.catenaryHeight, trackZ));
    }
    const wire = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), wireMaterial);
    group.add(wire);
  }

  const buildingGeometry = new THREE.BoxGeometry(1, 1, 1);
  const buildingMaterial = new THREE.MeshStandardMaterial({
    color: 0xb7b4ab,
    roughness: 0.9,
    metalness: 0.02
  });
  const buildingCount = 150;
  const buildings = new THREE.InstancedMesh(buildingGeometry, buildingMaterial, buildingCount);
  const color = new THREE.Color();
  for (let i = 0; i < buildingCount; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const x = 10 + random() * 780;
    const z = side * (22 + random() * 130);
    const width = 6 + random() * 18;
    const depth = 6 + random() * 18;
    const height = 4 + random() * 22;
    matrix.compose(
      new THREE.Vector3(x, -TRACK.viaductHeight + height / 2, z),
      new THREE.Quaternion(),
      new THREE.Vector3(width, height, depth)
    );
    buildings.setMatrixAt(i, matrix);
    color.setHSL(0.09 + random() * 0.05, 0.12 + random() * 0.16, 0.45 + random() * 0.25);
    buildings.setColorAt(i, color);
  }
  buildings.instanceMatrix.needsUpdate = true;
  buildings.castShadow = quality.shadows;
  buildings.receiveShadow = true;
  group.add(buildings);

  const palmTrunk = new THREE.MeshStandardMaterial({ color: 0x6d563e, roughness: 1 });
  const palmLeaf = new THREE.MeshStandardMaterial({ color: 0x416b3f, roughness: 1 });
  for (let i = 0; i < 42; i++) {
    const x = 10 + random() * 780;
    const z = (random() > 0.5 ? 1 : -1) * (18 + random() * 24);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 5 + random() * 3, 6), palmTrunk);
    trunk.position.set(x, -TRACK.viaductHeight + 2.5, z);
    group.add(trunk);
    const crown = new THREE.Mesh(new THREE.ConeGeometry(1.8, 1.2, 7), palmLeaf);
    crown.position.set(x, -TRACK.viaductHeight + 5.5, z);
    group.add(crown);
  }

  const signalMaterial = new THREE.MeshStandardMaterial({
    color: COLORS.signalGreen,
    emissive: COLORS.signalGreen,
    emissiveIntensity: 1.2
  });
  for (const x of [250, 470, 690]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.2, 8), mastMaterial);
    post.position.set(x, 2.1, 6.0);
    group.add(post);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), signalMaterial);
    head.position.set(x, 4.3, 6.0);
    group.add(head);
  }

  const streetLampMaterial = new THREE.MeshStandardMaterial({
    color: 0xffd9a3,
    emissive: 0xffc06b,
    emissiveIntensity: 1.4
  });
  for (let x = 20; x < 800; x += 25) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.12, 0.18), streetLampMaterial);
    lamp.position.set(x, -TRACK.viaductHeight + 4.4, 18);
    group.add(lamp);
  }

  scene.add(group);

  return {
    object3D: group,
    update(_dt, _state) {},
    setQuality(level) {
      const preset = QUALITY[level] || QUALITY.high;
      buildings.visible = level !== "low";
      palmTrunk.visible = level !== "low";
      group.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = child.castShadow && preset.shadows;
          child.receiveShadow = preset.shadows;
        }
      });
    },
    dispose() {
      scene.remove(group);
      group.traverse((child) => {
        if (child.isMesh || child.isLine) {
          child.geometry?.dispose?.();
          if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose?.());
          else child.material?.dispose?.();
        }
      });
    }
  };
}
