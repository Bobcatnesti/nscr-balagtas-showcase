import * as THREE from "three";
import { COLORS, TRAIN } from "../../core/config.js";

/**
 * Procedural CanvasTexture artwork for the EM1000 exterior.
 *
 * Livery colour is sampled from COLORS in src/core/config.js
 * (livery #e2522e vermilion red-orange, dark #b83a20) — the values the
 * lead fixed from reference photography. The eagle is a deliberately
 * simplified geometric wing/head motif: the exact official artwork is
 * not verified, so this is recorded here as illustrative (Tier B).
 */

const DOOR_OFFSETS = [-6.45, -2.15, 2.15, 6.45];

function css(hex) {
  return `#${hex.toString(16).padStart(6, "0")}`;
}

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Top edge (world Y) of the red-orange swoosh band at car-local X. */
export function liveryBandTopAt(x) {
  const a = Math.abs(x);
  let top = 1.86 + 0.42 * smoothstep(3.5, 8.0, a);
  top -= 0.30 * smoothstep(8.0, 9.75, a); // taper to a wing tip at the car end
  return top;
}

export function liveryBandBottomAt(x) {
  const a = Math.abs(x);
  return 1.18 + 0.34 * smoothstep(6.5, 9.75, a);
}

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")];
}

function toTexture(canvas) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Simplified geometric eagle: fanned wing feathers either side of a
 * hooked-head / body diamond. Drawn in local canvas pixels around (cx,cy).
 */
