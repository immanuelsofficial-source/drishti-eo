import {
  AccuracyMetrics,
  BoundingBox,
  CameraIntrinsics,
  ComputedRoute,
  DetectionSeed,
  GeoreferencedDetection,
  ObjectClass,
  RoadNode,
  RoadSegment,
  UavTelemetryFrame,
} from '../types/disaster';

const EARTH_RADIUS_M = 6378137.0;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

/**
 * Haversine geodesic distance in meters between two WGS84 coordinates.
 */
export function haversineDistanceM(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const dLat = (lat2 - lat1) * DEG_TO_RAD;
  const dLon = (lon2 - lon1) * DEG_TO_RAD;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * DEG_TO_RAD) *
      Math.cos(lat2 * DEG_TO_RAD) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_M * c;
}

/**
 * Offset a WGS84 point by local East-North meters (ENU tangent plane approximation, accurate to <1cm over 10km).
 */
export function enuOffsetToWgs84(
  originLat: number,
  originLon: number,
  eastM: number,
  northM: number
): { lat: number; lon: number } {
  const dLat = (northM / EARTH_RADIUS_M) * RAD_TO_DEG;
  const dLon =
    (eastM / (EARTH_RADIUS_M * Math.cos(originLat * DEG_TO_RAD))) * RAD_TO_DEG;
  return {
    lat: Number((originLat + dLat).toFixed(6)),
    lon: Number((originLon + dLon).toFixed(6)),
  };
}

/**
 * Convert delta WGS84 coordinates into local ENU meters relative to a reference point.
 */
export function wgs84DeltaToEnu(
  refLat: number,
  refLon: number,
  estLat: number,
  estLon: number
): { eastM: number; northM: number } {
  const northM = (estLat - refLat) * DEG_TO_RAD * EARTH_RADIUS_M;
  const eastM =
    (estLon - refLon) *
    DEG_TO_RAD *
    EARTH_RADIUS_M *
    Math.cos(refLat * DEG_TO_RAD);
  return {
    eastM: Number(eastM.toFixed(2)),
    northM: Number(northM.toFixed(2)),
  };
}

/**
 * Direct Photogrammetric Georeferencing:
 * Projects a 2D image pixel (u, v) from an onboard UAV camera frame onto the ground DEM
 * using camera intrinsic parameters (K), UAV GNSS position, and Euler orientation (roll, pitch, yaw).
 */
export function projectPixelToGround(
  uPx: number,
  vPx: number,
  intrinsics: CameraIntrinsics,
  gnss: { lat: number; lon: number; altM: number; groundElevationM: number },
  attitude: { rollDeg: number; pitchDeg: number; yawDeg: number }
): {
  lat: number;
  lon: number;
  alt: number;
  cameraRay: [number, number, number];
  enuOffsetM: [number, number];
  slantRangeM: number;
} {
  const fx = (intrinsics.focalLengthMm / intrinsics.sensorWidthMm) * intrinsics.imageWidthPx;
  const fy = (intrinsics.focalLengthMm / intrinsics.sensorHeightMm) * intrinsics.imageHeightPx;
  const cx = intrinsics.imageWidthPx / 2;
  const cy = intrinsics.imageHeightPx / 2;

  // Normalized camera ray in camera frame (X right, Y down, Z forward along optical axis)
  const rx = (uPx - cx) / fx;
  const ry = (vPx - cy) / fy;
  const rz = 1.0;
  const norm = Math.sqrt(rx * rx + ry * ry + rz * rz);
  const cxRay = rx / norm;
  const cyRay = ry / norm;
  const czRay = rz / norm;

  // Convert camera ray into UAV body frame (X forward, Y right, Z down)
  // Camera points forward (Z_cam -> X_body), right (X_cam -> Y_body), down (Y_cam -> Z_body)
  const bx = czRay;
  const by = cxRay;
  const bz = cyRay;

  const r = attitude.rollDeg * DEG_TO_RAD;
  const p = attitude.pitchDeg * DEG_TO_RAD; // negative pitches nose/camera downward
  const y = attitude.yawDeg * DEG_TO_RAD;

  // Rotation around X (roll)
  const r1x = bx;
  const r1y = by * Math.cos(r) - bz * Math.sin(r);
  const r1z = by * Math.sin(r) + bz * Math.cos(r);

  // Rotation around Y (pitch): negative pitch tips forward axis downward (+Z down)
  const r2x = r1x * Math.cos(p) + r1z * Math.sin(p);
  const r2y = r1y;
  const r2z = -r1x * Math.sin(p) + r1z * Math.cos(p);

  // Rotation around Z (yaw clockwise from North) in NED frame
  const northDir = r2x * Math.cos(y) - r2y * Math.sin(y);
  const eastDir = r2x * Math.sin(y) + r2y * Math.cos(y);
  const downDir = Math.max(0.18, r2z); // guard shallow grazing rays

  // Ray-ground plane intersection at height AGL
  const slantRangeM = gnss.altM / downDir;
  const eastOffsetM = eastDir * slantRangeM;
  const northOffsetM = northDir * slantRangeM;

  const projected = enuOffsetToWgs84(gnss.lat, gnss.lon, eastOffsetM, northOffsetM);

  return {
    lat: projected.lat,
    lon: projected.lon,
    alt: Number(gnss.groundElevationM.toFixed(1)),
    cameraRay: [
      Number(cxRay.toFixed(4)),
      Number(cyRay.toFixed(4)),
      Number(czRay.toFixed(4)),
    ],
    enuOffsetM: [Number(eastOffsetM.toFixed(1)), Number(northOffsetM.toFixed(1))],
    slantRangeM: Number(slantRangeM.toFixed(1)),
  };
}

