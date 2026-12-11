/**
 * PNR EM1000 (EM1001) driver's cab — Balagtas showcase.
 *
 * Local origin is the driver eye at rail-top height (group origin =
 * rail top, window centre at local y = 0 conceptually; main.js places
 * the group so the camera sits at local (0, 2.65, 0)). +X forward.
 *
 * Accurate / strongly referenced:
 *  - 2.95 m width and 3.655 m roof from TRAIN config; floor at 1.15 m.
 *  - Windshield ahead at local x ≈ +2.5 m; eye height 2.65 m.
 *  - Japanese commuter desk concept: full-width desk, raised instrument
 *    brow, central analogue speedometer flanked by ETCS DMI and a
 *    train-monitoring TFT, master controller + separate brake lever
 *    flanking the driver's seat, door-control panel, GSM-R cab radio.
 *  - ETCS Level 2 / ATO provision roles per REFERENCES.md.
 *
 * Illustrative (exact EM1000 cab layout is not fully public):
 *  - Precise screen placement, sizes, page artwork and wording.
 *  - CCTV pane contents (schematic drawings, not feeds), radio channel
 *    readouts, timetable sheet, seat trim / belt details, small props.
 *  - Driver seat offset slightly left of centreline; camera eye is the
 *    showcase camera at centreline per config, not a measured seat datum.
 *
 * No external models/textures; procedural geometry + CanvasTexture only.
 */
import * as THREE from "three";
import { COLORS, TRAIN } from "../../core/config.js";
import {
  createDynamicScreen,
  drawCctvScreen,
  drawEtcsDmi,
  drawRadioScreen,
  drawSpeedometer,
  drawSystemScreen,
  makeCrossTexture,
  makeLabelTexture,
  makeNoticeTexture,
  makePaperTexture,
  makeSurfaceTexture,
  makeVentTexture,
  makeWindscreenTexture
} from "./screens.js";

