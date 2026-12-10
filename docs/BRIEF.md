# NSCR Balagtas Showcase — Build Brief

## What we are building

An unofficial, browser-based **HTML + Three.js** showcase of the Philippine
North–South Commuter Railway (NSCR) **PNR EM1000** train at **Balagtas station**.

V1 is deliberately narrow:

- Full 8-car EM1000 trainset at a 180 m Balagtas platform.
- About 800 m of elevated double-track approach so the train can arrive, stop,
  open doors, and depart.
- Cab view, platform view, drone/cinematic camera, orbit camera, photo mode.
- Day / golden hour / night, clear / rain.
- Minimal HUD and controls.
- No 27 km route, no full timetable, no passenger saloon, no multiplayer.

The goal is **accuracy of the hero objects**, not geographic completeness. The
train and station are Tier A. The surrounding city is Tier C context.

## Non-negotiable conventions

1 unit = 1 metre.

```
+X = down-track toward Malolos
+Y = up
+Z = to the right of a train travelling toward +X
Origin = Balagtas platform centre, track centreline, top of rail at y = 0
```

- Track gauge is **1,435 mm**.
- NSCR runs on the **right-hand track**.
- The train is **160 m** long, 8 cars, 2.95 m wide, 3.655 m roof height.
- The train floor is **1.15 m** above rail; the platform top is **1.1 m**.
- The platform is **180 m** long and centred at `x = 400`.
- The full train is centred at `x = 400` when stopped.
- The cab camera eye is near the front of the train, approximately
  `x = state.distance + 78`, `y = 2.65`.

Do not change these conventions without the lead changing `src/core/config.js`
and telling everyone.

## Module contract

Every visual module exports a factory with this shape:

```js
export function createThing(scene, state) {
  return {
    object3D,
    update(dt, state) {},
    setQuality(level) {},
    dispose() {}
  };
}
```

- `object3D` must already be positioned in world space unless the brief says
  otherwise.
- `update` is called once per frame. Keep allocations out of the hot path.
- `setQuality` receives `"high" | "medium" | "low"`.
- `dispose` must dispose geometries, materials, and textures created by the
  module.
- Import shared constants from `src/core/config.js` and types from
  `src/core/contracts.js`; do not duplicate dimensions.
- Do not reach into another agent's folder.

## Current folders and ownership

| Folder | Owner | Notes |
|---|---|---|
| `src/train/exterior/` | Train exterior agent | EM1000 exterior, livery, doors, pantographs, bogies |
| `src/train/cab/` | Cab agent | Cab interior, desk, controls, DMI |
| `src/station/` | Station agent | Balagtas station, PSDs, signage, platform furniture |
| `src/world/` | World agent | Viaduct, track, catenary, terrain, sky, weather, cameras |
| `src/sim/`, `src/ui/`, `src/audio/` | Sim/UI agent | State machine, HUD, menu, audio |
| `src/core/`, `src/data/`, `src/main.js`, `index.html`, `styles.css`, `dev/` | Lead | Shared; do not edit |

If you need a change in a shared file, stop and report it to the lead. Do not
edit `package.json`, `vite.config.js`, `index.html`, `styles.css`, `src/main.js`,
`src/core/`, or `src/data/`.

## Visual direction

- Stylized-realistic, not photoreal.
- Accurate silhouettes, proportions, livery, and station structure.
- Tropical Philippine light: warm sun, high humidity haze, strong shadows.
- Dense but efficient urban context: instanced buildings, roads, palms,
  tricycles/jeepney-inspired shapes. No identifiable copyrighted artwork.
- Use PBR materials, ACES tone mapping, soft shadows, and restrained bloom.
- The train should read as stainless steel, not gray plastic.
- The red-orange livery and eagle highlight are signature elements. If exact
  artwork cannot be verified, use a clearly simplified geometric eagle motif
  and record that decision in the module notes.

## Performance budget

- 60 fps target on a discrete/mid-range desktop at 1080p.
- 30 fps minimum on integrated graphics at reduced quality.
- Keep the visible triangle count under about 1.5 million.
- Use shared geometries/materials for the eight cars.
- Instance repeated sleepers, catenary masts, louvres, PSD panels, and windows.
- Avoid per-frame `new THREE.Vector3()` in tight loops.
- High quality may use bloom, SSAO, and 2048 shadows; low quality must still
  look coherent.

## Assets and licensing

- Prefer procedural geometry and `CanvasTexture` for signage, destination LEDs,
  posters, tactile paving, and livery decals.
- No ripped models, textures, logos, or audio from games or videos.
- Do not add npm dependencies without lead approval.
- If you use a public-domain/CC0 texture, record the source and licence in your
  module header and in `docs/REFERENCES.md` via the lead.

## How to verify your work

- `npm.cmd run build` must pass on Windows.
- `npm.cmd test` must pass if tests exist.
- Do not run a long-lived dev server; the lead runs the shared preview.
- Every agent must provide a short report:
  - files created/changed
  - what was verified
  - what is illustrative or unverified
  - any shared-file changes needed
- Screenshots are welcome if you can produce them without adding dependencies;
  otherwise describe the camera/position the lead should inspect.

## Tone

This is a fan visualization. Be honest about uncertainty, avoid inventing
official facts, and keep the disclaimer visible. Accuracy beats extra features.
