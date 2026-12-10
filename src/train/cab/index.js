import * as THREE from "three";
import { COLORS, TRAIN } from "../../core/config.js";

function makeScreenTexture(title, value, accent = "#ef5a32") {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#091119";
  ctx.fillRect(0, 0, 512, 320);
  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.lineWidth = 4;
  ctx.strokeRect(12, 12, 488, 296);
  ctx.fillStyle = accent;
  ctx.font = "700 30px Segoe UI, Arial, sans-serif";
  ctx.fillText(title, 34, 64);
  ctx.fillStyle = "#eef4fa";
  ctx.font = "800 92px Segoe UI, Arial, sans-serif";
  ctx.fillText(value, 34, 190);
  ctx.fillStyle = "#7e8d9b";
  ctx.font = "500 22px Segoe UI, Arial, sans-serif";
  ctx.fillText("ETCS · BALAGTAS · RL09", 34, 250);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Placeholder EM1000 cab. The cab agent should replace this with a detailed
 * interior. Local origin is the driver eye at rail-top height; +X is forward.
 *
 * @param {THREE.Scene} scene
 * @param {import("../../core/contracts.js").SimState} state
 */
export function createCab(scene, state) {
  const group = new THREE.Group();
  group.name = "EM1001-cab";
  group.visible = false;
  scene.add(group);

  const shellMaterial = new THREE.MeshStandardMaterial({
    color: 0x222b34,
    roughness: 0.82,
    metalness: 0.08
  });
  const trimMaterial = new THREE.MeshStandardMaterial({
    color: 0x3e4a55,
    roughness: 0.55,
    metalness: 0.3
  });
  const deskMaterial = new THREE.MeshStandardMaterial({
    color: 0x151d25,
    roughness: 0.44,
    metalness: 0.25
  });
  const seatMaterial = new THREE.MeshStandardMaterial({
    color: 0x263746,
    roughness: 0.92
  });
  const glassMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x9ec6dd,
    transparent: true,
    opacity: 0.16,
    roughness: 0.05,
    metalness: 0,
    transmission: 0.3,
    thickness: 0.02
  });

  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(5.8, 0.12, 2.9),
    new THREE.MeshStandardMaterial({ color: 0x2a3138, roughness: 0.95 })
  );
  floor.position.set(-0.4, TRAIN.floorHeight - 0.06, 0);
  group.add(floor);

  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.12, 2.9), shellMaterial);
  ceiling.position.set(-0.4, 3.38, 0);
  group.add(ceiling);

  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(5.8, 2.2, 0.1), shellMaterial);
    wall.position.set(-0.4, 2.28, side * 1.44);
    group.add(wall);

    const sideWindow = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, 0.04), glassMaterial);
    sideWindow.position.set(-1.4, 2.8, side * 1.5);
    group.add(sideWindow);
  }

  const frontLower = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.85, 2.9), shellMaterial);
  frontLower.position.set(2.5, 1.58, 0);
  group.add(frontLower);

  const frontTop = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.75, 2.9), shellMaterial);
  frontTop.position.set(2.5, 3.0, 0);
  group.add(frontTop);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.0, 2.35), glassMaterial);
  windshield.position.set(2.53, 2.55, 0);
  group.add(windshield);

  const desk = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.18, 2.55), deskMaterial);
  desk.position.set(1.55, 1.72, 0);
  desk.rotation.z = -0.08;
  group.add(desk);

  const consoleFace = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.62, 2.45), trimMaterial);
  consoleFace.position.set(1.03, 1.38, 0);
  group.add(consoleFace);

  const dmi = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.6),
    new THREE.MeshBasicMaterial({ map: makeScreenTexture("ETCS", "120") })
  );
  dmi.position.set(1.12, 2.02, -0.52);
  dmi.rotation.y = -Math.PI / 2;
  group.add(dmi);

  const speedScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.52, 0.34),
    new THREE.MeshBasicMaterial({ map: makeScreenTexture("KM/H", "000") })
  );
  speedScreen.position.set(1.12, 1.97, 0.36);
  speedScreen.rotation.y = -Math.PI / 2;
  group.add(speedScreen);

  const masterBase = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.34), trimMaterial);
  masterBase.position.set(1.18, 1.82, -1.02);
  group.add(masterBase);
  const master = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.34, 10), trimMaterial);
  master.position.set(1.18, 2.0, -1.02);
  master.rotation.x = Math.PI / 2;
  group.add(master);
  const brakeBase = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.34), trimMaterial);
  brakeBase.position.set(1.18, 1.82, 1.02);
  group.add(brakeBase);
  const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.34, 10), trimMaterial);
  brake.position.set(1.18, 2.0, 1.02);
  brake.rotation.x = Math.PI / 2;
  group.add(brake);

  const seatBase = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.7), seatMaterial);
  seatBase.position.set(-0.35, 1.62, 0);
  group.add(seatBase);
  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.75, 0.7), seatMaterial);
  seatBack.position.set(-0.68, 1.98, 0);
  group.add(seatBack);

  const cabLight = new THREE.PointLight(0xffd9ad, 1.3, 4.2, 2);
  cabLight.position.set(0.2, 3.2, 0);
  group.add(cabLight);

  const dmiTexture = makeScreenTexture("ETCS", "120");
  const speedTexture = makeScreenTexture("KM/H", "000", "#79d6a5");

  return {
    object3D: group,
    update(_dt, current) {
      group.visible = current.cameraMode === "cab";
      dmiTexture.needsUpdate = true;
      speedTexture.needsUpdate = true;
    },
    setQuality(_level) {},
    dispose() {
      scene.remove(group);
      group.traverse((child) => {
        if (child.isMesh) {
          child.geometry?.dispose?.();
          if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose?.());
          else child.material?.dispose?.();
        }
      });
      dmiTexture.dispose();
      speedTexture.dispose();
    }
  };
}