export function createCab(scene, state) {
  const group = new THREE.Group();
  group.name = "EM1001-cab";
  group.visible = false;
  scene.add(group);

  // Inner shell gets a barely-perceptible vibration so the desk moves
  // very slightly relative to the fixed showcase camera at speed.
  const shell = new THREE.Group();
  shell.name = "cab-shell";
  group.add(shell);
  const detail = new THREE.Group();
  detail.name = "cab-detail";
  shell.add(detail);

  const FLOOR = TRAIN.floorHeight; // 1.15
  const CEIL = 3.42;
  const HALF_W = TRAIN.width / 2; // 1.475

  const std = (color, roughness = 0.8, metalness = 0.05, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity: 0.45, ...extra });
  const M = {
    // Warm/cool mix (avoid pure greys): warm greige shell, charcoal-warm desk.
    wall: std(0x847b6d, 0.88, 0.04),
    wallLow: std(0x625b50, 0.9, 0.04),
    ceiling: std(0xbdb5a6, 0.92, 0.02),
    desk: std(0x232120, 0.5, 0.25, { envMapIntensity: 0.6 }),
    deskTop: std(0xffffff, 0.62, 0.15), // base colour comes from surface map below
    panel: std(0x2e2c29, 0.55, 0.3, { envMapIntensity: 0.6 }),
    trim: std(0xa8a094, 0.35, 0.85, { envMapIntensity: 0.9 }),
    darkMetal: std(0x35322e, 0.45, 0.7),
    rubber: std(0x131311, 0.92, 0.0),
    floor: std(0xffffff, 0.96, 0.02), // base colour comes from surface map below
    mat: std(0x252320, 0.98, 0.0),
    seat: std(0x2a4a63, 0.96, 0.0),
    seatInset: std(0x1e3549, 0.98, 0.0),
    orange: std(COLORS.livery, 0.45, 0.1),
    red: std(0xb3231b, 0.5, 0.2),
    yellow: std(0xe3a008, 0.55, 0.1),
    white: std(0xe8ebee, 0.6, 0.05),
    blind: std(0xcabfa5, 0.9, 0.0),
    knob: std(0x17181a, 0.42, 0.3),
    warmTrim: std(0x6f5138, 0.68, 0.08), // worn brown edge trim / clipboard
    cream: std(0xd9cfb6, 0.8, 0.02),
    brass: std(0x9a7b45, 0.38, 0.9, { envMapIntensity: 0.9 })
  };
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x8fb6c4,
    transparent: true,
    opacity: 0.14,
    roughness: 0.06,
    metalness: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    envMapIntensity: 1.2
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x2c3a42,
    transparent: true,
    opacity: 0.42,
    roughness: 0.4,
    metalness: 0.1,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const mirrorMat = std(0xbcc8d2, 0.08, 1.0, { envMapIntensity: 1.4 });
  const domePanelMat = new THREE.MeshStandardMaterial({
    color: 0xd8d4c8,
    emissive: 0xfff0d4,
    emissiveIntensity: 0.7,
    roughness: 0.6
  });

  const allTextures = [];
  function track(tex) {
    allTextures.push(tex);
    return tex;
  }

  // Shared procedural surface maps on the existing desk/floor materials
  // (one upload each, repeated; no extra materials or draw calls).
  const deskTopTex = track(makeSurfaceTexture("#1b1c1e", "rgba(205,200,185,1)"));
  deskTopTex.repeat.set(3, 2);
  M.deskTop.map = deskTopTex;
  M.deskTop.color.setHex(0xffffff);
  const floorTex = track(makeSurfaceTexture("#2e2b26", "rgba(215,205,185,1)"));
  floorTex.repeat.set(4, 3);
  M.floor.map = floorTex;
  M.floor.color.setHex(0xffffff);

  // Quality tiers: `micro` meshes/groups are high-quality only (tiny screws,
  // grip rings, cords, fan blades). The `detail` group is hidden on low.
  const micro = [];
  function microMesh(m) {
    micro.push(m);
    return m;
  }

  // Shared geometries: the cab uses hundreds of boxes/cylinders; caching by
  // dimensions cuts GPU uploads/memory dramatically on low-end hardware.
  // Meshes keep their own transforms, so sharing is safe here.
  const boxGeoCache = new Map();
  const cylGeoCache = new Map();
  function boxGeo(w, h, d) {
    const key = `${w}|${h}|${d}`;
    let g = boxGeoCache.get(key);
    if (!g) {
      g = new THREE.BoxGeometry(w, h, d);
      boxGeoCache.set(key, g);
    }
    return g;
  }
  function cylGeo(rt, rb, h, seg) {
    const key = `${rt}|${rb}|${h}|${seg}`;
    let g = cylGeoCache.get(key);
    if (!g) {
      g = new THREE.CylinderGeometry(rt, rb, h, seg);
      cylGeoCache.set(key, g);
    }
    return g;
  }

  function B(parent, mat, w, h, d, x, y, z) {
    const m = new THREE.Mesh(boxGeo(w, h, d), mat);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function C(parent, mat, rt, rb, h, x, y, z, seg = 20) {
    const m = new THREE.Mesh(cylGeo(rt, rb, h, seg), mat);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  // Plane lying flat facing +Y, texture-right toward +Z and texture-up
  // toward +X (away from the driver) — used on horizontal/sloped desks.
  function deskPlaneMesh(wAcross, hAlong, mat) {
    const geo = new THREE.PlaneGeometry(wAcross, hAlong);
    geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, mat);
    m.rotation.y = -Math.PI / 2;
    return m;
  }

  function labelTexture(main, { sub = null, bg = "#20262d", fg = "#e8eef4", fontSize = 30, canvasW = 256, canvasH = 64 } = {}) {
    return track(makeLabelTexture(main, { width: canvasW, height: canvasH, bg, fg, fontSize, sub }));
  }
  function stdLabelMat(tex) {
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, metalness: 0.05 });
  }
  // Vertical label facing the driver (-X normal).
  function driverLabel(main, planeW, planeH, x, y, z, opts = {}) {
    const tex = labelTexture(main, {
      canvasW: 256,
      canvasH: Math.max(32, Math.round((256 * planeH) / planeW)),
      fontSize: opts.fontSize || 30,
      bg: opts.bg,
      fg: opts.fg,
      sub: opts.sub
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(planeW, planeH), stdLabelMat(tex));
    m.position.set(x, y, z);
    m.rotation.y = -Math.PI / 2;
    shell.add(m);
    return m;
  }
  // Label lying on a horizontal or sloped (parented) surface. When a
  // parent group is given, position is local to that group.
  function surfaceLabel(parent, main, planeW, planeH, x, y, z, opts = {}) {
    const tex = labelTexture(main, {
      canvasW: 256,
      canvasH: Math.max(32, Math.round((256 * planeH) / planeW)),
      fontSize: opts.fontSize || 28,
      bg: opts.bg,
      fg: opts.fg,
      sub: opts.sub
    });
    const m = deskPlaneMesh(planeW, planeH, stdLabelMat(tex));
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }

  /* ------------------------------------------------------------ shell */

  // Floor + aisle runner
  B(shell, M.floor, 5.3, 0.12, 2.9, -0.05, FLOOR - 0.06, 0);
  B(shell, M.mat, 4.4, 0.018, 0.95, -0.55, FLOOR + 0.009, -0.05);
  for (let i = 0; i < 9; i++) {
    B(detail, M.rubber, 0.03, 0.006, 0.9, -2.35 + i * 0.48, FLOOR + 0.02, -0.05);
  }
  // Ceiling + longitudinal trims + cable duct
  B(shell, M.ceiling, 5.3, 0.1, 2.9, -0.05, CEIL + 0.05, 0);
  for (const s of [-1, 1]) {
    B(shell, M.wallLow, 5.1, 0.05, 0.09, -0.05, CEIL - 0.03, s * 1.32);
  }
  B(detail, M.darkMetal, 3.8, 0.07, 0.07, -0.5, CEIL - 0.1, -1.34);
  // Ceiling LED dome panels + desk flood strip (shared emissive mat)
  B(shell, domePanelMat, 0.55, 0.025, 0.24, -1.05, CEIL - 0.015, 0);
  B(shell, domePanelMat, 0.55, 0.025, 0.24, 0.75, CEIL - 0.015, 0);
  // Dark frames behind the dome panels so the warm panels read as fittings
  for (const lx of [-1.05, 0.75]) B(shell, M.darkMetal, 0.63, 0.018, 0.32, lx, CEIL - 0.004, 0);
  // HVAC supply vents: housing + louvre face (one shared vent texture)
  const ventTex = track(makeVentTexture());
  const ventFaceMat = new THREE.MeshStandardMaterial({ map: ventTex, roughness: 0.7, metalness: 0.15 });
  for (const s of [-1, 1]) {
    B(shell, M.panel, 0.95, 0.04, 0.55, 1.15, CEIL - 0.03, s * 0.62);
    const ventGeo = new THREE.PlaneGeometry(0.85, 0.45);
    ventGeo.rotateX(Math.PI / 2); // face down into the cab
    const vent = new THREE.Mesh(ventGeo, ventFaceMat);
    vent.position.set(1.15, CEIL - 0.052, s * 0.62);
    vent.receiveShadow = true;
    shell.add(vent);
  }
  // Overhead assist rails along both ceiling edges (grab handles)
  for (const s of [-1, 1]) {
    const rail = C(shell, M.trim, 0.016, 0.016, 1.4, 1.3, 3.3, s * 1.22, 10);
    rail.rotation.z = Math.PI / 2; // cylinder axis Y -> X
    B(shell, M.darkMetal, 0.05, 0.11, 0.05, 0.7, 3.37, s * 1.22);
    B(shell, M.darkMetal, 0.05, 0.11, 0.05, 1.9, 3.37, s * 1.22);
  }

  // Side walls with cab side windows (opening x 0.60..1.96, y 2.16..2.94)
  for (const side of [-1, 1]) {
    const z = side * (HALF_W - 0.035);
    const zin = side * (HALF_W - 0.085);
    B(shell, M.wallLow, 5.15, 0.88, 0.06, -0.02, FLOOR + 0.44, z);
    B(shell, M.wall, 3.17, 1.39, 0.06, -0.985, 2.725, z); // rear upper solid
    B(shell, M.wall, 0.56, 1.39, 0.06, 2.24, 2.725, z); // front pillar solid
    B(shell, M.wall, 1.36, 0.13, 0.06, 1.28, 2.095, z); // sill under window
    B(shell, M.wall, 1.36, 0.48, 0.06, 1.28, 3.18, z); // header over window
    // window glass + rubber frame + sliding divider
    const glass = B(shell, glassMat, 1.32, 0.8, 0.02, 1.28, 2.55, z);
    glass.renderOrder = 6;
    B(shell, M.rubber, 1.38, 0.05, 0.09, 1.28, 2.16, z);
    B(shell, M.rubber, 1.38, 0.05, 0.09, 1.28, 2.94, z);
    B(shell, M.rubber, 0.05, 0.83, 0.09, 0.62, 2.55, z);
    B(shell, M.rubber, 0.05, 0.83, 0.09, 1.94, 2.55, z);
    B(shell, M.rubber, 0.04, 0.8, 0.075, 1.28, 2.55, z);
    // Sliding pane (offset inward, opposite ends per side) + finger pull + latch
    const slideX = side < 0 ? 0.95 : 1.61;
    const slide = B(shell, glassMat, 0.68, 0.74, 0.014, slideX, 2.55, side * (HALF_W - 0.11));
    slide.renderOrder = 6;
    microMesh(B(detail, M.rubber, 0.05, 0.16, 0.02, slideX + (side < 0 ? 0.3 : -0.3), 2.55, side * (HALF_W - 0.13)));
    B(shell, M.trim, 0.09, 0.03, 0.05, 1.28, 2.19, side * (HALF_W - 0.12)); // sill latch
    // interior stainless rub strip + orange pinstripe
    B(shell, M.trim, 5.05, 0.045, 0.02, -0.05, 2.03, zin);
    B(shell, M.orange, 3.1, 0.03, 0.015, -0.7, 1.84, zin);
    // window sill ledge
    B(shell, M.panel, 1.4, 0.035, 0.12, 1.28, 2.13, side * (HALF_W - 0.12));
  }
  // Roller blinds rolled part-way down (left deeper, right just a shade band)
  B(shell, M.panel, 1.3, 0.06, 0.05, 1.28, 2.9, -1.38);
  B(shell, M.blind, 1.24, 0.3, 0.014, 1.28, 2.72, -1.385);
  B(shell, M.trim, 1.24, 0.025, 0.03, 1.28, 2.56, -1.385);
  B(shell, M.panel, 1.3, 0.06, 0.05, 1.28, 2.9, 1.38);
  B(shell, M.blind, 1.24, 0.13, 0.014, 1.28, 2.83, 1.385);
  B(shell, M.trim, 1.24, 0.025, 0.03, 1.28, 2.74, 1.385);

  /* ------------------------------------------------- front / windshield */

  const FRONT_X = 2.5;
  B(shell, M.wallLow, 0.1, 0.88, 2.9, FRONT_X, FLOOR + 0.44, 0); // lower front panel
  B(shell, M.wall, 0.1, 0.45, 2.9, FRONT_X, 3.22, 0); // header
  for (const s of [-1, 1]) {
    B(shell, M.wall, 0.12, 1.02, 0.27, FRONT_X, 2.53, s * 1.32); // A-pillars
  }
  const windshield = B(shell, glassMat, 0.02, 1.0, 2.38, FRONT_X + 0.02, 2.52, 0);
  windshield.receiveShadow = false;
  windshield.renderOrder = 6;
  // black surround inside the glass
  B(shell, M.rubber, 0.03, 0.06, 2.44, FRONT_X - 0.03, 2.04, 0);
  B(shell, M.rubber, 0.03, 0.06, 2.44, FRONT_X - 0.03, 3.0, 0);
  for (const s of [-1, 1]) B(shell, M.rubber, 0.03, 1.0, 0.06, FRONT_X - 0.03, 2.52, s * 1.2);
  // demister vents at windshield base
  B(shell, M.panel, 0.16, 0.05, 2.0, 2.34, 2.03, 0);
  for (let i = 0; i < 7; i++) B(detail, M.rubber, 0.1, 0.012, 0.18, 2.3, 2.06, -0.75 + i * 0.25);
  // Second inner gasket bead + corner gussets + narrow centre gasket strip
  B(shell, M.rubber, 0.02, 0.035, 2.4, FRONT_X - 0.055, 2.055, 0);
  B(shell, M.rubber, 0.02, 0.035, 2.4, FRONT_X - 0.055, 2.985, 0);
  for (const s of [-1, 1]) B(shell, M.rubber, 0.02, 0.98, 0.035, FRONT_X - 0.055, 2.52, s * 1.195);
  B(shell, M.rubber, 0.018, 0.94, 0.032, FRONT_X - 0.002, 2.52, 0); // centre bonded-glass gasket
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const gusset = B(shell, M.rubber, 0.022, 0.17, 0.05, FRONT_X - 0.055, 2.52 + sy * 0.44, sx * 1.16);
      gusset.rotation.z = sx * sy * 0.78;
    }
  }
  // Grime/reflection overlay (static texture; opacity rises in rain, hidden on low)
  const windscreenOverlayMat = new THREE.MeshBasicMaterial({
    map: track(makeWindscreenTexture()),
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const windscreenOverlay = new THREE.Mesh(new THREE.PlaneGeometry(2.38, 1.0), windscreenOverlayMat);
  windscreenOverlay.position.set(FRONT_X - 0.015, 2.52, 0);
  windscreenOverlay.rotation.y = -Math.PI / 2;
  windscreenOverlay.renderOrder = 8;
  shell.add(windscreenOverlay);
  // Exterior cowl trim strip + washer nozzles (brass tips are micro detail)
  B(shell, M.trim, 0.04, 0.02, 2.3, FRONT_X + 0.02, 2.005, 0);
  for (const nz of [-0.85, -0.35, 0.35, 0.85]) {
    B(shell, M.darkMetal, 0.06, 0.035, 0.07, FRONT_X + 0.06, 2.06, nz);
    const tip = C(shell, M.brass, 0.008, 0.01, 0.03, FRONT_X + 0.09, 2.085, nz, 8);
    tip.rotation.z = -0.5;
    microMesh(tip);
  }

  // Sun visors hanging from header, tilted toward the driver
  const visorPivots = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(2.38, 3.02, s * 0.58);
    pivot.rotation.z = -0.28;
    shell.add(pivot);
    const panel = B(pivot, visorMat, 0.015, 0.34, 0.98, 0, -0.18, 0);
    panel.renderOrder = 7;
    B(pivot, M.rubber, 0.02, 0.03, 0.98, 0, -0.36, 0);
    B(pivot, M.rubber, 0.02, 0.025, 0.98, 0, -0.015, 0); // top frame bar
    for (const e of [-1, 1]) B(pivot, M.rubber, 0.02, 0.34, 0.025, 0, -0.18, e * 0.49); // side edges
    B(pivot, M.rubber, 0.025, 0.05, 0.07, 0, -0.385, 0); // centre pull tab
    for (const e of [-1, 1]) {
      const disc = C(pivot, M.trim, 0.028, 0.028, 0.03, 0, -0.01, e * 0.5, 10);
      disc.rotation.x = Math.PI / 2; // pivot discs at both ends
    }
    visorPivots.push(pivot);
  }
  // Interior rear-view mirror on the header
  const mirror = new THREE.Group();
  mirror.position.set(2.34, 2.94, 0);
  mirror.rotation.z = 0.12;
  shell.add(mirror);
  B(mirror, M.rubber, 0.03, 0.16, 0.44, 0, 0, 0);
  B(mirror, mirrorMat, 0.012, 0.13, 0.4, -0.012, 0, 0);
  B(mirror, M.orange, 0.02, 0.04, 0.06, -0.02, -0.095, 0); // day/night flip tab
  B(shell, M.darkMetal, 0.04, 0.04, 2.2, 2.4, 3.03, 0); // visor header rail
  const mirrorArm = C(shell, M.darkMetal, 0.014, 0.014, 0.16, 2.42, 3.06, 0, 10);
  mirrorArm.rotation.z = 0.5;

  // Interior next-station LED above the windshield (illustrative wording)
  const ledTex = labelTexture("RL09  BALAGTAS", {
    canvasW: 512,
    canvasH: 80,
    fontSize: 44,
    bg: "#0a0d10",
    fg: "#ffb37a"
  });
  const led = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.14),
    new THREE.MeshBasicMaterial({ map: ledTex, toneMapped: false })
  );
  led.position.set(2.42, 3.24, 0);
  led.rotation.y = -Math.PI / 2;
  shell.add(led);
  B(shell, M.rubber, 0.05, 0.2, 0.98, 2.46, 3.24, 0);

  /* ------------------------------------------------------------- wipers */

  const wipers = [];
  function makeWiper(zSide) {
    const pivot = new THREE.Group();
    pivot.position.set(2.58, 2.14, zSide * 0.55);
    shell.add(pivot);
    const hub = C(pivot, M.darkMetal, 0.035, 0.035, 0.05, 0, 0, 0, 14);
    hub.rotation.z = Math.PI / 2;
    B(pivot, M.darkMetal, 0.018, 0.52, 0.03, 0, 0.27, 0); // arm
    B(pivot, M.trim, 0.011, 0.44, 0.013, 0.014, 0.23, 0.045); // parallel linkage rod
    const bladePivot = new THREE.Group();
    bladePivot.position.set(0, 0.52, 0);
    pivot.add(bladePivot);
    B(bladePivot, M.darkMetal, 0.016, 0.035, 0.46, 0, 0, 0); // blade bar
    B(bladePivot, M.darkMetal, 0.035, 0.02, 0.05, 0.015, 0.022, 0); // arm-to-blade bridge
    for (const e of [-1, 1]) microMesh(B(bladePivot, M.darkMetal, 0.02, 0.042, 0.03, 0, 0, e * 0.24)); // end caps
    for (const rz of [-0.12, 0.12]) microMesh(B(bladePivot, M.trim, 0.006, 0.008, 0.16, -0.011, 0.012, rz)); // spine ribs
    B(bladePivot, M.rubber, 0.022, 0.014, 0.46, 0, -0.022, 0); // rubber edge
    const w = { pivot, bladePivot, side: zSide };
    wipers.push(w);
    return w;
  }
  makeWiper(-1);
  makeWiper(1);
  function setWipers(sweep) {
    for (const w of wipers) {
      const a = w.side * (1.35 - sweep * 1.22);
      w.pivot.rotation.x = a;
      w.bladePivot.rotation.x = -a; // keep blade roughly flat to glass
    }
  }
  setWipers(0);

  /* ------------------------------------------- rear bulkhead + cab door */

  const REAR_X = -2.55;
  B(shell, M.wall, 0.08, CEIL - FLOOR, 0.39, REAR_X, (FLOOR + CEIL) / 2, -1.245);
  B(shell, M.wall, 0.08, CEIL - FLOOR, 1.79, REAR_X, (FLOOR + CEIL) / 2, 0.545);
  B(shell, M.wall, 0.08, 0.5, 0.7, REAR_X, 3.2, -0.7); // header over door
  // cab door (closed) in the opening z -1.05..-0.35
  const cabDoor = new THREE.Group();
  cabDoor.position.set(-2.5, 0, -0.7);
  shell.add(cabDoor);
  B(cabDoor, M.panel, 0.05, 1.8, 0.66, 0, FLOOR + 0.9, 0);
  B(cabDoor, M.trim, 0.015, 0.28, 0.6, 0.03, FLOOR + 0.16, 0); // kick plate
  const doorGlass = B(cabDoor, glassMat, 0.02, 0.46, 0.4, 0.02, 2.52, 0);
  doorGlass.renderOrder = 6;
  B(cabDoor, M.rubber, 0.03, 0.5, 0.46, 0.005, 2.52, 0).visible = false; // (frame hint, glass sits proud)
  B(cabDoor, M.darkMetal, 0.04, 0.04, 0.2, 0.05, 1.98, 0.22); // handle
  B(cabDoor, M.trim, 0.02, 0.06, 0.08, 0.035, 1.98, 0.3); // latch plate
  const cabLabel = new THREE.Mesh(
    new THREE.PlaneGeometry(0.3, 0.07),
    stdLabelMat(labelTexture("CAB", { canvasW: 192, canvasH: 48, fontSize: 30 }))
  );
  cabLabel.position.set(0.035, 2.84, 0);
  cabLabel.rotation.y = Math.PI / 2;
  cabDoor.add(cabLabel);
  // Door perimeter seal, hinges and overhead closer (rear, glimpsed at edges)
  B(cabDoor, M.rubber, 0.02, 0.05, 0.7, 0.035, FLOOR + 1.82, 0);
  for (const e of [-1, 1]) B(cabDoor, M.rubber, 0.02, 1.84, 0.05, 0.035, FLOOR + 0.92, e * 0.34);
  for (const hy of [FLOOR + 0.5, FLOOR + 1.4]) B(cabDoor, M.trim, 0.03, 0.09, 0.04, 0.04, hy, -0.35);
  B(cabDoor, M.darkMetal, 0.06, 0.07, 0.3, 0.05, FLOOR + 1.72, -0.15); // closer body
  const closerArm = B(cabDoor, M.trim, 0.02, 0.02, 0.34, 0.06, FLOOR + 1.78, -0.02);
  closerArm.rotation.y = 0.5;
  // grab rail beside door
  const grab = C(shell, M.trim, 0.016, 0.016, 1.0, -2.42, 2.05, -0.22, 12);
  grab.rotation.z = 0;
  B(shell, M.darkMetal, 0.12, 0.04, 0.04, -2.47, 2.5, -0.22);
  B(shell, M.darkMetal, 0.12, 0.04, 0.04, -2.47, 1.6, -0.22);

  // Assistant's fold seat + equipment cabinet + notice board + fan (rear)
  B(shell, M.seat, 0.45, 0.12, 0.55, -2.25, 1.62, 0.18);
  B(shell, M.seatInset, 0.4, 0.05, 0.5, -2.24, 1.7, 0.18);
  const asstBack = B(shell, M.seat, 0.12, 0.55, 0.55, -2.46, 1.98, 0.18);
  asstBack.rotation.z = 0.08;
  B(shell, M.darkMetal, 0.08, 0.42, 0.08, -2.32, 1.36, -0.02);
  B(shell, M.darkMetal, 0.08, 0.42, 0.08, -2.32, 1.36, 0.38);
  B(shell, M.panel, 0.18, 1.15, 0.85, -2.44, 1.78, 0.98);
  for (let i = 0; i < 5; i++) B(detail, M.rubber, 0.02, 0.04, 0.62, -2.34, 1.48 + i * 0.1, 0.98);
  B(shell, M.trim, 0.03, 0.05, 0.16, -2.33, 2.1, 0.68);
  B(shell, M.panel, 0.03, 0.42, 0.64, -2.5, 2.74, 0.18);
  const notice = new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.34),
    stdLabelMat(track(makeNoticeTexture()))
  );
  notice.position.set(-2.48, 2.74, 0.18);
  notice.rotation.y = Math.PI / 2;
  shell.add(notice);

  // Cab fan on rear bulkhead (blades spin; housing stays)
  const fan = new THREE.Group();
  fan.position.set(-2.36, 3.0, 0.98);
  shell.add(fan);
  const fanHousing = C(fan, M.panel, 0.17, 0.17, 0.09, 0, 0, 0, 24);
  fanHousing.rotation.z = Math.PI / 2;
  const fanRing = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.012, 8, 28), M.darkMetal);
  fanRing.position.x = 0.05;
  fanRing.rotation.y = Math.PI / 2;
  fan.add(fanRing);
  const fanBlades = new THREE.Group();
  fanBlades.position.x = 0.02;
  fan.add(fanBlades);
  microMesh(fanBlades); // spinning blades are high-quality-only detail
  for (let i = 0; i < 3; i++) {
    const holder = new THREE.Group();
    holder.rotation.x = (i * Math.PI * 2) / 3;
    fanBlades.add(holder);
    const blade = B(holder, M.darkMetal, 0.015, 0.24, 0.09, 0, 0.1, 0);
    blade.rotation.y = 0.5;
  }
  C(fanBlades, M.trim, 0.03, 0.03, 0.04, 0, 0, 0, 14).rotation.z = Math.PI / 2;

  /* ---------------------------------------------------------------- desk */

  const desk = new THREE.Group();
  shell.add(desk);
  // pedestal + driver-face vents / access seams
  B(desk, M.desk, 1.2, 0.68, 2.55, 1.75, FLOOR + 0.34, 0);
  for (let i = 0; i < 4; i++) B(desk, M.rubber, 0.02, 0.035, 1.8, 1.14, 1.34 + i * 0.075, 0);
  B(desk, M.rubber, 0.012, 0.5, 0.02, 1.14, 1.5, 0.55);
  B(desk, M.rubber, 0.012, 0.5, 0.02, 1.14, 1.5, -0.55);
  // horizontal work slab (top y = 1.90)
  B(desk, M.deskTop, 1.53, 0.07, 2.66, 1.615, 1.865, 0);
  B(desk, M.panel, 0.7, 0.012, 2.3, 1.95, 1.904, 0); // inset mat toward brow
  for (const s of [-1, 1]) B(desk, M.desk, 0.55, 0.72, 0.08, 2.08, 1.51, s * 1.29); // side cheeks
  // cable trunking along right wall under desk
  B(detail, M.darkMetal, 1.6, 0.09, 0.09, 1.4, 1.24, 1.3);

  /* --------------------------------------------- instrument brow + screens */

  const BROW_RZ = -0.28;
  const brow = new THREE.Group();
  brow.position.set(2.02, 2.22, 0);
  brow.rotation.z = BROW_RZ;
  shell.add(brow);
  B(brow, M.desk, 0.08, 0.66, 2.62, 0, 0, 0);
  B(brow, M.orange, 0.025, 0.032, 2.55, -0.045, 0.315, 0); // livery accent strip
  // Raised brow lip toward the driver + warm worn front edge + status lamps
  B(brow, M.desk, 0.24, 0.04, 2.62, -0.14, 0.35, 0);
  B(brow, M.warmTrim, 0.02, 0.045, 2.62, -0.26, 0.35, 0);
  const browLampGreen = std(0x14301e, 0.35, 0, { emissive: 0x2fe07a, emissiveIntensity: 0.9 });
  const browLampAmber = std(0x33270d, 0.35, 0, { emissive: 0xffc857, emissiveIntensity: 0.9 });
  const browLampMats = [browLampGreen, browLampGreen, browLampAmber, browLampGreen, browLampAmber, browLampGreen];
  browLampMats.forEach((lm, i) => {
    const lamp = C(brow, lm, 0.014, 0.014, 0.016, -0.275, 0.35, -1.05 + i * 0.42, 10);
    lamp.rotation.z = Math.PI / 2;
  });
  const badge = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.06),
    stdLabelMat(labelTexture("PNR · EM1001", { canvasW: 320, canvasH: 48, fontSize: 26, bg: "#151b21" }))
  );
  badge.position.set(-0.05, -0.29, 0);
  badge.rotation.y = -Math.PI / 2;
  brow.add(badge);
  // desk floodlight strip under the brow
  B(shell, domePanelMat, 0.03, 0.018, 2.2, 1.88, 1.99, 0).rotation.z = BROW_RZ;

  const dmiScreen = createDynamicScreen(512, 336);
  const speedoScreen = createDynamicScreen(256, 256);
  const systemScreen = createDynamicScreen(512, 364);
  const cctvScreen = createDynamicScreen(512, 400);
  const radioScreen = createDynamicScreen(320, 224);
  [dmiScreen, speedoScreen, systemScreen, cctvScreen, radioScreen].forEach((s) => track(s.texture));

  const screenFaceMats = []; // brightness-balanced per time-of-day in update()
  const screenLedMat = std(0x14301e, 0.35, 0, { emissive: 0x2fe07a, emissiveIntensity: 1.4 });
  function screenPanel(screen, w, h, x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.z = BROW_RZ;
    shell.add(g);
    B(g, M.rubber, 0.055, h + 0.07, w + 0.07, 0, 0, 0);
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: screen.texture, toneMapped: false })
    );
    face.position.set(-0.032, 0, 0);
    face.rotation.y = -Math.PI / 2;
    g.add(face);
    screenFaceMats.push(face.material);
    const pwr = C(g, screenLedMat, 0.009, 0.009, 0.012, -0.032, -(h / 2 + 0.018), w / 2 - 0.09, 8);
    pwr.rotation.z = Math.PI / 2;
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const screw = C(g, M.trim, 0.007, 0.007, 0.01, -0.03, sy * (h / 2 + 0.018), sz * (w / 2 + 0.018), 8);
        screw.rotation.z = Math.PI / 2;
        microMesh(screw);
      }
    }
    for (const sz of [-1, 1]) B(g, M.darkMetal, 0.1, 0.045, 0.045, 0.06, 0, sz * w * 0.25); // mount arms to brow
    return g;
  }
  screenPanel(dmiScreen, 0.8, 0.52, 1.96, 2.26, -0.52);
  screenPanel(systemScreen, 0.56, 0.4, 1.97, 2.25, 0.78);
  screenPanel(cctvScreen, 0.36, 0.28, 1.97, 2.22, -1.1);

  // DMI soft-key strip under the DMI bezel
  const dmiKeys = new THREE.Group();
  dmiKeys.position.set(1.9, 1.97, -0.52);
  dmiKeys.rotation.z = BROW_RZ;
  shell.add(dmiKeys);
  B(dmiKeys, M.panel, 0.03, 0.05, 0.56, 0, 0, 0);
  for (let i = 0; i < 5; i++) {
    const btn = C(dmiKeys, M.knob, 0.016, 0.016, 0.02, -0.02, 0, -0.2 + i * 0.1, 14);
    btn.rotation.z = Math.PI / 2;
  }
  // DMI brightness dimmer knob at the end of the soft-key strip
  const dimmer = C(dmiKeys, M.knob, 0.024, 0.027, 0.025, -0.025, 0, 0.24, 14);
  dimmer.rotation.z = Math.PI / 2;
  B(dmiKeys, M.white, 0.008, 0.02, 0.006, -0.042, 0.012, 0.24);

  // Analogue speedometer (round dial, canvas-drawn needle)
  const speedo = new THREE.Group();
  speedo.position.set(1.96, 2.27, 0.18);
  speedo.rotation.z = BROW_RZ;
  shell.add(speedo);
  const speedoRing = C(speedo, M.darkMetal, 0.255, 0.255, 0.06, 0, 0, 0, 40);
  speedoRing.rotation.z = Math.PI / 2;
  const speedoFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.228, 48),
    new THREE.MeshBasicMaterial({ map: speedoScreen.texture, transparent: true, toneMapped: false })
  );
  speedoFace.position.set(-0.034, 0, 0);
  speedoFace.rotation.y = -Math.PI / 2;
  speedo.add(speedoFace);
  screenFaceMats.push(speedoFace.material);
  B(speedo, M.darkMetal, 0.1, 0.045, 0.045, 0.06, 0, 0.12);
  B(speedo, M.darkMetal, 0.1, 0.045, 0.045, 0.06, 0, -0.12);

  /* ----------------------------------------------------- levers + consoles */

  function makeLever(x, baseTopY, z, kind) {
    // rubber boot (static)
    C(shell, M.rubber, 0.03, 0.058, 0.09, x, baseTopY + 0.045, z, 16);
    const pivot = new THREE.Group();
    pivot.position.set(x, baseTopY + 0.06, z);
    pivot.rotation.z = 0.38;
    shell.add(pivot);
    C(pivot, M.trim, 0.016, 0.016, 0.3, 0, 0.15, 0, 12);
    const baseCap = C(pivot, M.trim, 0.045, 0.045, 0.03, 0, 0.02, 0, 16);
    baseCap.rotation.x = Math.PI / 2; // quadrant pivot cap (axis across cab)
    const ringGeo = new THREE.TorusGeometry(0.0255, 0.004, 6, 16); // shared by grip rings
    if (kind === "master") {
      const grip = C(pivot, M.knob, 0.024, 0.024, 0.3, 0, 0.32, 0, 14);
      grip.rotation.x = Math.PI / 2;
      const collar = C(pivot, M.trim, 0.03, 0.03, 0.05, 0, 0.32, 0, 14);
      collar.rotation.x = Math.PI / 2;
      const deadmanBtn = C(pivot, M.red, 0.011, 0.011, 0.014, -0.028, 0.32, 0, 10);
      deadmanBtn.rotation.z = Math.PI / 2; // driver-side deadman push on the grip
      for (const rz of [-0.11, -0.05, 0.05, 0.11]) {
        const ring = new THREE.Mesh(ringGeo, M.rubber);
        ring.position.set(0, 0.32, rz);
        pivot.add(ring);
        microMesh(ring);
      }
      for (const s of [-1, 1]) {
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.029, 14, 10), M.knob);
        ball.position.set(0, 0.32, s * 0.15);
        pivot.add(ball);
      }
    } else {
      const grip = C(pivot, M.knob, 0.023, 0.023, 0.2, 0, 0.3, 0, 14);
      grip.rotation.x = Math.PI / 2;
      const collar = C(pivot, M.trim, 0.028, 0.028, 0.045, 0, 0.3, 0, 14);
      collar.rotation.x = Math.PI / 2;
      for (const rz of [-0.055, 0.055]) {
        const ring = new THREE.Mesh(ringGeo, M.rubber);
        ring.position.set(0, 0.3, rz);
        pivot.add(ring);
        microMesh(ring);
      }
      const endBall = new THREE.Mesh(new THREE.SphereGeometry(0.028, 14, 10), M.red);
      endBall.position.set(0, 0.3, 0.1);
      pivot.add(endBall);
      const endBall2 = new THREE.Mesh(new THREE.SphereGeometry(0.028, 14, 10), M.knob);
      endBall2.position.set(0, 0.3, -0.1);
      pivot.add(endBall2);
      B(pivot, M.trim, 0.03, 0.05, 0.03, -0.025, 0.26, 0); // trigger blade
    }
    return pivot;
  }

  function quadrantPlate(x, baseTopY, z, outSide, notches) {
    B(shell, M.panel, 0.44, 0.24, 0.025, x, baseTopY + 0.13, z + outSide * 0.17);
    for (let i = 0; i < notches; i++) {
      const a = 0.55 - (i / (notches - 1)) * 1.1;
      const tx = x - Math.sin(a) * 0.2;
      const ty = baseTopY + 0.06 + Math.cos(a) * 0.2;
      const tick = B(shell, M.white, 0.014, 0.045, 0.008, tx, ty, z + outSide * 0.186);
      tick.rotation.z = a;
    }
  }

  // Master controller console (left of driver)
  B(shell, M.desk, 0.54, 0.16, 0.42, 1.35, 1.98, -0.9);
  quadrantPlate(1.38, 2.06, -0.9, -1, 5);
  const masterPivot = makeLever(1.38, 2.06, -0.9, "master");
  driverLabel("MASTER CONTROLLER", 0.36, 0.07, 1.07, 1.98, -0.9, { fontSize: 24 });
  // horn push on master console
  C(shell, M.knob, 0.024, 0.028, 0.03, 1.18, 2.075, -0.71, 14);
  surfaceLabel(shell, "HORN", 0.12, 0.035, 1.18, 2.062, -0.71, { fontSize: 26 });
  // ATC/ATO selector rotary on the master console corner
  C(shell, M.knob, 0.03, 0.034, 0.035, 1.16, 2.078, -1.04, 18);
  B(shell, M.white, 0.012, 0.006, 0.028, 1.16, 2.098, -1.025); // pointer mark
  driverLabel("ATC/ATO", 0.15, 0.045, 1.07, 1.98, -1.03, { fontSize: 26 });

  // Brake handle console (right of driver)
  B(shell, M.desk, 0.48, 0.14, 0.38, 1.32, 1.97, 0.22);
  quadrantPlate(1.34, 2.04, 0.22, 1, 4);
  const brakePivot = makeLever(1.34, 2.04, 0.22, "brake");
  driverLabel("BRAKE", 0.2, 0.07, 1.07, 1.97, 0.22, { fontSize: 28 });

  // Emergency brake mushroom on the left desk corner
  C(shell, M.yellow, 0.06, 0.065, 0.025, 1.62, 1.913, -1.18, 20);
  C(shell, M.darkMetal, 0.02, 0.02, 0.03, 1.62, 1.94, -1.18, 12);
  C(shell, M.red, 0.048, 0.052, 0.038, 1.62, 1.972, -1.18, 20);
  surfaceLabel(shell, "EMERGENCY", 0.24, 0.045, 1.47, 1.903, -1.18, { fontSize: 24 });

  /* ---------------------------------------------- sloped desk panels */

  function slopedPanel(x, y, z, wAcross, dAlong, rz = 0.48) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.z = rz;
    shell.add(g);
    B(g, M.panel, dAlong, 0.05, wAcross, 0, 0, 0);
    return g;
  }

  // Switch panel in front of the driver: headlight / wiper knobs + lamps
  const headLampMat = new THREE.MeshStandardMaterial({
    color: 0x1d2b1d,
    emissive: 0x54d98c,
    emissiveIntensity: 0.15,
    roughness: 0.4
  });
  const switchPanel = slopedPanel(1.34, 1.96, -0.35, 0.58, 0.4, 0.45);
  for (const [lz, label] of [[-0.15, "HEADLIGHT"], [0.15, "WIPER"]]) {
    C(switchPanel, M.knob, 0.03, 0.034, 0.035, -0.06, 0.045, lz, 18);
    B(switchPanel, M.white, 0.008, 0.006, 0.02, -0.06, 0.065, lz);
    surfaceLabel(switchPanel, label, 0.16, 0.038, 0.08, 0.028, lz, { fontSize: 24 });
  }
  C(switchPanel, headLampMat, 0.017, 0.017, 0.02, 0.12, 0.04, 0, 14);
  surfaceLabel(switchPanel, "LIGHTS", 0.14, 0.038, -0.14, 0.028, 0, { fontSize: 24 });
  // Extra rocker bank (front row) with labels on the brow-side row
  const rockers = [
    [-0.21, "DIMMER", M.knob, 0.18],
    [-0.07, "ATC", M.red, -0.18],
    [0.07, "PANTO", M.orange, 0.18],
    [0.21, "WASHER", M.knob, -0.18]
  ];
  for (const [rz, label, mat, tilt] of rockers) {
    const rocker = B(switchPanel, mat, 0.05, 0.026, 0.045, -0.15, 0.042, rz);
    rocker.rotation.z = tilt;
    surfaceLabel(switchPanel, label, 0.12, 0.032, 0.16, 0.028, rz, { fontSize: 24 });
  }

  // Door control panel: OPEN / CLOSE pushbuttons + status lamps
  const openLampMat = new THREE.MeshStandardMaterial({
    color: 0x14301e,
    emissive: 0x2fe07a,
    emissiveIntensity: 0.15,
    roughness: 0.35
  });
  const closeLampMat = new THREE.MeshStandardMaterial({
    color: 0x331414,
    emissive: 0xff5c5c,
    emissiveIntensity: 0.15,
    roughness: 0.35
  });
  const interlockLampMat = new THREE.MeshStandardMaterial({
    color: 0x33270d,
    emissive: 0xffc857,
    emissiveIntensity: 0.12,
    roughness: 0.35
  });
  const doorPanel = slopedPanel(1.42, 1.97, 0.66, 0.48, 0.44, 0.48);
  surfaceLabel(doorPanel, "DOOR CONTROLS", 0.3, 0.045, -0.17, 0.028, 0, { fontSize: 24 });
  const openBtnMat = std(0x1e7a45, 0.4, 0.1, { emissive: 0x1e7a45, emissiveIntensity: 0.35 });
  const closeBtnMat = std(0x9c2b2b, 0.4, 0.1, { emissive: 0x9c2b2b, emissiveIntensity: 0.25 });
  function doorButton(mat, z) {
    C(doorPanel, M.rubber, 0.054, 0.054, 0.012, 0.0, 0.032, z, 20);
    const btn = C(doorPanel, mat, 0.043, 0.047, 0.038, 0.0, 0.052, z, 20);
    btn.userData.baseY = 0.052;
    return btn;
  }
  const openBtn = doorButton(openBtnMat, -0.12);
  const closeBtn = doorButton(closeBtnMat, 0.12);
  surfaceLabel(doorPanel, "OPEN", 0.13, 0.035, 0.09, 0.028, -0.12, { fontSize: 26 });
  surfaceLabel(doorPanel, "CLOSE", 0.13, 0.035, 0.09, 0.028, 0.12, { fontSize: 26 });
  C(doorPanel, openLampMat, 0.018, 0.018, 0.02, 0.17, 0.038, -0.12, 14);
  C(doorPanel, closeLampMat, 0.018, 0.018, 0.02, 0.17, 0.038, 0.12, 14);
  C(doorPanel, interlockLampMat, 0.018, 0.018, 0.02, 0.17, 0.038, 0, 14);

  // GSM-R radio panel + handset + coiled cord (right desk corner)
  const radioPanel = slopedPanel(1.52, 1.96, 1.1, 0.38, 0.4, 0.48);
  const radioFaceMat = new THREE.MeshBasicMaterial({ map: radioScreen.texture, toneMapped: false });
  screenFaceMats.push(radioFaceMat);
  const radioFace = deskPlaneMesh(0.32, 0.26, radioFaceMat);
  radioFace.position.set(0.01, 0.028, 0);
  radioPanel.add(radioFace);
  surfaceLabel(radioPanel, "TRAIN RADIO", 0.22, 0.04, -0.175, 0.028, 0, { fontSize: 24 });
  // Handset clipped to the right A-pillar below the first-aid box (in view)
  const cradle = new THREE.Group();
  cradle.position.set(2.36, 1.99, 1.3);
  cradle.rotation.z = 0.06;
  shell.add(cradle);
  B(cradle, M.knob, 0.055, 0.26, 0.075, 0, 0, 0);
  B(cradle, M.rubber, 0.02, 0.07, 0.055, -0.03, 0.08, 0);
  B(cradle, std(0x2fe07a, 0.4, 0, { emissive: 0x2fe07a, emissiveIntensity: 0.6 }), 0.015, 0.02, 0.03, -0.032, -0.04, 0);
  B(cradle, M.orange, 0.02, 0.05, 0.02, -0.035, 0.02, 0.045); // PTT button
  B(shell, M.darkMetal, 0.08, 0.16, 0.1, 2.44, 1.99, 1.3); // wall bracket
  const cordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(2.36, 1.86, 1.3),
    new THREE.Vector3(2.22, 1.8, 1.22),
    new THREE.Vector3(1.98, 1.86, 1.16),
    new THREE.Vector3(1.66, 1.98, 1.12)
  ]);
  const cord = new THREE.Mesh(new THREE.TubeGeometry(cordCurve, 20, 0.008, 6), M.rubber);
  shell.add(cord);
  microMesh(cord);

  /* ------------------------------------------------------------- seat */

  const seat = new THREE.Group();
  shell.add(seat);
  const SEAT_Z = -0.35;
  // suspension pedestal / bellows
  B(seat, M.darkMetal, 0.34, 0.1, 0.4, -0.32, FLOOR + 0.05, SEAT_Z);
  C(seat, M.rubber, 0.11, 0.14, 0.16, -0.32, FLOOR + 0.18, SEAT_Z, 16);
  C(seat, M.rubber, 0.13, 0.11, 0.16, -0.32, FLOOR + 0.34, SEAT_Z, 16);
  B(seat, M.darkMetal, 0.4, 0.08, 0.46, -0.32, FLOOR + 0.46, SEAT_Z);
  // cushion + backrest + headrest (behind the camera eye at x = 0)
  B(seat, M.seat, 0.58, 0.14, 0.62, -0.32, 1.68, SEAT_Z);
  B(seat, M.seatInset, 0.52, 0.05, 0.54, -0.32, 1.77, SEAT_Z);
  const backrest = B(seat, M.seat, 0.14, 0.72, 0.6, -0.66, 2.05, SEAT_Z);
  backrest.rotation.z = 0.08;
  const backInset = B(seat, M.seatInset, 0.05, 0.58, 0.46, -0.58, 2.05, SEAT_Z);
  backInset.rotation.z = 0.08;
  const headrest = B(seat, M.seat, 0.11, 0.24, 0.34, -0.71, 2.52, SEAT_Z);
  headrest.rotation.z = 0.08;
  const headInset = B(seat, M.seatInset, 0.04, 0.18, 0.26, -0.645, 2.52, SEAT_Z);
  headInset.rotation.z = 0.08; // headrest front cushion face
  const backShell = B(seat, M.panel, 0.03, 0.6, 0.52, -0.745, 2.05, SEAT_Z);
  backShell.rotation.z = 0.08; // hard rear shell panel
  B(seat, M.darkMetal, 0.04, 0.12, 0.04, -0.68, 2.36, SEAT_Z - 0.1);
  B(seat, M.darkMetal, 0.04, 0.12, 0.04, -0.68, 2.36, SEAT_Z + 0.1);
  // armrests
  for (const s of [-1, 1]) {
    B(seat, M.darkMetal, 0.06, 0.2, 0.05, -0.52, 1.83, SEAT_Z + s * 0.36);
    B(seat, M.seatInset, 0.46, 0.055, 0.09, -0.36, 1.95, SEAT_Z + s * 0.36);
  }
  // seat suspension control pod on the right armrest (micro detail)
  B(detail, M.panel, 0.16, 0.04, 0.1, -0.28, 1.995, SEAT_Z + 0.36);
  C(detail, M.knob, 0.012, 0.012, 0.015, -0.32, 2.02, SEAT_Z + 0.34, 10);
  C(detail, M.red, 0.012, 0.012, 0.015, -0.24, 2.02, SEAT_Z + 0.38, 10);
  // lap + shoulder belts (illustrative detail)
  B(detail, M.rubber, 0.09, 0.018, 0.5, -0.16, 1.79, SEAT_Z);
  B(detail, M.red, 0.07, 0.03, 0.09, -0.18, 1.8, SEAT_Z + 0.16);
  const strapL = B(detail, M.rubber, 0.018, 0.58, 0.065, -0.57, 2.08, SEAT_Z - 0.14);
  strapL.rotation.z = 0.16;
  const strapR = B(detail, M.rubber, 0.018, 0.58, 0.065, -0.57, 2.08, SEAT_Z + 0.14);
  strapR.rotation.z = -0.16;
  // vigilance (deadman) pedals in the footwell: a treadle pair + heel pad
  const pedal = B(shell, M.darkMetal, 0.3, 0.035, 0.22, 0.62, 1.3, SEAT_Z);
  pedal.rotation.z = 0.5;
  B(shell, M.darkMetal, 0.08, 0.16, 0.08, 0.55, 1.22, SEAT_Z);
  for (let i = 0; i < 4; i++) {
    const rib = B(shell, M.rubber, 0.03, 0.012, 0.2, 0.55 + i * 0.055, 1.335 + i * 0.028, SEAT_Z);
    rib.rotation.z = 0.5;
  }
  const pedal2 = B(shell, M.darkMetal, 0.3, 0.035, 0.2, 0.62, 1.3, SEAT_Z + 0.34);
  pedal2.rotation.z = 0.5;
  B(shell, M.darkMetal, 0.08, 0.16, 0.08, 0.55, 1.22, SEAT_Z + 0.34);
  B(detail, M.warmTrim, 0.36, 0.018, 0.34, 0.3, FLOOR + 0.02, SEAT_Z + 0.08); // heel pad
  // footrest bar ahead of the pedals, bracketed to the desk pedestal
  const footBar = C(shell, M.trim, 0.018, 0.018, 0.7, 0.95, 1.32, SEAT_Z + 0.1, 10);
  footBar.rotation.x = Math.PI / 2;
  for (const bz of [SEAT_Z - 0.18, SEAT_Z + 0.38]) B(shell, M.darkMetal, 0.22, 0.04, 0.04, 1.06, 1.32, bz);

  /* ------------------------------------------- emergency + small equipment */

  // Fire extinguisher bracketed to the desk pedestal driver face
  const ext = new THREE.Group();
  ext.position.set(1.05, 1.5, -1.02);
  shell.add(ext);
  C(ext, M.red, 0.065, 0.065, 0.44, 0, 0, 0, 18);
  C(ext, M.red, 0.065, 0.05, 0.05, 0, 0.24, 0, 18);
  C(ext, M.darkMetal, 0.018, 0.018, 0.06, 0, 0.29, 0, 10);
  B(ext, M.darkMetal, 0.1, 0.02, 0.025, 0, 0.33, 0);
  const extLabel = new THREE.Mesh(
    new THREE.PlaneGeometry(0.1, 0.13),
    stdLabelMat(labelTexture("FIRE", { canvasW: 96, canvasH: 128, fontSize: 34, bg: "#eef1f3", fg: "#b3231b" }))
  );
  extLabel.position.set(-0.062, 0.02, 0);
  extLabel.rotation.y = -Math.PI / 2;
  ext.add(extLabel);
  const hoseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.02, 0.3, 0.03),
    new THREE.Vector3(-0.07, 0.18, 0.07),
    new THREE.Vector3(-0.06, 0.02, 0.08)
  ]);
  const extHose = new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 16, 0.008, 6), M.rubber);
  ext.add(extHose);
  microMesh(extHose);
  microMesh(B(ext, M.white, 0.005, 0.06, 0.04, -0.06, -0.12, 0.03)); // inspection tag
  B(shell, M.darkMetal, 0.06, 0.05, 0.18, 1.13, 1.62, -1.02);
  B(shell, M.darkMetal, 0.06, 0.05, 0.18, 1.13, 1.38, -1.02);

  // First-aid box on the right A-pillar (visible in cab view, right edge)
  B(shell, M.white, 0.06, 0.26, 0.3, 2.38, 2.32, 1.28);
  const cross = new THREE.Mesh(
    new THREE.PlaneGeometry(0.2, 0.2),
    new THREE.MeshStandardMaterial({ map: track(makeCrossTexture()), roughness: 0.6 })
  );
  cross.position.set(2.345, 2.32, 1.28);
  cross.rotation.y = -Math.PI / 2;
  shell.add(cross);
  B(shell, M.darkMetal, 0.08, 0.04, 0.2, 2.43, 2.32, 1.28);
  B(shell, M.red, 0.065, 0.045, 0.3, 2.38, 2.42, 1.28); // lid band
  const aidLabel = new THREE.Mesh(
    new THREE.PlaneGeometry(0.26, 0.04),
    stdLabelMat(labelTexture("FIRST AID", { canvasW: 256, canvasH: 48, fontSize: 30, bg: "#c62828", fg: "#ffffff" }))
  );
  aidLabel.position.set(2.345, 2.42, 1.28);
  aidLabel.rotation.y = -Math.PI / 2;
  shell.add(aidLabel);

  // Emergency call panel on the left A-pillar (driver-facing, in view)
  B(shell, M.panel, 0.05, 0.24, 0.26, 2.41, 2.28, -1.29);
  const emBtn = C(shell, M.red, 0.022, 0.022, 0.025, 2.38, 2.3, -1.29, 12);
  emBtn.rotation.z = Math.PI / 2;
  const emLabel = new THREE.Mesh(
    new THREE.PlaneGeometry(0.22, 0.05),
    stdLabelMat(labelTexture("EMERGENCY CALL", { canvasW: 256, canvasH: 56, fontSize: 28 }))
  );
  emLabel.position.set(2.382, 2.185, -1.29);
  emLabel.rotation.y = -Math.PI / 2;
  shell.add(emLabel);
  for (let i = 0; i < 3; i++) microMesh(B(detail, M.rubber, 0.01, 0.015, 0.1, 2.382, 2.36 - i * 0.04, -1.29));
  // Small placards: no-smoking on the left pillar, speed sticker low on the glass
  driverLabel("NO SMOKING", 0.24, 0.055, 2.435, 2.66, -1.29, { fontSize: 30, bg: "#7a1f1a" });
  driverLabel("MAX 120 km/h", 0.22, 0.06, 2.468, 2.14, -0.85, { fontSize: 28, bg: "#20262d" });
  // Grab handles on the desk cheeks (clear of the pillar props, in edge view)
  for (const s of [-1, 1]) {
    C(shell, M.trim, 0.016, 0.016, 0.5, 2.15, 1.55, s * 1.19, 12);
    B(shell, M.darkMetal, 0.04, 0.04, 0.12, 2.15, 1.74, s * 1.24);
    B(shell, M.darkMetal, 0.04, 0.04, 0.12, 2.15, 1.36, s * 1.24);
  }

  // Emergency hammer clipped to the left A-pillar
  const hammer = new THREE.Group();
  hammer.position.set(2.38, 2.3, -1.28);
  detail.add(hammer);
  B(hammer, M.red, 0.03, 0.2, 0.035, 0, -0.02, 0);
  B(hammer, M.trim, 0.032, 0.045, 0.12, 0, 0.1, 0);
  B(detail, M.darkMetal, 0.08, 0.03, 0.08, 2.43, 2.36, -1.28);
  B(detail, M.darkMetal, 0.08, 0.03, 0.08, 2.43, 2.22, -1.28);

  // Timetable sheet + pen + water bottle (desk life, detail group)
  const paperWrap = new THREE.Group();
  paperWrap.position.set(1.78, 1.906, 0.44);
  paperWrap.rotation.y = 0.16;
  detail.add(paperWrap);
  const paperTex = track(makePaperTexture()); // shared by sheet + clipboard paper
  const paper = deskPlaneMesh(
    0.3,
    0.4,
    new THREE.MeshStandardMaterial({ map: paperTex, roughness: 0.85 })
  );
  paperWrap.add(paper);
  // Clipboard with timetable sheet on the front-left desk (in view)
  const clip = new THREE.Group();
  clip.position.set(1.78, 1.915, -0.62);
  clip.rotation.y = 0.1;
  detail.add(clip);
  B(clip, M.warmTrim, 0.34, 0.015, 0.46, 0, 0, 0);
  const clipPaper = deskPlaneMesh(0.38, 0.28, new THREE.MeshStandardMaterial({ map: paperTex, roughness: 0.85 }));
  clipPaper.position.set(0, 0.01, 0);
  clip.add(clipPaper);
  B(clip, M.trim, 0.05, 0.02, 0.12, -0.145, 0.015, 0); // sprung clip
  microMesh(B(clip, M.rubber, 0.02, 0.006, 0.4, 0.06, 0.014, 0)); // elastic strap
  const pen = C(detail, M.orange, 0.006, 0.006, 0.15, 1.68, 1.918, 0.34, 8);
  pen.rotation.set(0, 0.5, Math.PI / 2);
  // Cup/bottle holder recess on the right desk (bottle sits in it, in view)
  C(shell, M.rubber, 0.055, 0.06, 0.018, 1.82, 1.909, 1.22, 20);
  C(shell, M.knob, 0.045, 0.045, 0.02, 1.82, 1.913, 1.22, 20);
  const bottle = new THREE.Group();
  bottle.position.set(1.82, 1.915, 1.22);
  detail.add(bottle);
  const bottleMat = new THREE.MeshStandardMaterial({
    color: 0x7fb4c9,
    transparent: true,
    opacity: 0.55,
    roughness: 0.25
  });
  C(bottle, bottleMat, 0.032, 0.035, 0.19, 0, 0.095, 0, 16);
  C(bottle, M.orange, 0.014, 0.02, 0.035, 0, 0.205, 0, 12);
  C(bottle, M.rubber, 0.037, 0.037, 0.02, 0, 0.01, 0, 16);

  // Document pocket on the left desk cheek, papers sticking out (edge view)
  B(detail, M.panel, 0.08, 0.28, 0.3, 1.77, 1.55, -1.29);
  B(detail, M.cream, 0.02, 0.34, 0.26, 1.78, 1.73, -1.29);

  // Cab intercom panel on the left wall beside the driver
  B(shell, M.panel, 0.22, 0.3, 0.04, 0.55, 2.3, -1.38);
  for (let i = 0; i < 3; i++) B(detail, M.rubber, 0.14, 0.018, 0.015, 0.55, 2.38 - i * 0.05, -1.355);
  C(shell, M.red, 0.02, 0.02, 0.025, 0.55, 2.2, -1.35, 12).rotation.x = Math.PI / 2;
  // Speaker grille high on the right wall
  B(shell, M.panel, 0.3, 0.18, 0.04, 0.9, 3.05, 1.38);
  for (let i = 0; i < 4; i++) B(detail, M.rubber, 0.22, 0.015, 0.015, 0.9, 3.11 - i * 0.04, 1.355);

  /* ---------------------------------------------------------------- lights */

  const domeLight = new THREE.PointLight(0xffe6c4, 0.7, 5, 2);
  domeLight.position.set(-0.2, 3.22, 0);
  shell.add(domeLight);
  const glowLight = new THREE.PointLight(0xbfd9ff, 0.35, 2.4, 2);
  glowLight.position.set(1.45, 2.32, 0);
  shell.add(glowLight);

  /* ------------------------------------------------------------- redraw */

  function redrawAll(current, speedKmh) {
    drawEtcsDmi(dmiScreen, current, speedKmh);
    drawSpeedometer(speedoScreen, current, speedKmh);
    drawSystemScreen(systemScreen, current, speedKmh);
    drawCctvScreen(cctvScreen, current);
    drawRadioScreen(radioScreen, current);
  }
  redrawAll(state, (state?.speed || 0) * 3.6);

  /* --------------------------------------------------------------- update */

  let shownSpeed = (state?.speed || 0) * 3.6;
  let leverThrottle = 0;
  let leverBrake = 0;
  let screenTimer = 0;
  let cctvTimer = 0;
  let radioTimer = 0;
  let wiperPhase = 0;
  let wiperAmount = 0;
  let domeLevel = 0.7;
  let glowLevel = 0.35;
  let overlayLevel = 0.5;
  // Screen redraw intervals (s) per quality tier, set by setQuality():
  // high ~8 Hz mains, medium 5 Hz, low 2 Hz mains with slow CCTV/radio.
  let screenInterval = 0.12;
  let cctvInterval = 0.45;
  let radioInterval = 0.6;
  let lastPausedMainKey = "";
  let lastPausedCctvKey = "";
  let lastPausedRadioKey = "";

  // Dirty-check key used only while paused (static photo/review states):
  // identical displayed values skip the canvas redraw + texture upload.
  function pausedKey(current, speedRounded) {
    return [
      speedRounded,
      current.doors,
      Math.round((current.doorOpenFraction || 0) * 20),
      Math.round((current.psdOpenFraction || 0) * 20),
      Math.round((current.throttle || 0) * 20),
      Math.round((current.brake || 0) * 20),
      current.signal,
      current.mode,
      current.message,
      current.doorInterlock ? 1 : 0,
      current.atPlatform ? 1 : 0,
      current.headlights ? 1 : 0,
      current.weather,
      current.timeOfDay,
      Math.round(current.speedLimitKmh || 120)
    ].join("|");
  }

  function damp(current, target, rate, dt) {
    return current + (target - current) * (1 - Math.exp(-rate * dt));
  }

  function update(dt, current) {
    group.visible = current.cameraMode === "cab";
    if (!group.visible) return;

    const t = current.elapsed || 0;
    const speedKmh = Math.max(0, (current.speed || 0) * 3.6);
    shownSpeed = damp(shownSpeed, speedKmh, 7, dt);

    // Throttle / brake levers: knob travels back (off) → forward (applied)
    leverThrottle = damp(leverThrottle, current.throttle || 0, 10, dt);
    leverBrake = damp(leverBrake, current.brake || 0, 10, dt);
    masterPivot.rotation.z = 0.38 - leverThrottle * 0.8;
    brakePivot.rotation.z = 0.32 - leverBrake * 0.8;

    // Door feedback: lamps + button travel
    const frac = current.doorOpenFraction || 0;
    const opening = current.doors === "opening" || current.doors === "open" || frac > 0.05;
    const closed = !opening && frac <= 0.05;
    openLampMat.emissiveIntensity = damp(openLampMat.emissiveIntensity, opening ? 2.4 : 0.15, 12, dt);
    closeLampMat.emissiveIntensity = damp(closeLampMat.emissiveIntensity, closed ? 2.0 : 0.15, 12, dt);
    interlockLampMat.emissiveIntensity = damp(
      interlockLampMat.emissiveIntensity,
      current.doorInterlock ? 2.4 : 0.12,
      12,
      dt
    );
    openBtn.position.y = openBtn.userData.baseY - (opening ? 0.012 : 0);
    closeBtn.position.y = closeBtn.userData.baseY - (current.doors === "closing" || closed ? 0.012 : 0);
    headLampMat.emissiveIntensity = damp(headLampMat.emissiveIntensity, current.headlights ? 2.2 : 0.15, 10, dt);

    // Wipers sweep only in rain, then settle back to the parked position
    const raining = current.weather === "rain";
    wiperAmount = damp(wiperAmount, raining ? 1 : 0, 2.5, dt);
    if (raining) wiperPhase += dt * 2.4 * Math.max(wiperAmount, 0.001);
    setWipers(wiperAmount * (0.5 + 0.5 * Math.sin(wiperPhase)));

    // Cab fan (blades hidden on low/med via micro tier) + body vibration
    if (fanBlades.visible) fanBlades.rotation.x += dt * 7;
    const vib = Math.min(1, (current.speed || 0) / 25);
    shell.position.y = (Math.sin(t * 27) * 0.0012 + Math.sin(t * 41) * 0.0006) * vib;
    shell.rotation.z = Math.sin(t * 19) * 0.0006 * vib;

    // Lighting mood: brighter cab light and screen glow at night
    const tod = current.timeOfDay || "day";
    const domeTarget = tod === "night" ? 2.4 : tod === "golden" ? 1.2 : 0.7;
    const glowTarget = tod === "night" ? 0.95 : tod === "golden" ? 0.55 : 0.38;
    domeLevel = damp(domeLevel, domeTarget, 3, dt);
    glowLevel = damp(glowLevel, glowTarget, 3, dt);
    domeLight.intensity = domeLevel;
    domePanelMat.emissiveIntensity = 0.25 + domeLevel * 0.55;
    glowLight.intensity = glowLevel + Math.sin(t * 11) * 0.02 * (tod === "night" ? 1 : 0.4);
    // Screen faces: slightly dialled back in day/golden so they don't blow
    // out against the lit cab; full brightness at night. (5 scalar sets.)
    const faceLevel = tod === "night" ? 1.0 : tod === "golden" ? 0.92 : 0.84;
    for (const m of screenFaceMats) m.color.setScalar(faceLevel);
    // Windscreen grime/rain overlay strengthens in rain, faint otherwise
    overlayLevel = damp(overlayLevel, raining ? 0.95 : 0.5, 3, dt);
    windscreenOverlayMat.opacity = overlayLevel;

    // Throttled screen redraws (quality-scaled intervals; while paused,
    // unchanged values skip the canvas redraw entirely — see pausedKey).
    const speedRounded = Math.round(shownSpeed);
    screenTimer += dt;
    if (screenTimer >= screenInterval) {
      screenTimer = 0;
      if (!current.paused) {
        drawEtcsDmi(dmiScreen, current, shownSpeed);
        drawSpeedometer(speedoScreen, current, shownSpeed);
        drawSystemScreen(systemScreen, current, shownSpeed);
      } else {
        const key = pausedKey(current, speedRounded);
        if (key !== lastPausedMainKey) {
          lastPausedMainKey = key;
          drawEtcsDmi(dmiScreen, current, shownSpeed);
          drawSpeedometer(speedoScreen, current, shownSpeed);
          drawSystemScreen(systemScreen, current, shownSpeed);
        }
      }
    }
    cctvTimer += dt;
    if (cctvTimer >= cctvInterval) {
      cctvTimer = 0;
      if (!current.paused) {
        drawCctvScreen(cctvScreen, current);
      } else {
        const key = pausedKey(current, speedRounded) + "|" + Math.floor(t / 60);
        if (key !== lastPausedCctvKey) {
          lastPausedCctvKey = key;
          drawCctvScreen(cctvScreen, current);
        }
      }
    }
    radioTimer += dt;
    if (radioTimer >= radioInterval) {
      radioTimer = 0;
      if (!current.paused) {
        drawRadioScreen(radioScreen, current);
      } else {
        const key = pausedKey(current, speedRounded) + "|" + Math.floor(t / 10);
        if (key !== lastPausedRadioKey) {
          lastPausedRadioKey = key;
          drawRadioScreen(radioScreen, current);
        }
      }
    }
  }

  // Quality tiers (honoured from main.js): high = everything + 8 Hz screens;
  // medium = micro props/co­rds/screws hidden, 5 Hz mains screens; low =
  // detail group + micro hidden, windscreen reflection overlay off, dim
  // env reflections, 2 Hz mains screens and slow CCTV/radio. Desk, brow
  // screens, speedometer, levers, seat core and windscreen always remain.
  function setQuality(level) {
    const aniso = level === "high" ? 8 : level === "medium" ? 4 : 1;
    for (const tex of allTextures) {
      tex.anisotropy = aniso;
      tex.needsUpdate = true;
    }
    detail.visible = level !== "low";
    const microVisible = level === "high";
    for (const m of micro) m.visible = microVisible;
    windscreenOverlay.visible = level !== "low";
    glassMat.envMapIntensity = level === "low" ? 0.25 : 1.2;
    mirrorMat.envMapIntensity = level === "low" ? 0.4 : 1.4;
    if (level === "medium") {
      screenInterval = 0.2; cctvInterval = 0.8; radioInterval = 1.1;
    } else if (level === "low") {
      screenInterval = 0.5; cctvInterval = 2.0; radioInterval = 2.5;
    } else {
      screenInterval = 0.12; cctvInterval = 0.45; radioInterval = 0.6;
    }
    screenTimer = 0; cctvTimer = 0; radioTimer = 0;
  }

  function dispose() {
    scene.remove(group);
    const geos = new Set();
    const mats = new Set();
    group.traverse((child) => {
      if (child.isMesh) {
        if (child.geometry) geos.add(child.geometry);
        const list = Array.isArray(child.material) ? child.material : [child.material];
        for (const m of list) if (m) mats.add(m);
      }
    });
    for (const g of geos) g.dispose();
    for (const m of mats) m.dispose();
    for (const tex of allTextures) tex.dispose();
  }

  return { object3D: group, update, setQuality, dispose };
}
