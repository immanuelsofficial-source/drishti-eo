import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Columns2,
  Cpu,
  Crosshair,
  FileText,
  Map as MapIcon,
  Radio,
  SlidersHorizontal,
  Video,
} from 'lucide-react';
import { DISASTER_SCENARIOS } from './data/scenarios';
import {
  DEFAULT_SIMULATION_CONFIGS,
  generateSimulatedScenario,
} from './data/scenarioGenerator';
import {
  CameraIntrinsics,
  CustomHazardPin,
  DisasterScenario,
  DisasterType,
  GeoreferencedDetection,
  LayerVisibility,
  ObjectClass,
  PlanDispatchState,
  ResponseResource,
  RoadStatus,
  SimulationConfig,
} from './types/disaster';
import {
  buildGeoreferencedDetections,
  evaluateGeoreferencingAccuracy,
  haversineDistanceM,
} from './utils/georeferencing';
import { runMultiAgentPipeline } from './agents/multiAgentOrchestrator';
import { TopMissionBar } from './components/TopMissionBar';
import { LayerControlRail } from './components/LayerControlRail';
import {
  InteractiveMapView,
  MapToolMode,
} from './components/InteractiveMapView';
import { AnnotatedVideoPlayer } from './components/AnnotatedVideoPlayer';
import { AgentCommandDrawer } from './components/AgentCommandDrawer';
import {
  AgenticAIPipeline,
  OrchestrationMode,
} from './components/AgenticAIPipeline';
import { DetectionExportTable } from './components/DetectionExportTable';
import { AccuracyDashboardModal } from './components/AccuracyDashboardModal';
import { ArchitectureOverviewModal } from './components/ArchitectureOverviewModal';
import { MissionTimelineReplay } from './components/MissionTimelineReplay';
import { SitrepModal } from './components/SitrepModal';
import { AiCommanderPanel } from './components/AiCommanderPanel';

type WorkspaceMode = 'split' | 'map' | 'video';

const MAX_MISSION_MIN = 45;

const SCENARIO_TABS: { id: DisasterType; label: string }[] = [
  { id: 'flood', label: 'Floods' },
  { id: 'cyclone', label: 'Cyclone' },
  { id: 'earthquake', label: 'Earthquake' },
];

const DEFAULT_LAYERS: LayerVisibility = {
  postOptical: true,
  preOpticalCompare: false,
  compareSplitPct: 48,
  sarOverlay: false,
  sarOpacity: 0.72,
  hyperspectralOverlay: false,
  roads: true,
  populationHeatmap: false,
  facilities: true,
  responseRoutes: true,
  uavFlightPath: true,
  detections: {
    person: true,
    vehicle: true,
    building: true,
    affected_area: true,
  },
};

function nextRoadStatus(current: RoadStatus): RoadStatus {
  if (current === 'passable') return 'partial';
  if (current === 'partial') return 'blocked';
  return 'passable';
}

