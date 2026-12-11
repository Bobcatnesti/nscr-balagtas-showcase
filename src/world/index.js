import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { COLORS, QUALITY, SCENE, TRACK } from "../core/config.js";

/**
 * NSCR Balagtas world: elevated double-track approach, catenary, Bulacan context.
 *
 * Accuracy notes (see docs/REFERENCES.md tiers):
 * - Tier A/B (from config): 1,435 mm gauge, tracks at z = ±2.1 m, right-hand
 *   running (northbound on +z), top of rail at y = 0, contact wire at 5.2 m,
 *   viaduct ~9.6 m above local ground (ground at y = -9.6).
 * - Tier B (standard NSCR systems, illustrative placement): side masts with
 *   cantilevers every ~48 m outside the station; slim centre masts between the
 *   tracks inside the station platform zone so no mast lands on a platform.
 *   Concrete slab track on a box girder, maintenance walkways, cable trays,
 *   ETCS-style lineside signals and cabinets.
 * - Tier C (illustrative context): MacArthur Highway parallel to the line,
 *   shopfronts, sari-sari stalls, billboards, water tower, old (Bigaa) station
 *   remnant, fishponds/rice plots, traffic. No real brands or logos.
 *
 * Station clearance: the main box girder stops either side of the station
 * concourse (x 350..450); through the station only the shallow track slab
 * (bottom y = -0.62) runs, which bears just above the concourse roof line
 * reserved by the station module (top ~y = -0.6) and stays clear of the
 * platform slabs (bottom y = 0.68) and PSD line (z = ±3.83).
 */

const GROUND_Y = -TRACK.viaductHeight; // -9.6
const DECK_X0 = -80;
const DECK_X1 = 880;
const STN_X0 = SCENE.platformStart; // 310
const STN_X1 = SCENE.platformEnd; // 490
const CROSS_X = [180, 620];
const HIGHWAY_Z = 20;

function mulberry32(seed) {
  return function random() {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Every canvas texture created by the world, for quality-tier anisotropy. */
const TEXTURE_REGISTRY = [];

function canvasTexture(w, h, draw, { repeat = false, srgb = true } = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d"), w, h);
  const tex = new THREE.CanvasTexture(canvas);
  TEXTURE_REGISTRY.push(tex);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.anisotropy = 4;
  return tex;
}

function fillColor(geo, hex) {
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  return geo;
}

/** Transformed/scaled box pushed onto a merge list. */
function pushBox(list, w, h, d, x, y, z, { rx = 0, ry = 0, rz = 0, color = null } = {}) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  if (color !== null) fillColor(g, color);
  list.push(g);
  return g;
}

/** Cylinder between two points, pushed onto a merge list. */
function pushTube(list, a, b, r, radial = 5, color = null) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const g = new THREE.CylinderGeometry(r, r, len, radial, 1, true);
  g.translate(0, len / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dir.normalize()
  );
  g.applyQuaternion(q);
  g.translate(a.x, a.y, a.z);
  if (color !== null) fillColor(g, color);
  list.push(g);
  return g;
}

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

/** Merge helper that tolerates mixing indexed and non-indexed parts. */
function mergeParts(list) {
  const norm = list.map((g) => (g.index ? g.toNonIndexed() : g));
  return mergeGeometries(norm);
}

/* ------------------------------------------------------------------ */
/*  Procedural textures                                                */
/* ------------------------------------------------------------------ */

function makeGroundTexture() {
  const rand = mulberry32(77);
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = "#5f7050";
    ctx.fillRect(0, 0, w, h);
    const greens = ["#6d814f", "#556b46", "#77875a", "#4d6242", "#8a8a63"];
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = greens[(rand() * greens.length) | 0];
      ctx.globalAlpha = 0.12 + rand() * 0.25;
      ctx.beginPath();
      ctx.ellipse(rand() * w, rand() * h, 4 + rand() * 30, 3 + rand() * 18, rand() * 3, 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = rand() > 0.5 ? "#39492f" : "#93a06d";
      ctx.fillRect(rand() * w, rand() * h, 2, 2 + rand() * 3);
    }
    ctx.globalAlpha = 1;
  }, { repeat: true });
}

function facadeSet(seed, rows, cols) {
  const rand = mulberry32(seed);
  const W = 512;
  const H = 512;
  const litGrid = [];
  for (let r = 0; r < rows; r++) {
    litGrid.push([]);
    for (let c = 0; c < cols; c++) litGrid[r].push(rand() < 0.3);
  }
  const map = canvasTexture(W, H, (ctx) => {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#e9e1d2");
    grad.addColorStop(1, "#c9bda6");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    // weather stains
    for (let i = 0; i < 46; i++) {
      ctx.fillStyle = "rgba(110,92,70,0.07)";
      ctx.beginPath();
      ctx.ellipse(rand() * W, rand() * H, 6 + rand() * 26, 14 + rand() * 50, 0, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(90,80,66,0.35)";
    ctx.fillRect(0, H - 8, W, 8);
    const cw = W / cols;
    const ch = H / rows;
    const glass = ["#26333d", "#31414c", "#1f2a33", "#3a4a55"];
    for (let r = 0; r < rows; r++) {
      // floor band line
      ctx.fillStyle = "rgba(70,60,45,0.18)";
      ctx.fillRect(0, r * ch + ch - 3, W, 3);
      for (let c = 0; c < cols; c++) {
        const x = c * cw + cw * 0.18;
        const y = r * ch + ch * 0.2;
        const ww = cw * 0.56;
        const wh = ch * 0.52;
        ctx.fillStyle = litGrid[r][c] ? "#7d6440" : glass[(rand() * glass.length) | 0];
        ctx.fillRect(x, y, ww, wh);
        ctx.fillStyle = "rgba(255,255,255,0.16)";
        ctx.fillRect(x, y, ww, 3);
        ctx.fillStyle = "rgba(0,0,0,0.25)";
        ctx.fillRect(x + ww / 2 - 1, y, 2, wh);
        if (rand() < 0.3) {
          // AC unit under window
          ctx.fillStyle = "#9aa0a2";
          ctx.fillRect(x + ww * 0.25, y + wh + 3, ww * 0.5, 8);
        }
      }
    }
  });
  const emissiveMap = canvasTexture(W, H, (ctx) => {
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, W, H);
    const cw = W / cols;
    const ch = H / rows;
    const warm = ["#ffb45c", "#ffd9a0", "#ff9a4d", "#cfe4ff"];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!litGrid[r][c]) continue;
        const x = c * cw + cw * 0.18;
        const y = r * ch + ch * 0.2;
        ctx.fillStyle = warm[(rand() * warm.length) | 0];
        ctx.globalAlpha = 0.75 + rand() * 0.25;
        ctx.fillRect(x, y, cw * 0.56, ch * 0.52);
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = "#000";
        ctx.fillRect(x + cw * 0.28 - 1, y, 2, ch * 0.52);
        ctx.globalAlpha = 1;
      }
    }
  });
  return { map, emissiveMap };
}

function makeSignTexture(lines, bg, fg, accent) {
  return canvasTexture(512, 128, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, 14, h);
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.font = "800 44px Segoe UI, Arial, sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillText(lines[0], 34, lines[1] ? 40 : h / 2 + 2);
    if (lines[1]) {
      ctx.fillStyle = fg;
      ctx.font = "600 27px Segoe UI, Arial, sans-serif";
      ctx.fillText(lines[1], 36, 92);
    }
    void fg;
  });
}

function makeBillboardTexture(title, sub, bg, accent) {
  return canvasTexture(512, 160, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(w * 0.55, 0);
    ctx.lineTo(w * 0.72, 0);
    ctx.lineTo(w * 0.2, h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 46px Segoe UI, Arial, sans-serif";
    ctx.fillText(title, 28, 70);
    ctx.font = "700 23px Segoe UI, Arial, sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.fillText(sub, 30, 113);
    ctx.fillStyle = "rgba(255,255,255,0.25)";
    ctx.fillRect(28, 131, 260, 3);
  });
}

function makeFlagTexture() {
  return canvasTexture(384, 256, (ctx, w, h) => {
    ctx.fillStyle = "#0038a8";
    ctx.fillRect(0, 0, w, h / 2);
    ctx.fillStyle = "#ce1126";
    ctx.fillRect(0, h / 2, w, h / 2);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w * 0.42, h / 2);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#fcd116";
    ctx.beginPath();
    ctx.arc(w * 0.13, h / 2, 17, 0, 7);
    ctx.fill();
    // very simplified sun/star sparkle: three small stars at triangle corners
    for (const [sx, sy] of [[18, 20], [18, h - 20], [w * 0.3, h / 2]]) {
      ctx.beginPath();
      ctx.arc(sx, sy, 6, 0, 7);
      ctx.fill();
    }
  });
}

function makeChainlinkTexture() {
  const tex = canvasTexture(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(168,176,180,0.95)";
    ctx.lineWidth = 3;
    const s = 32;
    for (let i = -h; i < w + h; i += s) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + h, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i + h, 0);
      ctx.lineTo(i, h);
      ctx.stroke();
    }
  }, { repeat: true });
  return tex;
}

function makeRainTexture() {
  return canvasTexture(32, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "rgba(190,215,235,0)");
    g.addColorStop(0.35, "rgba(190,215,235,0.75)");
    g.addColorStop(1, "rgba(190,215,235,0.1)");
    ctx.fillStyle = g;
    ctx.fillRect(w / 2 - 2, 0, 4, h);
    ctx.fillStyle = "rgba(200,225,245,0.35)";
    ctx.fillRect(w / 2 - 4, h * 0.4, 8, h * 0.3);
  });
}

/* ------------------------------------------------------------------ */
/*  Small vehicle / vegetation merged geometries (vertex colours)      */
/* ------------------------------------------------------------------ */

function coloredCyl(rTop, rBot, hgt, seg, x, y, z, color, rx = 0) {
  const g = new THREE.CylinderGeometry(rTop, rBot, hgt, seg);
  if (rx) g.rotateX(rx);
  g.translate(x, y, z);
  fillColor(g, color);
  return g;
}

function wheel(x, y, z, r = 0.34) {
  return coloredCyl(r, r, 0.18, 10, x, y, z, 0x16181b, Math.PI / 2);
}

function makeJeepneyGeometry() {
  const p = [];
  pushBox(p, 5.0, 0.72, 1.85, 0, 0.88, 0, { color: 0xffffff }); // body (instance tint)
  pushBox(p, 4.35, 0.52, 1.88, -0.2, 1.72, 0, { color: 0x232b32 }); // window band
  pushBox(p, 4.5, 0.08, 1.92, -0.2, 2.1, 0, { color: 0xe8e6df }); // roof
  pushBox(p, 0.75, 0.5, 1.7, 2.62, 0.98, 0, { color: 0xd6d9dc }); // hood
  pushBox(p, 0.12, 0.34, 1.7, 3.05, 0.62, 0, { color: 0x9ea4a8 }); // bumper
  pushBox(p, 5.02, 0.16, 1.87, 0, 0.62, 0, { color: 0xf2b13c }); // stripe (tinted)
  p.push(wheel(1.75, 0.34, 0.95), wheel(1.75, 0.34, -0.95), wheel(-1.75, 0.34, 0.95), wheel(-1.75, 0.34, -0.95));
  return mergeParts(p);
}

function makeTricycleGeometry() {
  const p = [];
  pushBox(p, 1.55, 0.5, 0.52, 0.85, 0.62, 0, { color: 0xffffff }); // motorbike body (tint)
  pushBox(p, 0.1, 0.55, 0.5, 1.62, 1.0, 0, { color: 0x2b3136 }); // front fork cowl
  pushBox(p, 0.55, 0.1, 0.4, 0.25, 1.12, 0, { color: 0x2b3136 }); // seat
  pushBox(p, 1.8, 0.72, 1.02, -0.6, 0.72, 0.82, { color: 0xe9e7e0 }); // sidecar tub (light)
  pushBox(p, 1.7, 0.07, 1.08, -0.6, 1.78, 0.82, { color: 0xffffff }); // canopy (tint edge)
  for (const [px, pz] of [[-1.35, 0.4], [-1.35, 1.24], [0.15, 0.4], [0.15, 1.24]]) {
    pushBox(p, 0.06, 0.72, 0.06, px, 1.4, pz, { color: 0x3a4046 });
  }
  p.push(wheel(1.75, 0.32, 0, 0.32), wheel(0.05, 0.32, 0, 0.32), wheel(-0.6, 0.3, 0.82, 0.3));
  return mergeParts(p);
}

function makeCarGeometry() {
  const p = [];
  pushBox(p, 4.25, 0.58, 1.78, 0, 0.66, 0, { color: 0xffffff }); // body (tint)
  pushBox(p, 2.3, 0.5, 1.62, -0.15, 1.18, 0, { color: 0x222a31 }); // cabin glass
  pushBox(p, 2.45, 0.08, 1.7, -0.15, 1.47, 0, { color: 0xe8e8e8 }); // roof
  pushBox(p, 4.3, 0.14, 1.8, 0, 0.42, 0, { color: 0x777d84 }); // sill
  p.push(wheel(1.4, 0.33, 0.85), wheel(1.4, 0.33, -0.85), wheel(-1.4, 0.33, 0.85), wheel(-1.4, 0.33, -0.85));
  return mergeParts(p);
}

function makePalmGeometry() {
  const H = 5.6;
  // trunk with a gentle bend toward +x at the top
  const trunk = new THREE.CylinderGeometry(0.09, 0.17, H, 6, 5);
  trunk.translate(0, H / 2, 0);
  {
    const pos = trunk.attributes.position;
    const col = new Float32Array(pos.count * 3);
    const base = new THREE.Color(0x6d563e);
    const tip = new THREE.Color(0x8a7154);
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = THREE.MathUtils.clamp(y / H, 0, 1);
      pos.setX(i, pos.getX(i) + t * t * 0.6);
      tmp.lerpColors(base, tip, t);
      col[i * 3] = tmp.r;
      col[i * 3 + 1] = tmp.g;
      col[i * 3 + 2] = tmp.b;
    }
    trunk.setAttribute("color", new THREE.BufferAttribute(col, 3));
    trunk.computeVertexNormals();
  }
  const parts = [trunk];
  const top = V3(0.6, H, 0);
  const positions = [];
  const colors = [];
  const uvs = [];
  const deep = new THREE.Color(0x2f5d33);
  const lite = new THREE.Color(0x5d8a46);
  const tmpC = new THREE.Color();
  const rand = mulberry32(4242);
  for (let f = 0; f < 8; f++) {
    const a = (f / 8) * Math.PI * 2 + rand() * 0.35;
    const dirX = Math.cos(a);
    const dirZ = Math.sin(a);
    const len = 2.4 + rand() * 0.7;
    const segs = 4;
    let prevL = null;
    let prevR = null;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const px = top.x + dirX * len * t;
      const pz = top.z + dirZ * len * t;
      const py = top.y + Math.sin(t * Math.PI) * 0.55 - t * t * 1.25;
      const wdt = 0.36 * (1 - t * 0.78);
      tmpC.lerpColors(deep, lite, t);
      const lx = px - dirZ * wdt;
      const lz = pz + dirX * wdt;
      const rx = px + dirZ * wdt;
      const rz = pz - dirX * wdt;
      const L = [lx, py, lz];
      const R = [rx, py, rz];
      if (prevL) {
        positions.push(...prevL, ...prevR, ...L, ...prevR, ...R, ...L);
        for (let k = 0; k < 6; k++) {
          colors.push(tmpC.r, tmpC.g, tmpC.b);
          uvs.push(0, 0);
        }
      }
      prevL = L;
      prevR = R;
    }
  }
  const fronds = new THREE.BufferGeometry();
  fronds.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  fronds.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  fronds.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  fronds.computeVertexNormals();
  parts.push(fronds);
  for (let i = 0; i < 3; i++) {
    const nut = new THREE.SphereGeometry(0.11, 6, 5);
    nut.translate(top.x + (rand() - 0.5) * 0.3, top.y - 0.15, top.z + (rand() - 0.5) * 0.3);
    fillColor(nut, 0x6b4a2a);
    parts.push(nut);
  }
  return mergeParts(parts);
}

