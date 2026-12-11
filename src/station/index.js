import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { COLORS, QUALITY, SCENE, STATION, TRACK, TRAIN } from "../core/config.js";

/**
 * Balagtas (RL09) elevated station — showcase build.
 *
 * Accurate / strongly referenced (see docs/REFERENCES.md):
 *  - 180 m structure, side platforms, two tracks, platform top y=1.1 m,
 *    platform edge z=±3.75 (train side at z=2.1±1.475), PSD line just inboard.
 *  - PTFE tensile membrane roof: scalloped bays between transverse ribs,
 *    welded panel seams and clamp plates in the texture, exposed tension
 *    cables over AND under the membrane, segmented edge beams with gutters
 *    and downpipes, and translucent skylight strips over each track so the
 *    train silhouette reads from elevated views (not a flat slab).
 *  - Louvered side screens (instanced vertical fins), PSDs with glass leaves
 *    aligned to the 32 EM1000 doorways of the 160 m train.
 *  - Concourse below the platforms, stairs + escalators at three wells per
 *    platform, two glazed lift towers, fare gates and screening in the hall.
 * Illustrative (Tier B/C): furniture layout, exact signage wording/placement,
 * vending machines, posters, finishes and the preserved old-station vignette.
 * The former Bigaa station is represented by a small generic structure.
 *
 * Local origin: platform centre (world x = SCENE.platformCentre), track
 * centreline, top of rail y=0. +x toward Malolos, +z right of +x travel.
 */

const PLAT_Y = STATION.platformHeight; // 1.1
const PLATFORM_CENTRE_Z = 8.5;
const PLATFORM_WIDTH = STATION.platformWidth; // 9.5
const EDGE_Z = PLATFORM_CENTRE_Z - PLATFORM_WIDTH / 2; // 3.75
const BACK_Z = PLATFORM_CENTRE_Z + PLATFORM_WIDTH / 2; // 13.25
const PSD_Z = EDGE_Z + 0.09; // 3.84, just inboard of the edge
const PSD_TOP = PLAT_Y + STATION.psdHeight; // 3.5
const CONC_Y = -4.6; // concourse floor
const CONC_CEIL = -1.85; // underside of concourse ceiling
const GROUND_Y = -TRACK.viaductHeight; // -9.6
const LEN = STATION.platformLength; // 180
const HALF_LEN = LEN / 2;
const ROOF_HALF_W = 14.1;
const ROOF_HALF_L = 93;
// Circulation wells (x centres), escalator+stair lanes sit in the back strip.
const WELLS = [-48, 0, 48];
const WELL_HALF = 7.6;
const WELL_DIR = [1, -1, 1]; // climb direction per well
const LIFT_X = { "1": 24, "-1": -24 }; // north (+z) / south (-z)

// EM1000 doorway centres along the train, relative to train centre.
// 8 cars at 20 m pitch (centres -70..+70), doors at ±2.15 / ±6.45 per car —
// matches src/train/exterior. PSD openings are aligned to these.
const DOOR_OFFSETS = [-6.45, -2.15, 2.15, 6.45];
const TRAIN_DOOR_CENTRES = [];
for (let i = 0; i < TRAIN.carCount; i++) {
  const carC = -TRAIN.length / 2 + TRAIN.carLength / 2 + i * TRAIN.carLength;
  for (const o of DOOR_OFFSETS) TRAIN_DOOR_CENTRES.push(carC + o);
}
const PSD_OPEN_HALF = 0.72; // 1.44 m clear opening per doorway

function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 7)) & 0xffff) / 65535;
  };
}

/** Translucent skylight strips centred over each track (z = ±2.1). */
const SKYLIGHT_BANDS = [{ c: -2.1, hw: 1.05 }, { c: 2.1, hw: 1.05 }];
const inSkylightBand = (z) => SKYLIGHT_BANDS.some((b) => Math.abs(z - b.c) < b.hw);

/**
 * y of the membrane surface at (x,z): transverse arch with a raised ridge,
 * a 24 m longitudinal catenary wave, and a pronounced scallop sag between
 * the 12 m transverse ribs (zero at a rib, deepest mid-bay at the ridge).
 * Alternating bays get a ±5 cm tension crown so bays read from above.
 */
function membraneY(x, z) {
  const archShape = Math.max(Math.cos((z / ROOF_HALF_W) * Math.PI * 0.5), 0);
  const arch = 6.52 + 1.48 * Math.pow(archShape, 1.15);
  const wave = 0.26 * Math.sin((x / 24) * Math.PI * 2 + 0.6) * (0.25 + 0.75 * archShape);
  const ribPhase = ((x % 12) + 12) % 12;
  const bay = Math.sin((ribPhase / 12) * Math.PI); // 0 at rib, 1 mid-bay
  const sag = -0.34 * bay * bay * (0.35 + 0.65 * archShape);
  const bayIdx = Math.floor((x + ROOF_HALF_L) / 12);
  const alt = (bayIdx % 2 === 0 ? 0.05 : -0.05) * archShape;
  return arch + wave + sag + alt;
}
/** Numeric membrane slopes, for orienting edge beams / skylight bars. */
function membraneSlopeX(x, z) { return (membraneY(x + 1.5, z) - membraneY(x - 1.5, z)) / 3; }
function membraneSlopeZ(x, z) { return (membraneY(x, z + 0.75) - membraneY(x, z - 0.75)) / 1.5; }

