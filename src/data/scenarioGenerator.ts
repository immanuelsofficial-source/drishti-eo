import {
  DamageLevel,
  DetectionSeed,
  DisasterScenario,
  DisasterType,
  ObjectClass,
  PrePostDisasterMetadata,
  RoadSegment,
  SimulationConfig,
  UavTelemetryFrame,
} from '../types/disaster';
import { DISASTER_SCENARIOS } from './scenarios';

export const DEFAULT_SIMULATION_CONFIGS: Record<DisasterType, SimulationConfig> = {
  flood: {
    disasterType: 'flood',
    seed: 202608,
    floodSeverity: 'severe',
    windSpeedKmh: 65,
    stormSurgeM: 0,
    magnitudeMw: 0,
    collapseDensityPct: 0,
    flightPattern: 'corridor',
    detectionCount: 16,
    sensorNoiseProfile: 'navic_rtk',
    frameCount: 12,
  },
  cyclone: {
    disasterType: 'cyclone',
    seed: 202610,
    floodSeverity: 'severe',
    windSpeedKmh: 165,
    stormSurgeM: 2.4,
    magnitudeMw: 0,
    collapseDensityPct: 0,
    flightPattern: 'corridor',
    detectionCount: 14,
    sensorNoiseProfile: 'navic_rtk',
    frameCount: 12,
  },
  earthquake: {
    disasterType: 'earthquake',
    seed: 202601,
    floodSeverity: 'severe',
    windSpeedKmh: 0,
    stormSurgeM: 0,
    magnitudeMw: 6.9,
    collapseDensityPct: 55,
    flightPattern: 'lawnmower',
    detectionCount: 14,
    sensorNoiseProfile: 'navic_rtk',
    frameCount: 12,
  },
};

export const DEFAULT_SIMULATION_CONFIG: SimulationConfig =
  DEFAULT_SIMULATION_CONFIGS.flood;

export interface SimulationPreset {
  id: string;
  label: string;
  description: string;
  config: SimulationConfig;
}

export const SIMULATION_PRESETS_BY_TYPE: Record<DisasterType, SimulationPreset[]> = {
  flood: [
    {
      id: 'monsoon-breach',
      label: 'Embankment Breach (Severe)',
      description: 'Corridor UAV sweep, NavIC RTK, 16 targets',
      config: { ...DEFAULT_SIMULATION_CONFIGS.flood },
    },
    {
      id: 'catastrophic-surge',
      label: 'Flash Flood Surge (Catastrophic)',
      description: 'Lawnmower search grid, 22 high-density targets',
      config: {
        ...DEFAULT_SIMULATION_CONFIGS.flood,
        seed: 441902,
        floodSeverity: 'catastrophic',
        flightPattern: 'lawnmower',
        detectionCount: 22,
        frameCount: 14,
      },
    },
    {
      id: 'urban-orbit',
      label: 'Ward 4 Orbit Recon (Moderate)',
      description: 'Circular orbit sweep, Standard GNSS noise test',
      config: {
        ...DEFAULT_SIMULATION_CONFIGS.flood,
        seed: 781234,
        floodSeverity: 'moderate',
        flightPattern: 'orbit',
        detectionCount: 12,
        sensorNoiseProfile: 'standard_gnss',
      },
    },
  ],
  cyclone: [
    {
      id: 'very-severe-landfall',
      label: 'Cat-3 Coastal Landfall (165 km/h)',
      description: '2.4 m storm surge, corridor sweep, NavIC RTK',
      config: { ...DEFAULT_SIMULATION_CONFIGS.cyclone },
    },
    {
      id: 'super-cyclone-surge',
      label: 'Super Cyclone Surge (210 km/h)',
      description: '4.1 m surge, lawnmower grid, 20 targets',
      config: {
        ...DEFAULT_SIMULATION_CONFIGS.cyclone,
        seed: 618420,
        windSpeedKmh: 210,
        stormSurgeM: 4.1,
        flightPattern: 'lawnmower',
        detectionCount: 20,
        frameCount: 14,
      },
    },
    {
      id: 'post-eye-orbit',
      label: 'Post-Eye Port Recon (125 km/h)',
      description: '1.4 m surge, circular orbit, Std GNSS test',
      config: {
        ...DEFAULT_SIMULATION_CONFIGS.cyclone,
        seed: 339150,
        windSpeedKmh: 125,
        stormSurgeM: 1.4,
        flightPattern: 'orbit',
        detectionCount: 12,
        sensorNoiseProfile: 'standard_gnss',
      },
    },
  ],
  earthquake: [
    {
      id: 'major-urban-quake',
      label: 'M 6.9 Urban Rupture (55% Collapse)',
      description: 'Lawnmower USAR grid, NavIC RTK, 14 targets',
      config: { ...DEFAULT_SIMULATION_CONFIGS.earthquake },
    },
    {
      id: 'catastrophic-m77',
      label: 'M 7.7 Catastrophic Quake (80% Collapse)',
      description: 'High rubble density, 20 targets, corridor sweep',
      config: {
        ...DEFAULT_SIMULATION_CONFIGS.earthquake,
        seed: 904512,
        magnitudeMw: 7.7,
        collapseDensityPct: 80,
        flightPattern: 'corridor',
        detectionCount: 20,
        frameCount: 14,
      },
    },
    {
      id: 'aftershock-orbit',
      label: 'M 5.9 Aftershock Inspection (25% Collapse)',
      description: 'Circular orbit over central blocks, Std GNSS',
      config: {
        ...DEFAULT_SIMULATION_CONFIGS.earthquake,
        seed: 512840,
        magnitudeMw: 5.9,
        collapseDensityPct: 25,
        flightPattern: 'orbit',
        detectionCount: 10,
        sensorNoiseProfile: 'standard_gnss',
      },
    },
  ],
};