function makeTreeGeometry() {
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.09, 0.16, 2.6, 6);
  trunk.translate(0, 1.3, 0);
  fillColor(trunk, 0x5d4a36);
  parts.push(trunk);
  const rand = mulberry32(913);
  const greens = [0x3d6039, 0x4c7040, 0x2f5230, 0x5d7f43];
  const blobs = [
    [0, 3.4, 0, 1.7],
    [0.9, 2.9, 0.3, 1.15],
    [-0.8, 3.0, -0.4, 1.05],
    [0.1, 4.2, -0.5, 1.0],
  ];
  for (const [x, y, z, r] of blobs) {
    const b = new THREE.IcosahedronGeometry(r, 1);
    b.scale(1, 0.78, 1);
    b.translate(x, y, z);
    fillColor(b, greens[(rand() * greens.length) | 0]);
    parts.push(b);
  }
  return mergeParts(parts);
}

function makeBusGeometry() {
  const p = [];
  pushBox(p, 9.2, 2.2, 2.45, 0, 1.62, 0, { color: 0xffffff }); // body (instance tint)
  pushBox(p, 8.7, 0.85, 2.48, -0.1, 2.15, 0, { color: 0x22303a }); // window band
  pushBox(p, 0.1, 1.1, 2.2, 4.62, 1.95, 0, { color: 0x22303a }); // windshield
  pushBox(p, 9.24, 0.3, 2.47, 0, 0.62, 0, { color: 0xcfd4d8 }); // skirt
  pushBox(p, 9.24, 0.34, 2.47, 0, 1.08, 0, { color: 0xffffff }); // stripe (tinted)
  pushBox(p, 3.2, 0.22, 1.7, -0.6, 2.86, 0, { color: 0x9aa0a4 }); // roof AC pod
  pushBox(p, 0.14, 0.4, 2.3, 4.68, 0.55, 0, { color: 0x8b9094 }); // bumper
  p.push(wheel(3.1, 0.44, 1.15, 0.44), wheel(3.1, 0.44, -1.15, 0.44), wheel(-3.1, 0.44, 1.15, 0.44), wheel(-3.1, 0.44, -1.15, 0.44));
  return mergeParts(p);
}

function makePersonGeometry() {
  // Low-poly standing figure facing +x (~1.75 m). Vertex colours; instance
  // tints are near-white pastels so skin/hair stay readable.
  const p = [];
  for (const s of [-1, 1]) {
    pushBox(p, 0.15, 0.78, 0.14, 0, 0.42, s * 0.1, { color: 0x3a3f4a }); // legs
    pushBox(p, 0.24, 0.09, 0.14, 0.04, 0.05, s * 0.1, { color: 0x222222 }); // shoes
    const arm = new THREE.BoxGeometry(0.1, 0.56, 0.1);
    arm.rotateZ(s * 0.1);
    arm.translate(-0.01, 1.06, s * 0.27);
    fillColor(arm, 0xe8e0d0); // arms (sleeve/skin blend)
    p.push(arm);
  }
  pushBox(p, 0.24, 0.62, 0.38, 0, 1.12, 0, { color: 0xf2eee4 }); // torso (tintable)
  const head = new THREE.SphereGeometry(0.115, 8, 6);
  head.translate(0, 1.62, 0);
  fillColor(head, 0xc79b72);
  p.push(head);
  const hair = new THREE.SphereGeometry(0.12, 8, 5);
  hair.scale(1, 0.62, 1);
  hair.translate(-0.015, 1.69, 0);
  fillColor(hair, 0x241d18);
  p.push(hair);
  return mergeParts(p);
}

function makeStallGeometry() {
  // Sari-sari stall facing -z: wooden counter, posts, goods shelves, sachet
  // strips and side crates (fixed vertex colours; tarp canopy is separate).
  const p = [];
  const wood = 0x8a6a48;
  const woodDark = 0x6e5439;
  pushBox(p, 2.7, 0.08, 0.85, 0, 1.02, -0.55, { color: wood }); // counter top
  pushBox(p, 2.5, 0.85, 0.65, 0, 0.5, -0.5, { color: woodDark }); // counter body
  pushBox(p, 2.5, 0.06, 0.5, 0, 1.45, 0.35, { color: wood }); // back shelf
  pushBox(p, 2.5, 0.06, 0.4, 0, 0.55, 0.45, { color: woodDark }); // low shelf
  for (const [px, pz] of [[-1.3, -0.95], [1.3, -0.95], [-1.3, 0.55], [1.3, 0.55]]) {
    pushBox(p, 0.09, 2.3, 0.09, px, 1.15, pz, { color: woodDark });
  }
  pushBox(p, 2.85, 0.07, 0.12, 0, 2.18, -1.0, { color: wood }); // canopy front beam
  pushBox(p, 2.85, 0.07, 0.12, 0, 2.3, 0.6, { color: wood }); // canopy back beam
  // goods on the counter: little coloured tins/packs in two rows
  const goods = [0xd84b2f, 0xf2b13c, 0x3f9e5f, 0x2f6fd8, 0xe8e3d5, 0xb83a6e];
  const randG = mulberry32(555);
  for (let i = 0; i < 11; i++) {
    const gx = -1.1 + i * 0.22 + (randG() - 0.5) * 0.04;
    pushBox(p, 0.16, 0.22 + randG() * 0.14, 0.16, gx, 1.18, -0.72 + (i % 2) * 0.3, { color: goods[i % goods.length] });
  }
  // sachet strips hanging at the front
  for (let i = 0; i < 9; i++) {
    pushBox(p, 0.14, 0.5, 0.03, -1.0 + i * 0.25, 1.82, -1.02, { color: goods[(i + 2) % goods.length] });
  }
  // jars on the back shelf
  for (let i = 0; i < 7; i++) {
    pushBox(p, 0.2, 0.3, 0.2, -1.05 + i * 0.35, 1.63, 0.35, { color: goods[(i * 2) % goods.length] });
  }
  // side crates
  pushBox(p, 0.55, 0.42, 0.55, -1.75, 0.21, -0.4, { color: 0x7a7f85 });
  pushBox(p, 0.55, 0.42, 0.55, 1.78, 0.21, -0.2, { color: 0xa84f35 });
  pushBox(p, 0.5, 0.38, 0.5, -1.72, 0.61, -0.38, { color: 0x3f6d8a });
  return mergeParts(p);
}

function makeBambooGeometry() {
  // Clump of leaning culms with elongated leaf cones, origin at ground.
  const p = [];
  const randB = mulberry32(2718);
  const greens = [0x4d7a3d, 0x5d8a46, 0x3d6633];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + randB() * 0.5;
    const bx = Math.cos(a) * (0.25 + randB() * 0.55);
    const bz = Math.sin(a) * (0.25 + randB() * 0.55);
    const h = 4.2 + randB() * 1.8;
    const tx = bx * 2.1;
    const tz = bz * 2.1;
    pushTube(p, V3(bx, 0, bz), V3(tx, h, tz), 0.035, 5, 0x7d9a58);
    const leaf = new THREE.ConeGeometry(0.55, 2.0, 6);
    leaf.translate(0, 1.0, 0);
    leaf.rotateX((randB() - 0.5) * 0.5);
    leaf.rotateZ((randB() - 0.5) * 0.5);
    leaf.translate(tx, h - 0.5, tz);
    fillColor(leaf, greens[(randB() * greens.length) | 0]);
    p.push(leaf);
  }
  return mergeParts(p);
}

/* ------------------------------------------------------------------ */
/*  Main factory                                                       */
/* ------------------------------------------------------------------ */

