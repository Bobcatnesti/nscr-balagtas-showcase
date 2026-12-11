import * as THREE from "three";
import { TRAIN } from "../../core/config.js";

/**
 * Shared geometries for the EM1000 exterior.
 * One registry is created per trainset and reused by all eight cars.
 */

export function roundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

export function roundedRectGeometry(w, h, r, segments = 6) {
  return new THREE.ShapeGeometry(roundedRectShape(w, h, r), segments);
}

/**
 * Carbody as a prism swept along X from a (z,y) cross-section.
 * Flat-ish sides where doors/windows sit, rounded roof shoulders,
 * a flat roof panel and an inward-tapered lower skirt.
 * 14 profile points -> ~56 triangles per car.
 */
export function createBodyGeometry() {
  const halfL = TRAIN.bodyLength / 2;
  // [z, y] profile, clockwise starting at the lower -Z skirt corner.
  const profile = [
    [-1.12, 0.60], [-1.335, 0.82], [-1.475, 1.20], [-1.475, 3.02],
    [-1.43, 3.32], [-1.20, 3.56], [-0.72, 3.655],
    [0.72, 3.655], [1.20, 3.56], [1.43, 3.32],
    [1.475, 3.02], [1.475, 1.20], [1.335, 0.82], [1.12, 0.60]
  ];
  const n = profile.length;

  // Cumulative perimeter length for the V coordinate (seam at bottom).
  const cum = [0];
  for (let i = 1; i <= n; i++) {
    const a = profile[i - 1];
    const b = profile[i % n];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const perimeter = cum[n];

  const positions = [];
  const uvs = [];
  const indices = [];

  const sideRows = [];
  for (const x of [-halfL, halfL]) {
    const row = [];
    for (let i = 0; i <= n; i++) {
      const [z, y] = profile[i % n];
      row.push(positions.length / 3);
      positions.push(x, y, z);
      uvs.push((x + halfL) / TRAIN.bodyLength, cum[i] / perimeter);
    }
    sideRows.push(row);
  }
  const [left, right] = sideRows;
  for (let i = 0; i < n; i++) {
    const a = left[i];
    const b = right[i];
    const c = left[i + 1];
    const d = right[i + 1];
    indices.push(a, c, b, b, c, d);
  }

  // Flat end caps (separate vertices so normals stay axial).
  const centroid = [0, 2.08];
  for (let cap = 0; cap < 2; cap++) {
    const x = cap === 0 ? -halfL : halfL;
    const centreIdx = positions.length / 3;
    positions.push(x, centroid[1], centroid[0]);
    uvs.push(0.5, centroid[1] / TRAIN.roofHeight);
    const ring = [];
    for (let i = 0; i < n; i++) {
      const [z, y] = profile[i];
      ring.push(positions.length / 3);
      positions.push(x, y, z);
      uvs.push((z + TRAIN.width / 2) / TRAIN.width, y / TRAIN.roofHeight);
    }
    for (let i = 0; i < n; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % n];
      if (cap === 0) indices.push(centreIdx, b, a);
      else indices.push(centreIdx, a, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function cylinder(rTop, rBottom, h, seg = 20) {
  return new THREE.CylinderGeometry(rTop, rBottom, h, seg);
}

export function createSharedGeometries() {
  const geos = {};

  geos.body = createBodyGeometry();
  geos.unitPlane = new THREE.PlaneGeometry(1, 1);
  geos.unitBox = new THREE.BoxGeometry(1, 1, 1);
  geos.sideDecal = new THREE.PlaneGeometry(TRAIN.bodyLength, 2.0);
  // Unit rounded-rect, scaled per instance for every window pane / seal.
  geos.windowUnit = roundedRectGeometry(1, 1, 0.16, 5);

  geos.doorLeaf = new THREE.BoxGeometry(0.65, TRAIN.doorHeight, 0.055);
  geos.crewDoor = new THREE.BoxGeometry(0.86, 1.95, 0.06);

  // Wheels / bogies. Cylinder axis rotated to Z (the axle direction).
  geos.wheel = cylinder(0.43, 0.43, 0.14, 28).rotateX(Math.PI / 2);
  geos.wheelFace = new THREE.CircleGeometry(0.365, 28);
  geos.hub = cylinder(0.155, 0.155, 0.20, 16).rotateX(Math.PI / 2);
  geos.brakeDisc = cylinder(0.27, 0.27, 0.07, 20).rotateX(Math.PI / 2);
  geos.bogieSide = new THREE.BoxGeometry(2.7, 0.34, 0.16);
  geos.bogieFrame = new THREE.BoxGeometry(1.9, 0.28, 1.7);
  geos.axleBox = new THREE.BoxGeometry(0.34, 0.30, 0.14);
  geos.spring = cylinder(0.19, 0.22, 0.30, 14);
  geos.damper = cylinder(0.045, 0.045, 0.72, 10);

  // Underfloor.
  geos.transformerBox = new THREE.BoxGeometry(3.2, 0.60, 1.65);
  geos.equipmentBoxB = new THREE.BoxGeometry(2.0, 0.48, 1.45);
  geos.equipmentBoxC = new THREE.BoxGeometry(1.5, 0.42, 1.25);
  geos.coolingFin = new THREE.BoxGeometry(0.07, 0.48, 0.08);
  geos.reservoir = cylinder(0.20, 0.20, 1.7, 16).rotateZ(Math.PI / 2);

  // Roof.
  geos.acPod = new THREE.BoxGeometry(3.0, 0.30, 1.85);
  geos.acPlinth = new THREE.BoxGeometry(3.2, 0.10, 2.02);
  geos.acFan = cylinder(0.34, 0.34, 0.07, 20);
  geos.acHub = cylinder(0.10, 0.10, 0.10, 12);
  geos.roofWalk = new THREE.BoxGeometry(18.8, 0.045, 0.75);
  geos.antennaFin = new THREE.BoxGeometry(0.55, 0.24, 0.09);
  geos.antennaDome = new THREE.SphereGeometry(0.16, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  geos.antennaFin.scale(1, 1, 1);

  // Inter-car gangway / coupler.
  geos.gangway = new THREE.BoxGeometry(0.55, 2.2, 1.65);
  geos.gangwayRib = new THREE.BoxGeometry(0.08, 2.32, 1.80);
  geos.coupler = new THREE.BoxGeometry(0.75, 0.36, 0.55);

  // Pantograph (single-arm).
  geos.pantoBase = new THREE.BoxGeometry(1.5, 0.08, 1.1);
  geos.insulator = cylinder(0.06, 0.085, 0.18, 12);
  geos.pantoArmLower = new THREE.BoxGeometry(0.085, 1.18, 0.07);
  geos.pantoArmUpper = new THREE.BoxGeometry(0.07, 0.80, 0.06);
  geos.pantoRodZ = cylinder(0.035, 0.035, 0.92, 10).rotateX(Math.PI / 2);
  geos.pantoJoint = cylinder(0.075, 0.075, 0.14, 12).rotateX(Math.PI / 2);
  geos.pantoStrip = new THREE.BoxGeometry(0.16, 0.05, 1.75);
  geos.pantoHorn = new THREE.BoxGeometry(0.10, 0.04, 0.38);
  geos.pantoLink = new THREE.BoxGeometry(0.045, 0.85, 0.045);

  // Cab front (local +X is outward; planes pre-rotated to face +X).
  const faceGeo = roundedRectGeometry(2.84, 2.62, 0.30, 8);
  faceGeo.rotateY(Math.PI / 2);
  geos.frontFace = faceGeo;

  const bandShape = new THREE.Shape();
  bandShape.moveTo(-1.42, 1.28);
  bandShape.lineTo(1.42, 1.50);
  bandShape.lineTo(1.42, 2.00);
  bandShape.lineTo(-1.42, 1.78);
  bandShape.closePath();
  const bandGeo = new THREE.ShapeGeometry(bandShape);
  bandGeo.rotateY(Math.PI / 2);
  geos.frontBand = bandGeo;

  const surround = roundedRectGeometry(2.40, 1.08, 0.16, 8);
  surround.rotateY(Math.PI / 2);
  geos.windshieldSurround = surround;

  const glass = roundedRectGeometry(2.16, 0.90, 0.12, 8);
  glass.rotateY(Math.PI / 2);
  geos.windshieldGlass = glass;

  geos.ledPlane = new THREE.PlaneGeometry(1.14, 0.22).rotateY(Math.PI / 2);
  geos.eaglePlane = new THREE.PlaneGeometry(1.25, 0.50).rotateY(Math.PI / 2);
  geos.numberPlane = new THREE.PlaneGeometry(0.78, 0.20).rotateY(Math.PI / 2);
  geos.sustinaPlane = new THREE.PlaneGeometry(0.70, 0.26).rotateY(Math.PI / 2);

  geos.lampMain = cylinder(0.105, 0.105, 0.05, 20).rotateZ(Math.PI / 2);
  geos.lampSmall = cylinder(0.062, 0.062, 0.05, 16).rotateZ(Math.PI / 2);
  geos.lampRim = new THREE.TorusGeometry(0.115, 0.018, 8, 24).rotateY(Math.PI / 2);
  geos.wiper = new THREE.BoxGeometry(0.025, 0.72, 0.045);

  return geos;
}
