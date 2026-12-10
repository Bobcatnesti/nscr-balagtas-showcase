import * as THREE from "three";
import { COLORS, QUALITY, TRAIN, TRACK } from "../../core/config.js";

const CAR_CENTRES = Array.from({ length: TRAIN.carCount }, (_, i) => {
  return -TRAIN.length / 2 + TRAIN.carLength / 2 + i * TRAIN.carLength;
});

const DOOR_OFFSETS = [-6.45, -2.15, 2.15, 6.45];

function makeBodyMaterial() {
  return new THREE.MeshStandardMaterial({
    color: COLORS.stainless,
    metalness: 0.82,
    roughness: 0.28,
    envMapIntensity: 1.25
  });
}

/**
 * Placeholder EM1000 exterior. The train agent should replace this with the
 * production module while keeping the exported shape.
 *
 * @param {THREE.Scene} scene
 * @param {import("../../core/contracts.js").SimState} state
 */
export function createTrain(scene, state) {
  const group = new THREE.Group();
  group.name = "EM1001";
  group.position.set(state.distance, 0, TRACK.northboundZ);
  scene.add(group);

  const carGroups = [];
  const doors = [];
  const bodyMaterial = makeBodyMaterial();
  const darkMaterial = new THREE.MeshStandardMaterial({
    color: COLORS.underframe,
    roughness: 0.6,
    metalness: 0.3
  });
  const windowMaterial = new THREE.MeshStandardMaterial({
    color: COLORS.window,
    metalness: 0.1,
    roughness: 0.12,
    transparent: true,
    opacity: 0.92
  });
  const liveryMaterial = new THREE.MeshStandardMaterial({
    color: COLORS.livery,
    roughness: 0.38,
    metalness: 0.15
  });
  const doorMaterial = new THREE.MeshStandardMaterial({
    color: COLORS.door,
    roughness: 0.45,
    metalness: 0.25
  });
  const headlightMaterial = new THREE.MeshStandardMaterial({
    color: 0xfff4da,
    emissive: 0xffe8bf,
    emissiveIntensity: 2.2
  });
  const tailMaterial = new THREE.MeshStandardMaterial({
    color: 0xff3b30,
    emissive: 0xff2a1f,
    emissiveIntensity: 1.8
  });
  const roofMaterial = new THREE.MeshStandardMaterial({
    color: COLORS.roof,
    roughness: 0.72,
    metalness: 0.34
  });
  const wheelMaterial = new THREE.MeshStandardMaterial({
    color: 0x2b3036,
    roughness: 0.72,
    metalness: 0.4
  });
  const wheelGeometry = new THREE.CylinderGeometry(0.44, 0.44, 0.12, 20);
  wheelGeometry.rotateX(Math.PI / 2);

  for (let i = 0; i < TRAIN.carCount; i++) {
    const car = new THREE.Group();
    car.name = `car-${i + 1}`;
    car.position.x = CAR_CENTRES[i];
    group.add(car);
    carGroups.push(car);

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(TRAIN.bodyLength, 2.55, TRAIN.width),
      bodyMaterial
    );
    body.position.y = 2.3;
    body.castShadow = true;
    body.receiveShadow = true;
    car.add(body);

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(TRAIN.bodyLength - 0.2, 0.16, TRAIN.width - 0.24),
      roofMaterial
    );
    roof.position.y = TRAIN.roofHeight - 0.08;
    roof.castShadow = true;
    car.add(roof);

    const underframe = new THREE.Mesh(
      new THREE.BoxGeometry(TRAIN.bodyLength - 1.0, 0.55, TRAIN.width - 0.6),
      darkMaterial
    );
    underframe.position.y = 0.92;
    car.add(underframe);

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(TRAIN.bodyLength + 0.02, 0.46, TRAIN.width + 0.02),
      liveryMaterial
    );
    stripe.position.y = 2.05;
    car.add(stripe);

    for (const side of [-1, 1]) {
      for (const doorX of DOOR_OFFSETS) {
        const door = new THREE.Mesh(
          new THREE.BoxGeometry(TRAIN.doorWidth, TRAIN.doorHeight, 0.07),
          doorMaterial
        );
        door.position.set(doorX, 2.0, side * (TRAIN.width / 2 + 0.005));
        door.userData.baseX = doorX;
        door.userData.side = side;
        car.add(door);
        doors.push(door);

        const doorWindow = new THREE.Mesh(
          new THREE.BoxGeometry(TRAIN.doorWidth - 0.22, 0.82, 0.03),
          windowMaterial
        );
        doorWindow.position.set(0, 0.34, side * 0.045);
        door.add(doorWindow);

        for (let w = 0; w < 2; w++) {
          const window = new THREE.Mesh(
            new THREE.BoxGeometry(1.35, 0.92, 0.04),
            windowMaterial
          );
          const betweenDoors = [-4.3, 4.3][w];
          window.position.set(betweenDoors, 2.55, side * (TRAIN.width / 2 + 0.01));
          car.add(window);
        }
      }
    }

    for (const bogieX of [-6.0, 6.0]) {
      for (const side of [-1, 1]) {
        const wheel = new THREE.Mesh(wheelGeometry, wheelMaterial);
        wheel.position.set(bogieX, 0.44, side * 0.78);
        car.add(wheel);
      }
      const bogie = new THREE.Mesh(
        new THREE.BoxGeometry(2.7, 0.36, 1.9),
        darkMaterial
      );
      bogie.position.set(bogieX, 0.48, 0);
      car.add(bogie);
    }

    if (i === 1 || i === 2 || i === 5 || i === 6) {
      const pantographBase = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 0.12, 1.1),
        darkMaterial
      );
      pantographBase.position.set(-2.5, 3.7, 0);
      car.add(pantographBase);

      const armA = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.1, 0.08), darkMaterial);
      armA.position.set(-2.1, 4.2, 0.45);
      armA.rotation.z = -0.55;
      car.add(armA);
      const armB = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.1, 0.08), darkMaterial);
      armB.position.set(-2.6, 4.2, -0.45);
      armB.rotation.z = 0.55;
      car.add(armB);
      const collector = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.07, 0.1), darkMaterial);
      collector.position.set(-2.1, 4.75, 0);
      car.add(collector);
    }

    if (i === 0 || i === TRAIN.carCount - 1) {
      const frontDirection = i === TRAIN.carCount - 1 ? 1 : -1;
      const face = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 2.7, TRAIN.width - 0.08),
        liveryMaterial
      );
      face.position.set(frontDirection * (TRAIN.bodyLength / 2 + 0.05), 2.35, 0);
      car.add(face);

      const windshield = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 1.2, 2.1),
        windowMaterial
      );
      windshield.position.set(frontDirection * (TRAIN.bodyLength / 2 + 0.12), 2.85, 0);
      car.add(windshield);

      for (const side of [-1, 1]) {
        const light = new THREE.Mesh(
          new THREE.CircleGeometry(0.16, 16),
          frontDirection === 1 ? headlightMaterial : tailMaterial
        );
        light.position.set(
          frontDirection * (TRAIN.bodyLength / 2 + 0.13),
          1.85,
          side * 0.95
        );
        light.rotation.y = frontDirection === 1 ? Math.PI / 2 : -Math.PI / 2;
        car.add(light);
      }
    }
  }

  const setNumberPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.22, 0.03),
    new THREE.MeshBasicMaterial({ color: 0x111820 })
  );
  setNumberPlate.position.set(TRAIN.length / 2 + 0.16, 1.55, 0);
  group.add(setNumberPlate);

  let quality = QUALITY[state.quality] || QUALITY.high;

  return {
    object3D: group,
    update(_dt, current) {
      group.position.x = current.distance;
      group.visible = current.cameraMode !== "cab";
      const fraction = current.doorOpenFraction || 0;
      for (const door of doors) {
        const side = door.userData.side;
        door.position.x = door.userData.baseX + side * 1.05 * fraction;
      }
    },
    setQuality(level) {
      quality = QUALITY[level] || QUALITY.high;
      group.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = child.castShadow && quality.shadows;
          child.receiveShadow = quality.shadows;
        }
      });
    },
    dispose() {
      scene.remove(group);
      group.traverse((child) => {
        if (child.isMesh) {
          child.geometry?.dispose?.();
          if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose?.());
          else child.material?.dispose?.();
        }
      });
    }
  };
}