export function createWorld(scene, state) {
  const group = new THREE.Group();
  group.name = "NSCRWorld";
  scene.add(group);
  const rand = mulberry32(20261210);
  const M = new THREE.Matrix4();
  const Q = new THREE.Quaternion();
  const E = new THREE.Euler();
  const S1 = V3(1, 1, 1);

  const wetMats = []; // {mat, dry, wet, dryEnv, wetEnv}
  const nightGlowMats = []; // {mat, night, golden}
  // quality tiers: lowHidden hidden on low; medHidden hidden on medium+low
  const lowHidden = [];
  const medHidden = [];
  let glowDiscMat = null; // streetlight pool discs (opacity driven per-frame)
  const pointLights = []; // station-approach practical lights (off on low)
  let pedestrianTick = null; // walker matrix updater (set by the people block)
  let headLensMesh = null;
  let tailLensMesh = null;
  function regWet(mat, dry, wet, dryEnv = 0.55, wetEnv = 1.25) {
    wetMats.push({ mat, dry, wet, dryEnv, wetEnv });
    return mat;
  }
  function regGlow(mat, night, golden) {
    nightGlowMats.push({ mat, night, golden });
    return mat;
  }

  /* ---------------- Sky dome ---------------- */
  // Camera-centred dome: onBeforeRender pins the sphere to the camera every
  // frame (parent group is identity), the radius (700 m) is far inside the
  // 1800 m far plane from any camera position, and the vertex shader pins
  // clip depth to the far plane (z=w) as belt-and-braces — the dome can
  // never be far-plane clipped into a hard-edged polygon again.
  const skyUniforms = {
    uTop: { value: new THREE.Color(0x4f97d8) },
    uHorizon: { value: new THREE.Color(0xa9d2e6) },
    uSunDir: { value: V3(-140, 180, 120).normalize() },
    uSunColor: { value: new THREE.Color(0xfff2d0) },
    uNight: { value: 0 },
    uRain: { value: 0 },
    uTime: { value: 0 },
  };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vec4 clip = projectionMatrix * mv;
        clip.z = clip.w;
        gl_Position = clip;
      }`,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uNight;
      uniform float uRain;
      uniform float uTime;
      varying vec3 vDir;
      float hash(vec3 p) {
        return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
      }
      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uTop, pow(h, 0.55));
        if (d.y < 0.0) col = uHorizon * 0.8;
        float s = max(dot(d, normalize(uSunDir)), 0.0);
        // soft drifting tropical cloud deck (suppressed at night / in rain)
        if (d.y > 0.015) {
          vec2 cuv = d.xz / (d.y + 0.18);
          float n = vnoise(cuv * 1.35 + vec2(uTime * 0.004, 0.0)) * 0.62
                  + vnoise(cuv * 3.1 - vec2(uTime * 0.0021, uTime * 0.0013)) * 0.38;
          float cov = smoothstep(0.52, 0.8, n) * smoothstep(0.015, 0.17, d.y)
                    * (1.0 - uNight) * (1.0 - uRain * 0.55);
          vec3 cloudCol = mix(uHorizon * 1.06, vec3(1.02, 1.0, 0.98), 0.45)
                        + uSunColor * pow(s, 3.0) * 0.3;
          col = mix(col, cloudCol * (1.0 - uRain * 0.3), cov * 0.5);
        }
        col += uSunColor * (pow(s, 350.0) * 1.6 + pow(s, 24.0) * 0.32 + pow(s, 5.0) * 0.15) * (1.0 - uRain * 0.85);
        // haze band hugging the horizon (blends into the fogged ground line)
        col = mix(col, uHorizon, smoothstep(0.16, 0.0, abs(d.y)) * 0.45 * (1.0 - uNight * 0.4));
        if (uNight > 0.01 && d.y > 0.02) {
          vec3 cell = floor(d * 300.0);
          float star = step(0.9985, hash(cell));
          col += vec3(0.9, 0.95, 1.0) * star * uNight * smoothstep(0.02, 0.3, d.y) * 0.75;
        }
        col = mix(col, vec3(0.52, 0.58, 0.63), uRain * 0.45 * smoothstep(0.35, -0.05, d.y));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 18), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  sky.position.set(400, 0, 0);
  sky.onBeforeRender = (renderer, scene, camera) => {
    sky.position.copy(camera.position);
  };
  group.add(sky);

  /* ---------------- Ground & roads ---------------- */
  const groundTex = makeGroundTexture();
  groundTex.repeat.set(64, 42);
  const groundMat = regWet(
    new THREE.MeshStandardMaterial({ map: groundTex, color: 0xbcc0a8, roughness: 1, metalness: 0 }),
    1, 0.62, 0.35, 0.8
  );
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(4200, 2600), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(400, GROUND_Y, 0);
  ground.receiveShadow = true;
  group.add(ground);

  const asphaltMat = regWet(
    new THREE.MeshStandardMaterial({ color: COLORS.asphalt, roughness: 0.95, metalness: 0.02 }),
    0.95, 0.38, 0.45, 1.35
  );
  const serviceMat = regWet(
    new THREE.MeshStandardMaterial({ color: 0x8d877a, roughness: 1 }),
    1, 0.55, 0.4, 0.95
  );
  const concreteMat = new THREE.MeshStandardMaterial({ color: COLORS.concrete, roughness: 0.88 });
  const concreteDarkMat = regWet(
    new THREE.MeshStandardMaterial({ color: COLORS.concreteDark, roughness: 0.92 }),
    0.92, 0.6, 0.45, 0.9
  );

  function flatBox(w, h, d, x, yTop, z, mat, parent = group) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, yTop - h / 2, z);
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  // service strip under the viaduct
  flatBox(1080, 0.05, 13, 400, GROUND_Y + 0.03, 0, serviceMat);
  // canal strip north of the corridor (illustrative drainage)
  for (const [cx, cw] of [[37, 254], [287, 514], [712, 386]]) {
    flatBox(cw, 0.04, 3.2, cx, GROUND_Y + 0.035, -17.5, new THREE.MeshStandardMaterial({
      color: 0x46655e, roughness: 0.18, metalness: 0.05,
    }));
  }
  // MacArthur Highway (illustrative alignment parallel to the railway)
  flatBox(1100, 0.05, 10, 400, GROUND_Y + 0.05, HIGHWAY_Z, asphaltMat);
  // sidewalks
  flatBox(1100, 0.12, 1.4, 400, GROUND_Y + 0.12, 14.3, concreteMat);
  flatBox(1100, 0.12, 1.4, 400, GROUND_Y + 0.12, 25.7, concreteMat);
  // cross streets passing under the viaduct
  for (const cx of CROSS_X) {
    flatBox(11, 0.04, 340, cx, GROUND_Y + 0.04, 0, asphaltMat);
  }
  // minor streets on the north side
  flatBox(1020, 0.04, 6, 400, GROUND_Y + 0.035, -34, asphaltMat);
  for (const sx of [80, 520]) flatBox(7, 0.04, 110, sx, GROUND_Y + 0.035, -72, asphaltMat);
  flatBox(520, 0.04, 7, 560, GROUND_Y + 0.035, 74, asphaltMat);

  // road markings (instanced planes)
  {
    const markGeo = new THREE.PlaneGeometry(1, 1);
    markGeo.rotateX(-Math.PI / 2);
    const markMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
    const mats = [];
    const cols = [];
    const white = new THREE.Color(0xe8e6da);
    const yellow = new THREE.Color(0xd9a93c);
    const push = (x, z, sx, sz, c, ry = 0) => {
      E.set(0, ry, 0);
      Q.setFromEuler(E);
      mats.push(new THREE.Matrix4().compose(V3(x, GROUND_Y + 0.075, z), Q.clone(), V3(sx, 1, sz)));
      cols.push(c);
    };
    for (let x = -140; x < 940; x += 7) {
      if (Math.abs(x - 180) < 7 || Math.abs(x - 620) < 7) continue;
      push(x, HIGHWAY_Z - 0.25, 3, 0.16, yellow);
      push(x, HIGHWAY_Z + 0.25, 3, 0.16, yellow);
    }
    for (const ez of [HIGHWAY_Z - 4.4, HIGHWAY_Z + 4.4]) {
      for (let x = -140; x < 940; x += 14) push(x, ez, 10, 0.13, white);
    }
    // zebra crossing to the station forecourt (x = 400)
    for (let i = 0; i < 9; i++) push(400.0, 15.8 + i * 1.05, 3.4, 0.55, white);
    // cross-street centre dashes
    for (const cx of CROSS_X) {
      for (let z = -150; z < 160; z += 7) {
        if (Math.abs(z - HIGHWAY_Z) < 8) continue;
        push(cx, z, 0.16, 3, white);
      }
    }
    const marks = new THREE.InstancedMesh(markGeo, markMat, mats.length);
    mats.forEach((m, i) => {
      marks.setMatrixAt(i, m);
      marks.setColorAt(i, cols[i]);
    });
    marks.instanceMatrix.needsUpdate = true;
    if (marks.instanceColor) marks.instanceColor.needsUpdate = true;
    marks.receiveShadow = true;
    group.add(marks);
  }

  // forecourt plaza across the highway + apron at the old station
  flatBox(104, 0.06, 15, 400, GROUND_Y + 0.06, 33.5, concreteMat);
  flatBox(60, 0.06, 10, 452, GROUND_Y + 0.055, -24, serviceMat);

  /* ---------------- Viaduct ---------------- */
  const girderMat = new THREE.MeshStandardMaterial({ color: 0xb2aea4, roughness: 0.9 });
  const slabMat = regWet(
    new THREE.MeshStandardMaterial({ color: 0x9d9a93, roughness: 0.95 }),
    0.95, 0.6, 0.4, 0.85
  );
  // box girder segments (gap under the station concourse, x 350..450)
  for (const [x0, x1] of [[DECK_X0, 350], [450, DECK_X1]]) {
    const len = x1 - x0;
    const girder = new THREE.Mesh(new THREE.BoxGeometry(len, 1.68, 11.6), girderMat);
    girder.position.set((x0 + x1) / 2, -1.46, 0);
    girder.castShadow = true;
    girder.receiveShadow = true;
    group.add(girder);
    // weathered band along the girder sides
    for (const side of [-1, 1]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(len, 0.22, 0.04), concreteDarkMat);
      band.position.set((x0 + x1) / 2, -1.15, side * 5.82);
      group.add(band);
    }
  }
  // shallow transfer slab through the station zone (bottom y=-0.62, clear of concourse)
  flatBox(100, 0.32, 11.6, 400, -0.3, 0, girderMat);
  // continuous track slab
  const trackSlab = new THREE.Mesh(new THREE.BoxGeometry(DECK_X1 - DECK_X0, 0.304, 9.2), slabMat);
  trackSlab.position.set(400, -0.468, 0);
  trackSlab.receiveShadow = true;
  group.add(trackSlab);
  // dark embedded track beds
  const bedMat = new THREE.MeshStandardMaterial({ color: 0x565349, roughness: 1 });
  for (const tz of [TRACK.northboundZ, TRACK.southboundZ]) {
    const bed = new THREE.Mesh(new THREE.BoxGeometry(DECK_X1 - DECK_X0, 0.06, 3.5), bedMat);
    bed.position.set(400, -0.286, tz);
    bed.receiveShadow = true;
    group.add(bed);
  }

  // piers: instanced columns / crossheads / footings
  const pierXs = [];
  for (let x = DECK_X0 + 16; x <= DECK_X1 - 8; x += 32) {
    if (x > 338 && x < 498) continue; // concourse + transfer-slab zone (no girder to bear on)
    if (CROSS_X.some((cx) => Math.abs(x - cx) < 10)) continue; // keep cross streets clear
    pierXs.push(x);
  }
  {
    const colGeo = new THREE.BoxGeometry(1.7, 6.5, 2.0);
    const crossGeo = new THREE.BoxGeometry(2.0, 0.85, 10.4);
    const footGeo = new THREE.BoxGeometry(4.4, 0.8, 3.6);
    const cols = new THREE.InstancedMesh(colGeo, concreteDarkMat, pierXs.length);
    const crosses = new THREE.InstancedMesh(crossGeo, concreteMat, pierXs.length);
    const feet = new THREE.InstancedMesh(footGeo, concreteDarkMat, pierXs.length);
    pierXs.forEach((x, i) => {
      M.makeTranslation(x, GROUND_Y + 3.25, 0);
      cols.setMatrixAt(i, M);
      M.makeTranslation(x, -2.72, 0);
      crosses.setMatrixAt(i, M);
      M.makeTranslation(x, GROUND_Y + 0.32, 0);
      feet.setMatrixAt(i, M);
    });
    for (const m of [cols, crosses, feet]) {
      m.instanceMatrix.needsUpdate = true;
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
    }
    // bearing pads + expansion joints + downpipes
    const padGeo = new THREE.BoxGeometry(0.8, 0.22, 0.8);
    const padMat = new THREE.MeshStandardMaterial({ color: 0x33383d, roughness: 0.8 });
    const pads = new THREE.InstancedMesh(padGeo, padMat, pierXs.length * 2);
    pierXs.forEach((x, i) => {
      M.makeTranslation(x, -2.18, 3.4);
      pads.setMatrixAt(i * 2, M);
      M.makeTranslation(x, -2.18, -3.4);
      pads.setMatrixAt(i * 2 + 1, M);
    });
    pads.instanceMatrix.needsUpdate = true;
    group.add(pads);

    const jointGeo = new THREE.BoxGeometry(0.09, 1.7, 11.66);
    const jointMat = new THREE.MeshStandardMaterial({ color: 0x6e6a62, roughness: 0.95 });
    const joints = new THREE.InstancedMesh(jointGeo, jointMat, pierXs.length);
    pierXs.forEach((x, i) => {
      M.makeTranslation(x, -1.46, 0);
      joints.setMatrixAt(i, M);
    });
    joints.instanceMatrix.needsUpdate = true;
    group.add(joints);

    const pipeGeo = new THREE.CylinderGeometry(0.055, 0.055, 1, 5);
    const pipeMat = new THREE.MeshStandardMaterial({ color: 0x7e868c, roughness: 0.6, metalness: 0.4 });
    const pipes = new THREE.InstancedMesh(pipeGeo, pipeMat, pierXs.length);
    pierXs.forEach((x, i) => {
      const side = i % 2 === 0 ? 1 : -1;
      E.set(0, 0, 0);
      Q.setFromEuler(E);
      M.compose(V3(x + 1.02, (GROUND_Y - 2.2) / 2 - 0.4, side * 1.12), Q, V3(1, 7.0, 1));
      pipes.setMatrixAt(i, M);
    });
    pipes.instanceMatrix.needsUpdate = true;
    group.add(pipes);
  }

  // abutments at both ends of the modelled viaduct
  for (const [ax, dir] of [[DECK_X0 - 3, 1], [DECK_X1 + 3, -1]]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(4, 7.4, 13), concreteDarkMat);
    wall.position.set(ax, GROUND_Y + 3.7, 0);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);
    const mound = new THREE.Mesh(new THREE.BoxGeometry(16, 5.2, 15), new THREE.MeshStandardMaterial({ color: 0x66755a, roughness: 1 }));
    mound.position.set(ax + dir * 10, GROUND_Y + 2.2, 0);
    mound.castShadow = true;
    mound.receiveShadow = true;
    group.add(mound);
  }

  // parapets, handrail, walkways, cable trays (outside the station platforms)
  const walkRanges = [[DECK_X0, 302], [498, DECK_X1]];
  const railPostMats = [];
  for (const [x0, x1] of walkRanges) {
    const len = x1 - x0;
    const cx = (x0 + x1) / 2;
    for (const side of [-1, 1]) {
      const par = new THREE.Mesh(new THREE.BoxGeometry(len, 0.78, 0.25), concreteMat);
      par.position.set(cx, -0.23, side * 5.62);
      par.castShadow = true;
      par.receiveShadow = true;
      group.add(par);
      const coping = new THREE.Mesh(new THREE.BoxGeometry(len, 0.07, 0.34), concreteDarkMat);
      coping.position.set(cx, 0.2, side * 5.62);
      group.add(coping);
      const walk = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 1.15), slabMat);
      walk.position.set(cx, -0.595, side * 5.17);
      walk.receiveShadow = true;
      group.add(walk);
      const tray = new THREE.Mesh(new THREE.BoxGeometry(len, 0.16, 0.32), new THREE.MeshStandardMaterial({ color: 0x4d555c, roughness: 0.7, metalness: 0.3 }));
      tray.position.set(cx, -0.49, side * 4.78);
      tray.castShadow = true;
      group.add(tray);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.055, 0.09), new THREE.MeshStandardMaterial({ color: 0x8b939a, roughness: 0.45, metalness: 0.6 }));
      rail.position.set(cx, 0.62, side * 5.62);
      group.add(rail);
      for (let x = x0 + 2; x < x1; x += 4) railPostMats.push([x, side]);
    }
  }
  {
    const postGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.42, 5);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x8b939a, roughness: 0.45, metalness: 0.6 });
    const posts = new THREE.InstancedMesh(postGeo, postMat, railPostMats.length);
    railPostMats.forEach(([x, side], i) => {
      M.makeTranslation(x, 0.41, side * 5.62);
      posts.setMatrixAt(i, M);
    });
    posts.instanceMatrix.needsUpdate = true;
    group.add(posts);
  }
  // centre cable trough between the tracks
  {
    const trough = new THREE.Mesh(new THREE.BoxGeometry(DECK_X1 - DECK_X0, 0.09, 0.55), concreteDarkMat);
    trough.position.set(400, -0.30, 0);
    trough.receiveShadow = true;
    group.add(trough);
  }
  // drainage scuppers at parapet base
  {
    const geo = new THREE.BoxGeometry(0.3, 0.2, 0.12);
    const mat = new THREE.MeshStandardMaterial({ color: 0x3c4147, roughness: 0.8 });
    const spots = [];
    for (const [x0, x1] of walkRanges) {
      for (let x = x0 + 12; x < x1; x += 24) spots.push([x, 1], [x, -1]);
    }
    const cups = new THREE.InstancedMesh(geo, mat, spots.length);
    spots.forEach(([x, side], i) => {
      M.makeTranslation(x, -0.5, side * 5.47);
      cups.setMatrixAt(i, M);
    });
    cups.instanceMatrix.needsUpdate = true;
    group.add(cups);
  }
  // lineside cabinets (ETCS / signalling, illustrative)
  {
    const geo = new THREE.BoxGeometry(1.35, 1.05, 0.45);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65, metalness: 0.25 });
    const spots = [];
    let k = 0;
    for (let x = 30; x < DECK_X1; x += 96, k++) {
      if (x > 295 && x < 505) continue;
      spots.push([x, k % 2 === 0 ? 1 : -1]);
    }
    const cabs = new THREE.InstancedMesh(geo, mat, spots.length);
    const c = new THREE.Color();
    spots.forEach(([x, side], i) => {
      M.makeTranslation(x, -0.02, side * 5.2);
      cabs.setMatrixAt(i, M);
      c.setHSL(0.32 + rand() * 0.05, 0.08, 0.52 + rand() * 0.12);
      cabs.setColorAt(i, c);
    });
    cabs.instanceMatrix.needsUpdate = true;
    if (cabs.instanceColor) cabs.instanceColor.needsUpdate = true;
    cabs.castShadow = true;
    group.add(cabs);
  }
  // kilometre posts
  {
    const postGeo = new THREE.BoxGeometry(0.18, 0.95, 0.18);
    const postMat = new THREE.MeshStandardMaterial({ color: 0xe9e7e0, roughness: 0.7 });
    const capGeo = new THREE.BoxGeometry(0.2, 0.22, 0.2);
    const capMat = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.7 });
    const xs = [];
    for (let x = 0; x <= 800; x += 100) if (x !== 400) xs.push(x);
    const posts = new THREE.InstancedMesh(postGeo, postMat, xs.length);
    const caps = new THREE.InstancedMesh(capGeo, capMat, xs.length);
    xs.forEach((x, i) => {
      M.makeTranslation(x, -0.08, 5.02);
      posts.setMatrixAt(i, M);
      M.makeTranslation(x, 0.42, 5.02);
      caps.setMatrixAt(i, M);
    });
    posts.instanceMatrix.needsUpdate = true;
    caps.instanceMatrix.needsUpdate = true;
    posts.castShadow = true;
    group.add(posts);
    group.add(caps);
  }

  /* ---------------- Track ---------------- */
  const railLen = DECK_X1 - DECK_X0;
  {
    const parts = [];
    pushBox(parts, railLen, 0.035, 0.15, 0, -0.1585, 0);
    pushBox(parts, railLen, 0.141, 0.075, 0, -0.0705, 0);
    const railGeo = mergeParts(parts);
    const railMat = new THREE.MeshStandardMaterial({ color: 0x9aa1a7, metalness: 0.9, roughness: 0.3, envMapIntensity: 1.25 });
    for (const tz of [TRACK.northboundZ, TRACK.southboundZ]) {
      for (const s of [-1, 1]) {
        const rail = new THREE.Mesh(railGeo, railMat);
        rail.position.set(400, 0, tz + s * TRACK.halfGauge);
        rail.receiveShadow = true;
        group.add(rail);
      }
    }
  }
  // sleepers (instanced, chunked in two x-halves for culling)
  const sleeperXs = [];
  for (let x = DECK_X0 + 1; x < DECK_X1; x += TRACK.sleeperSpacing) sleeperXs.push(x);
  {
    const geo = new THREE.BoxGeometry(0.24, 0.14, 2.5);
    const mat = new THREE.MeshStandardMaterial({ color: 0x8f8c84, roughness: 0.95 });
    const halves = [
      sleeperXs.filter((x) => x < 400),
      sleeperXs.filter((x) => x >= 400),
    ];
    for (const half of halves) {
      const inst = new THREE.InstancedMesh(geo, mat, half.length * 2);
      let idx = 0;
      for (const tz of [TRACK.northboundZ, TRACK.southboundZ]) {
        for (const x of half) {
          M.makeTranslation(x, -0.246, tz);
          inst.setMatrixAt(idx++, M);
        }
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.receiveShadow = true;
      group.add(inst);
    }
  }
  // baseplates / fastenings in the hero zone around the station
  let fastenings;
  {
    const geo = new THREE.BoxGeometry(0.27, 0.028, 0.3);
    const mat = new THREE.MeshStandardMaterial({ color: 0x3a3f45, roughness: 0.6, metalness: 0.5 });
    const xs = sleeperXs.filter((x) => x > 150 && x < 650);
    fastenings = new THREE.InstancedMesh(geo, mat, xs.length * 4);
    let idx = 0;
    for (const tz of [TRACK.northboundZ, TRACK.southboundZ]) {
      for (const s of [-1, 1]) {
        for (const x of xs) {
          M.makeTranslation(x, -0.162, tz + s * TRACK.halfGauge);
          fastenings.setMatrixAt(idx++, M);
        }
      }
    }
    fastenings.instanceMatrix.needsUpdate = true;
    group.add(fastenings);
  }

  /* ---------------- Catenary (1,500 V DC, illustrative arrangement) ---------------- */
  const supportXs = [];
  for (let x = -56; x <= DECK_X1 - 16; x += 48) supportXs.push(x);
  {
    const steel = [];
    const insulators = [];
    const wires = [];
    const messengerY = (x) => {
      // sag between supports
      const span = 48;
      const seg = Math.floor((x - supportXs[0]) / span);
      const x0 = supportXs[seg];
      const t = THREE.MathUtils.clamp((x - x0) / span, 0, 1);
      return 6.05 - 0.3 * 4 * t * (1 - t);
    };
    for (const x of supportXs) {
      const inStation = x > 300 && x < 500;
      if (inStation) {
        // centre mast between tracks, double cantilever
        pushBox(steel, 0.72, 0.16, 0.72, x, -0.22, 0);
        pushBox(steel, 0.3, 8.2, 0.3, x, 3.82, 0);
        pushBox(steel, 0.36, 0.22, 0.36, x, 7.95, 0);
        for (const tz of [TRACK.northboundZ, TRACK.southboundZ]) {
          const dir = Math.sign(tz);
          pushBox(steel, 0.13, 0.15, 3.0, x, 7.45, dir * 1.5);
          pushTube(steel, V3(x, 6.35, 0), V3(x, 7.45, dir * 2.6), 0.045);
          pushTube(steel, V3(x, 7.45, tz), V3(x, 6.08, tz), 0.04);
          const ins = new THREE.CylinderGeometry(0.07, 0.07, 0.42, 6);
          ins.translate(x, 6.78, tz);
          insulators.push(ins);
          pushTube(steel, V3(x, 6.55, dir * 1.2), V3(x, 5.28, tz), 0.032);
        }
      } else {
        for (const side of [-1, 1]) {
          const tz = side > 0 ? TRACK.northboundZ : TRACK.southboundZ;
          const mz = side * 5.15;
          pushBox(steel, 0.7, 0.18, 0.7, x, -0.48, mz);
          pushBox(steel, 0.34, 8.5, 0.34, x, 3.68, mz);
          pushBox(steel, 0.4, 0.2, 0.4, x, 7.98, mz);
          // main cantilever reaching past the track centre
          pushBox(steel, 0.13, 0.15, 3.9, x, 7.45, mz - side * 1.95);
          pushTube(steel, V3(x, 7.45, mz - side * 3.7), V3(x, 6.3, mz), 0.045);
          // lower registration arm
          pushBox(steel, 0.09, 0.1, 3.15, x, 6.55, mz - side * 1.55);
          pushTube(steel, V3(x, 7.45, tz), V3(x, 6.08, tz), 0.04);
          const ins = new THREE.CylinderGeometry(0.07, 0.07, 0.42, 6);
          ins.translate(x, 6.78, tz);
          insulators.push(ins);
          pushTube(steel, V3(x, 6.55, tz + side * 0.85), V3(x, 5.28, tz), 0.032);
          pushTube(steel, V3(x, 6.55, tz), V3(x, 6.08, tz), 0.03);
        }
      }
    }
    // wires: messenger (sagging), contact (near-straight), droppers, feeders
    const wireSpan = (y0, sag, z, r) => {
      for (let i = 0; i < supportXs.length - 1; i++) {
        const x0 = supportXs[i];
        const x1 = supportXs[i + 1];
        let prev = V3(x0, y0, z);
        for (let s = 1; s <= 6; s++) {
          const t = s / 6;
          const p = V3(x0 + (x1 - x0) * t, y0 - sag * 4 * t * (1 - t), z);
          pushTube(wires, prev, p, r, 4);
          prev = p;
        }
      }
    };
    for (const tz of [TRACK.northboundZ, TRACK.southboundZ]) {
      wireSpan(6.05, 0.3, tz, 0.023);
      wireSpan(TRACK.catenaryHeight, 0.045, tz, 0.018);
      // droppers every ~12 m
      for (let x = supportXs[0] + 6; x < supportXs[supportXs.length - 1]; x += 12) {
        pushTube(wires, V3(x, messengerY(x), tz), V3(x, TRACK.catenaryHeight + 0.02, tz), 0.011, 4);
      }
    }
    // feeder wires along the mast tops, outside the station only
    for (const side of [-1, 1]) {
      const z = side * 5.15;
      for (let i = 0; i < supportXs.length - 1; i++) {
        const x0 = supportXs[i];
        const x1 = supportXs[i + 1];
        if ((x0 + x1) / 2 > 295 && (x0 + x1) / 2 < 505) continue;
        let prev = V3(x0, 7.72, z);
        for (let s = 1; s <= 4; s++) {
          const t = s / 4;
          const p = V3(x0 + (x1 - x0) * t, 7.72 - 0.22 * 4 * t * (1 - t), z);
          pushTube(wires, prev, p, 0.02, 4);
          prev = p;
        }
      }
    }

    const steelMat = new THREE.MeshStandardMaterial({ color: 0x6d767f, roughness: 0.55, metalness: 0.55 });
    const steelMesh = new THREE.Mesh(mergeParts(steel), steelMat);
    steelMesh.castShadow = true;
    group.add(steelMesh);
    const insMat = new THREE.MeshStandardMaterial({ color: 0xb9b2a4, roughness: 0.45 });
    const insMesh = new THREE.Mesh(mergeParts(insulators), insMat);
    group.add(insMesh);
    const wireMat = new THREE.MeshStandardMaterial({ color: 0x394047, roughness: 0.5, metalness: 0.6 });
    group.add(new THREE.Mesh(mergeParts(wires), wireMat));
  }

  /* ---------------- Signals ---------------- */
  const signalMats = {
    green: new THREE.MeshStandardMaterial({ color: 0x0d2b18, emissive: COLORS.signalGreen, emissiveIntensity: 2.0 }),
    yellow: new THREE.MeshStandardMaterial({ color: 0x2b2105, emissive: COLORS.signalYellow, emissiveIntensity: 0.05 }),
    red: new THREE.MeshStandardMaterial({ color: 0x2b0d0d, emissive: COLORS.signalRed, emissiveIntensity: 0.05 }),
  };
  {
    const posts = [];
    const heads = [];
    const backs = [];
    const lampPos = { green: [], yellow: [], red: [] };
    const defs = [];
    // northbound (z=+5.1, faces -x) and southbound (z=-5.1, faces +x)
    for (const x of [120, 292, 512, 700]) defs.push([x, 1]);
    for (const x of [680, 508, 288, 100]) defs.push([x, -1]);
    for (const [x, side] of defs) {
      const z = side * 5.1;
      const face = side > 0 ? -1 : 1; // lamp offset direction
      posts.push([x, z]);
      heads.push([x, z]);
      backs.push([x - face * 0.2, z]);
      lampPos.green.push([x + face * 0.21, 3.66, z]);
      lampPos.yellow.push([x + face * 0.21, 3.38, z]);
      lampPos.red.push([x + face * 0.21, 3.1, z]);
    }
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x555e66, roughness: 0.55, metalness: 0.5 });
    const postInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.1, 3.7, 7), steelMat, posts.length);
    posts.forEach(([x, z], i) => {
      M.makeTranslation(x, 1.28, z);
      postInst.setMatrixAt(i, M);
    });
    postInst.instanceMatrix.needsUpdate = true;
    postInst.castShadow = true;
    group.add(postInst);
    const headInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 1.0, 0.34), new THREE.MeshStandardMaterial({ color: 0x1c2024, roughness: 0.6 }), heads.length);
    heads.forEach(([x, z], i) => {
      M.makeTranslation(x, 3.38, z);
      headInst.setMatrixAt(i, M);
    });
    headInst.instanceMatrix.needsUpdate = true;
    headInst.castShadow = true;
    group.add(headInst);
    const backInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 1.12, 0.5), new THREE.MeshStandardMaterial({ color: 0xe4e1d8, roughness: 0.7 }), backs.length);
    backs.forEach(([x, z], i) => {
      M.makeTranslation(x, 3.38, z);
      backInst.setMatrixAt(i, M);
    });
    backInst.instanceMatrix.needsUpdate = true;
    group.add(backInst);
    const lampGeo = new THREE.SphereGeometry(0.115, 10, 7);
    for (const key of ["green", "yellow", "red"]) {
      const inst = new THREE.InstancedMesh(lampGeo, signalMats[key], lampPos[key].length);
      lampPos[key].forEach(([x, y, z], i) => {
        M.makeTranslation(x, y, z);
        inst.setMatrixAt(i, M);
      });
      inst.instanceMatrix.needsUpdate = true;
      group.add(inst);
    }
  }

  /* ---------------- Boundary fence at ground level ---------------- */
  {
    const fenceRanges = [[DECK_X0, 174], [192, 610], [630, DECK_X1]];
    const postGeo = new THREE.CylinderGeometry(0.03, 0.03, 1.85, 5);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x6a7178, roughness: 0.6, metalness: 0.4 });
    const spots = [];
    for (const [x0, x1] of fenceRanges) {
      for (let x = x0; x <= x1; x += 4) spots.push([x, 1], [x, -1]);
    }
    const posts = new THREE.InstancedMesh(postGeo, postMat, spots.length);
    spots.forEach(([x, side], i) => {
      M.makeTranslation(x, GROUND_Y + 0.92, side * 13.5);
      posts.setMatrixAt(i, M);
    });
    posts.instanceMatrix.needsUpdate = true;
    group.add(posts);
    for (const [x0, x1] of fenceRanges) {
      for (const side of [-1, 1]) {
        const len = x1 - x0;
        const tex = makeChainlinkTexture();
        tex.repeat.set(len / 2.4, 1);
        const mat = new THREE.MeshStandardMaterial({
          map: tex, alphaTest: 0.35, side: THREE.DoubleSide,
          roughness: 0.6, metalness: 0.35,
        });
        const panel = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.7), mat);
        panel.position.set((x0 + x1) / 2, GROUND_Y + 0.95, side * 13.5);
        panel.rotation.y = side > 0 ? 0 : Math.PI;
        group.add(panel);
        const railTop = new THREE.Mesh(new THREE.BoxGeometry(len, 0.05, 0.05), postMat);
        railTop.position.set((x0 + x1) / 2, GROUND_Y + 1.82, side * 13.5);
        group.add(railTop);
      }
    }
  }

  /* ---------------- Buildings ---------------- */
  const farGroup = new THREE.Group();
  farGroup.name = "FarContext";
  group.add(farGroup);
  const placements = [];
  const shopPlacements = [];

  function overlaps(x, z, w, d, pad = 1.2) {
    for (const p of placements) {
      if (Math.abs(x - p.x) < (w + p.w) / 2 + pad && Math.abs(z - p.z) < (d + p.d) / 2 + pad) return true;
    }
    return false;
  }
  function blocked(x, z, w, d) {
    if (Math.abs(z) < 16.5) return true; // railway corridor + fences
    if (z > 14 && z < 27.5) return true; // highway + sidewalks
    if (Math.abs(x - CROSS_X[0]) < 9 || Math.abs(x - CROSS_X[1]) < 9) return true;
    if (x > 338 && x < 462 && z > 25 && z < 42) return true; // forecourt plaza
    if (x > 438 && x < 474 && z > -40 && z < -19) return true; // old station plot
    if (x > 640 && x < 672 && z > -54 && z < -30) return true; // water tower
    if (x > 244 && x < 260 && z > -88 && z < -72) return true; // cell mast
    if (x > 136 && x < 164 && z > 26 && z < 36) return true; // billboard 1 plot
    if (x > 551 && x < 579 && z > -37 && z < -25) return true; // billboard 2 plot
    if (x > 691 && x < 719 && z > 26 && z < 36) return true; // billboard 3 plot
    if (Math.abs(z + 34) < 4.5) return true; // north side street
    return overlaps(x, z, w, d);
  }
  function addBuilding(x, z, w, d, h, { shop = false, rotY = 0 } = {}) {
    const p = { x, z, w, d, h, rotY, shop };
    placements.push(p);
    if (shop) shopPlacements.push(p);
    return p;
  }

  // highway shopfront row (south/east side, fronts face the road at z=25)
  {
    let x = -60;
    while (x < 880) {
      const w = 9 + rand() * 9;
      const cx = x + w / 2;
      if (!(Math.abs(cx - CROSS_X[0]) < 12 || Math.abs(cx - CROSS_X[1]) < 12 || (cx > 342 && cx < 458) || Math.abs(cx - 150) < 13 || Math.abs(cx - 705) < 13)) {
        const d = 9 + rand() * 3;
        const h = 5.5 + rand() * 5.5;
        addBuilding(cx, 27.8 + d / 2, w, d, h, { shop: true });
      }
      x += w + 0.6 + rand() * 2.6;
    }
  }
  // scattered infill rows
  const infill = (count, zMin, zMax, hMin, hMax, wMin = 7, wMax = 16) => {
    for (let i = 0; i < count; i++) {
      const x = -80 + rand() * 1020;
      const z = zMin + rand() * (zMax - zMin);
      const w = wMin + rand() * (wMax - wMin);
      const d = wMin + rand() * (wMax - wMin) * 0.8;
      const h = hMin + rand() * (hMax - hMin);
      if (blocked(x, z, w, d)) continue;
      addBuilding(x, z, w, d, h, { rotY: rand() < 0.18 ? Math.PI / 2 : 0 });
    }
  };
  infill(46, -42, -24, 4.5, 9); // north street houses
  infill(42, -95, -52, 5, 12);
  infill(38, 44, 78, 5, 13);
  infill(30, 84, 150, 6, 17);
  infill(30, -150, -104, 6, 16);
  infill(14, 40, 85, 12, 22, 10, 20); // a few mid-rise near the station
  infill(12, -85, -40, 11, 20, 10, 19);
  infill(48, 155, 300, 7, 24, 10, 22); // far silhouettes
  infill(48, -300, -155, 7, 24, 10, 22);

  const facadeLow = facadeSet(101, 2, 5);
  const facadeMid = facadeSet(202, 5, 8);
  const facadeHigh = facadeSet(303, 9, 10);
  const facadeSets = { low: facadeLow, mid: facadeMid, high: facadeHigh };
  const facadeMats = {};
  for (const [key, set] of Object.entries(facadeSets)) {
    facadeMats[key] = regGlow(new THREE.MeshStandardMaterial({
      map: set.map, emissiveMap: set.emissiveMap, emissive: 0xffffff, emissiveIntensity: 0,
      roughness: 0.85, metalness: 0.02,
    }), 1.3, 0.3);
  }
  const archetypeOf = (p) => (p.h < 7 ? "low" : p.h < 14.5 ? "mid" : "high");
  {
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const roofGeo = new THREE.BoxGeometry(1, 1, 1);
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    const chunks = [[-200, 200], [200, 400], [400, 600], [600, 1000]];
    const tint = new THREE.Color();
    const shopTints = [0xf3e2c8, 0xf6cfa8, 0xdfe9ee, 0xf2d7d5, 0xe6ecd8, 0xf7ead2, 0xd8e2ef];
    // painted-concrete palette (multiplies the beige facade map into the
    // varied pastels of Bulacan streetscapes instead of one beige tone)
    const paintTints = [0xf2e3c6, 0xdfe9e4, 0xcfe0ea, 0xf3d9c8, 0xe9dce6, 0xd8cfc0, 0xd3dfc9, 0xcfd8c8, 0xe6bfae, 0xbccdd9, 0xf0ead8, 0xe3d3b8];
    const pitchedSpots = []; // {x,y,z,w,d,roofH,rotY}
    const penthouseSpots = []; // {x,y,z,w,d,h,rotY}
    for (const [cx0, cx1] of chunks) {
      for (const arch of ["low", "mid", "high"]) {
        const list = placements.filter((p) => archetypeOf(p) === arch && p.x >= cx0 && p.x < cx1);
        if (!list.length) continue;
        const inst = new THREE.InstancedMesh(unitBox, facadeMats[arch], list.length);
        const roofs = new THREE.InstancedMesh(roofGeo, roofMat, list.length);
        list.forEach((p, i) => {
          E.set(0, p.rotY, 0);
          Q.setFromEuler(E);
          M.compose(V3(p.x, GROUND_Y + p.h / 2, p.z), Q, V3(p.w, p.h, p.d));
          inst.setMatrixAt(i, M);
          if (p.shop) tint.setHex(shopTints[(rand() * shopTints.length) | 0]);
          else if (rand() < 0.75) tint.setHex(paintTints[(rand() * paintTints.length) | 0]);
          else tint.setHSL(0.55 + rand() * 0.08, 0.12 + rand() * 0.18, 0.6 + rand() * 0.22);
          inst.setColorAt(i, tint);
          // pitched corrugated roofs on about half the low houses (the flat
          // slab is zero-scaled for those); penthouse setbacks on some
          // mid/high blocks break up the repetitive box skyline.
          const isPitched = p.rotY === 0 && p.h < 8.5 && !p.shop && rand() < 0.5;
          if (isPitched) {
            pitchedSpots.push({
              x: p.x, z: p.z, w: p.w, d: p.d, rotY: p.rotY, topY: GROUND_Y + p.h,
              roofH: THREE.MathUtils.clamp(p.d * (0.2 + rand() * 0.1), 1.0, 2.3),
            });
            M.compose(V3(p.x, GROUND_Y + p.h + 0.09, p.z), Q, V3(0.001, 0.001, 0.001));
          } else {
            M.compose(V3(p.x, GROUND_Y + p.h + 0.09, p.z), Q, V3(p.w * 1.05, 0.2, p.d * 1.05));
            if (!p.shop && p.h >= 8.5 && rand() < 0.42) {
              const ph = 1.5 + rand() * 1.3;
              penthouseSpots.push({
                x: p.x + (rand() - 0.5) * p.w * 0.28, y: GROUND_Y + p.h + ph / 2,
                z: p.z + (rand() - 0.5) * p.d * 0.28,
                w: p.w * (0.34 + rand() * 0.22), d: p.d * (0.34 + rand() * 0.22), h: ph, rotY: p.rotY,
              });
            }
          }
          roofs.setMatrixAt(i, M);
          tint.setHSL(0.06, 0.12 + rand() * 0.2, 0.22 + rand() * 0.18);
          roofs.setColorAt(i, tint);
        });
        inst.instanceMatrix.needsUpdate = true;
        roofs.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        if (roofs.instanceColor) roofs.instanceColor.needsUpdate = true;
        inst.castShadow = true;
        inst.receiveShadow = true;
        roofs.castShadow = true;
        group.add(inst);
        group.add(roofs);
      }
    }
    // pitched roofs: unit box rotated 45 deg about its long axis (diamond
    // cross-section, lower half embedded in the building) scaled after
    // rotation so ridge height and span are independent.
    if (pitchedSpots.length) {
      const rotX45 = new THREE.Matrix4().makeRotationX(Math.PI / 4);
      const prRoof = new THREE.InstancedMesh(roofGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0.28 }), pitchedSpots.length);
      const corrCols = [0x9a5138, 0x8f979e, 0x5f7a5e, 0xa86448, 0x7d8894, 0xb0704f];
      pitchedSpots.forEach((s, i) => {
        E.set(0, s.rotY, 0);
        Q.setFromEuler(E);
        M.compose(
          V3(s.x, s.topY + s.roofH / 2 - 0.35, s.z),
          Q,
          V3(s.w * 1.04, s.roofH * 0.7071, s.d * 1.08 * 0.7071)
        ).multiply(rotX45);
        prRoof.setMatrixAt(i, M);
        tint.setHex(corrCols[(rand() * corrCols.length) | 0]);
        prRoof.setColorAt(i, tint);
      });
      prRoof.instanceMatrix.needsUpdate = true;
      if (prRoof.instanceColor) prRoof.instanceColor.needsUpdate = true;
      prRoof.castShadow = true;
      group.add(prRoof);
    }
    if (penthouseSpots.length) {
      const pent = new THREE.InstancedMesh(unitBox, roofMat, penthouseSpots.length);
      penthouseSpots.forEach((s, i) => {
        E.set(0, s.rotY, 0);
        Q.setFromEuler(E);
        M.compose(V3(s.x, s.y, s.z), Q, V3(s.w, s.h, s.d));
        pent.setMatrixAt(i, M);
        tint.setHex(rand() < 0.5 ? 0xd8d2c4 : 0xb9b2a4);
        pent.setColorAt(i, tint);
      });
      pent.instanceMatrix.needsUpdate = true;
      if (pent.instanceColor) pent.instanceColor.needsUpdate = true;
      pent.castShadow = true;
      group.add(pent);
    }
    // rooftop water tanks + AC boxes on some buildings
    const tankGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.95, 9);
    const tankMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
    const tankSpots = placements.filter((p) => p.h < 15 && rand() < 0.34);
    const tanks = new THREE.InstancedMesh(tankGeo, tankMat, tankSpots.length);
    const tc = new THREE.Color();
    tankSpots.forEach((p, i) => {
      M.makeTranslation(p.x + (rand() - 0.5) * p.w * 0.5, GROUND_Y + p.h + 0.65, p.z + (rand() - 0.5) * p.d * 0.5);
      tanks.setMatrixAt(i, M);
      tc.setHex(rand() < 0.5 ? 0x2e3a42 : 0x31556e);
      tanks.setColorAt(i, tc);
    });
    tanks.instanceMatrix.needsUpdate = true;
    if (tanks.instanceColor) tanks.instanceColor.needsUpdate = true;
    tanks.castShadow = true;
    group.add(tanks);
  }

  // shopfronts: glass band, awnings, signs, ambient props
  const propsGroup = new THREE.Group();
  propsGroup.name = "ShopProps";
  group.add(propsGroup);
  {
    const glassMat = regGlow(new THREE.MeshStandardMaterial({
      color: 0x22303a, emissive: 0xffc98a, emissiveIntensity: 0, roughness: 0.15, metalness: 0.4, envMapIntensity: 1.2,
    }), 0.32, 0.1);
    const glassGeo = new THREE.BoxGeometry(1, 1, 1);
    const awnGeo = new THREE.BoxGeometry(1, 0.06, 1.7);
    awnGeo.rotateX(-0.35);
    const awnMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
    const n = shopPlacements.length;
    const glass = new THREE.InstancedMesh(glassGeo, glassMat, n);
    const awns = new THREE.InstancedMesh(awnGeo, awnMat, n);
    const c = new THREE.Color();
    const awnCols = [0xc94f37, 0x3f7fbf, 0xe2a63d, 0x4d8a5a, 0x8a5fb0, 0xd9d3c3];
    shopPlacements.forEach((p, i) => {
      const front = p.z - p.d / 2;
      M.compose(V3(p.x, GROUND_Y + 1.3, front - 0.04), Q.identity(), V3(p.w * 0.8, 2.2, 0.08));
      glass.setMatrixAt(i, M);
      M.compose(V3(p.x, GROUND_Y + 2.62, front - 0.8), Q, V3(p.w * 0.92, 1, 1));
      awns.setMatrixAt(i, M);
      c.setHex(awnCols[(rand() * awnCols.length) | 0]);
      awns.setColorAt(i, c);
    });
    glass.instanceMatrix.needsUpdate = true;
    awns.instanceMatrix.needsUpdate = true;
    if (awns.instanceColor) awns.instanceColor.needsUpdate = true;
    glass.castShadow = false;
    awns.castShadow = true;
    propsGroup.add(glass);
    propsGroup.add(awns);

    const signDefs = [
      [["SARI-SARI STORE", "LOAD · ULAM · BIGAS"], "#274b63", "#ffd9a0", "#e2522e"],
      [["BALAGTAS EATERY", "LUGAW · SILOG · MILK TEA"], "#7a2e22", "#ffe6b8", "#f2b13c"],
      [["MOTOR PARTS", "TRICYCLE SPECIALIST"], "#22405c", "#cfe4ff", "#9fb6c9"],
      [["LOAD NA DITO", "GCASH · BILLS · TICKETS"], "#2e5d3a", "#dcffd9", "#f2b13c"],
    ];
    const signMats = signDefs.map(([lines, bg, fg, accent]) => {
      const tex = makeSignTexture(lines, bg, fg, accent);
      return regGlow(new THREE.MeshStandardMaterial({
        map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.6,
      }), 0.5, 0.15);
    });
    const planeGeo = new THREE.PlaneGeometry(1, 1);
    const byType = signDefs.map(() => []);
    shopPlacements.forEach((p, i) => byType[i % signDefs.length].push(p));
    byType.forEach((list, t) => {
      if (!list.length) return;
      const inst = new THREE.InstancedMesh(planeGeo, signMats[t], list.length);
      list.forEach((p, i) => {
        const front = p.z - p.d / 2;
        E.set(0, Math.PI, 0);
        Q.setFromEuler(E);
        M.compose(V3(p.x, GROUND_Y + 3.3, front - 0.07), Q, V3(p.w * 0.74, 0.95, 1));
        inst.setMatrixAt(i, M);
      });
      inst.instanceMatrix.needsUpdate = true;
      propsGroup.add(inst);
    });

    // crates & stall clutter in front of some shops
    const crateGeo = new THREE.BoxGeometry(0.52, 0.4, 0.52);
    const crateMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
    const crateSpots = [];
    for (const p of shopPlacements) {
      if (rand() < 0.55) {
        const front = p.z - p.d / 2;
        const cx = p.x + (rand() - 0.5) * p.w * 0.6;
        crateSpots.push([cx, front - 0.7, 0], [cx + 0.6, front - 0.7, 0], [cx + 0.25, front - 0.7, 0.42]);
      }
    }
    const crates = new THREE.InstancedMesh(crateGeo, crateMat, crateSpots.length);
    const cc = new THREE.Color();
    crateSpots.forEach(([x, z, dy], i) => {
      E.set(0, rand() * 0.6, 0);
      Q.setFromEuler(E);
      M.compose(V3(x, GROUND_Y + 0.2 + dy, z), Q, S1);
      crates.setMatrixAt(i, M);
      cc.setHSL(rand() * 0.12 + 0.5 * (rand() < 0.5 ? 0 : 1), 0.45, 0.45 + rand() * 0.2);
      crates.setColorAt(i, cc);
    });
    crates.instanceMatrix.needsUpdate = true;
    if (crates.instanceColor) crates.instanceColor.needsUpdate = true;
    crates.castShadow = true;
    lowHidden.push(crates); // small clutter: dropped at low quality
    propsGroup.add(crates);

    // a small cluster of traffic cones near a roadworks patch
    const coneGeo = new THREE.ConeGeometry(0.16, 0.5, 8);
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xd85d26, roughness: 0.7 });
    const cones = new THREE.InstancedMesh(coneGeo, coneMat, 6);
    for (let i = 0; i < 6; i++) {
      M.makeTranslation(246 + i * 2.2, GROUND_Y + 0.3, 23.2 + (i % 2) * 1.1);
      cones.setMatrixAt(i, M);
    }
    cones.instanceMatrix.needsUpdate = true;
    cones.castShadow = true;
    lowHidden.push(cones);
    propsGroup.add(cones);
  }

  /* ---------------- Billboards, water tower, cell tower, flag ---------------- */
  const billboardMats = [];
  function billboard(x, z, rotY, title, sub, bg, accent) {
    const g = new THREE.Group();
    g.position.set(x, GROUND_Y, z);
    g.rotation.y = rotY;
    const postMat = new THREE.MeshStandardMaterial({ color: 0x6a7178, roughness: 0.6, metalness: 0.4 });
    for (const px of [-3.4, 3.4]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 8.6, 8), postMat);
      post.position.set(px, 4.3, 0);
      post.castShadow = true;
      g.add(post);
    }
    const back = new THREE.Mesh(new THREE.BoxGeometry(12.4, 3.9, 0.24), new THREE.MeshStandardMaterial({ color: 0x4c545b, roughness: 0.7 }));
    back.position.set(0, 10.4, 0);
    back.castShadow = true;
    g.add(back);
    const tex = makeBillboardTexture(title, sub, bg, accent);
    const faceMat = regGlow(new THREE.MeshStandardMaterial({
      map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.65,
    }), 0.45, 0.12);
    billboardMats.push(faceMat);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(12, 3.75), faceMat);
    face.position.set(0, 10.4, 0.14);
    g.add(face);
    group.add(g);
    return g;
  }
  billboard(150, 31, Math.PI, "BALAGTAS", "Welcome to Bulacan", "#274b63", "#e2522e");
  billboard(565, -31, 0, "BULACAN FESTIVAL", "Celebrate with us", "#7a2e22", "#f2b13c");
  billboard(705, 31, Math.PI, "SARI-SARI MART", "Open 24 hours", "#2e5d3a", "#e2522e");

  {
    // municipal water tower (illustrative)
    const g = new THREE.Group();
    g.position.set(656, GROUND_Y, -42);
    const legs = [];
    for (const [lx, lz] of [[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]]) {
      pushTube(legs, V3(lx * 1.35, 0, lz * 1.35), V3(lx * 0.8, 12.4, lz * 0.8), 0.14, 6);
    }
    for (let lvl = 0; lvl < 3; lvl++) {
      const y = 2.5 + lvl * 3.4;
      const s = 2.95 - lvl * 0.45;
      pushTube(legs, V3(-s, y, -s), V3(s, y, -s), 0.05, 4);
      pushTube(legs, V3(-s, y, s), V3(s, y, s), 0.05, 4);
      pushTube(legs, V3(-s, y, -s), V3(-s, y, s), 0.05, 4);
      pushTube(legs, V3(s, y, -s), V3(s, y, s), 0.05, 4);
    }
    const legMat = new THREE.MeshStandardMaterial({ color: 0x7d858d, roughness: 0.6, metalness: 0.4 });
    const legMesh = new THREE.Mesh(mergeParts(legs), legMat);
    legMesh.castShadow = true;
    g.add(legMesh);
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.1, 3.4, 14), new THREE.MeshStandardMaterial({ color: 0xcfd8dc, roughness: 0.55, metalness: 0.25 }));
    tank.position.y = 14.1;
    tank.castShadow = true;
    g.add(tank);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.4, 1.1, 14), new THREE.MeshStandardMaterial({ color: 0x8a4a38, roughness: 0.8 }));
    roof.position.y = 16.35;
    roof.castShadow = true;
    g.add(roof);
    const ladder = new THREE.Mesh(new THREE.BoxGeometry(0.4, 12.4, 0.08), legMat);
    ladder.position.set(0, 6.2, 2.6);
    g.add(ladder);
    group.add(g);
  }
  {
    // cell mast (illustrative)
    const g = new THREE.Group();
    g.position.set(252, GROUND_Y, -80);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x8b939a, roughness: 0.55, metalness: 0.45 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.3, 26, 8), poleMat);
    pole.position.y = 13;
    pole.castShadow = true;
    g.add(pole);
    const panelMat = new THREE.MeshStandardMaterial({ color: 0xd5d9dc, roughness: 0.6 });
    for (let i = 0; i < 3; i++) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.1, 0.16), panelMat);
      const a = (i / 3) * Math.PI * 2;
      panel.position.set(Math.cos(a) * 0.55, 23.5, Math.sin(a) * 0.55);
      panel.rotation.y = -a + Math.PI / 2;
      panel.castShadow = true;
      g.add(panel);
    }
    group.add(g);
  }
  // flagpole on the forecourt plaza
  let flagMesh = null;
  let flagBase = null;
  {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xc9ced2, roughness: 0.35, metalness: 0.7 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 9, 8), poleMat);
    pole.position.set(408, GROUND_Y + 4.5, 34);
    pole.castShadow = true;
    group.add(pole);
    const flagGeo = new THREE.PlaneGeometry(2.7, 1.55, 12, 6);
    flagBase = flagGeo.attributes.position.array.slice();
    const flag = new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({
      map: makeFlagTexture(), side: THREE.DoubleSide, roughness: 0.85,
    }));
    flag.position.set(408 + 1.38, GROUND_Y + 8.1, 34);
    flag.castShadow = true;
    group.add(flag);
    flagMesh = flag;
  }

  /* ---------------- Old Balagtas (Bigaa) station remnant ---------------- */
  {
    const g = new THREE.Group();
    g.position.set(456, GROUND_Y, -30);
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xe3ddd0, roughness: 0.9 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x3f6d7a, roughness: 0.7 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(15, 4.2, 6), wallMat);
    body.position.y = 2.1;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    for (const s of [-1, 1]) {
      const roofP = new THREE.Mesh(new THREE.BoxGeometry(16, 0.12, 4.1), new THREE.MeshStandardMaterial({ color: 0xa85f43, roughness: 0.85 }));
      roofP.position.set(0, 5.05, s * 1.62);
      roofP.rotation.x = s * -0.62;
      roofP.castShadow = true;
      g.add(roofP);
    }
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(15.5, 0.1, 1.8), trimMat);
    canopy.position.set(0, 3.1, 3.85);
    canopy.rotation.x = 0.18;
    canopy.castShadow = true;
    g.add(canopy);
    const winMat = new THREE.MeshStandardMaterial({ color: 0x27333c, roughness: 0.25, metalness: 0.3 });
    for (const wx of [-5, -1.8, 1.8, 5]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 0.08), winMat);
      win.position.set(wx, 2.2, 3.03);
      g.add(win);
    }
    const signTex = makeSignTexture(["BALAGTAS (BIGAA)", "OLD STATION · PRESERVED"], "#20343f", "#ffffff", "#e2522e");
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.05), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.6 }));
    sign.position.set(0, 3.85, 3.06);
    g.add(sign);
    const plat = new THREE.Mesh(new THREE.BoxGeometry(17, 0.35, 2.2), concreteMat);
    plat.position.set(0, 0.18, 4.1);
    plat.receiveShadow = true;
    g.add(plat);
    group.add(g);
  }

  /* ---------------- Streetlights & power line ---------------- */
  const lampHeadMat = regGlow(new THREE.MeshStandardMaterial({
    color: 0x3a3f45, emissive: 0xffc98a, emissiveIntensity: 0, roughness: 0.5,
  }), 2.6, 0.8);
  {
    const parts = [];
    const pole = new THREE.CylinderGeometry(0.06, 0.09, 6, 6);
    pole.translate(0, 3, 0);
    parts.push(pole);
    pushBox(parts, 0.08, 0.08, 1.9, 0, 5.95, 0.9);
    const armGeo = mergeParts(parts);
    const armMat = new THREE.MeshStandardMaterial({ color: 0x596169, roughness: 0.55, metalness: 0.45 });
    const spots = [];
    for (let x = -70; x < 900; x += 28) spots.push(x);
    const lamps = new THREE.InstancedMesh(armGeo, armMat, spots.length);
    const heads = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 0.09, 0.22), lampHeadMat, spots.length);
    spots.forEach((x, i) => {
      M.makeTranslation(x, GROUND_Y + 0.1, 14.9);
      lamps.setMatrixAt(i, M);
      M.makeTranslation(x, GROUND_Y + 6.02, 16.65);
      heads.setMatrixAt(i, M);
    });
    lamps.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
    lamps.castShadow = false;
    group.add(lamps);
    group.add(heads);
  }
  {
    // utility poles + sagging conductors along the highway (gap at the station)
    const parts = [];
    const pole = new THREE.CylinderGeometry(0.1, 0.14, 8.4, 6);
    pole.translate(0, 4.2, 0);
    parts.push(pole);
    pushBox(parts, 0.09, 0.1, 2.1, 0, 7.75, 0);
    pushBox(parts, 0.09, 0.1, 1.7, 0, 6.95, 0);
    const poleGeo = mergeParts(parts);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x6e5a44, roughness: 0.95 });
    const xs = [];
    for (let x = -80; x < 910; x += 36) {
      if (x > 330 && x < 470) continue;
      xs.push(x);
    }
    const poles = new THREE.InstancedMesh(poleGeo, poleMat, xs.length);
    xs.forEach((x, i) => {
      M.makeTranslation(x, GROUND_Y, 13.4);
      poles.setMatrixAt(i, M);
    });
    poles.instanceMatrix.needsUpdate = true;
    poles.castShadow = true;
    group.add(poles);
    const wires = [];
    for (const zo of [-0.95, 0.95]) {
      for (let i = 0; i < xs.length - 1; i++) {
        if (xs[i + 1] - xs[i] > 40) continue; // station gap
        let prev = V3(xs[i], GROUND_Y + 7.75, 13.4 + zo);
        for (let s = 1; s <= 4; s++) {
          const t = s / 4;
          const p = V3(xs[i] + (xs[i + 1] - xs[i]) * t, GROUND_Y + 7.75 - 0.4 * 4 * t * (1 - t), 13.4 + zo);
          pushTube(wires, prev, p, 0.016, 4);
          prev = p;
        }
      }
    }
    const wireMesh = new THREE.Mesh(mergeParts(wires), new THREE.MeshStandardMaterial({ color: 0x2c3136, roughness: 0.6 }));
    group.add(wireMesh);
  }

  /* ---------------- Vegetation ---------------- */
  function scatterSpots(count, zMin, zMax, minDistToBuilding = true) {
    const spots = [];
    let guard = 0;
    while (spots.length < count && guard++ < count * 30) {
      const x = -90 + rand() * 1040;
      const z = zMin + rand() * (zMax - zMin);
      if (Math.abs(z) < 15.5) continue;
      if (z > 13 && z < 28) continue;
      if (Math.abs(x - CROSS_X[0]) < 8 || Math.abs(x - CROSS_X[1]) < 8) continue;
      if (x > 340 && x < 460 && z > 24 && z < 42) continue;
      if (x > 446 && x < 466 && z > -37 && z < -19) continue; // old station plot
      if (x > 648 && x < 664 && z > -50 && z < -34) continue; // water tower legs
      if (minDistToBuilding) {
        let ok = true;
        for (const p of placements) {
          if (Math.abs(x - p.x) < p.w / 2 + 2.2 && Math.abs(z - p.z) < p.d / 2 + 2.2) { ok = false; break; }
        }
        if (!ok) continue;
      }
      spots.push([x, z]);
    }
    return spots;
  }
  {
    // palms: along the highway sidewalk plus scattered yards
    const palmGeo = makePalmGeometry();
    const palmMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
    const spots = [];
    for (let x = -60; x < 900; x += 44) {
      if (x > 335 && x < 465) continue;
      spots.push([x + (rand() - 0.5) * 8, 13.9 + (rand() - 0.5) * 0.5]);
    }
    spots.push(...scatterSpots(46, -120, -16));
    spots.push(...scatterSpots(30, 28, 130));
    const palms = new THREE.InstancedMesh(palmGeo, palmMat, spots.length);
    spots.forEach(([x, z], i) => {
      E.set((rand() - 0.5) * 0.1, rand() * Math.PI * 2, (rand() - 0.5) * 0.1);
      Q.setFromEuler(E);
      const s = 0.82 + rand() * 0.5;
      M.compose(V3(x, GROUND_Y, z), Q, V3(s, s * (0.9 + rand() * 0.3), s));
      palms.setMatrixAt(i, M);
    });
    palms.instanceMatrix.needsUpdate = true;
    palms.castShadow = true;
    group.add(palms);
  }
  {
    const treeGeo = makeTreeGeometry();
    const treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
    const spots = [...scatterSpots(80, -130, -16), ...scatterSpots(50, 28, 140), ...scatterSpots(26, -46, -15)];
    const trees = new THREE.InstancedMesh(treeGeo, treeMat, spots.length);
    const treeTint = new THREE.Color();
    spots.forEach(([x, z], i) => {
      E.set(0, rand() * Math.PI * 2, 0);
      Q.setFromEuler(E);
      const s = 0.8 + rand() * 0.9;
      M.compose(V3(x, GROUND_Y, z), Q, V3(s, s * (0.85 + rand() * 0.35), s));
      trees.setMatrixAt(i, M);
      // varied canopy tones (deep green to yellow-green mango/acacia)
      treeTint.setHSL(0.24 + rand() * 0.07, 0.25 + rand() * 0.2, 0.62 + rand() * 0.3);
      trees.setColorAt(i, treeTint);
    });
    trees.instanceMatrix.needsUpdate = true;
    if (trees.instanceColor) trees.instanceColor.needsUpdate = true;
    trees.castShadow = true;
    group.add(trees);

    const bushGeo = new THREE.IcosahedronGeometry(0.55, 1);
    bushGeo.scale(1, 0.62, 1);
    bushGeo.translate(0, 0.32, 0);
    const bushMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
    const bspots = [...scatterSpots(60, -60, -14), ...scatterSpots(50, 26, 70)];
    const bushes = new THREE.InstancedMesh(bushGeo, bushMat, bspots.length);
    const bc = new THREE.Color();
    bspots.forEach(([x, z], i) => {
      E.set(0, rand() * Math.PI * 2, 0);
      Q.setFromEuler(E);
      const s = 0.7 + rand() * 1.1;
      M.compose(V3(x, GROUND_Y, z), Q, V3(s, s, s));
      bushes.setMatrixAt(i, M);
      bc.setHSL(0.29 + rand() * 0.06, 0.35, 0.26 + rand() * 0.12);
      bushes.setColorAt(i, bc);
    });
    bushes.instanceMatrix.needsUpdate = true;
    if (bushes.instanceColor) bushes.instanceColor.needsUpdate = true;
    bushes.castShadow = true;
    group.add(bushes);
  }

  /* ---------------- Fields & fishponds ---------------- */
  {
    const plotGeo = new THREE.PlaneGeometry(1, 1);
    plotGeo.rotateX(-Math.PI / 2);
    const fieldSpots = [];
    for (let i = 0; i < 42; i++) {
      const side = rand() < 0.5 ? 1 : -1;
      const x = -160 + rand() * 1160;
      const z = side * (95 + rand() * 190);
      if (Math.abs(x - CROSS_X[0]) < 14 || Math.abs(x - CROSS_X[1]) < 14) continue;
      fieldSpots.push([x, z, 18 + rand() * 30, 12 + rand() * 22]);
    }
    const fieldsMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
    const fields = new THREE.InstancedMesh(plotGeo, fieldsMat, fieldSpots.length);
    const fc = new THREE.Color();
    fieldSpots.forEach(([x, z, w, d], i) => {
      M.makeTranslation(x, GROUND_Y + 0.015, z);
      // bake scale via matrix compose
      M.compose(V3(x, GROUND_Y + 0.015, z), Q.identity(), V3(w, 1, d));
      fields.setMatrixAt(i, M);
      fc.setHSL(0.22 + rand() * 0.08, 0.4, 0.3 + rand() * 0.14);
      fields.setColorAt(i, fc);
    });
    fields.instanceMatrix.needsUpdate = true;
    if (fields.instanceColor) fields.instanceColor.needsUpdate = true;
    fields.receiveShadow = true;
    farGroup.add(fields);

    const pondSpots = fieldSpots.filter((_, i) => i % 3 === 0);
    const pondMat = new THREE.MeshStandardMaterial({ color: 0x7fa3a8, roughness: 0.12, metalness: 0.05, envMapIntensity: 1.3 });
    const ponds = new THREE.InstancedMesh(plotGeo, pondMat, pondSpots.length);
    pondSpots.forEach(([x, z, w, d], i) => {
      M.compose(V3(x, GROUND_Y + 0.03, z), Q.identity(), V3(w * 0.9, 1, d * 0.9));
      ponds.setMatrixAt(i, M);
    });
    ponds.instanceMatrix.needsUpdate = true;
    farGroup.add(ponds);
  }

  /* ---------------- Horizon: ridges & far tree lines ---------------- */
  function makeRidge(zc, dirIn, maxH, wide, seed, color) {
    const rr = mulberry32(seed);
    const seg = 80;
    const hs = [];
    let v = 0.55;
    for (let i = 0; i <= seg; i++) {
      v = THREE.MathUtils.clamp(v + (rr() - 0.5) * 0.4, 0.18, 1);
      hs.push(v);
    }
    for (let p = 0; p < 2; p++) {
      for (let i = 1; i < seg; i++) hs[i] = (hs[i - 1] + hs[i] * 2 + hs[i + 1]) / 4;
    }
    const x0 = -1600;
    const x1 = 2400;
    const sections = [[wide, 0], [wide * 0.38, 0.55], [0, 1.0], [-wide * 1.4, 0]];
    const posArr = [];
    const P = (i, s) => {
      const x = x0 + ((x1 - x0) * i) / seg;
      return [x, GROUND_Y + maxH * hs[i] * s[1], zc + dirIn * s[0]];
    };
    for (let i = 0; i < seg; i++) {
      for (let si = 0; si < sections.length - 1; si++) {
        const a = P(i, sections[si]);
        const b = P(i + 1, sections[si]);
        const c = P(i, sections[si + 1]);
        const d = P(i + 1, sections[si + 1]);
        posArr.push(...a, ...b, ...c, ...b, ...d, ...c);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(posArr, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      color, roughness: 1, flatShading: true, side: THREE.DoubleSide,
    }));
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    return mesh;
  }
  // hazy hill ridges far north/south + nearer dark tree-line ridges break
  // the flat horizon in every direction (fog does the haze for free)
  group.add(makeRidge(-850, 1, 42, 190, 11, 0x6d8272));
  group.add(makeRidge(860, -1, 38, 190, 23, 0x71836f));
  group.add(makeRidge(-350, 1, 11, 85, 37, 0x55684c));
  group.add(makeRidge(360, -1, 10, 85, 41, 0x596d4e));
  {
    // far tree silhouettes: two instanced layers (distant layer is
    // medium/low-hidden; the nearer layer stays as skyline at all tiers)
    const farTreeGeo = makeTreeGeometry();
    const farTreeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
    const mkFarTrees = (count, zMin, zMax, sMin, sMax, hidden) => {
      const inst = new THREE.InstancedMesh(farTreeGeo, farTreeMat, count);
      const tc = new THREE.Color();
      for (let i = 0; i < count; i++) {
        const side = i % 2 === 0 ? 1 : -1;
        const x = -650 + rand() * 2050;
        const z = side * (zMin + rand() * (zMax - zMin));
        const s = sMin + rand() * (sMax - sMin);
        E.set(0, rand() * Math.PI * 2, 0);
        Q.setFromEuler(E);
        M.compose(V3(x, GROUND_Y, z), Q, V3(s, s * (0.85 + rand() * 0.4), s));
        inst.setMatrixAt(i, M);
        tc.setHSL(0.27 + rand() * 0.05, 0.28, 0.55 + rand() * 0.25);
        inst.setColorAt(i, tc);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.castShadow = false;
      group.add(inst);
      if (hidden) medHidden.push(inst);
      return inst;
    };
    mkFarTrees(120, 195, 320, 1.9, 3.1, false);
    mkFarTrees(90, 330, 480, 2.8, 4.2, true);
  }
  {
    // vacant-lot ground patches (dry grass / dirt) in the infill gaps so
    // the ground plane is not one flat green sheet near the corridor
    const patchGeo = new THREE.PlaneGeometry(1, 1);
    patchGeo.rotateX(-Math.PI / 2);
    const spots = [...scatterSpots(50, -118, -15), ...scatterSpots(42, 28, 132)];
    const patches = new THREE.InstancedMesh(patchGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), spots.length);
    const pc = new THREE.Color();
    const patchCols = [0x8a8558, 0x6d7a4e, 0x7d6c50, 0x5f7050, 0x99955f, 0x77684a];
    spots.forEach(([x, z], i) => {
      E.set(0, rand() * Math.PI, 0);
      Q.setFromEuler(E);
      M.compose(V3(x, GROUND_Y + 0.02, z), Q, V3(7 + rand() * 13, 1, 5 + rand() * 9));
      patches.setMatrixAt(i, M);
      pc.setHex(patchCols[(rand() * patchCols.length) | 0]);
      patches.setColorAt(i, pc);
    });
    patches.instanceMatrix.needsUpdate = true;
    if (patches.instanceColor) patches.instanceColor.needsUpdate = true;
    patches.receiveShadow = true;
    group.add(patches);
  }
  {
    // bamboo clumps along the drainage canal and pond edges
    const bambooGeo = makeBambooGeometry();
    const bambooMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
    const spots = [];
    for (let x = -60; x < 910; x += 48) {
      if (Math.abs(x - CROSS_X[0]) < 12 || Math.abs(x - CROSS_X[1]) < 12) continue;
      spots.push([x + (rand() - 0.5) * 14, -16.6 + (rand() - 0.5) * 0.8]);
    }
    for (let i = 0; i < 12; i++) {
      const side = rand() < 0.5 ? 1 : -1;
      spots.push([-140 + rand() * 1080, side * (105 + rand() * 85)]);
    }
    const bamboo = new THREE.InstancedMesh(bambooGeo, bambooMat, spots.length);
    spots.forEach(([x, z], i) => {
      E.set(0, rand() * Math.PI * 2, 0);
      Q.setFromEuler(E);
      const s = 0.9 + rand() * 0.6;
      M.compose(V3(x, GROUND_Y, z), Q, V3(s, s * (0.9 + rand() * 0.35), s));
      bamboo.setMatrixAt(i, M);
    });
    bamboo.instanceMatrix.needsUpdate = true;
    bamboo.castShadow = true;
    group.add(bamboo);
  }
  {
    // nipa huts on stilts out in the rice plots / pond dikes
    const parts = [];
    for (const [sx, sz] of [[-1.1, -0.85], [1.1, -0.85], [-1.1, 0.85], [1.1, 0.85]]) {
      pushTube(parts, V3(sx, 0, sz), V3(sx, 1.2, sz), 0.06, 5, 0x6e5439);
    }
    pushBox(parts, 2.9, 0.12, 2.3, 0, 1.22, 0, { color: 0x8a6a48 });
    pushBox(parts, 2.5, 1.5, 1.9, 0, 2.05, 0, { color: 0xb59a6d });
    pushBox(parts, 3.3, 0.1, 1.75, 0, 3.32, -0.66, { rx: 0.72, color: 0x8a7350 });
    pushBox(parts, 3.3, 0.1, 1.75, 0, 3.32, 0.66, { rx: -0.72, color: 0x8a7350 });
    pushBox(parts, 3.3, 0.14, 0.3, 0, 3.78, 0, { color: 0x77603f });
    pushBox(parts, 0.55, 0.6, 0.06, -0.6, 2.25, -0.98, { color: 0x2b2f33 });
    pushBox(parts, 0.7, 1.15, 0.06, 0.65, 1.85, -0.98, { color: 0x77603f });
    pushBox(parts, 0.8, 0.09, 0.4, 0.65, 0.85, -1.35, { color: 0x8a6a48 });
    pushBox(parts, 0.8, 0.09, 0.4, 0.65, 0.45, -1.6, { color: 0x8a6a48 });
    const hutGeo = mergeParts(parts);
    const hutMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
    const candidates = [[210, -152], [585, 168], [760, -188], [92, 208], [882, 122], [-64, -172], [482, 196], [662, -142]];
    const hutSpots = candidates.filter(([x, z]) => !overlaps(x, z, 5, 5, 2)).slice(0, 5);
    const huts = new THREE.InstancedMesh(hutGeo, hutMat, Math.max(1, hutSpots.length));
    hutSpots.forEach(([x, z], i) => {
      E.set(0, rand() * Math.PI * 2, 0);
      Q.setFromEuler(E);
      const s = 0.95 + rand() * 0.3;
      M.compose(V3(x, GROUND_Y, z), Q, V3(s, s, s));
      huts.setMatrixAt(i, M);
    });
    huts.instanceMatrix.needsUpdate = true;
    huts.castShadow = true;
    group.add(huts);
  }

  /* ---------------- Forecourt, stalls, people, extra lighting ---------------- */
  {
    // planter shrubs + deliberate palms on the station forecourt plaza
    const planterGeo = new THREE.BoxGeometry(3.4, 0.55, 1.3);
    const planterSpots = [350, 374, 398, 422, 446].map((x) => [x, 30.8]);
    const planters = new THREE.InstancedMesh(planterGeo, concreteDarkMat, planterSpots.length);
    planterSpots.forEach(([x, z], i) => {
      M.makeTranslation(x, GROUND_Y + 0.28, z);
      planters.setMatrixAt(i, M);
    });
    planters.instanceMatrix.needsUpdate = true;
    planters.castShadow = true;
    planters.receiveShadow = true;
    group.add(planters);
    const shrubGeo = new THREE.IcosahedronGeometry(0.85, 1);
    shrubGeo.scale(1.7, 0.55, 0.7);
    shrubGeo.translate(0, 0.42, 0);
    const shrubs = new THREE.InstancedMesh(shrubGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), planterSpots.length);
    const sc = new THREE.Color();
    planterSpots.forEach(([x, z], i) => {
      E.set(0, rand() * 0.4, 0);
      Q.setFromEuler(E);
      M.compose(V3(x, GROUND_Y + 0.52, z), Q, V3(1, 1, 1));
      shrubs.setMatrixAt(i, M);
      sc.setHSL(0.28 + rand() * 0.05, 0.4, 0.3 + rand() * 0.1);
      shrubs.setColorAt(i, sc);
    });
    shrubs.instanceMatrix.needsUpdate = true;
    if (shrubs.instanceColor) shrubs.instanceColor.needsUpdate = true;
    shrubs.castShadow = true;
    group.add(shrubs);

    const forePalmGeo = makePalmGeometry();
    const forePalmMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
    const forePalmSpots = [[356, 36.5], [379, 28.6], [404, 37], [428, 28.8], [449, 36], [366, 28.8]];
    const forePalms = new THREE.InstancedMesh(forePalmGeo, forePalmMat, forePalmSpots.length);
    forePalmSpots.forEach(([x, z], i) => {
      E.set(0, rand() * Math.PI * 2, 0);
      Q.setFromEuler(E);
      const s = 0.78 + rand() * 0.3;
      M.compose(V3(x, GROUND_Y, z), Q, V3(s, s, s));
      forePalms.setMatrixAt(i, M);
    });
    forePalms.instanceMatrix.needsUpdate = true;
    forePalms.castShadow = true;
    group.add(forePalms);

    // bollards with emissive bands along the plaza highway edge
    const bolSpots = [];
    for (let x = 346; x <= 454; x += 6) {
      if (Math.abs(x - 400) < 7) continue; // zebra crossing gap
      bolSpots.push(x);
    }
    const bolMat = new THREE.MeshStandardMaterial({ color: 0x59636d, roughness: 0.5, metalness: 0.4 });
    const bollards = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.09, 0.85, 8), bolMat, bolSpots.length);
    const bolBands = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.098, 0.098, 0.13, 8), lampHeadMat, bolSpots.length);
    bolSpots.forEach((x, i) => {
      M.makeTranslation(x, GROUND_Y + 0.46, 26.4);
      bollards.setMatrixAt(i, M);
      M.makeTranslation(x, GROUND_Y + 0.74, 26.4);
      bolBands.setMatrixAt(i, M);
    });
    bollards.instanceMatrix.needsUpdate = true;
    bolBands.instanceMatrix.needsUpdate = true;
    bollards.castShadow = true;
    group.add(bollards);
    group.add(bolBands);

    // tricycle terminal canopy on the east side of the plaza
    {
      const tParts = [];
      for (const [px, pz] of [[-5.5, -2.2], [5.5, -2.2], [-5.5, 2.2], [5.5, 2.2]]) {
        pushBox(tParts, 0.16, 3.4, 0.16, px, 1.7, pz, { color: 0x59636d });
      }
      pushBox(tParts, 12.6, 0.12, 5.4, 0, 3.55, 0, { rx: 0.1, color: 0x3f6d8a });
      pushBox(tParts, 12.6, 0.22, 0.18, 0, 3.35, -2.6, { color: 0x2f556e });
      const canopy = new THREE.Mesh(mergeParts(tParts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
      canopy.position.set(452, GROUND_Y, 36.5);
      canopy.castShadow = true;
      group.add(canopy);
      const termTex = makeSignTexture(["TRICYCLE TERMINAL", "JEEPNEY LOADING BAY"], "#274b63", "#ffffff", "#e2522e");
      const termSignMat = regGlow(new THREE.MeshStandardMaterial({
        map: termTex, emissiveMap: termTex, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.6,
      }), 0.5, 0.15);
      const termSign = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 1.05), termSignMat);
      termSign.position.set(452, GROUND_Y + 2.85, 33.75);
      termSign.rotation.y = Math.PI;
      group.add(termSign);
    }
  }
  {
    // sari-sari stalls: south sidewalk + forecourt corners + north street
    const stallBodyGeo = makeStallGeometry();
    const stallBodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    const stallSpots = [
      [238, 26.7], [272, 26.7], [512, 26.7], [548, 26.7], [588, 26.7],
      [352, 28.6], [448, 28.6],
      [300, -31.8], [345, -31.8], [480, -31.8], [525, -31.8],
    ];
    const stalls = new THREE.InstancedMesh(stallBodyGeo, stallBodyMat, stallSpots.length);
    const canopyGeo = new THREE.BoxGeometry(3.1, 0.06, 1.85);
    canopyGeo.rotateX(-0.24);
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, side: THREE.DoubleSide });
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, stallSpots.length);
    const tarpCols = [0x3f7fbf, 0x4d8a5a, 0xc94f37, 0xe2a63d, 0x8a5fb0, 0xd9d3c3];
    const stallSignTex = makeSignTexture(["SARI-SARI", "LOAD · ULAM · BIGAS"], "#274b63", "#ffd9a0", "#e2522e");
    const stallSignMat = regGlow(new THREE.MeshStandardMaterial({
      map: stallSignTex, emissiveMap: stallSignTex, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.6,
    }), 0.55, 0.18);
    const stallSigns = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.1, 0.44), stallSignMat, stallSpots.length);
    const tc = new THREE.Color();
    stallSpots.forEach(([x, z], i) => {
      const yaw = (rand() - 0.5) * 0.1;
      E.set(0, yaw, 0);
      Q.setFromEuler(E);
      M.compose(V3(x, GROUND_Y + 0.05, z), Q, S1);
      stalls.setMatrixAt(i, M);
      M.compose(V3(x, GROUND_Y + 2.38, z - 0.1), Q, S1);
      canopies.setMatrixAt(i, M);
      tc.setHex(tarpCols[(rand() * tarpCols.length) | 0]);
      canopies.setColorAt(i, tc);
      E.set(0, Math.PI + yaw, 0);
      Q.setFromEuler(E);
      M.compose(V3(x + Math.sin(yaw) * -1.06, GROUND_Y + 2.0, z + Math.cos(yaw) * -1.06), Q, S1);
      stallSigns.setMatrixAt(i, M);
    });
    stalls.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    stallSigns.instanceMatrix.needsUpdate = true;
    if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
    stalls.castShadow = true;
    canopies.castShadow = true;
    group.add(stalls);
    group.add(canopies);
    group.add(stallSigns);

    // market umbrellas over crate clusters on the plaza
    const umbParts = [];
    pushTube(umbParts, V3(0, 0, 0), V3(0.08, 2.2, 0), 0.025, 5, 0x59636d);
    const umbCone = new THREE.ConeGeometry(1.2, 0.5, 10);
    umbCone.translate(0.08, 2.25, 0);
    fillColor(umbCone, 0xffffff);
    umbParts.push(umbCone);
    const umbGeo = mergeParts(umbParts);
    const umbMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    const umbSpots = [[388, 29.2], [416, 29.2], [362, 34.5]];
    const umbs = new THREE.InstancedMesh(umbGeo, umbMat, umbSpots.length);
    umbSpots.forEach(([x, z], i) => {
      E.set(0, rand() * Math.PI * 2, 0);
      Q.setFromEuler(E);
      M.compose(V3(x, GROUND_Y + 0.06, z), Q, S1);
      umbs.setMatrixAt(i, M);
      tc.setHex(tarpCols[i % tarpCols.length]);
      umbs.setColorAt(i, tc);
    });
    umbs.instanceMatrix.needsUpdate = true;
    if (umbs.instanceColor) umbs.instanceColor.needsUpdate = true;
    umbs.castShadow = true;
    group.add(umbs);
  }
  {
    // people: static clusters near the entrance/terminal/stops + walkers
    // on the sidewalks (one instanced draw each; walkers update per frame)
    const personGeo = makePersonGeometry();
    const personMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
    const personTints = [0xffffff, 0xf3e2c8, 0xd8e4ee, 0xf2d7d5, 0xe2ecd8, 0xefe4f2, 0xf6ead2];
    const pc2 = new THREE.Color();
    const staticSpots = [];
    const cluster = (cx, cz, n, spread) => {
      for (let i = 0; i < n; i++) {
        staticSpots.push([
          cx + (rand() - 0.5) * spread,
          cz + (rand() - 0.5) * spread * 0.55,
          rand() * Math.PI * 2,
          rand() < 0.18 ? 0.62 + rand() * 0.14 : 0.93 + rand() * 0.1,
        ]);
      }
    };
    cluster(398, 31, 6, 6); // forecourt crossing
    cluster(408, 35, 5, 7); // plaza by the flag
    cluster(447, 33, 4, 5); // tricycle terminal
    cluster(452, -23, 3, 4); // old station apron
    cluster(250, 14.7, 3, 4); // jeepney stop, north sidewalk
    cluster(560, 14.7, 3, 4);
    cluster(400, -30.5, 3, 5); // north entrance sidewalk
    const staticPeople = new THREE.InstancedMesh(personGeo, personMat, staticSpots.length);
    staticSpots.forEach(([x, z, yaw, s], i) => {
      E.set(0, yaw, 0);
      Q.setFromEuler(E);
      M.compose(V3(x, GROUND_Y + 0.06, z), Q, V3(s, s * (0.97 + rand() * 0.06), s));
      staticPeople.setMatrixAt(i, M);
      pc2.setHex(personTints[(rand() * personTints.length) | 0]);
      staticPeople.setColorAt(i, pc2);
    });
    staticPeople.instanceMatrix.needsUpdate = true;
    if (staticPeople.instanceColor) staticPeople.instanceColor.needsUpdate = true;
    staticPeople.castShadow = true;
    group.add(staticPeople);

    const agents = [];
    const lane = (z, x0, x1, n) => {
      for (let i = 0; i < n; i++) {
        agents.push({
          x: x0 + rand() * (x1 - x0),
          z: z + (rand() < 0.5 ? -0.35 : 0.35),
          dir: rand() < 0.5 ? 1 : -1,
          speed: 1.05 + rand() * 0.5,
          min: x0, max: x1,
          s: 0.92 + rand() * 0.12,
          phase: rand() * 6.28,
        });
      }
    };
    lane(14.9, -40, 840, 5);
    lane(25.3, 60, 760, 5);
    lane(33.2, 348, 452, 3);
    lane(-31.2, 120, 680, 3);
    const walkerMesh = new THREE.InstancedMesh(personGeo, personMat, agents.length);
    agents.forEach((a, i) => {
      pc2.setHex(personTints[(rand() * personTints.length) | 0]);
      walkerMesh.setColorAt(i, pc2);
    });
    if (walkerMesh.instanceColor) walkerMesh.instanceColor.needsUpdate = true;
    walkerMesh.castShadow = true;
    group.add(walkerMesh);
    const qLean = new THREE.Quaternion();
    const qYaw = new THREE.Quaternion();
    const eLean = new THREE.Euler(0, 0, -0.055);
    qLean.setFromEuler(eLean);
    pedestrianTick = (adt, t) => {
      for (let i = 0; i < agents.length; i++) {
        const a = agents[i];
        a.x += a.dir * a.speed * adt;
        if (a.x > a.max) { a.x = a.max; a.dir = -1; }
        else if (a.x < a.min) { a.x = a.min; a.dir = 1; }
        E.set(0, a.dir > 0 ? 0 : Math.PI, 0);
        Q.setFromEuler(E);
        qYaw.copy(Q).multiply(qLean);
        const y = GROUND_Y + 0.06 + Math.abs(Math.sin(t * 4.4 + a.phase)) * 0.04;
        M.compose(V3(a.x, y, a.z), qYaw, V3(a.s, a.s, a.s));
        walkerMesh.setMatrixAt(i, M);
      }
      walkerMesh.instanceMatrix.needsUpdate = true;
    };
    pedestrianTick(0, 0);
  }
  {
    // extra streetlights (forecourt + north street), warm light-pool discs
    // on the ground at night, and practical approach point lights
    const glowTex = canvasTexture(128, 128, (ctx, w, h) => {
      const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
      g.addColorStop(0, "rgba(255,255,255,0.9)");
      g.addColorStop(0.4, "rgba(255,255,255,0.35)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
    glowDiscMat = new THREE.MeshBasicMaterial({
      map: glowTex, color: 0xffbe78, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const foreSpots = [[356, 39.5], [392, 39.5], [428, 39.5], [452, 29.2]];
    const northSpots = [];
    for (let x = -40; x < 890; x += 44) northSpots.push([x, -30.8]);
    const discSpots = [];
    for (let x = -70; x < 900; x += 28) discSpots.push([x, 17.9]);
    foreSpots.forEach(([x, z]) => discSpots.push([x, z - 1.7]));
    northSpots.forEach(([x, z]) => discSpots.push([x, z - 1.7]));
    const discGeo = new THREE.CircleGeometry(1, 20);
    discGeo.rotateX(-Math.PI / 2);
    const discs = new THREE.InstancedMesh(discGeo, glowDiscMat, discSpots.length);
    discSpots.forEach(([x, z], i) => {
      M.compose(V3(x, GROUND_Y + 0.11, z), Q.identity(), V3(3.6, 1, 3.6));
      discs.setMatrixAt(i, M);
    });
    discs.instanceMatrix.needsUpdate = true;
    discs.renderOrder = 2;
    group.add(discs);

    const poleParts = [];
    const poleCyl = new THREE.CylinderGeometry(0.06, 0.09, 5.4, 6);
    poleCyl.translate(0, 2.7, 0);
    poleParts.push(poleCyl);
    pushBox(poleParts, 0.08, 0.08, 1.7, 0, 5.32, -0.82);
    const lampArmGeo = mergeParts(poleParts);
    const lampArmMat = new THREE.MeshStandardMaterial({ color: 0x596169, roughness: 0.55, metalness: 0.45 });
    const extraSpots = [...foreSpots, ...northSpots];
    const extraPoles = new THREE.InstancedMesh(lampArmGeo, lampArmMat, extraSpots.length);
    const extraHeads = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 0.09, 0.22), lampHeadMat, extraSpots.length);
    extraSpots.forEach(([x, z], i) => {
      M.makeTranslation(x, GROUND_Y + 0.08, z);
      extraPoles.setMatrixAt(i, M);
      M.makeTranslation(x, GROUND_Y + 5.4, z - 1.6);
      extraHeads.setMatrixAt(i, M);
    });
    extraPoles.instanceMatrix.needsUpdate = true;
    extraHeads.instanceMatrix.needsUpdate = true;
    group.add(extraPoles);
    group.add(extraHeads);

    const mkLight = (x, y, z) => {
      const L = new THREE.PointLight(0xffc98a, 0, 62, 1.8);
      L.position.set(x, y, z);
      group.add(L);
      pointLights.push(L);
    };
    mkLight(400, GROUND_Y + 6.2, 34);
    mkLight(400, GROUND_Y + 6.2, 18);
    mkLight(400, GROUND_Y + 3.6, -20);
  }

  /* ---------------- Traffic ---------------- */
  const vehicles = []; // {mesh, idx, x, z, dir, speed}
  const trafficMeshes = [];
  function makeTraffic(geo, moving, parked, tintHexes) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.25 });
    const inst = new THREE.InstancedMesh(geo, mat, moving + parked);
    const c = new THREE.Color();
    for (let i = 0; i < moving + parked; i++) {
      c.setHex(tintHexes[i % tintHexes.length]);
      inst.setColorAt(i, c);
    }
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.castShadow = true;
    group.add(inst);
    trafficMeshes.push(inst);
    return inst;
  }
  const qForward = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0));
  const qBack = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI, 0));
  const lensState = { seq: 0 };
  function addMoving(mesh, idx, x, z, dir, speed, front = 2, rear = 2, lensY = 0.72, lensZ = 0.62) {
    vehicles.push({ mesh, idx, x, z, dir, speed, front, rear, lensY, lensZ, lensIdx: lensState.seq++ });
  }
  function setVehicleMatrix(mesh, idx, x, z, dir) {
    M.compose(V3(x, GROUND_Y + 0.06, z), dir > 0 ? qForward : qBack, S1);
    mesh.setMatrixAt(idx, M);
  }
  function updateLens(v) {
    if (!headLensMesh || v.lensIdx < 0) return;
    const sgn = v.dir > 0 ? 1 : -1;
    const quat = v.dir > 0 ? qForward : qBack;
    for (const side of [-1, 1]) {
      const k = v.lensIdx * 2 + (side > 0 ? 0 : 1);
      M.compose(V3(v.x + sgn * v.front, GROUND_Y + v.lensY, v.z + sgn * side * v.lensZ), quat, S1);
      headLensMesh.setMatrixAt(k, M);
      M.compose(V3(v.x - sgn * v.rear, GROUND_Y + v.lensY, v.z + sgn * side * v.lensZ), quat, S1);
      tailLensMesh.setMatrixAt(k, M);
    }
  }
  {
    const jeep = makeTraffic(makeJeepneyGeometry(), 8, 6, [0xd84b2f, 0x2f6fd8, 0xf2b13c, 0x3f9e5f, 0xe8e3d5]);
    const trike = makeTraffic(makeTricycleGeometry(), 12, 6, [0xe2522e, 0x2f7fd8, 0x37b06b, 0xf2c53c, 0xd8d3c3]);
    const car = makeTraffic(makeCarGeometry(), 10, 6, [0xd8dde1, 0x8fb0c9, 0xc94f37, 0x59636d, 0xf0ead8, 0x38506b]);
    const bus = makeTraffic(makeBusGeometry(), 4, 3, [0xe8e6df, 0x2f6fd8, 0xd84b2f, 0x3f9e5f]);
    const lanes = [
      { z: 22.4, dir: 1 }, { z: 17.6, dir: -1 },
    ];
    // moving jeepneys
    for (let i = 0; i < 8; i++) {
      const lane = lanes[i % 2];
      const x = -80 + rand() * 980;
      addMoving(jeep, i, x, lane.z + (rand() - 0.5) * 0.4, lane.dir, lane.dir * (6.5 + rand() * 3), 3.05, 2.55, 0.72, 0.62);
    }
    for (let i = 0; i < 12; i++) {
      const lane = lanes[i % 2];
      const x = -80 + rand() * 980;
      addMoving(trike, i, x, lane.z + lane.dir * 1.1, lane.dir, lane.dir * (8 + rand() * 3.5), 1.75, 1.55, 0.8, 0.18);
    }
    for (let i = 0; i < 10; i++) {
      const lane = lanes[i % 2];
      const x = -80 + rand() * 980;
      addMoving(car, i, x, lane.z, lane.dir, lane.dir * (9 + rand() * 4), 2.15, 2.15, 0.72, 0.62);
    }
    for (let i = 0; i < 4; i++) {
      const lane = lanes[i % 2];
      const x = -80 + rand() * 980;
      addMoving(bus, i, x, lane.z, lane.dir, lane.dir * (8.5 + rand() * 2.5), 4.62, 4.62, 0.78, 0.85);
    }
    // emissive head/tail lamps for the moving fleet (two instanced draws,
    // matrices follow the vehicles; parked vehicles stay dark)
    {
      const headMat = regGlow(new THREE.MeshStandardMaterial({
        color: 0x444038, emissive: 0xffd9a0, emissiveIntensity: 0, roughness: 0.4,
      }), 2.6, 0.8);
      const tailMat = regGlow(new THREE.MeshStandardMaterial({
        color: 0x380f0c, emissive: 0xff4a3c, emissiveIntensity: 0, roughness: 0.4,
      }), 2.2, 0.5);
      headLensMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.15, 0.3), headMat, vehicles.length * 2);
      tailLensMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.13, 0.28), tailMat, vehicles.length * 2);
      for (const v of vehicles) updateLens(v);
      headLensMesh.instanceMatrix.needsUpdate = true;
      tailLensMesh.instanceMatrix.needsUpdate = true;
      group.add(headLensMesh);
      group.add(tailLensMesh);
    }
    // parked vehicles (static instances after the moving range)
    const park = (mesh, idx, x, z, dir) => setVehicleMatrix(mesh, idx, x, z, dir);
    park(jeep, 8, 392, 24.1, 1); park(jeep, 9, 120, 24.1, 1); park(jeep, 10, 452, -8.5, 1);
    park(jeep, 11, 655, 24.1, 1); park(jeep, 12, 250, 15.9, -1); park(jeep, 13, 540, 24.1, 1);
    park(trike, 12, 200, 24.3, 1); park(trike, 13, 430, 24.3, 1); park(trike, 14, 455, -9.5, -1);
    park(trike, 15, 620, 24.3, 1); park(trike, 16, 320, 15.7, -1); park(trike, 17, 760, 24.3, 1);
    park(car, 10, 405, 24.0, 1); park(car, 11, 180, 24.0, 1); park(car, 12, 700, 24.0, 1);
    park(car, 13, 300, 15.9, -1); park(car, 14, 500, 15.9, -1); park(car, 15, 810, 24.0, 1);
    park(bus, 4, 452, 31.5, -1); park(bus, 5, 470, 31.5, -1); park(bus, 6, -40, 24.3, 1);
    for (const m of trafficMeshes) m.instanceMatrix.needsUpdate = true;
  }

  /* ---------------- Puddles (rain wet-look) ---------------- */
  let puddles;
  let ripples = null;
  const puddleSpots = []; // {x, z, sx, sz} reused by the ripple rings
  const rippleMat = new THREE.MeshBasicMaterial({
    color: 0xd7e6ee, transparent: true, opacity: 0, depthWrite: false,
  });
  const puddleMat = new THREE.MeshStandardMaterial({
    color: 0x93aeb8, roughness: 0.08, metalness: 0.1, envMapIntensity: 1.4,
    transparent: true, opacity: 0,
  });
  {
    const geo = new THREE.CircleGeometry(1, 14);
    geo.rotateX(-Math.PI / 2);
    puddles = new THREE.InstancedMesh(geo, puddleMat, 44);
    for (let i = 0; i < 44; i++) {
      const onHighway = i < 30;
      const x = -60 + rand() * 920;
      const z = onHighway ? 16.5 + rand() * 7 : (rand() - 0.5) * 9;
      const sx = 1 + rand() * 2.6;
      const sz = 0.6 + rand() * 1.4;
      puddleSpots.push({ x, z, sx, sz });
      E.set(0, rand() * Math.PI, 0);
      Q.setFromEuler(E);
      M.compose(V3(x, GROUND_Y + (onHighway ? 0.068 : 0.045), z), Q, V3(sx, 1, sz));
      puddles.setMatrixAt(i, M);
    }
    puddles.instanceMatrix.needsUpdate = true;
    puddles.visible = false;
    group.add(puddles);
    // expanding ripple rings on the puddles (only simulated while raining)
    const ringGeo = new THREE.RingGeometry(0.82, 1, 18);
    ringGeo.rotateX(-Math.PI / 2);
    ripples = new THREE.InstancedMesh(ringGeo, rippleMat, puddleSpots.length);
    puddleSpots.forEach((s, i) => {
      M.compose(V3(s.x, GROUND_Y + 0.085, s.z), Q.identity(), V3(0.001, 1, 0.001));
      ripples.setMatrixAt(i, M);
    });
    ripples.instanceMatrix.needsUpdate = true;
    ripples.visible = false;
    ripples.renderOrder = 2;
    group.add(ripples);
  }

  /* ---------------- Rain ---------------- */
  const RAIN_MAX = 7000;
  const rainPos = new Float32Array(RAIN_MAX * 3);
  for (let i = 0; i < RAIN_MAX; i++) {
    rainPos[i * 3] = (rand() - 0.5) * 320;
    rainPos[i * 3 + 1] = rand() * 46;
    rainPos[i * 3 + 2] = (rand() - 0.5) * 170;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.PointsMaterial({
    size: 0.85, map: makeRainTexture(), transparent: true, opacity: 0,
    depthWrite: false, color: 0xc3d9e8, sizeAttenuation: true,
  });
  const rain = new THREE.Points(rainGeo, rainMat);
  rain.frustumCulled = false;
  rain.visible = false;
  group.add(rain);
  let rainActive = QUALITY.high.rainCount;
  let rainAnchorX = 400;

  /* ---------------- State-driven animation ---------------- */
  const SKY_PALETTES = {
    day: { top: new THREE.Color(0x4f97d8), horizon: new THREE.Color(0xa9d2e6), sun: new THREE.Color(0xfff2d0), dir: V3(-140, 180, 120).normalize() },
    golden: { top: new THREE.Color(0x5f6fb4), horizon: new THREE.Color(0xf0a76a), sun: new THREE.Color(0xffa050), dir: V3(120, 90, 210).normalize() },
    night: { top: new THREE.Color(0x050b16), horizon: new THREE.Color(0x14202c), sun: new THREE.Color(0xa8c4e8), dir: V3(-140, 120, 120).normalize() },
    rain: { top: new THREE.Color(0x66798a), horizon: new THREE.Color(0x8499a6), sun: new THREE.Color(0xcfd8dc), dir: V3(-140, 180, 120).normalize() },
  };
  let nightF = state.timeOfDay === "night" ? 1 : 0;
  let goldenF = state.timeOfDay === "golden" ? 1 : 0;
  let rainF = state.weather === "rain" ? 1 : 0;
  let wetF = rainF;
  let worldT = 0;
  const tmpColor = new THREE.Color();

  function update(dt, current) {
    const paused = !!current.paused;
    const adt = paused ? 0 : dt;
    worldT += adt;

    // smooth environment factors
    const kFast = 1 - Math.exp(-Math.max(dt, 0.0001) * 2.2);
    const kSlow = 1 - Math.exp(-Math.max(dt, 0.0001) * 0.9);
    nightF += ((current.timeOfDay === "night" ? 1 : 0) - nightF) * kFast;
    goldenF += ((current.timeOfDay === "golden" ? 1 : 0) - goldenF) * kFast;
    rainF += ((current.weather === "rain" ? 1 : 0) - rainF) * kFast;
    const wetTarget = current.weather === "rain" ? 1 : 0;
    const wetRate = wetTarget > wetF ? 0.45 : 0.12;
    wetF += (wetTarget - wetF) * (1 - Math.exp(-Math.max(dt, 0.0001) * wetRate * 2));

    // wet-look materials
    for (const w of wetMats) {
      w.mat.roughness = w.dry + (w.wet - w.dry) * wetF;
      if (w.mat.envMapIntensity !== undefined) {
        w.mat.envMapIntensity = w.dryEnv + (w.wetEnv - w.dryEnv) * wetF;
      }
    }
    puddleMat.opacity = 0.82 * wetF;
    puddles.visible = wetF > 0.04;

    // night glow
    for (const g of nightGlowMats) {
      g.mat.emissiveIntensity = g.night * nightF + g.golden * goldenF * (1 - nightF);
    }
    lampHeadMat.emissiveIntensity = 2.6 * nightF + 0.8 * goldenF * (1 - nightF);
    if (glowDiscMat) {
      glowDiscMat.opacity = (0.75 * nightF + 0.18 * goldenF * (1 - nightF)) * (1 + wetF * 0.3);
    }
    {
      const plI = 85 * nightF + 22 * goldenF * (1 - nightF);
      for (const L of pointLights) L.intensity = plI;
    }

    // signals follow the simulated aspect
    const sig = current.signal || "green";
    signalMats.green.emissiveIntensity = sig === "green" ? 2.1 : 0.06;
    signalMats.yellow.emissiveIntensity = sig === "yellow" ? 2.1 : 0.06;
    signalMats.red.emissiveIntensity = sig === "red" ? 2.1 : 0.06;

    // sky
    const palette = current.weather === "rain" ? SKY_PALETTES.rain : SKY_PALETTES[current.timeOfDay] || SKY_PALETTES.day;
    const kSky = 1 - Math.exp(-Math.max(dt, 0.0001) * 1.6);
    skyUniforms.uTop.value.lerp(palette.top, kSky);
    skyUniforms.uHorizon.value.lerp(palette.horizon, kSky);
    skyUniforms.uSunColor.value.lerp(palette.sun, kSky);
    skyUniforms.uSunDir.value.lerp(palette.dir, kSky).normalize();
    skyUniforms.uNight.value = nightF * (1 - rainF * 0.7);
    skyUniforms.uRain.value = rainF;
    skyUniforms.uTime.value = worldT;

    // traffic
    if (adt > 0) {
      for (const v of vehicles) {
        v.x += v.dir * Math.abs(v.speed) * adt;
        if (v.x > 920) v.x = -160;
        else if (v.x < -160) v.x = 920;
        setVehicleMatrix(v.mesh, v.idx, v.x, v.z, v.dir);
        updateLens(v);
      }
      for (const m of trafficMeshes) m.instanceMatrix.needsUpdate = true;
      if (headLensMesh) headLensMesh.instanceMatrix.needsUpdate = true;
      if (tailLensMesh) tailLensMesh.instanceMatrix.needsUpdate = true;
    }

    // pedestrians on the sidewalks / plaza paths
    if (pedestrianTick && adt > 0) pedestrianTick(adt, worldT);

    // rain ripples expanding across the puddles
    if (ripples) {
      rippleMat.opacity = 0.5 * rainF;
      ripples.visible = rainF > 0.05;
      if (ripples.visible && adt > 0) {
        for (let i = 0; i < puddleSpots.length; i++) {
          const s = puddleSpots[i];
          const ph = (worldT * 0.85 + i * 0.618) % 1;
          const sc = 0.25 + ph * 1.15;
          M.compose(V3(s.x, GROUND_Y + 0.085, s.z), Q.identity(), V3(s.sx * sc, 1, s.sz * sc));
          ripples.setMatrixAt(i, M);
        }
        ripples.instanceMatrix.needsUpdate = true;
      }
    }

    // flag ripple
    if (flagMesh && adt > 0) {
      const pos = flagMesh.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const bx = flagBase[i * 3];
        const t = (bx + 1.35) / 2.7;
        pos.setZ(i, Math.sin(bx * 2.4 + worldT * 5.2) * 0.13 * t);
      }
      pos.needsUpdate = true;
    }

    // rain volume anchored near the train (clamped toward the station action)
    rain.visible = rainF > 0.03;
    if (rain.visible) {
      rainMat.opacity = 0.5 * rainF;
      const targetX = THREE.MathUtils.clamp(current.distance, 190, 610);
      rainAnchorX += (targetX - rainAnchorX) * Math.min(1, dt * 0.6);
      rain.position.set(rainAnchorX, GROUND_Y, 0);
      if (adt > 0) {
        const fall = 26 * adt;
        const drift = 3.2 * adt;
        for (let i = 0; i < rainActive; i++) {
          let y = rainPos[i * 3 + 1] - fall;
          let x = rainPos[i * 3] - drift;
          if (y < 0) y += 46;
          if (x < -160) x += 320;
          rainPos[i * 3] = x;
          rainPos[i * 3 + 1] = y;
        }
        rainGeo.attributes.position.needsUpdate = true;
      }
    }
    void tmpColor;
    void kSlow;
  }

  function setQuality(level) {
    const preset = QUALITY[level] || QUALITY.high;
    const isLow = level === "low";
    const isMed = level === "medium";
    rainActive = Math.min(preset.rainCount, RAIN_MAX);
    rainGeo.setDrawRange(0, rainActive);
    const shadows = !!preset.shadows;
    group.traverse((child) => {
      if (child.isMesh || child.isInstancedMesh || child.isPoints) {
        if (child.userData.castOrig !== undefined) {
          let cast = shadows && child.userData.castOrig;
          // medium: big scattered instanced sets stop casting (their
          // shadow-map cost dominates); hero casters keep theirs.
          if (isMed && cast && child.isInstancedMesh && (child.count ?? 0) > 70) cast = false;
          child.castShadow = cast;
        }
      }
    });
    // Shopfront glass/awnings/signs are a handful of instanced draws and
    // stay at every tier; only small clutter drops out (lowHidden list).
    propsGroup.visible = true;
    farGroup.visible = !isLow; // fields & fishponds
    for (const m of lowHidden) m.visible = !isLow;
    for (const m of medHidden) m.visible = level === "high";
    if (fastenings) fastenings.visible = !isLow;
    for (const L of pointLights) L.visible = !isLow;
    // texture anisotropy follows the preset (one re-upload on switch only)
    const aniso = preset.anisotropy || 4;
    for (const tex of TEXTURE_REGISTRY) {
      if (tex.anisotropy !== aniso) {
        tex.anisotropy = aniso;
        tex.needsUpdate = true;
      }
    }
  }

  // remember authored shadow flags before any quality change
  group.traverse((child) => {
    if (child.isMesh || child.isInstancedMesh) child.userData.castOrig = !!child.castShadow;
  });
  setQuality(state.quality || "high");

  function dispose() {
    scene.remove(group);
    group.traverse((child) => {
      if (child.geometry) child.geometry.dispose();
      const mats = Array.isArray(child.material) ? child.material : child.material ? [child.material] : [];
      for (const m of mats) {
        if (m.map) m.map.dispose();
        if (m.emissiveMap && m.emissiveMap !== m.map) m.emissiveMap.dispose();
        m.dispose();
      }
    });
  }

  return { object3D: group, update, setQuality, dispose };
}
