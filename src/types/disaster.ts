export type DisasterType = 'flood' | 'cyclone' | 'earthquake';

export type ObjectClass = 'person' | 'vehicle' | 'building' | 'affected_area';

export type DamageLevel =
  | 'Intact'
  | 'Minor'
  | 'Severe'
  | 'Submerged'
  | 'Collapsed';

export type RoadStatus = 'passable' | 'partial' | 'blocked';

export type FacilityType = 'hospital' | 'shelter' | 'relief_camp' | 'ndrf_base';

export type ResourceType =
  | 'rescue_boat'
  | 'ambulance'
  | 'ndrf_team'
  | 'medical_unit'
  | 'recon_drone'
  | 'heavy_crane';

export interface CameraIntrinsics {
  focalLengthMm: number;
  sensorWidthMm: number;
  sensorHeightMm: number;
  imageWidthPx: number;
  imageHeightPx: number;
}

export interface UavTelemetryFrame {
  frameIndex: number;
  timestamp: string; // ISO UTC string
  missionSeconds: number;
  gnss: {
    lat: number;
    lon: number;
    altM: number; // Above ground level (AGL) in meters
    groundElevationM: number;
    navicFixQuality: string;
    hdop: number;
  };
  attitude: {
    rollDeg: number;
    pitchDeg: number; // Negative = pitching down toward ground (e.g. -48 deg)
    yawDeg: number; // Heading clockwise from North
  };
  viewportTransform: {
    scale: number;
    panX: number; // percentage offset for smooth camera pan simulation
    panY: number;
  };
  edgeGpu: {
    hardware: string;
    modelName: string;
    quantization: string;
    fps: number;
    latencyMs: number;
    gpuUtilPct: number;
    powerWatts: number;
  };
  footprintBounds: [number, number][]; // 4-corner polygon in [lat, lon]
}

export interface BoundingBox {
  x: number; // pixels in 1280x720 frame
  y: number;
  w: number;
  h: number;
}

export interface DetectionSeed {
  object_id: string;
  object_class: ObjectClass;
  label: string;
  zone_id: string;
  frameIndex: number;
  visibleFrames: number[];
  bounding_box: BoundingBox;
  damage_level: DamageLevel;
  confidence: number;
  ground_truth: {
    lat: number;
    lon: number;
    alt: number;
  };
  /** Small deterministic sensor calibration residual (meters) simulating real NavIC + IMU noise */
  sensorResidualMeters: {
    east: number;
    north: number;
  };
  polygon?: [number, number][]; // For affected_area zones
  notes: string;
}

export interface GeoreferencedDetection extends DetectionSeed {
  latitude: number;
  longitude: number;
  altitude: number;
  timestamp: string;
  positional_error_m: number;
  delta_east_m: number;
  delta_north_m: number;
  projectionTrace: {
    pixelCenter: [number, number];
    cameraRay: [number, number, number];
    enuOffsetM: [number, number];
    slantRangeM: number;
    uavLat: number;
    uavLon: number;
    uavAltM: number;
    pitchDeg: number;
    yawDeg: number;
    rollDeg: number;
  };
}

export interface RoadNode {
  id: string;
  name: string;
  lat: number;
  lon: number;
}

export interface RoadSegment {
  id: string;
  name: string;
  from: string;
  to: string;
  status: RoadStatus;
  lengthKm: number;
  coordinates: [number, number][];
  obstructionNote?: string;
}

export interface CriticalFacility {
  id: string;
  name: string;
  type: FacilityType;
  lat: number;
  lon: number;
  nodeId: string;
  capacity: number;
  occupancy: number;
  operationalStatus: 'Operational' | 'Limited' | 'Isolated';
}

export interface PopulationCluster {
  id: string;
  name: string;
  lat: number;
  lon: number;
  radiusM: number;
  estimatedPopulation: number;
  densityPerSqKm: number;
  riskIndex: number; // 0 to 1
}

export interface ResponseResource {
  id: string;
  type: ResourceType;
  label: string;
  baseId: string;
  baseName: string;
  totalUnits: number;
  availableUnits: number;
  deployedUnits: number;
  speedKmh: number;
}

export interface PriorityZone {
  id: string;
  name: string;
  sectorCode: string;
  center: [number, number];
  radiusM: number;
  targetNodeId: string;
  polygon: [number, number][];
  facilityCriticality: number; // 0-100
  isolationLevel: number; // 0-100
  hazardSummary: string;
}

export interface PrePostDisasterMetadata {
  preAcquisitionUtc: string;
  postAcquisitionUtc: string;
  satellitePassId: string;
  cloudCoverPct: number;
  sarPolarization: string;
  meanInundationDepthM: number;
  floodedAreaSqKm: number;
  spectralNdwiDelta: number;
  windSpeedKmh?: number;
  stormSurgeM?: number;
  magnitudeMw?: number;
  collapseDensityPct?: number;
  simulationSeed?: number;
  flightPattern?: 'corridor' | 'lawnmower' | 'orbit';
  severityLabel?: 'Moderate' | 'Severe' | 'Catastrophic';
}

