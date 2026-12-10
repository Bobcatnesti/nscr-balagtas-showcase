import { CAMERA_MODES, TIMES_OF_DAY, WEATHERS, QUALITY_LEVELS } from "../core/contracts.js";
import { DISCLAIMER, SOURCES } from "../data/nscr.js";

const CAMERA_LABELS = {
  cab: "Cab",
  platform: "Platform",
  drone: "Drone",
  cinematic: "Cinema",
  orbit: "Orbit"
};

const MODE_LABELS = {
  demo: "Demo",
  ato: "ATO",
  manual: "Manual"
};

const TIME_LABELS = {
  day: "Day",
  golden: "Golden",
  night: "Night"
};

const WEATHER_LABELS = {
  clear: "Clear",
  rain: "Rain"
};

function nextIn(list, value) {
  return list[(list.indexOf(value) + 1) % list.length];
}

/**
 * @param {HTMLElement} root
 * @param {import("../core/contracts.js").SimState} state
 * @param {{ setMode: Function, setCamera: Function, toggleDoors: Function, reset: Function, openDoors: Function, closeDoors: Function }} sim
 */
export function createUI(root, state, sim) {
  root.innerHTML = `
    <div class="hud" id="hud">
      <div class="hud__top">
        <div class="brand-lockup">
          <div class="brand-lockup__mark">NSCR</div>
          <div class="brand-lockup__text">
            <strong>Balagtas Showcase</strong>
            <span>EM1001 · RL09 · Bulacan</span>
          </div>
        </div>
        <div class="hud__chips">
          <div class="chip">Mode <strong id="chip-mode">Demo</strong></div>
          <div class="chip">Time <strong id="chip-time">Day</strong></div>
          <div class="chip">Weather <strong id="chip-weather">Clear</strong></div>
          <div class="chip">Quality <strong id="chip-quality">High</strong></div>
        </div>
      </div>

      <div class="hud__bottom">
        <div class="hud__left">
          <div class="speed-card">
            <div class="speed-card__value" id="speed-value">0</div>
            <div class="speed-card__unit">km/h</div>
            <div class="speed-card__meta">
              <span>Limit <strong id="speed-limit">120</strong></span>
              <span>Next <strong id="next-station">Balagtas</strong></span>
            </div>
          </div>
          <div class="status-row">
            <div class="status-pill" id="status-doors">Doors closed</div>
            <div class="status-pill" id="status-psd">PSD closed</div>
            <div class="status-pill" id="status-signal">Signal green</div>
            <div class="status-pill" id="status-score">Score 100</div>
          </div>
        </div>

        <div class="control-dock">
          <div class="control-panel">
            <div class="control-panel__label">Camera</div>
            <div class="segmented" id="camera-group">
              ${CAMERA_MODES.map((mode) => `<button type="button" data-camera="${mode}" class="${mode === state.cameraMode ? "is-active" : ""}">${CAMERA_LABELS[mode]}</button>`).join("")}
            </div>
          </div>
          <div class="control-panel">
            <div class="control-panel__label">Drive</div>
            <div class="segmented" id="mode-group">
              ${["demo", "ato", "manual"].map((mode) => `<button type="button" data-mode="${mode}" class="${mode === state.mode ? "is-active" : ""}">${MODE_LABELS[mode]}</button>`).join("")}
            </div>
          </div>
          <div class="secondary-dock">
            <button class="icon-button" type="button" data-action="doors" title="Open / close doors (D)" aria-label="Toggle doors">◫</button>
            <button class="icon-button" type="button" data-action="horn" title="Horn (H)" aria-label="Horn">◉</button>
            <button class="icon-button" type="button" data-action="reset" title="Reset (R)" aria-label="Reset">↺</button>
            <button class="icon-button" type="button" data-action="photo" title="Photo mode (F)" aria-label="Photo mode">▣</button>
            <button class="icon-button" type="button" data-action="pause" title="Pause (P)" aria-label="Pause">Ⅱ</button>
            <button class="icon-button" type="button" data-action="help" title="Controls and credits" aria-label="Help">?</button>
          </div>
          <div class="control-panel">
            <div class="control-panel__label">Scene</div>
            <div class="segmented" id="time-group">
              ${TIMES_OF_DAY.map((time) => `<button type="button" data-time="${time}" class="${time === state.timeOfDay ? "is-active" : ""}">${TIME_LABELS[time]}</button>`).join("")}
            </div>
            <div class="segmented" id="weather-group" style="margin-top:6px">
              ${WEATHERS.map((weather) => `<button type="button" data-weather="${weather}" class="${weather === state.weather ? "is-active" : ""}">${WEATHER_LABELS[weather]}</button>`).join("")}
            </div>
            <div class="segmented" id="quality-group" style="margin-top:6px">
              ${QUALITY_LEVELS.map((quality) => `<button type="button" data-quality="${quality}" class="${quality === state.quality ? "is-active" : ""}">${quality}</button>`).join("")}
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="modal-backdrop" id="help-modal" hidden>
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="help-title">
        <button class="icon-button modal__close" type="button" data-action="close-help" aria-label="Close">×</button>
        <h2 id="help-title">NSCR · Balagtas Showcase</h2>
        <p>An unofficial fan visualization of the PNR EM1000 at Balagtas station. Built with plain HTML and Three.js. This is a showcase, not a certified train simulator.</p>

        <h3>Controls</h3>
        <div class="key-grid">
          <div><span>Throttle up</span><kbd>W</kbd></div>
          <div><span>Brake / throttle down</span><kbd>S</kbd></div>
          <div><span>Emergency brake</span><kbd>Space</kbd></div>
          <div><span>Doors</span><kbd>D</kbd></div>
          <div><span>Cycle camera</span><kbd>C</kbd></div>
          <div><span>Reset</span><kbd>R</kbd></div>
          <div><span>Pause</span><kbd>P</kbd></div>
          <div><span>Photo mode</span><kbd>F</kbd></div>
        </div>

        <h3>Accuracy note</h3>
        <p>Train dimensions, formation, gauge, power, station length, and the Balagtas PTFE/louver design are based on public references. Cab details, surrounding buildings, and some platform furniture are illustrative. The simulation is an ETCS-inspired showcase, not a real signalling system.</p>

        <h3>Sources</h3>
        <ul>
          ${SOURCES.map((source) => `<li><a href="${source.url}" target="_blank" rel="noreferrer">${source.label}</a></li>`).join("")}
        </ul>
        <p style="margin-top:18px;color:#6b7a8b;font-size:11px">${DISCLAIMER}</p>
      </div>
    </div>

    <div class="toast" id="toast" aria-live="polite"></div>
  `;

  const $ = (selector) => root.querySelector(selector);
  const speedValue = $("#speed-value");
  const speedLimit = $("#speed-limit");
  const nextStation = $("#next-station");
  const chipMode = $("#chip-mode");
  const chipTime = $("#chip-time");
  const chipWeather = $("#chip-weather");
  const chipQuality = $("#chip-quality");
  const statusDoors = $("#status-doors");
  const statusPsd = $("#status-psd");
  const statusSignal = $("#status-signal");
  const statusScore = $("#status-score");
  const helpModal = $("#help-modal");
  const toast = $("#toast");
  const hud = $("#hud");

  let toastTimer = null;
  let lastMessage = state.message;

  function showToast(message) {
    if (!message) return;
    toast.textContent = message;
    toast.classList.add("is-visible");
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 2400);
  }

  function setActive(selector, value, dataName) {
    root.querySelectorAll(selector).forEach((button) => {
      button.classList.toggle("is-active", button.dataset[dataName] === value);
    });
  }

  function handleClick(event) {
    const button = event.target.closest("button");
    if (!button) return;

    if (button.dataset.camera) {
      state.cameraMode = button.dataset.camera;
      sim.setCamera?.(button.dataset.camera);
      setActive("[data-camera]", state.cameraMode, "camera");
    } else if (button.dataset.mode) {
      sim.setMode(button.dataset.mode);
      setActive("[data-mode]", state.mode, "mode");
    } else if (button.dataset.time) {
      state.timeOfDay = button.dataset.time;
      setActive("[data-time]", state.timeOfDay, "time");
    } else if (button.dataset.weather) {
      state.weather = button.dataset.weather;
      setActive("[data-weather]", state.weather, "weather");
    } else if (button.dataset.quality) {
      state.quality = button.dataset.quality;
      setActive("[data-quality]", state.quality, "quality");
    } else if (button.dataset.action) {
      const action = button.dataset.action;
      if (action === "doors") sim.toggleDoors?.();
      else if (action === "horn") {
        state.horn = true;
        window.setTimeout(() => {
          state.horn = false;
        }, 500);
      } else if (action === "reset") sim.reset?.();
      else if (action === "photo") {
        state.photoMode = !state.photoMode;
        root.classList.toggle("photo-mode", state.photoMode);
      } else if (action === "pause") {
        state.paused = !state.paused;
      } else if (action === "help") {
        helpModal.hidden = false;
      } else if (action === "close-help") {
        helpModal.hidden = true;
      }
    }
  }

  function onKeyDown(event) {
    if (event.code === "KeyF" && !event.repeat) {
      state.photoMode = !state.photoMode;
      root.classList.toggle("photo-mode", state.photoMode);
    }
    if (event.code === "Escape") helpModal.hidden = true;
  }

  root.addEventListener("click", handleClick);
  window.addEventListener("keydown", onKeyDown);

  function update(_dt, current) {
    const kmh = Math.round(current.speed * 3.6);
    speedValue.textContent = String(kmh);
    speedLimit.textContent = String(current.speedLimitKmh);
    nextStation.textContent = Math.abs(current.distance - current.stationDistance) < 4 ? "Balagtas" : "Balagtas";
    chipMode.textContent = MODE_LABELS[current.mode] || current.mode;
    chipTime.textContent = TIME_LABELS[current.timeOfDay] || current.timeOfDay;
    chipWeather.textContent = WEATHER_LABELS[current.weather] || current.weather;
    chipQuality.textContent = current.quality;
    statusDoors.textContent = `Doors ${current.doors}`;
    statusPsd.textContent = `PSD ${current.psd}`;
    statusSignal.textContent = `Signal ${current.signal}`;
    statusScore.textContent = current.stopAccuracy === null ? "Score —" : `Score ${current.score}`;

    statusDoors.className = `status-pill ${current.doorInterlock ? "is-warn" : "is-ok"}`;
    statusPsd.className = `status-pill ${current.psd === "open" ? "is-warn" : "is-ok"}`;
    statusSignal.className = `status-pill ${current.signal === "red" ? "is-danger" : current.signal === "yellow" ? "is-warn" : "is-ok"}`;
    statusScore.className = "status-pill";

    hud.classList.toggle("is-hidden", !current.hudVisible || current.photoMode);

    if (current.message !== lastMessage) {
      lastMessage = current.message;
      showToast(current.message);
    }
  }

  function dispose() {
    root.removeEventListener("click", handleClick);
    window.removeEventListener("keydown", onKeyDown);
    if (toastTimer) window.clearTimeout(toastTimer);
    root.innerHTML = "";
  }

  return { update, dispose, showToast };
}