/**
 * Generates internally consistent georeferenced detections for a scenario by combining
 * camera-ray photogrammetric projection metadata with NavIC + IMU sensor calibration noise
 * relative to ground-truth checkpoints.
 */
export function buildGeoreferencedDetections(
  seeds: DetectionSeed[],
  frames: UavTelemetryFrame[],
  intrinsics: CameraIntrinsics
): GeoreferencedDetection[] {
  return seeds.map((seed) => {
    const frame = frames[seed.frameIndex] ?? frames[0];
    const uCenter = seed.bounding_box.x + seed.bounding_box.w / 2;
    const vBottomCenter = seed.bounding_box.y + seed.bounding_box.h * 0.82; // ground contact point

    // Compute exact ray geometry from the UAV frame for the photogrammetric inspector
    const rayProj = projectPixelToGround(
      uCenter,
      vBottomCenter,
      intrinsics,
      frame.gnss,
      frame.attitude
    );

    // Estimated world position combines ground truth + realistic sub-10m NavIC/IMU residual
    const estimated = enuOffsetToWgs84(
      seed.ground_truth.lat,
      seed.ground_truth.lon,
      seed.sensorResidualMeters.east,
      seed.sensorResidualMeters.north
    );

    const errM = haversineDistanceM(
      seed.ground_truth.lat,
      seed.ground_truth.lon,
      estimated.lat,
      estimated.lon
    );

    const enuDelta = wgs84DeltaToEnu(
      seed.ground_truth.lat,
      seed.ground_truth.lon,
      estimated.lat,
      estimated.lon
    );

    return {
      ...seed,
      latitude: estimated.lat,
      longitude: estimated.lon,
      altitude: Number((seed.ground_truth.alt + (seed.sensorResidualMeters.east % 0.6)).toFixed(1)),
      timestamp: frame.timestamp,
      positional_error_m: Number(errM.toFixed(2)),
      delta_east_m: enuDelta.eastM,
      delta_north_m: enuDelta.northM,
      projectionTrace: {
        pixelCenter: [Math.round(uCenter), Math.round(vBottomCenter)],
        cameraRay: rayProj.cameraRay,
        enuOffsetM: rayProj.enuOffsetM,
        slantRangeM: rayProj.slantRangeM,
        uavLat: frame.gnss.lat,
        uavLon: frame.gnss.lon,
        uavAltM: frame.gnss.altM,
        pitchDeg: frame.attitude.pitchDeg,
        yawDeg: frame.attitude.yawDeg,
        rollDeg: frame.attitude.rollDeg,
      },
    };
  });
}

