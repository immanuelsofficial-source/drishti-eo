import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronRight,
  Compass,
  Database,
  Eye,
  EyeOff,
  Layers,
  MapPin,
  Radar,
  RotateCcw,
  Shuffle,
  Sliders,
  Upload,
} from 'lucide-react';
import {
  CameraIntrinsics,
  DisasterScenario,
  LayerVisibility,
  ObjectClass,
  SimulationConfig,
  UavTelemetryFrame,
} from '../types/disaster';
import { SIMULATION_PRESETS_BY_TYPE } from '../data/scenarioGenerator';
import { projectPixelToGround } from '../utils/georeferencing';

interface LayerControlRailProps {
  scenario: DisasterScenario;
  layers: LayerVisibility;
  onChangeLayers: React.Dispatch<React.SetStateAction<LayerVisibility>>;
  currentFrame: UavTelemetryFrame;
  detectionCounts: Record<ObjectClass, number>;
  customVideoUrl: string | null;
  onUploadCustomUavMedia: (url: string, fileName: string) => void;
  onClearCustomUavMedia: () => void;
  customMediaName: string | null;
  intrinsicsOverride: CameraIntrinsics;
  onUpdateIntrinsics: (next: CameraIntrinsics) => void;
  onResetIntrinsics: () => void;
  simConfig: SimulationConfig;
  onGenerateScenario: (config: SimulationConfig) => void;
  onRestoreBaselineScenario: () => void;
}

