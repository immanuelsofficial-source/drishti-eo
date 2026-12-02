import React from 'react';
import {
  ArrowRight,
  Bot,
  Cpu,
  Crosshair,
  FileJson,
  Layers,
  Satellite,
  X,
} from 'lucide-react';

interface ArchitectureOverviewModalProps {
  open: boolean;
  onClose: () => void;
}

const PIPELINE_STAGES = [
  {
    step: '01',
    title: 'ISRO Earth Observation & Multisource Ingestion',
    icon: Satellite,
    accent: 'text-[#4F46E5]',
    details:
      'Ingests pre- and post-disaster Cartosat-3 sub-meter optical scenes, cloud-penetrating EOS-04 / RISAT-2BR1 SAR backscatter, HySIS hyperspectral surface anomaly layers, and GIS baselines (roads, population density, hospitals, shelters).',
  },
  {
    step: '02',
    title: 'Onboard Edge GPU UAV Video Analytics',
    icon: Cpu,
    accent: 'text-amber-600',
    details:
      'Runs TensorRT INT8 quantized detection models on embedded NVIDIA Jetson Orin hardware (28–31 FPS, ~32 ms latency) to detect Person clusters, Vehicles, Buildings, and Affected Areas with damage severity classification directly at the edge.',
  },
  {
    step: '03',
    title: 'Direct Photogrammetric Georeferencing (≤ 10 m)',
    icon: Crosshair,
    accent: 'text-emerald-600',
    details:
      'Projects every 2D bounding box ground point into WGS84 coordinates using camera intrinsics (K), NavIC L5+S RTK GNSS position, IMU roll/pitch/yaw Euler rotation, and DEM ray intersection—verified continuously against ground-truth checkpoints.',
  },
  {
    step: '04',
    title: '5-Agent Collaborative Decision Support',
    icon: Bot,
    accent: 'text-[#4F46E5]',
    details:
      'Five specialized agents (Image Interpretation → Damage Assessment → Georeferencing → Prioritization → Response Planning) fuse sensor outputs, compute Dijkstra detour routes around blocked roads, and generate explainable dispatch orders.',
  },
  {
    step: '05',
    title: 'Operational Dispatch & GeoJSON / CSV Export',
    icon: FileJson,
    accent: 'text-[#111827]',
    details:
      'Commanders inspect causal priority explanations, approve and dispatch rescue boats, NDRF teams, or medical units with live inventory tracking, and export standards-compliant RFC 7946 GeoJSON and CSV records for state EOC integration.',
  },
];

export const ArchitectureOverviewModal: React.FC<
  ArchitectureOverviewModalProps
> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[1200] bg-[#111827]/45 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="DRISHTI-EO System Architecture and ISRO DMSP Overview"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] bg-white border border-[#E4E4E7] rounded-[12px] shadow-xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 sm:px-8 py-5 bg-white border-b border-[#E5E7EB] flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.05em] text-[#4F46E5]">
              ISRO Disaster Management Support Programme (DMSP) Alignment
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#111827] mt-1 text-balance">
              DRISHTI-EO: Agentic AI Disaster Assessment &amp; Response Architecture
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg bg-white hover:bg-[#FAFAFA] border border-[#E5E7EB] flex items-center justify-center text-[#4B5563] hover:text-[#111827] transition-colors cursor-pointer shrink-0"
            aria-label="Close system overview"
          >
            <X className="w-[18px] h-[18px]" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-8 bg-[#FAFAFA]">
          <p className="text-base text-[#4B5563] leading-relaxed max-w-3xl">
            DRISHTI-EO unifies spaceborne Indian Earth Observation assets with edge-accelerated tactical UAV video analytics and explainable multi-agent reasoning. The platform bridges raw multimodal sensing and road-aware emergency resource dispatch during floods, cyclones, and urban earthquakes.
          </p>

          {/* ISRO EO Constellation Linkage */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                name: 'Cartosat-3 Optical',
                spec: '0.28 m PAN / MX',
                role: 'Pre/Post building damage & road obstruction verification',
              },
              {
                name: 'EOS-04 & RISAT-2BR1',
                spec: 'C-Band / X-Band SAR',
                role: 'All-weather, cloud-penetrating flood & InSAR collapse mapping',
              },
              {
                name: 'HySIS / Resourcesat-2A',
                spec: 'VNIR / SWIR Spectral',
                role: 'Turbid floodwater NDWI, oil sheen, and seismic dust anomalies',
              },
              {
                name: 'NavIC + Tactical UAV',
                spec: 'L5+S RTK · Jetson Orin',
                role: 'Real-time person/vehicle detection & ≤ 10 m direct georeferencing',
              },
            ].map((sat) => (
              <div
                key={sat.name}
                className="p-5 rounded-[12px] bg-white border border-[#E4E4E7] space-y-1.5"
              >
                <div className="font-display text-sm font-bold text-[#111827]">
                  {sat.name}
                </div>
                <div className="font-mono text-xs font-semibold text-[#4F46E5]">
                  {sat.spec}
                </div>
                <p className="text-xs text-[#4B5563] leading-relaxed pt-1">
                  {sat.role}
                </p>
              </div>
            ))}
          </div>

          {/* 5-Stage Operational Pipeline */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.05em] text-[#6B7280]">
              <Layers className="w-[18px] h-[18px] text-[#4F46E5]" />
              End-to-End Operational Pipeline
            </div>

            <div className="space-y-3">
              {PIPELINE_STAGES.map((stage) => {
                const Icon = stage.icon;
                return (
                  <div
                    key={stage.step}
                    className="p-5 rounded-[12px] bg-white border border-[#E4E4E7] flex items-start gap-4"
                  >
                    <div className="w-10 h-10 rounded-lg bg-[#FAFAFA] border border-[#E5E7EB] flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className={`w-5 h-5 ${stage.accent}`} />
                    </div>
                    <div className="min-w-0">
                      <div className="font-display text-sm font-bold text-[#111827]">
                        {stage.step}. {stage.title}
                      </div>
                      <p className="text-sm text-[#4B5563] leading-relaxed mt-1">
                        {stage.details}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 sm:px-8 py-4 bg-white border-t border-[#E5E7EB] flex flex-wrap items-center justify-between gap-4">
          <div className="text-xs text-[#6B7280]">
            Includes interactive Flood Scenario Generator, Odisha Cyclone, and Kutch Earthquake datasets with live Dijkstra routing &amp; GeoJSON/CSV export.
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] active:scale-[0.98] rounded-lg flex items-center gap-2 transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0"
          >
            Return to Mission Command
            <ArrowRight className="w-[18px] h-[18px]" />
          </button>
        </div>
      </div>
    </div>
  );
};
