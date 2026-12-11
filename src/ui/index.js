import { CAMERA_MODES, TIMES_OF_DAY, WEATHERS, QUALITY_LEVELS, DRIVE_MODES } from "../core/contracts.js";
import { TRAIN } from "../core/config.js";
import { DISCLAIMER, SOURCES } from "../data/nscr.js";

const CAMERA_LABELS = {
  cab: "Cab",
  platform: "Platform",
  drone: "Drone",
  cinematic: "Cinema",
  orbit: "Orbit"
};

const MODE_LABELS = { demo: "Demo", ato: "ATO", manual: "Manual" };
const TIME_LABELS = { day: "Day", golden: "Golden hour", night: "Night" };
const WEATHER_LABELS = { clear: "Clear", rain: "Rain" };
const END_CENTRE_M = 800 - TRAIN.length / 2;

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function setText(el, value) {
  if (el && el.textContent !== value) el.textContent = value;
}

/**
 * Compact HUD. Layout budget (1280×720 and up):
 *  - slim brand bar top-left, keyboard hint top-right;
 *  - bottom-left: speed / limit / next-station / movement authority + pills;
 *  - bottom-right: one narrow dock (camera, drive+actions, scene selects).
 * Nothing spans the centre of the screen except toasts / pause badge.
 *
 * @param {HTMLElement} root
 * @param {import("../core/contracts.js").SimState} state
 * @param {{ setMode: Function, setCamera: Function, toggleDoors: Function, reset: Function }} sim
 */
