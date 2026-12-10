# NSCR Reference Board

Snapshot: **December 2026**. Public sources only. This is not an official
dataset and must not be presented as one.

## Accuracy tiers

| Tier | Meaning | In this project |
|---|---|---|
| A | Measured / strongly referenced | EM1000 exterior, cab layout where visible, Balagtas station structure, track geometry |
| B | Informed by standard NSCR design | Platform furniture, PSDs, catenary, signals, signage system |
| C | Contextual / illustrative | Surrounding Bulacan buildings, traffic, vegetation, distant skyline |

If a detail is not in this board, treat it as Tier B or C and label it
illustrative. Do not invent a specific official fact.

## Route facts

- NSCR is about **147.26 km**, **35 stations**, Clark International Airport to
  Calamba.
- Phase 1 / Partial Operations 1 is **Valenzuela–Malolos**, about **27 km** and
  **7 stations**.
- Target window has moved: late 2027 commissioning and a 2028 revenue target.
  Use a date-stamped dataset, not "opening date truth."
- The line is largely elevated, double-track, standard gauge, 1,500 V DC
  overhead catenary, right-hand running.
- The 35-station count excludes New Clark City in the current official count.
  Do not add a 36th station to the showcase.

## EM1000 facts

| Item | Value |
|---|---|
| Class | PNR EM1000 |
| Hero set | EM1001 |
| Builder | J-TREC / Sumitomo |
| Family | Sustina |
| Formation | Tc–M–M–T–T–M–M–Tc |
| Cars | 8 |
| Train length | 160 m |
| Car body length | 19.5 m |
| Car length over couplers | 20 m |
| Width | 2.95 m |
| Roof height | 3.655 m |
| Floor height | 1.15 m |
| Doors per side | 4 |
| Door width | about 1.3 m |
| Max speed | 120 km/h |
| Traction | 1,500 V DC overhead, VVVF inverter |
| Signalling | ETCS Level 2, ATO provision |
| Livery | Stainless steel with red-orange livery and eagle highlights |
| Markings | DOTr and PNR; Sustina mark on cab cars |
| Capacity | about 2,266–2,288 passengers per set |

### Train visual notes

- Stainless-steel body; avoid flat gray. Use a metalness/roughness response with
  an environment map.
- Four passenger doors per side, evenly spaced, with a cab door/window area at
  the ends.
- Front is a flat-ish commuter cab face with a large windshield, black surround,
  headlights, coupler cover, and destination LED.
- Red-orange livery is the dominant brand element. Sample from reference photos
  under neutral light; do not use a random saturated orange.
- Eagle highlights are a graphic motif, not a photoreal illustration. A
  simplified vector treatment is acceptable if the exact artwork is unavailable.
- Roof equipment: air-conditioning units, single-arm pantographs on motor cars,
  insulators, antennae, walkway.
- Underfloor: bogies, dampers, brake equipment, coupler, skirt.
- Cab interior visible in public photos is the reference. Where the layout is
  not visible, use a plausible ETCS/commuter desk and label it illustrative.

## Balagtas station facts

- Code RL09; former name Bigaa; Balagtas, Bulacan.
- Approx. 14.82521 N, 120.90603 E.
- Elevated, two tracks, side platforms.
- Station structure about **180 m** long.
- PTFE tensile membrane roof; louvered side screens for sun/rain.
- Concourse and platform levels; two lifts and six escalators; barrier-free.
- Platform screen doors at the platform edge.
- Passenger screening doors are part of the wider NSCR station system.
- The old station is preserved nearby; do not erase that context completely.

### Station visual priorities

1. 180 m PTFE canopy with a light, tensile look and visible edge beam.
2. Louvered side screens — a strong recognizable feature.
3. Platform screen doors with glass and slim frames.
4. Side platforms, tactile edge strip, platform edge warning line.
5. Concourse below/adjacent, stairs/escalators/lifts, turnstiles.
6. NSCR/PNR/DOTr signage, station name boards, departure displays.
7. Tropical wear and lighting, not a sterile sci-fi set.

## Track and systems

- 1,435 mm gauge; rails at ±0.7175 m from track centre.
- Two tracks, about 4.2 m centre-to-centre.
- Right-hand running: a train heading toward +X uses the +Z track.
- 1,500 V DC overhead catenary; masts roughly every 45–55 m.
- Contact wire around 5.2 m above rail in this model.
- Viaduct about 9–10 m above local ground in the showcase.
- ETCS-style movement authority and speed supervision are simulated in a
  simplified, clearly non-certified way.
- Platform screen doors open after train doors; traction is interlocked while
  doors are open.

## Source list

1. North–South Commuter Railway overview:
   https://en.wikipedia.org/wiki/North%E2%80%93South_Commuter_Railway
2. PNR EM1000 class:
   https://en.wikipedia.org/wiki/PNR_EM1000_class
3. JICA third trainset turnover:
   https://www.jica.go.jp/english/overseas/philippine/information/press/2026/JICA_NSCR_ThirdTrainsetTurnover.html
4. Railway Gazette, second-batch EMU delivery:
   https://www.railwaygazette.com/emu/2026/08/27/first-of-second-batch-of-manila-commuter-rail-emus-delivered/
5. Alstom ETCS Level 2:
   https://www.alstom.com/press-releases-news/2023/3/alstom-led-consortium-provide-integrated-railway-system-philippines-north-south-commuter-railway-extension-project
6. Balagtas station PTFE roof and facilities:
   https://manilastandard.net/business/314473367/north-south-commuter-railways-balagtas-station-nears-completion.html
7. DOTr / PCO timeline:
   https://pco.gov.ph/news_releases/edc-approves-new-timeline-for-north-south-commuter-railway-project/
8. Pre-bid technical requirements (ETCS L2, ATO, 1,500 V DC, dimensions):
   https://ps-philgeps.gov.ph/home/images/BAC/ForeignAssitedProjects/2021/PH-P270/CP%20NS-03/Pre-bid%20Conference%20Presentation.pdf

## Known uncertainties

- Exact livery artwork and colour values.
- Exact cab desk layout and screen placement.
- Final Balagtas interior finishes and signage placement.
- Final surrounding urban design.
- Opening date and service pattern.

Record these as illustrative rather than filling them with confident fiction.
