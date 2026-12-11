/**
 * Curated, date-stamped NSCR reference data for the showcase.
 *
 * This is not an official dataset. It is a snapshot assembled from public
 * sources and should be shown with the project's unofficial disclaimer.
 */

export const DATA_SNAPSHOT = Object.freeze({
  label: "December 2026 public-reference snapshot",
  routeLengthKm: 147.26,
  stationCount: 35,
  firstPhase: {
    name: "Partial Operations 1",
    from: "Valenzuela",
    to: "Malolos",
    lengthKm: 27,
    stationCount: 7,
    target: "Late 2027 commissioning; 2028 revenue target"
  }
});

export const BALAGTAS = Object.freeze({
  code: "RL09",
  name: "Balagtas",
  formerName: "Bigaa",
  city: "Balagtas",
  province: "Bulacan",
  lat: 14.82521,
  lon: 120.90603,
  structure: "Elevated",
  platforms: "Side platforms",
  tracks: 2,
  platformLengthM: 180,
  canopy: "PTFE tensile membrane roof with louvered side screens",
  facilities: [
    "Concourse and platform levels",
    "Platform screen doors",
    "Two elevators",
    "Six escalators",
    "Barrier-free / PWD access",
    "Passenger screening doors"
  ],
  notes: [
    "Hero station for the showcase.",
    "The 180 m figure refers to the station structure; the train is 160 m.",
    "The PTFE roof and louver treatment are the signature visual features."
  ]
});

export const VALENZUELA_MALOLOS = Object.freeze([
  { code: "RL13", name: "Valenzuela", province: "Metro Manila", phase: "Partial Operations 1" },
  { code: "RL12", name: "Meycauayan", province: "Bulacan", phase: "Partial Operations 1" },
  { code: "RL11", name: "Marilao", province: "Bulacan", phase: "Partial Operations 1" },
  { code: "RL10", name: "Bocaue", province: "Bulacan", phase: "Partial Operations 1" },
  { code: "RL09", name: "Balagtas", province: "Bulacan", phase: "Partial Operations 1" },
  { code: "RL08", name: "Guiguinto", province: "Bulacan", phase: "Partial Operations 1" },
  { code: "RL07", name: "Malolos", province: "Bulacan", phase: "Partial Operations 1" }
]);

export const ROLLING_STOCK = Object.freeze({
  class: "PNR EM1000",
  setNumber: "EM1001",
  manufacturer: "J-TREC / Sumitomo",
  family: "Sustina",
  formation: "Tc–M–M–T–T–M–M–Tc",
  cars: 8,
  lengthM: 160,
  carBodyLengthM: 19.5,
  carLengthM: 20,
  widthM: 2.95,
  roofHeightM: 3.655,
  floorHeightM: 1.15,
  doorsPerSide: 4,
  doorWidthM: 1.3,
  maxSpeedKmh: 120,
  traction: "1,500 V DC overhead catenary, VVVF inverter",
  signalling: "ETCS Level 2 with ATO provision",
  livery: "Stainless steel body with red-orange livery and eagle highlights",
  markings: "DOTr and PNR marks; Sustina mark on cab cars",
  capacity: "Approx. 2,266–2,288 passengers per 8-car set",
  notes: [
    "Based on the J-TREC Sustina platform and related to E233/E235 commuter designs.",
    "Right-hand running on the NSCR.",
    "Platform screen doors open after the train doors."
  ]
});

export const SOURCES = Object.freeze([
  {
    label: "North–South Commuter Railway overview",
    url: "https://en.wikipedia.org/wiki/North%E2%80%93South_Commuter_Railway"
  },
  {
    label: "PNR EM1000 class",
    url: "https://en.wikipedia.org/wiki/PNR_EM1000_class"
  },
  {
    label: "JICA — third NSCR trainset turnover",
    url: "https://www.jica.go.jp/english/overseas/philippine/information/press/2026/JICA_NSCR_ThirdTrainsetTurnover.html"
  },
  {
    label: "Alstom — ETCS Level 2 for NSCR extension",
    url: "https://www.alstom.com/press-releases-news/2023/3/alstom-led-consortium-provide-integrated-railway-system-philippines-north-south-commuter-railway-extension-project"
  },
  {
    label: "Balagtas station PTFE roof and facilities",
    url: "https://manilastandard.net/business/314473367/north-south-commuter-railways-balagtas-station-nears-completion.html"
  },
  {
    label: "DOTr / PCO NSCR timeline update",
    url: "https://pco.gov.ph/news_releases/edc-approves-new-timeline-for-north-south-commuter-railway-project/"
  }
]);

export const DISCLAIMER =
  "Unofficial fan-made visualization. Not affiliated with or endorsed by the Department of Transportation, Philippine National Railways, J-TREC, Sumitomo, or any NSCR contractor. Some details are illustrative.";