export interface SimulationConfig {
  disasterType: DisasterType;
  seed: number;
  floodSeverity: 'moderate' | 'severe' | 'catastrophic';
  /** Cyclone parameters */
  windSpeedKmh: number;
  stormSurgeM: number;
  /** Earthquake parameters */
  magnitudeMw: number;
  collapseDensityPct: number;
  flightPattern: 'corridor' | 'lawnmower' | 'orbit';
  detectionCount: number;
  sensorNoiseProfile: 'navic_rtk' | 'standard_gnss';
  frameCount: number;
}

export interface CustomHazardPin {
  id: string;
  lat: number;
  lon: number;
  label: string;
  severity: 'High' | 'Critical';
  radiusM: number;
  affectedRoadId?: string;
  createdAt: string;
}

export interface PlanDispatchState {
  status: 'pending' | 'approved' | 'dispatched';
  dispatchedAt?: string;
  dispatchedAtMissionMin?: number;
}

export interface DisasterScenario {
  id: DisasterType;
  title: string;
  region: string;
  eventCode: string;
  eventDate: string;
  isSimulated?: boolean;
  prePostMetadata?: PrePostDisasterMetadata;
  satelliteSources: {
    optical: string;
    sar: string;
    hyperspectral: string;
    uavPlatform: string;
  };
  center: [number, number];
  zoom: number;
  imageBounds: [[number, number], [number, number]]; // [[south, west], [north, east]]
  imagery: {
    preOptical: string;
    postOptical: string;
    sarBackscatter: string;
    uavFeed: string;
    uavFilterCss?: string;
    preFilterCss?: string;
    sarFilterCss?: string;
  };
  cameraIntrinsics: CameraIntrinsics;
  frames: UavTelemetryFrame[];
  detectionSeeds: DetectionSeed[];
  roadNodes: RoadNode[];
  roadSegments: RoadSegment[];
  facilities: CriticalFacility[];
  populationClusters: PopulationCluster[];
  initialResources: ResponseResource[];
  zones: PriorityZone[];
  hyperspectralHotspots: {
    lat: number;
    lon: number;
    radiusM: number;
    ndwiOrDamageIndex: number;
    classification: string;
  }[];
}

export interface LayerVisibility {
  postOptical: boolean;
  preOpticalCompare: boolean;
  compareSplitPct: number;
  sarOverlay: boolean;
  sarOpacity: number;
  hyperspectralOverlay: boolean;
  roads: boolean;
  populationHeatmap: boolean;
  facilities: boolean;
  responseRoutes: boolean;
  uavFlightPath: boolean;
  detections: {
    person: boolean;
    vehicle: boolean;
    building: boolean;
    affected_area: boolean;
  };
}

export interface ComputedRoute {
  routeId: string;
  fromFacilityId: string;
  fromFacilityName: string;
  toZoneId: string;
  nodeIds: string[];
  coordinates: [number, number][];
  distanceKm: number;
  etaMinutes: number;
  avoidsBlockedSegments: string[];
  usesPartialSegments: boolean;
}

export interface AgentHandoffPayload {
  schemaName: string;
  summary: string;
  fields: Record<string, string | number>;
}

export interface AgentStepTrace {
  agentId: string;
  stepNumber: number;
  name: string;
  role: string;
  status: 'pending' | 'processing' | 'success';
  durationMs: number;
  inputs: string[];
  reasoning: string[];
  traceLogs: { timeOffsetMs: number; message: string }[];
  outputs: string[];
  recommendationSummary: string;
  handoffTo: string | null;
  handoffPayload: AgentHandoffPayload | null;
}

export interface ResourceAllocationItem {
  resourceType: ResourceType;
  label: string;
  quantity: number;
  fromBaseId: string;
  fromBaseName: string;
}

export interface ExplainableResponsePlan {
  planId: string;
  zoneId: string;
  zoneName: string;
  sectorCode: string;
  priorityScore: number; // 0-100
  urgency: 'Critical' | 'High' | 'Elevated';
  detectedPersons: number;
  damagedBuildings: number;
  strandedVehicles: number;
  nearestHospital: {
    name: string;
    distanceKm: number;
    status: string;
  };
  recommendedAction: string;
  allocations: ResourceAllocationItem[];
  route: ComputedRoute | null;
  explanation: string;
  reasoningFactors: {
    label: string;
    value: string;
    weightPct: number;
  }[];
  status: 'pending' | 'approved' | 'dispatched';
  dispatchedAt?: string;
  dispatchedAtMissionMin?: number;
}

export interface AccuracyMetrics {
  meanErrorM: number;
  rmseM: number;
  maxErrorM: number;
  minErrorM: number;
  p90ErrorM: number;
  passThresholdM: number;
  passed: boolean;
  sampleCount: number;
  byClass: Record<ObjectClass, { count: number; meanErrorM: number }>;
  histogramBins: { label: string; min: number; max: number; count: number }[];
}