export const LayerControlRail: React.FC<LayerControlRailProps> = ({
  scenario,
  layers,
  onChangeLayers,
  currentFrame,
  detectionCounts,
  customVideoUrl,
  onUploadCustomUavMedia,
  onClearCustomUavMedia,
  customMediaName,
  intrinsicsOverride,
  onUpdateIntrinsics,
  onResetIntrinsics,
  simConfig,
  onGenerateScenario,
  onRestoreBaselineScenario,
}) => {
  const [openSections, setOpenSections] = useState({
    sim: true,
    eo: true,
    gis: true,
    classes: true,
    ingest: false,
  });

  const [draftSim, setDraftSim] = useState<SimulationConfig>(simConfig);
  const [simAltOffset, setSimAltOffset] = useState(0);
  const [simPitchOffset, setSimPitchOffset] = useState(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Keep draft simulator controls synced when the user switches disaster scenarios
  useEffect(() => {
    setDraftSim(simConfig);
  }, [simConfig]);

  const activePresets = SIMULATION_PRESETS_BY_TYPE[scenario.id];
  const scenarioTypeLabel =
    scenario.id === 'cyclone'
      ? 'Cyclone'
      : scenario.id === 'earthquake'
      ? 'Earthquake'
      : 'Flood';

  const toggleSection = (key: keyof typeof openSections) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleBoolLayer = (
    key: Exclude<
      keyof LayerVisibility,
      'compareSplitPct' | 'sarOpacity' | 'detections'
    >
  ) => {
    onChangeLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleClass = (cls: ObjectClass) => {
    onChangeLayers((prev) => ({
      ...prev,
      detections: {
        ...prev.detections,
        [cls]: !prev.detections[cls],
      },
    }));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    onUploadCustomUavMedia(url, file.name);
    e.target.value = '';
  };

  const testProjection = projectPixelToGround(
    intrinsicsOverride.imageWidthPx / 2,
    intrinsicsOverride.imageHeightPx / 2,
    intrinsicsOverride,
    {
      ...currentFrame.gnss,
      altM: Math.max(30, currentFrame.gnss.altM + simAltOffset),
    },
    {
      ...currentFrame.attitude,
      pitchDeg: Math.min(
        -15,
        Math.max(-85, currentFrame.attitude.pitchDeg + simPitchOffset)
      ),
    }
  );

  const matchedPresetId =
    activePresets.find((p) => {
      if (
        p.config.flightPattern !== draftSim.flightPattern ||
        p.config.detectionCount !== draftSim.detectionCount
      ) {
        return false;
      }
      if (scenario.id === 'flood') {
        return p.config.floodSeverity === draftSim.floodSeverity;
      }
      if (scenario.id === 'cyclone') {
        return (
          p.config.windSpeedKmh === draftSim.windSpeedKmh &&
          p.config.stormSurgeM === draftSim.stormSurgeM
        );
      }
      return (
        p.config.magnitudeMw === draftSim.magnitudeMw &&
        p.config.collapseDensityPct === draftSim.collapseDensityPct
      );
    })?.id ?? 'custom';

  return (
    <aside className="bg-white border border-[#E4E4E7] rounded-[12px] divide-y divide-[#E5E7EB]">
      {/* Scenario Acquisition Metadata Header */}
      <div className="p-6">
        <div className="text-xs font-semibold uppercase tracking-[0.05em] text-[#6B7280]">
          Active Dataset · {scenario.eventCode}
        </div>
        <h3 className="font-display text-base font-bold text-[#111827] mt-1 leading-snug">
          {scenario.title}
        </h3>
        <div className="text-sm text-[#4B5563] mt-0.5">{scenario.region}</div>

        {scenario.prePostMetadata && (
          <div className="mt-4 pt-4 border-t border-[#E5E7EB] grid grid-cols-2 gap-x-4 gap-y-2 text-xs font-mono tabular-nums">
            <div className="text-[#6B7280]">
              Pre:{' '}
              <span className="text-[#111827] font-medium">
                {scenario.prePostMetadata.preAcquisitionUtc.slice(5, 16)}
              </span>
            </div>
            <div className="text-[#6B7280]">
              Post:{' '}
              <span className="text-[#111827] font-medium">
                {scenario.prePostMetadata.postAcquisitionUtc.slice(5, 16)}
              </span>
            </div>

            {scenario.id === 'cyclone' ? (
              <>
                <div className="text-[#6B7280]">
                  Winds:{' '}
                  <span className="text-[#4F46E5] font-semibold">
                    {scenario.prePostMetadata.windSpeedKmh ?? 165} km/h
                  </span>
                </div>
                <div className="text-[#6B7280]">
                  Surge:{' '}
                  <span className="text-[#4F46E5] font-semibold">
                    {scenario.prePostMetadata.stormSurgeM ?? 2.4} m
                  </span>
                </div>
              </>
            ) : scenario.id === 'earthquake' ? (
              <>
                <div className="text-[#6B7280]">
                  Mag:{' '}
                  <span className="text-[#4F46E5] font-semibold">
                    Mw {scenario.prePostMetadata.magnitudeMw ?? 6.9}
                  </span>
                </div>
                <div className="text-[#6B7280]">
                  Collapse:{' '}
                  <span className="text-amber-700 font-semibold">
                    {scenario.prePostMetadata.collapseDensityPct ?? 55}%
                  </span>
                </div>
              </>
            ) : (
              <>
                <div className="text-[#6B7280]">
                  Depth:{' '}
                  <span className="text-[#4F46E5] font-semibold">
                    {scenario.prePostMetadata.meanInundationDepthM} m
                  </span>
                </div>
                <div className="text-[#6B7280]">
                  Extent:{' '}
                  <span className="text-[#4F46E5] font-semibold">
                    {scenario.prePostMetadata.floodedAreaSqKm} km²
                  </span>
                </div>
              </>
            )}

            <div className="text-[#6B7280]">
              {scenario.id === 'earthquake' ? 'InSAR Δ:' : 'NDWI Δ:'}{' '}
              <span className="text-emerald-700 font-semibold">
                +{scenario.prePostMetadata.spectralNdwiDelta}
              </span>
            </div>
            <div className="text-[#6B7280]">
              Cloud:{' '}
              <span className="text-amber-700 font-semibold">
                {scenario.prePostMetadata.cloudCoverPct}%
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Section 0: Synchronized Scenario Generator (Flood / Cyclone / Earthquake) */}
      <div>
        <button
          type="button"
          onClick={() => toggleSection('sim')}
          className="w-full px-6 py-4 flex items-center justify-between text-xs font-semibold uppercase tracking-[0.05em] text-[#111827] hover:bg-[#FAFAFA] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Database className="w-[18px] h-[18px] text-[#4F46E5]" />
            {scenarioTypeLabel} Scenario Generator
          </span>
          {openSections.sim ? (
            <ChevronDown className="w-[18px] h-[18px] text-[#9CA3AF]" />
          ) : (
            <ChevronRight className="w-[18px] h-[18px] text-[#9CA3AF]" />
          )}
        </button>

        {openSections.sim && (
          <div className="px-6 pb-6 space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="sim-preset-select"
                className="block text-xs font-semibold uppercase tracking-[0.05em] text-[#6B7280]"
              >
                {scenarioTypeLabel} Simulation Preset
              </label>
              <select
                id="sim-preset-select"
                value={matchedPresetId}
                onChange={(e) => {
                  const preset = activePresets.find(
                    (p) => p.id === e.target.value
                  );
                  if (preset) {
                    setDraftSim(preset.config);
                    onGenerateScenario(preset.config);
                  }
                }}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E5E7EB] rounded-lg text-[#111827] focus:outline-none focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/15 cursor-pointer"
              >
                {activePresets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
                <option value="custom">Custom Parameters</option>
              </select>
            </div>

            {/* Disaster-Specific Physical Hazard Controls */}
            {scenario.id === 'flood' && (
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold uppercase tracking-[0.05em] text-[#6B7280]">
                  Flood Severity
                </span>
                <div className="grid grid-cols-3 gap-1 p-1 bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg">
                  {(['moderate', 'severe', 'catastrophic'] as const).map((sev) => (
                    <button
                      key={sev}
                      type="button"
                      onClick={() =>
                        setDraftSim((prev) => ({
                          ...prev,
                          disasterType: 'flood',
                          floodSeverity: sev,
                        }))
                      }
                      className={`py-1.5 text-xs font-medium rounded-md capitalize transition-all cursor-pointer ${
                        draftSim.floodSeverity === sev
                          ? 'bg-[#4F46E5] text-white shadow-xs'
                          : 'text-[#4B5563] hover:text-[#111827]'
                      }`}
                    >
                      {sev}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {scenario.id === 'cyclone' && (
              <>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold uppercase tracking-[0.05em] text-[#6B7280]">
                      Sustained Wind Speed
                    </span>
                    <span className="font-mono font-semibold text-[#4F46E5] tabular-nums">
                      {draftSim.windSpeedKmh} km/h
                    </span>
                  </div>
                  <input
                    type="range"
                    min={100}
                    max={230}
                    step={5}
                    value={draftSim.windSpeedKmh}
                    onChange={(e) =>
                      setDraftSim((prev) => ({
                        ...prev,
                        disasterType: 'cyclone',
                        windSpeedKmh: Number(e.target.value),
                      }))
                    }
                    className="w-full command-slider"
                    aria-label="Simulated cyclone sustained wind speed"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold uppercase tracking-[0.05em] text-[#6B7280]">
                      Storm Surge Height
                    </span>
                    <span className="font-mono font-semibold text-[#4F46E5] tabular-nums">
                      {draftSim.stormSurgeM.toFixed(1)} m
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1.0}
                    max={4.8}
                    step={0.2}
                    value={draftSim.stormSurgeM}
                    onChange={(e) =>
                      setDraftSim((prev) => ({
                        ...prev,
                        disasterType: 'cyclone',
                        stormSurgeM: Number(e.target.value),
                      }))
                    }
                    className="w-full command-slider"
                    aria-label="Simulated storm surge height in meters"
                  />
                </div>
              </>
            )}

            {scenario.id === 'earthquake' && (
              <>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold uppercase tracking-[0.05em] text-[#6B7280]">
                      Seismic Magnitude
                    </span>
                    <span className="font-mono font-semibold text-[#4F46E5] tabular-nums">
                      Mw {draftSim.magnitudeMw.toFixed(1)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={5.5}
                    max={8.0}
                    step={0.1}
                    value={draftSim.magnitudeMw}
                    onChange={(e) =>
                      setDraftSim((prev) => ({
                        ...prev,
                        disasterType: 'earthquake',
                        magnitudeMw: Number(e.target.value),
                      }))
                    }
                    className="w-full command-slider"
                    aria-label="Simulated earthquake moment magnitude"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold uppercase tracking-[0.05em] text-[#6B7280]">
                      Structural Collapse Density
                    </span>
                    <span className="font-mono font-semibold text-amber-700 tabular-nums">
                      {draftSim.collapseDensityPct}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={85}
                    step={5}
                    value={draftSim.collapseDensityPct}
                    onChange={(e) =>
                      setDraftSim((prev) => ({
                        ...prev,
                        disasterType: 'earthquake',
                        collapseDensityPct: Number(e.target.value),
                      }))
                    }
                    className="w-full command-slider"
                    aria-label="Simulated structural collapse density percentage"
                  />
                </div>
              </>
            )}

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold uppercase tracking-[0.05em] text-[#6B7280]">
                UAV Flight Pattern
              </span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg">
                {(['corridor', 'lawnmower', 'orbit'] as const).map((pat) => (
                  <button
                    key={pat}
                    type="button"
                    onClick={() =>
                      setDraftSim((prev) => ({ ...prev, flightPattern: pat }))
                    }
                    className={`py-1.5 text-xs font-medium rounded-md capitalize transition-all cursor-pointer ${
                      draftSim.flightPattern === pat
                        ? 'bg-[#4F46E5] text-white shadow-xs'
                        : 'text-[#4B5563] hover:text-[#111827]'
                    }`}
                  >
                    {pat}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold uppercase tracking-[0.05em] text-[#6B7280]">
                  Target Detections
                </span>
                <span className="font-mono font-semibold text-[#4F46E5] tabular-nums">
                  {draftSim.detectionCount} objs
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={24}
                step={2}
                value={draftSim.detectionCount}
                onChange={(e) =>
                  setDraftSim((prev) => ({
                    ...prev,
                    detectionCount: Number(e.target.value),
                  }))
                }
                className="w-full command-slider"
                aria-label="Simulated target detection count"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold uppercase tracking-[0.05em] text-[#6B7280]">
                GNSS Noise Profile
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg">
                <button
                  type="button"
                  onClick={() =>
                    setDraftSim((prev) => ({
                      ...prev,
                      sensorNoiseProfile: 'navic_rtk',
                    }))
                  }
                  className={`py-1.5 text-xs font-medium rounded-md transition-all cursor-pointer whitespace-nowrap ${
                    draftSim.sensorNoiseProfile === 'navic_rtk'
                      ? 'bg-white text-emerald-700 border border-[#E4E4E7] shadow-xs'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  NavIC RTK (~3.6m)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDraftSim((prev) => ({
                      ...prev,
                      sensorNoiseProfile: 'standard_gnss',
                    }))
                  }
                  className={`py-1.5 text-xs font-medium rounded-md transition-all cursor-pointer whitespace-nowrap ${
                    draftSim.sensorNoiseProfile === 'standard_gnss'
                      ? 'bg-white text-amber-700 border border-[#E4E4E7] shadow-xs'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  Std GNSS (~5.8m)
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() =>
                  onGenerateScenario({ ...draftSim, disasterType: scenario.id })
                }
                className="flex-1 px-4 py-2.5 bg-[#4F46E5] hover:bg-[#4338CA] active:scale-[0.98] text-white font-semibold text-sm rounded-lg transition-all duration-150 cursor-pointer whitespace-nowrap"
              >
                Generate {scenarioTypeLabel} Data
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextSeed = Math.floor(100000 + Math.random() * 899999);
                  const nextCfg: SimulationConfig = {
                    ...draftSim,
                    disasterType: scenario.id,
                    seed: nextSeed,
                  };
                  setDraftSim(nextCfg);
                  onGenerateScenario(nextCfg);
                }}
                className="p-2.5 bg-white hover:bg-[#FAFAFA] active:scale-[0.96] border border-[#E5E7EB] text-[#4F46E5] rounded-lg transition-all cursor-pointer"
                title="Randomize seed and generate"
                aria-label="Randomize seed and generate scenario"
              >
                <Shuffle className="w-[18px] h-[18px]" />
              </button>
              {scenario.isSimulated && (
                <button
                  type="button"
                  onClick={onRestoreBaselineScenario}
                  className="p-2.5 bg-white hover:bg-[#FAFAFA] active:scale-[0.96] border border-[#E5E7EB] text-[#4B5563] rounded-lg transition-all cursor-pointer"
                  title="Restore baseline dataset"
                  aria-label="Restore baseline dataset"
                >
                  <RotateCcw className="w-[18px] h-[18px]" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Section 1: Multisource Earth Observation Layers */}
      <div>
        <button
          type="button"
          onClick={() => toggleSection('eo')}
          className="w-full px-6 py-4 flex items-center justify-between text-xs font-semibold uppercase tracking-[0.05em] text-[#111827] hover:bg-[#FAFAFA] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Layers className="w-[18px] h-[18px] text-[#4F46E5]" />
            Earth Observation Layers
          </span>
          {openSections.eo ? (
            <ChevronDown className="w-[18px] h-[18px] text-[#9CA3AF]" />
          ) : (
            <ChevronRight className="w-[18px] h-[18px] text-[#9CA3AF]" />
          )}
        </button>

        {openSections.eo && (
          <div className="px-6 pb-6 space-y-4">
            <label className="flex items-start justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-sm font-medium text-[#111827]">
                  Post-Event Optical
                </div>
                <div className="text-xs text-[#6B7280]">
                  {scenario.satelliteSources.optical}
                </div>
              </div>
              <input
                type="checkbox"
                checked={layers.postOptical}
                onChange={() => toggleBoolLayer('postOptical')}
                className="mt-1 w-4 h-4 accent-[#4F46E5] cursor-pointer"
              />
            </label>

            <div className="pt-3 border-t border-[#E5E7EB] space-y-2.5">
              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-sm font-medium text-[#111827]">
                    Before / After Swipe Compare
                  </div>
                  <div className="text-xs text-[#6B7280]">
                    Pre vs. Post multi-temporal optical slider
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={layers.preOpticalCompare}
                  onChange={() => toggleBoolLayer('preOpticalCompare')}
                  className="mt-1 w-4 h-4 accent-[#4F46E5] cursor-pointer"
                />
              </label>

              {layers.preOpticalCompare && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-mono text-[#6B7280]">
                    <span>Pre</span>
                    <span className="text-[#4F46E5] font-semibold tabular-nums">
                      {layers.compareSplitPct}% Split
                    </span>
                    <span>Post</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={95}
                    value={layers.compareSplitPct}
                    onChange={(e) =>
                      onChangeLayers((prev) => ({
                        ...prev,
                        compareSplitPct: Number(e.target.value),
                      }))
                    }
                    className="w-full command-slider"
                    aria-label="Before and after comparison split percentage"
                  />
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-[#E5E7EB] space-y-2.5">
              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-sm font-medium text-[#111827] flex items-center gap-1.5">
                    <Radar className="w-4 h-4 text-[#4F46E5]" />
                    SAR Cloud-Penetrating
                  </div>
                  <div className="text-xs text-[#6B7280]">
                    {scenario.satelliteSources.sar}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={layers.sarOverlay}
                  onChange={() => toggleBoolLayer('sarOverlay')}
                  className="mt-1 w-4 h-4 accent-[#4F46E5] cursor-pointer"
                />
              </label>

              {layers.sarOverlay && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-mono text-[#6B7280]">
                    <span>Opacity</span>
                    <span className="text-[#4F46E5] font-semibold tabular-nums">
                      {Math.round(layers.sarOpacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={100}
                    value={Math.round(layers.sarOpacity * 100)}
                    onChange={(e) =>
                      onChangeLayers((prev) => ({
                        ...prev,
                        sarOpacity: Number(e.target.value) / 100,
                      }))
                    }
                    className="w-full command-slider"
                    aria-label="SAR overlay opacity"
                  />
                </div>
              )}
            </div>

            <label className="pt-3 border-t border-[#E5E7EB] flex items-start justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-sm font-medium text-[#111827]">
                  Hyperspectral Surface Index
                </div>
                <div className="text-xs text-[#6B7280]">
                  {scenario.satelliteSources.hyperspectral}
                </div>
              </div>
              <input
                type="checkbox"
                checked={layers.hyperspectralOverlay}
                onChange={() => toggleBoolLayer('hyperspectralOverlay')}
                className="mt-1 w-4 h-4 accent-[#4F46E5] cursor-pointer"
              />
            </label>
          </div>
        )}
      </div>

      {/* Section 2: GIS & Operational Layers */}
      <div>
        <button
          type="button"
          onClick={() => toggleSection('gis')}
          className="w-full px-6 py-4 flex items-center justify-between text-xs font-semibold uppercase tracking-[0.05em] text-[#111827] hover:bg-[#FAFAFA] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <MapPin className="w-[18px] h-[18px] text-emerald-600" />
            GIS &amp; Operational Overlays
          </span>
          {openSections.gis ? (
            <ChevronDown className="w-[18px] h-[18px] text-[#9CA3AF]" />
          ) : (
            <ChevronRight className="w-[18px] h-[18px] text-[#9CA3AF]" />
          )}
        </button>

        {openSections.gis && (
          <div className="px-6 pb-6 space-y-3 text-sm">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-[#4B5563]">Road Accessibility Network</span>
              <input
                type="checkbox"
                checked={layers.roads}
                onChange={() => toggleBoolLayer('roads')}
                className="w-4 h-4 accent-[#4F46E5] cursor-pointer"
              />
            </label>
            {layers.roads && (
              <div className="flex items-center gap-3 text-xs font-medium pl-1">
                <span className="text-emerald-700">― Passable</span>
                <span className="text-amber-700">― Partial</span>
                <span className="text-red-600">― Blocked</span>
              </div>
            )}

            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-[#4B5563]">Population Density Heatmap</span>
              <input
                type="checkbox"
                checked={layers.populationHeatmap}
                onChange={() => toggleBoolLayer('populationHeatmap')}
                className="w-4 h-4 accent-[#4F46E5] cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-[#4B5563]">Hospitals, Shelters &amp; Bases</span>
              <input
                type="checkbox"
                checked={layers.facilities}
                onChange={() => toggleBoolLayer('facilities')}
                className="w-4 h-4 accent-[#4F46E5] cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-[#4B5563]">Optimal Rescue Routes</span>
              <input
                type="checkbox"
                checked={layers.responseRoutes}
                onChange={() => toggleBoolLayer('responseRoutes')}
                className="w-4 h-4 accent-[#4F46E5] cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-[#4B5563]">UAV Flight Path &amp; Footprint</span>
              <input
                type="checkbox"
                checked={layers.uavFlightPath}
                onChange={() => toggleBoolLayer('uavFlightPath')}
                className="w-4 h-4 accent-[#4F46E5] cursor-pointer"
              />
            </label>
          </div>
        )}
      </div>

      {/* Section 3: Detected Object Class Filters */}
      <div>
        <button
          type="button"
          onClick={() => toggleSection('classes')}
          className="w-full px-6 py-4 flex items-center justify-between text-xs font-semibold uppercase tracking-[0.05em] text-[#111827] hover:bg-[#FAFAFA] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Compass className="w-[18px] h-[18px] text-amber-600" />
            Detected Target Classes
          </span>
          {openSections.classes ? (
            <ChevronDown className="w-[18px] h-[18px] text-[#9CA3AF]" />
          ) : (
            <ChevronRight className="w-[18px] h-[18px] text-[#9CA3AF]" />
          )}
        </button>

        {openSections.classes && (
          <div className="px-6 pb-6 space-y-2">
            {(
              [
                { key: 'person', label: 'Person Clusters', tone: 'text-red-600' },
                {
                  key: 'building',
                  label: 'Buildings / Infra',
                  tone: 'text-amber-600',
                },
                {
                  key: 'vehicle',
                  label: 'Stranded Vehicles',
                  tone: 'text-[#4F46E5]',
                },
                {
                  key: 'affected_area',
                  label: 'Affected Zones',
                  tone: 'text-rose-600',
                },
              ] as const
            ).map((item) => {
              const visible = layers.detections[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => toggleClass(item.key)}
                  className={`w-full px-3.5 py-2 rounded-lg border text-sm flex items-center justify-between transition-all cursor-pointer ${
                    visible
                      ? 'bg-white border-[#E4E4E7] text-[#111827] hover:bg-[#FAFAFA]'
                      : 'bg-[#FAFAFA] border-[#E5E7EB] text-[#9CA3AF]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {visible ? (
                      <Eye className={`w-4 h-4 ${item.tone}`} />
                    ) : (
                      <EyeOff className="w-4 h-4 text-[#9CA3AF]" />
                    )}
                    <span className="font-medium">{item.label}</span>
                  </span>
                  <span className="font-mono text-xs tabular-nums text-[#6B7280]">
                    {detectionCounts[item.key]}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Section 4: UAV Media & Camera Calibration Simulator */}
      <div>
        <button
          type="button"
          onClick={() => toggleSection('ingest')}
          className="w-full px-6 py-4 flex items-center justify-between text-xs font-semibold uppercase tracking-[0.05em] text-[#111827] hover:bg-[#FAFAFA] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Sliders className="w-[18px] h-[18px] text-[#4F46E5]" />
            UAV Ingest &amp; Calibration
          </span>
          {openSections.ingest ? (
            <ChevronDown className="w-[18px] h-[18px] text-[#9CA3AF]" />
          ) : (
            <ChevronRight className="w-[18px] h-[18px] text-[#9CA3AF]" />
          )}
        </button>

        {openSections.ingest && (
          <div className="px-6 pb-6 space-y-4 text-sm">
            <p className="text-xs text-[#4B5563] leading-relaxed">
              Upload a custom UAV frame/video or calibrate focal length, altitude, and gimbal pitch to test live WGS84 ground projection.
            </p>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 px-4 py-2 bg-white hover:bg-[#FAFAFA] active:scale-[0.98] border border-[#E5E7EB] rounded-lg text-sm font-medium text-[#111827] flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-4 h-4 text-[#4F46E5]" />
                Load UAV Feed
              </button>
              {customVideoUrl && (
                <button
                  type="button"
                  onClick={onClearCustomUavMedia}
                  className="p-2 bg-white hover:bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg text-[#4B5563] cursor-pointer"
                  title="Restore sample feed"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
            </div>

            {customMediaName && (
              <div className="text-xs text-emerald-700 font-mono truncate">
                Loaded: {customMediaName}
              </div>
            )}

            <div className="space-y-1.5 pt-2 border-t border-[#E5E7EB]">
              <div className="flex justify-between text-xs font-mono">
                <span className="text-[#4B5563] font-sans font-medium flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-[#6B7280]" /> Focal Length
                </span>
                <span className="text-[#4F46E5] font-semibold tabular-nums">
                  {intrinsicsOverride.focalLengthMm.toFixed(1)} mm
                </span>
              </div>
              <input
                type="range"
                min={16}
                max={50}
                step={0.5}
                value={intrinsicsOverride.focalLengthMm}
                onChange={(e) =>
                  onUpdateIntrinsics({
                    ...intrinsicsOverride,
                    focalLengthMm: Number(e.target.value),
                  })
                }
                className="w-full command-slider"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-mono">
                <span className="text-[#4B5563] font-sans font-medium">
                  Sim Altitude AGL
                </span>
                <span className="text-[#4F46E5] font-semibold tabular-nums">
                  {(currentFrame.gnss.altM + simAltOffset).toFixed(1)} m
                </span>
              </div>
              <input
                type="range"
                min={-40}
                max={60}
                step={2}
                value={simAltOffset}
                onChange={(e) => setSimAltOffset(Number(e.target.value))}
                className="w-full command-slider"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-mono">
                <span className="text-[#4B5563] font-sans font-medium">
                  Gimbal Pitch
                </span>
                <span className="text-[#4F46E5] font-semibold tabular-nums">
                  {(currentFrame.attitude.pitchDeg + simPitchOffset).toFixed(1)}°
                </span>
              </div>
              <input
                type="range"
                min={-20}
                max={20}
                step={1}
                value={simPitchOffset}
                onChange={(e) => setSimPitchOffset(Number(e.target.value))}
                className="w-full command-slider"
              />
            </div>

            <div className="p-3 bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg space-y-1 font-mono text-xs">
              <div className="text-[#6B7280]">Center-Pixel Ground Projection</div>
              <div className="text-[#111827] font-semibold tabular-nums">
                {testProjection.lat.toFixed(5)}° N, {testProjection.lon.toFixed(5)}° E
              </div>
              <div className="text-[#6B7280] tabular-nums">
                Slant Range: {testProjection.slantRangeM} m
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setSimAltOffset(0);
                setSimPitchOffset(0);
                onResetIntrinsics();
              }}
              className="w-full py-2 text-xs font-medium text-[#4B5563] hover:text-[#111827] border border-[#E5E7EB] rounded-lg transition-colors cursor-pointer"
            >
              Reset Calibration Parameters
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};
