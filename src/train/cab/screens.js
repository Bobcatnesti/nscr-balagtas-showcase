/**
 * Canvas screens for the EM1000 cab: ETCS-style DMI, analogue speedometer,
 * train-systems TFT, CCTV schematic, GSM-R radio panel, and small labels.
 *
 * Accuracy note: dimensions / system roles (ETCS L2 display, master
 * controller, door controls) follow public EM1000 / Sustina references.
 * Exact screen artwork, page layout and wording are illustrative — no
 * official DMI graphics are reproduced. CCTV panes are schematic drawings,
 * not camera feeds.
 */
import * as THREE from "three";

const FONT = `"Segoe UI", Arial, sans-serif`;
const ORANGE = "#e2522e";

function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, weight = 700, align = "left") {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(str, x, y);
  ctx.textAlign = "left";
}

function truncate(ctx, str, maxW) {
  const s = String(str ?? "");
  if (ctx.measureText(s).width <= maxW) return s;
  let out = s;
  while (out.length > 1 && ctx.measureText(out + "…").width > maxW) out = out.slice(0, -1);
  return out + "…";
}

function formatDistance(m) {
  const v = Math.abs(Number.isFinite(m) ? m : 0);
  if (v < 1000) return `${Math.round(v)} m`;
  return `${(v / 1000).toFixed(2)} km`;
}

export function nextStationInfo(state) {
  const remaining = (state?.stationDistance ?? 400) - (state?.distance ?? 0);
  if (remaining > 2) return { name: "BALAGTAS", code: "RL09", dist: remaining, label: "NEXT STOP", progress: 1 - Math.min(remaining, 800) / 800 };
  if (remaining >= -2) return { name: "BALAGTAS", code: "RL09", dist: 0, label: "AT PLATFORM", progress: 1 };
  return { name: "MALOLOS →", code: "", dist: null, label: "NEXT STATION", progress: 0 };
}

function doorLabel(state) {
  const f = state?.doorOpenFraction ?? 0;
  if (state?.doors === "opening") return { t: "DOORS OPENING", c: "#ffc857" };
  if (state?.doors === "closing") return { t: "DOORS CLOSING", c: "#ffc857" };
  if (state?.doors === "open" || f > 0.85) return { t: "DOORS OPEN", c: "#54d98c" };
  return { t: "DOORS CLOSED", c: "#8fa3b5" };
}

function modeLabel(state) {
  const m = String(state?.mode || "demo").toUpperCase();
  return m === "ATO" ? "ATO" : m === "MANUAL" ? "MANUAL" : "DEMO";
}

function signalColor(state) {
  const s = state?.signal || "green";
  return s === "red" ? "#ff5c5c" : s === "yellow" ? "#ffc857" : "#54d98c";
}

/** Create a canvas + texture pair kept for later redraws. */
export function createDynamicScreen(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { canvas, ctx, texture, width, height };
}

function finish(screen) {
  screen.texture.needsUpdate = true;
}

/* ------------------------------------------------------------------ DMI */