export const FLOOD_SIMULATION_PRESETS = SIMULATION_PRESETS_BY_TYPE.flood;

/**
 * Deterministic seeded PRNG (Mulberry32) so generated scenarios are reproducible
 * and require zero external dependencies.
 */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randRange(rng: () => number, min: number, max: number): number {
  return min + rng() * (max - min);
}

/**
 * Generates synchronized UAV flight waypoints over any scenario AOI
 * according to the selected flight pattern ('corridor' | 'lawnmower' | 'orbit').
 */
function generateFlightWaypoints(
  pattern: SimulationConfig['flightPattern'],
  frameCount: number,
  center: [number, number],
  rng: () => number
): [number, number][] {
  const [cLat, cLon] = center;
  const waypoints: [number, number][] = [];

  for (let i = 0; i < frameCount; i++) {
    const t = i / Math.max(1, frameCount - 1);
    let lat = cLat;
    let lon = cLon;

    if (pattern === 'corridor') {
      if (t <= 0.65) {
        const u = t / 0.65;
        lat = cLat - 0.0072 + u * 0.0112;
        lon = cLon - 0.0108 + u * 0.0165;
      } else {
        const u = (t - 0.65) / 0.35;
        lat = cLat + 0.0040 - u * 0.0046;
        lon = cLon + 0.0057 - u * 0.0112;
      }
    } else if (pattern === 'lawnmower') {
      const passes = 3;
      const passPos = t * passes;
      const passIdx = Math.min(passes - 1, Math.floor(passPos));
      const withinPass = passPos - passIdx;
      const lonFrac = passIdx % 2 === 0 ? withinPass : 1 - withinPass;
      lat = cLat - 0.0058 + (passIdx / (passes - 1)) * 0.0114;
      lon = cLon - 0.0102 + lonFrac * 0.0204;
    } else {
      const angle = t * Math.PI * 1.85 - Math.PI * 0.75;
      const rLat = 0.0048;
      const rLon = 0.0064;
      lat = cLat + Math.sin(angle) * rLat;
      lon = cLon + Math.cos(angle) * rLon;
    }

    lat += randRange(rng, -0.00014, 0.00014);
    lon += randRange(rng, -0.00016, 0.00016);
    waypoints.push([Number(lat.toFixed(6)), Number(lon.toFixed(6))]);
  }

  return waypoints;
}

/**
 * Generates frame-by-frame UAV telemetry synchronized with waypoints, attitude,
 * NavIC GNSS fix quality, Edge GPU metrics, and ground-projected camera footprints.
 */
function generateSynchronizedFrames(
  waypoints: [number, number][],
  baseIso: string,
  config: SimulationConfig,
  groundElevationM: number,
  hardware: string,
  modelName: string,
  rng: () => number
): UavTelemetryFrame[] {
  const baseMs = Date.parse(baseIso);
  const baseAltM =
    config.flightPattern === 'lawnmower'
      ? 132
      : config.flightPattern === 'orbit'
      ? 110
      : 118;
  const basePitch = config.flightPattern === 'lawnmower' ? -58 : -48.0;
  const isRtk = config.sensorNoiseProfile === 'navic_rtk';

  return waypoints.map(([lat, lon], idx) => {
    const next = waypoints[Math.min(idx + 1, waypoints.length - 1)];
    const prev = waypoints[Math.max(idx - 1, 0)];
    const dLat = next[0] - prev[0];
    const dLon = next[1] - prev[1];
    const yawDeg = Number(
      (((Math.atan2(dLon, dLat) * 180) / Math.PI + 360) % 360).toFixed(1)
    );
    const windRollFactor =
      config.disasterType === 'cyclone'
        ? Math.max(1, config.windSpeedKmh / 110)
        : 1;
    const rollDeg = Number(
      (
        Math.sin(idx * 0.85) * 2.4 * windRollFactor +
        randRange(rng, -0.6, 0.6)
      ).toFixed(1)
    );
    const pitchDeg = Number(
      (basePitch + Math.cos(idx * 0.65) * 1.7 + randRange(rng, -0.5, 0.5)).toFixed(1)
    );
    const altM = Number(
      (baseAltM + Math.sin(idx * 0.55) * 3.8 + randRange(rng, -0.8, 0.8)).toFixed(1)
    );

    const latSpan = 0.00088 * (altM / 118);
    const lonSpan = 0.00118 * (altM / 118);
    const yawRad = (yawDeg * Math.PI) / 180;
    const cLat = lat + Math.cos(yawRad) * 0.00055;
    const cLon = lon + Math.sin(yawRad) * 0.00065;

    const t = idx / Math.max(1, waypoints.length - 1);
    const panX = Number(((0.5 - t) * 5.6).toFixed(2));
    const panY = Number((Math.sin(t * Math.PI) * 2.5 - 1.1).toFixed(2));
    const scale = Number((1.06 + Math.sin(t * Math.PI) * 0.045).toFixed(3));

    return {
      frameIndex: idx,
      timestamp: new Date(baseMs + idx * 5000).toISOString(),
      missionSeconds: idx * 5,
      gnss: {
        lat,
        lon,
        altM,
        groundElevationM,
        navicFixQuality: isRtk ? 'NavIC L5+S RTK-Fixed' : 'NavIC L5 Dual-Freq SPP',
        hdop: Number(
          (isRtk ? randRange(rng, 0.62, 0.86) : randRange(rng, 1.15, 1.65)).toFixed(2)
        ),
      },
      attitude: {
        rollDeg,
        pitchDeg,
        yawDeg,
      },
      viewportTransform: {
        scale,
        panX,
        panY,
      },
      edgeGpu: {
        hardware,
        modelName,
        quantization: 'TensorRT INT8',
        fps: Number(randRange(rng, 27.6, 31.2).toFixed(1)),
        latencyMs: Number(randRange(rng, 29.8, 35.6).toFixed(1)),
        gpuUtilPct: Math.round(randRange(rng, 72, 86)),
        powerWatts: Number(randRange(rng, 23.8, 27.9).toFixed(1)),
      },
      footprintBounds: [
        [Number((cLat + latSpan).toFixed(6)), Number((cLon - lonSpan).toFixed(6))],
        [Number((cLat + latSpan).toFixed(6)), Number((cLon + lonSpan).toFixed(6))],
        [Number((cLat - latSpan).toFixed(6)), Number((cLon + lonSpan).toFixed(6))],
        [Number((cLat - latSpan).toFixed(6)), Number((cLon - lonSpan).toFixed(6))],
      ],
    };
  });
}