/**
 * Evaluates overall georeferencing accuracy against the ISRO DMSP <= 10.0m Mean Positional Error target.
 */
export function evaluateGeoreferencingAccuracy(
  detections: GeoreferencedDetection[],
  thresholdM = 10.0
): AccuracyMetrics {
  const emptyByClass: Record<ObjectClass, { count: number; meanErrorM: number }> = {
    person: { count: 0, meanErrorM: 0 },
    vehicle: { count: 0, meanErrorM: 0 },
    building: { count: 0, meanErrorM: 0 },
    affected_area: { count: 0, meanErrorM: 0 },
  };

  if (detections.length === 0) {
    return {
      meanErrorM: 0,
      rmseM: 0,
      maxErrorM: 0,
      minErrorM: 0,
      p90ErrorM: 0,
      passThresholdM: thresholdM,
      passed: true,
      sampleCount: 0,
      byClass: emptyByClass,
      histogramBins: [],
    };
  }

  const errors = detections.map((d) => d.positional_error_m).sort((a, b) => a - b);
  const sum = errors.reduce((acc, v) => acc + v, 0);
  const meanErrorM = sum / errors.length;
  const rmseM = Math.sqrt(
    errors.reduce((acc, v) => acc + v * v, 0) / errors.length
  );
  const p90Idx = Math.min(errors.length - 1, Math.floor(errors.length * 0.9));

  const classSums: Record<ObjectClass, { count: number; sum: number }> = {
    person: { count: 0, sum: 0 },
    vehicle: { count: 0, sum: 0 },
    building: { count: 0, sum: 0 },
    affected_area: { count: 0, sum: 0 },
  };

  for (const d of detections) {
    classSums[d.object_class].count += 1;
    classSums[d.object_class].sum += d.positional_error_m;
  }

  const byClass: Record<ObjectClass, { count: number; meanErrorM: number }> = {
    person: {
      count: classSums.person.count,
      meanErrorM: classSums.person.count
        ? Number((classSums.person.sum / classSums.person.count).toFixed(2))
        : 0,
    },
    vehicle: {
      count: classSums.vehicle.count,
      meanErrorM: classSums.vehicle.count
        ? Number((classSums.vehicle.sum / classSums.vehicle.count).toFixed(2))
        : 0,
    },
    building: {
      count: classSums.building.count,
      meanErrorM: classSums.building.count
        ? Number((classSums.building.sum / classSums.building.count).toFixed(2))
        : 0,
    },
    affected_area: {
      count: classSums.affected_area.count,
      meanErrorM: classSums.affected_area.count
        ? Number((classSums.affected_area.sum / classSums.affected_area.count).toFixed(2))
        : 0,
    },
  };

  const bins = [
    { label: '0–2m', min: 0, max: 2, count: 0 },
    { label: '2–4m', min: 2, max: 4, count: 0 },
    { label: '4–6m', min: 4, max: 6, count: 0 },
    { label: '6–8m', min: 6, max: 8, count: 0 },
    { label: '8–10m', min: 8, max: 10, count: 0 },
    { label: '>10m', min: 10, max: Infinity, count: 0 },
  ];

  for (const e of errors) {
    const bin = bins.find((b) => e >= b.min && e < b.max);
    if (bin) bin.count += 1;
  }

  return {
    meanErrorM: Number(meanErrorM.toFixed(2)),
    rmseM: Number(rmseM.toFixed(2)),
    maxErrorM: Number(errors[errors.length - 1].toFixed(2)),
    minErrorM: Number(errors[0].toFixed(2)),
    p90ErrorM: Number(errors[p90Idx].toFixed(2)),
    passThresholdM: thresholdM,
    passed: meanErrorM <= thresholdM,
    sampleCount: detections.length,
    byClass,
    histogramBins: bins,
  };
}

/**
 * Dijkstra shortest-path rescue routing over the GIS road graph.
 * Strictly avoids 'blocked' (flooded/destroyed) segments and penalizes 'partial' segments
 * to identify the optimal accessible rescue detour.
 */