export function drawEtcsDmi(screen, state, speedKmh) {
  const { ctx, width: W, height: H } = screen;
  const speed = Math.max(0, speedKmh || 0);
  const limit = Math.max(10, state?.speedLimitKmh || 120);
  const over = speed > limit + 0.5;
  const next = nextStationInfo(state);
  const doors = doorLabel(state);

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "#0c1a28");
  grad.addColorStop(1, "#08121c");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Header
  ctx.fillStyle = "#122b40";
  ctx.fillRect(0, 0, W, 46);
  ctx.fillStyle = ORANGE;
  ctx.fillRect(0, 46, W, 4);
  text(ctx, "ETCS  L2", 18, 32, 25, "#ffffff", 800);
  text(ctx, modeLabel(state), W / 2, 32, 22, "#9fd8ff", 700, "center");
  const sc = signalColor(state);
  ctx.beginPath();
  ctx.arc(W - 118, 23, 10, 0, Math.PI * 2);
  ctx.fillStyle = sc;
  ctx.fill();
  text(ctx, String(state?.signal || "green").toUpperCase(), W - 100, 32, 19, "#dbe7f2", 700);

  // Big speed
  text(ctx, "SPEED", 22, 84, 16, "#7e93a8", 700);
  ctx.font = `800 96px ${FONT}`;
  ctx.fillStyle = over ? "#ffc857" : "#ffffff";
  ctx.textAlign = "left";
  ctx.fillText(String(Math.round(speed)).padStart(3, "0"), 18, 178);
  text(ctx, "km/h", 212, 178, 24, "#7e93a8", 600);

  // Permitted box
  rr(ctx, 292, 70, 196, 82, 8);
  ctx.fillStyle = over ? "#4a3410" : "#10233a";
  ctx.fill();
  ctx.strokeStyle = over ? "#ffc857" : "#2d4a66";
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, "PERMITTED", 310, 94, 15, "#7e93a8", 700);
  text(ctx, `${Math.round(limit)}`, 310, 140, 44, "#ffffff", 800);
  text(ctx, "km/h", 402, 140, 18, "#7e93a8", 600);

  // Speed bar toward permitted
  const barX = 24, barY = 196, barW = 464, barH = 16;
  rr(ctx, barX, barY, barW, barH, 8);
  ctx.fillStyle = "#16293d";
  ctx.fill();
  const frac = Math.min(speed / limit, 1);
  if (frac > 0.005) {
    rr(ctx, barX, barY, Math.max(14, barW * frac), barH, 8);
    ctx.fillStyle = over ? "#ff5c5c" : "#54d98c";
    ctx.fill();
  }
  // permitted marker at far end (bar is normalised to limit)
  text(ctx, over ? "OVERSPEED" : "SUPERVISED", barX, barY + 38, 15, over ? "#ff8a8a" : "#7e93a8", 700);

  // Next station + braking curve (schematic supervision graph)
  const panelY = 258;
  ctx.strokeStyle = "#22384f";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(18, panelY);
  ctx.lineTo(W - 18, panelY);
  ctx.stroke();
  text(ctx, next.label, 20, panelY + 30, 15, "#7e93a8", 700);
  text(ctx, next.code ? `${next.name}  ${next.code}` : next.name, 20, panelY + 56, 23, "#ffffff", 800);
  text(ctx, next.dist === null ? "dist —" : formatDistance(next.dist), 20, panelY + 78, 19, "#9fd8ff", 700);

  // Braking curve: from current speed down to zero at the stop target.
  const cx0 = 330, cy0 = panelY + 14, cx1 = W - 28, cy1 = panelY + 78;
  ctx.strokeStyle = "#2d4a66";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx0, cy1);
  ctx.lineTo(cx1, cy1);
  ctx.lineTo(cx1, cy0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx0, cy0 + 8);
  ctx.quadraticCurveTo(cx0 + 90, cy1 - 8, cx1 - 4, cy1 - 2);
  ctx.strokeStyle = "#ffc857";
  ctx.lineWidth = 3;
  ctx.stroke();
  // marker along curve (quadratic Bezier point)
  const t = Math.min(1, Math.max(0, next.progress));
  const mx = (1 - t) * (1 - t) * cx0 + 2 * (1 - t) * t * (cx0 + 90) + t * t * (cx1 - 4);
  const my = (1 - t) * (1 - t) * (cy0 + 8) + 2 * (1 - t) * t * (cy1 - 8) + t * t * (cy1 - 2);
  ctx.beginPath();
  ctx.arc(mx, my, 6, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  text(ctx, "TO STOP", cx0, cy0 - 2, 13, "#7e93a8", 700);

  // Status footer
  ctx.fillStyle = "#0d1d2c";
  ctx.fillRect(0, H - 34, W, 34);
  ctx.fillStyle = ORANGE;
  ctx.fillRect(0, H - 34, W, 2);
  const interlock = state?.doorInterlock ? " · INTERLOCK" : "";
  text(ctx, `${doors.t}${interlock}`, 18, H - 11, 17, state?.doorInterlock ? "#ffc857" : doors.c, 800);
  ctx.font = `600 15px ${FONT}`;
  const msg = truncate(ctx, state?.message || "EM1001 ready", 250);
  text(ctx, msg, W - 18, H - 11, 15, "#8fa3b5", 600, "right");
  finish(screen);
}