// Helper to bind a detection to its closest UAV frame
function findClosestFrame(
  frames: UavTelemetryFrame[],
  lat: number,
  lon: number
): number {
  let bestIdx = 0;
  let bestDistSq = Infinity;
  for (let f = 0; f < frames.length; f++) {
    const dLat = frames[f].gnss.lat - lat;
    const dLon = frames[f].gnss.lon - lon;
    const dSq = dLat * dLat + dLon * dLon;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestIdx = f;
    }
  }
  return bestIdx;
}

// Visually grounded anchor templates for Flood
interface AnchorTemplate {
  object_class: ObjectClass;
  labelPrefix: string;
  zoneId: string;
  baseBox: { x: number; y: number; w: number; h: number };
  baseLat: number;
  baseLon: number;
  baseAlt: number;
  damageBySeverity: Record<'moderate' | 'severe' | 'catastrophic', DamageLevel>;
  notes: string;
  polygon?: [number, number][];
}

const FLOOD_ANCHOR_TEMPLATES: AnchorTemplate[] = [
  {
    object_class: 'person',
    labelPrefix: 'Stranded Rooftop Group A',
    zoneId: 'zone-fl-1',
    baseBox: { x: 582, y: 374, w: 128, h: 96 },
    baseLat: 17.00092,
    baseLon: 81.79685,
    baseAlt: 21.4,
    damageBySeverity: { moderate: 'Minor', severe: 'Severe', catastrophic: 'Severe' },
    notes: 'Civilians signaling from flat concrete terrace surrounded by turbid floodwater.',
  },
  {
    object_class: 'person',
    labelPrefix: 'Distress Tarp Rooftop Cluster',
    zoneId: 'zone-fl-1',
    baseBox: { x: 744, y: 194, w: 164, h: 96 },
    baseLat: 17.00188,
    baseLon: 81.79825,
    baseAlt: 23.1,
    damageBySeverity: { moderate: 'Severe', severe: 'Severe', catastrophic: 'Severe' },
    notes: 'High-visibility orange distress tarp deployed on terrace; urgent boat evacuation needed.',
  },
  {
    object_class: 'person',
    labelPrefix: 'Parapet Shelter Family',
    zoneId: 'zone-fl-1',
    baseBox: { x: 548, y: 334, w: 48, h: 48 },
    baseLat: 17.00058,
    baseLon: 81.79642,
    baseAlt: 20.8,
    damageBySeverity: { moderate: 'Minor', severe: 'Severe', catastrophic: 'Severe' },
    notes: 'Residents sheltering beside stairwell parapet above rising breach channel.',
  },
  {
    object_class: 'building',
    labelPrefix: 'Ward 4 Residential Concrete Block',
    zoneId: 'zone-fl-1',
    baseBox: { x: 474, y: 244, w: 348, h: 380 },
    baseLat: 17.00095,
    baseLon: 81.79695,
    baseAlt: 14.5,
    damageBySeverity: { moderate: 'Minor', severe: 'Submerged', catastrophic: 'Submerged' },
    notes: 'Ground floor inundated; upper terrace acting as improvised refuge.',
  },
  {
    object_class: 'building',
    labelPrefix: 'Primary Clinic Annex Structure',
    zoneId: 'zone-fl-1',
    baseBox: { x: 662, y: 136, w: 312, h: 266 },
    baseLat: 17.00192,
    baseLon: 81.79835,
    baseAlt: 14.8,
    damageBySeverity: { moderate: 'Minor', severe: 'Submerged', catastrophic: 'Collapsed' },
    notes: 'Multi-story clinic annex cut off by high-velocity breach water.',
  },
  {
    object_class: 'vehicle',
    labelPrefix: 'Submerged Sedan (Main Canal Rd)',
    zoneId: 'zone-fl-1',
    baseBox: { x: 468, y: 474, w: 84, h: 74 },
    baseLat: 16.99995,
    baseLon: 81.79590,
    baseAlt: 14.1,
    damageBySeverity: { moderate: 'Minor', severe: 'Submerged', catastrophic: 'Submerged' },
    notes: 'Passenger vehicle waterlogged up to roof pillars in flooded avenue.',
  },
  {
    object_class: 'vehicle',
    labelPrefix: 'Stranded Silver Hatchback',
    zoneId: 'zone-fl-1',
    baseBox: { x: 344, y: 558, w: 92, h: 96 },
    baseLat: 16.99945,
    baseLon: 81.79495,
    baseAlt: 14.0,
    damageBySeverity: { moderate: 'Minor', severe: 'Submerged', catastrophic: 'Submerged' },
    notes: 'Vehicle swept against concrete drainage curb.',
  },
  {
    object_class: 'vehicle',
    labelPrefix: 'Supply Box Truck (East Lane)',
    zoneId: 'zone-fl-2',
    baseBox: { x: 1028, y: 412, w: 92, h: 106 },
    baseLat: 17.00310,
    baseLon: 81.80120,
    baseAlt: 14.4,
    damageBySeverity: { moderate: 'Intact', severe: 'Minor', catastrophic: 'Submerged' },
    notes: 'Commercial transport immobilized in standing flood runoff.',
  },
  {
    object_class: 'vehicle',
    labelPrefix: 'Submerged White SUV',
    zoneId: 'zone-fl-2',
    baseBox: { x: 962, y: 544, w: 78, h: 86 },
    baseLat: 17.00240,
    baseLon: 81.80045,
    baseAlt: 14.2,
    damageBySeverity: { moderate: 'Minor', severe: 'Submerged', catastrophic: 'Submerged' },
    notes: 'SUV partially submerged at market lane intersection.',
  },
  {
    object_class: 'vehicle',
    labelPrefix: 'Stalled Utility Van (West Culvert)',
    zoneId: 'zone-fl-2',
    baseBox: { x: 204, y: 364, w: 70, h: 78 },
    baseLat: 16.99785,
    baseLon: 81.79245,
    baseAlt: 14.1,
    damageBySeverity: { moderate: 'Minor', severe: 'Severe', catastrophic: 'Submerged' },
    notes: 'Utility van stalled near overflow culvert.',
  },
  {
    object_class: 'person',
    labelPrefix: 'Embankment Watch Cluster',
    zoneId: 'zone-fl-2',
    baseBox: { x: 774, y: 514, w: 82, h: 82 },
    baseLat: 17.00445,
    baseLon: 81.80265,
    baseAlt: 16.5,
    damageBySeverity: { moderate: 'Minor', severe: 'Minor', catastrophic: 'Severe' },
    notes: 'Residents isolated from highway bridge requesting boat shuttle.',
  },
  {
    object_class: 'building',
    labelPrefix: 'Government School Shelter Annex',
    zoneId: 'zone-fl-2',
    baseBox: { x: 165, y: 120, w: 230, h: 175 },
    baseLat: 17.00510,
    baseLon: 81.80115,
    baseAlt: 16.2,
    damageBySeverity: { moderate: 'Intact', severe: 'Minor', catastrophic: 'Severe' },
    notes: 'School courtyard waterlogged; upper floor classrooms dry for staging.',
  },
  {
    object_class: 'building',
    labelPrefix: 'Power Substation Control House',
    zoneId: 'zone-fl-3',
    baseBox: { x: 35, y: 410, w: 185, h: 220 },
    baseLat: 16.99565,
    baseLon: 81.78920,
    baseAlt: 13.9,
    damageBySeverity: { moderate: 'Minor', severe: 'Severe', catastrophic: 'Submerged' },
    notes: 'Transformer yard flooded; South Ward power feeder isolated.',
  },
  {
    object_class: 'person',
    labelPrefix: 'South Ward Canal Hamlet Group',
    zoneId: 'zone-fl-3',
    baseBox: { x: 254, y: 448, w: 74, h: 72 },
    baseLat: 16.99515,
    baseLon: 81.78845,
    baseAlt: 17.2,
    damageBySeverity: { moderate: 'Minor', severe: 'Severe', catastrophic: 'Severe' },
    notes: 'Agricultural workers stranded beside flooded South Ward feeder road.',
  },
  {
    object_class: 'affected_area',
    labelPrefix: 'Breach Plume Inundation Zone Alpha',
    zoneId: 'zone-fl-1',
    baseBox: { x: 158, y: 388, w: 465, h: 312 },
    baseLat: 17.00120,
    baseLon: 81.79710,
    baseAlt: 14.0,
    damageBySeverity: { moderate: 'Severe', severe: 'Submerged', catastrophic: 'Submerged' },
    polygon: [
      [17.0042, 81.7932],
      [17.0046, 81.8002],
      [16.9986, 81.8006],
      [16.9982, 81.7936],
    ],
    notes: 'EOS-04 SAR dark specular backscatter confirms standing breach water across residential core.',
  },
  {
    object_class: 'affected_area',
    labelPrefix: 'South Embankment Runoff Basin',
    zoneId: 'zone-fl-3',
    baseBox: { x: 700, y: 420, w: 390, h: 270 },
    baseLat: 16.99540,
    baseLon: 81.78890,
    baseAlt: 13.8,
    damageBySeverity: { moderate: 'Minor', severe: 'Submerged', catastrophic: 'Submerged' },
    polygon: [
      [16.9978, 81.7852],
      [16.9976, 81.7924],
      [16.9928, 81.7920],
      [16.9931, 81.7848],
    ],
    notes: 'Overflow plume severing low-lying agricultural roads and substation access.',
  },
];