export default function App() {
  const [scenarioId, setScenarioId] = useState<DisasterType>('flood');
  const [simConfigs, setSimConfigs] = useState<
    Record<DisasterType, SimulationConfig>
  >(DEFAULT_SIMULATION_CONFIGS);
  const [simulatedScenarios, setSimulatedScenarios] = useState<
    Partial<Record<DisasterType, DisasterScenario>>
  >(() => ({
    flood: generateSimulatedScenario(DEFAULT_SIMULATION_CONFIGS.flood),
  }));

  // Operator interactive map edits (road toggles + dropped hazard pins)
  const [roadOverrides, setRoadOverrides] = useState<Record<string, RoadStatus>>(
    {}
  );
  const [customHazards, setCustomHazards] = useState<CustomHazardPin[]>([]);
  const [mapToolMode, setMapToolMode] = useState<MapToolMode>('inspect');

  const baseScenario: DisasterScenario =
    simulatedScenarios[scenarioId] ?? DISASTER_SCENARIOS[scenarioId];

  // Apply live manual road overrides onto the active scenario
  const scenario: DisasterScenario = useMemo(() => {
    if (Object.keys(roadOverrides).length === 0) return baseScenario;
    return {
      ...baseScenario,
      roadSegments: baseScenario.roadSegments.map((seg) => {
        const override = roadOverrides[seg.id];
        if (!override) return seg;
        return {
          ...seg,
          status: override,
          obstructionNote:
            override === 'blocked'
              ? 'Operator-marked road blockage — Dijkstra detour active'
              : override === 'partial'
              ? 'Operator-marked partial lane — high-clearance convoy only'
              : undefined,
        };
      }),
    };
  }, [baseScenario, roadOverrides]);

  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>('split');
  const [showControlsPanel, setShowControlsPanel] = useState(true);
  const [layers, setLayers] = useState<LayerVisibility>(DEFAULT_LAYERS);
  const [currentFrameIndex, setCurrentFrameIndex] = useState(4);
  const [selectedDetectionId, setSelectedDetectionId] = useState<string | null>(
    null
  );
  const [highlightedZoneId, setHighlightedZoneId] = useState<string | null>(
    scenario.zones[0]?.id ?? null
  );

  // Live resource inventory & plan statuses per scenario
  const [resources, setResources] = useState<ResponseResource[]>(() =>
    scenario.initialResources.map((r) => ({ ...r }))
  );
  const [planStatuses, setPlanStatuses] = useState<
    Record<string, PlanDispatchState>
  >({});

  // Live What-If Mission Timeline Replay clock state
  const [missionClockMin, setMissionClockMin] = useState<number>(0);
  const [isReplayPlaying, setIsReplayPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 2 | 5>(2);

  // Custom uploaded UAV feed & camera calibration overrides
  const [customVideoUrl, setCustomVideoUrl] = useState<string | null>(null);
  const [customMediaName, setCustomMediaName] = useState<string | null>(null);
  const [intrinsicsOverride, setIntrinsicsOverride] =
    useState<CameraIntrinsics>(scenario.cameraIntrinsics);

  // Modals & Multi-Agent Orchestration State (Auto-Flow vs Step-by-Step)
  const [accuracyModalOpen, setAccuracyModalOpen] = useState(false);
  const [architectureModalOpen, setArchitectureModalOpen] = useState(false);
  const [sitrepModalOpen, setSitrepModalOpen] = useState(false);
  const [orchestrationMode, setOrchestrationMode] =
    useState<OrchestrationMode>('auto');
  const [completedAgentCount, setCompletedAgentCount] = useState<number>(5);
  const [processingAgentIndex, setProcessingAgentIndex] = useState<
    number | null
  >(null);
  const [autoAdvanceQueue, setAutoAdvanceQueue] = useState<boolean>(false);

  const triggerPipelineRecalculation = useCallback(() => {
    setCompletedAgentCount(0);
    setProcessingAgentIndex(0);
    setAutoAdvanceQueue(true);
  }, []);

  const applyScenarioReset = useCallback(
    (nextScenario: DisasterScenario) => {
      setCurrentFrameIndex(Math.min(4, nextScenario.frames.length - 1));
      setSelectedDetectionId(null);
      setHighlightedZoneId(nextScenario.zones[0]?.id ?? null);
      setResources(nextScenario.initialResources.map((r) => ({ ...r })));
      setPlanStatuses({});
      setRoadOverrides({});
      setCustomHazards([]);
      setMapToolMode('inspect');
      setMissionClockMin(0);
      setIsReplayPlaying(false);
      setIntrinsicsOverride(nextScenario.cameraIntrinsics);
      triggerPipelineRecalculation();
    },
    [triggerPipelineRecalculation]
  );

  const handleSelectScenario = useCallback(
    (nextId: DisasterType) => {
      setScenarioId(nextId);
      const nextScenario =
        simulatedScenarios[nextId] ?? DISASTER_SCENARIOS[nextId];
      applyScenarioReset(nextScenario);
    },
    [simulatedScenarios, applyScenarioReset]
  );

  const handleGenerateScenario = useCallback(
    (nextConfig: SimulationConfig) => {
      const generated = generateSimulatedScenario(nextConfig);
      setSimConfigs((prev) => ({
        ...prev,
        [nextConfig.disasterType]: nextConfig,
      }));
      setSimulatedScenarios((prev) => ({
        ...prev,
        [nextConfig.disasterType]: generated,
      }));
      setScenarioId(nextConfig.disasterType);
      applyScenarioReset(generated);
    },
    [applyScenarioReset]
  );

  const handleRestoreBaselineScenario = useCallback(() => {
    setSimulatedScenarios((prev) => {
      const copy = { ...prev };
      delete copy[scenarioId];
      return copy;
    });
    applyScenarioReset(DISASTER_SCENARIOS[scenarioId]);
  }, [scenarioId, applyScenarioReset]);

  // Interactive Map Road Status Toggle (cycles passable -> partial -> blocked -> passable)
  const handleToggleRoadStatus = useCallback(
    (segmentId: string) => {
      const currentSeg = scenario.roadSegments.find((s) => s.id === segmentId);
      if (!currentSeg) return;
      const next = nextRoadStatus(currentSeg.status);
      setRoadOverrides((prev) => ({ ...prev, [segmentId]: next }));
      triggerPipelineRecalculation();
    },
    [scenario.roadSegments, triggerPipelineRecalculation]
  );

  // Drop custom hazard pin on map (auto-blocks nearest road if within 240 m)
  const handleAddCustomHazard = useCallback(
    (lat: number, lon: number) => {
      let nearestRoadId: string | undefined;
      let nearestDistM = Infinity;

      for (const seg of baseScenario.roadSegments) {
        for (const [rLat, rLon] of seg.coordinates) {
          const d = haversineDistanceM(lat, lon, rLat, rLon);
          if (d < nearestDistM) {
            nearestDistM = d;
            nearestRoadId = seg.id;
          }
        }
      }

      const affectedRoadId = nearestDistM <= 240 ? nearestRoadId : undefined;
      const newPin: CustomHazardPin = {
        id: `HZ-${Date.now().toString().slice(-4)}`,
        lat,
        lon,
        label: affectedRoadId
          ? `Field Hazard (${affectedRoadId} Cutoff)`
          : `Field Hazard Pin #${customHazards.length + 1}`,
        severity: affectedRoadId ? 'Critical' : 'High',
        radiusM: 180,
        affectedRoadId,
        createdAt: new Date().toISOString().slice(11, 16) + 'Z',
      };

      setCustomHazards((prev) => [...prev, newPin]);
      if (affectedRoadId) {
        setRoadOverrides((prev) => ({ ...prev, [affectedRoadId]: 'blocked' }));
      }
      triggerPipelineRecalculation();
    },
    [baseScenario.roadSegments, customHazards.length, triggerPipelineRecalculation]
  );

  const handleRemoveCustomHazard = useCallback(
    (hazardId: string) => {
      const pin = customHazards.find((h) => h.id === hazardId);
      setCustomHazards((prev) => prev.filter((h) => h.id !== hazardId));
      if (pin?.affectedRoadId) {
        setRoadOverrides((prev) => {
          const next = { ...prev };
          delete next[pin.affectedRoadId!];
          return next;
        });
      }
      triggerPipelineRecalculation();
    },
    [customHazards, triggerPipelineRecalculation]
  );

  const handleResetMapEdits = useCallback(() => {
    setRoadOverrides({});
    setCustomHazards([]);
    setMapToolMode('inspect');
    triggerPipelineRecalculation();
  }, [triggerPipelineRecalculation]);

  const detections = useMemo(
    () =>
      buildGeoreferencedDetections(
        scenario.detectionSeeds,
        scenario.frames,
        intrinsicsOverride
      ),
    [scenario, intrinsicsOverride]
  );

  const accuracy = useMemo(
    () => evaluateGeoreferencingAccuracy(detections, 10.0),
    [detections]
  );

  const detectionCounts = useMemo(() => {
    const counts: Record<ObjectClass, number> = {
      person: 0,
      vehicle: 0,
      building: 0,
      affected_area: 0,
    };
    detections.forEach((d) => {
      counts[d.object_class] += 1;
    });
    return counts;
  }, [detections]);

  const orchestrator = useMemo(
    () =>
      runMultiAgentPipeline(
        scenario,
        detections,
        accuracy,
        resources,
        planStatuses,
        customHazards
      ),
    [scenario, detections, accuracy, resources, planStatuses, customHazards]
  );

  const currentFrame =
    scenario.frames[currentFrameIndex] ?? scenario.frames[0];

  const handleSelectDetection = useCallback((det: GeoreferencedDetection) => {
    setSelectedDetectionId(det.object_id);
    setCurrentFrameIndex(det.frameIndex);
    setHighlightedZoneId(det.zone_id);
  }, []);

  const handleApprovePlan = useCallback((planId: string) => {
    setPlanStatuses((prev) => ({
      ...prev,
      [planId]: { status: 'approved' },
    }));
  }, []);

  const handleDispatchPlan = useCallback(
    (planId: string) => {
      const targetPlan = orchestrator.plans.find((p) => p.planId === planId);
      if (!targetPlan || targetPlan.status === 'dispatched') return;

      setResources((prev) =>
        prev.map((res) => {
          const alloc = targetPlan.allocations.find(
            (a) => a.resourceType === res.type
          );
          if (!alloc) return res;
          const deducted = Math.min(res.availableUnits, alloc.quantity);
          return {
            ...res,
            availableUnits: res.availableUnits - deducted,
            deployedUnits: res.deployedUnits + deducted,
          };
        })
      );

      const nowUtc = new Date().toISOString().slice(11, 16) + 'Z';
      setPlanStatuses((prev) => ({
        ...prev,
        [planId]: {
          status: 'dispatched',
          dispatchedAt: nowUtc,
          dispatchedAtMissionMin: Number(missionClockMin.toFixed(1)),
        },
      }));
      setHighlightedZoneId(targetPlan.zoneId);
      setIsReplayPlaying(true);
    },
    [orchestrator.plans, missionClockMin]
  );

  // Mission Replay Clock Loop
  useEffect(() => {
    if (!isReplayPlaying) return;
    const interval = window.setInterval(() => {
      setMissionClockMin((prev) => {
        const next = Number((prev + 0.15 * playbackSpeed).toFixed(2));
        if (next >= MAX_MISSION_MIN) {
          setIsReplayPlaying(false);
          return MAX_MISSION_MIN;
        }
        return next;
      });
    }, 120);
    return () => window.clearInterval(interval);
  }, [isReplayPlaying, playbackSpeed]);

  const handleStepNextAgent = useCallback(() => {
    if (processingAgentIndex !== null || completedAgentCount >= 5) return;
    setAutoAdvanceQueue(false);
    setProcessingAgentIndex(completedAgentCount);
  }, [processingAgentIndex, completedAgentCount]);

  const handleResetPipeline = useCallback(() => {
    setAutoAdvanceQueue(false);
    setProcessingAgentIndex(null);
    setCompletedAgentCount(0);
  }, []);

  useEffect(() => {
    if (processingAgentIndex === null) return;
    const timer = window.setTimeout(() => {
      const nextCompleted = processingAgentIndex + 1;
      setCompletedAgentCount(nextCompleted);
      if (autoAdvanceQueue && nextCompleted < 5) {
        setProcessingAgentIndex(nextCompleted);
      } else {
        setProcessingAgentIndex(null);
        setAutoAdvanceQueue(false);
      }
    }, 360);
    return () => window.clearTimeout(timer);
  }, [processingAgentIndex, autoAdvanceQueue]);

  const handleUploadCustomUavMedia = useCallback(
    (url: string, fileName: string) => {
      setCustomVideoUrl((old) => {
        if (old) URL.revokeObjectURL(old);
        return url;
      });
      setCustomMediaName(fileName);
    },
    []
  );

  const handleClearCustomUavMedia = useCallback(() => {
    setCustomVideoUrl((old) => {
      if (old) URL.revokeObjectURL(old);
      return null;
    });
    setCustomMediaName(null);
  }, []);

  const totalDetectedPersons = orchestrator.plans.reduce(
    (s, p) => s + p.detectedPersons,
    0
  );
  const blockedRoadCount = scenario.roadSegments.filter(
    (r) => r.status === 'blocked'
  ).length;
  const roadOverrideCount = Object.keys(roadOverrides).length;
  const hasMapEdits = roadOverrideCount > 0 || customHazards.length > 0;

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#111827] flex flex-col">
      {/* Main interactive shell hidden during SITREP PDF print when modal is open */}
      <div className={sitrepModalOpen ? 'no-print flex flex-col flex-1' : 'flex flex-col flex-1'}>
        {/* Clean 3-Zone Centered SaaS Header */}
        <TopMissionBar
          onOpenAccuracyModal={() => setAccuracyModalOpen(true)}
          onOpenArchitectureModal={() => setArchitectureModalOpen(true)}
          onOpenSitrepModal={() => setSitrepModalOpen(true)}
        />

        {/* Centered Max-Width 1200px SaaS Content Canvas */}
        <main className="flex-1 w-full max-w-[1200px] mx-auto px-6 sm:px-8 py-12 sm:py-16 space-y-16 sm:space-y-20">
          {/* SECTION 1: MISSION HEADER, SCENARIO SWITCHER & OPERATIONAL KPI STRIP */}
          <section id="mission-overview" className="space-y-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <div className="text-xs font-semibold uppercase tracking-[0.05em] text-[#4F46E5]">
                  ISRO Disaster Management Support Programme · {scenario.eventCode}
                </div>
                <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.02em] text-[#111827] text-balance leading-tight">
                  {scenario.title}
                </h1>
                <p className="text-base text-[#4B5563] leading-[1.6]">
                  {scenario.region} — Multimodal Cartosat-3 optical, SAR, and edge-accelerated UAV telemetry fused with sub-10 m georeferencing, live road editing, convoy replay, and Gemini AI tactical command.
                </p>
              </div>

              {/* Disaster Scenario Selector + Report Actions */}
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <div
                  role="tablist"
                  aria-label="Disaster Scenario Selector"
                  className="flex items-center gap-1 p-1 bg-white border border-[#E4E4E7] rounded-lg"
                >
                  {SCENARIO_TABS.map((tab) => {
                    const active = scenarioId === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => handleSelectScenario(tab.id)}
                        className={`px-4 py-2 text-sm font-semibold rounded-md transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-[#4F46E5] text-white shadow-xs'
                            : 'text-[#4B5563] hover:text-[#111827]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setSitrepModalOpen(true)}
                  className="px-4 py-2.5 text-sm font-semibold text-[#111827] bg-white hover:bg-[#FAFAFA] active:scale-[0.98] border border-[#E4E4E7] rounded-lg flex items-center gap-2 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileText className="w-[18px] h-[18px] text-[#4F46E5]" />
                  Export SITREP
                </button>

                <button
                  type="button"
                  onClick={() => setAccuracyModalOpen(true)}
                  className="px-4 py-2.5 text-sm font-semibold text-[#111827] bg-white hover:bg-[#FAFAFA] active:scale-[0.98] border border-[#E4E4E7] rounded-lg flex items-center gap-2 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Activity className="w-[18px] h-[18px] text-emerald-600" />
                  Accuracy
                </button>
              </div>
            </div>

            {/* 4-Column Operational Telemetry KPI Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="p-6 rounded-[12px] bg-white border border-[#E4E4E7]">
                <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-[0.05em] text-[#6B7280]">
                  <span>ISRO EO Feed</span>
                  <Radio className="w-[18px] h-[18px] text-[#4F46E5]" />
                </div>
                <div className="mt-3 font-display text-lg font-bold text-[#111827] truncate">
                  {scenario.satelliteSources.optical.split(' ')[0]} +{' '}
                  {scenario.satelliteSources.sar.split(' ')[0]}
                </div>
                <div className="mt-1 text-xs font-mono text-emerald-700 font-semibold">
                  Nominal · {scenario.eventDate}
                </div>
              </div>

              <div className="p-6 rounded-[12px] bg-white border border-[#E4E4E7]">
                <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-[0.05em] text-[#6B7280]">
                  <span>Edge GPU Inference</span>
                  <Cpu className="w-[18px] h-[18px] text-[#4F46E5]" />
                </div>
                <div className="mt-3 flex items-baseline gap-1.5 font-mono tabular-nums">
                  <span className="text-2xl font-bold text-[#111827]">
                    {currentFrame.edgeGpu.fps.toFixed(1)}
                  </span>
                  <span className="text-xs text-[#6B7280]">FPS</span>
                  <span className="text-[#D4D4D8] mx-1">·</span>
                  <span className="text-base font-semibold text-[#4F46E5]">
                    {currentFrame.edgeGpu.latencyMs.toFixed(1)} ms
                  </span>
                </div>
                <div className="mt-1 text-xs text-[#4B5563] truncate">
                  {currentFrame.edgeGpu.hardware} · {currentFrame.edgeGpu.quantization}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setAccuracyModalOpen(true)}
                className="p-6 rounded-[12px] bg-white border border-[#E4E4E7] hover:border-[#4F46E5]/50 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-[0.05em] text-[#6B7280]">
                  <span>Georef Accuracy</span>
                  <Crosshair className="w-[18px] h-[18px] text-emerald-600" />
                </div>
                <div className="mt-3 flex items-baseline gap-1.5 font-mono tabular-nums">
                  <span className="text-2xl font-bold text-emerald-700">
                    {accuracy.meanErrorM.toFixed(2)}
                  </span>
                  <span className="text-xs text-[#6B7280]">m MPE</span>
                </div>
                <div className="mt-1 text-xs font-mono text-[#4B5563]">
                  PASS ≤ 10.0 m · RMSE {accuracy.rmseM.toFixed(2)} m
                </div>
              </button>

              <div className="p-6 rounded-[12px] bg-white border border-[#E4E4E7]">
                <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-[0.05em] text-[#6B7280]">
                  <span>Active Detections</span>
                  <MapIcon className="w-[18px] h-[18px] text-amber-600" />
                </div>
                <div className="mt-3 flex items-baseline gap-1.5 font-mono tabular-nums">
                  <span className="text-2xl font-bold text-[#111827]">
                    {detections.length}
                  </span>
                  <span className="text-xs text-[#6B7280]">targets</span>
                </div>
                <div className="mt-1 text-xs font-mono text-[#4B5563]">
                  <span className="text-red-600 font-semibold">
                    {totalDetectedPersons} persons
                  </span>{' '}
                  · {blockedRoadCount} roads blocked
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 2: MULTISOURCE DATA INGESTION, GIS MAP & EDGE UAV ANALYTICS */}
          <section id="workspace" className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs font-semibold uppercase tracking-[0.05em] text-[#4F46E5]">
                  Multimodal Spatial Workspace
                </div>
                <h2 className="font-display text-2xl font-bold text-[#111827] mt-1">
                  Interactive GIS Map &amp; Synchronized UAV Feed
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowControlsPanel((v) => !v)}
                  className="px-4 py-2 text-sm font-medium text-[#111827] bg-white hover:bg-[#FAFAFA] active:scale-[0.98] border border-[#E4E4E7] rounded-lg flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap"
                >
                  <SlidersHorizontal className="w-[18px] h-[18px] text-[#4F46E5]" />
                  {showControlsPanel ? 'Hide Controls' : 'Show Controls'}
                </button>

                <div
                  role="tablist"
                  aria-label="Workspace View Mode"
                  className="flex items-center gap-1 p-1 bg-white border border-[#E4E4E7] rounded-lg"
                >
                  {(
                    [
                      { id: 'split', label: 'Split View', icon: Columns2 },
                      { id: 'map', label: 'GIS Map', icon: MapIcon },
                      { id: 'video', label: 'UAV Feed', icon: Video },
                    ] as const
                  ).map((mode) => {
                    const Icon = mode.icon;
                    const active = workspaceMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setWorkspaceMode(mode.id)}
                        className={`px-3.5 py-1.5 text-sm font-medium rounded-md flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-[#4F46E5] text-white shadow-xs'
                            : 'text-[#4B5563] hover:text-[#111827]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        {mode.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Responsive Grid: Left Controls + Right Interactive Map & UAV Stack */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {showControlsPanel && (
                <div className="lg:col-span-4">
                  <LayerControlRail
                    scenario={scenario}
                    layers={layers}
                    onChangeLayers={setLayers}
                    currentFrame={currentFrame}
                    detectionCounts={detectionCounts}
                    customVideoUrl={customVideoUrl}
                    onUploadCustomUavMedia={handleUploadCustomUavMedia}
                    onClearCustomUavMedia={handleClearCustomUavMedia}
                    customMediaName={customMediaName}
                    intrinsicsOverride={intrinsicsOverride}
                    onUpdateIntrinsics={setIntrinsicsOverride}
                    onResetIntrinsics={() =>
                      setIntrinsicsOverride(scenario.cameraIntrinsics)
                    }
                    simConfig={simConfigs[scenarioId]}
                    onGenerateScenario={handleGenerateScenario}
                    onRestoreBaselineScenario={handleRestoreBaselineScenario}
                  />
                </div>
              )}

              <div
                className={`${
                  showControlsPanel ? 'lg:col-span-8' : 'lg:col-span-12'
                } space-y-6`}
              >
                {(workspaceMode === 'split' || workspaceMode === 'map') && (
                  <div className="bg-white border border-[#E4E4E7] rounded-[12px] overflow-hidden">
                    <div className="px-5 py-3.5 bg-white border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <MapIcon className="w-[18px] h-[18px] text-[#4F46E5]" />
                        <span className="font-display text-sm font-bold text-[#111827]">
                          Post-Mission GIS Map · Interactive Road &amp; Hazard Editor
                        </span>
                      </div>
                      <span className="text-xs text-[#6B7280]">
                        Click any road to toggle status · Drop hazard pins to recompute Dijkstra routes
                      </span>
                    </div>
                    <div
                      className={
                        workspaceMode === 'map'
                          ? 'h-[600px] w-full'
                          : 'h-[450px] w-full'
                      }
                    >
                      <InteractiveMapView
                        scenario={scenario}
                        detections={detections}
                        layers={layers}
                        onChangeCompareSplit={(pct) =>
                          setLayers((prev) => ({ ...prev, compareSplitPct: pct }))
                        }
                        currentFrame={currentFrame}
                        selectedDetectionId={selectedDetectionId}
                        onSelectDetection={handleSelectDetection}
                        plans={orchestrator.plans}
                        resources={resources}
                        highlightedZoneId={highlightedZoneId}
                        onSelectZone={setHighlightedZoneId}
                        mapToolMode={mapToolMode}
                        onChangeMapToolMode={setMapToolMode}
                        onToggleRoadStatus={handleToggleRoadStatus}
                        customHazards={customHazards}
                        onAddCustomHazard={handleAddCustomHazard}
                        onRemoveCustomHazard={handleRemoveCustomHazard}
                        hasMapEdits={hasMapEdits}
                        onResetMapEdits={handleResetMapEdits}
                        missionClockMin={missionClockMin}
                      />
                    </div>
                  </div>
                )}

                {(workspaceMode === 'split' || workspaceMode === 'video') && (
                  <div
                    className={
                      workspaceMode === 'video' ? 'min-h-[540px]' : 'min-h-[400px]'
                    }
                  >
                    <AnnotatedVideoPlayer
                      scenario={scenario}
                      frames={scenario.frames}
                      currentFrameIndex={currentFrameIndex}
                      onChangeFrameIndex={setCurrentFrameIndex}
                      detections={detections}
                      layers={layers}
                      selectedDetectionId={selectedDetectionId}
                      onSelectDetection={handleSelectDetection}
                      customVideoUrl={customVideoUrl}
                      intrinsics={intrinsicsOverride}
                    />
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* SECTION 3: AGENTIC AI PIPELINE & EXPLAINABLE RESPONSE PLANNING */}
          <section id="agent-command" className="space-y-6">
            <div>
              <div className="text-xs font-semibold uppercase tracking-[0.05em] text-[#4F46E5]">
                Autonomous Decision Support
              </div>
              <h2 className="font-display text-2xl font-bold text-[#111827] mt-1">
                Multi-Agent Orchestration &amp; Resource Dispatch
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-5">
                <AgenticAIPipeline
                  agents={orchestrator.agents}
                  orchestrationMode={orchestrationMode}
                  onChangeOrchestrationMode={setOrchestrationMode}
                  completedCount={completedAgentCount}
                  processingIndex={processingAgentIndex}
                  onRunAutoPipeline={triggerPipelineRecalculation}
                  onStepNextAgent={handleStepNextAgent}
                  onResetPipeline={handleResetPipeline}
                />
              </div>

              <div className="lg:col-span-7">
                <AgentCommandDrawer
                  plans={orchestrator.plans}
                  resources={resources}
                  highlightedZoneId={highlightedZoneId}
                  onSelectZone={setHighlightedZoneId}
                  onApprovePlan={handleApprovePlan}
                  onDispatchPlan={handleDispatchPlan}
                  onRecalculatePlans={triggerPipelineRecalculation}
                  isRecalculating={processingAgentIndex !== null}
                />
              </div>
            </div>
          </section>

          {/* SECTION 4: WHAT-IF RESOURCE & MISSION TIMELINE REPLAY */}
          <section id="mission-timeline">
            <MissionTimelineReplay
              scenario={scenario}
              plans={orchestrator.plans}
              resources={resources}
              missionClockMin={missionClockMin}
              maxMissionMin={MAX_MISSION_MIN}
              isPlaying={isReplayPlaying}
              playbackSpeed={playbackSpeed}
              onTogglePlay={() => {
                if (missionClockMin >= MAX_MISSION_MIN) {
                  setMissionClockMin(0);
                }
                setIsReplayPlaying((v) => !v);
              }}
              onChangeClock={(val) => {
                setIsReplayPlaying(false);
                setMissionClockMin(val);
              }}
              onChangeSpeed={setPlaybackSpeed}
              onResetClock={() => {
                setIsReplayPlaying(false);
                setMissionClockMin(0);
              }}
              onDispatchPlan={handleDispatchPlan}
              onSelectZone={(zoneId) => {
                setHighlightedZoneId(zoneId);
                document
                  .getElementById('workspace')
                  ?.scrollIntoView({ behavior: 'smooth' });
              }}
            />
          </section>

          {/* SECTION 5: LIVE GEMINI AI COMMANDER Q&A & BRIEFING SYNTHESIZER */}
          <section id="ai-commander">
            <AiCommanderPanel
              scenario={scenario}
              detections={detections}
              accuracy={accuracy}
              plans={orchestrator.plans}
              resources={resources}
              customHazards={customHazards}
              roadOverrideCount={roadOverrideCount}
              missionClockMin={missionClockMin}
            />
          </section>

          {/* SECTION 6: DETECTION RECORDS TABLE & GEOJSON / CSV EXPORT */}
          <section id="detections-export">
            <DetectionExportTable
              scenario={scenario}
              detections={detections}
              selectedDetectionId={selectedDetectionId}
              onSelectDetection={(det) => {
                handleSelectDetection(det);
                document
                  .getElementById('workspace')
                  ?.scrollIntoView({ behavior: 'smooth' });
              }}
            />
          </section>
        </main>

        {/* Clean Minimal SaaS Footer */}
        <footer className="border-t border-[#E5E7EB] bg-white mt-12">
          <div className="max-w-[1200px] mx-auto px-6 sm:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-[#6B7280]">
            <div>
              DRISHTI-EO · Aligned with ISRO Disaster Management Support Programme (DMSP)
            </div>
            <div className="flex items-center gap-6">
              <button
                type="button"
                onClick={() => setSitrepModalOpen(true)}
                className="hover:text-[#111827] transition-colors cursor-pointer"
              >
                SITREP Export
              </button>
              <button
                type="button"
                onClick={() => setAccuracyModalOpen(true)}
                className="hover:text-[#111827] transition-colors cursor-pointer"
              >
                Accuracy Verification
              </button>
              <button
                type="button"
                onClick={() => setArchitectureModalOpen(true)}
                className="hover:text-[#111827] transition-colors cursor-pointer"
              >
                System Architecture
              </button>
            </div>
          </div>
        </footer>
      </div>

      {/* Situation Report (SITREP) Print / PDF Export Modal */}
      <SitrepModal
        open={sitrepModalOpen}
        onClose={() => setSitrepModalOpen(false)}
        scenario={scenario}
        detections={detections}
        accuracy={accuracy}
        plans={orchestrator.plans}
        resources={resources}
        customHazards={customHazards}
        roadOverrideCount={roadOverrideCount}
        missionClockMin={missionClockMin}
      />

      {/* Georeferencing Engine & <= 10m Accuracy Evaluation Modal */}
      <AccuracyDashboardModal
        open={accuracyModalOpen}
        onClose={() => setAccuracyModalOpen(false)}
        scenario={scenario}
        detections={detections}
        accuracy={accuracy}
        intrinsics={intrinsicsOverride}
        initialDetectionId={selectedDetectionId}
      />

      {/* System Overview & ISRO DMSP Architecture Modal */}
      <ArchitectureOverviewModal
        open={architectureModalOpen}
        onClose={() => setArchitectureModalOpen(false)}
      />
    </div>
  );
}