/* ---------------------------------------------------------- Speedometer */

export function drawSpeedometer(screen, state, speedKmh) {
  const { ctx, width: W, height: H } = screen;
  const cx = W / 2, cy = H / 2;
  const speed = Math.min(124, Math.max(0, speedKmh || 0));
  const limit = Math.max(10, state?.speedLimitKmh || 120);
  ctx.clearRect(0, 0, W, H);

  ctx.beginPath();
  ctx.arc(cx, cy, 118, 0, Math.PI * 2);
  ctx.fillStyle = "#10161d";
  ctx.fill();
  ctx.strokeStyle = "#6b7682";
  ctx.lineWidth = 6;
  ctx.stroke();

  const a0 = Math.PI * 0.75;
  const sweep = Math.PI * 1.5;
  const ang = (v) => a0 + sweep * (v / 120);

  // Red zone arc above 100 km/h
  ctx.beginPath();
  ctx.arc(cx, cy, 102, ang(100), ang(120));
  ctx.strokeStyle = "#e5484d";
  ctx.lineWidth = 7;
  ctx.stroke();

  for (let v = 0; v <= 120; v += 5) {
    const a = ang(v);
    const major = v % 10 === 0;
    const r1 = major ? 84 : 92;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.lineTo(cx + Math.cos(a) * 100, cy + Math.sin(a) * 100);
    ctx.strokeStyle = major ? "#e8eef4" : "#7e8d9b";
    ctx.lineWidth = major ? 3 : 1.5;
    ctx.stroke();
    if (v % 20 === 0) {
      const lx = cx + Math.cos(a) * 68;
      const ly = cy + Math.sin(a) * 68;
      text(ctx, String(v), lx, ly + 7, 20, "#e8eef4", 700, "center");
    }
  }

  // Permitted-speed marker
  const la = ang(Math.min(limit, 120));
  const mx = cx + Math.cos(la) * 112;
  const my = cy + Math.sin(la) * 112;
  ctx.save();
  ctx.translate(mx, my);
  ctx.rotate(la);
  ctx.beginPath();
  ctx.moveTo(0, -7);
  ctx.lineTo(12, 0);
  ctx.lineTo(0, 7);
  ctx.closePath();
  ctx.fillStyle = "#ffc857";
  ctx.fill();
  ctx.restore();

  // Needle
  const na = ang(speed);
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(na) * 18, cy - Math.sin(na) * 18);
  ctx.lineTo(cx + Math.cos(na) * 88, cy + Math.sin(na) * 88);
  ctx.strokeStyle = ORANGE;
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 10, 0, Math.PI * 2);
  ctx.fillStyle = "#2a333d";
  ctx.fill();
  ctx.strokeStyle = "#9aa3ab";
  ctx.lineWidth = 2;
  ctx.stroke();

  text(ctx, "km/h", cx, cy + 52, 17, "#8fa3b5", 600, "center");
  text(ctx, String(Math.round(speed)), cx, cy + 82, 27, "#ffffff", 800, "center");
  finish(screen);
}

/* -------------------------------------------------------- System TFT */

