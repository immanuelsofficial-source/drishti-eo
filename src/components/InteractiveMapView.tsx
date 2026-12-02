import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  AlertTriangle,
  Maximize2,
  Minus,
  MousePointerClick,
  Plus,
  RotateCcw,
  Route,
} from 'lucide-react';
import {
  CustomHazardPin,
  DisasterScenario,
  ExplainableResponsePlan,
  GeoreferencedDetection,
  LayerVisibility,
  ResponseResource,
  UavTelemetryFrame,
} from '../types/disaster';
import { computePlanTimelines } from './MissionTimelineReplay';

export type MapToolMode = 'inspect' | 'edit_roads' | 'drop_hazard';

interface InteractiveMapViewProps {
  scenario: DisasterScenario;
  detections: GeoreferencedDetection[];
  layers: LayerVisibility;
  onChangeCompareSplit: (pct: number) => void;
  currentFrame: UavTelemetryFrame;
  selectedDetectionId: string | null;
  onSelectDetection: (det: GeoreferencedDetection) => void;
  plans: ExplainableResponsePlan[];
  resources: ResponseResource[];
  highlightedZoneId: string | null;
  onSelectZone: (zoneId: string) => void;
  mapToolMode: MapToolMode;
  onChangeMapToolMode: (mode: MapToolMode) => void;
  onToggleRoadStatus: (segmentId: string) => void;
  customHazards: CustomHazardPin[];
  onAddCustomHazard: (lat: number, lon: number) => void;
  onRemoveCustomHazard: (hazardId: string) => void;
  hasMapEdits: boolean;
  onResetMapEdits: () => void;
  missionClockMin: number;
}

function getDetectionMarkerColor(det: GeoreferencedDetection): string {
  if (det.object_class === 'person') return '#DC2626';
  if (det.object_class === 'vehicle') return '#4F46E5';
  if (det.object_class === 'building') {
    if (det.damage_level === 'Collapsed' || det.damage_level === 'Submerged') {
      return '#EA580C';
    }
    if (det.damage_level === 'Severe') return '#D97706';
    return '#059669';
  }
  return '#E11D48';
}

function getClassGlyph(cls: GeoreferencedDetection['object_class']): string {
  switch (cls) {
    case 'person':
      return 'P';
    case 'vehicle':
      return 'V';
    case 'building':
      return 'B';
    case 'affected_area':
      return 'Z';
  }
}

function interpolatePolyline(
  coords: [number, number][],
  progress01: number
): [number, number] {
  if (coords.length === 0) return [0, 0];
  if (coords.length === 1 || progress01 <= 0) return coords[0];
  if (progress01 >= 1) return coords[coords.length - 1];

  const segLengths: number[] = [];
  let totalLen = 0;
  for (let i = 0; i < coords.length - 1; i++) {
    const dLat = coords[i + 1][0] - coords[i][0];
    const dLon = coords[i + 1][1] - coords[i][1];
    const len = Math.sqrt(dLat * dLat + dLon * dLon);
    segLengths.push(len);
    totalLen += len;
  }

  if (totalLen === 0) return coords[0];
  let targetDist = progress01 * totalLen;
  for (let i = 0; i < segLengths.length; i++) {
    if (targetDist <= segLengths[i] || i === segLengths.length - 1) {
      const frac = segLengths[i] > 0 ? targetDist / segLengths[i] : 0;
      return [
        coords[i][0] + (coords[i + 1][0] - coords[i][0]) * frac,
        coords[i][1] + (coords[i + 1][1] - coords[i][1]) * frac,
      ];
    }
    targetDist -= segLengths[i];
  }
  return coords[coords.length - 1];
}