export function drawEagle(ctx, cx, cy, w, h, main = "#f7f2e9", accent = "#26303a") {
  ctx.save();
  ctx.fillStyle = main;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const dy = i * 0.20 * h;
      ctx.beginPath();
      ctx.moveTo(cx + s * 0.09 * w, cy - 0.30 * h + dy);
      ctx.lineTo(cx + s * 0.50 * w, cy - 0.20 * h + dy + i * 0.10 * h);
      ctx.lineTo(cx + s * 0.45 * w, cy + 0.02 * h + dy + i * 0.08 * h);
      ctx.lineTo(cx + s * 0.12 * w, cy - 0.04 * h + dy);
      ctx.closePath();
      ctx.globalAlpha = i === 1 ? 0.82 : 0.97;
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  // Tail feathers.
  ctx.beginPath();
  ctx.moveTo(cx - 0.055 * w, cy + 0.30 * h);
  ctx.lineTo(cx + 0.055 * w, cy + 0.30 * h);
  ctx.lineTo(cx + 0.035 * w, cy + 0.52 * h);
  ctx.lineTo(cx, cy + 0.44 * h);
  ctx.lineTo(cx - 0.035 * w, cy + 0.52 * h);
  ctx.closePath();
  ctx.fill();
  // Body diamond.
  ctx.beginPath();
  ctx.moveTo(cx - 0.095 * w, cy - 0.30 * h);
  ctx.lineTo(cx + 0.095 * w, cy - 0.30 * h);
  ctx.lineTo(cx + 0.05 * w, cy + 0.34 * h);
  ctx.lineTo(cx, cy + 0.48 * h);
  ctx.lineTo(cx - 0.05 * w, cy + 0.34 * h);
  ctx.closePath();
  ctx.fill();
  // Hooked head.
  ctx.beginPath();
  ctx.moveTo(cx - 0.11 * w, cy - 0.30 * h);
  ctx.lineTo(cx + 0.01 * w, cy - 0.48 * h);
  ctx.lineTo(cx + 0.125 * w, cy - 0.33 * h);
  ctx.lineTo(cx + 0.045 * w, cy - 0.16 * h);
  ctx.lineTo(cx - 0.03 * w, cy - 0.25 * h);
  ctx.closePath();
  ctx.fill();
  // Eye.
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(cx + 0.035 * w, cy - 0.365 * h, Math.max(1.6, 0.028 * w), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function bandPath(ctx, X, Y, topFn, lo, hi, yOffTop = 0, yOffBot = 0) {
  ctx.beginPath();
  for (let x = lo; x <= hi + 0.001; x += 0.25) {
    const px = X(x);
    const py = Y(topFn(x) + yOffTop);
    if (x === lo) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  for (let x = hi; x >= lo - 0.001; x -= 0.25) {
    ctx.lineTo(X(x), Y(liveryBandBottomAt(x) + yOffBot));
  }
  ctx.closePath();
}

/**
 * Full-side livery decal (19.5 m x 2.0 m, world Y 1.15..3.15).
 * cabEnd: "none" | "left" | "right" — which canvas end is the cab end.
 * Door apertures are cleared so the flat interior plane shows through
 * when the sliding leaves open.
 */
export const SIDE_SEAM_X = [-9.35, -7.35, -5.65, -4.3, -2.95, 0, 2.95, 4.3, 5.65, 7.35, 9.35];

export function makeSideLiveryTexture({ cabEnd = "none" } = {}) {
  // Capped at 1024 px (low-end texture budget); close-range crispness
  // comes from the geometry seams/rivets in index.js, not this decal.
  const W = 1024;
  const H = 128;
  const [canvas, ctx] = makeCanvas(W, H);
  const X = (x) => ((x + TRAIN.bodyLength / 2) / TRAIN.bodyLength) * W;
  const Y = (y) => ((3.15 - y) / 2.0) * H;
  const pxPerM = W / TRAIN.bodyLength;
  let seed = 1234567;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };

  // Panel seams (dark line + 1 px highlight) at the same stations as the
  // geometry seam strips, plus horizontal bead / sill / cantrail lines.
  for (const x of SIDE_SEAM_X) {
    ctx.strokeStyle = "rgba(32,38,46,0.42)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(X(x), Y(3.04));
    ctx.lineTo(X(x), Y(1.22));
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.20)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(X(x) + 1.4, Y(3.04));
    ctx.lineTo(X(x) + 1.4, Y(1.22));
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(32,38,46,0.30)";
  ctx.lineWidth = 1.4;
  for (const y of [1.30, 2.28, 2.96]) {
    ctx.beginPath();
    ctx.moveTo(X(-9.7), Y(y));
    ctx.lineTo(X(9.7), Y(y));
    ctx.stroke();
  }
  // Rivet dots along seams and the top/bottom rails (skipping doors).
  ctx.fillStyle = "rgba(30,36,44,0.55)";
  const nearDoor = (x) => DOOR_OFFSETS.some((d) => Math.abs(x - d) < 0.78);
  const dot = (x, y) => {
    ctx.beginPath();
    ctx.arc(X(x), Y(y), 1.15, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const x of SIDE_SEAM_X) {
    for (let y = 1.42; y < 2.95; y += 0.32) dot(x + 0.055, y);
  }
  for (let x = -9.55; x < 9.6; x += 0.32) {
    if (nearDoor(x)) continue;
    dot(x, 1.37);
    dot(x, 2.90);
  }
  // Door pocket outlines: the sliding leaf parks over this panel bay.
  ctx.strokeStyle = "rgba(32,38,46,0.38)";
  ctx.lineWidth = 1.6;
  for (const dx of DOOR_OFFSETS) {
    ctx.strokeRect(X(dx - 0.76), Y(3.12), X(dx + 0.76) - X(dx - 0.76), Y(1.06) - Y(3.12));
  }
  // Weather streaks below the window band.
  for (let i = 0; i < 90; i++) {
    const x = -9.6 + rnd() * 19.2;
    if (nearDoor(x)) continue;
    const len = 0.25 + rnd() * 0.7;
    ctx.strokeStyle = `rgba(40,42,40,${0.05 + rnd() * 0.09})`;
    ctx.lineWidth = 1 + rnd() * 1.6;
    ctx.beginPath();
    ctx.moveTo(X(x), Y(2.26));
    ctx.lineTo(X(x) + (rnd() - 0.5) * 2, Y(2.26 - len));
    ctx.stroke();
  }

  // Main vermilion swoosh.
  const grad = ctx.createLinearGradient(0, Y(2.35), 0, Y(1.15));
  grad.addColorStop(0, "#f0743f");
  grad.addColorStop(0.45, css(COLORS.livery));
  grad.addColorStop(1, css(COLORS.liveryDark));
  bandPath(ctx, X, Y, liveryBandTopAt, -9.75, 9.75);
  ctx.fillStyle = grad;
  ctx.fill();

  // Graphite accent stripe floating above the swoosh.
  ctx.beginPath();
  for (let x = -9.75; x <= 9.75; x += 0.25) {
    const px = X(x);
    const py = Y(liveryBandTopAt(x) + 0.20);
    if (x === -9.75) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  for (let x = 9.75; x >= -9.75; x -= 0.25) {
    ctx.lineTo(X(x), Y(liveryBandTopAt(x) + 0.09));
  }
  ctx.closePath();
  ctx.fillStyle = "#232a31";
  ctx.fill();

  // Eagle wing motifs on the band, in each end bay (just inboard of the end).
  const cabSign = cabEnd === "right" ? 1 : cabEnd === "left" ? -1 : 0;
  for (const endSign of [-1, 1]) {
    const isCabEnd = endSign === cabSign;
    const ex = endSign * (isCabEnd ? 7.82 : 7.95);
    const top = liveryBandTopAt(ex);
    const bot = liveryBandBottomAt(ex);
    const cy = Y((top + bot) / 2 + 0.03);
    drawEagle(ctx, X(ex), cy, (isCabEnd ? 1.05 : 1.15) * pxPerM, 0.52 * (H / 2), "#f7f2e9", css(COLORS.liveryDark));
  }

  // Centre-band fleet marks, white on vermilion.
  ctx.fillStyle = "#f8f4ec";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  try { ctx.letterSpacing = "3px"; } catch { /* older canvas */ }
  ctx.font = `700 ${Math.round(0.34 * H / 2)}px Arial, sans-serif`;
  ctx.fillText("PNR", X(-0.78), Y(1.52));
  ctx.font = `700 ${Math.round(0.27 * H / 2)}px Arial, sans-serif`;
  ctx.fillText("EM1001", X(0.62), Y(1.52));
  try { ctx.letterSpacing = "0px"; } catch { /* older canvas */ }

  // DOTr mark on the stainless strip above the centre band.
  ctx.fillStyle = "#39414b";
  ctx.font = `700 ${Math.round(0.17 * H / 2)}px Arial, sans-serif`;
  ctx.fillText("DOTr", X(0), Y(2.17));

  // Cab-car additions at the cab end: Sustina script + set number
  // in the wall bay between the first passenger door and the crew door.
  if (cabSign !== 0) {
    ctx.fillStyle = "#39414b";
    ctx.font = `italic 700 ${Math.round(0.30 * H / 2)}px Georgia, serif`;
    ctx.fillText("Sustina", X(cabSign * 7.82), Y(2.72));
    ctx.font = `600 ${Math.round(0.18 * H / 2)}px Arial, sans-serif`;
    ctx.fillText(TRAIN.setNumber, X(cabSign * 7.82), Y(2.48));
  }

  // Grime along the bottom edge.
  const grime = ctx.createLinearGradient(0, Y(1.45), 0, Y(1.15));
  grime.addColorStop(0, "rgba(30,28,24,0)");
  grime.addColorStop(1, "rgba(30,28,24,0.22)");
  ctx.fillStyle = grime;
  ctx.fillRect(0, Y(1.45), W, Y(1.15) - Y(1.45));

  // Clear the passenger-door apertures (and the crew-door aperture).
  // NOTE: fillStyle must be opaque here — the grime gradient above has
  // alpha ~0 over the band, which would leave the band unerased across
  // open doorways (destination-out erases by source alpha).
  ctx.fillStyle = "#000000";
  ctx.globalCompositeOperation = "destination-out";
  for (const dx of DOOR_OFFSETS) {
    ctx.fillRect(X(dx - 0.66), Y(3.07), X(dx + 0.66) - X(dx - 0.66), Y(1.13) - Y(3.07));
  }
  if (cabSign !== 0) {
    const cx0 = cabSign * 8.50;
    const cx1 = cabSign * 9.40;
    ctx.fillRect(X(Math.min(cx0, cx1)), Y(3.07), Math.abs(X(cx1) - X(cx0)), Y(1.13) - Y(3.07));
  }
  ctx.globalCompositeOperation = "source-over";

  return toTexture(canvas);
}

/** Door-leaf artwork. bandCentreX is the car-local X of the door it belongs to. */
export function makeDoorLeafTexture(bandCentreX) {
  const W = 160;
  const H = 512;
  const [canvas, ctx] = makeCanvas(W, H);
  const X = (lx) => ((lx + 0.325) / 0.65) * W;
  const Y = (y) => ((3.05 - y) / 1.9) * H;

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "#d6dbe1");
  grad.addColorStop(0.55, "#c3c9d1");
  grad.addColorStop(1, "#aab1ba");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Livery segment aligned with liveryBandTopAt/BottomAt at this door.
  const bandTop = (lx) => liveryBandTopAt(bandCentreX + lx);
  const bandBot = (lx) => liveryBandBottomAt(bandCentreX + lx);
  ctx.beginPath();
  for (let lx = -0.325; lx <= 0.325; lx += 0.05) {
    const px = X(lx);
    const py = Y(bandTop(lx));
    if (lx === -0.325) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  for (let lx = 0.325; lx >= -0.325; lx -= 0.05) ctx.lineTo(X(lx), Y(bandBot(lx)));
  ctx.closePath();
  const bgrad = ctx.createLinearGradient(0, Y(2.3), 0, Y(1.15));
  bgrad.addColorStop(0, "#f0743f");
  bgrad.addColorStop(0.5, css(COLORS.livery));
  bgrad.addColorStop(1, css(COLORS.liveryDark));
  ctx.fillStyle = bgrad;
  ctx.fill();

  // Graphite accent stripe segment.
  ctx.beginPath();
  for (let lx = -0.325; lx <= 0.325; lx += 0.05) {
    const px = X(lx);
    const py = Y(bandTop(lx) + 0.20);
    if (lx === -0.325) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  for (let lx = 0.325; lx >= -0.325; lx -= 0.05) ctx.lineTo(X(lx), Y(bandTop(lx) + 0.09));
  ctx.closePath();
  ctx.fillStyle = "#232a31";
  ctx.fill();

  // Window recess (the glass pane instance sits over this).
  ctx.fillStyle = "#0c1219";
  roundRect(ctx, X(-0.26), Y(2.98), X(0.26) - X(-0.26), Y(2.06) - Y(2.98), 18);
  ctx.fill();

  // Rubber seals on both vertical edges.
  ctx.fillStyle = "rgba(24,28,33,0.85)";
  ctx.fillRect(0, 0, 5, H);
  ctx.fillRect(W - 5, 0, 5, H);

  // Panel edge lines inset from both seals, bead line at the sill rail
  // height, rivet columns and a scuffed kick plate along the bottom.
  ctx.strokeStyle = "rgba(32,38,46,0.45)";
  ctx.lineWidth = 2;
  for (const ex of [9, W - 9]) {
    ctx.beginPath();
    ctx.moveTo(ex, 0);
    ctx.lineTo(ex, H);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(32,38,46,0.35)";
  ctx.beginPath();
  ctx.moveTo(0, Y(1.30));
  ctx.lineTo(W, Y(1.30));
  ctx.stroke();
  ctx.fillStyle = "rgba(30,36,44,0.5)";
  for (let py = 14; py < H - 30; py += 26) {
    ctx.beginPath();
    ctx.arc(5, py, 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(W - 5, py, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  const kick = ctx.createLinearGradient(0, Y(1.42), 0, H);
  kick.addColorStop(0, "rgba(28,30,32,0)");
  kick.addColorStop(1, "rgba(28,30,32,0.42)");
  ctx.fillStyle = kick;
  ctx.fillRect(0, Y(1.42), W, H - Y(1.42));

  // Small door instruction label on the band.
  const ly = Y(1.62);
  ctx.fillStyle = "rgba(248,244,236,0.92)";
  ctx.fillRect(X(-0.11), ly - 14, X(0.11) - X(-0.11), 28);
  ctx.fillStyle = "#39414b";
  ctx.fillRect(X(-0.08), ly - 8, X(0.08) - X(-0.08), 4);
  ctx.fillRect(X(-0.08), ly - 1, X(0.05) - X(-0.08), 4);
  ctx.fillRect(X(-0.08), ly + 6, X(0.08) - X(-0.08), 4);

  return toTexture(canvas);
}

/** Crew (cab side) door artwork for Tc cars. */
export function makeCrewDoorTexture() {
  const W = 176;
  const H = 416;
  const [canvas, ctx] = makeCanvas(W, H);
  const X = (lx) => ((lx + 0.43) / 0.86) * W;
  const Y = (y) => ((3.10 - y) / 1.95) * H;

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "#d6dbe1");
  grad.addColorStop(1, "#aeb5be");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Window recess.
  ctx.fillStyle = "#0c1219";
  roundRect(ctx, X(-0.25), Y(3.00), X(0.25) - X(-0.25), Y(2.28) - Y(3.00), 16);
  ctx.fill();

  // Sustina script between window and band.
  ctx.fillStyle = "#39414b";
  ctx.font = "italic 700 21px Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("Sustina", X(0), Y(2.13));

  // Livery segment (band at the car end, tapered).
  ctx.beginPath();
  ctx.moveTo(X(-0.43), Y(2.06));
  ctx.lineTo(X(0.43), Y(2.00));
  ctx.lineTo(X(0.43), Y(1.52));
  ctx.lineTo(X(-0.43), Y(1.55));
  ctx.closePath();
  const bgrad = ctx.createLinearGradient(0, Y(2.06), 0, Y(1.5));
  bgrad.addColorStop(0, "#f0743f");
  bgrad.addColorStop(1, css(COLORS.liveryDark));
  ctx.fillStyle = bgrad;
  ctx.fill();

  // Handle + seals.
  ctx.fillStyle = "#232a31";
  roundRect(ctx, X(0.30), Y(2.02), X(0.38) - X(0.30), Y(1.92) - Y(2.02), 6);
  ctx.fill();
  ctx.fillStyle = "rgba(24,28,33,0.85)";
  ctx.fillRect(0, 0, 6, H);
  ctx.fillRect(W - 6, 0, 6, H);

  return toTexture(canvas);
}

/**
 * Flat shaded vestibule seen through an open doorway: faux-perspective
 * back wall, floor, ceiling light, pole and hanging straps.
 */
export function makeDoorwayTexture() {
  const W = 256;
  const H = 384;
  const [canvas, ctx] = makeCanvas(W, H);

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#4a4136");
  bg.addColorStop(0.5, "#2c2620");
  bg.addColorStop(1, "#171310");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Ceiling.
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(W, 0);
  ctx.lineTo(W * 0.82, H * 0.16);
  ctx.lineTo(W * 0.18, H * 0.16);
  ctx.closePath();
  ctx.fillStyle = "#5d5244";
  ctx.fill();
  // Ceiling light strip.
  ctx.save();
  ctx.shadowColor = "rgba(255,233,187,0.9)";
  ctx.shadowBlur = 22;
  ctx.fillStyle = "#ffe9bb";
  ctx.fillRect(W * 0.38, H * 0.045, W * 0.24, H * 0.035);
  ctx.restore();

  // Back wall.
  const bw = ctx.createLinearGradient(0, H * 0.16, 0, H * 0.74);
  bw.addColorStop(0, "#544a3f");
  bw.addColorStop(1, "#3a332b");
  ctx.fillStyle = bw;
  ctx.fillRect(W * 0.18, H * 0.16, W * 0.64, H * 0.58);
  // Back window (bright, with mullion) — the far-side window light.
  ctx.fillStyle = "rgba(196,212,220,0.75)";
  ctx.fillRect(W * 0.30, H * 0.26, W * 0.40, H * 0.22);
  ctx.fillStyle = "rgba(58,51,43,0.9)";
  ctx.fillRect(W * 0.485, H * 0.26, W * 0.03, H * 0.22);
  // Horizontal grab rail on the back wall.
  ctx.fillStyle = "#9aa1a9";
  ctx.fillRect(W * 0.24, H * 0.56, W * 0.52, 5);

  // Floor (perspective trapezoid).
  const fl = ctx.createLinearGradient(0, H * 0.74, 0, H);
  fl.addColorStop(0, "#5c554c");
  fl.addColorStop(1, "#38332d");
  ctx.beginPath();
  ctx.moveTo(0, H);
  ctx.lineTo(W, H);
  ctx.lineTo(W * 0.82, H * 0.74);
  ctx.lineTo(W * 0.18, H * 0.74);
  ctx.closePath();
  ctx.fillStyle = fl;
  ctx.fill();

  // Vertical stanchion pole.
  const pole = ctx.createLinearGradient(W * 0.60, 0, W * 0.65, 0);
  pole.addColorStop(0, "#6d747c");
  pole.addColorStop(0.5, "#c8ced4");
  pole.addColorStop(1, "#767d85");
  ctx.fillStyle = pole;
  ctx.fillRect(W * 0.615, H * 0.17, W * 0.028, H * 0.57);

  // Hanging straps (silhouettes against the back window).
  ctx.strokeStyle = "rgba(20,17,14,0.85)";
  ctx.lineWidth = 4;
  for (const fx of [0.40, 0.55]) {
    ctx.beginPath();
    ctx.moveTo(W * fx, H * 0.20);
    ctx.lineTo(W * fx, H * 0.30);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(W * fx, H * 0.335, 11, Math.PI, 0);
    ctx.lineTo(W * fx + 11, H * 0.36);
    ctx.lineTo(W * fx - 11, H * 0.36);
    ctx.closePath();
    ctx.fillStyle = "rgba(20,17,14,0.85)";
    ctx.fill();
  }

  // Side-wall shading + vignette.
  const side = ctx.createLinearGradient(0, 0, W, 0);
  side.addColorStop(0, "rgba(0,0,0,0.55)");
  side.addColorStop(0.18, "rgba(0,0,0,0)");
  side.addColorStop(0.82, "rgba(0,0,0,0)");
  side.addColorStop(1, "rgba(0,0,0,0.55)");
  ctx.fillStyle = side;
  ctx.fillRect(0, 0, W, H);

  return toTexture(canvas);
}

export function makeLedTexture(text = "MALOLOS") {
  const W = 256;
  const H = 48;
  const [canvas, ctx] = makeCanvas(W, H);
  ctx.fillStyle = "#0a0a0b";
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "#2a2d31";
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, W - 4, H - 4);
  ctx.save();
  ctx.shadowColor = "rgba(255,179,34,0.85)";
  ctx.shadowBlur = 14;
  ctx.fillStyle = "#ffb322";
  ctx.font = "700 28px 'Courier New', monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, W / 2, H / 2 + 2);
  ctx.restore();
  // Dot-matrix perforation.
  ctx.fillStyle = "rgba(8,8,8,0.55)";
  for (let y = 6; y < H; y += 7) {
    for (let x = 6; x < W; x += 7) {
      ctx.beginPath();
      ctx.arc(x, y, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return toTexture(canvas);
}

export function makeNumberPlateTexture(text = "EM1001") {
  const W = 256;
  const H = 64;
  const [canvas, ctx] = makeCanvas(W, H);
  ctx.fillStyle = "#151a20";
  roundRect(ctx, 4, 4, W - 8, H - 8, 14);
  ctx.fill();
  ctx.strokeStyle = "#454e59";
  ctx.lineWidth = 4;
  roundRect(ctx, 8, 8, W - 16, H - 16, 10);
  ctx.stroke();
  ctx.fillStyle = "#f2f4f6";
  ctx.font = "700 32px Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, W / 2, H / 2 + 2);
  return toTexture(canvas);
}

export function makeEagleTexture() {
  const W = 256;
  const H = 104;
  const [canvas, ctx] = makeCanvas(W, H);
  drawEagle(ctx, W / 2, H / 2, W * 0.92, H * 0.92, "#f8f3e8", css(COLORS.liveryDark));
  return toTexture(canvas);
}

export function makeSustinaTexture() {
  const W = 256;
  const H = 96;
  const [canvas, ctx] = makeCanvas(W, H);
  ctx.fillStyle = "#2b333c";
  ctx.font = "italic 700 46px Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("Sustina", W / 2, H / 2 - 6);
  ctx.fillStyle = css(COLORS.livery);
  ctx.beginPath();
  ctx.moveTo(W * 0.18, H * 0.78);
  ctx.lineTo(W * 0.82, H * 0.78);
  ctx.lineTo(W * 0.74, H * 0.86);
  ctx.lineTo(W * 0.26, H * 0.86);
  ctx.closePath();
  ctx.fill();
  return toTexture(canvas);
}

/** Wheel outer-face artwork (lightening holes make rotation visible). */
export function makeWheelFaceTexture() {
  const S = 256;
  const [canvas, ctx] = makeCanvas(S, S);
  const grad = ctx.createRadialGradient(S / 2, S / 2, 8, S / 2, S / 2, S / 2);
  grad.addColorStop(0, "#454c54");
  grad.addColorStop(0.72, "#2c3138");
  grad.addColorStop(1, "#171a1e");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = "#6a7178";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S * 0.46, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const hx = S / 2 + Math.cos(a) * S * 0.255;
    const hy = S / 2 + Math.sin(a) * S * 0.255;
    ctx.fillStyle = "#0a0c0e";
    ctx.beginPath();
    ctx.arc(hx, hy, S * 0.105, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#4c535b";
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  ctx.fillStyle = "#3d434a";
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#9aa1a9";
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(S / 2 + Math.cos(a) * S * 0.075, S / 2 + Math.sin(a) * S * 0.075, S * 0.016, 0, Math.PI * 2);
    ctx.fill();
  }
  return toTexture(canvas);
}

/**
 * Side-window glass: dark tinted pane with a faint warm ceiling glow at
 * the top and seat-headrest silhouettes along the bottom, so the cabin
 * reads as occupied space behind the glass instead of a flat slab.
 * UVs of the shared rounded-rect geometry span -0.5..0.5; the material
 * offsets this texture by (0.5, 0.5) with repeat wrapping.
 */
export function makeWindowGlassTexture() {
  const W = 256;
  const H = 128;
  const [canvas, ctx] = makeCanvas(W, H);
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "#2a4156");
  grad.addColorStop(0.45, "#16242f");
  grad.addColorStop(1, "#0a1219");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  // Warm interior ceiling glow spilling across the top of the pane.
  const glow = ctx.createLinearGradient(0, 0, 0, H * 0.34);
  glow.addColorStop(0, "rgba(255,214,150,0.34)");
  glow.addColorStop(1, "rgba(255,214,150,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H * 0.34);
  // Bright far-side window shapes seen through the car.
  ctx.fillStyle = "rgba(178,200,212,0.20)";
  roundRect(ctx, W * 0.10, H * 0.30, W * 0.34, H * 0.26, 6);
  ctx.fill();
  roundRect(ctx, W * 0.56, H * 0.30, W * 0.34, H * 0.26, 6);
  ctx.fill();
  // Seat headrest silhouettes along the bottom.
  ctx.fillStyle = "rgba(4,7,10,0.88)";
  for (let i = 0; i < 4; i++) {
    const x = W * (0.06 + i * 0.24);
    roundRect(ctx, x, H * 0.66, W * 0.17, H * 0.34, 10);
    ctx.fill();
  }
  ctx.fillStyle = "rgba(120,140,155,0.25)";
  for (let i = 0; i < 4; i++) {
    const x = W * (0.06 + i * 0.24);
    ctx.fillRect(x + 3, H * 0.68, W * 0.17 - 6, 2);
  }
  // Diagonal sheen.
  ctx.fillStyle = "rgba(255,255,255,0.055)";
  ctx.beginPath();
  ctx.moveTo(W * 0.18, 0);
  ctx.lineTo(W * 0.42, 0);
  ctx.lineTo(W * 0.14, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();
  return toTexture(canvas);
}

/** Cabin side wall (seen through doorways at an angle): pale upper wall,
 * bright window band, grab rail, route strip and teal lower panel. */
export function makeInteriorWallTexture() {
  const W = 512;
  const H = 256;
  const [canvas, ctx] = makeCanvas(W, H);
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#d8d2c2");
  bg.addColorStop(0.55, "#c7bfa9");
  bg.addColorStop(1, "#8e8871");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  // Window band: two bright panes with frames and a mullion.
  for (const fx of [0.05, 0.52]) {
    const x = W * fx;
    const w = W * 0.42;
    const y = H * 0.07;
    const h = H * 0.34;
    const wg = ctx.createLinearGradient(0, y, 0, y + h);
    wg.addColorStop(0, "#cfe0e8");
    wg.addColorStop(1, "#93aebb");
    ctx.fillStyle = wg;
    roundRect(ctx, x, y, w, h, 8);
    ctx.fill();
    ctx.strokeStyle = "rgba(38,40,38,0.85)";
    ctx.lineWidth = 5;
    roundRect(ctx, x, y, w, h, 8);
    ctx.stroke();
    ctx.fillStyle = "rgba(38,40,38,0.85)";
    ctx.fillRect(x + w / 2 - 3, y + 4, 6, h - 8);
  }
  // Route-map strip under the windows.
  ctx.fillStyle = "#ece7d8";
  ctx.fillRect(W * 0.08, H * 0.50, W * 0.84, H * 0.07);
  ctx.strokeStyle = css(COLORS.livery);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(W * 0.12, H * 0.535);
  ctx.lineTo(W * 0.88, H * 0.535);
  ctx.stroke();
  ctx.fillStyle = "#2b333c";
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.arc(W * (0.12 + i * 0.126), H * 0.535, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Horizontal grab rail with standoffs.
  ctx.fillStyle = "#a8adb3";
  ctx.fillRect(W * 0.06, H * 0.63, W * 0.88, 4);
  ctx.fillStyle = "#6d747c";
  for (const fx of [0.12, 0.5, 0.88]) ctx.fillRect(W * fx - 2, H * 0.60, 4, H * 0.05);
  // Teal lower panel + panel seams.
  const low = ctx.createLinearGradient(0, H * 0.70, 0, H);
  low.addColorStop(0, "#647880");
  low.addColorStop(1, "#46545c");
  ctx.fillStyle = low;
  ctx.fillRect(0, H * 0.70, W, H * 0.30);
  ctx.strokeStyle = "rgba(30,32,30,0.35)";
  ctx.lineWidth = 2;
  for (let x = 0; x <= W; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, H * 0.70);
  ctx.lineTo(W, H * 0.70);
  ctx.stroke();
  return toTexture(canvas);
}

/** Cabin ceiling: panel seams, warm twin light strips and diffuser rows. */
export function makeInteriorCeilingTexture() {
  const W = 512;
  const H = 128;
  const [canvas, ctx] = makeCanvas(W, H);
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#ddd9cf");
  bg.addColorStop(0.5, "#cfccc0");
  bg.addColorStop(1, "#ddd9cf");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(70,68,60,0.40)";
  ctx.lineWidth = 2;
  for (let x = 0; x <= W; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  // Centre cable-duct shadow line.
  ctx.fillStyle = "rgba(90,88,80,0.35)";
  ctx.fillRect(0, H * 0.47, W, 3);
  // Twin warm light strips along the car.
  for (const fy of [0.22, 0.72]) {
    ctx.save();
    ctx.shadowColor = "rgba(255,226,160,0.9)";
    ctx.shadowBlur = 10;
    ctx.fillStyle = "#fff1cb";
    ctx.fillRect(6, H * fy, W - 12, H * 0.09);
    ctx.restore();
    ctx.strokeStyle = "rgba(120,112,92,0.7)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(6, H * fy, W - 12, H * 0.09);
  }
  // Diffuser dot rows between the strips.
  ctx.fillStyle = "rgba(105,102,92,0.55)";
  for (let x = 10; x < W; x += 16) {
    for (const fy of [0.40, 0.60]) {
      ctx.beginPath();
      ctx.arc(x, H * fy, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return toTexture(canvas);
}

/** Speckled vinyl cabin floor (tiled by repeat wrapping). */
export function makeInteriorFloorTexture() {
  const W = 256;
  const H = 256;
  const [canvas, ctx] = makeCanvas(W, H);
  ctx.fillStyle = "#4c4f52";
  ctx.fillRect(0, 0, W, H);
  let seed = 987654;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  for (let i = 0; i < 2600; i++) {
    const v = 58 + Math.floor(rnd() * 46);
    ctx.fillStyle = `rgba(${v},${v + 3},${v + 6},${0.25 + rnd() * 0.5})`;
    ctx.fillRect(rnd() * W, rnd() * H, 1.6, 1.6);
  }
  ctx.strokeStyle = "rgba(22,24,26,0.6)";
  ctx.lineWidth = 2;
  for (let p = 0; p <= W; p += 64) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, H);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(W, p);
    ctx.stroke();
  }
  const tex = toTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 2);
  return tex;
}

/** Vestibule end wall with gangway door, glimpsed down the car. */
export function makeInteriorEndTexture() {
  const W = 256;
  const H = 256;
  const [canvas, ctx] = makeCanvas(W, H);
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#d3ccbd");
  bg.addColorStop(1, "#9a937e");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  // Gangway door outline with porthole window.
  ctx.fillStyle = "#3c4148";
  roundRect(ctx, W * 0.36, H * 0.14, W * 0.28, H * 0.86, 10);
  ctx.fill();
  ctx.fillStyle = "#565e66";
  roundRect(ctx, W * 0.395, H * 0.17, W * 0.21, H * 0.80, 8);
  ctx.fill();
  ctx.fillStyle = "#aebfc9";
  ctx.beginPath();
  ctx.ellipse(W * 0.5, H * 0.34, W * 0.055, H * 0.075, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2b333c";
  ctx.fillRect(W * 0.46, H * 0.58, W * 0.08, H * 0.03);
  // Flanking cab-side windows and a small fleet plate.
  ctx.fillStyle = "rgba(160,182,196,0.9)";
  roundRect(ctx, W * 0.08, H * 0.22, W * 0.18, H * 0.24, 6);
  ctx.fill();
  roundRect(ctx, W * 0.74, H * 0.22, W * 0.18, H * 0.24, 6);
  ctx.fill();
  ctx.fillStyle = "#262c34";
  ctx.fillRect(W * 0.415, H * 0.06, W * 0.17, H * 0.05);
  ctx.strokeStyle = "rgba(40,42,40,0.4)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W * 0.36, 0);
  ctx.lineTo(W * 0.36, H);
  ctx.moveTo(W * 0.64, 0);
  ctx.lineTo(W * 0.64, H);
  ctx.stroke();
  return toTexture(canvas);
}

/** Yellow warning triangle label (doors keep-clear / caution). */
export function makeWarningTexture() {
  const W = 128;
  const H = 128;
  const [canvas, ctx] = makeCanvas(W, H);
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "#f2c230";
  ctx.strokeStyle = "#14181d";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(W * 0.5, H * 0.08);
  ctx.lineTo(W * 0.88, H * 0.62);
  ctx.lineTo(W * 0.12, H * 0.62);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#14181d";
  ctx.fillRect(W * 0.475, H * 0.30, W * 0.05, H * 0.18);
  ctx.beginPath();
  ctx.arc(W * 0.5, H * 0.545, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#14181d";
  ctx.fillRect(W * 0.16, H * 0.74, W * 0.68, 7);
  ctx.fillRect(W * 0.24, H * 0.84, W * 0.52, 6);
  return toTexture(canvas);
}

/** Small per-car fleet number, white on transparent. */
export function makeCarNumberTexture(text) {
  const W = 256;
  const H = 64;
  const [canvas, ctx] = makeCanvas(W, H);
  ctx.clearRect(0, 0, W, H);
  ctx.font = "700 40px Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(20,24,28,0.35)";
  ctx.fillText(text, W / 2 + 1.5, H / 2 + 2.5);
  ctx.fillStyle = "#f8f4ec";
  ctx.fillText(text, W / 2, H / 2);
  return toTexture(canvas);
}

/** Interior door-header sign strip above each doorway. */
export function makeHeaderSignTexture() {
  const W = 256;
  const H = 48;
  const [canvas, ctx] = makeCanvas(W, H);
  ctx.fillStyle = "#22262c";
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(255,255,255,0.25)";
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, W - 4, H - 4);
  ctx.font = "600 19px Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#e8e4d8";
  ctx.fillText("STAY CLEAR OF DOORS", W / 2, H / 2 + 1);
  ctx.fillStyle = "#36d97c";
  ctx.beginPath();
  ctx.arc(18, H / 2, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#e05252";
  ctx.beginPath();
  ctx.arc(W - 18, H / 2, 6, 0, Math.PI * 2);
  ctx.fill();
  return toTexture(canvas);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
