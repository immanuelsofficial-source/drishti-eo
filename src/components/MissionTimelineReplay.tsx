import React, { useMemo } from 'react';
import {
  CheckCircle2,
  Clock,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  Send,
  Truck,
  Users,
} from 'lucide-react';
import {
  DisasterScenario,
  ExplainableResponsePlan,
  ResponseResource,
} from '../types/disaster';

interface MissionTimelineReplayProps {
  scenario: DisasterScenario;
  plans: ExplainableResponsePlan[];
  resources: ResponseResource[];
  missionClockMin: number;
  maxMissionMin: number;
  isPlaying: boolean;
  playbackSpeed: 1 | 2 | 5;
  onTogglePlay: () => void;
  onChangeClock: (min: number) => void;
  onChangeSpeed: (speed: 1 | 2 | 5) => void;
  onResetClock: () => void;
  onDispatchPlan: (planId: string) => void;
  onSelectZone: (zoneId: string) => void;
}

export interface ComputedUnitTimeline {
  key: string;
  planId: string;
  zoneId: string;
  zoneName: string;
  sectorCode: string;
  resourceLabel: string;
  resourceType: ResponseResource['type'];
  quantity: number;
  baseName: string;
  speedKmh: number;
  distanceKm: number;
  departMin: number;
  travelMin: number;
  arrivalMin: number;
  evacDurationMin: number;
  completeMin: number;
  status: 'pending' | 'approved' | 'dispatched';
  livePhase: 'standby' | 'en_route' | 'on_scene' | 'completed';
  travelProgressPct: number;
  evacProgressPct: number;
  evacuatedPersons: number;
  targetPersons: number;
}

function formatClock(minutes: number): string {
  const clamped = Math.max(0, minutes);
  const mins = Math.floor(clamped);
  const secs = Math.round((clamped - mins) * 60);
  const adjMins = secs === 60 ? mins + 1 : mins;
  const adjSecs = secs === 60 ? 0 : secs;
  return `T+${String(adjMins).padStart(2, '0')}:${String(adjSecs).padStart(2, '0')}`;
}

export function computePlanTimelines(
  plans: ExplainableResponsePlan[],
  resources: ResponseResource[],
  missionClockMin: number
): ComputedUnitTimeline[] {
  const rows: ComputedUnitTimeline[] = [];

  plans.forEach((plan, pIdx) => {
    const distanceKm = plan.route?.distanceKm ?? 2.4;
    const departMin =
      plan.status === 'dispatched'
        ? plan.dispatchedAtMissionMin ?? 0
        : pIdx * 2;
    const isDispatched = plan.status === 'dispatched';
    const allocs = plan.allocations;
    const evacShareDenom = Math.max(1, allocs.length);

    allocs.forEach((alloc, aIdx) => {
      const resMeta = resources.find((r) => r.type === alloc.resourceType);
      const speedKmh = resMeta?.speedKmh ?? 30;
      const partialPenalty = plan.route?.usesPartialSegments ? 1.22 : 1.0;
      const airWaterPenalty = !plan.route ? 1.35 : 1.0;
      const rawTravelMin =
        (distanceKm / Math.max(10, speedKmh)) * 60 * partialPenalty * airWaterPenalty +
        1.5;
      const travelMin = Number(Math.max(2.0, rawTravelMin).toFixed(1));
      const arrivalMin = Number((departMin + travelMin).toFixed(1));
      const targetPersons = Math.max(
        0,
        Math.round(plan.detectedPersons / evacShareDenom)
      );
      const evacDurationMin = Number(
        Math.max(4.5, targetPersons * 1.15 + 3.0).toFixed(1)
      );
      const completeMin = Number((arrivalMin + evacDurationMin).toFixed(1));

      let livePhase: ComputedUnitTimeline['livePhase'] = 'standby';
      let travelProgressPct = 0;
      let evacProgressPct = 0;

      if (isDispatched) {
        if (missionClockMin < departMin) {
          livePhase = 'standby';
        } else if (missionClockMin < arrivalMin) {
          livePhase = 'en_route';
          travelProgressPct = Math.min(
            100,
            Math.max(0, ((missionClockMin - departMin) / travelMin) * 100)
          );
        } else if (missionClockMin < completeMin) {
          livePhase = 'on_scene';
          travelProgressPct = 100;
          evacProgressPct = Math.min(
            100,
            Math.max(0, ((missionClockMin - arrivalMin) / evacDurationMin) * 100)
          );
        } else {
          livePhase = 'completed';
          travelProgressPct = 100;
          evacProgressPct = 100;
        }
      }

      const evacuatedPersons = Math.round(
        (evacProgressPct / 100) * targetPersons
      );

      rows.push({
        key: `${plan.planId}-${alloc.resourceType}-${aIdx}`,
        planId: plan.planId,
        zoneId: plan.zoneId,
        zoneName: plan.zoneName,
        sectorCode: plan.sectorCode,
        resourceLabel: alloc.label,
        resourceType: alloc.resourceType,
        quantity: alloc.quantity,
        baseName: alloc.fromBaseName,
        speedKmh,
        distanceKm,
        departMin,
        travelMin,
        arrivalMin,
        evacDurationMin,
        completeMin,
        status: plan.status,
        livePhase,
        travelProgressPct,
        evacProgressPct,
        evacuatedPersons,
        targetPersons,
      });
    });
  });

  return rows;
}