export function createStation(scene, state) {
  const group = new THREE.Group();
  group.name = "Balagtas-RL09";
  group.position.set(SCENE.platformCentre, 0, 0);
  scene.add(group);

  const textures = [];
  const rand = mulberry32(99173);

  function makeTex(w, h, draw, rx = 1, ry = 1) {
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    draw(canvas.getContext("2d"), w, h);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    tex.anisotropy = 8;
    textures.push(tex);
    return tex;
  }
  function speckle(ctx, w, h, n, alpha) {
    for (let i = 0; i < n; i++) {
      const v = rand();
      ctx.fillStyle = v > 0.5 ? `rgba(255,255,255,${alpha * rand()})` : `rgba(30,28,24,${alpha * rand()})`;
      ctx.fillRect(rand() * w, rand() * h, 1 + rand() * 2, 1 + rand() * 2);
    }
  }
  function concreteTex(base, rx, ry, panels = false) {
    return makeTex(512, 512, (ctx, w, h) => {
      ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
      speckle(ctx, w, h, 2600, 0.16);
      for (let i = 0; i < 14; i++) { // faint weather streaks / patches
        ctx.fillStyle = `rgba(70,66,58,${0.03 + rand() * 0.05})`;
        ctx.fillRect(rand() * w, 0, 4 + rand() * 26, h);
      }
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = `rgba(88,80,66,${0.04 + rand() * 0.05})`;
        ctx.beginPath(); ctx.ellipse(rand() * w, rand() * h, 20 + rand() * 70, 10 + rand() * 30, rand(), 0, 7); ctx.fill();
      }
      if (panels) {
        ctx.strokeStyle = "rgba(40,38,34,0.45)"; ctx.lineWidth = 3;
        for (let x = 0; x <= w; x += 128) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
        ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
      }
    }, rx, ry);
  }
  function pavingTex(base, line, rx, ry) {
    return makeTex(512, 512, (ctx, w, h) => {
      ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
      speckle(ctx, w, h, 3200, 0.14);
      ctx.strokeStyle = line; ctx.lineWidth = 4;
      for (let i = 0; i <= 4; i++) {
        ctx.beginPath(); ctx.moveTo(i * 128, 0); ctx.lineTo(i * 128, h); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i * 128); ctx.lineTo(w, i * 128); ctx.stroke();
      }
      for (let i = 0; i < 10; i++) {
        ctx.fillStyle = `rgba(96,88,72,${0.05 + rand() * 0.06})`;
        ctx.beginPath(); ctx.ellipse(rand() * w, rand() * h, 16 + rand() * 60, 8 + rand() * 24, rand(), 0, 7); ctx.fill();
      }
    }, rx, ry);
  }

  // ---- Canvas textures: surfaces -------------------------------------------
  // One tile = 6 m x 6 m = 2x2 welded panels (3 m each). Per-panel tint
  // variation, strong seams with stitch dashes, clamp-plate corners and
  // grime in the valleys so bays read from aerial distance instead of
  // bleaching to a blank slab.
  const ptfeTex = makeTex(512, 512, (ctx, w, h) => {
    const tints = [["#efe9da", "#e7dfcc"], ["#e3dac6", "#ece4d2"]];
    for (let py = 0; py < 2; py++) for (let px = 0; px < 2; px++) {
      ctx.fillStyle = tints[py][px]; ctx.fillRect(px * 256, py * 256, 256, 256);
      const grad = ctx.createLinearGradient(px * 256, py * 256, px * 256, py * 256 + 256);
      grad.addColorStop(0, "rgba(255,255,255,0.10)"); grad.addColorStop(1, "rgba(96,88,70,0.10)");
      ctx.fillStyle = grad; ctx.fillRect(px * 256, py * 256, 256, 256);
    }
    speckle(ctx, w, h, 900, 0.06);
    for (let i = 0; i < 22; i++) { // faint tropical grime streaks running down-slope
      ctx.fillStyle = `rgba(128,116,92,${0.04 + rand() * 0.06})`;
      ctx.fillRect(rand() * w, rand() * h * 0.4, 3 + rand() * 6, 40 + rand() * 170);
    }
    // Welded seams: dark bead + highlight shoulder, drawn on tile edges too (wraps).
    const seam = (x0, y0, x1, y1) => {
      ctx.strokeStyle = "rgba(92,84,68,0.9)"; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x0 + 5, y0 + 5); ctx.lineTo(x1 + 5, y1 + 5); ctx.stroke();
      ctx.strokeStyle = "rgba(110,100,82,0.55)"; ctx.lineWidth = 2; ctx.setLineDash([9, 8]);
      ctx.beginPath(); ctx.moveTo(x0 + 11, y0 + 11); ctx.lineTo(x1 + 11, y1 + 11); ctx.stroke(); ctx.setLineDash([]);
    };
    for (const p of [0, 256, 512]) { seam(p, 0, p, h); seam(0, p, w, p); }
    // Cable clamp plates at panel corners, with bolt dots.
    for (const py of [0, 256, 512]) for (const px of [0, 256, 512]) {
      ctx.fillStyle = "rgba(118,110,94,0.75)";
      ctx.fillRect(px - 11, py - 11, 22, 22);
      ctx.fillStyle = "rgba(52,48,40,0.9)";
      for (const [bx, by] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) { ctx.beginPath(); ctx.arc(px + bx, py + by, 2.2, 0, 7); ctx.fill(); }
    }
  });
  const platformPaveTex = pavingTex("#a39b8b", "rgba(58,54,46,0.85)", 1, 1);
  const concoursePaveTex = pavingTex("#767c82", "rgba(40,44,48,0.85)", 1, 1);
  const bandTex = concreteTex("#a9a49a", 24, 1, true);
  const concourseWallTex = concreteTex("#b0aa9e", 6, 1, true);
  // One tile = 0.54 m square: 8x8 truncated-dome blisters at ~67 mm pitch.
  // Applied via pavingPlane UVs so domes stay round at true scale.
  const tactileTex = makeTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#bd8c28"; ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, 500, 0.12);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const cx = x * 32 + 16, cy = y * 32 + 16;
      ctx.fillStyle = "rgba(102,72,14,0.65)";
      ctx.beginPath(); ctx.arc(cx, cy + 2.5, 8.5, 0, 7); ctx.fill();
      ctx.fillStyle = "#dfae3f";
      ctx.beginPath(); ctx.arc(cx, cy, 8.5, 0, 7); ctx.fill();
      ctx.fillStyle = "rgba(255,242,196,0.9)";
      ctx.beginPath(); ctx.arc(cx - 2.5, cy - 2.5, 3.2, 0, 7); ctx.fill();
    }
  }, 1, 1);
  const stepTex = makeTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#7d838a"; ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 18) {
      ctx.fillStyle = "rgba(28,30,34,0.65)"; ctx.fillRect(0, y, w, 3);
      ctx.fillStyle = "rgba(230,234,238,0.35)"; ctx.fillRect(0, y + 3, w, 2);
    }
    speckle(ctx, w, h, 500, 0.15);
  }, 14, 1);
  const shutterTex = makeTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#9aa0a4"; ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      ctx.fillStyle = "rgba(40,44,48,0.5)"; ctx.fillRect(0, y, w, 3);
      ctx.fillStyle = "rgba(235,238,240,0.4)"; ctx.fillRect(0, y + 3, w, 2);
    }
    speckle(ctx, w, h, 600, 0.15);
  }, 3, 1);

  // ---- Canvas textures: signage --------------------------------------------
  function arrow(ctx, x, y, dir, s, color) {
    ctx.fillStyle = color; ctx.beginPath();
    if (dir === "right") { ctx.moveTo(x, y - s); ctx.lineTo(x + s * 1.7, y); ctx.lineTo(x, y + s); ctx.lineTo(x + s * 0.45, y); }
    else if (dir === "left") { ctx.moveTo(x + s * 1.7, y - s); ctx.lineTo(x, y); ctx.lineTo(x + s * 1.7, y + s); ctx.lineTo(x + s * 1.25, y); }
    else if (dir === "down") { ctx.moveTo(x - s, y); ctx.lineTo(x + s, y); ctx.lineTo(x, y + s * 1.7); ctx.lineTo(x - s * 0.5, y); }
    else { ctx.moveTo(x - s, y + s * 1.7); ctx.lineTo(x + s, y + s * 1.7); ctx.lineTo(x, y); ctx.lineTo(x - s * 0.5, y + s * 1.7); }
    ctx.closePath(); ctx.fill();
  }
  function signTex({ title, sub = "", bg = "#12222f", fg = "#f4f6f8", accent = "#e2522e", badge = "", arrowDir = "", titlePx = 96, subPx = 40 }) {
    return makeTex(1024, 256, (ctx, w, h) => {
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = accent; ctx.fillRect(0, 0, 20, h);
      ctx.fillStyle = fg; ctx.textBaseline = "middle";
      ctx.font = `800 ${titlePx}px "Segoe UI", Arial, sans-serif`;
      ctx.fillText(title, 52, sub ? h / 2 - 28 : h / 2, badge || arrowDir ? w - 330 : w - 90);
      if (sub) {
        ctx.fillStyle = "#aebbc6"; ctx.font = `600 ${subPx}px "Segoe UI", Arial, sans-serif`;
        ctx.fillText(sub, 56, h / 2 + 58, w - 60);
      }
      if (badge) {
        ctx.fillStyle = accent; ctx.fillRect(w - 252, h / 2 - 62, 200, 124);
        ctx.fillStyle = "#fff"; ctx.font = `800 72px "Segoe UI", Arial, sans-serif`; ctx.textAlign = "center";
        ctx.fillText(badge, w - 152, h / 2 + 4); ctx.textAlign = "left";
      }
      if (arrowDir) arrow(ctx, w - 190, h / 2, arrowDir, 42, accent);
    });
  }
  const nameTex = signTex({ title: "BALAGTAS", sub: "North–South Commuter Railway · Bulacan", badge: "RL09", titlePx: 104 });
  const nameTexPlain = signTex({ title: "BALAGTAS", sub: "RL09 · NSCR", titlePx: 110 });
  const pidTex = makeTex(1024, 384, (ctx, w, h) => {
    ctx.fillStyle = "#0a141f"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#e2522e"; ctx.fillRect(0, 0, w, 74);
    ctx.fillStyle = "#fff"; ctx.textBaseline = "middle";
    ctx.font = '800 44px "Segoe UI", Arial'; ctx.fillText("RL09  BALAGTAS", 28, 40);
    ctx.font = '600 34px "Segoe UI", Arial'; ctx.fillText("NEXT TRAINS", 28, 118);
    ctx.fillStyle = "#8ea2b3"; ctx.font = '600 28px "Segoe UI", Arial';
    ctx.fillText("DESTINATION", 28, 164); ctx.fillText("PLATFORM", 600, 164); ctx.fillText("DEPARTS", 790, 164);
    const rows = [["Malolos", "1", "3 min"], ["Guiguinto", "2", "8 min"], ["Bocaue", "2", "14 min"], ["Valenzuela", "2", "22 min"]];
    rows.forEach((r, i) => {
      const y = 210 + i * 44;
      ctx.fillStyle = i % 2 ? "rgba(255,255,255,0.05)" : "transparent"; ctx.fillRect(14, y - 20, w - 28, 40);
      ctx.fillStyle = "#f2f5f8"; ctx.font = '700 34px "Segoe UI", Arial'; ctx.fillText(r[0], 28, y);
      ctx.fillText(r[1], 650, y);
      ctx.fillStyle = r[2].includes("3") ? "#ffb056" : "#7ee2a0"; ctx.fillText(r[2], 790, y);
    });
  });
  const routeTex = makeTex(1024, 384, (ctx, w, h) => {
    ctx.fillStyle = "#f2f0ea"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#12222f"; ctx.font = '800 40px "Segoe UI", Arial'; ctx.textBaseline = "middle";
    ctx.fillText("NSCR · Partial Operations 1", 32, 46);
    ctx.fillStyle = "#67727d"; ctx.font = '600 26px "Segoe UI", Arial';
    ctx.fillText("Valenzuela — Malolos (illustrative route strip)", 32, 88);
    const stations = [["RL13", "Valenzuela"], ["RL12", "Meycauayan"], ["RL11", "Marilao"], ["RL10", "Bocaue"], ["RL09", "Balagtas"], ["RL08", "Guiguinto"], ["RL07", "Malolos"]];
    const y = 190, x0 = 70, x1 = w - 70;
    ctx.strokeStyle = "#e2522e"; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
    stations.forEach((s, i) => {
      const x = x0 + (i / (stations.length - 1)) * (x1 - x0), hero = s[0] === "RL09";
      ctx.fillStyle = hero ? "#12222f" : "#fff";
      ctx.beginPath(); ctx.arc(x, y, hero ? 17 : 11, 0, 7); ctx.fill();
      ctx.strokeStyle = "#12222f"; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = hero ? "#b83a20" : "#33404c"; ctx.font = hero ? '800 30px "Segoe UI", Arial' : '700 25px "Segoe UI", Arial';
      ctx.textAlign = "center"; ctx.fillText(s[1], x, y + 52);
      ctx.fillStyle = "#7d8892"; ctx.font = '600 21px "Segoe UI", Arial'; ctx.fillText(s[0], x, y + 84); ctx.textAlign = "left";
    });
    ctx.fillStyle = "#67727d"; ctx.font = '600 23px "Segoe UI", Arial';
    ctx.fillText("You are here: Balagtas (RL09), former name Bigaa.", 32, h - 36);
  });
  const posterTex = makeTex(512, 768, (ctx, w, h) => {
    ctx.fillStyle = "#142634"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#e2522e"; ctx.fillRect(0, 0, w, 20); ctx.fillRect(0, h - 64, w, 64);
    // simplified geometric wing motif (illustrative, not the official artwork)
    ctx.fillStyle = "#f08a55";
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(70, 120 + i * 52); ctx.lineTo(w / 2, 92 + i * 52); ctx.lineTo(w - 70, 120 + i * 52);
      ctx.lineTo(w / 2, 152 + i * 52); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = '800 52px "Segoe UI", Arial'; ctx.fillText("NORTH–SOUTH", w / 2, 330); ctx.fillText("COMMUTER RAILWAY", w / 2, 392);
    ctx.fillStyle = "#ffb056"; ctx.font = '800 44px "Segoe UI", Arial'; ctx.fillText("BALAGTAS · RL09", w / 2, 470);
    ctx.fillStyle = "#b9c6d1"; ctx.font = '600 30px "Segoe UI", Arial';
    ctx.fillText("Mind the gap · Stand behind", w / 2, 560); ctx.fillText("the yellow line", w / 2, 600);
    ctx.fillStyle = "#fff"; ctx.font = '700 26px "Segoe UI", Arial'; ctx.fillText("DOTr · PNR", w / 2, h - 32); ctx.textAlign = "left";
  });
  const vendingTex = makeTex(512, 768, (ctx, w, h) => {
    ctx.fillStyle = "#17384f"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#e2522e"; ctx.fillRect(0, 0, w, 74);
    ctx.fillStyle = "#fff"; ctx.font = '800 42px "Segoe UI", Arial'; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("DRINKS · SNACKS", w / 2, 40); ctx.textAlign = "left";
    ctx.fillStyle = "#0d2536"; ctx.fillRect(36, 104, w - 150, 470);
    const cols = ["#e2522e", "#3f9be0", "#57b06a", "#f2b53c", "#b56ac2", "#39b8a6"];
    for (let r = 0; r < 4; r++) {
      ctx.fillStyle = "rgba(255,255,255,0.25)"; ctx.fillRect(52, 190 + r * 104, w - 182, 5);
      for (let c = 0; c < 5; c++) {
        ctx.fillStyle = cols[(r * 5 + c) % cols.length];
        ctx.fillRect(62 + c * 62, 118 + r * 104, 40, 68);
        ctx.fillStyle = "rgba(255,255,255,0.75)"; ctx.fillRect(62 + c * 62, 142 + r * 104, 40, 12);
      }
    }
    ctx.fillStyle = "#d7e0e7"; ctx.fillRect(52, 600, w - 104, 90);
    ctx.fillStyle = "#51606c"; ctx.font = '700 30px "Segoe UI", Arial'; ctx.textAlign = "center";
    ctx.fillText("PUSH · COLLECT BELOW", w / 2, 648); ctx.textAlign = "left";
    speckle(ctx, w, h, 400, 0.1);
  });
  const ticketTex = makeTex(512, 768, (ctx, w, h) => {
    ctx.fillStyle = "#2b3947"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#e2522e"; ctx.fillRect(0, 0, w, 80);
    ctx.fillStyle = "#fff"; ctx.font = '800 48px "Segoe UI", Arial'; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("TICKETS", w / 2, 44); ctx.textAlign = "left";
    ctx.fillStyle = "#0f2233"; ctx.fillRect(40, 116, w - 80, 260);
    ctx.fillStyle = "#7ee2a0"; ctx.font = '700 34px "Segoe UI", Arial';
    ctx.fillText("BALAGTAS RL09", 66, 160); ctx.fillText("MALOLOS  ·  ₱ —", 66, 214);
    ctx.fillStyle = "#f2f5f8"; ctx.font = '600 28px "Segoe UI", Arial'; ctx.fillText("Select destination", 66, 276); ctx.fillText("Tap card / coins", 66, 322);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
      ctx.fillStyle = (r * 4 + c) % 5 === 0 ? "#e2522e" : "#46586a";
      ctx.fillRect(48 + c * 108, 414 + r * 76, 92, 58);
    }
    ctx.fillStyle = "#16222e"; ctx.fillRect(60, 652, w - 120, 56);
    ctx.fillStyle = "#9fb2c2"; ctx.font = '600 26px "Segoe UI", Arial'; ctx.fillText("CARD · COINS · RECEIPT", 84, 684);
  });
  const gateTopTex = makeTex(256, 128, (ctx, w, h) => {
    ctx.fillStyle = "#10161c"; ctx.fillRect(0, 0, w, h);
    arrow(ctx, w / 2 - 8, h / 2, "right", 34, "#57e389");
  });
  const clockTex = makeTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#f4f2ec"; ctx.beginPath(); ctx.arc(128, 128, 122, 0, 7); ctx.fill();
    ctx.strokeStyle = "#26313c"; ctx.lineWidth = 5;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(128 + Math.sin(a) * 96, 128 - Math.cos(a) * 96);
      ctx.lineTo(128 + Math.sin(a) * 112, 128 - Math.cos(a) * 112); ctx.stroke();
    }
    ctx.lineWidth = 11; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(128 + 58, 128 - 40); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(128 - 24, 128 - 82); ctx.stroke();
    ctx.strokeStyle = "#e2522e"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(128 + 74, 128 + 52); ctx.stroke();
    ctx.fillStyle = "#26313c"; ctx.beginPath(); ctx.arc(128, 128, 9, 0, 7); ctx.fill();
  });
  const helpTex = makeTex(256, 384, (ctx, w, h) => {
    ctx.fillStyle = "#f2b53c"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#17222c"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = '800 64px "Segoe UI", Arial'; ctx.fillText("HELP", w / 2, 92);
    ctx.font = '700 30px "Segoe UI", Arial'; ctx.fillText("EMERGENCY", w / 2, 170); ctx.fillText("POINT", w / 2, 208);
    ctx.fillStyle = "#17222c"; ctx.beginPath(); ctx.arc(w / 2, 300, 34, 0, 7); ctx.fill();
    ctx.fillStyle = "#f2b53c"; ctx.font = '800 40px "Segoe UI", Arial'; ctx.fillText("!", w / 2, 302); ctx.textAlign = "left";
  });
  const psdWarnTex = makeTex(512, 128, (ctx, w, h) => {
    ctx.fillStyle = "#f5f2e8"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#f2b53c"; ctx.fillRect(0, 0, w, 14); ctx.fillRect(0, h - 14, w, 14);
    ctx.fillStyle = "#22303c"; ctx.font = '800 44px "Segoe UI", Arial'; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("STAND BEHIND THE YELLOW LINE", w / 2, h / 2); ctx.textAlign = "left";
  });
  const wayConcourseTex = signTex({ title: "CONCOURSE · EXIT", sub: "Tickets · Street · Lift / PWD", arrowDir: "down", titlePx: 84 });
  const wayPlatformTexN = signTex({ title: "TO MALOLOS", sub: "Platform 1 · Escalator · Lift", arrowDir: "up", titlePx: 92 });
  const wayPlatformTexS = signTex({ title: "TO VALENZUELA", sub: "Platform 2 · Escalator · Lift", arrowDir: "up", titlePx: 92 });
  const dirTexN = signTex({ title: "PLATFORM 1 — MALOLOS", sub: "Stand behind the yellow line", titlePx: 80 });
  const dirTexS = signTex({ title: "PLATFORM 2 — VALENZUELA", sub: "Stand behind the yellow line", titlePx: 80 });
  const securityTex = signTex({ title: "SECURITY CHECK", sub: "Bags · Screening before gates", arrowDir: "down", titlePx: 80 });
  const liftSignTex = signTex({ title: "LIFT", sub: "Barrier-free · PWD access", badge: "↑↓", titlePx: 110 });
  const officeTex = signTex({ title: "STATION OFFICE", sub: "Customer service · Tickets", titlePx: 76 });
  const toiletTex = signTex({ title: "TOILETS", sub: "PWD · Baby changing", titlePx: 92 });
  // PSD door/car label atlas: 4 cols (doors A-D) x 8 rows (cars 1-8), one
  // 256x64 cell per doorway, drawn once on ONE 1024x512 texture and instanced
  // (per-instance UV offset) over all 64 PSD openings — a single draw call.
  const doorLabelAtlasTex = makeTex(1024, 512, (ctx, w, h) => {
    ctx.fillStyle = "#131e28"; ctx.fillRect(0, 0, w, h);
    ctx.textBaseline = "middle"; ctx.textAlign = "left";
    for (let car = 1; car <= 8; car++) for (let d = 0; d < 4; d++) {
      const ox = d * 256, oy = (car - 1) * 64, letter = "ABCD"[d];
      ctx.fillStyle = "#1b2a37"; ctx.fillRect(ox + 2, oy + 2, 252, 60);
      ctx.fillStyle = "#e2522e"; ctx.fillRect(ox + 2, oy + 2, 10, 60);
      ctx.fillStyle = "#8ea2b3"; ctx.font = '700 19px "Segoe UI", Arial';
      ctx.fillText("CAR", ox + 22, oy + 20);
      ctx.fillStyle = "#f4f6f8"; ctx.font = '800 34px "Segoe UI", Arial';
      ctx.fillText(`${car} · ${letter}`, ox + 22, oy + 44, 150);
      ctx.fillStyle = "#7ee2a0"; ctx.font = '700 19px "Segoe UI", Arial'; ctx.textAlign = "right";
      ctx.fillText("DOOR", ox + 244, oy + 20); ctx.fillText(letter, ox + 244, oy + 44);
      ctx.textAlign = "left";
    }
  });
  const ticketSignTex = signTex({ title: "TICKETS", sub: "Machines · Customer service", titlePx: 96 });
  const entranceTex = signTex({ title: "BALAGTAS RL09", sub: "Entrance · Trains up", badge: "RL09", titlePx: 92 });
  const fireTex = makeTex(256, 192, (ctx, w, h) => {
    ctx.fillStyle = "#b3251e"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = '800 44px "Segoe UI", Arial'; ctx.fillText("FIRE POINT", w / 2, 42);
    ctx.font = '700 24px "Segoe UI", Arial'; ctx.fillText("Extinguisher", w / 2, 82);
    // extinguisher glyph
    ctx.fillStyle = "#f4f2ec"; ctx.fillRect(w / 2 - 16, 108, 32, 54);
    ctx.fillRect(w / 2 - 5, 98, 10, 12);
    ctx.strokeStyle = "#f4f2ec"; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(w / 2 + 4, 100); ctx.quadraticCurveTo(w / 2 + 30, 102, w / 2 + 26, 126); ctx.stroke();
    ctx.textAlign = "left"; speckle(ctx, w, h, 200, 0.08);
  });
  const laneTexCache = new Map();
  function laneTex(n) {
    if (!laneTexCache.has(n)) {
      laneTexCache.set(n, makeTex(512, 128, (ctx, w, h) => {
        ctx.fillStyle = "#10161c"; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#57e389"; ctx.font = '800 62px "Segoe UI", Arial';
        ctx.textBaseline = "middle"; ctx.fillText(`LANE ${n}`, 28, h / 2 + 2);
        arrow(ctx, w - 110, h / 2, "right", 34, "#57e389");
      }));
    }
    return laneTexCache.get(n);
  }
  const oldSignTex = makeTex(1024, 256, (ctx, w, h) => {
    ctx.fillStyle = "#e8e0c8"; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#31404c"; ctx.lineWidth = 10; ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.fillStyle = "#26384a"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = '800 104px Georgia, serif'; ctx.fillText("BALAGTAS", w / 2, 96);
    ctx.font = '600 44px Georgia, serif'; ctx.fillStyle = "#6d6250";
    ctx.fillText("former station · Bigaa", w / 2, 188); ctx.textAlign = "left";
    speckle(ctx, w, h, 1200, 0.18);
  });

  // ---- Materials -------------------------------------------------------------
  const std = (color, roughness = 0.85, metalness = 0.05, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  const M = {
    concrete: std(COLORS.concrete, 0.94),
    concreteDark: std(COLORS.concreteDark, 0.95),
    concWall: std(0xffffff, 0.92, 0.02, { map: concourseWallTex }),
    band: std(0xffffff, 0.8, 0.08, { map: bandTex }),
    steel: std(COLORS.steel, 0.48, 0.6),
    steelDark: std(0x39424b, 0.55, 0.55),
    whiteSteel: std(0xe9e6dc, 0.52, 0.32),
    louver: std(0xb3ab9c, 0.68, 0.3),
    stainless: std(0xb9bfc6, 0.34, 0.85),
    darkMetal: std(0x2c333b, 0.6, 0.45),
    tactile: std(0xffffff, 0.9, 0, { map: tactileTex }),
    edgeLine: std(0xe8e2d2, 0.85),
    yellowPaint: std(0xd9a93a, 0.85),
    wood: std(0x8a6a4e, 0.82),
    benchSteel: std(0x6d7680, 0.5, 0.6),
    binGreen: std(0x39584a, 0.65, 0.3),
    ptfe: new THREE.MeshPhysicalMaterial({
      map: ptfeTex, color: 0xe7dcc2, roughness: 0.62, metalness: 0,
      side: THREE.DoubleSide, sheen: 0.4, sheenColor: 0xfff4dc,
    }),
    // Translucent skylight polycarbonate over the tracks: train roof silhouette
    // stays readable from above/below, panel seams come from the frame bars.
    skylight: new THREE.MeshPhysicalMaterial({
      color: 0xc9dade, transparent: true, opacity: 0.38, roughness: 0.22,
      metalness: 0, side: THREE.DoubleSide, depthWrite: false,
      emissive: 0x8fa5ad, emissiveIntensity: 0.12,
    }),
    edgeSteel: std(0x8d959c, 0.42, 0.68),
    gutter: std(0x454c53, 0.55, 0.5),
    coping: std(0xcac3b2, 0.9, 0.02),
    fireRed: std(0xb3251e, 0.45, 0.35),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0xd2e6ee, transparent: true, opacity: 0.16, roughness: 0.06,
      metalness: 0, side: THREE.DoubleSide, depthWrite: false,
    }),
    glassFacade: new THREE.MeshPhysicalMaterial({
      color: 0xaac6d4, transparent: true, opacity: 0.22, roughness: 0.09,
      metalness: 0, side: THREE.DoubleSide, depthWrite: false,
    }),
    stepBand: std(0xffffff, 0.55, 0.55, { map: stepTex }),
    tread: std(0x767c83, 0.7, 0.4),
    shutter: std(0xffffff, 0.7, 0.35, { map: shutterTex }),
    creamOld: std(0xd9cdb2, 0.95),
    roofOld: std(0x8a5c44, 0.9),
    foliage: std(0x4a6b3f, 1),
    trunk: std(0x6d563e, 1),
    psdLamp: new THREE.MeshStandardMaterial({ color: 0x2a1414, emissive: 0xb83226, emissiveIntensity: 0.9, roughness: 0.4 }),
    ledStrip: new THREE.MeshBasicMaterial({ color: 0xfff1d6 }),
    ledWarm: new THREE.MeshBasicMaterial({ color: 0xffd9a0 }),
    signalGreen: new THREE.MeshBasicMaterial({ color: 0x57e389 }),
    beacon: new THREE.MeshStandardMaterial({ color: 0x330d0d, emissive: 0xff2a22, emissiveIntensity: 0.4, roughness: 0.4 }),
    gateArrow: new THREE.MeshBasicMaterial({ map: gateTopTex }),
    orange: std(COLORS.livery, 0.5, 0.1),
  };
  const signMat = (tex) => new THREE.MeshBasicMaterial({ map: tex });
  const posterMat = std(0xffffff, 0.75, 0, { map: posterTex });
  const routeMat = std(0xffffff, 0.7, 0, { map: routeTex });

  // ---- Small builder helpers -------------------------------------------------
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 10);
  function addBox(parent, mat, w, h, d, x, y, z, o = {}) {
    const m = new THREE.Mesh(o.geom || new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0);
    m.castShadow = o.cast !== false;
    m.receiveShadow = o.recv !== false;
    if (o.name) m.name = o.name;
    parent.add(m);
    return m;
  }
  function addCyl(parent, mat, rT, rB, h, x, y, z, o = {}) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rT, rB, h, o.seg || 12), mat);
    m.position.set(x, y, z);
    m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0);
    m.castShadow = o.cast !== false;
    m.receiveShadow = o.recv !== false;
    parent.add(m);
    return m;
  }
  function rod(parent, x, z, y0, y1, r = 0.035, mat = null) {
    return addCyl(parent, mat || M.steelDark, r, r, Math.abs(y1 - y0), x, (y0 + y1) / 2, z, { seg: 8, cast: false });
  }
  // Diagonal strut between two points (column brackets, canopy braces).
  const _sa = new THREE.Vector3(), _sb = new THREE.Vector3(), _sd = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
  function strut(parent, x1, y1, z1, x2, y2, z2, r = 0.045, mat = null) {
    _sa.set(x1, y1, z1); _sb.set(x2, y2, z2); _sd.subVectors(_sb, _sa);
    const len = _sd.length();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), mat || M.steelDark);
    m.position.copy(_sa).lerp(_sb, 0.5);
    m.quaternion.setFromUnitVectors(_up, _sd.normalize());
    m.castShadow = false;
    parent.add(m);
    return m;
  }
  /** Plane whose UVs are scaled so a tiling texture keeps a constant world scale. */
  function pavingPlane(parent, mat, w, d, x, y, z, tile = 3) {
    const g = new THREE.PlaneGeometry(w, d);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / tile), uv.getY(i) * (d / tile));
    const m = new THREE.Mesh(g, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function signPlane(parent, tex, w, h, x, y, z, ry = 0, mat = null) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat || signMat(tex));
    m.position.set(x, y, z);
    m.rotation.y = ry;
    parent.add(m);
    return m;
  }
  /** Double-sided hanging sign: dark core + a readable face on each side. */
  function doubleSign(parent, tex, w, h, x, y, z, ry = 0) {
    const g = new THREE.Group();
    g.position.set(x, y, z); g.rotation.y = ry;
    addBox(g, M.darkMetal, w, h, 0.09, 0, 0, 0, { cast: false });
    signPlane(g, tex, w - 0.04, h - 0.04, 0, 0, 0.055, 0);
    signPlane(g, tex, w - 0.04, h - 0.04, 0, 0, -0.055, Math.PI);
    parent.add(g);
    return g;
  }
  function rodToRoof(parent, x, z, yBottom) {
    rod(parent, x, z, yBottom, membraneY(x, z) - 0.25, 0.03);
  }

  // Instanced collectors: push {p:[x,y,z], e:[rx,ry,rz], s:[sx,sy,sz]}
  const inst = {
    louvers: [], roofCols: [], piers: [], footings: [], crossBeams: [],
    fixedGlass: [], mullions: [], indicators: [], facadeGlass: [],
    facadeMullions: [], concCols: [], ceilLights: [], fencePosts: [],
    stairSteps: [], stairNosings: [], planters: [],
    // Roof / platform / concourse repeated detail (all instanced, shared geos)
    coping: [], doorMarks: [], edgeSegs: [], skylightBars: [], downpipes: [],
    ledChannels: [], ledStrips: [], pendLights: [], pendRods: [], archLights: [],
    fireBacks: [], extBodies: [], extTops: [], helpFrames: [], labelBacks: [],
    colCollars: [],
  };
  const put = (list, x, y, z, sx, sy, sz, ry = 0, rz = 0, rx = 0) =>
    list.push({ p: [x, y, z], e: [rx, ry, rz], s: [sx, sy, sz] });
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _sv = new THREE.Vector3();
  function buildInstanced(list, geom, mat, parent, { cast = false, recv = true, order = 0 } = {}) {
    if (!list.length) return null;
    const mesh = new THREE.InstancedMesh(geom, mat, list.length);
    list.forEach((it, i) => {
      _e.set(it.e[0], it.e[1], it.e[2]); _q.setFromEuler(_e);
      _v.set(...it.p); _sv.set(...it.s);
      _m4.compose(_v, _q, _sv);
      mesh.setMatrixAt(i, _m4);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = cast; mesh.receiveShadow = recv; mesh.renderOrder = order;
    parent.add(mesh);
    return mesh;
  }
  const inWell = (x, pad = 0) => WELLS.some((c) => Math.abs(x - c) < WELL_HALF + pad);
  // x-intervals of `range` minus [centres±half] minus optional extra gaps
  function intervals(range, cuts) {
    let segs = [range.slice()];
    for (const [a, b] of cuts) {
      const out = [];
      for (const [s, e] of segs) {
        if (a > s) out.push([s, Math.min(a, e)]);
        if (b < e) out.push([Math.max(b, s), e]);
      }
      segs = out.filter(([s, e]) => e - s > 0.05);
    }
    return segs;
  }
  const wellCuts = WELLS.map((c) => [c - WELL_HALF, c + WELL_HALF]);
  const backStripSegs = intervals([-HALF_LEN, HALF_LEN], wellCuts);

  // ===========================================================================
  // PTFE tensile membrane roof
  // ===========================================================================
  const roofGroup = new THREE.Group(); roofGroup.name = "PTFE-roof"; group.add(roofGroup);
  const roofDetail = new THREE.Group(); roofDetail.name = "roof-detail"; roofGroup.add(roofDetail);
  {
    // Membrane: higher-res grid, faces skipped over the skylight bands so the
    // translucent strips sit in real openings (no double-surface artifacts).
    const segX = 120, segZ = 56;
    const pos = [], uv = [], idx = [];
    for (let ix = 0; ix <= segX; ix++) {
      const x = -ROOF_HALF_L + (ix / segX) * ROOF_HALF_L * 2;
      for (let iz = 0; iz <= segZ; iz++) {
        const z = -ROOF_HALF_W + (iz / segZ) * ROOF_HALF_W * 2;
        pos.push(x, membraneY(x, z), z);
        uv.push(x / 6, (z + ROOF_HALF_W) / 6); // one texture tile = 6x6 m
      }
    }
    for (let ix = 0; ix < segX; ix++) for (let iz = 0; iz < segZ; iz++) {
      const zm = -ROOF_HALF_W + ((iz + 0.5) / segZ) * ROOF_HALF_W * 2;
      if (inSkylightBand(zm)) continue;
      const a = ix * (segZ + 1) + iz, b = a + segZ + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const membrane = new THREE.Mesh(geo, M.ptfe);
    membrane.castShadow = true; membrane.receiveShadow = true;
    membrane.name = "PTFE-membrane";
    roofGroup.add(membrane);
    roofGroup.userData.membrane = membrane;

    // Translucent skylight strips over both tracks, raised 5 cm on the same
    // membrane surface; frame bars (instanced below) break up the strip.
    const skylightMeshes = [];
    for (const band of SKYLIGHT_BANDS) {
      const sSegZ = 4, sPos = [], sUv = [], sIdx = [];
      for (let ix = 0; ix <= segX; ix++) {
        const x = -ROOF_HALF_L + (ix / segX) * ROOF_HALF_L * 2;
        for (let iz = 0; iz <= sSegZ; iz++) {
          const z = band.c - band.hw + (iz / sSegZ) * band.hw * 2;
          sPos.push(x, membraneY(x, z) + 0.05, z);
          sUv.push(x / 3, iz / sSegZ);
        }
      }
      for (let ix = 0; ix < segX; ix++) for (let iz = 0; iz < sSegZ; iz++) {
        const a = ix * (sSegZ + 1) + iz, b = a + sSegZ + 1;
        sIdx.push(a, b, a + 1, b, b + 1, a + 1);
      }
      const sg = new THREE.BufferGeometry();
      sg.setAttribute("position", new THREE.Float32BufferAttribute(sPos, 3));
      sg.setAttribute("uv", new THREE.Float32BufferAttribute(sUv, 2));
      sg.setIndex(sIdx); sg.computeVertexNormals();
      const strip = new THREE.Mesh(sg, M.skylight);
      strip.name = "skylight-strip"; strip.renderOrder = 5;
      strip.castShadow = false; strip.receiveShadow = false;
      roofGroup.add(strip); skylightMeshes.push(strip);
      // Transverse frame bars every 3 m (instanced, one draw call both bands)
      for (let x = -90; x <= 90; x += 3)
        put(inst.skylightBars, x, membraneY(x, band.c) + 0.08, band.c, 0.1, 0.07, band.hw * 2 + 0.16,
          0, 0, Math.atan(-membraneSlopeZ(x, band.c)));
    }
    roofGroup.userData.skylights = skylightMeshes;

    // --- Steelwork tubes merged into a handful of draw calls -------------------
    const tubeGeo = (pts, r, seg, rad) =>
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, rad, false);
    const along = (zFixed, yOff, step, x0 = -ROOF_HALF_L, x1 = ROOF_HALF_L) => {
      const pts = [];
      for (let x = x0; x <= x1 + 0.01; x += step) pts.push(new THREE.Vector3(x, membraneY(x, zFixed) + yOff, zFixed));
      return pts;
    };
    const across = (xFixed, yOff, step) => {
      const pts = [];
      for (let z = -ROOF_HALF_W; z <= ROOF_HALF_W + 0.01; z += step) pts.push(new THREE.Vector3(xFixed, membraneY(xFixed, z) + yOff, z));
      return pts;
    };
    const merged = (geos, mat, parent, name, cast = true) => {
      if (!geos.length) return null;
      const g = mergeGeometries(geos, false);
      geos.forEach((x) => x.dispose());
      const m = new THREE.Mesh(g, mat);
      m.name = name; m.castShadow = cast; m.receiveShadow = true;
      parent.add(m); return m;
    };
    const geosTop = [], geosTopCable = [], geosUnderRib = [], geosUnderCable = [], geosGutter = [];
    // Transverse ribs over the top (bay rhythm from above) + at both ends
    for (let x = -90; x <= 90; x += 12) geosTop.push(tubeGeo(across(x, 0.05, 2.35), 0.07, 28, 5));
    for (const ex of [-ROOF_HALF_L, ROOF_HALF_L]) geosTop.push(tubeGeo(across(ex, -0.1, 2.35), 0.13, 28, 6));
    // Longitudinal tension cables over the top (panel-seam lines every ~2.1 m)
    for (const z of [-12.6, -10.5, -8.4, -6.3, -4.2, 4.2, 6.3, 8.4, 10.5, 12.6])
      geosTopCable.push(tubeGeo(along(z, 0.045, 3, -90, 90), 0.03, 60, 5));
    // Ridge cap + skylight edge/centre rails + top edge cables
    geosTop.push(tubeGeo(along(0, 0.09, 6), 0.09, 48, 6));
    for (const band of SKYLIGHT_BANDS)
      for (const dz of [-band.hw, 0, band.hw])
        geosTop.push(tubeGeo(along(band.c + dz, 0.08, 6, -90, 90), dz === 0 ? 0.04 : 0.055, 56, 5));
    for (const side of [-1, 1]) geosTop.push(tubeGeo(along(side * ROOF_HALF_W, 0.06, 6), 0.07, 56, 6));
    // Underside arch ribs (every 12 m) + longitudinal cables
    for (let x = -90; x <= 90; x += 12) geosUnderRib.push(tubeGeo(across(x, -0.16, 2.35), 0.12, 28, 6));
    for (const z of [-10.5, -7, -3.5, 3.5, 7, 10.5])
      geosUnderCable.push(tubeGeo(along(z, -0.3, 6, -90, 90), 0.032, 56, 5));
    // Gutters outside both edges, following the wave
    for (const side of [-1, 1]) {
      const pts = [];
      for (let x = -ROOF_HALF_L; x <= ROOF_HALF_L + 0.01; x += 6)
        pts.push(new THREE.Vector3(x, membraneY(x, side * ROOF_HALF_W) - 0.42, side * (ROOF_HALF_W + 0.42)));
      geosGutter.push(tubeGeo(pts, 0.13, 64, 7));
    }
    roofGroup.userData.topSteel = merged(geosTop, M.edgeSteel, roofGroup, "roof-top-steel", true);
    merged(geosTopCable, M.edgeSteel, roofDetail, "roof-top-cables", false);
    merged(geosUnderRib, M.whiteSteel, roofGroup, "roof-under-ribs", true);
    merged(geosUnderCable, M.steelDark, roofDetail, "roof-under-cables", false);
    roofGroup.userData.gutter = merged(geosGutter, M.gutter, roofGroup, "roof-gutters", false);
    roofGroup.userData.roofDetail = roofDetail;

    // Segmented edge beam (instanced boxes following the edge slope) replaces
    // the old inflated white tube; gutter brackets + downpipes hang from it.
    for (const side of [-1, 1]) {
      for (let x = -91.5; x < 91.5; x += 3) {
        const xm = x + 1.5;
        put(inst.edgeSegs, xm, membraneY(xm, side * ROOF_HALF_W) - 0.24, side * (ROOF_HALF_W + 0.04),
          3.06, 0.44, 0.34, 0, Math.atan(membraneSlopeX(xm, side * ROOF_HALF_W)), 0);
      }
      for (let x = -84; x <= 84; x += 12)
        put(inst.edgeSegs, x, membraneY(x, side * ROOF_HALF_W) - 0.38, side * (ROOF_HALF_W + 0.26),
          0.09, 0.09, 0.6);
      // Downpipes from gutter to ground (instanced cylinders, clear of lifts)
      const liftX = LIFT_X[String(side)];
      for (let x = -84; x <= 84; x += 12) {
        if (Math.abs(x - liftX) < 4) continue;
        const gY = membraneY(x, side * ROOF_HALF_W) - 0.52;
        const len = gY - (GROUND_Y + 0.2);
        put(inst.downpipes, x, (gY + GROUND_Y + 0.2) / 2, side * (ROOF_HALF_W + 0.42), 0.085, len, 0.085);
        put(inst.downpipes, x, GROUND_Y + 0.32, side * (ROOF_HALF_W + 0.42), 0.12, 0.3, 0.12);
        for (let y = GROUND_Y + 2.5; y < gY - 1; y += 5)
          put(inst.edgeSegs, x, y, side * (ROOF_HALF_W - 0.35), 0.08, 0.08, 0.85);
      }
    }
    // Ridge antenna masts with aviation beacons (blink at night in update)
    const beaconGeo = new THREE.SphereGeometry(0.1, 10, 8);
    for (const ax of [-84, 84]) {
      const baseY = membraneY(ax, 0);
      addCyl(roofDetail, M.steelDark, 0.015, 0.04, 2.0, ax, baseY + 1.0, 0, { seg: 6, cast: false });
      const b = new THREE.Mesh(beaconGeo, M.beacon);
      b.position.set(ax, baseY + 2.05, 0); roofDetail.add(b);
    }
  }

  // ===========================================================================
  // Per-platform works (both sides)
  // ===========================================================================
  const detailGroup = new THREE.Group(); detailGroup.name = "small-detail"; group.add(detailGroup);
  const mullionSeen = { "1": new Set(), "-1": new Set() };
  const leafDefs = []; // {side, doorX, dir, y, z}
  const labelDefs = []; // {side, doorX, cell:[col,row]} for the instanced atlas labels

  for (const side of [1, -1]) {
    const sKey = String(side);
    const zc = side * PLATFORM_CENTRE_Z;
    // --- Platform slabs -------------------------------------------------------
    // Main (trackside) strip full length, z EDGE..8.4
    const mainDepth = 8.4 - EDGE_Z, mainC = side * ((EDGE_Z + 8.4) / 2);
    addBox(group, M.concrete, LEN, 0.5, mainDepth, 0, PLAT_Y - 0.25, mainC);
    // Back strip segments between circulation wells, z 8.4..BACK
    for (const [a, b] of backStripSegs)
      addBox(group, M.concrete, b - a, 0.5, BACK_Z - 8.4, (a + b) / 2, PLAT_Y - 0.25, side * ((8.4 + BACK_Z) / 2));
    // Top paving (controlled UV scale)
    pavingPlane(group, std(0xffffff, 0.94, 0, { map: platformPaveTex }), LEN, mainDepth, 0, PLAT_Y + 0.012, mainC);
    for (const [a, b] of backStripSegs)
      pavingPlane(group, std(0xffffff, 0.94, 0, { map: platformPaveTex }), b - a, BACK_Z - 8.4, (a + b) / 2, PLAT_Y + 0.012, side * ((8.4 + BACK_Z) / 2));
    // Platform edge: white line in the PSD gap, segmented stone coping at the
    // very edge, blister tactile strip (true-scale domes via pavingPlane UVs)
    // and the yellow passenger waiting line behind it.
    addBox(group, M.edgeLine, LEN, 0.024, 0.12, 0, PLAT_Y + 0.014, side * (EDGE_Z + 0.2), { cast: false });
    for (let x = -88.5; x < 90; x += 3)
      put(inst.coping, x + 1.5, PLAT_Y + 0.016, side * (EDGE_Z + 0.08), 2.92, 0.032, 0.24);
    addBox(group, M.yellowPaint, LEN, 0.02, 0.5, 0, PLAT_Y + 0.012, side * (EDGE_Z + 0.76), { cast: false });
    pavingPlane(group, M.tactile, LEN, 0.46, 0, PLAT_Y + 0.024, side * (EDGE_Z + 0.76), 0.54);
    addBox(group, M.yellowPaint, LEN, 0.02, 0.12, 0, PLAT_Y + 0.016, side * (EDGE_Z + 1.28), { cast: false });
    // Under-platform girders + cross beams
    addBox(group, M.concreteDark, LEN, 0.72, 0.5, 0, 0.24, side * (BACK_Z - 0.35));
    addBox(group, M.concreteDark, LEN, 0.6, 0.42, 0, 0.3, side * (EDGE_Z + 0.35));
    for (let x = -82.5; x <= 82.5; x += 15) {
      if (inWell(x, 1.5)) continue; // no beam bridging the escalator wells
      put(inst.crossBeams, x, 0.28, zc, 0.5, 0.62, PLATFORM_WIDTH - 0.2);
    }

    // --- Back parapet (with lift-bridge gap) ----------------------------------
    const liftX = LIFT_X[sKey];
    for (const [a, b] of intervals([-HALF_LEN, HALF_LEN], [[liftX - 1.7, liftX + 1.7]])) {
      addBox(group, M.concrete, b - a, 0.92, 0.26, (a + b) / 2, PLAT_Y + 0.46, side * (BACK_Z - 0.18));
      addCyl(group, M.stainless, 0.045, 0.045, b - a, (a + b) / 2, PLAT_Y + 0.96, side * (BACK_Z - 0.18),
        { rz: Math.PI / 2, seg: 8, cast: false });
    }
    // Platform end fencing (track centre stays open)
    for (const endX of [-HALF_LEN, HALF_LEN]) {
      addBox(group, M.steel, 0.08, 1.15, BACK_Z - EDGE_Z, endX, PLAT_Y + 0.58, side * ((EDGE_Z + BACK_Z) / 2), { cast: false });
      addCyl(group, M.steel, 0.04, 0.04, BACK_Z - EDGE_Z, endX, PLAT_Y + 1.16, side * ((EDGE_Z + BACK_Z) / 2),
        { rx: Math.PI / 2, seg: 8, cast: false });
    }

    // --- Roof support columns at the back (skip wells & lift bridge) ----------
    for (let x = -84; x <= 84; x += 12) {
      if (inWell(x, 1)) continue;
      if (Math.abs(x - liftX) < 3.2) continue;
      const topY = membraneY(x, side * (BACK_Z - 0.7)) - 0.3;
      const h = topY - PLAT_Y;
      put(inst.roofCols, x, PLAT_Y + h / 2, side * (BACK_Z - 0.7), 0.38, h, 0.38);
      addBox(group, M.steelDark, 0.7, 0.12, 0.7, x, PLAT_Y + 0.06, side * (BACK_Z - 0.7), { cast: false });
      // Cladding collar + diagonal bracket strut tying the column head back
      // into the membrane underside toward the ridge.
      put(inst.colCollars, x, PLAT_Y + 1.25, side * (BACK_Z - 0.7), 0.47, 0.2, 0.47);
      put(inst.colCollars, x, PLAT_Y + h - 0.55, side * (BACK_Z - 0.7), 0.47, 0.2, 0.47);
      strut(detailGroup, x, topY - 0.85, side * (BACK_Z - 0.7),
        x, membraneY(x, side * 9.6) - 0.38, side * 9.6, 0.055, M.whiteSteel);
      strut(detailGroup, x, topY - 0.45, side * (BACK_Z - 0.7),
        x, membraneY(x, side * 11.2) - 0.32, side * 11.2, 0.04, M.steelDark);
    }

    // --- Louvered side screen (instanced vertical fins) ------------------------
    const louverZ = side * (BACK_Z + 0.22);
    for (let x = -89.6; x <= 89.6; x += 0.6) {
      if (Math.abs(x - liftX) < 2.3) continue; // lift tower interrupts the screen
      put(inst.louvers, x, 4.82, louverZ, 0.07, 2.86, 0.44, side * 0.66);
    }
    // End returns of the screen
    for (const endX of [-90.4, 90.4])
      for (let z = 8.8; z <= BACK_Z - 0.2; z += 0.6)
        put(inst.louvers, endX, 4.82, side * z, 0.07, 2.86, 0.44, Math.PI / 2 + side * 0.66);
    for (const ry of [3.36, 4.82, 6.28])
      addBox(group, M.whiteSteel, LEN + 0.6, 0.13, 0.14, 0, ry, louverZ, { cast: false });
    for (let x = -90; x <= 90; x += 6)
      if (!inWell(x, 0.5)) addBox(group, M.steel, 0.14, 3.1, 0.14, x, 4.82, louverZ + side * 0.18, { cast: false });

    // --- Platform screen doors -------------------------------------------------
    const psdZ = side * PSD_Z;
    addBox(group, M.steelDark, LEN, 0.22, 0.2, 0, PSD_TOP + 0.04, psdZ, { cast: false }); // top rail
    addBox(group, M.darkMetal, LEN, 0.15, 0.18, 0, PLAT_Y + 0.07, psdZ, { cast: false }); // bottom shoe
    // Fixed glass intervals between doorway openings (and to the platform ends)
    const fixedSegs = intervals([-HALF_LEN, HALF_LEN],
      TRAIN_DOOR_CENTRES.map((c) => [c - PSD_OPEN_HALF, c + PSD_OPEN_HALF]));
    const addMullion = (x) => {
      const k = x.toFixed(2);
      if (mullionSeen[sKey].has(k)) return;
      mullionSeen[sKey].add(k);
      put(inst.mullions, x, (PLAT_Y + 0.08 + PSD_TOP) / 2 + 0.05, psdZ, 0.1, PSD_TOP - PLAT_Y + 0.1, 0.13);
    };
    for (const [a, b] of fixedSegs) {
      const n = Math.max(1, Math.ceil((b - a) / 2.8)), sub = (b - a) / n;
      for (let j = 0; j < n; j++) {
        const cx = a + sub * (j + 0.5);
        put(inst.fixedGlass, cx, PLAT_Y + 1.08, psdZ, sub - 0.06, 2.02, 0.05); // glass PLAT+0.07..+2.09
        addMullion(a + sub * j);
      }
      addMullion(b);
    }
    TRAIN_DOOR_CENTRES.forEach((c, doorIdx) => {
      // header transom above each opening + jambs + indicator lamp
      put(inst.fixedGlass, c, PSD_TOP - 0.16, psdZ, PSD_OPEN_HALF * 2, 0.3, 0.05);
      addMullion(c - PSD_OPEN_HALF); addMullion(c + PSD_OPEN_HALF);
      put(inst.indicators, c, PSD_TOP + 0.04, psdZ + side * 0.13, 0.38, 0.1, 0.06);
      // Car/door header label plate (atlas cell: col = door A-D, row = car 1-8)
      labelDefs.push({ side, doorX: c, cell: [doorIdx % 4, Math.floor(doorIdx / 4)] });
      put(inst.labelBacks, c, PSD_TOP - 0.16, psdZ + side * 0.055, 1.26, 0.36, 0.05);
      // Yellow threshold mark on the floor aligned to this doorway (instanced)
      put(inst.doorMarks, c, PLAT_Y + 0.028, side * (EDGE_Z + 1.62), PSD_OPEN_HALF * 2, 0.014, 0.16);
      // two sliding leaves per doorway
      leafDefs.push({ side, doorX: c, dir: -1, y: PLAT_Y + 1.06, z: psdZ + side * 0.05 });
      leafDefs.push({ side, doorX: c, dir: 1, y: PLAT_Y + 1.06, z: psdZ + side * 0.05 });
    });
    for (const endX of [-HALF_LEN, HALF_LEN])
      addBox(group, M.steelDark, 0.2, STATION.psdHeight, 0.2, endX, PLAT_Y + STATION.psdHeight / 2, psdZ, { cast: false });

    // Direction banner on the PSD header + warning stickers on fixed panels
    const dirTex = side > 0 ? dirTexN : dirTexS;
    for (const x of [-52, 52]) {
      const g = new THREE.Group(); g.position.set(x, PSD_TOP + 0.62, psdZ + side * 0.1);
      addBox(g, M.darkMetal, 4.6, 0.72, 0.08, 0, 0, 0, { cast: false });
      signPlane(g, dirTex, 4.5, 0.64, 0, 0, side * 0.05, side > 0 ? 0 : Math.PI);
      group.add(g);
      rod(group, x - 1.8, psdZ + side * 0.1, PSD_TOP + 0.98, membraneY(x - 1.8, psdZ) - 0.3, 0.025);
      rod(group, x + 1.8, psdZ + side * 0.1, PSD_TOP + 0.98, membraneY(x + 1.8, psdZ) - 0.3, 0.025);
    }
    for (const c of [-72.15, -30, 21.55, 63.55]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.42), signMat(psdWarnTex));
      m.position.set(c + 2.2, PLAT_Y + 1.55, psdZ + side * 0.06);
      m.rotation.y = side > 0 ? 0 : Math.PI;
      group.add(m);
    }

    // --- Platform furniture ----------------------------------------------------
    const benchX = side > 0 ? [-73, -24, 33, 73] : [-73, -33, 24, 73];
    for (const x of benchX) {
      const bench = new THREE.Group();
      bench.position.set(x, PLAT_Y, side * (BACK_Z - 0.95));
      bench.rotation.y = side > 0 ? 0 : Math.PI; // backrest local +z -> wall side, seat faces track
      addBox(bench, M.wood, 3.0, 0.09, 0.55, 0, 0.46, 0.05);
      addBox(bench, M.wood, 3.0, 0.42, 0.08, 0, 0.78, 0.32, { rx: -0.16 });
      for (const lx of [-1.3, 1.3]) addBox(bench, M.benchSteel, 0.1, 0.46, 0.52, lx, 0.23, 0.05, { cast: false });
      // Armrests / seat dividers
      for (const lx of [-1.45, -0.5, 0.5, 1.45]) {
        addBox(bench, M.benchSteel, 0.07, 0.05, 0.5, lx, 0.66, 0.06, { cast: false });
        addBox(bench, M.benchSteel, 0.07, 0.2, 0.07, lx, 0.56, 0.22, { cast: false });
      }
      group.add(bench);
    }
    for (const x of [-80, -60, -30, 30, 60, 80]) {
      // Paired general-waste + recycling bins
      const bin = new THREE.Group(); bin.position.set(x, PLAT_Y, side * (BACK_Z - 1.35));
      addCyl(bin, M.binGreen, 0.28, 0.24, 0.74, 0, 0.37, 0, { seg: 12 });
      addCyl(bin, M.darkMetal, 0.3, 0.3, 0.07, 0, 0.76, 0, { seg: 12, cast: false });
      addCyl(bin, M.steelDark, 0.24, 0.21, 0.66, 0.62, 0.33, 0, { seg: 12, cast: false });
      addCyl(bin, M.yellowPaint, 0.26, 0.26, 0.06, 0.62, 0.68, 0, { seg: 12, cast: false });
      group.add(bin);
    }
    // Poster / route-map panels beside the benches
    for (const x of [-20, 20]) {
      const panel = new THREE.Group(); panel.position.set(x, PLAT_Y, side * (BACK_Z - 0.38));
      addBox(panel, M.darkMetal, 1.5, 2.05, 0.12, 0, 1.25, 0);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(1.34, 1.9), x < 0 ? posterMat : routeMat);
      face.position.set(0, 1.25, -side * 0.07); face.rotation.y = side > 0 ? Math.PI : 0;
      panel.add(face);
      for (const lx of [-0.55, 0.55]) addBox(panel, M.steelDark, 0.09, 0.35, 0.09, lx, 0.17, side * -0.1, { cast: false });
      group.add(panel);
    }
    // Help points on the back wall, yellow-framed for visibility (instanced frame)
    for (const x of [-36, 36]) {
      put(inst.helpFrames, x, PLAT_Y + 0.55, side * (BACK_Z - 0.27), 0.6, 0.88, 0.06);
      const hp = new THREE.Group(); hp.position.set(x, PLAT_Y + 0.55, side * (BACK_Z - 0.36));
      addBox(hp, M.darkMetal, 0.46, 0.72, 0.12, 0, 0, 0, { cast: false });
      signPlane(hp, helpTex, 0.4, 0.64, 0, 0, -side * 0.07, side > 0 ? Math.PI : 0);
      group.add(hp);
      // Amber beacon above the help point (glows via ledWarm material)
      addBox(detailGroup, M.ledWarm, 0.34, 0.09, 0.1, x, PLAT_Y + 1.12, side * (BACK_Z - 0.34), { cast: false, recv: false });
    }
    // Fire points: red backplate + sign, extinguisher body/top instanced
    for (const x of [-66, -24, 24, 66]) {
      put(inst.fireBacks, x, PLAT_Y + 1.12, side * (BACK_Z - 0.31), 0.66, 1.5, 0.07);
      put(inst.extBodies, x, PLAT_Y + 0.78, side * (BACK_Z - 0.5), 0.085, 0.46, 0.085);
      put(inst.extTops, x, PLAT_Y + 1.06, side * (BACK_Z - 0.5), 0.032, 0.14, 0.032);
      signPlane(detailGroup, fireTex, 0.58, 0.44, x, PLAT_Y + 1.62, side * (BACK_Z - 0.36), side > 0 ? Math.PI : 0);
    }
    // Vending machines at the platform ends and near mid-platform
    for (const x of [-82, -16, 16, 82]) makeVending(group, x, PLAT_Y, side * (BACK_Z - 0.85), side);
    // Station name boards flush-mounted on the louver screen mid-rail
    // (double-faced: reads from the platform and from the street side)
    for (const x of benchX) {
      const g = new THREE.Group(); g.position.set(x, 4.82, side * (BACK_Z - 0.12));
      addBox(g, M.darkMetal, 7.2, 1.0, 0.09, 0, 0, 0, { cast: false });
      signPlane(g, nameTex, 7.1, 0.92, 0, 0, -side * 0.05, side > 0 ? Math.PI : 0);
      signPlane(g, nameTex, 7.1, 0.92, 0, 0, side * 0.05, side > 0 ? 0 : Math.PI);
      group.add(g);
      for (const bx of [x - 2.6, x + 2.6])
        addBox(group, M.steelDark, 0.07, 0.07, 0.45, bx, 5.34, side * (BACK_Z + 0.08), { cast: false });
    }
    // Hanging LIFT sign at the lift bridge so the step-free route reads at platform level
    doubleSign(detailGroup, liftSignTex, 2.2, 0.55, liftX + 3.2, 3.85, side * 9.6, Math.PI / 2);
    rod(detailGroup, liftX + 3.2, side * 9.6, 4.13, membraneY(liftX + 3.2, side * 9.6) - 0.3, 0.025);
    // Exterior name board on the louver screen (seen from a drone / street)
    {
      const g = new THREE.Group(); g.position.set(0, 4.82, side * (BACK_Z + 0.52));
      addBox(g, M.darkMetal, 12.4, 1.35, 0.1, 0, 0, 0, { cast: false });
      signPlane(g, nameTex, 12.2, 1.22, 0, 0, side * 0.06, side > 0 ? 0 : Math.PI);
      group.add(g);
    }
    // Hanging station-name boards at the platform ends (readable on approach)
    for (const endS of [-1, 1]) {
      const x = endS * 86.5;
      doubleSign(group, nameTexPlain, 6.4, 1.05, x, 4.15, zc, Math.PI / 2);
      rod(group, x, zc - side * 2.4, 4.68, membraneY(x, zc - side * 2.4) - 0.3, 0.03);
      rod(group, x, zc + side * 2.4, 4.68, membraneY(x, zc + side * 2.4) - 0.3, 0.03);
    }
    // Departure boards (PIDs) hung over the platform
    for (const x of [-56, 0, 56]) {
      const pidMats = [signMat(pidTex), signMat(pidTex), M.darkMetal, M.darkMetal, M.darkMetal, M.darkMetal];
      const pid = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.95, 2.7), pidMats);
      pid.position.set(x, 4.05, side * 7.0);
      group.add(pid);
      rod(group, x, side * 6.1, 4.55, membraneY(x, side * 6.1) - 0.3, 0.03);
      rod(group, x, side * 7.9, 4.55, membraneY(x, side * 7.9) - 0.3, 0.03);
    }
    // Hanging double-faced clocks (two per platform)
    for (const cxk of [-28, 28]) {
      const clockMats = [M.darkMetal, signMat(clockTex), signMat(clockTex)];
      const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.14, 24), clockMats);
      clock.rotation.z = Math.PI / 2;
      clock.position.set(cxk, 4.35, side * 7.6);
      group.add(clock);
      rod(group, cxk, side * 7.6, 4.73, membraneY(cxk, side * 7.6) - 0.3, 0.03);
    }
    // CCTV domes + PA speakers (low-detail group, hidden on low quality)
    for (const x of [-66, -33, 0, 33, 66]) {
      const cam = new THREE.Group();
      cam.position.set(x, 5.55, side * 6.4);
      rod(cam, 0, 0, 0.15, 1.8, 0.025);
      addBox(cam, M.whiteSteel, 0.42, 0.16, 0.22, 0, 0, 0, { cast: false });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M.darkMetal);
      dome.position.y = -0.08; cam.add(dome);
      cam.rotation.y = (x % 2 === 0 ? 1 : -1) * Math.PI / 2;
      detailGroup.add(cam);
    }
    for (const x of [-60, -20, 20, 60]) {
      addBox(detailGroup, M.whiteSteel, 0.55, 0.24, 0.22, x, 3.05, side * (BACK_Z - 0.45), { cast: false });
      addBox(detailGroup, M.steelDark, 0.08, 0.08, 0.6, x, 3.12, side * (BACK_Z - 0.05), { cast: false });
    }
    // Linear LED strips in steel channels under the roof (instanced, 2 draws)
    for (let x = -84; x <= 84; x += 12) {
      const cy = membraneY(x + 6, side * 7.2);
      put(inst.ledChannels, x + 6, cy - 0.32, side * 7.2, 11.2, 0.09, 0.26);
      put(inst.ledStrips, x + 6, cy - 0.39, side * 7.2, 10.8, 0.05, 0.15);
      rod(detailGroup, x + 1, side * 7.2, cy - 0.3, membraneY(Math.max(x + 1, -90), side * 7.2) - 0.28, 0.02);
    }
    // Platform-end "RL09" totem signs just outside the PSD line ends
    for (const endS of [-1, 1])
      signPlane(group, nameTexPlain, 3.4, 0.85, endS * 89.2, 2.6, side * (BACK_Z - 0.5), side > 0 ? Math.PI : 0);
  }

  function makeVending(parent, x, baseY, z, side) {
    const g = new THREE.Group(); g.position.set(x, baseY, z);
    g.rotation.y = side > 0 ? Math.PI : 0;
    addBox(g, std(0x22455e, 0.5, 0.4), 1.15, 1.92, 0.72, 0, 0.96, 0);
    const front = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 1.8), std(0xffffff, 0.4, 0.1, { map: vendingTex }));
    front.position.set(0, 0.96, 0.37); g.add(front);
    addBox(g, M.darkMetal, 1.15, 0.08, 0.76, 0, 0.04, 0, { cast: false });
    parent.add(g);
    return g;
  }

  // ===========================================================================
  // Vertical circulation: escalators + stairs up from concourse to platform
  // ===========================================================================
  function inclinedAssembly(cx, laneZ, bottomY, topY, dir, run) {
    const angle = Math.atan2(topY - bottomY, run);
    const len = Math.hypot(run, topY - bottomY);
    const g = new THREE.Group();
    g.position.set(cx, (bottomY + topY) / 2, laneZ);
    g.rotation.z = dir * angle;
    group.add(g);
    return { g, len, angle };
  }
  function makeEscalator(side, wellC, dir) {
    const laneZ = side * 11.55, width = 2.3, run = 9.9;
    const { g, len } = inclinedAssembly(wellC, laneZ, CONC_Y, PLAT_Y, dir, run);
    addBox(g, M.steelDark, len + 0.4, 0.8, width, 0, -0.42, 0); // truss
    addBox(g, M.stepBand, len, 0.14, 1.85, 0, 0.02, 0, { cast: false }); // step band
    for (const s of [-1, 1]) {
      addBox(g, M.glass, len, 0.88, 0.05, 0, 0.52, s * (width / 2 - 0.04), { cast: false }); // balustrade glass
      addBox(g, M.stainless, len + 0.1, 0.1, 0.3, 0, 1.0, s * (width / 2 - 0.05), { cast: false }); // decking
      addBox(g, M.darkMetal, len + 0.15, 0.09, 0.13, 0, 1.07, s * (width / 2 - 0.16), { cast: false }); // handrail
    }
    // Landing plates (world-aligned) + yellow comb strips
    addBox(group, M.steelDark, 2.6, 0.16, width + 0.1, wellC - dir * 6.1, CONC_Y + 0.05, laneZ);
    addBox(group, M.steelDark, 3.4, 0.16, width + 0.1, wellC + dir * 6.3, PLAT_Y - 0.1, laneZ);
    addBox(group, M.yellowPaint, 0.55, 0.04, width - 0.15, wellC - dir * 5.0, CONC_Y + 0.15, laneZ, { cast: false });
    addBox(group, M.yellowPaint, 0.55, 0.04, width - 0.15, wellC + dir * 5.0, PLAT_Y + 0.02, laneZ, { cast: false });
    // Support leg at mid-span
    addBox(group, M.concreteDark, 0.55, 2.5, 1.6, wellC, CONC_Y + 1.25, laneZ);
  }
  function makeStair(cx, laneZ, bottomY, topY, dir, width, run = 10, stepsN = 32, parent = group) {
    const riseTot = topY - bottomY;
    const { g, len } = inclinedAssembly(cx, laneZ, bottomY, topY, dir, run);
    // move assembly into parent if different (external stairs use group anyway)
    if (parent !== group) parent.add(g);
    addBox(g, M.concreteDark, len + 1.2, 0.5, width, 0, -0.34, 0, {}); // stringer slab
    for (const s of [-1, 1]) {
      addBox(g, M.glass, len, 0.8, 0.05, 0, 0.42, s * (width / 2 - 0.03), { cast: false });
      addBox(g, M.stainless, len, 0.08, 0.14, 0, 0.86, s * (width / 2 - 0.05), { cast: false });
    }
    const rise = riseTot / stepsN, tread = run / stepsN;
    for (let i = 0; i < stepsN; i++) {
      const sx = cx - dir * (run / 2) + dir * (i + 0.5) * tread;
      const sy = bottomY + (i + 1) * rise - 0.045;
      put(inst.stairSteps, sx, sy, laneZ, 0.38, 0.09, width - 0.08);
      put(inst.stairNosings, sx + dir * 0.15, sy + 0.055, laneZ, 0.07, 0.025, width - 0.14);
    }
    // Landing plates
    addBox(parent, M.concrete, 2.2, 0.18, width + 0.15, cx - dir * (run / 2 + 1.0), bottomY - 0.09, laneZ);
    addBox(parent, M.concrete, 3.4, 0.18, width + 0.15, cx + dir * (run / 2 + 1.3), topY - 0.11, laneZ);
  }

  for (const side of [1, -1]) {
    WELLS.forEach((wc, wi) => {
      const dir = WELL_DIR[wi];
      makeEscalator(side, wc, dir);
      makeStair(wc, side * 9.62, CONC_Y, PLAT_Y, dir, 2.05, 10, 32);
      // Glass balustrade along the trackside edge of the well + lower-end guard
      const zBal = side * 8.5;
      addBox(group, M.glass, WELL_HALF * 2, 1.05, 0.05, wc, PLAT_Y + 0.56, zBal, { cast: false });
      addBox(group, M.stainless, WELL_HALF * 2, 0.07, 0.12, wc, PLAT_Y + 1.12, zBal, { cast: false });
      const lowX = wc - dir * WELL_HALF;
      addBox(group, M.glass, 0.05, 1.05, BACK_Z - 8.5 + 0.4, lowX, PLAT_Y + 0.56, side * ((8.5 + BACK_Z + 0.4) / 2 - 0.2), { cast: false });
      addBox(group, M.stainless, 0.12, 0.07, BACK_Z - 8.5 + 0.4, lowX, PLAT_Y + 1.12, side * ((8.5 + BACK_Z + 0.4) / 2 - 0.2), { cast: false });
      // Wayfinding sign at the top-landing exit
      const sx = wc + dir * (WELL_HALF + 1.6);
      doubleSign(detailGroup, wayConcourseTex, 2.7, 0.68, sx, 3.15, side * 10.7, Math.PI / 2);
      rod(detailGroup, sx, side * 10.7, 3.5, membraneY(sx, side * 10.7) - 0.3, 0.025);
    });
  }

  // ===========================================================================
  // Support piers to the ground + cross beams (instanced)
  // ===========================================================================
  for (const side of [1, -1]) {
    for (let x = -84; x <= 84; x += 14) {
      const z = side * 12.35;
      if (Math.abs(x) <= 58) { // undercroft pier up to the concourse floor only
        put(inst.piers, x, (GROUND_Y + CONC_Y - 0.2) / 2, z, 0.85, (CONC_Y - 0.2) - GROUND_Y, 0.85);
      } else { // full-height pier to the platform girder beyond the concourse hall
        put(inst.piers, x, (GROUND_Y + 0.6) / 2, z, 0.85, 0.6 - GROUND_Y, 0.85);
      }
      put(inst.footings, x, GROUND_Y + 0.22, z, 2.3, 0.45, 2.3);
    }
  }

  // ===========================================================================
  // Concourse hall (below the platforms)
  // ===========================================================================
  const CONC_HALF_LEN = 58, CONC_HALF_W = 13.7;
  {
    // Floor + ceiling slabs
    addBox(group, M.concreteDark, CONC_HALF_LEN * 2, 0.4, CONC_HALF_W * 2 + 0.4, 0, CONC_Y - 0.2, 0);
    pavingPlane(group, std(0xffffff, 0.9, 0, { map: concoursePaveTex }), CONC_HALF_LEN * 2, CONC_HALF_W * 2, 0, CONC_Y + 0.012, 0);
    // Paid-area floor tint beyond the fare gates + wayfinding floor lines:
    // orange spine along the hall, cross lines to the platform stairs, and
    // tactile guidance paths along both facades to the stone-free lift doors.
    for (const side of [1, -1]) {
      pavingPlane(group, std(0xd9c4a3, 0.9, 0, { map: concoursePaveTex }), CONC_HALF_LEN * 2, CONC_HALF_W - 6.4,
        0, CONC_Y + 0.02, side * ((6.4 + CONC_HALF_W) / 2));
      pavingPlane(group, M.tactile, CONC_HALF_LEN * 2 - 4, 0.42, 0, CONC_Y + 0.024, side * 12.3, 0.54);
    }
    addBox(group, M.orange, CONC_HALF_LEN * 2 - 6, 0.014, 0.2, 0, CONC_Y + 0.022, 0, { cast: false });
    for (const gx of [-20, 20])
      addBox(group, M.orange, 0.2, 0.014, 24, gx, CONC_Y + 0.022, 0, { cast: false });
    // Dark ceiling beams + steel fascia trimmer beams over each stair well
    for (const bz of [-10, -5, 5, 10])
      addBox(group, M.steelDark, CONC_HALF_LEN * 2, 0.2, 0.45, 0, CONC_CEIL - 0.08, bz, { cast: false });
    for (const side of [1, -1]) for (const wc of WELLS)
      addBox(group, M.steelDark, WELL_HALF * 2, 0.34, 0.28, wc, CONC_CEIL + 0.02, side * 8.45, { cast: false });
    // Ceiling: central slab + back-strip segments mirroring the platform wells
    addBox(group, M.concreteDark, CONC_HALF_LEN * 2, 0.35, 16.8, 0, CONC_CEIL + 0.18, 0, { cast: false });
    for (const side of [1, -1])
      for (const [a, b] of backStripSegs) {
        const aa = Math.max(a, -CONC_HALF_LEN), bb = Math.min(b, CONC_HALF_LEN);
        if (bb - aa > 0.2) addBox(group, M.concreteDark, bb - aa, 0.35, BACK_Z - 8.4, (aa + bb) / 2, CONC_CEIL + 0.18, side * ((8.4 + BACK_Z) / 2), { cast: false });
      }
    // Columns inside the hall (two rows, clear of the gate lanes)
    for (const side of [1, -1])
      for (const x of [-48, -32, -16, 16, 32, 48])
        put(inst.concCols, x, (CONC_Y + CONC_CEIL) / 2, side * 5.9, 1, CONC_CEIL - CONC_Y, 1);

    // Exterior band above the hall (between ceiling and platform soffit)
    for (const side of [1, -1]) {
      addBox(group, M.band, 124, 2.95, 0.26, 0, (CONC_CEIL + PLAT_Y) / 2 - 0.05, side * (BACK_Z + 0.12));
      addBox(group, M.orange, 124, 0.2, 0.06, 0, 0.55, side * (BACK_Z + 0.28), { cast: false });
      const g = new THREE.Group(); g.position.set(0, -0.35, side * (BACK_Z + 0.28));
      addBox(g, M.darkMetal, 12.4, 1.3, 0.08, 0, 0, 0, { cast: false });
      signPlane(g, nameTex, 12.2, 1.18, 0, 0, side * 0.05, side > 0 ? 0 : Math.PI);
      group.add(g);
    }
    // Glazed facades with entrance/lift gaps left open
    for (const side of [1, -1]) {
      const liftX = LIFT_X[String(side)];
      const zF = side * CONC_HALF_W;
      const segs = intervals([-CONC_HALF_LEN, CONC_HALF_LEN], [[liftX - 1.8, liftX + 1.8]]);
      const seen = new Set();
      for (const [a, b] of segs) {
        const n = Math.max(1, Math.ceil((b - a) / 2.9)), sub = (b - a) / n;
        for (let j = 0; j < n; j++) {
          put(inst.facadeGlass, a + sub * (j + 0.5), (CONC_Y + CONC_CEIL) / 2, zF, sub - 0.12, CONC_CEIL - CONC_Y - 0.25, 0.05);
          const mx = a + sub * j, k = mx.toFixed(2);
          if (!seen.has(k)) { seen.add(k); put(inst.facadeMullions, mx, (CONC_Y + CONC_CEIL) / 2, zF, 0.14, CONC_CEIL - CONC_Y, 0.14); }
        }
        const k = b.toFixed(2);
        if (!seen.has(k)) { seen.add(k); put(inst.facadeMullions, b, (CONC_Y + CONC_CEIL) / 2, zF, 0.14, CONC_CEIL - CONC_Y, 0.14); }
      }
      addBox(group, M.steelDark, CONC_HALF_LEN * 2, 0.22, 0.2, 0, CONC_CEIL - 0.05, zF, { cast: false });
      addBox(group, M.steelDark, CONC_HALF_LEN * 2, 0.3, 0.22, 0, CONC_Y + 0.12, zF, { cast: false });
    }
    // End walls with entrance gaps at street level (z -2..2)
    for (const endS of [-1, 1]) {
      const x = endS * CONC_HALF_LEN;
      for (const [za, zb] of [[-CONC_HALF_W, -2], [2, CONC_HALF_W]])
        addBox(group, M.concWall, 0.3, CONC_CEIL - CONC_Y - 0.3, zb - za, x, (CONC_Y + CONC_CEIL) / 2, (za + zb) / 2);
      addBox(group, M.concWall, 0.3, (CONC_CEIL - CONC_Y) - 2.6, CONC_HALF_W * 2, x, CONC_Y + ((CONC_CEIL - CONC_Y) - 2.6) / 2 + 2.6, 0, { cast: false });
      // glazed entrance doors, one pair slid open
      for (const s of [-1, 1])
        addBox(group, M.glassFacade, 0.06, 2.4, 1.7, x - endS * s * 0.6, CONC_Y + 1.2, s * 1.55, { cast: false });
      // exterior station name above the door
      const g = new THREE.Group(); g.position.set(x + endS * 0.25, -2.5, 0); g.rotation.y = endS > 0 ? Math.PI / 2 : -Math.PI / 2;
      addBox(g, M.darkMetal, 8.4, 1.1, 0.08, 0, 0, 0, { cast: false });
      signPlane(g, nameTex, 8.2, 1.0, 0, 0, 0.06, 0);
      group.add(g);
      // interior name board facing into the hall
      signPlane(group, nameTexPlain, 8.0, 1.15, x - endS * 0.22, -2.6, 0, endS > 0 ? -Math.PI / 2 : Math.PI / 2);
    }

    // --- Street entrances at both ends: stairs down from concourse to ground --
    for (const endS of [1, -1]) {
      const dir = -endS; // climbs toward the hall
      const cx = endS * 68.5;
      // East flight is offset in z to clear the viaduct pier at local x=+70
      const laneZ = endS > 0 ? 5.0 : 0;
      makeStair(cx, laneZ, GROUND_Y + 0.1, CONC_Y, dir, 3.0, 11, 28);
      // top landing bridge into the end door + canopy
      addBox(group, M.concrete, 7, 0.3, 4.4, endS * 60.5, CONC_Y - 0.15, 0);
      if (endS > 0) { // landing linking the offset east flight to the door
        addBox(group, M.concrete, 6.5, 0.28, 5.6, 61, CONC_Y - 0.14, 3.4);
        addBox(group, M.concrete, 5.5, 0.18, 7.5, 76.5, GROUND_Y + 0.05, 2.6, { cast: false });
      }
      addBox(group, M.whiteSteel, 7.5, 0.18, 5.2, endS * 60.8, CONC_CEIL + 0.55, 0);
      for (const px of [endS * 63.8, endS * 57.8]) for (const pz of [-2.2, 2.2])
        addCyl(group, M.steel, 0.09, 0.09, CONC_CEIL + 0.5 - CONC_Y, px, (CONC_Y + CONC_CEIL + 0.5) / 2, pz, { seg: 8 });
      signPlane(group, nameTexPlain, 5.6, 0.85, endS * 64.6, CONC_CEIL + 0.1, 0, endS > 0 ? Math.PI / 2 : -Math.PI / 2);
      // path from stair foot to outside the site fence
      pavingPlane(group, std(0xffffff, 0.95, 0, { map: platformPaveTex }), 16, 4, endS * 82, GROUND_Y + 0.06, 0);
      // Translucent canopy following the external stair slope + slim posts
      const botX = cx - dir * 5.5, topX = cx + dir * 5.5;
      const canCY = (GROUND_Y + CONC_Y) / 2 + 2.75, canRot = dir * Math.atan2(CONC_Y - (GROUND_Y + 0.1), 11);
      const canopy = addBox(group, M.glassFacade, 12.6, 0.08, 4.0, cx, canCY, laneZ, { cast: false });
      canopy.rotation.z = canRot;
      for (const s of [-1, 1]) {
        const rail = addBox(group, M.edgeSteel, 12.6, 0.12, 0.14, cx, canCY + 0.02, laneZ + s * 1.95, { cast: false });
        rail.rotation.z = canRot;
      }
      for (const px of [botX - dir * 0.6, topX + dir * 0.6]) {
        const stairYat = px <= Math.max(botX, topX) && px >= Math.min(botX, topX)
          ? (GROUND_Y + 0.1) + ((px - botX) / (topX - botX || 1)) * (CONC_Y - (GROUND_Y + 0.1)) : CONC_Y;
        const canYat = canCY + Math.tan(canRot) * (px - cx);
        for (const pz of [laneZ - 1.7, laneZ + 1.7])
          rod(group, px, pz, stairYat + 0.1, canYat, 0.04, M.steel);
      }
      // Entrance totem sign at the stair foot
      const totX = endS * 78, totZ = laneZ + (endS > 0 ? 3.4 : -3.4);
      addCyl(group, M.steelDark, 0.06, 0.09, 3.4, totX, GROUND_Y + 1.75, totZ, { seg: 8 });
      addBox(group, M.darkMetal, 3.4, 1.0, 0.12, totX, GROUND_Y + 3.15, totZ, { cast: false })
        .rotation.y = endS > 0 ? Math.PI / 2 : -Math.PI / 2;
      signPlane(group, entranceTex, 3.3, 0.92, totX + endS * 0.08, GROUND_Y + 3.15, totZ, endS > 0 ? Math.PI / 2 : -Math.PI / 2);
    }

    // --- Fare gates + screening (paid line at z=±6.2) -------------------------
    for (const side of [1, -1]) {
      const gateZ = side * 6.2;
      for (const gx of [-4.5, -1.5, 1.5, 4.5]) {
        for (const s of [-1, 1]) {
          addBox(detailGroup, M.stainless, 0.3, 0.98, 1.5, gx + s * 0.48, CONC_Y + 0.49, gateZ, { cast: false });
          const top = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.24), M.gateArrow);
          top.rotation.x = -Math.PI / 2; top.rotation.z = Math.PI / 2;
          top.position.set(gx + s * 0.48, CONC_Y + 0.99, gateZ - side * 0.45);
          detailGroup.add(top);
        }
        // glass flap barrier inside the lane
        addBox(detailGroup, M.glass, 0.04, 0.85, 0.7, gx, CONC_Y + 0.43, gateZ + side * 0.15, { cast: false });
      }
      // Lane-number signs facing the landside queue + green arch indicators
      [-4.5, -1.5, 1.5, 4.5].forEach((gx, li) => {
        signPlane(detailGroup, laneTex(li + 1), 1.5, 0.38, gx, CONC_Y + 2.32, gateZ - side * 0.95, side > 0 ? Math.PI : 0);
      });
      for (const sx of [-1.5, 1.5])
        put(inst.archLights, sx - 1.05, CONC_Y + 2.42, gateZ - side * 1.9, 0.36, 0.08, 0.1);
      // glass fence preventing bypass either side of the lanes
      for (const seg of [[-19, -6.2], [6.2, 19]]) {
        const len = seg[1] - seg[0], cx = (seg[0] + seg[1]) / 2;
        addBox(detailGroup, M.glass, len, 1.05, 0.05, cx, CONC_Y + 0.53, gateZ, { cast: false });
        addBox(detailGroup, M.stainless, len, 0.07, 0.12, cx, CONC_Y + 1.09, gateZ, { cast: false });
      }
      // Security screening just landside of two lanes: X-ray + walk-through arch
      for (const sx of [-1.5, 1.5]) {
        const xray = new THREE.Group(); xray.position.set(sx + 1.05, CONC_Y, gateZ - side * 1.9);
        addBox(xray, M.steelDark, 0.95, 1.15, 1.5, 0, 0.62, 0, { cast: false }); // tunnel
        addBox(xray, M.darkMetal, 0.8, 0.06, 2.6, 0, 0.42, 0, { cast: false }); // conveyor
        addBox(xray, M.darkMetal, 0.84, 0.5, 0.06, 0, 0.62, -0.78, { cast: false });
        addBox(xray, M.darkMetal, 0.84, 0.5, 0.06, 0, 0.62, 0.78, { cast: false });
        detailGroup.add(xray);
        const arch = new THREE.Group(); arch.position.set(sx - 1.05, CONC_Y, gateZ - side * 1.9);
        for (const s of [-1, 1]) addBox(arch, M.stainless, 0.16, 2.15, 0.55, s * 0.48, 1.07, 0, { cast: false });
        addBox(arch, M.stainless, 1.12, 0.22, 0.55, 0, 2.2, 0, { cast: false });
        detailGroup.add(arch);
      }
      doubleSign(detailGroup, securityTex, 3.2, 0.8, 0, CONC_Y + 2.55, gateZ - side * 2.1, 0);
      rod(detailGroup, -1.3, gateZ - side * 2.1, CONC_Y + 2.95, CONC_CEIL, 0.025);
      rod(detailGroup, 1.3, gateZ - side * 2.1, CONC_Y + 2.95, CONC_CEIL, 0.025);
    }
    // Wayfinding to platforms inside the paid strips
    for (const side of [1, -1]) {
      const tex = side > 0 ? wayPlatformTexN : wayPlatformTexS;
      for (const sx of [-20, 20]) {
        doubleSign(detailGroup, tex, 3.4, 0.85, sx, CONC_Y + 2.5, side * 9.8, 0);
        rod(detailGroup, sx - 1.4, side * 9.8, CONC_Y + 2.93, CONC_CEIL, 0.025);
        rod(detailGroup, sx + 1.4, side * 9.8, CONC_Y + 2.93, CONC_CEIL, 0.025);
      }
    }

    // --- Ticket machines island, office booth, retail / toilets --------------
    // Overhead TICKETS sign + warm pendant line lights over the island (instanced)
    doubleSign(detailGroup, ticketSignTex, 3.4, 0.85, 0, CONC_Y + 2.72, -0.2, 0);
    rod(detailGroup, -1.4, -0.2, CONC_Y + 3.15, CONC_CEIL, 0.025);
    rod(detailGroup, 1.4, -0.2, CONC_Y + 3.15, CONC_CEIL, 0.025);
    for (const x of [-16, -8, 0, 8, 16]) {
      put(inst.pendLights, x, CONC_Y + 2.55, 0, 3.2, 0.07, 0.2);
      put(inst.pendRods, x - 1.2, (CONC_Y + 2.59 + CONC_CEIL) / 2, 0, 0.025, CONC_CEIL - (CONC_Y + 2.59), 0.025);
      put(inst.pendRods, x + 1.2, (CONC_Y + 2.59 + CONC_CEIL) / 2, 0, 0.025, CONC_CEIL - (CONC_Y + 2.59), 0.025);
    }
    for (const x of [-2.4, 0, 2.4]) {
      const tm = new THREE.Group(); tm.position.set(x, CONC_Y, -0.2);
      addBox(tm, std(0x2b3947, 0.5, 0.4), 1.05, 1.75, 0.55, 0, 0.87, 0, { cast: false });
      for (const s of [1, -1]) {
        const f = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 1.6), std(0xffffff, 0.4, 0.1, { map: ticketTex }));
        f.position.set(0, 0.9, s * 0.285); f.rotation.y = s > 0 ? 0 : Math.PI; tm.add(f);
      }
      detailGroup.add(tm);
    }
    { // customer-service booth
      const booth = new THREE.Group(); booth.position.set(16, CONC_Y, -3.4);
      addBox(booth, M.concWall, 4.4, 2.5, 2.2, 0, 1.25, 0, { cast: false });
      addBox(booth, M.glassFacade, 4.0, 0.9, 0.06, 0, 1.35, 1.12, { cast: false });
      addBox(booth, M.stainless, 4.2, 0.08, 0.5, 0, 0.92, 1.3, { cast: false });
      signPlane(booth, officeTex, 3.6, 0.75, 0, 2.85, 1.12, 0);
      detailGroup.add(booth);
    }
    for (const endS of [-1, 1]) { // shuttered retail units on the end walls
      for (const side of [-1, 1]) {
        const unit = new THREE.Group();
        unit.position.set(endS * (CONC_HALF_LEN - 0.45), CONC_Y, side * 7.5);
        unit.rotation.y = endS > 0 ? -Math.PI / 2 : Math.PI / 2;
        addBox(unit, M.shutter, 3.6, 2.3, 0.14, 0, 1.15, 0, { cast: false });
        signPlane(unit, signTex({ title: side > 0 ? "CONVENIENCE" : "TICKET OFFICE", sub: "Balagtas Station", titlePx: 84 }), 3.4, 0.62, 0, 2.75, 0.09, 0);
        detailGroup.add(unit);
      }
    }
    { // toilets block, west end north side
      const wc = new THREE.Group(); wc.position.set(-(CONC_HALF_LEN - 2.2), CONC_Y, 11.2);
      addBox(wc, M.concWall, 4.6, 2.6, 2.0, 0, 1.3, 0, { cast: false });
      signPlane(wc, toiletTex, 3.2, 0.8, 2.0, 2.0, 1.02, 0);
      addBox(wc, M.darkMetal, 0.95, 2.1, 0.08, 1.05, 1.05, 1.02, { cast: false });
      detailGroup.add(wc);
    }
    // Concourse benches + bins
    for (const x of [-24, -12, 12, 24]) for (const side of [1, -1]) {
      const b = new THREE.Group(); b.position.set(x, CONC_Y, side * 4.2);
      addBox(b, M.wood, 2.6, 0.09, 0.5, 0, 0.45, 0, { cast: false });
      addBox(b, M.wood, 2.6, 0.4, 0.07, 0, 0.74, side * 0.27, { rx: side * -0.15, cast: false });
      for (const lx of [-1.1, 1.1]) addBox(b, M.benchSteel, 0.09, 0.45, 0.48, lx, 0.22, 0, { cast: false });
      detailGroup.add(b);
    }
    // Ceiling light panels (instanced)
    for (let x = -52; x <= 52; x += 8)
      for (const z of [-10, -5, 0, 5, 10]) {
        if (Math.abs(z) > 8 && inWell(x, 0)) continue;
        put(inst.ceilLights, x, CONC_CEIL - 0.04, z, 2.2, 0.06, 0.5);
      }
    // Route map + poster on the central concourse wall line
    for (const [x, mat] of [[-9, routeMat], [9, posterMat]]) {
      const p = new THREE.Group(); p.position.set(x, CONC_Y, 5.55);
      addBox(p, M.darkMetal, 3.4, 1.5, 0.1, 0, 1.6, 0, { cast: false });
      const f = new THREE.Mesh(new THREE.PlaneGeometry(3.25, 1.35), mat);
      f.position.set(0, 1.6, -0.06); f.rotation.y = Math.PI; p.add(f);
      detailGroup.add(p);
    }
  }

  // ===========================================================================
  // Lift towers (two, glazed, outside the platform back wall)
  // ===========================================================================
  for (const side of [1, -1]) {
    const lx = LIFT_X[String(side)];
    const zc = side * 15.05, tower = new THREE.Group();
    tower.position.set(lx, 0, zc);
    group.add(tower);
    const topY = 4.9, botY = GROUND_Y + 0.3;
    for (const [cx2, cz2] of [[-1.55, -1.35], [1.55, -1.35], [-1.55, 1.35], [1.55, 1.35]])
      addBox(tower, M.whiteSteel, 0.22, topY - botY, 0.22, cx2, (topY + botY) / 2, cz2, { cast: false });
    // glazed bands with a frame ring at concourse / platform levels
    for (const [y0, y1] of [[botY, CONC_Y - 0.2], [CONC_Y + 0.15, PLAT_Y - 0.15], [PLAT_Y + 0.85, topY - 0.5]]) {
      const h = y1 - y0, cy = (y0 + y1) / 2;
      addBox(tower, M.glassFacade, 3.2, h, 0.05, 0, cy, -1.42, { cast: false });
      addBox(tower, M.glassFacade, 3.2, h, 0.05, 0, cy, 1.42, { cast: false });
      addBox(tower, M.glassFacade, 0.05, h, 2.8, -1.62, cy, 0, { cast: false });
      addBox(tower, M.glassFacade, 0.05, h, 2.8, 1.62, cy, 0, { cast: false });
      addBox(tower, M.steelDark, 3.45, 0.16, 3.05, 0, y0 + 0.05, 0, { cast: false });
    }
    addBox(tower, M.steelDark, 3.6, 0.35, 3.3, 0, topY + 0.15, 0);
    signPlane(tower, liftSignTex, 2.6, 0.65, 0, topY - 0.25, side * 1.68, side > 0 ? 0 : Math.PI);
    // Street-level lift door on the outward face + entrance canopy + call panel
    addBox(tower, M.darkMetal, 1.25, 2.2, 0.08, 0, GROUND_Y + 1.4, side * 1.46, { cast: false });
    addBox(tower, M.stainless, 0.05, 0.5, 0.06, 0, GROUND_Y + 1.4, side * 1.54, { cast: false });
    addBox(tower, M.whiteSteel, 1.9, 0.08, 0.95, 0, GROUND_Y + 2.68, side * 1.85, { cast: false });
    strut(tower, -0.8, GROUND_Y + 2.45, side * 1.45, -0.8, GROUND_Y + 2.66, side * 2.2, 0.03, M.steelDark);
    strut(tower, 0.8, GROUND_Y + 2.45, side * 1.45, 0.8, GROUND_Y + 2.66, side * 2.2, 0.03, M.steelDark);
    addBox(tower, M.ledWarm, 0.16, 0.3, 0.06, 0.85, GROUND_Y + 1.3, side * 1.5, { cast: false, recv: false });
    // Cab parked mid-travel on one tower, at platform level on the other
    const parkedY = side > 0 ? CONC_Y : PLAT_Y;
    addBox(tower, M.stainless, 2.1, 2.25, 1.9, 0, parkedY + 1.15, 0, { cast: false });
    addBox(tower, M.glass, 1.7, 1.5, 0.06, 0, parkedY + 1.35, -side * 0.98, { cast: false });
    addBox(tower, M.darkMetal, 2.3, 0.1, 2.1, 0, parkedY + 0.06, 0, { cast: false });
    // Footing + bridges to platform and concourse
    addBox(group, M.concrete, 4.4, 0.5, 4.2, lx, GROUND_Y + 0.25, zc);
    addBox(group, M.concrete, 3.2, 0.3, 2.0, lx, PLAT_Y - 0.15, side * 13.75);
    // wall-mounted lift sign on the platform beside the bridge opening
    signPlane(group, liftSignTex, 1.9, 0.55, lx + 3.4, 2.55, side * (BACK_Z - 0.32), side > 0 ? Math.PI : 0);
  }

  // ===========================================================================
  // Ground plane, site fencing, landscaping, preserved old station
  // ===========================================================================
  {
    addBox(group, M.concreteDark, 158, 0.22, 46, -4, GROUND_Y - 0.04, 0, { cast: false });
    pavingPlane(group, std(0xffffff, 0.97, 0, { map: platformPaveTex }), 158, 46, -4, GROUND_Y + 0.08, 0, 6);
    // Perimeter railing (gaps at the street entrances on both ends)
    const railSegs = [
      // south + north long sides, x -83..71 with a centre gap handled by segments
      [-83, 71, -21.5], [-83, 71, 21.5],
    ];
    for (const [a, b, z] of railSegs) {
      for (const ry of [GROUND_Y + 0.55, GROUND_Y + 1.0])
        addBox(group, M.steel, b - a, 0.06, 0.06, (a + b) / 2, ry, z, { cast: false });
      for (let x = a; x <= b; x += 5) put(inst.fencePosts, x, GROUND_Y + 0.55, z, 0.09, 1.1, 0.09);
    }
    for (const ex of [-83, 75]) {
      for (const [za, zb] of [[-21.5, -2.4], [2.4, 21.5]]) {
        for (const ry of [GROUND_Y + 0.55, GROUND_Y + 1.0])
          addBox(group, M.steel, 0.06, 0.06, zb - za, ex, ry, (za + zb) / 2, { cast: false });
        for (let z = za; z <= zb; z += 5) put(inst.fencePosts, ex, GROUND_Y + 0.55, z, 0.09, 1.1, 0.09);
      }
    }
    // Planters with shrub blobs along the facades
    for (const side of [1, -1]) for (const x of [-52, -34, -16, 16, 34, 52]) {
      addBox(group, M.concreteDark, 3.4, 0.55, 1.1, x, GROUND_Y + 0.35, side * 19.2, { cast: false });
      put(inst.planters, x, GROUND_Y + 0.95, side * 19.2, 3.1, 0.75, 0.9);
    }
    // A few palms on the forecourt
    function palm(x, z, hgt, lean) {
      const p = new THREE.Group(); p.position.set(x, GROUND_Y + 0.05, z); p.rotation.z = lean;
      addCyl(p, M.trunk, 0.11, 0.19, hgt, 0, hgt / 2, 0, { seg: 7 });
      for (let i = 0; i < 7; i++) {
        const frond = new THREE.Mesh(new THREE.ConeGeometry(0.16, 3.0, 5), M.foliage);
        const a = (i / 7) * Math.PI * 2;
        frond.position.set(Math.cos(a) * 1.15, hgt + 0.35, Math.sin(a) * 1.15);
        frond.rotation.set(Math.sin(a) * 1.15, 0, -Math.cos(a) * 1.15);
        frond.scale.set(1, 1, 0.35);
        p.add(frond);
      }
      group.add(p);
    }
    palm(-78, -19, 6.5, 0.06); palm(72, -19.5, 7.5, -0.05);
    palm(-78, 19, 7, -0.07); palm(72, 19.5, 6, 0.05);
    palm(-112, -24, 8, 0.08);

    // Preserved former station (Bigaa) — small generic vignette south-west
    const old = new THREE.Group(); old.position.set(-126, GROUND_Y, -30); old.rotation.y = 0.06;
    group.add(old);
    addBox(old, M.creamOld, 17, 3.1, 5, 0, 1.55, 0);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1, 1.7, 4), M.roofOld);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(12.6, 1, 4.6);
    roof.position.y = 3.95;
    roof.castShadow = true;
    old.add(roof);
    // veranda canopy on the north face + posts
    addBox(old, M.roofOld, 16, 0.12, 2.4, 0, 2.85, 3.6, { rx: 0.18 });
    for (const px of [-7.5, -2.5, 2.5, 7.5]) addCyl(old, M.trunk, 0.07, 0.07, 2.7, px, 1.35, 4.6, { seg: 6 });
    // windows + door
    for (const wx of [-6, -3, 3, 6]) addBox(old, M.darkMetal, 1.3, 1.5, 0.08, wx, 1.7, 2.52, { cast: false });
    addBox(old, M.wood, 1.2, 2.3, 0.1, 0, 1.15, 2.53, { cast: false });
    signPlane(old, oldSignTex, 5.2, 1.3, 0, 2.5, 2.56, 0);
    // old platform remnant + a low fence
    addBox(old, M.concreteDark, 22, 0.55, 3.2, 0, 0.28, 6.6);
    addBox(old, M.steelDark, 22, 0.5, 0.08, 0, 0.85, 8.1, { cast: false });
    // Interpretive plaque, heritage lamp, bench and shade trees
    for (const px of [-0.7, 0.7]) addCyl(old, M.steelDark, 0.04, 0.04, 1.0, 5.5 + px, 0.5, 8.6, { seg: 6, cast: false });
    const plaque = signPlane(old, oldSignTex, 2.0, 0.5, 5.5, 1.05, 8.62, 0);
    plaque.rotation.x = -0.35;
    addCyl(old, M.darkMetal, 0.05, 0.08, 3.2, -8, 1.6, 7.5, { seg: 8 });
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), M.ledWarm);
    globe.position.set(-8, 3.35, 7.5); old.add(globe);
    addBox(old, M.wood, 2.2, 0.08, 0.5, -3, 0.48, 7.2, { cast: false });
    for (const tx of [-9, 9]) {
      addCyl(old, M.trunk, 0.14, 0.22, 3.4, tx, 1.7, 9.5, { seg: 7 });
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7, 1), M.foliage);
      crown.position.set(tx, 4.1, 9.5); crown.scale.y = 0.8; crown.castShadow = true; old.add(crown);
    }
    // Linking path from the west site gate to the preserved station
    pavingPlane(group, std(0xffffff, 0.95, 0, { map: platformPaveTex }), 44, 3, -105, GROUND_Y + 0.06, 0, 6);
    pavingPlane(group, std(0xffffff, 0.95, 0, { map: platformPaveTex }), 3, 26, -126, GROUND_Y + 0.06, -13, 6);
  }

  // ---- Build all instanced batches ------------------------------------------
  const louverMesh = buildInstanced(inst.louvers, unitBox, M.louver, group, { cast: true });
  buildInstanced(inst.roofCols, unitBox, M.whiteSteel, group, { cast: true });
  buildInstanced(inst.piers, unitBox, M.concrete, group, { recv: true });
  buildInstanced(inst.footings, unitBox, M.concreteDark, group, {});
  buildInstanced(inst.crossBeams, unitBox, M.concreteDark, group, {});
  buildInstanced(inst.fixedGlass, unitBox, M.glass, group, { order: 3 });
  buildInstanced(inst.mullions, unitBox, M.steelDark, group, { cast: false });
  buildInstanced(inst.indicators, unitBox, M.psdLamp, group, { cast: false });
  buildInstanced(inst.facadeGlass, unitBox, M.glassFacade, group, { order: 2 });
  buildInstanced(inst.facadeMullions, unitBox, M.steelDark, group, { cast: false });
  buildInstanced(inst.concCols, new THREE.CylinderGeometry(0.36, 0.36, 1, 12), M.concrete, group, {});
  buildInstanced(inst.ceilLights, unitBox, M.ledStrip, group, { cast: false, recv: false });
  buildInstanced(inst.fencePosts, unitBox, M.steel, group, { cast: false });
  buildInstanced(inst.stairSteps, unitBox, M.tread, group, {});
  buildInstanced(inst.stairNosings, unitBox, M.yellowPaint, group, { cast: false });
  buildInstanced(inst.coping, unitBox, M.coping, group, { cast: false });
  buildInstanced(inst.doorMarks, unitBox, M.yellowPaint, group, { cast: false, recv: false });
  buildInstanced(inst.labelBacks, unitBox, M.darkMetal, group, { cast: false });
  buildInstanced(inst.helpFrames, unitBox, M.yellowPaint, group, { cast: false });
  buildInstanced(inst.fireBacks, unitBox, M.fireRed, group, { cast: false });
  buildInstanced(inst.extBodies, unitCyl, M.fireRed, group, { cast: false });
  buildInstanced(inst.extTops, unitCyl, M.darkMetal, group, { cast: false });
  buildInstanced(inst.colCollars, unitBox, M.steelDark, group, { cast: false });
  const edgeSegMesh = buildInstanced(inst.edgeSegs, unitBox, M.edgeSteel, roofGroup, { cast: true });
  buildInstanced(inst.skylightBars, unitBox, M.edgeSteel, roofDetail, { cast: false });
  buildInstanced(inst.downpipes, unitCyl, M.gutter, roofDetail, { cast: false });
  buildInstanced(inst.ledChannels, unitBox, M.steelDark, detailGroup, { cast: false });
  buildInstanced(inst.ledStrips, unitBox, M.ledStrip, detailGroup, { cast: false, recv: false });
  buildInstanced(inst.pendLights, unitBox, M.ledWarm, detailGroup, { cast: false, recv: false });
  buildInstanced(inst.pendRods, unitCyl, M.steelDark, detailGroup, { cast: false });
  buildInstanced(inst.archLights, unitBox, M.signalGreen, detailGroup, { cast: false, recv: false });

  // ---- PSD door/car labels: ONE InstancedMesh sampling the atlas texture -----
  // Per-instance UV offset attribute selects the car's/door's atlas cell.
  let doorLabelMesh = null;
  if (labelDefs.length) {
    const labelGeo = new THREE.PlaneGeometry(1.18, 0.3);
    const offsets = new Float32Array(labelDefs.length * 2);
    const labelMat = new THREE.MeshBasicMaterial({ map: doorLabelAtlasTex });
    labelMat.onBeforeCompile = (shader) => {
      shader.vertexShader = "attribute vec2 aCell;\n" + shader.vertexShader.replace(
        "#include <uv_vertex>",
        "#include <uv_vertex>\n\tvMapUv = aCell + vMapUv * vec2(0.25, 0.125);");
    };
    doorLabelMesh = new THREE.InstancedMesh(labelGeo, labelMat, labelDefs.length);
    labelDefs.forEach((L, i) => {
      offsets[i * 2] = L.cell[0] * 0.25;
      offsets[i * 2 + 1] = 1 - (L.cell[1] + 1) * 0.125; // flipY: row 0 is car 1 at top
      const ry = L.side > 0 ? 0 : Math.PI;
      _e.set(0, ry, 0); _q.setFromEuler(_e);
      _v.set(L.doorX, PSD_TOP - 0.16, L.side * PSD_Z + L.side * 0.085);
      _sv.set(1, 1, 1);
      _m4.compose(_v, _q, _sv);
      doorLabelMesh.setMatrixAt(i, _m4);
    });
    labelGeo.setAttribute("aCell", new THREE.InstancedBufferAttribute(offsets, 2));
    doorLabelMesh.instanceMatrix.needsUpdate = true;
    doorLabelMesh.castShadow = false; doorLabelMesh.receiveShadow = false;
    group.add(doorLabelMesh);
  }

  // ---- Station lights (night/golden only; hidden by day so the day shader
  //      stays cheap on low-end GPUs and toggling recompiles just once) -----
  const stationLights = [];
  function addStationLight(color, intensity, dist, x, y, z) {
    const l = new THREE.PointLight(color, 0, dist, 1.8);
    l.position.set(x, y, z); l.visible = false;
    l.userData.night = intensity; l.userData.golden = intensity * 0.38;
    group.add(l); stationLights.push(l); return l;
  }
  addStationLight(0xffe2b0, 110, 60, 0, 5.4, 7.5);
  addStationLight(0xffe2b0, 110, 60, 0, 5.4, -7.5);
  addStationLight(0xdcecf5, 85, 55, 0, 5.8, 0);
  addStationLight(0xffd9a0, 70, 75, 0, -2.1, 0);
  const shrubMesh = buildInstanced(inst.planters,
    new THREE.IcosahedronGeometry(0.62, 1), M.foliage, group, { cast: false });
  if (shrubMesh) shrubMesh.scale.y = 1;

  // ---- PSD sliding leaves (dynamic instanced meshes) -------------------------
  const leafGlassGeo = new THREE.BoxGeometry(0.72, 1.95, 0.045);
  const leafStileGeo = new THREE.BoxGeometry(0.1, 1.95, 0.09);
  const slidingGlass = new THREE.InstancedMesh(leafGlassGeo, M.glass, leafDefs.length);
  const slidingStiles = new THREE.InstancedMesh(leafStileGeo, M.steel, leafDefs.length);
  slidingGlass.castShadow = false; slidingGlass.renderOrder = 4;
  slidingStiles.castShadow = false;
  group.add(slidingGlass, slidingStiles);
  const _ident = new THREE.Quaternion(), _one = new THREE.Vector3(1, 1, 1), _pm = new THREE.Matrix4(), _pp = new THREE.Vector3();
  let lampOpen = null;
  function applyPSD(frac) {
    const f = THREE.MathUtils.clamp(frac || 0, 0, 1);
    for (let i = 0; i < leafDefs.length; i++) {
      const L = leafDefs[i];
      const leafX = L.doorX + L.dir * 0.37 + L.dir * 0.68 * f;
      _pp.set(leafX, L.y, L.z);
      _pm.compose(_pp, _ident, _one);
      slidingGlass.setMatrixAt(i, _pm);
      _pp.set(leafX - L.dir * 0.32, L.y, L.z);
      _pm.compose(_pp, _ident, _one);
      slidingStiles.setMatrixAt(i, _pm);
    }
    slidingGlass.instanceMatrix.needsUpdate = true;
    slidingStiles.instanceMatrix.needsUpdate = true;
    const open = f > 0.05;
    if (open !== lampOpen) {
      lampOpen = open;
      if (open) { M.psdLamp.emissive.setHex(0x2fae5e); M.psdLamp.color.setHex(0x14301f); }
      else { M.psdLamp.emissive.setHex(0xb83226); M.psdLamp.color.setHex(0x2a1414); }
    }
  }
  applyPSD(state?.psdOpenFraction || 0);

  // ---- Static batching pass ---------------------------------------------------
  // The builders above emit a mesh per box (legacy pattern: ~1,200 station
  // meshes). Here every STATIC mesh is baked into station-local space and
  // merged by (quality bucket x material params x shadow flags x render
  // order) into a handful of meshes, collapsing most draw calls. Dynamic /
  // animated things stay separate: all InstancedMeshes (PSD leaves, door
  // labels, every instanced batch), the membrane + skylight strips,
  // multi-material PIDs/clocks, and anything sharing a per-frame-mutated
  // material is merged only with same-material meshes (shared material
  // object is kept, so night colour/blink updates still apply to the batch).
  const batchedMeshes = [];
  {
    const matKeyFor = (m) => {
      const mapKey = m.map ? m.map.uuid : "";
      if (m.isMeshBasicMaterial)
        return `B|${mapKey}|${m.color.getHexString()}|${m.transparent ? 1 : 0}|${m.opacity}|${m.side}`;
      let s = `${m.type}|${m.color ? m.color.getHexString() : ""}|${m.roughness}|${m.metalness}|${mapKey}|${m.transparent ? 1 : 0}|${m.opacity}|${m.side}|${m.depthWrite ? 1 : 0}`;
      if (m.emissive) s += `|${m.emissive.getHexString()}|${m.emissiveIntensity}`;
      if (m.isMeshPhysicalMaterial) s += `|sh${m.sheen || 0}`;
      return s;
    };
    scene.updateMatrixWorld(true);
    const invRoot = group.matrixWorld.clone().invert();
    const buckets = new Map();
    group.traverse((obj) => {
      if (!obj.isMesh || obj.isInstancedMesh) return;
      if (obj.name === "PTFE-membrane" || obj.name === "skylight-strip") return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      if (mats.length !== 1 || !mats[0]) return; // multi-material PIDs/clocks stay
      let target = group, bucketName = "core";
      for (let a = obj; a && a !== group; a = a.parent) {
        if (a === detailGroup) { bucketName = "detail"; target = detailGroup; break; }
        if (a === roofDetail) { bucketName = "roofDetail"; target = roofDetail; break; }
      }
      const key = [bucketName, matKeyFor(mats[0]), obj.castShadow ? 1 : 0, obj.receiveShadow ? 1 : 0, obj.renderOrder || 0].join("|");
      let b = buckets.get(key);
      if (!b) {
        b = { entries: [], mat: mats[0], target, cast: obj.castShadow, recv: obj.receiveShadow, order: obj.renderOrder || 0 };
        buckets.set(key, b);
      }
      const g = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
      for (const attr of Object.keys(g.attributes))
        if (attr !== "position" && attr !== "normal" && attr !== "uv") delete g.attributes[attr];
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(invRoot, obj.matrixWorld));
      b.entries.push({ obj, geo: g });
    });
    let removedMeshes = 0;
    for (const b of buckets.values()) {
      if (b.entries.length < 2) { b.entries.forEach((e) => e.geo.dispose()); continue; }
      let mergedGeo = null;
      try { mergedGeo = mergeGeometries(b.entries.map((e) => e.geo), false); } catch (e) { mergedGeo = null; }
      b.entries.forEach((e) => e.geo.dispose());
      if (!mergedGeo) continue; // keep originals untouched on any merge failure
      for (const e of b.entries) { e.obj.parent?.remove(e.obj); e.obj.geometry.dispose(); removedMeshes++; }
      const mesh = new THREE.Mesh(mergedGeo, b.mat);
      mesh.name = "batched-static";
      mesh.castShadow = b.cast; mesh.receiveShadow = b.recv; mesh.renderOrder = b.order;
      const triCount = mergedGeo.index ? mergedGeo.index.count / 3 : mergedGeo.attributes.position.count / 3;
      mesh.userData.castHigh = b.cast;
      mesh.userData.bigCaster = triCount > 12000;
      b.target.add(mesh);
      batchedMeshes.push(mesh);
    }
    group.userData.batchStats = { buckets: buckets.size, mergedMeshes: batchedMeshes.length, removedMeshes };
  }

  // ---- Quality ----------------------------------------------------------------
  // high: everything + full casters. medium: merged cable detail stays (it is
  // one draw call each) but the big instanced edge/louver casters drop out and
  // anisotropy halves. low: no shadow casters from the station at all, small
  // props (detailGroup + roof cables/bars/downpipes/beacons) culled entirely.
  // Key features — PSDs, labels, signage, tactile, membrane, skylights — stay.
  const membrane = roofGroup.userData.membrane;
  const topSteelMesh = roofGroup.userData.topSteel;
  function setQuality(level) {
    const q = QUALITY[level] || QUALITY.high;
    const low = level === "low", medium = level === "medium";
    detailGroup.visible = !low;
    roofDetail.visible = !low;
    if (membrane) membrane.castShadow = !low;
    if (topSteelMesh) topSteelMesh.castShadow = level === "high";
    if (edgeSegMesh) edgeSegMesh.castShadow = level === "high";
    if (louverMesh) louverMesh.castShadow = level === "high";
    // Batched static meshes: high = authored flags, medium = only small
    // casters (big merged casters off), low = none (shadows off globally too).
    for (const m of batchedMeshes)
      m.castShadow = level === "high" ? m.userData.castHigh : medium ? (m.userData.castHigh && !m.userData.bigCaster) : false;
    const aniso = low ? 1 : medium ? 4 : Math.min(8, q.anisotropy || 8);
    for (const t of textures) { t.anisotropy = aniso; t.needsUpdate = true; }
  }
  setQuality(state?.quality || "high");

  // ---- Time-of-day lighting (no per-frame allocation; state-change only) -----
  let lastTod = null, lastPsdFrac = -1;
  function applyTimeOfDay(st) {
    const tod = st?.timeOfDay || "day";
    if (tod !== lastTod) {
      lastTod = tod;
      const night = tod === "night", golden = tod === "golden";
      // LED strips: warm HDR push at night (feeds bloom), gentle by day.
      M.ledStrip.color.setRGB(night ? 2.0 : golden ? 1.35 : 1.0, night ? 1.7 : golden ? 1.18 : 0.97, night ? 1.25 : golden ? 0.95 : 0.87);
      M.ledWarm.color.setRGB(night ? 1.9 : golden ? 1.3 : 1.0, night ? 1.45 : golden ? 1.05 : 0.85, night ? 0.95 : golden ? 0.72 : 0.63);
      M.skylight.emissiveIntensity = night ? 0.5 : golden ? 0.28 : 0.12;
      for (const l of stationLights) {
        l.visible = night || golden;
        l.intensity = night ? l.userData.night : golden ? l.userData.golden : 0;
      }
      M.beacon.emissiveIntensity = night || golden ? 2.2 : 0.4;
    }
    // Aviation beacon double-blink from sim elapsed (no allocations).
    const el = st?.elapsed || 0;
    const blink = Math.sin(el * 2.4) > 0.55 || (el % 4) < 0.12;
    M.beacon.emissiveIntensity = blink ? 3.2 : 0.12;
  }

  return {
    object3D: group,
    update(_dt, st) {
      const f = st?.psdOpenFraction || 0;
      if (Math.abs(f - lastPsdFrac) > 0.0004) { lastPsdFrac = f; applyPSD(f); }
      applyTimeOfDay(st);
    },
    setQuality,
    dispose() {
      scene.remove(group);
      const seenMat = new Set(), seenTex = new Set();
      group.traverse((child) => {
        if (child.isInstancedMesh) child.dispose?.();
        if (child.isMesh || child.isLine) {
          child.geometry?.dispose?.();
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          for (const m of mats) {
            if (!m || seenMat.has(m)) continue;
            seenMat.add(m);
            for (const k of Object.keys(m)) {
              const v = m[k];
              if (v && v.isTexture && !seenTex.has(v)) { seenTex.add(v); v.dispose(); }
            }
            m.dispose?.();
          }
        }
      });
      for (const t of textures) if (!seenTex.has(t)) t.dispose();
      leafGlassGeo.dispose(); leafStileGeo.dispose(); unitBox.dispose(); unitCyl.dispose();
    },
  };
}
