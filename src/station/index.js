import * as THREE from "three";
import { COLORS, SCENE, STATION, TRACK } from "../core/config.js";

function makeSignTexture(title, subtitle) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#101820";
  ctx.fillRect(0, 0, 1024, 256);
  ctx.fillStyle = "#ef5a32";
  ctx.fillRect(0, 0, 22, 256);
  ctx.fillStyle = "#f2f5f8";
  ctx.font = "800 104px Segoe UI, Arial, sans-serif";
  ctx.fillText(title, 62, 132);
  ctx.fillStyle = "#a8b5c2";
  ctx.font = "600 38px Segoe UI, Arial, sans-serif";
  ctx.fillText(subtitle, 66, 202);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/**
 * Placeholder Balagtas station. The station agent should replace this.
 *
 * @param {THREE.Scene} scene
 * @param {import("../core/contracts.js").SimState} state
 */
export function createStation(scene, state) {
  const group = new THREE.Group();
  group.name = "Balagtas-RL09";
  group.position.x = SCENE.platformCentre;
  scene.add(group);

  const concrete = new THREE.MeshStandardMaterial({
    color: COLORS.concrete,
    roughness: 0.88
  });
  const concreteDark = new THREE.MeshStandardMaterial({
    color: COLORS.concreteDark,
    roughness: 0.92
  });
  const steel = new THREE.MeshStandardMaterial({
    color: COLORS.steel,
    roughness: 0.48,
    metalness: 0.55
  });
  const canopy = new THREE.MeshPhysicalMaterial({
    color: COLORS.canopy,
    roughness: 0.5,
    metalness: 0,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide
  });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x9fc4d9,
    transparent: true,
    opacity: 0.3,
    roughness: 0.08,
    metalness: 0,
    transmission: 0.25,
    side: THREE.DoubleSide
  });
  const tactile = new THREE.MeshStandardMaterial({
    color: COLORS.tactile,
    roughness: 0.9
  });
  const platformEdge = new THREE.MeshStandardMaterial({
    color: 0xd8c27a,
    roughness: 0.8
  });

  const platformCentres = [-8.5, 8.5];
  const psdPanels = [];

  for (const platformZ of platformCentres) {
    const side = Math.sign(platformZ);
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(STATION.platformLength, 0.42, STATION.platformWidth),
      concrete
    );
    slab.position.set(0, STATION.platformHeight - 0.21, platformZ);
    slab.castShadow = true;
    slab.receiveShadow = true;
    group.add(slab);

    const edgeStrip = new THREE.Mesh(
      new THREE.BoxGeometry(STATION.platformLength, 0.05, 0.4),
      platformEdge
    );
    edgeStrip.position.set(0, STATION.platformHeight + 0.02, platformZ - side * (STATION.platformWidth / 2 - 0.2));
    group.add(edgeStrip);

    const tactileStrip = new THREE.Mesh(
      new THREE.BoxGeometry(STATION.platformLength, 0.035, 0.5),
      tactile
    );
    tactileStrip.position.set(0, STATION.platformHeight + 0.02, platformZ - side * (STATION.platformWidth / 2 - 0.85));
    group.add(tactileStrip);

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(STATION.platformLength, 0.16, STATION.platformWidth + 0.6),
      canopy
    );
    roof.position.set(0, STATION.canopyHeight, platformZ);
    roof.castShadow = false;
    roof.receiveShadow = false;
    group.add(roof);

    const roofRib = new THREE.Mesh(
      new THREE.BoxGeometry(STATION.platformLength, 0.28, 0.2),
      steel
    );
    roofRib.position.set(0, STATION.canopyHeight - 0.18, platformZ);
    group.add(roofRib);

    for (const x of [-80, -50, -20, 10, 40, 70]) {
      const column = new THREE.Mesh(new THREE.BoxGeometry(0.3, STATION.canopyHeight - STATION.platformHeight, 0.3), steel);
      column.position.set(x, STATION.platformHeight + (STATION.canopyHeight - STATION.platformHeight) / 2, platformZ + side * (STATION.platformWidth / 2 - 0.8));
      column.castShadow = true;
      group.add(column);
    }

    const louverGeometry = new THREE.BoxGeometry(0.08, 2.1, 0.13);
    const louverMaterial = new THREE.MeshStandardMaterial({
      color: 0xd8d4c8,
      roughness: 0.72
    });
    const louverCount = 120;
    const louvers = new THREE.InstancedMesh(louverGeometry, louverMaterial, louverCount);
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < louverCount; i++) {
      matrix.compose(
        new THREE.Vector3(-89 + i * 1.5, 4.4, platformZ + side * (STATION.platformWidth / 2 + 0.1)),
        new THREE.Quaternion(),
        new THREE.Vector3(1, 1, 1)
      );
      louvers.setMatrixAt(i, matrix);
    }
    louvers.instanceMatrix.needsUpdate = true;
    group.add(louvers);

    for (let i = 0; i < 50; i++) {
      const x = -87.3 + i * 3.6;
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(3.45, STATION.psdHeight, 0.07),
        glass
      );
      panel.position.set(x, STATION.platformHeight + STATION.psdHeight / 2, platformZ - side * (STATION.platformWidth / 2 - 0.08));
      panel.userData.baseX = x;
      panel.userData.side = side;
      group.add(panel);
      psdPanels.push(panel);

      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(3.55, 0.12, 0.13),
        steel
      );
      frame.position.set(x, STATION.platformHeight + STATION.psdHeight, platformZ - side * (STATION.platformWidth / 2 - 0.08));
      group.add(frame);
    }

    for (let i = 0; i < 4; i++) {
      const bench = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 0.18, 0.55),
        new THREE.MeshStandardMaterial({ color: 0x8f6a4a, roughness: 0.8 })
      );
      bench.position.set(-55 + i * 36, STATION.platformHeight + 0.55, platformZ + side * 2.1);
      group.add(bench);
      const back = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 0.55, 0.12),
        new THREE.MeshStandardMaterial({ color: 0x8f6a4a, roughness: 0.8 })
      );
      back.position.set(-55 + i * 36, STATION.platformHeight + 0.86, platformZ + side * 2.38);
      group.add(back);
    }
  }

  const signTexture = makeSignTexture("BALAGTAS", "RL09 · NSCR · NORTH–SOUTH COMMUTER RAILWAY");
  for (const z of [-8.5, 8.5]) {
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(12.5, 3.1),
      new THREE.MeshBasicMaterial({ map: signTexture, side: THREE.DoubleSide })
    );
    sign.position.set(0, 5.05, z);
    sign.rotation.y = z > 0 ? Math.PI : 0;
    group.add(sign);
  }

  const concourse = new THREE.Mesh(
    new THREE.BoxGeometry(100, 8.2, 25),
    new THREE.MeshStandardMaterial({ color: 0x8d949c, roughness: 0.72, metalness: 0.12 })
  );
  concourse.position.set(0, -4.7, 0);
  concourse.castShadow = true;
  group.add(concourse);

  const concourseGlass = new THREE.Mesh(
    new THREE.BoxGeometry(88, 2.6, 25.2),
    glass
  );
  concourseGlass.position.set(0, -2.8, 0);
  group.add(concourseGlass);

  for (const side of [-1, 1]) {
    const stairs = new THREE.Mesh(
      new THREE.BoxGeometry(22, 0.5, 5),
      concreteDark
    );
    stairs.position.set(side * 12, -0.9, 0);
    stairs.rotation.z = side * -0.22;
    group.add(stairs);
  }

  const departureBoardTexture = makeSignTexture("BALAGTAS", "NEXT TRAIN · MALOLOS · 3 MIN");
  const departureBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 5),
    new THREE.MeshBasicMaterial({ map: departureBoardTexture, side: THREE.DoubleSide })
  );
  departureBoard.position.set(-28, 3.25, 0);
  departureBoard.rotation.y = Math.PI / 2;
  group.add(departureBoard);

  return {
    object3D: group,
    update(_dt, current) {
      const fraction = current.psdOpenFraction || 0;
      for (const panel of psdPanels) {
        panel.position.x = panel.userData.baseX + panel.userData.side * 1.65 * fraction;
      }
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
      signTexture.dispose();
      departureBoardTexture.dispose();
    }
  };
}