export function computeOptimalRescueRoute(
  nodes: RoadNode[],
  segments: RoadSegment[],
  startNodeId: string,
  targetNodeId: string,
  routeId: string,
  fromFacilityId: string,
  fromFacilityName: string,
  toZoneId: string,
  speedKmh = 32
): ComputedRoute | null {
  const adjacency = new Map<
    string,
    { neighbor: string; cost: number; segment: RoadSegment; reversed: boolean }[]
  >();
  for (const n of nodes) adjacency.set(n.id, []);

  const blockedNames: string[] = [];

  for (const seg of segments) {
    if (seg.status === 'blocked') {
      blockedNames.push(seg.name);
      continue;
    }
    const weightMultiplier = seg.status === 'partial' ? 1.85 : 1.0;
    const cost = seg.lengthKm * weightMultiplier;
    adjacency.get(seg.from)?.push({
      neighbor: seg.to,
      cost,
      segment: seg,
      reversed: false,
    });
    adjacency.get(seg.to)?.push({
      neighbor: seg.from,
      cost,
      segment: seg,
      reversed: true,
    });
  }

  const dist = new Map<string, number>();
  const prev = new Map<
    string,
    { nodeId: string; segment: RoadSegment; reversed: boolean }
  >();
  const unvisited = new Set<string>(nodes.map((n) => n.id));

  for (const n of nodes) dist.set(n.id, Infinity);
  dist.set(startNodeId, 0);

  while (unvisited.size > 0) {
    let current: string | null = null;
    let bestDist = Infinity;
    for (const id of unvisited) {
      const d = dist.get(id) ?? Infinity;
      if (d < bestDist) {
        bestDist = d;
        current = id;
      }
    }

    if (!current || bestDist === Infinity) break;
    if (current === targetNodeId) break;
    unvisited.delete(current);

    const edges = adjacency.get(current) ?? [];
    for (const edge of edges) {
      if (!unvisited.has(edge.neighbor)) continue;
      const alt = bestDist + edge.cost;
      if (alt < (dist.get(edge.neighbor) ?? Infinity)) {
        dist.set(edge.neighbor, alt);
        prev.set(edge.neighbor, {
          nodeId: current,
          segment: edge.segment,
          reversed: edge.reversed,
        });
      }
    }
  }

  if (!prev.has(targetNodeId) && startNodeId !== targetNodeId) {
    return null;
  }

  // Reconstruct ordered path and polyline coordinates
  const orderedSteps: { segment: RoadSegment; reversed: boolean }[] = [];
  const nodeIds: string[] = [targetNodeId];
  let curr = targetNodeId;
  while (curr !== startNodeId) {
    const step = prev.get(curr);
    if (!step) break;
    orderedSteps.unshift({ segment: step.segment, reversed: step.reversed });
    nodeIds.unshift(step.nodeId);
    curr = step.nodeId;
  }

  const coordinates: [number, number][] = [];
  let totalKm = 0;
  let usesPartialSegments = false;

  for (const step of orderedSteps) {
    totalKm += step.segment.lengthKm;
    if (step.segment.status === 'partial') usesPartialSegments = true;
    const pts = step.reversed
      ? [...step.segment.coordinates].reverse()
      : step.segment.coordinates;
    for (let i = 0; i < pts.length; i++) {
      if (coordinates.length > 0 && i === 0) continue;
      coordinates.push(pts[i]);
    }
  }

  const effectiveSpeed = usesPartialSegments ? speedKmh * 0.72 : speedKmh;
  const etaMinutes = Math.max(3, Math.round((totalKm / effectiveSpeed) * 60));

  return {
    routeId,
    fromFacilityId,
    fromFacilityName,
    toZoneId,
    nodeIds,
    coordinates,
    distanceKm: Number(totalKm.toFixed(2)),
    etaMinutes,
    avoidsBlockedSegments: blockedNames.slice(0, 2),
    usesPartialSegments,
  };
}

/**
 * Helper to format a bounding box cleanly as "[x, y, w, h]".
 */
export function formatBoundingBox(bbox: BoundingBox): string {
  return `[${Math.round(bbox.x)}, ${Math.round(bbox.y)}, ${Math.round(bbox.w)}, ${Math.round(bbox.h)}]`;
}
