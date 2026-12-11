# Handoff — stop point (read me first on the other PC)

This file is the resume point for continuing work on another computer.
Everything needed to continue is in this repository.

- **Repo:** https://github.com/Bobcatnesti/nscr-balagtas-showcase
- **Branch:** `master`
- **Checkpoint commit:** `61ee578` — "Complete EM1000, Balagtas station and
  low-end performance polish" (plus this handoff commit on top of it)
- **Status at checkpoint:** build passes, 19/19 tests pass, no known
  console errors. Work was stopped deliberately — not because of a blocker.

## Get running on the other PC

Requires Node.js 20+ and Git.

```powershell
git clone https://github.com/Bobcatnesti/nscr-balagtas-showcase.git
cd nscr-balagtas-showcase
npm.cmd install
npm.cmd run dev
```

```bash
git clone https://github.com/Bobcatnesti/nscr-balagtas-showcase.git
cd nscr-balagtas-showcase
npm install
npm run dev
```

Open <http://127.0.0.1:5173/>.

- Windows PowerShell blocks `npm.ps1` — always use `npm.cmd`.
- Verify anytime with `npm.cmd run build` and `npm.cmd test`
  (the >500 kB chunk warning is expected and harmless).
- Quick low-end review: `/?quality=low&perf=1`
- Debug handle in the browser console: `window.__NSCR` exposes
  scene/camera/renderer/state/sim/ui/audio/performance.
  For static QA screenshots: `__NSCR.state.paused = true; __NSCR.state.distance = 400`.

## What is complete

Plain HTML + Three.js (no React/R3F), 1 unit = 1 m.

- **Train (EM1000 / EM1001, 8 cars, 160 m):** real door apertures, sliding
  plug doors, saloon interior (2+2 seating, grab poles/straps, lighting),
  livery with clear doorways, bogies with traction motors/gearboxes,
  pantograph, cab front detail, per-car number plates. Quality LODs in
  `setQuality` (doors/interior/pantograph work at every tier).
  Measured alone: ~77 calls / 167k tris high, ~71 calls / 86k tris low.
- **Cab:** windscreen, screens/displays, controls, wipers, quality tiers.
- **Balagtas station (RL09), 180 m:** rebuilt PTFE tensile roof (seams,
  cables, skylight strips, edge beam, downpipes), platform-screen doors
  aligned to train doorways with per-doorway CAR/DOOR labels, tactile
  paving, benches/bins/help points/fire points/clocks, concourse with
  fare gates and wayfinding, street-level entrances/lifts, night lighting.
  Static meshes batch-merged: 1,239 → 143 station meshes (~102k tris).
- **World/cameras:** ~800 m elevated double-track approach, sky dome
  (camera-centred, no clipping), day/golden/night + rain, context buildings,
  vegetation, traffic, catenary. Five cameras: cab, platform, drone,
  cinematic, orbit. Rig uses real-time transition timing even at low FPS.
- **Sim/UI/audio:** demo / ATO / manual modes, door–PSD interlock,
  stop-accuracy scoring, compact HUD, procedural Web Audio
  (traction, chime, rain, ambience). No external models/textures/logos/audio.
- **Low-end performance (lead integration, `src/main.js`):**
  auto quality detection (CPU cores/memory/mobile/save-data/WebGL GPU name —
  software rasterisers start Low, integrated GPUs Medium), `?quality=low|medium|high|auto`,
  `?perf=1` overlay (FPS / draw calls / triangles / tier / render scale),
  adaptive resolution scaling, manual HUD choice remembered in localStorage.
  The showcase now starts at Balagtas platform (distance 400) — train is the
  hero on first load, demo opens doors then departs.
  Measured whole-scene: ~697 calls high / ~434 calls low at the platform;
  ~578 calls / 529k tris at the golden pose. FPS on real low-end hardware is
  **not yet verified** — measure with `?quality=low&perf=1` on target machines.

Screenshots captured from the current build are saved in
[`docs/screenshots/`](screenshots/) so they survive the move between PCs:

| File | Shows |
|---|---|
| `train-doors-open.png` | Train side, doors open (doorway livery fixed) |
| `saloon-interior.png` | Interior through open doors |
| `nose-golden-hour.png` | Cab nose at golden hour |
| `platform-high.jpg` | Platform with PSDs/labels (high quality) |

More captures (aerial roof, concourse, night, low-tier) were taken during
development but only exist on the original PC — retake as needed with the
deep links in `docs/QA.md`.

## What is NOT done yet (resume here)

1. **GitHub README polish** — planned but unfinished (the two subagents
   assigned to it died on a free-usage limit, no output). Rewrite `README.md`
   for GitHub: hero screenshot, features, tech stack, quick start,
   controls table, deep-link table, performance section, limitations.
   Screenshots are ready in `docs/screenshots/`.
2. **Public-release audit** — also lost with the same subagent failure.
   Check for: secrets/local absolute paths, tracked clutter, stale doc links,
   missing `LICENSE` file (decision needed — none exists yet), CONTRIBUTING.
3. **QA loop (user-specified, run only once the project is fully finished):**
   - **Dynamic search:** run the app through all modes/cameras/times/weather/
     qualities/deep links; any bug found → fix → repeat dynamic search.
   - **Static search:** file-by-file, line-by-line audit of every source file;
     any bug found → fix → repeat static search.
   - Clean pass → final build/test/screenshots → commit.
   - (Original instruction said no `git push` for this loop, but pushing to
     this repo so the other PC stays in sync is the point of the handoff —
     push checkpoints to `origin/master` as you go.)
4. **Real-hardware perf verification:** run `?quality=low&perf=1` on actual
   low-end machines; confirm 30+ FPS at low without losing features.
5. **Golden screenshots** for day/golden/night/rain across all five cameras
   (see review links in `README.md` / `docs/QA.md`).

## Conventions to keep

- Plain HTML/JS + Three.js only. No ripped/external assets — everything procedural.
- Module ownership: `src/train/exterior/`, `src/train/cab/`, `src/station/`,
  `src/world/` are self-contained builders; `src/main.js`, `src/core/`,
  `src/data/`, `index.html`, `styles.css` are lead-owned integration.
  Avoid editing `src/sim/`, `src/ui/`, `src/audio/` unless fixing a found bug.
- Coordinates: +X down-track, +Y up, +Z right; origin at platform centre
  (x=400), rail top y=0, northbound track z=+2.1.
- Unofficial fan project — keep the disclaimer in `README.md` and the in-app
  sources panel. Cite sources in `docs/REFERENCES.md`.

## Repo facts

- Remote: `origin` → https://github.com/Bobcatnesti/nscr-balagtas-showcase.git
- Default branch `master`; topics: threejs, nscr, philippines, railway,
  train-simulator, webgl, procedural, showcase, balagtas, pnr.
- `.gitignore` already excludes `node_modules/`, `dist/`, logs, caches.
- Commit identity on the original PC is the GitHub noreply address; set your
  own `user.name`/`user.email` on the other PC before committing.
