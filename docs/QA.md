# QA Checklist — NSCR Balagtas Showcase

Run this after every integration wave.

## Build and tests

```powershell
npm.cmd run build
npm.cmd test
```

Both must pass with no errors. Warnings are acceptable only if they are
documented and do not affect rendering.

## Scene smoke test

Open `http://127.0.0.1:5173/`.

- [ ] Loading screen disappears and the canvas renders.
- [ ] No uncaught console errors.
- [ ] Train is visible on the northbound track, not floating or sunk.
- [ ] Station is at x = 400, platforms do not intersect the train.
- [ ] Catenary and rails are continuous across the 800 m route.
- [ ] Camera starts in a useful cinematic view.
- [ ] Demo mode runs a train in, stops, opens doors, closes, and departs.
- [ ] Manual mode accepts W/S/Space and the train responds.
- [ ] ATO mode stops at the platform.
- [ ] Doors and PSDs remain interlocked while moving.
- [ ] Stop score appears after stopping.
- [ ] Pause, reset, photo mode, and help modal work.
- [ ] Day / golden / night and clear / rain update visibly.
- [ ] High / medium / low quality do not break the scene.

## Golden screenshots

Capture at 1440×900 or 1920×1080, HUD hidden (`?hud=0`).

1. **Front 3/4** — train at platform, cab end, livery, headlights.
2. **Side profile** — full 8-car consist against the 180 m platform.
3. **Platform view** — PSDs, canopy, louvers, signage, tactile strip.
4. **Cab view** — desk, DMI, windshield, station through glass.
5. **Drone/aerial** — elevated viaduct, twin track, catenary, station roof.
6. **Night rain** — emissive windows, wet reflections, headlights, atmosphere.

Suggested URLs:

```text
/?camera=cinematic&time=day&hud=0
/?camera=platform&time=day&hud=0
/?camera=cab&time=day&hud=0
/?camera=drone&time=golden&hud=0
/?camera=cinematic&time=night&weather=rain&hud=0
```

## Visual accuracy checks

- [ ] Train is 8 cars / 160 m, 2.95 m wide, 4 doors per side.
- [ ] Livery reads red-orange, not generic orange or red.
- [ ] Stainless steel has a metallic response, not flat gray.
- [ ] Eagle highlight is present but clearly simplified if exact artwork is unknown.
- [ ] PNR/DOTr marks and EM1001 set number are visible where plausible.
- [ ] Front face resembles the EM1000 / Sustina commuter family.
- [ ] Pantographs are on motor cars; bogies and wheels are present.
- [ ] Balagtas has a 180 m PTFE tensile roof, louvered screens, side platforms, PSDs.
- [ ] Platform level, tactile strip, edge warning strip, lifts/escalators are present.
- [ ] Track gauge, right-hand running, and catenary height look plausible.
- [ ] Surrounding buildings are contextual, not claimed as surveyed.
- [ ] Sources and unofficial disclaimer are reachable from the UI.

## Performance checks

- [ ] 60 fps target on desktop at high quality.
- [ ] 30 fps minimum at low quality on integrated graphics.
- [ ] Draw calls under ~500.
- [ ] Visible triangles under ~1.5M.
- [ ] No per-frame material/texture allocation in hot paths.
- [ ] Initial load under ~8 s on a normal connection.

## Known limitations to keep visible

- Cab details not fully public are illustrative.
- Surrounding city and traffic are contextual.
- The signalling model is ETCS-inspired, not certified.
- V1 is Balagtas only, not the full 147 km NSCR.
