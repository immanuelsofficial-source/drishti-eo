import React, { useEffect, useState } from 'react';
import { CheckCircle2, Crosshair, X } from 'lucide-react';
import {
  AccuracyMetrics,
  CameraIntrinsics,
  DisasterScenario,
  GeoreferencedDetection,
} from '../types/disaster';
import { formatBoundingBox } from '../utils/georeferencing';

interface AccuracyDashboardModalProps {
  open: boolean;
  onClose: () => void;
  scenario: DisasterScenario;
  detections: GeoreferencedDetection[];
  accuracy: AccuracyMetrics;
  intrinsics: CameraIntrinsics;
  initialDetectionId: string | null;
}

export const AccuracyDashboardModal: React.FC<AccuracyDashboardModalProps> = ({
  open,
  onClose,
  scenario,
  detections,
  accuracy,
  intrinsics,
  initialDetectionId,
}) => {
  const [inspectedId, setInspectedId] = useState<string>(
    initialDetectionId ?? detections[0]?.object_id ?? ''
  );

  useEffect(() => {
    if (initialDetectionId) {
      setInspectedId(initialDetectionId);
    } else if (detections[0]) {
      setInspectedId(detections[0].object_id);
    }
  }, [initialDetectionId, scenario.eventCode]);

  if (!open) return null;

  const inspected =
    detections.find((d) => d.object_id === inspectedId) ?? detections[0];

  const maxBarErr = Math.max(11, accuracy.maxErrorM + 1.5);

  return (
    <div
      className="fixed inset-0 z-[1200] bg-[#111827]/45 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Georeferencing Engine and Accuracy Evaluation"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[90vh] bg-white border border-[#E4E4E7] rounded-[12px] shadow-xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 sm:px-8 py-5 bg-white border-b border-[#E5E7EB] flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.05em] text-[#4F46E5]">
              <Crosshair className="w-[18px] h-[18px]" />
              Direct Photogrammetry Verification · {scenario.eventCode}
            </div>
            <h2 className="font-display text-xl font-bold text-[#111827] mt-1">
              Georeferencing Engine &amp; Positional Accuracy (Target ≤ 10.0 m)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg bg-white hover:bg-[#FAFAFA] border border-[#E5E7EB] flex items-center justify-center text-[#4B5563] hover:text-[#111827] transition-colors cursor-pointer shrink-0"
            aria-label="Close accuracy report"
          >
            <X className="w-[18px] h-[18px]" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-8 bg-[#FAFAFA]">
          {/* KPI Verification Grid */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <div className="p-5 rounded-[12px] bg-white border border-[#E4E4E7]">
              <div className="text-xs font-semibold uppercase tracking-[0.05em] text-[#6B7280]">
                Mean Error
              </div>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="font-mono text-2xl font-bold tabular-nums text-emerald-700">
                  {accuracy.meanErrorM.toFixed(2)}
                </span>
                <span className="font-mono text-xs text-[#6B7280]">m</span>
              </div>
              <div className="mt-1.5 text-xs font-mono font-semibold text-emerald-700 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {accuracy.passed ? 'PASS ≤ 10.0 m' : 'EXCEEDS 10 m'}
              </div>
            </div>

            <div className="p-5 rounded-[12px] bg-white border border-[#E4E4E7]">
              <div className="text-xs font-semibold uppercase tracking-[0.05em] text-[#6B7280]">
                RMSE (2D)
              </div>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="font-mono text-2xl font-bold tabular-nums text-[#111827]">
                  {accuracy.rmseM.toFixed(2)}
                </span>
                <span className="font-mono text-xs text-[#6B7280]">m</span>
              </div>
              <div className="mt-1.5 text-xs text-[#6B7280]">
                Horizontal root mean sq.
              </div>
            </div>

            <div className="p-5 rounded-[12px] bg-white border border-[#E4E4E7]">
              <div className="text-xs font-semibold uppercase tracking-[0.05em] text-[#6B7280]">
                CE90 (P90)
              </div>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="font-mono text-2xl font-bold tabular-nums text-[#4F46E5]">
                  {accuracy.p90ErrorM.toFixed(2)}
                </span>
                <span className="font-mono text-xs text-[#6B7280]">m</span>
              </div>
              <div className="mt-1.5 text-xs text-[#6B7280]">
                90% targets within
              </div>
            </div>

            <div className="p-5 rounded-[12px] bg-white border border-[#E4E4E7]">
              <div className="text-xs font-semibold uppercase tracking-[0.05em] text-[#6B7280]">
                Max Error
              </div>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="font-mono text-2xl font-bold tabular-nums text-amber-700">
                  {accuracy.maxErrorM.toFixed(2)}
                </span>
                <span className="font-mono text-xs text-[#6B7280]">m</span>
              </div>
              <div className="mt-1.5 text-xs font-mono text-[#6B7280]">
                Min: {accuracy.minErrorM.toFixed(2)} m
              </div>
            </div>

            <div className="p-5 rounded-[12px] bg-white border border-[#E4E4E7]">
              <div className="text-xs font-semibold uppercase tracking-[0.05em] text-[#6B7280]">
                Checkpoints
              </div>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="font-mono text-2xl font-bold tabular-nums text-[#111827]">
                  {accuracy.sampleCount}
                </span>
                <span className="font-mono text-xs text-[#6B7280]">objs</span>
              </div>
              <div className="mt-1.5 text-xs text-[#6B7280]">
                NavIC Ground Truth
              </div>
            </div>
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            {/* Per-Object Error Bar Chart */}
            <div className="lg:col-span-3 p-6 rounded-[12px] bg-white border border-[#E4E4E7]">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="font-display text-base font-bold text-[#111827]">
                    Per-Object Positional Error vs. 10 m Limit
                  </h3>
                  <p className="text-xs text-[#4B5563] mt-0.5">
                    Select any bar to inspect its 2D pixel-to-WGS84 ray projection math
                  </p>
                </div>
                <span className="text-xs font-mono font-semibold text-red-600">
                  --- 10.0 m Target
                </span>
              </div>

              <div className="w-full overflow-x-auto">
                <svg
                  viewBox="0 0 620 220"
                  className="w-full min-w-[460px] h-56"
                  role="img"
                  aria-label="Per-object positional error distribution bar chart"
                >
                  {[0, 2, 4, 6, 8, 10].map((val) => {
                    const y = 185 - (val / maxBarErr) * 160;
                    const isLimit = val === 10;
                    return (
                      <g key={val}>
                        <line
                          x1={38}
                          y1={y}
                          x2={605}
                          y2={y}
                          stroke={isLimit ? '#DC2626' : '#E5E7EB'}
                          strokeWidth={isLimit ? 1.5 : 1}
                          strokeDasharray={isLimit ? '5 4' : undefined}
                        />
                        <text
                          x={32}
                          y={y + 4}
                          textAnchor="end"
                          fill={isLimit ? '#DC2626' : '#6B7280'}
                          fontSize="10"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {val}m
                        </text>
                      </g>
                    );
                  })}

                  {detections.map((det, idx) => {
                    const slotW = (605 - 48) / Math.max(1, detections.length);
                    const barW = Math.min(26, slotW * 0.68);
                    const x = 48 + idx * slotW + (slotW - barW) / 2;
                    const barH = (det.positional_error_m / maxBarErr) * 160;
                    const y = 185 - barH;
                    const isActive = inspected?.object_id === det.object_id;
                    const fill = isActive
                      ? '#4F46E5'
                      : det.positional_error_m <= 5
                      ? '#10B981'
                      : '#F59E0B';

                    return (
                      <g
                        key={det.object_id}
                        onClick={() => setInspectedId(det.object_id)}
                        className="cursor-pointer"
                      >
                        <rect
                          x={x}
                          y={y}
                          width={barW}
                          height={barH}
                          fill={fill}
                          rx={3}
                          opacity={isActive ? 1 : 0.85}
                        />
                        <text
                          x={x + barW / 2}
                          y={y - 5}
                          textAnchor="middle"
                          fill={isActive ? '#4F46E5' : '#4B5563'}
                          fontSize="9"
                          fontWeight={isActive ? 700 : 500}
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {det.positional_error_m.toFixed(1)}
                        </text>
                        <text
                          x={x + barW / 2}
                          y={202}
                          textAnchor="middle"
                          fill={isActive ? '#4F46E5' : '#6B7280'}
                          fontSize="9"
                          fontWeight={isActive ? 700 : 400}
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {det.object_id.slice(-3)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>

            {/* 2D Spatial Residual Polar Scatter Plot */}
            <div className="lg:col-span-2 p-6 rounded-[12px] bg-white border border-[#E4E4E7] flex flex-col">
              <div className="mb-3">
                <h3 className="font-display text-base font-bold text-[#111827]">
                  2D Spatial Residuals (ΔE / ΔN)
                </h3>
                <p className="text-xs text-[#4B5563] mt-0.5">
                  Estimated vs. ground-truth offset in meters
                </p>
              </div>

              <div className="flex-1 flex items-center justify-center">
                <svg
                  viewBox="0 0 240 220"
                  className="w-56 h-56"
                  role="img"
                  aria-label="2D spatial residual scatter plot with 5m and 10m rings"
                >
                  <line x1="120" y1="14" x2="120" y2="206" stroke="#E5E7EB" strokeWidth="1" />
                  <line x1="24" y1="110" x2="216" y2="110" stroke="#E5E7EB" strokeWidth="1" />

                  <circle
                    cx="120"
                    cy="110"
                    r="84"
                    fill="#FEF2F2"
                    fillOpacity="0.35"
                    stroke="#DC2626"
                    strokeWidth="1.2"
                    strokeDasharray="4 4"
                  />
                  <text
                    x="124"
                    y="32"
                    fill="#DC2626"
                    fontSize="9"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    10m Target
                  </text>

                  <circle
                    cx="120"
                    cy="110"
                    r="42"
                    fill="#ECFDF5"
                    fillOpacity="0.45"
                    stroke="#059669"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                  <text
                    x="124"
                    y="73"
                    fill="#059669"
                    fontSize="9"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    5m
                  </text>

                  <circle cx="120" cy="110" r="2.5" fill="#4B5563" />

                  {detections.map((det) => {
                    const cx = 120 + det.delta_east_m * 8.4;
                    const cy = 110 - det.delta_north_m * 8.4;
                    const isActive = inspected?.object_id === det.object_id;
                    return (
                      <circle
                        key={det.object_id}
                        cx={cx}
                        cy={cy}
                        r={isActive ? 5.5 : 3.8}
                        fill={isActive ? '#4F46E5' : '#059669'}
                        stroke="#FFFFFF"
                        strokeWidth={isActive ? 2 : 1.2}
                        className="cursor-pointer"
                        onClick={() => setInspectedId(det.object_id)}
                      />
                    );
                  })}
                </svg>
              </div>
            </div>
          </div>

          {/* Photogrammetric Projection Pipeline Inspector */}
          {inspected && (
            <div className="p-6 rounded-[12px] bg-white border border-[#E4E4E7] space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E5E7EB]">
                <div>
                  <h3 className="font-display text-base font-bold text-[#111827]">
                    Photogrammetric Projection Inspector: {inspected.object_id} —{' '}
                    {inspected.label}
                  </h3>
                  <p className="text-xs text-[#4B5563] mt-0.5">
                    2D Bounding Box → Camera Intrinsics K → Euler Rotation R(r,p,y) → Ray-DEM Intersection → WGS84
                  </p>
                </div>
                <select
                  value={inspected.object_id}
                  onChange={(e) => setInspectedId(e.target.value)}
                  className="px-3.5 py-2 text-xs font-mono bg-white border border-[#E5E7EB] rounded-lg text-[#111827] focus:outline-none focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/15 cursor-pointer"
                  aria-label="Select detection to inspect projection math"
                >
                  {detections.map((d) => (
                    <option key={d.object_id} value={d.object_id}>
                      {d.object_id} ({d.object_class} · {d.positional_error_m.toFixed(2)}m)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs font-mono tabular-nums">
                <div className="p-4 rounded-lg bg-[#FAFAFA] border border-[#E5E7EB] space-y-1.5">
                  <div className="text-[#4F46E5] font-semibold">
                    1. Pixel &amp; Intrinsics
                  </div>
                  <div className="text-[#111827]">
                    BBox: {formatBoundingBox(inspected.bounding_box)}
                  </div>
                  <div className="text-[#4B5563]">
                    Base Pt: ({inspected.projectionTrace.pixelCenter[0]},{' '}
                    {inspected.projectionTrace.pixelCenter[1]}) px
                  </div>
                  <div className="text-[#6B7280]">
                    f={intrinsics.focalLengthMm}mm · {intrinsics.sensorWidthMm}×
                    {intrinsics.sensorHeightMm}mm
                  </div>
                </div>

                <div className="p-4 rounded-lg bg-[#FAFAFA] border border-[#E5E7EB] space-y-1.5">
                  <div className="text-[#4F46E5] font-semibold">
                    2. UAV GNSS &amp; Attitude
                  </div>
                  <div className="text-[#111827]">
                    {inspected.projectionTrace.uavLat.toFixed(5)}°N,{' '}
                    {inspected.projectionTrace.uavLon.toFixed(5)}°E
                  </div>
                  <div className="text-[#4B5563]">
                    AGL: {inspected.projectionTrace.uavAltM} m
                  </div>
                  <div className="text-[#6B7280]">
                    R {inspected.projectionTrace.rollDeg}° / P{' '}
                    {inspected.projectionTrace.pitchDeg}° / Y{' '}
                    {inspected.projectionTrace.yawDeg}°
                  </div>
                </div>

                <div className="p-4 rounded-lg bg-[#FAFAFA] border border-[#E5E7EB] space-y-1.5">
                  <div className="text-[#4F46E5] font-semibold">
                    3. Ray-DEM Intersection
                  </div>
                  <div className="text-[#111827]">
                    Ray: [{inspected.projectionTrace.cameraRay.join(', ')}]
                  </div>
                  <div className="text-[#4B5563]">
                    Slant Range: {inspected.projectionTrace.slantRangeM} m
                  </div>
                  <div className="text-[#6B7280]">
                    ENU: ({inspected.projectionTrace.enuOffsetM[0]}m E,{' '}
                    {inspected.projectionTrace.enuOffsetM[1]}m N)
                  </div>
                </div>

                <div className="p-4 rounded-lg bg-[#FAFAFA] border border-[#E5E7EB] space-y-1.5">
                  <div className="text-emerald-700 font-semibold">
                    4. WGS84 vs. Ground Truth
                  </div>
                  <div className="text-[#111827]">
                    Est: {inspected.latitude.toFixed(5)}°,{' '}
                    {inspected.longitude.toFixed(5)}°
                  </div>
                  <div className="text-[#4B5563]">
                    Ref: {inspected.ground_truth.lat.toFixed(5)}°,{' '}
                    {inspected.ground_truth.lon.toFixed(5)}°
                  </div>
                  <div className="text-emerald-700 font-semibold">
                    Error: {inspected.positional_error_m.toFixed(2)} m (ΔE{' '}
                    {inspected.delta_east_m}m, ΔN {inspected.delta_north_m}m)
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