export function createUI(root, state, sim) {
  root.innerHTML = `
    <div class="hud" id="hud">
      <div class="hud__top ui-top">
        <div class="brand-lockup ui-brand">
          <div class="brand-lockup__mark">NSCR</div>
          <div class="brand-lockup__text">
            <strong>Balagtas</strong>
            <span>EM1001 · RL09 · Bulacan</span>
          </div>
        </div>
        <div class="chip ui-hint" title="Keyboard controls">W/S drive · Space brake · D doors · C camera · 1–5 views</div>
      </div>

      <div class="ui-paused" id="paused-badge" hidden>Paused · press P to resume</div>

      <div class="hud__bottom ui-bottom">
        <div class="ui-left">
          <div class="speed-card ui-speed" id="speed-card">
            <div class="speed-card__value" id="speed-value">0</div>
            <div class="speed-card__unit">km/h</div>
            <div class="speed-card__meta ui-speed-meta">
              <span>Limit <strong id="speed-limit">120</strong></span>
              <span id="next-station">Balagtas</span>
              <span id="drive-inputs">T 0.00 · B 0.00</span>
            </div>
            <div class="ui-speed-bar" aria-hidden="true"><span id="speed-bar-fill"></span></div>
          </div>
          <div class="status-row ui-status">
            <div class="status-pill" id="status-doors">Doors closed</div>
            <div class="status-pill" id="status-psd">PSD closed</div>
            <div class="status-pill" id="status-signal">Signal green</div>
            <div class="status-pill" id="status-score">Score —</div>
          </div>
          <div class="ui-authority" id="movement-authority">Balagtas stop</div>
        </div>

        <div class="control-dock ui-dock">
          <div class="control-panel ui-panel">
            <div class="ui-row">
              <span class="ui-row-label">Camera</span>
              <div class="segmented ui-segmented" id="camera-group">
                ${CAMERA_MODES.map((m) => `<button type="button" data-camera="${m}" class="${m === state.cameraMode ? "is-active" : ""}">${CAMERA_LABELS[m]}</button>`).join("")}
              </div>
            </div>
            <div class="ui-row">
              <span class="ui-row-label">Drive</span>
              <div class="segmented ui-segmented" id="mode-group">
                ${DRIVE_MODES.map((m) => `<button type="button" data-mode="${m}" class="${m === state.mode ? "is-active" : ""}">${MODE_LABELS[m]}</button>`).join("")}
              </div>
              <div class="ui-actions">
                <button class="icon-button" type="button" data-action="doors" id="btn-doors" title="Toggle doors (D)" aria-label="Toggle doors" aria-pressed="false">◫</button>
                <button class="icon-button" type="button" data-action="horn" title="Horn (H)" aria-label="Horn">◉</button>
                <button class="icon-button" type="button" data-action="reset" title="Reset (R)" aria-label="Reset">↺</button>
                <button class="icon-button" type="button" data-action="photo" id="btn-photo" title="Photo mode (F)" aria-label="Photo mode" aria-pressed="false">▣</button>
                <button class="icon-button" type="button" data-action="pause" id="btn-pause" title="Pause (P)" aria-label="Pause" aria-pressed="false">Ⅱ</button>
                <button class="icon-button" type="button" data-action="help" title="Controls, accuracy and sources" aria-label="Help">?</button>
              </div>
            </div>
          </div>
          <div class="control-panel ui-panel ui-scene-panel">
            <div class="ui-scene-row">
              <label>Time
                <select id="sel-time" aria-label="Time of day">
                  ${TIMES_OF_DAY.map((t) => `<option value="${t}">${TIME_LABELS[t]}</option>`).join("")}
                </select>
              </label>
              <label>Weather
                <select id="sel-weather" aria-label="Weather">
                  ${WEATHERS.map((w) => `<option value="${w}">${WEATHER_LABELS[w]}</option>`).join("")}
                </select>
              </label>
              <label>Quality
                <select id="sel-quality" aria-label="Quality">
                  ${QUALITY_LEVELS.map((q) => `<option value="${q}">${q[0].toUpperCase() + q.slice(1)}</option>`).join("")}
                </select>
              </label>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="modal-backdrop" id="help-modal" hidden>
      <div class="modal ui-modal" role="dialog" aria-modal="true" aria-labelledby="help-title">
        <button class="icon-button modal__close" type="button" data-action="close-help" aria-label="Close">×</button>
        <h2 id="help-title">NSCR · Balagtas Showcase</h2>
        <p>An unofficial fan visualization of the PNR EM1000 (set EM1001) at Balagtas station (RL09), built with plain HTML and Three.js. It is a showcase, not a certified train simulator.</p>

        <h3>Controls</h3>
        <div class="key-grid">
          <div><span>Throttle up (notch)</span><span><kbd>W</kbd> / <kbd>↑</kbd></span></div>
          <div><span>Brake / throttle down</span><span><kbd>S</kbd> / <kbd>↓</kbd></span></div>
          <div><span>Emergency brake</span><kbd>Space</kbd></div>
          <div><span>Doors (aligned &amp; stopped only)</span><kbd>D</kbd></div>
          <div><span>Cycle camera</span><kbd>C</kbd></div>
          <div><span>Cameras 1–5</span><span><kbd>1</kbd> Cab · <kbd>2</kbd> Platform · <kbd>3</kbd> Drone · <kbd>4</kbd> Cinema · <kbd>5</kbd> Orbit</span></div>
          <div><span>Horn</span><kbd>H</kbd></div>
          <div><span>Reset to Malanday end</span><kbd>R</kbd></div>
          <div><span>Pause</span><kbd>P</kbd></div>
          <div><span>Photo mode (hides HUD)</span><kbd>F</kbd></div>
          <div><span>Close this panel</span><kbd>Esc</kbd></div>
          <div><span>Gamepad, if connected</span><span>Left stick / RT throttle · LT/A brake · B doors</span></div>
        </div>

        <h3>How to stop at Balagtas</h3>
        <p>Platform centre is at 400 m. Stop within ±0.5 m to release the doors and PSDs:
        score 100 at dead centre, losing points with distance from centre. Traction is
        inhibited while doors or PSDs are not fully closed. The speed limit drops through
        approach zones (120 → 80 → 45 → 25 km/h) and an ETCS-style overspeed warning
        applies the brake if you exceed it. Manual driving: ease off with S and brake
        early — from 60 km/h at service brake (1.2 m/s²) allow roughly 115 m.
        There is no reverse gear in this showcase; if you overshoot Balagtas, press R to reset.</p>

        <h3>Accuracy note</h3>
        <p>Train dimensions, formation, gauge, 1,500 V DC power assumptions, the 180 m
        station structure and the Balagtas PTFE canopy / louvered-screen design follow
        public references listed below. Exact livery artwork, cab desk layout, final
        interior finishes and surroundings are illustrative where not verifiable.
        Signalling is an ETCS-inspired simplification for the showcase — it is not
        ETCS Level 2 and not a certified ATO system.</p>

        <h3>Sources</h3>
        <ul>
          ${SOURCES.map((s) => `<li><a href="${escapeHtml(s.url)}" target="_blank" rel="noreferrer">${escapeHtml(s.label)}</a></li>`).join("")}
        </ul>
        <p class="ui-disclaimer">${escapeHtml(DISCLAIMER)}</p>
      </div>
    </div>

    <div class="toast" id="toast" aria-live="polite"></div>
  `;

  const $ = (selector) => root.querySelector(selector);
  const speedCard = $("#speed-card");
  const speedValue = $("#speed-value");
  const speedLimit = $("#speed-limit");
  const speedBarFill = $("#speed-bar-fill");
  const nextStation = $("#next-station");
  const driveInputs = $("#drive-inputs");
  const statusDoors = $("#status-doors");
  const statusPsd = $("#status-psd");
  const statusSignal = $("#status-signal");
  const statusScore = $("#status-score");
  const authorityEl = $("#movement-authority");
  const pausedBadge = $("#paused-badge");
  const btnDoors = $("#btn-doors");
  const btnPhoto = $("#btn-photo");
  const btnPause = $("#btn-pause");
  const selTime = $("#sel-time");
  const selWeather = $("#sel-weather");
  const selQuality = $("#sel-quality");
  const helpModal = $("#help-modal");
  const toast = $("#toast");
  const hud = $("#hud");

  const cameraButtons = [...root.querySelectorAll("[data-camera]")];
  const modeButtons = [...root.querySelectorAll("[data-mode]")];

  let toastTimer = null;
  let hornTimer = null;
  let lastMessage = state.message;

  function showToast(message) {
    if (!message) return;
    toast.textContent = message;
    toast.classList.add("is-visible");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 2400);
    toastTimer?.unref?.();
  }

  function syncActive(buttons, dataName, value) {
    for (const button of buttons) {
      const active = button.dataset[dataName] === value;
      if (button.classList.contains("is-active") !== active) button.classList.toggle("is-active", active);
    }
  }

  function setPill(el, text, kind) {
    setText(el, text);
    const cls = kind ? `status-pill ${kind}` : "status-pill";
    if (el.className !== cls) el.className = cls;
  }

  function triggerHorn() {
    state.horn = true;
    if (hornTimer) clearTimeout(hornTimer);
    hornTimer = setTimeout(() => {
      state.horn = false;
      hornTimer = null;
    }, 550);
    hornTimer?.unref?.();
  }

  function handleClick(event) {
    if (event.target === helpModal) {
      helpModal.hidden = true;
      return;
    }
    const button = event.target.closest("button");
    if (!button) return;

    if (button.dataset.camera) {
      if (sim.setCamera) sim.setCamera(button.dataset.camera);
      else state.cameraMode = button.dataset.camera;
      syncActive(cameraButtons, "camera", state.cameraMode);
    } else if (button.dataset.mode) {
      sim.setMode?.(button.dataset.mode);
      syncActive(modeButtons, "mode", state.mode);
    } else if (button.dataset.action) {
      const action = button.dataset.action;
      if (action === "doors") sim.toggleDoors?.();
      else if (action === "horn") triggerHorn();
      else if (action === "reset") sim.reset?.();
      else if (action === "photo") state.photoMode = !state.photoMode;
      else if (action === "pause") state.paused = !state.paused;
      else if (action === "help") helpModal.hidden = false;
      else if (action === "close-help") helpModal.hidden = true;
    }
    button.blur?.();
  }

  function handleChange(event) {
    const target = event.target;
    if (target === selTime) state.timeOfDay = target.value;
    else if (target === selWeather) state.weather = target.value;
    else if (target === selQuality) state.quality = target.value;
  }

  function onKeyDown(event) {
    const tag = event.target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || event.target?.isContentEditable) return;
    if (event.code === "KeyF" && !event.repeat) state.photoMode = !state.photoMode;
    if (event.code === "Escape") helpModal.hidden = true;
  }

  root.addEventListener("click", handleClick);
  root.addEventListener("change", handleChange);
  if (typeof window !== "undefined") window.addEventListener("keydown", onKeyDown);

  function nextStationText(current) {
    const toStation = current.stationDistance - current.distance;
    if (Math.abs(toStation) <= 0.5) return "Balagtas · here";
    if (toStation > 0) return `Balagtas ${Math.round(toStation)} m`;
    return `Route end ${Math.max(0, Math.round(END_CENTRE_M - current.distance))} m`;
  }

  function authorityText(current) {
    if (current.movementAuthority) return current.movementAuthority;
    if (current.doorInterlock) return "Held · door interlock";
    const toStation = current.stationDistance - current.distance;
    return toStation > 0
      ? `Balagtas stop · ${Math.round(toStation)} m`
      : `Route ahead · end ${Math.max(0, Math.round(END_CENTRE_M - current.distance))} m`;
  }

  function update(_dt, current) {
    const kmh = Math.round(current.speed * 3.6);
    const limit = Math.round(current.speedLimitKmh || 0);
    const overspeed = current.overspeed === true || kmh > limit + 5 && current.speed > 0.05;

    setText(speedValue, String(kmh));
    setText(speedLimit, String(limit));
    setText(nextStation, nextStationText(current));
    setText(driveInputs, `T ${current.throttle.toFixed(2)} · B ${current.brake.toFixed(2)}`);
    if (speedBarFill) {
      const pct = Math.min(100, (kmh / Math.max(120, limit)) * 100);
      const w = `${pct.toFixed(1)}%`;
      if (speedBarFill.style.width !== w) speedBarFill.style.width = w;
    }
    if (speedCard) speedCard.classList.toggle("is-overspeed", overspeed);

    setPill(statusDoors, `Doors ${current.doors}`, current.doorInterlock ? "is-warn" : current.doors === "closed" ? "is-ok" : "is-warn");
    setPill(statusPsd, `PSD ${current.psd}`, current.psd === "open" || current.psd === "opening" ? "is-warn" : "is-ok");
    setPill(
      statusSignal,
      current.overspeed ? "ETCS overspeed" : `Signal ${current.signal}`,
      current.overspeed || current.signal === "red" ? "is-danger" : current.signal === "yellow" ? "is-warn" : "is-ok"
    );
    setPill(
      statusScore,
      current.stopAccuracy === null || current.stopAccuracy === undefined
        ? "Score —"
        : `Score ${current.score} · ${current.stopAccuracy >= 0 ? "+" : "−"}${Math.abs(current.stopAccuracy).toFixed(2)} m`,
      current.stopAccuracy !== null && current.stopAccuracy !== undefined && Math.abs(current.stopAccuracy) <= 0.5 ? "is-ok" : ""
    );
    setText(authorityEl, authorityText(current));

    syncActive(cameraButtons, "camera", current.cameraMode);
    syncActive(modeButtons, "mode", current.mode);
    if (selTime && document.activeElement !== selTime) selTime.value = current.timeOfDay;
    if (selWeather && document.activeElement !== selWeather) selWeather.value = current.weather;
    if (selQuality && document.activeElement !== selQuality) selQuality.value = current.quality;

    const doorsPressed = current.doors === "open" || current.doors === "opening";
    if (btnDoors) btnDoors.setAttribute("aria-pressed", String(doorsPressed));
    if (btnPhoto) {
      btnPhoto.setAttribute("aria-pressed", String(current.photoMode));
      btnPhoto.classList.toggle("is-active", current.photoMode);
    }
    if (btnPause) {
      btnPause.setAttribute("aria-pressed", String(current.paused));
      btnPause.classList.toggle("is-active", current.paused);
    }
    if (pausedBadge) pausedBadge.hidden = !current.paused;

    const hudHidden = !current.hudVisible || current.photoMode;
    if (hud) hud.classList.toggle("is-hidden", hudHidden);
    root.classList.toggle("photo-mode", current.photoMode);

    if (current.message !== lastMessage) {
      lastMessage = current.message;
      showToast(current.message);
    }
  }

  function dispose() {
    root.removeEventListener("click", handleClick);
    root.removeEventListener("change", handleChange);
    if (typeof window !== "undefined") window.removeEventListener("keydown", onKeyDown);
    if (toastTimer) clearTimeout(toastTimer);
    if (hornTimer) clearTimeout(hornTimer);
    root.innerHTML = "";
  }

  return { update, dispose, showToast };
}