export function generateSimulatedFloodScenario(
  config: SimulationConfig
): DisasterScenario {
  const base = DISASTER_SCENARIOS.flood;
  const rng = createSeededRng(config.seed);

  const frameCount = Math.min(16, Math.max(8, config.frameCount));
  const targetCount = Math.min(24, Math.max(8, config.detectionCount));

  const severityMultiplier =
    config.floodSeverity === 'catastrophic'
      ? 1.38
      : config.floodSeverity === 'severe'
      ? 1.0
      : 0.68;

  const meanDepthM = Number(
    (1.65 * severityMultiplier + randRange(rng, -0.15, 0.2)).toFixed(2)
  );
  const floodedAreaSqKm = Number(
    (1.42 * severityMultiplier + randRange(rng, -0.1, 0.25)).toFixed(2)
  );
  const cloudCoverPct = Math.round(
    config.floodSeverity === 'catastrophic'
      ? randRange(rng, 42, 74)
      : config.floodSeverity === 'severe'
      ? randRange(rng, 22, 46)
      : randRange(rng, 8, 24)
  );
  const ndwiDelta = Number(
    Math.min(0.96, 0.62 * severityMultiplier + randRange(rng, 0.04, 0.14)).toFixed(2)
  );

  const severityLabel: PrePostDisasterMetadata['severityLabel'] =
    config.floodSeverity === 'catastrophic'
      ? 'Catastrophic'
      : config.floodSeverity === 'severe'
      ? 'Severe'
      : 'Moderate';

  const prePostMetadata: PrePostDisasterMetadata = {
    preAcquisitionUtc: '2026-07-28 05:12 UTC',
    postAcquisitionUtc: '2026-08-19 06:15 UTC',
    satellitePassId: `C3-EOS04-SIM-${String(config.seed).slice(-4)}`,
    cloudCoverPct,
    sarPolarization: 'C-Band HH + HV Dual-Pol',
    meanInundationDepthM: meanDepthM,
    floodedAreaSqKm,
    spectralNdwiDelta: ndwiDelta,
    simulationSeed: config.seed,
    flightPattern: config.flightPattern,
    severityLabel,
  };

  const waypoints = generateFlightWaypoints(
    config.flightPattern,
    frameCount,
    base.center,
    rng
  );
  const frames = generateSynchronizedFrames(
    waypoints,
    '2026-08-19T06:42:00Z',
    { ...config, disasterType: 'flood' },
    14.2,
    'Jetson Orin AGX 64GB',
    'YOLOv9-EO-Disaster',
    rng
  );

  const maxResidualAxis =
    config.sensorNoiseProfile === 'navic_rtk' ? 4.1 : 6.4;
  const detectionSeeds: DetectionSeed[] = [];

  for (let i = 0; i < targetCount; i++) {
    const template = FLOOD_ANCHOR_TEMPLATES[i % FLOOD_ANCHOR_TEMPLATES.length];
    const isExtraSynthetic = i >= FLOOD_ANCHOR_TEMPLATES.length;

    const latJitter = isExtraSynthetic
      ? randRange(rng, -0.0022, 0.0022)
      : randRange(rng, -0.00018, 0.00018);
    const lonJitter = isExtraSynthetic
      ? randRange(rng, -0.0028, 0.0028)
      : randRange(rng, -0.00022, 0.00022);
    const boxXJitter = isExtraSynthetic
      ? Math.round(randRange(rng, -110, 110))
      : Math.round(randRange(rng, -6, 6));
    const boxYJitter = isExtraSynthetic
      ? Math.round(randRange(rng, -65, 65))
      : Math.round(randRange(rng, -5, 5));

    const x = Math.max(24, Math.min(1140, template.baseBox.x + boxXJitter));
    const y = Math.max(28, Math.min(580, template.baseBox.y + boxYJitter));
    const w = Math.min(1250 - x, template.baseBox.w);
    const h = Math.min(690 - y, template.baseBox.h);

    const groundLat = Number((template.baseLat + latJitter).toFixed(6));
    const groundLon = Number((template.baseLon + lonJitter).toFixed(6));
    const bestFrameIdx = findClosestFrame(frames, groundLat, groundLon);

    const windowRadius = template.object_class === 'affected_area' ? frameCount : 3;
    const visibleFrames: number[] = [];
    for (let f = 0; f < frames.length; f++) {
      if (Math.abs(f - bestFrameIdx) <= windowRadius) visibleFrames.push(f);
    }

    let label = template.labelPrefix;
    if (template.object_class === 'person') {
      const basePersons =
        config.floodSeverity === 'catastrophic'
          ? Math.round(randRange(rng, 5, 11))
          : config.floodSeverity === 'severe'
          ? Math.round(randRange(rng, 3, 8))
          : Math.round(randRange(rng, 2, 5));
      label = `${template.labelPrefix}${isExtraSynthetic ? ' (Aux)' : ''} (${basePersons} persons)`;
    } else if (isExtraSynthetic) {
      label = `${template.labelPrefix} — Sector Ext #${i + 1}`;
    }

    detectionSeeds.push({
      object_id: `SIM-FL-${String(i + 1).padStart(3, '0')}`,
      object_class: template.object_class,
      label,
      zone_id: template.zoneId,
      frameIndex: bestFrameIdx,
      visibleFrames,
      bounding_box: { x, y, w, h },
      damage_level: template.damageBySeverity[config.floodSeverity],
      confidence: Number(randRange(rng, 0.85, 0.98).toFixed(2)),
      ground_truth: {
        lat: groundLat,
        lon: groundLon,
        alt: Number((template.baseAlt + randRange(rng, -0.4, 0.5)).toFixed(1)),
      },
      sensorResidualMeters: {
        east: Number(randRange(rng, -maxResidualAxis, maxResidualAxis).toFixed(2)),
        north: Number(randRange(rng, -maxResidualAxis, maxResidualAxis).toFixed(2)),
      },
      polygon: template.polygon,
      notes: `${template.notes} [Sim Depth ~${meanDepthM}m]`,
    });
  }

  const roadSegments: RoadSegment[] = base.roadSegments.map((seg) => {
    if (config.floodSeverity === 'moderate' && seg.id === 'R-8') {
      return { ...seg, status: 'passable', obstructionNote: undefined };
    }
    if (config.floodSeverity === 'catastrophic' && seg.id === 'R-4') {
      return {
        ...seg,
        status: 'partial',
        obstructionNote: '0.55m surge runoff; high-clearance NDRF rescue convoy only',
      };
    }
    return { ...seg };
  });

  const zones = base.zones.map((z) => ({
    ...z,
    isolationLevel: Math.min(
      99,
      Math.max(
        35,
        Math.round(
          z.isolationLevel *
            (config.floodSeverity === 'catastrophic'
              ? 1.08
              : config.floodSeverity === 'moderate'
              ? 0.84
              : 1.0)
        )
      )
    ),
    hazardSummary: `${severityLabel} inundation (${meanDepthM}m mean depth, ${floodedAreaSqKm} km² SAR extent); ${z.hazardSummary}`,
  }));

  return {
    ...base,
    title: `Godavari Flood Simulation — ${severityLabel} (${config.flightPattern.charAt(0).toUpperCase() + config.flightPattern.slice(1)})`,
    eventCode: `SIM-FL-${String(config.seed).slice(-4)}`,
    eventDate: prePostMetadata.postAcquisitionUtc,
    isSimulated: true,
    prePostMetadata,
    frames,
    detectionSeeds,
    roadSegments,
    zones,
  };
}