export function drawSystemScreen(screen, state, speedKmh) {
  const { ctx, width: W, height: H } = screen;
  const elapsed = state?.elapsed || 0;
  ctx.fillStyle = "#0b141d";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#122b40";
  ctx.fillRect(0, 0, W, 44);
  ctx.fillStyle = ORANGE;
  ctx.fillRect(0, 44, W, 3);
  text(ctx, "EM1001 · TRAIN SYSTEMS", 16, 30, 21, "#ffffff", 800);
  text(ctx, modeLabel(state), W - 16, 30, 19, "#9fd8ff", 700, "right");

  const bar = (label, frac, color, y, valueText) => {
    text(ctx, label, 18, y, 16, "#8fa3b5", 700);
    const bx = 150, bw = 240;
    rr(ctx, bx, y - 15, bw, 16, 8);
    ctx.fillStyle = "#16293d";
    ctx.fill();
    const f = Math.min(1, Math.max(0, frac));
    if (f > 0.01) {
      rr(ctx, bx, y - 15, Math.max(16, bw * f), 16, 8);
      ctx.fillStyle = color;
      ctx.fill();
    }
    text(ctx, valueText, bx + bw + 14, y, 17, "#e8eef4", 700);
  };

  bar("TRACTION", state?.throttle || 0, "#54d98c", 86, `${Math.round((state?.throttle || 0) * 100)} %`);
  bar("BRAKE", state?.brake || 0, "#ff8a5c", 122, `${Math.round((state?.brake || 0) * 100)} %`);
  bar("DOORS", state?.doorOpenFraction || 0, "#54b6d9", 158, doorLabel(state).t.replace("DOORS ", ""));

  const volts = Math.round(1500 + 16 * Math.sin(elapsed * 0.7) + 9 * Math.sin(elapsed * 2.3));
  text(ctx, "LINE VOLTAGE", 18, 200, 16, "#8fa3b5", 700);
  text(ctx, `${volts} V DC`, 150, 200, 22, "#ffffff", 800);
  text(ctx, "PANTOGRAPH UP", 330, 200, 16, "#54d98c", 700);

  // Door leaf indicators (schematic, selected side)
  text(ctx, "PLATFORM DOORS", 18, 240, 16, "#8fa3b5", 700);
  const f = state?.doorOpenFraction || 0;
  for (let i = 0; i < 4; i++) {
    const x = 18 + i * 52;
    rr(ctx, x, 254, 40, 44, 4);
    ctx.fillStyle = "#16293d";
    ctx.fill();
    ctx.strokeStyle = "#33506e";
    ctx.lineWidth = 2;
    ctx.stroke();
    const gap = f * 15;
    ctx.fillStyle = "#54b6d9";
    ctx.fillRect(x + 3, 258, Math.max(2, 17 - gap), 36);
    ctx.fillRect(x + 20 + gap, 258, Math.max(2, 17 - gap), 36);
  }
  text(ctx, `PSD ${Math.round((state?.psdOpenFraction || 0) * 100)} %`, 246, 284, 18, "#9fd8ff", 700);

  // Status lamps row
  const lamps = [
    ["INTERLOCK", !!state?.doorInterlock, "#ffc857"],
    ["HEADLIGHTS", !!state?.headlights, "#54d98c"],
    ["AT PLATFORM", !!state?.atPlatform, "#54b6d9"],
  ];
  lamps.forEach(([label, on, color], i) => {
    const x = 18 + i * 162;
    rr(ctx, x, 312, 148, 30, 6);
    ctx.fillStyle = on ? "#1d2c1c" : "#101a24";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + 16, 327, 7, 0, Math.PI * 2);
    ctx.fillStyle = on ? color : "#3a4a5a";
    ctx.fill();
    text(ctx, label, x + 30, 333, 14, on ? "#e8eef4" : "#71849470", 700);
  });

  ctx.font = `600 15px ${FONT}`;
  text(ctx, truncate(ctx, state?.message || "", W - 36), 18, H - 12, 15, "#8fa3b5", 600);
  finish(screen);
}

/* ---------------------------------------------------------------- CCTV */

