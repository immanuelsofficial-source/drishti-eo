import React from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Printer,
  X,
} from 'lucide-react';
import {
  AccuracyMetrics,
  CustomHazardPin,
  DisasterScenario,
  ExplainableResponsePlan,
  GeoreferencedDetection,
  ResponseResource,
} from '../types/disaster';

interface SitrepModalProps {
  open: boolean;
  onClose: () => void;
  scenario: DisasterScenario;
  detections: GeoreferencedDetection[];
  accuracy: AccuracyMetrics;
  plans: ExplainableResponsePlan[];
  resources: ResponseResource[];
  customHazards: CustomHazardPin[];
  roadOverrideCount: number;
  missionClockMin: number;
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export const SitrepModal: React.FC<SitrepModalProps> = ({
  open,
  onClose,
  scenario,
  detections,
  accuracy,
  plans,
  resources,
  customHazards,
  roadOverrideCount,
  missionClockMin,
}) => {
  if (!open) return null;

  const totalPersons = plans.reduce((s, p) => s + p.detectedPersons, 0);
  const severeBuildings = detections.filter(
    (d) =>
      d.object_class === 'building' &&
      (d.damage_level === 'Severe' ||
        d.damage_level === 'Submerged' ||
        d.damage_level === 'Collapsed')
  ).length;
  const strandedVehicles = detections.filter(
    (d) => d.object_class === 'vehicle'
  ).length;
  const blockedRoads = scenario.roadSegments.filter(
    (r) => r.status === 'blocked'
  );
  const partialRoads = scenario.roadSegments.filter(
    (r) => r.status === 'partial'
  );
  const passableRoads = scenario.roadSegments.filter(
    (r) => r.status === 'passable'
  );
  const dispatchedPlans = plans.filter((p) => p.status === 'dispatched');
  const generatedUtc = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';

  const handlePrintPdf = () => {
    window.print();
  };

  const handleDownloadHtml = () => {
    const planRows = plans
      .map(
        (p, idx) => `
      <tr>
        <td>#${idx + 1} · ${escapeHtml(p.sectorCode)}</td>
        <td><strong>${escapeHtml(p.zoneName)}</strong></td>
        <td>${p.priorityScore}/100 (${escapeHtml(p.urgency)})</td>
        <td>${p.detectedPersons}</td>
        <td>${p.route ? `${escapeHtml(p.route.routeId)} · ${p.route.distanceKm} km · ETA ${p.route.etaMinutes} min` : 'Air / Boat Corridor'}</td>
        <td>${escapeHtml(p.status.toUpperCase())}${p.dispatchedAt ? ` (${escapeHtml(p.dispatchedAt)})` : ''}</td>
      </tr>`
      )
      .join('');

    const resourceRows = resources
      .map(
        (r) => `
      <tr>
        <td>${escapeHtml(r.label)}</td>
        <td>${escapeHtml(r.baseName)}</td>
        <td>${r.deployedUnits} / ${r.totalUnits}</td>
        <td>${r.availableUnits}</td>
        <td>${r.speedKmh} km/h</td>
      </tr>`
      )
      .join('');

    const htmlDoc = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>SITREP — ${escapeHtml(scenario.eventCode)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #111827; margin: 32px; line-height: 1.5; }
  h1 { font-size: 22px; margin: 0 0 4px 0; }
  h2 { font-size: 14px; text-transform: uppercase; letter-spacing: 0.05em; color: #4F46E5; border-bottom: 1px solid #E5E7EB; padding-bottom: 6px; margin-top: 24px; }
  .meta { font-size: 12px; color: #4B5563; margin-bottom: 16px; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin: 16px 0; }
  .kpi { border: 1px solid #E4E4E7; border-radius: 8px; padding: 12px; }
  .kpi-label { font-size: 11px; text-transform: uppercase; color: #6B7280; }
  .kpi-val { font-size: 18px; font-weight: 700; margin-top: 4px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 8px; }
  th, td { text-align: left; border-bottom: 1px solid #E5E7EB; padding: 8px 10px; }
  th { background: #F9FAFB; font-weight: 600; color: #374151; }
</style>
</head>
<body>
  <div style="font-size:11px;font-weight:700;color:#4F46E5;letter-spacing:0.06em;">ISRO DMSP · DRISHTI-EO SITUATION REPORT (SITREP)</div>
  <h1>${escapeHtml(scenario.title)}</h1>
  <div class="meta">${escapeHtml(scenario.region)} · Event Code: ${escapeHtml(scenario.eventCode)} · Generated: ${escapeHtml(generatedUtc)} · Mission Clock: T+${missionClockMin.toFixed(1)} min</div>
  <div class="grid">
    <div class="kpi"><div class="kpi-label">Stranded Persons</div><div class="kpi-val">${totalPersons}</div></div>
    <div class="kpi"><div class="kpi-label">Impacted Structures</div><div class="kpi-val">${severeBuildings}</div></div>
    <div class="kpi"><div class="kpi-label">Georef Mean Error</div><div class="kpi-val">${accuracy.meanErrorM.toFixed(2)} m (${accuracy.passed ? 'PASS' : 'FAIL'})</div></div>
    <div class="kpi"><div class="kpi-label">Dispatched Plans</div><div class="kpi-val">${dispatchedPlans.length} / ${plans.length}</div></div>
  </div>
  <h2>1. Georeferencing &amp; Earth Observation Validation</h2>
  <p style="font-size:13px;">Optical: ${escapeHtml(scenario.satelliteSources.optical)} · SAR: ${escapeHtml(scenario.satelliteSources.sar)} · UAV: ${escapeHtml(scenario.satelliteSources.uavPlatform)}. Direct photogrammetry verified across ${accuracy.sampleCount} targets: Mean Positional Error ${accuracy.meanErrorM.toFixed(2)} m, RMSE ${accuracy.rmseM.toFixed(2)} m, CE90 ${accuracy.p90ErrorM.toFixed(2)} m, Max ${accuracy.maxErrorM.toFixed(2)} m (DMSP Threshold ≤ ${accuracy.passThresholdM.toFixed(1)} m).</p>
  <h2>2. Road Accessibility &amp; Field Hazard Status</h2>
  <p style="font-size:13px;">Passable: ${passableRoads.length} · Partial: ${partialRoads.length} · Blocked: ${blockedRoads.length} (${blockedRoads.map((r) => escapeHtml(`${r.id} ${r.name}`)).join(', ') || 'None'}). Manual road edits: ${roadOverrideCount}. Operator-dropped hazard pins: ${customHazards.length}.</p>
  <h2>3. Prioritized Emergency Response Plans</h2>
  <table><thead><tr><th>Priority</th><th>Sector</th><th>Score</th><th>Persons</th><th>Dijkstra Route</th><th>Status</th></tr></thead><tbody>${planRows}</tbody></table>
  <h2>4. NDRF &amp; Medical Resource Deployment Ledger</h2>
  <table><thead><tr><th>Resource Unit</th><th>Staging Base</th><th>Deployed / Total</th><th>Available</th><th>Convoy Speed</th></tr></thead><tbody>${resourceRows}</tbody></table>
</body>
</html>`;

    const blob = new Blob([htmlDoc], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `DRISHTI-EO_SITREP_${scenario.eventCode}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="sitrep-print-modal fixed inset-0 z-[2000] bg-gray-900/50 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Situation Report SITREP Preview and Export"
    >
      <div className="sitrep-print-sheet bg-white border border-[#E4E4E7] rounded-[12px] w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden shadow-xl">
        {/* Modal Action Header (hidden when printing) */}
        <div className="no-print px-6 py-4 border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3 bg-white">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-indigo-50 text-[#4F46E5] flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[#111827]">
                Situation Report (SITREP) Briefing
              </h2>
              <p className="text-xs text-[#6B7280]">
                Formatted operational export for Emergency Operations Centers &amp; evaluators
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="px-4 py-2 text-sm font-medium text-[#111827] bg-white hover:bg-[#FAFAFA] active:scale-[0.98] border border-[#E4E4E7] rounded-lg flex items-center gap-2 transition-all cursor-pointer"
            >
              <Download className="w-4 h-4 text-[#4F46E5]" />
              Download HTML
            </button>
            <button
              type="button"
              onClick={handlePrintPdf}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] active:scale-[0.98] rounded-lg flex items-center gap-2 transition-all cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-[#6B7280] hover:text-[#111827] rounded-lg hover:bg-[#FAFAFA] cursor-pointer"
              aria-label="Close SITREP modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="sitrep-print-body flex-1 overflow-y-auto p-6 sm:p-8 space-y-6 bg-white">
          {/* Official Briefing Banner */}
          <div className="pb-5 border-b border-[#E5E7EB] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <div className="text-xs font-semibold uppercase tracking-[0.06em] text-[#4F46E5]">
                ISRO Disaster Management Support Programme (DMSP) · Operational SITREP
              </div>
              <h1 className="font-display text-2xl font-bold text-[#111827] mt-1">
                {scenario.title}
              </h1>
              <div className="text-sm text-[#4B5563] mt-1">
                {scenario.region} · Event ID:{' '}
                <span className="font-mono font-semibold text-[#111827]">
                  {scenario.eventCode}
                </span>
              </div>
            </div>
            <div className="text-xs font-mono text-[#4B5563] sm:text-right tabular-nums space-y-0.5">
              <div>Generated: {generatedUtc}</div>
              <div>Event Time: {scenario.eventDate}</div>
              <div>Mission Clock: T+{missionClockMin.toFixed(1)} min</div>
            </div>
          </div>

          {/* Executive KPI Grid */}
          <div className="print-avoid-break grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="p-4 rounded-lg border border-[#E5E7EB] bg-[#FAFAFA]">
              <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#6B7280]">
                Detected Casualties / Persons
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-red-600 tabular-nums">
                {totalPersons}
              </div>
              <div className="text-xs text-[#6B7280] mt-0.5">
                Across {plans.length} priority sectors
              </div>
            </div>

            <div className="p-4 rounded-lg border border-[#E5E7EB] bg-[#FAFAFA]">
              <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#6B7280]">
                Damaged Infrastructure
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-amber-700 tabular-nums">
                {severeBuildings}
              </div>
              <div className="text-xs text-[#6B7280] mt-0.5">
                + {strandedVehicles} stranded vehicles
              </div>
            </div>

            <div className="p-4 rounded-lg border border-[#E5E7EB] bg-[#FAFAFA]">
              <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#6B7280]">
                Georef Validation
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                {accuracy.meanErrorM.toFixed(2)} m
              </div>
              <div className="text-xs text-emerald-700 font-medium flex items-center gap-1 mt-0.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {accuracy.passed ? 'PASS ≤ 10.0 m MPE' : 'EXCEEDS THRESHOLD'}
              </div>
            </div>

            <div className="p-4 rounded-lg border border-[#E5E7EB] bg-[#FAFAFA]">
              <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#6B7280]">
                Active Dispatch Orders
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#4F46E5] tabular-nums">
                {dispatchedPlans.length} / {plans.length}
              </div>
              <div className="text-xs text-[#6B7280] mt-0.5">
                {blockedRoads.length} roads blocked · {customHazards.length} hazard pins
              </div>
            </div>
          </div>

          {/* Section 1: Satellite Acquisition & Sub-10m Accuracy */}
          <div className="print-avoid-break space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-[#4F46E5] pb-1.5 border-b border-[#E5E7EB]">
              1. Earth Observation Sources &amp; Sub-10 m Georeferencing Verification
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-lg bg-[#FAFAFA] border border-[#E5E7EB] space-y-1">
                <div className="font-semibold text-[#111827]">
                  Multimodal Sensor Fusion
                </div>
                <div className="text-[#4B5563]">
                  Optical: <span className="font-mono text-[#111827]">{scenario.satelliteSources.optical}</span>
                </div>
                <div className="text-[#4B5563]">
                  SAR: <span className="font-mono text-[#111827]">{scenario.satelliteSources.sar}</span>
                </div>
                <div className="text-[#4B5563]">
                  UAV: <span className="font-mono text-[#111827]">{scenario.satelliteSources.uavPlatform}</span>
                </div>
                {scenario.prePostMetadata && (
                  <div className="text-[#4B5563] pt-1 font-mono">
                    {scenario.prePostMetadata.windSpeedKmh
                      ? `Winds ${scenario.prePostMetadata.windSpeedKmh} km/h · Surge ${scenario.prePostMetadata.stormSurgeM} m`
                      : scenario.prePostMetadata.magnitudeMw
                      ? `Magnitude Mw ${scenario.prePostMetadata.magnitudeMw} · Collapse Density ${scenario.prePostMetadata.collapseDensityPct}%`
                      : `Mean Depth ${scenario.prePostMetadata.meanInundationDepthM} m · Flood Extent ${scenario.prePostMetadata.floodedAreaSqKm} km²`}
                  </div>
                )}
              </div>

              <div className="p-3.5 rounded-lg bg-[#FAFAFA] border border-[#E5E7EB] space-y-1 font-mono tabular-nums">
                <div className="font-sans font-semibold text-[#111827]">
                  Photogrammetric Error Budget ({accuracy.sampleCount} targets)
                </div>
                <div className="text-[#4B5563]">
                  Mean Positional Error (MPE):{' '}
                  <strong className="text-emerald-700">{accuracy.meanErrorM.toFixed(2)} m</strong>
                </div>
                <div className="text-[#4B5563]">
                  Root Mean Square Error (RMSE):{' '}
                  <strong className="text-[#111827]">{accuracy.rmseM.toFixed(2)} m</strong>
                </div>
                <div className="text-[#4B5563]">
                  CE90 (90th Percentile):{' '}
                  <strong className="text-[#111827]">{accuracy.p90ErrorM.toFixed(2)} m</strong>
                </div>
                <div className="text-[#4B5563]">
                  Max Residual Error:{' '}
                  <strong className="text-[#111827]">{accuracy.maxErrorM.toFixed(2)} m</strong>{' '}
                  (Limit ≤ {accuracy.passThresholdM.toFixed(1)} m)
                </div>
              </div>
            </div>
          </div>

          {/* Section 2: Prioritized Sectors & Rescue Routes */}
          <div className="print-avoid-break space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-[#4F46E5] pb-1.5 border-b border-[#E5E7EB]">
              2. Prioritized Response Plans &amp; Dijkstra Rescue Routes
            </h3>
            <div className="overflow-x-auto border border-[#E5E7EB] rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#FAFAFA] border-b border-[#E5E7EB] text-[#6B7280] font-semibold uppercase">
                    <th className="py-2.5 px-3">Sector</th>
                    <th className="py-2.5 px-3">Score</th>
                    <th className="py-2.5 px-3">Persons</th>
                    <th className="py-2.5 px-3">Assigned Units</th>
                    <th className="py-2.5 px-3">Computed Corridor</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {plans.map((plan) => (
                    <tr key={plan.planId}>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-[#111827]">{plan.zoneName}</div>
                        <div className="font-mono text-[11px] text-[#6B7280]">{plan.sectorCode}</div>
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-[#111827]">
                        {plan.priorityScore}/100 · {plan.urgency}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-red-600 font-semibold">
                        {plan.detectedPersons}
                      </td>
                      <td className="py-2.5 px-3 text-[#4B5563]">
                        {plan.allocations
                          .map((a) => `${a.quantity}× ${a.label}`)
                          .join(', ') || 'Reserve Staging'}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[#4B5563]">
                        {plan.route
                          ? `${plan.route.routeId} (${plan.route.distanceKm} km, ETA ${plan.route.etaMinutes}m)`
                          : 'Air / Boat Only'}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold">
                        <span
                          className={
                            plan.status === 'dispatched'
                              ? 'text-emerald-700'
                              : plan.status === 'approved'
                              ? 'text-[#4F46E5]'
                              : 'text-[#6B7280]'
                          }
                        >
                          {plan.status.toUpperCase()}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 3: Road Network & Custom Field Hazards */}
          <div className="print-avoid-break space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-[#4F46E5] pb-1.5 border-b border-[#E5E7EB]">
              3. Road Accessibility &amp; Field Operator Hazard Overrides
            </h3>
            <div className="text-xs text-[#4B5563] space-y-1.5">
              <div>
                Road Graph Summary:{' '}
                <strong className="text-emerald-700">{passableRoads.length} Passable</strong> ·{' '}
                <strong className="text-amber-700">{partialRoads.length} Partial</strong> ·{' '}
                <strong className="text-red-600">{blockedRoads.length} Blocked</strong>
                {roadOverrideCount > 0 && (
                  <span className="ml-2 font-mono text-[#4F46E5]">
                    ({roadOverrideCount} operator road edit{roadOverrideCount > 1 ? 's' : ''} applied)
                  </span>
                )}
              </div>
              {blockedRoads.length > 0 && (
                <div>
                  Blocked Arteries:{' '}
                  <span className="font-mono text-[#111827]">
                    {blockedRoads.map((r) => `${r.id} ${r.name}`).join(' · ')}
                  </span>
                </div>
              )}
              {customHazards.length > 0 && (
                <div>
                  Operator Hazard Pins:{' '}
                  <span className="font-mono text-[#111827]">
                    {customHazards
                      .map(
                        (h) =>
                          `${h.label} (${h.lat.toFixed(4)}°N, ${h.lon.toFixed(4)}°E)`
                      )
                      .join(' · ')}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Section 4: Resource Inventory Ledger */}
          <div className="print-avoid-break space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-[#4F46E5] pb-1.5 border-b border-[#E5E7EB]">
              4. NDRF &amp; Medical Resource Deployment Ledger
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {resources.map((res) => (
                <div
                  key={res.id}
                  className="p-3 rounded-lg bg-[#FAFAFA] border border-[#E5E7EB] flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-[#111827]">{res.label}</div>
                    <div className="text-[#6B7280]">{res.baseName}</div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="font-semibold text-[#111827]">
                      {res.deployedUnits} deployed / {res.totalUnits} total
                    </div>
                    <div className="text-[#6B7280]">
                      {res.availableUnits} standby · {res.speedKmh} km/h
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