export const MissionTimelineReplay: React.FC<MissionTimelineReplayProps> = ({
  scenario,
  plans,
  resources,
  missionClockMin,
  maxMissionMin,
  isPlaying,
  playbackSpeed,
  onTogglePlay,
  onChangeClock,
  onChangeSpeed,
  onResetClock,
  onDispatchPlan,
  onSelectZone,
}) => {
  const timelines = useMemo(
    () => computePlanTimelines(plans, resources, missionClockMin),
    [plans, resources, missionClockMin]
  );

  const dispatchedPlans = plans.filter((p) => p.status === 'dispatched');
  const pendingPlans = plans.filter((p) => p.status !== 'dispatched');

  const totalTargetPersons = plans.reduce((s, p) => s + p.detectedPersons, 0);
  const totalEvacuated = Math.min(
    totalTargetPersons,
    timelines.reduce((s, t) => s + t.evacuatedPersons, 0)
  );
  const arrivedUnitsCount = timelines.filter(
    (t) => t.livePhase === 'on_scene' || t.livePhase === 'completed'
  ).length;
  const enRouteUnitsCount = timelines.filter(
    (t) => t.livePhase === 'en_route'
  ).length;

  const axisTicks = [0, 10, 20, 30, 40, maxMissionMin];

  const handleDispatchTopAndSimulate = () => {
    const firstPending = pendingPlans[0];
    if (firstPending) {
      onDispatchPlan(firstPending.planId);
    }
    if (!isPlaying) {
      onTogglePlay();
    }
  };

  return (
    <div className="bg-white border border-[#E4E4E7] rounded-[12px] p-6 sm:p-8 space-y-6">
      {/* Header & Live Clock Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-[#E5E7EB]">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.05em] text-[#4F46E5]">
            What-If Resource &amp; ETA Simulation · {scenario.eventCode}
          </div>
          <h3 className="font-display text-xl font-bold text-[#111827] mt-1">
            Mission Dispatch Timeline &amp; Live Convoy Replay
          </h3>
          <p className="text-sm text-[#4B5563] mt-1">
            Track real-time arrival ETAs and on-scene evacuation progress calculated from unit speeds and active Dijkstra rescue routes. Dispatched convoys animate live on the GIS map.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="px-3.5 py-2 rounded-lg bg-[#FAFAFA] border border-[#E5E7EB] font-mono text-sm font-bold text-[#111827] tabular-nums flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#4F46E5]" />
            {formatClock(missionClockMin)}
          </div>

          <button
            type="button"
            onClick={onTogglePlay}
            className="px-4 py-2 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] active:scale-[0.98] rounded-lg flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
          >
            {isPlaying ? (
              <>
                <Pause className="w-4 h-4" />
                Pause
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                Play Replay
              </>
            )}
          </button>

          <div
            role="group"
            aria-label="Simulation replay speed"
            className="flex items-center gap-1 p-1 bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg"
          >
            {([1, 2, 5] as const).map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => onChangeSpeed(spd)}
                className={`px-2.5 py-1 text-xs font-mono font-semibold rounded-md transition-all cursor-pointer ${
                  playbackSpeed === spd
                    ? 'bg-[#4F46E5] text-white'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onResetClock}
            className="p-2 text-[#4B5563] hover:text-[#111827] bg-white hover:bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg transition-colors cursor-pointer"
            title="Reset mission clock to T+00:00"
            aria-label="Reset mission clock"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Live Mission Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-lg bg-[#FAFAFA] border border-[#E5E7EB]">
          <div className="text-xs font-semibold uppercase tracking-[0.05em] text-[#6B7280] flex items-center justify-between">
            <span>Dispatched Plans</span>
            <Send className="w-4 h-4 text-[#4F46E5]" />
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold text-[#111827] tabular-nums">
            {dispatchedPlans.length} / {plans.length}
          </div>
        </div>

        <div className="p-4 rounded-lg bg-[#FAFAFA] border border-[#E5E7EB]">
          <div className="text-xs font-semibold uppercase tracking-[0.05em] text-[#6B7280] flex items-center justify-between">
            <span>Convoys En Route</span>
            <Truck className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold text-amber-700 tabular-nums">
            {enRouteUnitsCount}
          </div>
        </div>

        <div className="p-4 rounded-lg bg-[#FAFAFA] border border-[#E5E7EB]">
          <div className="text-xs font-semibold uppercase tracking-[0.05em] text-[#6B7280] flex items-center justify-between">
            <span>On Scene / Done</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold text-emerald-700 tabular-nums">
            {arrivedUnitsCount}
          </div>
        </div>

        <div className="p-4 rounded-lg bg-[#FAFAFA] border border-[#E5E7EB]">
          <div className="text-xs font-semibold uppercase tracking-[0.05em] text-[#6B7280] flex items-center justify-between">
            <span>Evacuated Persons</span>
            <Users className="w-4 h-4 text-[#4F46E5]" />
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold text-[#111827] tabular-nums">
            {totalEvacuated}{' '}
            <span className="text-sm font-normal text-[#6B7280]">
              / {totalTargetPersons}
            </span>
          </div>
        </div>
      </div>

      {/* Mission Clock Scrubber */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs font-mono text-[#6B7280]">
          <span>Mission Timeline Scrubber (0 – {maxMissionMin} min)</span>
          <span className="text-[#4F46E5] font-semibold">
            {dispatchedPlans.length === 0
              ? 'Previewing Projected ETAs — Dispatch a plan to animate live convoys'
              : `Live Replay Active · ${formatClock(missionClockMin)}`}
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={maxMissionMin}
          step={0.2}
          value={missionClockMin}
          onChange={(e) => onChangeClock(Number(e.target.value))}
          className="w-full command-slider"
          aria-label="Mission replay timeline scrubber"
        />
        <div className="flex justify-between text-[11px] font-mono text-[#9CA3AF] tabular-nums">
          {axisTicks.map((t) => (
            <span key={t}>T+{t}m</span>
          ))}
        </div>
      </div>

      {/* Quick Action Bar if no plans dispatched yet */}
      {dispatchedPlans.length === 0 && pendingPlans.length > 0 && (
        <div className="p-4 rounded-lg bg-indigo-50/70 border border-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-sm text-[#111827]">
            <span className="font-semibold">Ready for live convoy simulation:</span>{' '}
            Dispatch {pendingPlans[0].sectorCode} ({pendingPlans[0].zoneName}) to watch rescue units move along their Dijkstra route on the map.
          </div>
          <button
            type="button"
            onClick={handleDispatchTopAndSimulate}
            className="px-4 py-2 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] active:scale-[0.98] rounded-lg flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <Send className="w-4 h-4" />
            Dispatch Top Plan &amp; Simulate
          </button>
        </div>
      )}

      {/* Interactive Gantt Timeline Rows */}
      <div className="space-y-3">
        {timelines.map((row) => {
          const leftPct = Math.min(96, (row.departMin / maxMissionMin) * 100);
          const travelWidthPct = Math.min(
            100 - leftPct,
            (row.travelMin / maxMissionMin) * 100
          );
          const evacWidthPct = Math.min(
            100 - leftPct - travelWidthPct,
            (row.evacDurationMin / maxMissionMin) * 100
          );
          const cursorPct = Math.min(100, (missionClockMin / maxMissionMin) * 100);

          const isDispatched = row.status === 'dispatched';
          const statusLabel = !isDispatched
            ? 'Projected'
            : row.livePhase === 'completed'
            ? 'Evacuation Done'
            : row.livePhase === 'on_scene'
            ? `On Scene (${Math.round(row.evacProgressPct)}%)`
            : row.livePhase === 'en_route'
            ? `En Route (${Math.round(row.travelProgressPct)}%)`
            : 'Staged';

          const statusTone = !isDispatched
            ? 'text-[#6B7280]'
            : row.livePhase === 'completed'
            ? 'text-emerald-700'
            : row.livePhase === 'on_scene'
            ? 'text-[#4F46E5]'
            : 'text-amber-700';

          return (
            <div
              key={row.key}
              className="p-4 rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] hover:border-[#D4D4D8] transition-colors space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <button
                    type="button"
                    onClick={() => onSelectZone(row.zoneId)}
                    className="font-mono text-xs font-semibold text-[#4F46E5] hover:underline cursor-pointer"
                  >
                    {row.sectorCode}
                  </button>
                  <span className="font-semibold text-[#111827]">
                    {row.quantity}× {row.resourceLabel}
                  </span>
                  <span className="text-xs text-[#6B7280]">
                    → {row.zoneName}
                  </span>
                </div>

                <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                  <span className="text-[#4B5563] flex items-center gap-1">
                    <Navigation className="w-3.5 h-3.5 text-[#6B7280]" />
                    {row.distanceKm} km · {row.speedKmh} km/h
                  </span>
                  <span className="text-[#111827] font-semibold">
                    ETA T+{row.arrivalMin}m
                  </span>
                  <span className={`font-semibold ${statusTone}`}>
                    {statusLabel}
                  </span>
                </div>
              </div>

              {/* Horizontal Arrival & Evacuation Gantt Track */}
              <div className="relative h-6 rounded-md bg-white border border-[#E5E7EB] overflow-hidden">
                {/* Travel Transit Segment */}
                <div
                  className={`absolute top-1 bottom-1 rounded-l-sm transition-all ${
                    isDispatched
                      ? 'bg-[#4F46E5]/85'
                      : 'bg-[#4F46E5]/25 border border-dashed border-[#4F46E5]/60'
                  }`}
                  style={{
                    left: `${leftPct}%`,
                    width: `${Math.max(2, travelWidthPct)}%`,
                  }}
                  title={`Transit: T+${row.departMin}m to T+${row.arrivalMin}m (${row.travelMin} min)`}
                />

                {/* On-Scene Evacuation Segment */}
                <div
                  className={`absolute top-1 bottom-1 rounded-r-sm transition-all ${
                    isDispatched
                      ? 'bg-emerald-500/80'
                      : 'bg-emerald-500/20 border border-dashed border-emerald-600/50'
                  }`}
                  style={{
                    left: `${leftPct + travelWidthPct}%`,
                    width: `${Math.max(2, evacWidthPct)}%`,
                  }}
                  title={`On-Scene Rescue: T+${row.arrivalMin}m to T+${row.completeMin}m`}
                />

                {/* Live Playhead Needle */}
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-[#111827] z-10 pointer-events-none"
                  style={{ left: `${cursorPct}%` }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6B7280]">
                <span>
                  Base: <strong className="text-[#4B5563]">{row.baseName}</strong>
                </span>
                <div className="flex items-center gap-4 font-mono tabular-nums">
                  <span>
                    Transit: {row.travelMin}m · Arrival: T+{row.arrivalMin}m ·
                    Clear: T+{row.completeMin}m
                  </span>
                  {!isDispatched && (
                    <button
                      type="button"
                      onClick={() => onDispatchPlan(row.planId)}
                      className="text-[#4F46E5] hover:text-[#4338CA] font-sans font-semibold cursor-pointer"
                    >
                      Dispatch Now
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Compact Color Key */}
      <div className="flex flex-wrap items-center gap-5 pt-2 text-xs text-[#6B7280]">
        <span className="flex items-center gap-2">
          <span className="w-3 h-2.5 rounded-xs bg-[#4F46E5]" />
          En-Route Convoy Transit
        </span>
        <span className="flex items-center gap-2">
          <span className="w-3 h-2.5 rounded-xs bg-emerald-500" />
          On-Scene Rescue &amp; Evacuation
        </span>
        <span className="flex items-center gap-2">
          <span className="w-3 h-2.5 rounded-xs border border-dashed border-[#4F46E5] bg-[#4F46E5]/20" />
          Projected (Pending Dispatch)
        </span>
      </div>
    </div>
  );
};