export function drawCctvScreen(screen, state) {
  const { ctx, width: W, height: H } = screen;
  const elapsed = state?.elapsed || 0;
  const night = state?.timeOfDay === "night";
  ctx.fillStyle = "#04070a";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#101820";
  ctx.fillRect(0, 0, W, 36);
  text(ctx, "CCTV · EM1001", 12, 25, 19, "#dbe7f2", 800);
  if (elapsed % 1.4 < 0.9) {
    ctx.beginPath();
    ctx.arc(W - 108, 18, 6, 0, Math.PI * 2);
    ctx.fillStyle = "#ff4444";
    ctx.fill();
  }
  text(ctx, "REC", W - 96, 25, 17, "#ff8888", 800);
  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(Math.floor(elapsed % 60)).padStart(2, "0");
  text(ctx, `${mm}:${ss}`, W - 12, 25, 17, "#9fd8ff", 700, "right");

  const paneW = (W - 24) / 2;
  const paneH = (H - 52) / 2;
  const labels = ["CAM 1 · FRONT", "CAM 2 · PLATFORM", "CAM 3 · SALOON", "CAM 4 · REAR"];
  const tint = night ? "#0d1a12" : "#16222c";
  const line = night ? "#3f6b4a" : "#6d87a0";

  labels.forEach((label, i) => {
    const x = 8 + (i % 2) * (paneW + 8);
    const y = 44 + Math.floor(i / 2) * (paneH + 8);
    ctx.fillStyle = tint;
    ctx.fillRect(x, y, paneW, paneH);
    ctx.strokeStyle = "#2a3944";
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, paneW, paneH);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, paneW, paneH);
    ctx.clip();
    ctx.strokeStyle = line;
    ctx.lineWidth = 2;
    if (i === 0 || i === 3) {
      // track converging
      ctx.beginPath();
      ctx.moveTo(x + paneW * 0.38, y + paneH);
      ctx.lineTo(x + paneW * 0.48, y + paneH * 0.35);
      ctx.moveTo(x + paneW * 0.62, y + paneH);
      ctx.lineTo(x + paneW * 0.52, y + paneH * 0.35);
      ctx.moveTo(x + 8, y + paneH * 0.5);
      ctx.lineTo(x + paneW - 8, y + paneH * 0.5);
      ctx.stroke();
    } else if (i === 1) {
      for (let d = 0; d < 4; d++) {
        ctx.strokeRect(x + 16 + d * (paneW / 4), y + paneH * 0.3, paneW / 4 - 14, paneH * 0.55);
      }
      ctx.beginPath();
      ctx.moveTo(x + 8, y + paneH * 0.9);
      ctx.lineTo(x + paneW - 8, y + paneH * 0.9);
      ctx.stroke();
    } else {
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 4; c++) {
          ctx.strokeRect(x + 18 + c * (paneW / 4), y + 18 + r * (paneH / 2), paneW / 4 - 20, paneH / 2 - 26);
        }
      }
    }
    ctx.restore();
    ctx.fillStyle = "rgba(4,10,14,0.72)";
    ctx.fillRect(x + 6, y + paneH - 24, 150, 18);
    text(ctx, label, x + 12, y + paneH - 10, 14, "#cfe3f2", 700);
  });
  finish(screen);
}

/* ---------------------------------------------------------------- Radio */

export function drawRadioScreen(screen, state) {
  const { ctx, width: W, height: H } = screen;
  const elapsed = state?.elapsed || 0;
  ctx.fillStyle = "#0b141d";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = ORANGE;
  ctx.fillRect(0, 0, W, 4);
  text(ctx, "GSM-R", 16, 38, 27, "#ffffff", 800);
  text(ctx, "CAB RADIO", 16, 64, 16, "#7e93a8", 700);
  text(ctx, "EM1001", W - 16, 38, 22, "#9fd8ff", 800, "right");

  // signal bars drifting slowly (schematic)
  const bars = 3 + Math.round(1 + Math.sin(elapsed * 0.23) * 0.5 + Math.sin(elapsed * 0.07) * 0.5);
  for (let i = 0; i < 5; i++) {
    const h = 10 + i * 7;
    ctx.fillStyle = i < bars ? "#54d98c" : "#24384c";
    ctx.fillRect(W - 96 + i * 16, 96 - h, 10, h);
  }

  rr(ctx, 16, 84, 150, 44, 8);
  ctx.fillStyle = "#10233a";
  ctx.fill();
  ctx.strokeStyle = "#2d4a66";
  ctx.stroke();
  text(ctx, "READY", 28, 113, 23, "#54d98c", 800);

  text(ctx, "CALL", 16, 162, 15, "#7e93a8", 700);
  text(ctx, "IDLE", 90, 162, 20, "#e8eef4", 700);
  text(ctx, "VOLUME", 16, 194, 15, "#7e93a8", 700);
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i < 4 ? "#e8eef4" : "#24384c";
    rr(ctx, 90 + i * 22, 180, 16, 12, 3);
    ctx.fill();
  }
  finish(screen);
}

