# NSCR · Balagtas Showcase

An unofficial, browser-based **HTML + Three.js** showcase of the Philippine
North–South Commuter Railway (NSCR) **PNR EM1000** trainset at **Balagtas
station (RL09)**.

> **Unofficial fan visualization.** Not affiliated with or endorsed by the
> Department of Transportation (DOTr), Philippine National Railways (PNR),
> J-TREC, Sumitomo, or any NSCR contractor. Some details are illustrative.

## What this is

V1 is a focused showcase, not a full route simulator:

- Full 8-car EM1000 consist (160 m) at a 180 m Balagtas platform.
- About 800 m of elevated double-track approach for a drive-in/depart loop.
- Cab, platform, drone, cinematic, and free-orbit cameras.
- Manual, ATO-style auto-drive, and demo modes.
- Door / platform-screen-door interlock, stop-accuracy feedback.
- Day, golden hour, night, clear, and rain presets.
- Procedural audio: traction whine, door chime, rain, station ambience.

**Not in V1:** the 27 km Valenzuela–Malolos route, all 35 NSCR stations, a full
timetable, passenger saloon, or multiplayer.

## Run it

Requires Node.js 20+.

```powershell
npm.cmd install
npm.cmd run dev
```

Open `http://127.0.0.1:5173/`.

The first load auto-detects a sensible quality tier (software rasterisers and
low-core/low-memory devices start low, integrated GPUs start medium, stronger
desktops start high). The HUD quality selector overrides it and remembers the
choice. Resolution also scales down automatically if frame rate drops, then
recovers when there is headroom.

Useful review links:

```text
/?camera=cinematic&hud=1
/?camera=platform&hud=0
/?camera=cab&hud=0&time=night&weather=rain
/?camera=drone&time=golden&hud=0
/?quality=low&perf=1
```

`?quality=low|medium|high|auto` forces a tier; `?perf=1` shows FPS, draw calls,
triangles, tier and render scale. `?distance=80..720`, `?time=day|golden|night`,
`?weather=clear|rain`, and `?mode=demo|ato|manual` are also supported.

Production build:

```powershell
npm.cmd run build
npm.cmd run preview
```

Tests:

```powershell
npm.cmd test
```

## Controls

| Action | Key |
|---|---|
| Throttle up | `W` |
| Brake / throttle down | `S` |
| Emergency brake | `Space` |
| Open / close doors | `D` |
| Cycle camera | `C` |
| Reset | `R` |
| Pause | `P` |
| Horn | `H` |
| Photo mode | `F` |
| Camera 1–5 | `1`–`5` |

## Performance

The showcase is built for weak hardware as well as strong desktops:

- Repeated geometry (windows, doors, columns, fins, trees, catenary parts,
  buildings, traffic) is instanced or merged where practical.
- High / Medium / Low tiers reduce shadows, texture sizes, rain particles,
  draw distance and small props **without removing any feature**.
- The initial tier is auto-detected from CPU cores, device memory, mobile
  status, save-data mode and the WebGL renderer. A software rasteriser starts
  on Low; integrated graphics start on Medium.
- Resolution scales down automatically under load and recovers when there is
  headroom. The HUD is DOM, so it stays sharp at every render scale.
- `?quality=low&perf=1` is the quickest low-end review state.

## Accuracy tiers

| Tier | Scope |
|---|---|
| A — measured / strongly referenced | EM1000 proportions and formation, Balagtas 180 m structure, PTFE/louver design, track gauge, 1,500 V DC, ETCS L2/ATO provision |
| B — informed by standard NSCR design | PSDs, platform furniture, catenary, signals, signage system |
| C — contextual / illustrative | surrounding Bulacan buildings, traffic, vegetation, cab details not visible in public photos |

The EM1000 is modelled as **EM1001**, 8 cars, formation
`Tc–M–M–T–T–M–M–Tc`, 160 m long, 2.95 m wide, 3.655 m roof height, 4 doors per
side, 1,435 mm gauge, right-hand running.

## Project structure

```text
index.html            entry point
styles.css            global shell styles
src/main.js           Three.js scene composition
src/core/             shared constants and contracts
src/data/             curated NSCR reference data
src/train/exterior/   EM1000 exterior module
src/train/cab/        EM1000 cab module
src/station/          Balagtas station module
src/world/            viaduct, track, catenary, context, cameras
src/sim/              driving loop and state machine
src/ui/               HUD, menus, help, sources
src/audio/            procedural Web Audio bed
dev/                  isolated review pages for each module
docs/                 brief, references, accuracy notes
```

## Sources

- [North–South Commuter Railway](https://en.wikipedia.org/wiki/North%E2%80%93South_Commuter_Railway)
- [PNR EM1000 class](https://en.wikipedia.org/wiki/PNR_EM1000_class)
- [JICA — third NSCR trainset turnover](https://www.jica.go.jp/english/overseas/philippine/information/press/2026/JICA_NSCR_ThirdTrainsetTurnover.html)
- [Alstom — ETCS Level 2 for NSCR](https://www.alstom.com/press-releases-news/2023/3/alstom-led-consortium-provide-integrated-railway-system-philippines-north-south-commuter-railway-extension-project)
- [Balagtas station PTFE roof and facilities](https://manilastandard.net/business/314473367/north-south-commuter-railways-balagtas-station-nears-completion.html)
- [DOTr / PCO NSCR timeline](https://pco.gov.ph/news_releases/edc-approves-new-timeline-for-north-south-commuter-railway-project/)

## Continuing on another PC

Clone, `npm.cmd install`, `npm.cmd run dev` — see
[`docs/HANDOFF.md`](docs/HANDOFF.md) for the checkpoint status, what is
done, and the remaining QA/README tasks. Captures from the current build
are in [`docs/screenshots/`](docs/screenshots/).

## Licence and credits

Code in this repository is original project code. No ripped models, textures,
logos, or audio from games or videos are included. Third-party libraries keep
their own licences. Public-reference facts are cited in `docs/REFERENCES.md`.
The project is non-commercial and fan-made.