/**
 * Procedurally generates a synchronized Cyclone DisasterScenario parameterized
 * by wind speed (km/h), storm surge height (m), UAV flight pattern, and GNSS noise.
 */
export function generateSimulatedCycloneScenario(
  config: SimulationConfig
): DisasterScenario {
  const base = DISASTER_SCENARIOS.cyclone;
  const rng = createSeededRng(config.seed);

  const frameCount = Math.min(16, Math.max(8, config.frameCount));
  const targetCount = Math.min(24, Math.max(8, config.detectionCount));
  const windKmh = Math.min(240, Math.max(95, Math.round(config.windSpeedKmh)));
  const surgeM = Number(Math.min(5.0, Math.max(0.8, config.stormSurgeM)).toFixed(1));

  const severityLabel: PrePostDisasterMetadata['severityLabel'] =
    windKmh >= 185 || surgeM >= 3.2
      ? 'Catastrophic'
      : windKmh >= 140 || surgeM >= 2.0
      ? 'Severe'
      : 'Moderate';

  const floodedAreaSqKm = Number(
    (0.75 + surgeM * 0.52 + randRange(rng, -0.08, 0.16)).toFixed(2)
  );
  const cloudCoverPct = Math.round(
    Math.min(96, 48 + (windKmh - 90) * 0.34 + randRange(rng, -5, 6))
  );
  const ndwiDelta = Number(
    Math.min(0.95, 0.48 + surgeM * 0.11 + randRange(rng, 0.02, 0.08)).toFixed(2)
  );

  const prePostMetadata: PrePostDisasterMetadata = {
    preAcquisitionUtc: '2026-10-14 04:40 UTC',
    postAcquisitionUtc: '2026-10-27 11:40 UTC',
    satellitePassId: `RISAT2B-SIM-${String(config.seed).slice(-4)}`,
    cloudCoverPct,
    sarPolarization: 'X-Band StripMap HH/VV',
    meanInundationDepthM: surgeM,
    floodedAreaSqKm,
    spectralNdwiDelta: ndwiDelta,
    windSpeedKmh: windKmh,
    stormSurgeM: surgeM,
    simulationSeed: config.seed,
    flightPattern: config.flightPattern,
    severityLabel,
  };

  const waypoints = generateFlightWaypoints(
    config.flightPattern,
    frameCount,
    base.center,
    rng
  );
  const frames = generateSynchronizedFrames(
    waypoints,
    '2026-10-27T12:15:00Z',
    { ...config, disasterType: 'cyclone' },
    5.4,
    'Jetson Orin NX 16GB',
    'YOLOv9-EO-Storm',
    rng
  );

  const maxResidualAxis =
    config.sensorNoiseProfile === 'navic_rtk' ? 4.2 : 6.5;
  const templates = base.detectionSeeds;
  const detectionSeeds: DetectionSeed[] = [];

  for (let i = 0; i < targetCount; i++) {
    const seedTpl = templates[i % templates.length];
    const isExtra = i >= templates.length;

    const latJitter = isExtra
      ? randRange(rng, -0.0024, 0.0024)
      : randRange(rng, -0.0002, 0.0002);
    const lonJitter = isExtra
      ? randRange(rng, -0.0026, 0.0026)
      : randRange(rng, -0.0002, 0.0002);
    const boxXJitter = isExtra
      ? Math.round(randRange(rng, -110, 110))
      : Math.round(randRange(rng, -8, 8));
    const boxYJitter = isExtra
      ? Math.round(randRange(rng, -60, 60))
      : Math.round(randRange(rng, -6, 6));

    const x = Math.max(24, Math.min(1120, seedTpl.bounding_box.x + boxXJitter));
    const y = Math.max(28, Math.min(560, seedTpl.bounding_box.y + boxYJitter));
    const w = Math.min(1240 - x, seedTpl.bounding_box.w);
    const h = Math.min(685 - y, seedTpl.bounding_box.h);

    const groundLat = Number((seedTpl.ground_truth.lat + latJitter).toFixed(6));
    const groundLon = Number((seedTpl.ground_truth.lon + lonJitter).toFixed(6));
    const bestFrameIdx = findClosestFrame(frames, groundLat, groundLon);

    const windowRadius = seedTpl.object_class === 'affected_area' ? frameCount : 3;
    const visibleFrames: number[] = [];
    for (let f = 0; f < frames.length; f++) {
      if (Math.abs(f - bestFrameIdx) <= windowRadius) visibleFrames.push(f);
    }

    let label = seedTpl.label;
    if (seedTpl.object_class === 'person') {
      const cleanName = seedTpl.label.replace(/\s*\(\d+\s+persons?\)/i, '');
      const peopleCount =
        severityLabel === 'Catastrophic'
          ? Math.round(randRange(rng, 7, 14))
          : severityLabel === 'Severe'
          ? Math.round(randRange(rng, 4, 9))
          : Math.round(randRange(rng, 2, 5));
      label = `${cleanName}${isExtra ? ' (Surge Pocket)' : ''} (${peopleCount} persons)`;
    } else if (isExtra) {
      label = `${seedTpl.label} — Sector Ext #${i + 1}`;
    }

    let damageLevel: DamageLevel = seedTpl.damage_level;
    if (severityLabel === 'Catastrophic' && seedTpl.object_class === 'building') {
      damageLevel = surgeM >= 3.2 ? 'Submerged' : 'Collapsed';
    } else if (severityLabel === 'Moderate' && damageLevel === 'Severe') {
      damageLevel = 'Minor';
    }

    detectionSeeds.push({
      ...seedTpl,
      object_id: `SIM-CY-${String(i + 1).padStart(3, '0')}`,
      label,
      frameIndex: bestFrameIdx,
      visibleFrames,
      bounding_box: { x, y, w, h },
      damage_level: damageLevel,
      confidence: Number(randRange(rng, 0.86, 0.98).toFixed(2)),
      ground_truth: {
        lat: groundLat,
        lon: groundLon,
        alt: seedTpl.ground_truth.alt,
      },
      sensorResidualMeters: {
        east: Number(randRange(rng, -maxResidualAxis, maxResidualAxis).toFixed(2)),
        north: Number(randRange(rng, -maxResidualAxis, maxResidualAxis).toFixed(2)),
      },
      notes: `${seedTpl.notes} [Gusts ${windKmh} km/h · Surge ${surgeM} m]`,
    });
  }

  const roadSegments: RoadSegment[] = base.roadSegments.map((seg) => {
    if (surgeM >= 3.4 && seg.id === 'CY-R6') {
      return {
        ...seg,
        status: 'blocked',
        obstructionNote: `${surgeM}m saline surge + uprooted casuarina trees severing West Embankment`,
      };
    }
    if (windKmh <= 130 && seg.id === 'CY-R4') {
      return {
        ...seg,
        status: 'passable',
        obstructionNote: undefined,
      };
    }
    return { ...seg };
  });

  const zones = base.zones.map((z) => ({
    ...z,
    isolationLevel: Math.min(
      99,
      Math.max(
        30,
        Math.round(
          z.isolationLevel *
            (severityLabel === 'Catastrophic'
              ? 1.12
              : severityLabel === 'Moderate'
              ? 0.82
              : 1.0)
        )
      )
    ),
    hazardSummary: `${windKmh} km/h winds · ${surgeM} m storm surge (${severityLabel}); ${z.hazardSummary}`,
  }));

  return {
    ...base,
    title: `Paradip Cyclone Simulation — ${windKmh} km/h & ${surgeM} m Surge`,
    eventCode: `SIM-CY-${String(config.seed).slice(-4)}`,
    eventDate: prePostMetadata.postAcquisitionUtc,
    isSimulated: true,
    prePostMetadata,
    frames,
    detectionSeeds,
    roadSegments,
    zones,
  };
}