/* --------------------------------------------------------------- Labels */

export function makeLabelTexture(
  label,
  { width = 256, height = 64, bg = "#20262d", fg = "#e8eef4", fontSize = 30, sub = null, align = "center" } = {}
) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "rgba(255,255,255,0.25)";
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, width - 4, height - 4);
  const x = align === "center" ? width / 2 : 16;
  if (sub) {
    text(ctx, label, x, height / 2 - 2, fontSize, fg, 800, align);
    text(ctx, sub, x, height / 2 + fontSize * 0.72, Math.round(fontSize * 0.52), "#9fb2c4", 600, align);
  } else {
    text(ctx, label, x, height / 2 + fontSize * 0.36, fontSize, fg, 800, align);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function makeCrossTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#eef1f3";
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = "#c62828";
  ctx.fillRect(52, 22, 24, 84);
  ctx.fillRect(22, 52, 84, 24);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Schematic timetable / working sheet — lines only, no official times. */
export function makePaperTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 340;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#e9e7df";
  ctx.fillRect(0, 0, 256, 340);
  ctx.fillStyle = ORANGE;
  ctx.fillRect(0, 0, 256, 44);
  text(ctx, "EM1001", 14, 30, 22, "#ffffff", 800);
  text(ctx, "RL09", 242, 30, 20, "#ffffff", 800, "right");
  for (let i = 0; i < 11; i++) {
    const y = 66 + i * 24;
    ctx.fillStyle = i % 2 ? "#d8d4c8" : "#efede6";
    ctx.fillRect(12, y - 13, 232, 18);
    const wLen = 120 + 80 * Math.abs(Math.sin(i * 2.7));
    ctx.fillStyle = "#8a8f94";
    ctx.fillRect(18, y - 4, wLen, 5);
    ctx.fillRect(196, y - 4, 38, 5);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/* --------------------------------------------------- procedural surfaces */

/** Deterministic small RNG so procedural textures are stable between loads. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Mostly-transparent windscreen grime/reflection overlay (512×256, cheap):
 * darkened edges, corner grime, fine specks, faint diagonal sky-reflection
 * bands, hairline scratches and a subtle swept-arc cleaner than the dirt.
 * Drawn once; never uploaded again. Opacity is animated by the cab in rain.
 */
export function makeWindscreenTexture() {
  const W = 512, H = 256;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  const rand = rng(20261211);

  // Soft diagonal reflection bands (very faint, sky pompeii on glass).
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-0.32);
  const band = (x, w, alpha) => {
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, "rgba(210,230,240,0)");
    g.addColorStop(0.5, `rgba(215,235,245,${alpha})`);
    g.addColorStop(1, "rgba(210,230,240,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x, -H, w, H * 2);
  };
  band(-160, 90, 0.09);
  band(30, 46, 0.06);
  band(190, 130, 0.05);
  ctx.restore();

  // Swept arcs: slightly cleaner wipe path against the general grime.
  ctx.save();
  ctx.globalCompositeOperation = "source-over";
  for (const cx of [W * 0.32, W * 0.68]) {
    ctx.beginPath();
    ctx.arc(cx, H * 1.02, H * 0.78, Math.PI * 1.18, Math.PI * 1.82);
    ctx.strokeStyle = "rgba(220,238,246,0.055)";
    ctx.lineWidth = 30;
    ctx.stroke();
  }
  ctx.restore();

  // Edge vignette (rubber-seat shadow + road grime collecting at borders).
  const edge = (x0, y0, x1, y1) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, "rgba(16,22,26,0.42)");
    g.addColorStop(1, "rgba(16,22,26,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  };
  edge(0, 0, 0, 44); edge(0, H, 0, H - 52);
  edge(0, 0, 48, 0); edge(W, 0, W - 48, 0);
  // Corner blotches.
  for (const [cx, cy] of [[0, 0], [W, 0], [0, H], [W, H]]) {
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 120);
    g.addColorStop(0, "rgba(22,26,24,0.30)");
    g.addColorStop(1, "rgba(22,26,24,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // Specks, drip streaks and crusty droplets (heavier toward the bottom).
  for (let i = 0; i < 950; i++) {
    const x = rand() * W;
    const y = H * Math.pow(rand(), 0.72);
    const r = rand() < 0.08 ? 2.2 : 1.1;
    ctx.fillStyle = rand() < 0.55 ? `rgba(205,220,228,${0.04 + rand() * 0.09})` : `rgba(24,30,30,${0.04 + rand() * 0.08})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  for (let i = 0; i < 46; i++) {
    const x = rand() * W, y0 = H * (0.35 + rand() * 0.45), len = 14 + rand() * 46;
    ctx.strokeStyle = `rgba(200,222,234,${0.05 + rand() * 0.07})`;
    ctx.lineWidth = 1 + rand() * 1.4;
    ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x + (rand() - 0.5) * 4, y0 + len); ctx.stroke();
  }
  // Hairline scratches clustered near edges.
  for (let i = 0; i < 26; i++) {
    const nearX = rand() < 0.5;
    const x = nearX ? (rand() < 0.5 ? rand() * 60 : W - rand() * 60) : rand() * W;
    const y = nearX ? rand() * H : (rand() < 0.5 ? rand() * 40 : H - rand() * 40);
    const a = rand() * Math.PI, len = 10 + rand() * 42;
    ctx.strokeStyle = `rgba(225,240,248,${0.10 + rand() * 0.12})`;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/**
 * Subtle scuffed-surface map (256²) for desk/floor/wall trim: warm base,
 * fine speckle, faint stains and a few light scratches. Repeated by the
 * caller; drawn once and shared via the material.
 */
export function makeSurfaceTexture(base = "#232527", accent = "rgba(210,205,190,1)") {
  const S = 256;
  const canvas = document.createElement("canvas");
  canvas.width = S; canvas.height = S;
  const ctx = canvas.getContext("2d");
  const rand = rng(987654);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 2400; i++) {
    const v = rand();
    ctx.fillStyle = v < 0.5 ? `rgba(0,0,0,${0.03 + rand() * 0.07})` : accent.replace("1)", `${0.02 + rand() * 0.05})`);
    ctx.fillRect(rand() * S, rand() * S, 1 + rand() * 1.6, 1 + rand() * 1.6);
  }
  for (let i = 0; i < 12; i++) {
    const x = rand() * S, y = rand() * S, r = 22 + rand() * 46;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, `rgba(0,0,0,${0.05 + rand() * 0.05})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.lineWidth = 1;
  for (let i = 0; i < 16; i++) {
    const x = rand() * S, y = rand() * S, a = rand() * Math.PI, len = 12 + rand() * 52;
    ctx.strokeStyle = `rgba(225,228,230,${0.05 + rand() * 0.08})`;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/** HVAC louvre face (256×128): dark slots with a warm highlight lip. */
export function makeVentTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256; canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#3a3f45";
  ctx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 5; i++) {
    const y = 14 + i * 23;
    ctx.fillStyle = "#101417";
    ctx.fillRect(14, y, 228, 11);
    ctx.fillStyle = "rgba(214,220,226,0.35)";
    ctx.fillRect(14, y + 11, 228, 2);
  }
  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 252, 124);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Generic cab notice sheet — heading and ruled lines only. */
export function makeNoticeTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ddd8c8";
  ctx.fillRect(0, 0, 256, 192);
  ctx.fillStyle = "#39414a";
  ctx.fillRect(0, 0, 256, 34);
  text(ctx, "CAB NOTICE", 128, 24, 18, "#ffffff", 800, "center");
  ctx.fillStyle = "#9a9584";
  for (let i = 0; i < 6; i++) ctx.fillRect(16, 52 + i * 22, 224 - (i % 3) * 34, 6);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