export const InteractiveMapView: React.FC<InteractiveMapViewProps> = ({
  scenario,
  detections,
  layers,
  onChangeCompareSplit,
  currentFrame,
  selectedDetectionId,
  onSelectDetection,
  plans,
  resources,
  highlightedZoneId,
  onSelectZone,
  mapToolMode,
  onChangeMapToolMode,
  onToggleRoadStatus,
  customHazards,
  onAddCustomHazard,
  onRemoveCustomHazard,
  hasMapEdits,
  onResetMapEdits,
  missionClockMin,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const mapToolModeRef = useRef<MapToolMode>(mapToolMode);
  const onAddCustomHazardRef = useRef(onAddCustomHazard);
  const onToggleRoadStatusRef = useRef(onToggleRoadStatus);
  const onRemoveCustomHazardRef = useRef(onRemoveCustomHazard);

  mapToolModeRef.current = mapToolMode;
  onAddCustomHazardRef.current = onAddCustomHazard;
  onToggleRoadStatusRef.current = onToggleRoadStatus;
  onRemoveCustomHazardRef.current = onRemoveCustomHazard;

  const layersGroupRef = useRef<{
    imagery: L.LayerGroup;
    preCompareOverlay: L.ImageOverlay | null;
    sarOverlay: L.ImageOverlay | null;
    hyperspectral: L.LayerGroup;
    population: L.LayerGroup;
    roads: L.LayerGroup;
    routes: L.LayerGroup;
    facilities: L.LayerGroup;
    uav: L.LayerGroup;
    detections: L.LayerGroup;
    hazards: L.LayerGroup;
    liveUnits: L.LayerGroup;
  } | null>(null);

  const [cursorCoords, setCursorCoords] = useState<[number, number]>(
    scenario.center
  );
  const [draggingSplit, setDraggingSplit] = useState(false);

  // Initialize Leaflet Map once with clean Light Positron tiles
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: scenario.center,
      zoom: scenario.zoom,
      minZoom: 13,
      maxZoom: 18,
      zoomControl: false,
      attributionControl: true,
    });

    L.tileLayer(
      'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
      {
        attribution: 'ISRO DMSP · Cartosat-3 / EOS-04 · NavIC WGS84',
        maxZoom: 19,
        opacity: 0.72,
      }
    ).addTo(map);

    L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(map);

    map.on('mousemove', (e: L.LeafletMouseEvent) => {
      setCursorCoords([e.latlng.lat, e.latlng.lng]);
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (mapToolModeRef.current === 'drop_hazard') {
        onAddCustomHazardRef.current(
          Number(e.latlng.lat.toFixed(6)),
          Number(e.latlng.lng.toFixed(6))
        );
      }
    });

    layersGroupRef.current = {
      imagery: L.layerGroup().addTo(map),
      preCompareOverlay: null,
      sarOverlay: null,
      hyperspectral: L.layerGroup().addTo(map),
      population: L.layerGroup().addTo(map),
      roads: L.layerGroup().addTo(map),
      routes: L.layerGroup().addTo(map),
      facilities: L.layerGroup().addTo(map),
      uav: L.layerGroup().addTo(map),
      detections: L.layerGroup().addTo(map),
      hazards: L.layerGroup().addTo(map),
      liveUnits: L.layerGroup().addTo(map),
    };

    mapRef.current = map;

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      layersGroupRef.current = null;
    };
  }, []);

  // Re-center map when scenario switches
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.fitBounds(scenario.imageBounds, { padding: [18, 18], maxZoom: 15 });
    setCursorCoords(scenario.center);
  }, [scenario.id]);

  // Update Satellite Imagery & Before/After Compare Overlays
  useEffect(() => {
    const map = mapRef.current;
    const groups = layersGroupRef.current;
    if (!map || !groups) return;

    groups.imagery.clearLayers();
    groups.preCompareOverlay = null;
    groups.sarOverlay = null;

    const bounds = L.latLngBounds(scenario.imageBounds);

    if (layers.postOptical) {
      L.imageOverlay(scenario.imagery.postOptical, bounds, {
        opacity: 0.96,
        interactive: false,
      }).addTo(groups.imagery);
    }

    if (layers.preOpticalCompare) {
      const preOv = L.imageOverlay(scenario.imagery.preOptical, bounds, {
        opacity: 0.97,
        interactive: false,
      }).addTo(groups.imagery);
      groups.preCompareOverlay = preOv;

      const el = preOv.getElement();
      if (el && scenario.imagery.preFilterCss) {
        el.style.filter = scenario.imagery.preFilterCss;
      }
    }

    if (layers.sarOverlay) {
      const sarOv = L.imageOverlay(scenario.imagery.sarBackscatter, bounds, {
        opacity: layers.sarOpacity,
        interactive: false,
      }).addTo(groups.imagery);
      groups.sarOverlay = sarOv;

      const el = sarOv.getElement();
      if (el) {
        el.style.mixBlendMode = 'multiply';
        if (scenario.imagery.sarFilterCss) {
          el.style.filter = scenario.imagery.sarFilterCss;
        }
      }
    }

    L.rectangle(bounds, {
      color: '#4F46E5',
      weight: 1.5,
      opacity: 0.65,
      fill: false,
      dashArray: '6 4',
      interactive: false,
    }).addTo(groups.imagery);
  }, [
    scenario.id,
    layers.postOptical,
    layers.preOpticalCompare,
    layers.sarOverlay,
    layers.sarOpacity,
  ]);

  // Dynamically clip the Pre-Disaster overlay horizontally to match Before/After swipe
  useEffect(() => {
    const map = mapRef.current;
    const groups = layersGroupRef.current;
    if (!map || !groups || !groups.preCompareOverlay) return;

    const updateClip = () => {
      const overlay = groups.preCompareOverlay;
      if (!overlay) return;
      const imgEl = overlay.getElement();
      if (!imgEl) return;

      const mapContainer = map.getContainer();
      const mapRect = mapContainer.getBoundingClientRect();
      const imgRect = imgEl.getBoundingClientRect();
      const splitX =
        mapRect.left + (mapRect.width * layers.compareSplitPct) / 100;
      const rightClipPx = Math.max(0, imgRect.right - splitX);
      const rightClipPct =
        imgRect.width > 0
          ? Math.min(100, Math.max(0, (rightClipPx / imgRect.width) * 100))
          : 0;

      imgEl.style.clipPath = `inset(0 ${rightClipPct.toFixed(2)}% 0 0)`;
    };

    updateClip();
    map.on('move zoom zoomend moveend resize', updateClip);
    return () => {
      map.off('move zoom zoomend moveend resize', updateClip);
    };
  }, [layers.preOpticalCompare, layers.compareSplitPct, scenario.id]);

  // Hyperspectral & Population layers
  useEffect(() => {
    const groups = layersGroupRef.current;
    if (!groups) return;

    groups.hyperspectral.clearLayers();
    if (layers.hyperspectralOverlay) {
      scenario.hyperspectralHotspots.forEach((spot) => {
        L.circle([spot.lat, spot.lon], {
          radius: spot.radiusM,
          color: '#7C3AED',
          weight: 1.5,
          dashArray: '4 4',
          fillColor: '#8B5CF6',
          fillOpacity: 0.24,
        })
          .bindTooltip(
            `<div class="text-xs font-mono"><strong>HySIS Spectral Anomaly</strong><br/>${spot.classification}</div>`,
            { direction: 'top' }
          )
          .addTo(groups.hyperspectral);
      });
    }

    groups.population.clearLayers();
    if (layers.populationHeatmap) {
      scenario.populationClusters.forEach((cluster) => {
        const fill =
          cluster.riskIndex >= 0.85
            ? '#DC2626'
            : cluster.riskIndex >= 0.7
            ? '#D97706'
            : '#4F46E5';
        L.circle([cluster.lat, cluster.lon], {
          radius: cluster.radiusM,
          color: fill,
          weight: 1.2,
          opacity: 0.65,
          fillColor: fill,
          fillOpacity: 0.16,
        })
          .bindTooltip(
            `<div class="text-xs"><strong>${cluster.name}</strong><br/><span class="font-mono">Pop: ~${cluster.estimatedPopulation.toLocaleString()} (${cluster.densityPerSqKm.toLocaleString()}/km²)</span></div>`,
            { direction: 'top' }
          )
          .addTo(groups.population);
      });
    }
  }, [scenario.id, layers.hyperspectralOverlay, layers.populationHeatmap]);

  // Road Network (with Interactive Click-to-Toggle!) & Optimal Rescue Routes
  useEffect(() => {
    const groups = layersGroupRef.current;
    if (!groups) return;

    groups.roads.clearLayers();
    if (layers.roads) {
      scenario.roadSegments.forEach((seg) => {
        const color =
          seg.status === 'passable'
            ? '#10B981'
            : seg.status === 'partial'
            ? '#F59E0B'
            : '#EF4444';
        const dashArray =
          seg.status === 'blocked'
            ? '5 6'
            : seg.status === 'partial'
            ? '8 5'
            : undefined;

        const isRoadEditMode = mapToolMode === 'edit_roads';

        // Invisible wide hit target so clicking roads is effortless
        const hitLine = L.polyline(seg.coordinates, {
          color,
          weight: isRoadEditMode ? 14 : 10,
          opacity: 0.01,
          interactive: true,
        });

        const visibleLine = L.polyline(seg.coordinates, {
          color,
          weight: isRoadEditMode
            ? 5.5
            : seg.status === 'blocked'
            ? 4.2
            : 3.4,
          opacity: 0.94,
          dashArray,
          interactive: false,
        });

        const nextStatusLabel =
          seg.status === 'passable'
            ? 'PARTIAL'
            : seg.status === 'partial'
            ? 'BLOCKED'
            : 'PASSABLE';

        hitLine.bindTooltip(
          `<div class="text-xs space-y-0.5">
            <div class="font-semibold text-gray-900">${seg.name} (${seg.id})</div>
            <div class="font-mono text-gray-600">Status: <strong style="color:${color}">${seg.status.toUpperCase()}</strong> · ${seg.lengthKm} km</div>
            ${seg.obstructionNote ? `<div class="text-gray-600">${seg.obstructionNote}</div>` : ''}
            <div class="font-medium text-indigo-600 pt-0.5">${
              isRoadEditMode
                ? `Click to switch → ${nextStatusLabel}`
                : 'Click road to cycle Passable / Partial / Blocked'
            }</div>
          </div>`,
          { sticky: true, direction: 'top' }
        );

        hitLine.on('click', (ev) => {
          if (mapToolModeRef.current === 'drop_hazard') return;
          L.DomEvent.stopPropagation(ev);
          onToggleRoadStatusRef.current(seg.id);
        });

        visibleLine.addTo(groups.roads);
        hitLine.addTo(groups.roads);
      });
    }

    groups.routes.clearLayers();
    if (layers.responseRoutes) {
      plans.forEach((plan) => {
        if (!plan.route || plan.route.coordinates.length < 2) return;
        const isHighlighted = highlightedZoneId === plan.zoneId;
        const isDispatched = plan.status === 'dispatched';
        const routeColor = isDispatched ? '#059669' : '#4F46E5';

        L.polyline(plan.route.coordinates, {
          color: '#FFFFFF',
          weight: isHighlighted || isDispatched ? 7.5 : 5.5,
          opacity: 0.8,
          interactive: false,
        }).addTo(groups.routes);

        L.polyline(plan.route.coordinates, {
          color: routeColor,
          weight: isHighlighted || isDispatched ? 4 : 3,
          opacity: 0.96,
          dashArray: '8 6',
          className: 'animated-rescue-route',
          interactive: mapToolMode !== 'edit_roads' && mapToolMode !== 'drop_hazard',
        })
          .bindPopup(
            `<div class="text-xs space-y-1">
              <div class="font-semibold text-indigo-700">Optimal Rescue Route ${plan.route.routeId}</div>
              <div class="text-gray-800">To: ${plan.zoneName}</div>
              <div class="font-mono text-gray-600">${plan.route.distanceKm} km · ETA ${plan.route.etaMinutes} min · ${plan.status.toUpperCase()}</div>
            </div>`
          )
          .on('click', () => onSelectZone(plan.zoneId))
          .addTo(groups.routes);
      });
    }
  }, [
    scenario.id,
    scenario.eventCode,
    scenario.roadSegments,
    layers.roads,
    layers.responseRoutes,
    plans,
    highlightedZoneId,
    mapToolMode,
  ]);

  // Custom Operator Hazard Pins
  useEffect(() => {
    const groups = layersGroupRef.current;
    if (!groups) return;

    groups.hazards.clearLayers();
    customHazards.forEach((pin) => {
      L.circle([pin.lat, pin.lon], {
        radius: pin.radiusM,
        color: '#DC2626',
        weight: 1.5,
        dashArray: '4 4',
        fillColor: '#EF4444',
        fillOpacity: 0.18,
        interactive: false,
      }).addTo(groups.hazards);

      const hazardIcon = L.divIcon({
        className: '',
        html: `<div style="width:28px;height:28px;border-radius:8px;background:#DC2626;border:2px solid #FFFFFF;color:#FFFFFF;font-family:JetBrains Mono,monospace;font-weight:700;font-size:13px;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(220,38,38,0.45);">!</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      L.marker([pin.lat, pin.lon], {
        icon: hazardIcon,
        zIndexOffset: 850,
      })
        .bindTooltip(
          `<div class="text-xs space-y-0.5">
            <div class="font-semibold text-red-700">${pin.label} (${pin.severity})</div>
            <div class="font-mono text-gray-600">${pin.lat.toFixed(5)}°N, ${pin.lon.toFixed(5)}°E</div>
            ${pin.affectedRoadId ? `<div class="text-red-600 font-mono">Blocked nearby road: ${pin.affectedRoadId}</div>` : ''}
            <div class="text-indigo-600 font-medium">Click pin to remove hazard</div>
          </div>`,
          { direction: 'top' }
        )
        .on('click', (ev) => {
          L.DomEvent.stopPropagation(ev);
          onRemoveCustomHazardRef.current(pin.id);
        })
        .addTo(groups.hazards);
    });
  }, [customHazards]);

  // Live Animated Dispatched Resource Markers moving along Dijkstra rescue routes
  useEffect(() => {
    const groups = layersGroupRef.current;
    if (!groups) return;

    groups.liveUnits.clearLayers();
    const timelines = computePlanTimelines(plans, resources, missionClockMin);

    timelines.forEach((unit, idx) => {
      if (unit.status !== 'dispatched') return;
      const plan = plans.find((p) => p.planId === unit.planId);
      if (!plan) return;

      const ndrfBase =
        scenario.facilities.find((f) => f.type === 'ndrf_base') ??
        scenario.facilities[0];
      const zone = scenario.zones.find((z) => z.id === plan.zoneId);
      const pathCoords: [number, number][] =
        plan.route && plan.route.coordinates.length >= 2
          ? plan.route.coordinates
          : ndrfBase && zone
          ? [
              [ndrfBase.lat, ndrfBase.lon],
              [zone.center[0], zone.center[1]],
            ]
          : [];

      if (pathCoords.length < 2) return;

      const progress01 = Math.min(1, Math.max(0, unit.travelProgressPct / 100));
      const [baseLat, baseLon] = interpolatePolyline(pathCoords, progress01);

      // Small deterministic visual offset when multiple unit types arrive at the same zone
      const jitterLat = ((idx % 3) - 1) * 0.00022;
      const jitterLon = (Math.floor(idx / 3) - 0.5) * 0.00022;

      const shortCode =
        unit.resourceType === 'rescue_boat'
          ? 'BT'
          : unit.resourceType === 'ambulance'
          ? 'AM'
          : unit.resourceType === 'medical_unit'
          ? 'MD'
          : unit.resourceType === 'heavy_crane'
          ? 'CR'
          : unit.resourceType === 'recon_drone'
          ? 'DR'
          : 'NR';

      const bg =
        unit.livePhase === 'completed'
          ? '#059669'
          : unit.livePhase === 'on_scene'
          ? '#4F46E5'
          : '#D97706';

      const unitIcon = L.divIcon({
        className: '',
        html: `<div style="padding:2px 6px;border-radius:6px;background:${bg};border:2px solid #FFFFFF;color:#FFFFFF;font-family:JetBrains Mono,monospace;font-weight:700;font-size:10px;white-space:nowrap;box-shadow:0 3px 10px rgba(17,24,39,0.38);">${shortCode}×${unit.quantity}</div>`,
        iconSize: [42, 22],
        iconAnchor: [21, 11],
      });

      L.marker([baseLat + jitterLat, baseLon + jitterLon], {
        icon: unitIcon,
        zIndexOffset: 950,
      })
        .bindTooltip(
          `<div class="text-xs space-y-0.5">
            <div class="font-semibold text-gray-900">${unit.quantity}× ${unit.resourceLabel}</div>
            <div class="font-mono text-gray-600">${unit.sectorCode} · ${unit.livePhase.replace('_', ' ').toUpperCase()}</div>
            <div class="font-mono text-indigo-700">Transit ${Math.round(unit.travelProgressPct)}% · ETA T+${unit.arrivalMin}m</div>
          </div>`,
          { direction: 'top' }
        )
        .addTo(groups.liveUnits);
    });
  }, [plans, resources, missionClockMin, scenario.facilities, scenario.zones]);

  // Critical Facilities & Priority Zone Rings
  useEffect(() => {
    const groups = layersGroupRef.current;
    if (!groups) return;

    groups.facilities.clearLayers();
    if (layers.facilities) {
      scenario.facilities.forEach((fac) => {
        const badgeText =
          fac.type === 'hospital'
            ? 'H'
            : fac.type === 'ndrf_base'
            ? 'B'
            : fac.type === 'relief_camp'
            ? 'R'
            : 'S';
        const bg =
          fac.type === 'hospital'
            ? '#0284C7'
            : fac.type === 'ndrf_base'
            ? '#059669'
            : '#4F46E5';

        const icon = L.divIcon({
          className: '',
          html: `<div style="width:26px;height:26px;border-radius:6px;background:${bg};border:2px solid #FFFFFF;color:#FFFFFF;font-family:JetBrains Mono,monospace;font-weight:700;font-size:11px;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(17,24,39,0.35);">${badgeText}</div>`,
          iconSize: [26, 26],
          iconAnchor: [13, 13],
        });

        L.marker([fac.lat, fac.lon], { icon })
          .bindPopup(
            `<div class="text-xs space-y-1">
              <div class="font-semibold text-gray-900">${fac.name}</div>
              <div class="font-mono text-gray-600">Type: ${fac.type.replace('_', ' ')} · ${fac.operationalStatus}</div>
              <div class="font-mono text-gray-500">Occupancy: ${fac.occupancy} / ${fac.capacity}</div>
            </div>`
          )
          .addTo(groups.facilities);
      });

      scenario.zones.forEach((zone) => {
        const isHighlighted = highlightedZoneId === zone.id;
        L.circle(zone.center, {
          radius: zone.radiusM,
          color: isHighlighted ? '#4F46E5' : '#D97706',
          weight: isHighlighted ? 2.5 : 1.5,
          opacity: isHighlighted ? 0.9 : 0.55,
          dashArray: '5 4',
          fill: false,
          interactive: mapToolMode === 'inspect',
        })
          .on('click', () => onSelectZone(zone.id))
          .addTo(groups.facilities);
      });
    }
  }, [
    scenario.id,
    scenario.eventCode,
    layers.facilities,
    highlightedZoneId,
    mapToolMode,
  ]);

  // UAV Flight Path, Current Drone Marker & Ground Footprint Polygon
  useEffect(() => {
    const groups = layersGroupRef.current;
    if (!groups) return;

    groups.uav.clearLayers();
    if (!layers.uavFlightPath) return;

    const pathCoords = scenario.frames.map(
      (f) => [f.gnss.lat, f.gnss.lon] as [number, number]
    );
    L.polyline(pathCoords, {
      color: '#4F46E5',
      weight: 2.2,
      opacity: 0.85,
      dashArray: '5 6',
      interactive: false,
    }).addTo(groups.uav);

    L.polygon(currentFrame.footprintBounds, {
      color: '#4F46E5',
      weight: 2,
      fillColor: '#4F46E5',
      fillOpacity: 0.16,
      interactive: false,
    }).addTo(groups.uav);

    const droneIcon = L.divIcon({
      className: '',
      html: `<div style="width:28px;height:28px;display:flex;align-items:center;justify-content:center;transform:rotate(${currentFrame.attitude.yawDeg}deg);">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
          <polygon points="12,2 20,20 12,15 4,20" fill="#4F46E5" stroke="#FFFFFF" stroke-width="2"/>
        </svg>
      </div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });

    L.marker([currentFrame.gnss.lat, currentFrame.gnss.lon], {
      icon: droneIcon,
      zIndexOffset: 600,
    })
      .bindTooltip(
        `<div class="text-xs font-mono"><strong>${scenario.satelliteSources.uavPlatform}</strong><br/>Frame #${currentFrame.frameIndex + 1} · AGL ${currentFrame.gnss.altM}m · Yaw ${currentFrame.attitude.yawDeg}°</div>`,
        { direction: 'top' }
      )
      .addTo(groups.uav);
  }, [
    scenario.id,
    scenario.eventCode,
    currentFrame.frameIndex,
    layers.uavFlightPath,
  ]);

  // Georeferenced Detections Markers & Affected Area Polygons
  useEffect(() => {
    const groups = layersGroupRef.current;
    if (!groups) return;

    groups.detections.clearLayers();

    detections.forEach((det) => {
      if (!layers.detections[det.object_class]) return;
      const isSelected = det.object_id === selectedDetectionId;
      const color = getDetectionMarkerColor(det);

      if (det.object_class === 'affected_area' && det.polygon) {
        L.polygon(det.polygon, {
          color: isSelected ? '#4F46E5' : '#E11D48',
          weight: isSelected ? 2.5 : 1.5,
          fillColor: '#EF4444',
          fillOpacity: isSelected ? 0.32 : 0.16,
          dashArray: isSelected ? undefined : '5 4',
          interactive: mapToolMode === 'inspect',
        })
          .bindTooltip(
            `<div class="text-xs font-mono"><strong>${det.object_id}</strong> · ${det.label}<br/>${det.damage_level} · Err ${det.positional_error_m.toFixed(2)}m</div>`
          )
          .on('click', () => onSelectDetection(det))
          .addTo(groups.detections);
      }

      const size = isSelected ? 28 : 22;
      const icon = L.divIcon({
        className: '',
        html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:${isSelected ? '3px solid #111827' : '2px solid #FFFFFF'};color:#FFFFFF;font-family:JetBrains Mono,monospace;font-weight:700;font-size:${isSelected ? 11 : 10}px;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(17,24,39,0.4);">${getClassGlyph(det.object_class)}</div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });

      L.marker([det.latitude, det.longitude], {
        icon,
        zIndexOffset: isSelected ? 900 : 300,
        interactive: mapToolMode !== 'drop_hazard',
      })
        .bindTooltip(
          `<div class="text-xs space-y-0.5">
            <div class="font-mono font-semibold text-gray-900">${det.object_id} · ${det.object_class.toUpperCase()}</div>
            <div class="text-gray-700">${det.label}</div>
            <div class="font-mono text-gray-500">Damage: ${det.damage_level} · Conf: ${(det.confidence * 100).toFixed(0)}% · Err: ${det.positional_error_m.toFixed(2)}m</div>
          </div>`,
          { direction: 'top', offset: [0, -10] }
        )
        .on('click', () => onSelectDetection(det))
        .addTo(groups.detections);
    });
  }, [detections, layers.detections, selectedDetectionId, mapToolMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedDetectionId) return;
    const det = detections.find((d) => d.object_id === selectedDetectionId);
    if (!det) return;
    map.panTo([det.latitude, det.longitude], { animate: true, duration: 0.45 });
  }, [selectedDetectionId]);

  const handlePointerMoveSplit = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingSplit || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const pct = Math.min(
      95,
      Math.max(5, Math.round(((e.clientX - rect.left) / rect.width) * 100))
    );
    onChangeCompareSplit(pct);
  };

  return (
    <div
      className="relative w-full h-full bg-[#F4F4F5] overflow-hidden select-none rounded-b-[11px]"
      onPointerMove={handlePointerMoveSplit}
      onPointerUp={() => setDraggingSplit(false)}
      onPointerLeave={() => setDraggingSplit(false)}
    >
      <div
        ref={containerRef}
        className={`w-full h-full ${
          mapToolMode === 'drop_hazard'
            ? 'cursor-crosshair'
            : mapToolMode === 'edit_roads'
            ? 'cursor-pointer'
            : 'cursor-grab'
        }`}
      />

      {/* Interactive Before / After Comparison Vertical Divider */}
      {layers.preOpticalCompare && (
        <div
          className="absolute inset-y-0 z-[500] pointer-events-none"
          style={{ left: `${layers.compareSplitPct}%` }}
        >
          <div className="w-0.5 h-full bg-[#4F46E5] shadow-[0_0_10px_rgba(79,70,229,0.6)]" />
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              setDraggingSplit(true);
            }}
            aria-label="Drag before and after satellite comparison divider"
            className="pointer-events-auto absolute top-1/2 -translate-x-1/2 -translate-y-1/2 px-2.5 py-2 rounded-lg bg-white border border-[#4F46E5] text-[#4F46E5] text-[11px] font-mono font-semibold shadow-md cursor-ew-resize whitespace-nowrap"
          >
            ◀ PRE | POST ▶
          </button>
        </div>
      )}

      {/* Top-Left Interactive Map Tool Mode + Live WGS84 HUD */}
      <div className="absolute top-3 left-3 z-[450] flex flex-col items-start gap-2 max-w-[calc(100%-64px)]">
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-lg bg-white/95 backdrop-blur-sm border border-[#E4E4E7] shadow-xs">
          <button
            type="button"
            onClick={() => onChangeMapToolMode('inspect')}
            className={`px-2.5 py-1 text-xs font-semibold rounded-md flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              mapToolMode === 'inspect'
                ? 'bg-[#4F46E5] text-white'
                : 'text-[#4B5563] hover:text-[#111827]'
            }`}
          >
            <MousePointerClick className="w-3.5 h-3.5" />
            Inspect
          </button>
          <button
            type="button"
            onClick={() => onChangeMapToolMode('edit_roads')}
            className={`px-2.5 py-1 text-xs font-semibold rounded-md flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              mapToolMode === 'edit_roads'
                ? 'bg-amber-600 text-white'
                : 'text-[#4B5563] hover:text-[#111827]'
            }`}
          >
            <Route className="w-3.5 h-3.5" />
            Edit Roads
          </button>
          <button
            type="button"
            onClick={() => onChangeMapToolMode('drop_hazard')}
            className={`px-2.5 py-1 text-xs font-semibold rounded-md flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              mapToolMode === 'drop_hazard'
                ? 'bg-red-600 text-white'
                : 'text-[#4B5563] hover:text-[#111827]'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            Drop Hazard Pin
          </button>
          {hasMapEdits && (
            <button
              type="button"
              onClick={onResetMapEdits}
              className="px-2.5 py-1 text-xs font-medium text-[#4B5563] hover:text-[#111827] hover:bg-[#FAFAFA] border-l border-[#E5E7EB] pl-2.5 ml-0.5 flex items-center gap-1 cursor-pointer whitespace-nowrap"
              title="Reset manual road overrides and hazard pins"
            >
              <RotateCcw className="w-3 h-3" />
              Reset Edits
            </button>
          )}
        </div>

        <div className="pointer-events-none flex flex-wrap items-center gap-2">
          <div className="px-3 py-1 rounded-lg bg-white/95 backdrop-blur-sm border border-[#E4E4E7] text-[11px] font-mono tabular-nums text-[#111827] shadow-xs">
            WGS84 {cursorCoords[0].toFixed(5)}° N, {cursorCoords[1].toFixed(5)}° E
          </div>
          {mapToolMode === 'edit_roads' && (
            <div className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-medium shadow-xs">
              Click any road to toggle Passable / Partial / Blocked
            </div>
          )}
          {mapToolMode === 'drop_hazard' && (
            <div className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-[11px] font-medium shadow-xs">
              Click anywhere on map to place a hazard pin (blocks nearby roads)
            </div>
          )}
          {layers.preOpticalCompare && (
            <div className="px-2.5 py-1 rounded-lg bg-[#4F46E5] text-white text-[11px] font-mono shadow-xs">
              Compare: Pre {layers.compareSplitPct}% / Post
            </div>
          )}
        </div>
      </div>

      {/* Top-Right Clean White Map Zoom & Fit Controls */}
      <div className="absolute top-3 right-3 z-[450] flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => mapRef.current?.zoomIn()}
          className="w-9 h-9 rounded-lg bg-white/95 hover:bg-[#FAFAFA] active:scale-[0.96] border border-[#E4E4E7] flex items-center justify-center text-[#111827] shadow-xs transition-all cursor-pointer"
          title="Zoom in"
          aria-label="Zoom in"
        >
          <Plus className="w-[18px] h-[18px]" />
        </button>
        <button
          type="button"
          onClick={() => mapRef.current?.zoomOut()}
          className="w-9 h-9 rounded-lg bg-white/95 hover:bg-[#FAFAFA] active:scale-[0.96] border border-[#E4E4E7] flex items-center justify-center text-[#111827] shadow-xs transition-all cursor-pointer"
          title="Zoom out"
          aria-label="Zoom out"
        >
          <Minus className="w-[18px] h-[18px]" />
        </button>
        <button
          type="button"
          onClick={() =>
            mapRef.current?.fitBounds(scenario.imageBounds, {
              padding: [18, 18],
              maxZoom: 15,
            })
          }
          className="w-9 h-9 rounded-lg bg-white/95 hover:bg-[#FAFAFA] active:scale-[0.96] border border-[#E4E4E7] flex items-center justify-center text-[#111827] shadow-xs transition-all cursor-pointer"
          title="Reset mission AOI bounds"
          aria-label="Reset mission AOI bounds"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {/* Bottom-Right Concise Map Legend */}
      <div className="absolute bottom-7 right-3 z-[450] px-3 py-1.5 rounded-lg bg-white/95 backdrop-blur-sm border border-[#E4E4E7] text-xs text-[#4B5563] shadow-xs flex flex-wrap items-center gap-x-3 gap-y-1 max-w-md">
        <span className="font-mono font-medium text-red-600">P Person</span>
        <span className="font-mono font-medium text-amber-700">B Building</span>
        <span className="font-mono font-medium text-[#4F46E5]">V Vehicle</span>
        <span className="font-mono font-medium text-sky-700">H Hospital</span>
        <span className="font-mono font-medium text-emerald-700">B Base</span>
        <span className="font-mono font-medium text-[#4F46E5] flex items-center gap-1">
          <Maximize2 className="w-3.5 h-3.5" /> Footprint
        </span>
      </div>
    </div>
  );
};