/**
 * Procedurally generates a synchronized Earthquake DisasterScenario parameterized
 * by Moment Magnitude (Mw), collapse density (%), UAV flight pattern, and GNSS noise.
 */
export function generateSimulatedEarthquakeScenario(
  config: SimulationConfig
): DisasterScenario {
  const base = DISASTER_SCENARIOS.earthquake;
  const rng = createSeededRng(config.seed);

  const frameCount = Math.min(16, Math.max(8, config.frameCount));
  const targetCount = Math.min(24, Math.max(8, config.detectionCount));
  const magnitudeMw = Number(
    Math.min(8.2, Math.max(5.2, config.magnitudeMw)).toFixed(1)
  );
  const collapsePct = Math.min(90, Math.max(10, Math.round(config.collapseDensityPct)));

  const severityLabel: PrePostDisasterMetadata['severityLabel'] =
    magnitudeMw >= 7.3 || collapsePct >= 70
      ? 'Catastrophic'
      : magnitudeMw >= 6.4 || collapsePct >= 40
      ? 'Severe'
      : 'Moderate';

  const affectedAreaSqKm = Number(
    (0.85 + (magnitudeMw - 5.0) * 0.48 + (collapsePct / 100) * 0.65).toFixed(2)
  );
  const coherenceDrop = Number(
    Math.min(0.97, 0.35 + (collapsePct / 100) * 0.58 + randRange(rng, -0.03, 0.04)).toFixed(2)
  );
  const cloudCoverPct = Math.round(randRange(rng, 4, 18));

  const prePostMetadata: PrePostDisasterMetadata = {
    preAcquisitionUtc: '2026-01-12 05:18 UTC',
    postAcquisitionUtc: '2026-01-26 03:22 UTC',
    satellitePassId: `C3-InSAR-SIM-${String(config.seed).slice(-4)}`,
    cloudCoverPct,
    sarPolarization: 'C-Band InSAR Coherence Pair',
    meanInundationDepthM: 0,
    floodedAreaSqKm: affectedAreaSqKm,
    spectralNdwiDelta: coherenceDrop,
    magnitudeMw,
    collapseDensityPct: collapsePct,
    simulationSeed: config.seed,
    flightPattern: config.flightPattern,
    severityLabel,
  };

  const waypoints = generateFlightWaypoints(
    config.flightPattern,
    frameCount,
    base.center,
    rng
  );
  const frames = generateSynchronizedFrames(
    waypoints,
    '2026-01-26T04:05:00Z',
    { ...config, disasterType: 'earthquake' },
    112.0,
    'Jetson Orin AGX 64GB',
    'YOLOv9-USAR-Thermal',
    rng
  );

  const maxResidualAxis =
    config.sensorNoiseProfile === 'navic_rtk' ? 4.0 : 6.3;
  const templates = base.detectionSeeds;
  const detectionSeeds: DetectionSeed[] = [];

  for (let i = 0; i < targetCount; i++) {
    const seedTpl = templates[i % templates.length];
    const isExtra = i >= templates.length;

    const latJitter = isExtra
      ? randRange(rng, -0.0022, 0.0022)
      : randRange(rng, -0.00018, 0.00018);
    const lonJitter = isExtra
      ? randRange(rng, -0.0024, 0.0024)
      : randRange(rng, -0.0002, 0.0002);
    const boxXJitter = isExtra
      ? Math.round(randRange(rng, -110, 110))
      : Math.round(randRange(rng, -8, 8));
    const boxYJitter = isExtra
      ? Math.round(randRange(rng, -60, 60))
      : Math.round(randRange(rng, -6, 6));

    const x = Math.max(24, Math.min(1120, seedTpl.bounding_box.x + boxXJitter));
    const y = Math.max(28, Math.min(560, seedTpl.bounding_box.y + boxYJitter));
    const w = Math.min(1240 - x, seedTpl.bounding_box.w);
    const h = Math.min(685 - y, seedTpl.bounding_box.h);

    const groundLat = Number((seedTpl.ground_truth.lat + latJitter).toFixed(6));
    const groundLon = Number((seedTpl.ground_truth.lon + lonJitter).toFixed(6));
    const bestFrameIdx = findClosestFrame(frames, groundLat, groundLon);

    const windowRadius = seedTpl.object_class === 'affected_area' ? frameCount : 3;
    const visibleFrames: number[] = [];
    for (let f = 0; f < frames.length; f++) {
      if (Math.abs(f - bestFrameIdx) <= windowRadius) visibleFrames.push(f);
    }

    let label = seedTpl.label;
    if (seedTpl.object_class === 'person') {
      const cleanName = seedTpl.label.replace(/\s*\(\d+\s+persons?\)/i, '');
      const peopleCount =
        severityLabel === 'Catastrophic'
          ? Math.round(randRange(rng, 8, 16))
          : severityLabel === 'Severe'
          ? Math.round(randRange(rng, 5, 11))
          : Math.round(randRange(rng, 2, 6));
      label = `${cleanName}${isExtra ? ' (Rubble Void)' : ''} (${peopleCount} persons)`;
    } else if (isExtra) {
      label = `${seedTpl.label} — Block #${i + 1}`;
    }

    let damageLevel: DamageLevel = seedTpl.damage_level;
    if (seedTpl.object_class === 'building' && seedTpl.zone_id !== 'zone-eq-2') {
      damageLevel =
        collapsePct >= 60
          ? 'Collapsed'
          : collapsePct >= 35
          ? 'Severe'
          : 'Minor';
    }

    detectionSeeds.push({
      ...seedTpl,
      object_id: `SIM-EQ-${String(i + 1).padStart(3, '0')}`,
      label,
      frameIndex: bestFrameIdx,
      visibleFrames,
      bounding_box: { x, y, w, h },
      damage_level: damageLevel,
      confidence: Number(randRange(rng, 0.87, 0.98).toFixed(2)),
      ground_truth: {
        lat: groundLat,
        lon: groundLon,
        alt: seedTpl.ground_truth.alt,
      },
      sensorResidualMeters: {
        east: Number(randRange(rng, -maxResidualAxis, maxResidualAxis).toFixed(2)),
        north: Number(randRange(rng, -maxResidualAxis, maxResidualAxis).toFixed(2)),
      },
      notes: `${seedTpl.notes} [Mw ${magnitudeMw} · Collapse Density ${collapsePct}%]`,
    });
  }

  const roadSegments: RoadSegment[] = base.roadSegments.map((seg) => {
    if (collapsePct >= 75 && seg.id === 'EQ-R4') {
      return {
        ...seg,
        status: 'partial',
        obstructionNote: 'Fallen parapet masonry narrowing Stadium–East Annex lane',
      };
    }
    if (magnitudeMw <= 6.0 && seg.id === 'EQ-R8') {
      return {
        ...seg,
        status: 'partial',
        obstructionNote: 'Light facade debris; passable by USAR vehicles',
      };
    }
    return { ...seg };
  });

  const zones = base.zones.map((z) => ({
    ...z,
    isolationLevel: Math.min(
      99,
      Math.max(
        25,
        Math.round(
          z.isolationLevel *
            (severityLabel === 'Catastrophic'
              ? 1.12
              : severityLabel === 'Moderate'
              ? 0.8
              : 1.0)
        )
      )
    ),
    hazardSummary: `M ${magnitudeMw} rupture (${collapsePct}% collapse density, InSAR coherence loss ${coherenceDrop}); ${z.hazardSummary}`,
  }));

  return {
    ...base,
    title: `Bhuj Seismic Simulation — M ${magnitudeMw} (${collapsePct}% Collapse Density)`,
    eventCode: `SIM-EQ-${String(config.seed).slice(-4)}`,
    eventDate: prePostMetadata.postAcquisitionUtc,
    isSimulated: true,
    prePostMetadata,
    frames,
    detectionSeeds,
    roadSegments,
    zones,
  };
}

/**
 * Unified dispatcher generating a synchronized DisasterScenario for Flood,
 * Cyclone, or Earthquake.
 */
export function generateSimulatedScenario(
  config: SimulationConfig
): DisasterScenario {
  if (config.disasterType === 'cyclone') {
    return generateSimulatedCycloneScenario(config);
  }
  if (config.disasterType === 'earthquake') {
    return generateSimulatedEarthquakeScenario(config);
  }
  return generateSimulatedFloodScenario(config);
}
