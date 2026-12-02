import { DisasterScenario, GeoreferencedDetection } from '../types/disaster';
import { formatBoundingBox } from './georeferencing';

/**
 * Generates an RFC 7946 compliant GeoJSON FeatureCollection for the filtered detections
 * and triggers a browser download.
 */
export function downloadDetectionsGeoJSON(
  detections: GeoreferencedDetection[],
  scenario: DisasterScenario
): void {
  const features = detections.map((det) => {
    const isPolygon =
      det.object_class === 'affected_area' &&
      Array.isArray(det.polygon) &&
      det.polygon.length >= 3;

    // GeoJSON coordinates strictly follow [longitude, latitude, altitude?]
    const geometry = isPolygon
      ? {
          type: 'Polygon',
          coordinates: [
            [
              ...det.polygon!.map(([lat, lon]) => [lon, lat]),
              [det.polygon![0][1], det.polygon![0][0]],
            ],
          ],
        }
      : {
          type: 'Point',
          coordinates: [det.longitude, det.latitude, det.altitude],
        };

    return {
      type: 'Feature',
      id: det.object_id,
      geometry,
      properties: {
        object_id: det.object_id,
        object_class: det.object_class,
        label: det.label,
        bounding_box: [
          Math.round(det.bounding_box.x),
          Math.round(det.bounding_box.y),
          Math.round(det.bounding_box.w),
          Math.round(det.bounding_box.h),
        ],
        latitude: det.latitude,
        longitude: det.longitude,
        altitude: det.altitude,
        timestamp: det.timestamp,
        damage_level: det.damage_level,
        confidence: det.confidence,
        positional_error_m: det.positional_error_m,
        zone_id: det.zone_id,
        scenario_event_code: scenario.eventCode,
        notes: det.notes,
      },
    };
  });

  const geojson = {
    type: 'FeatureCollection',
    name: `${scenario.eventCode}_georeferenced_detections`,
    metadata: {
      system: 'DRISHTI-EO ISRO DMSP Command Platform',
      scenario: scenario.title,
      region: scenario.region,
      exported_at: new Date().toISOString(),
      feature_count: features.length,
    },
    features,
  };

  const blob = new Blob([JSON.stringify(geojson, null, 2)], {
    type: 'application/geo+json;charset=utf-8',
  });
  triggerDownload(blob, `${scenario.eventCode.toLowerCase()}_detections.geojson`);
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates an RFC 4180 compliant CSV file containing all required georeferenced detection fields
 * and triggers a browser download.
 */
export function downloadDetectionsCSV(
  detections: GeoreferencedDetection[],
  scenario: DisasterScenario
): void {
  const headers = [
    'object_id',
    'object_class',
    'label',
    'bounding_box',
    'latitude',
    'longitude',
    'altitude',
    'timestamp',
    'damage_level',
    'confidence',
    'positional_error_m',
    'zone_id',
  ];

  const rows = detections.map((det) =>
    [
      det.object_id,
      det.object_class,
      det.label,
      formatBoundingBox(det.bounding_box),
      det.latitude.toFixed(6),
      det.longitude.toFixed(6),
      det.altitude.toFixed(1),
      det.timestamp,
      det.damage_level,
      det.confidence.toFixed(2),
      det.positional_error_m.toFixed(2),
      det.zone_id,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  const csvContent = [headers.join(','), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
  triggerDownload(blob, `${scenario.eventCode.toLowerCase()}_detections.csv`);
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
