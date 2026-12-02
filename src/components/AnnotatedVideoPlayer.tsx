import React, { useEffect, useState } from 'react';
import {
  Cpu,
  Crosshair,
  Eye,
  EyeOff,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Video,
} from 'lucide-react';
import {
  CameraIntrinsics,
  DisasterScenario,
  GeoreferencedDetection,
  LayerVisibility,
  UavTelemetryFrame,
} from '../types/disaster';
import { formatBoundingBox } from '../utils/georeferencing';

interface AnnotatedVideoPlayerProps {
  scenario: DisasterScenario;
  frames: UavTelemetryFrame[];
  currentFrameIndex: number;
  onChangeFrameIndex: (idx: number) => void;
  detections: GeoreferencedDetection[];
  layers: LayerVisibility;
  selectedDetectionId: string | null;
  onSelectDetection: (det: GeoreferencedDetection) => void;
  customVideoUrl: string | null;
  intrinsics: CameraIntrinsics;
}

function getBoxStroke(det: GeoreferencedDetection): string {
  if (det.object_class === 'person') return '#EF4444';
  if (det.object_class === 'vehicle') return '#6366F1';
  if (det.object_class === 'building') {
    if (det.damage_level === 'Collapsed' || det.damage_level === 'Submerged') {
      return '#F97316';
    }
    if (det.damage_level === 'Severe') return '#F59E0B';
    return '#10B981';
  }
  return '#FB7185';
}

export const AnnotatedVideoPlayer: React.FC<AnnotatedVideoPlayerProps> = ({
  scenario,
  frames,
  currentFrameIndex,
  onChangeFrameIndex,
  detections,
  layers,
  selectedDetectionId,
  onSelectDetection,
  customVideoUrl,
  intrinsics,
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<0.5 | 1 | 2>(1);
  const [showBoxes, setShowBoxes] = useState(true);
  const [showAffectedBoxes, setShowAffectedBoxes] = useState(true);
  const [mediaFailed, setMediaFailed] = useState(false);

  const currentFrame = frames[currentFrameIndex] ?? frames[0];

  useEffect(() => {
    if (!isPlaying) return;
    const intervalMs = Math.round(1400 / playbackSpeed);
    const timer = window.setInterval(() => {
      onChangeFrameIndex((currentFrameIndex + 1) % frames.length);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [
    isPlaying,
    playbackSpeed,
    currentFrameIndex,
    frames.length,
    onChangeFrameIndex,
  ]);

  useEffect(() => {
    setMediaFailed(false);
  }, [scenario.id, customVideoUrl]);

  const frameDetections = detections.filter(
    (d) =>
      d.visibleFrames.includes(currentFrameIndex) &&
      layers.detections[d.object_class] &&
      (showAffectedBoxes || d.object_class !== 'affected_area')
  );

  const selectedDet =
    detections.find((d) => d.object_id === selectedDetectionId) ??
    frameDetections[0] ??
    null;

  const isCustomVideo =
    customVideoUrl !== null &&
    (customVideoUrl.includes('video') ||
      /\.(mp4|webm|ogg)$/i.test(customVideoUrl));

  return (
    <div className="flex flex-col h-full bg-white overflow-hidden rounded-[12px] border border-[#E4E4E7]">
      {/* Clean White Edge GPU & UAV Header Bar */}
      <div className="px-5 py-3.5 bg-white border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Video className="w-[18px] h-[18px] text-[#4F46E5] shrink-0" />
          <span className="font-display text-sm font-bold text-[#111827] whitespace-nowrap">
            Edge UAV Video Analytics
          </span>
          <span className="text-[#D4D4D8]" aria-hidden="true">
            ·
          </span>
          <span className="font-mono text-xs text-[#6B7280] truncate">
            {currentFrame.edgeGpu.modelName} ({currentFrame.edgeGpu.quantization})
          </span>
        </div>

        <div className="flex items-center gap-3 font-mono text-xs tabular-nums shrink-0">
          <span className="text-[#4B5563] flex items-center gap-1.5">
            <Cpu className="w-4 h-4 text-[#4F46E5]" />
            {currentFrame.edgeGpu.hardware.split(' ').slice(0, 2).join(' ')}
          </span>
          <span className="text-emerald-700 font-semibold">
            {currentFrame.edgeGpu.fps.toFixed(1)} FPS
          </span>
          <span className="text-[#4F46E5] font-semibold">
            {currentFrame.edgeGpu.latencyMs.toFixed(1)} ms
          </span>
          <span className="hidden sm:inline text-[#6B7280]">
            {currentFrame.edgeGpu.powerWatts.toFixed(1)} W
          </span>
        </div>
      </div>

      {/* Main Annotated Aerial Viewport */}
      <div className="relative flex-1 min-h-[280px] bg-[#111827] flex items-center justify-center overflow-hidden">
        <div
          className="relative w-full h-full max-w-full max-h-full aspect-video overflow-hidden"
          style={{
            transform: `scale(${currentFrame.viewportTransform.scale}) translate(${currentFrame.viewportTransform.panX}%, ${currentFrame.viewportTransform.panY}%)`,
            transition: 'transform 650ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          {customVideoUrl && isCustomVideo ? (
            <video
              src={customVideoUrl}
              autoPlay
              loop
              muted
              playsInline
              className="w-full h-full object-cover"
            />
          ) : !mediaFailed ? (
            <img
              src={customVideoUrl ?? scenario.imagery.uavFeed}
              alt={`${scenario.title} onboard UAV aerial sensor feed frame ${currentFrameIndex + 1}`}
              referrerPolicy="no-referrer"
              onError={() => setMediaFailed(true)}
              style={{ filter: scenario.imagery.uavFilterCss }}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-[#18181B] flex flex-col items-center justify-center text-slate-300 text-xs font-mono gap-2">
              <Video className="w-6 h-6 text-indigo-400" />
              <span>UAV Electro-Optical Stream Frame #{currentFrameIndex + 1}</span>
            </div>
          )}

          {/* Real-Time Bounding Box SVG Layer */}
          {showBoxes && (
            <svg
              viewBox="0 0 1280 720"
              preserveAspectRatio="xMidYMid slice"
              className="absolute inset-0 w-full h-full"
            >
              <g stroke="rgba(255, 255, 255, 0.55)" strokeWidth="1.2">
                <line x1="620" y1="360" x2="634" y2="360" />
                <line x1="646" y1="360" x2="660" y2="360" />
                <line x1="640" y1="340" x2="640" y2="354" />
                <line x1="640" y1="366" x2="640" y2="380" />
              </g>

              {frameDetections.map((det) => {
                const { x, y, w, h } = det.bounding_box;
                const isSelected = det.object_id === selectedDetectionId;
                const stroke = getBoxStroke(det);
                const isZone = det.object_class === 'affected_area';
                const tagText = `${det.object_class.toUpperCase()} · ${det.damage_level} · ${(
                  det.confidence * 100
                ).toFixed(0)}%`;
                const tagWidth = Math.max(152, tagText.length * 7.6);
                const labelY = Math.max(24, y - 4);

                return (
                  <g
                    key={det.object_id}
                    onClick={() => onSelectDetection(det)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={x}
                      y={y}
                      width={w}
                      height={h}
                      fill={
                        isZone
                          ? 'rgba(244, 63, 94, 0.14)'
                          : isSelected
                          ? 'rgba(79, 70, 229, 0.22)'
                          : 'rgba(17, 24, 39, 0.08)'
                      }
                      stroke={isSelected ? '#FFFFFF' : stroke}
                      strokeWidth={isSelected ? 3.5 : isZone ? 2 : 2.5}
                      strokeDasharray={isZone ? '10 6' : undefined}
                      rx={3}
                    />

                    {!isZone && (
                      <g
                        stroke={isSelected ? '#4F46E5' : stroke}
                        strokeWidth={3.5}
                        fill="none"
                      >
                        <path d={`M ${x} ${y + 14} L ${x} ${y} L ${x + 14} ${y}`} />
                        <path
                          d={`M ${x + w - 14} ${y} L ${x + w} ${y} L ${x + w} ${y + 14}`}
                        />
                        <path
                          d={`M ${x} ${y + h - 14} L ${x} ${y + h} L ${x + 14} ${y + h}`}
                        />
                        <path
                          d={`M ${x + w - 14} ${y + h} L ${x + w} ${y + h} L ${x + w} ${y + h - 14}`}
                        />
                      </g>
                    )}

                    <rect
                      x={x}
                      y={labelY - 20}
                      width={tagWidth}
                      height={21}
                      fill={isSelected ? '#4F46E5' : 'rgba(17, 24, 39, 0.88)'}
                      stroke={isSelected ? '#FFFFFF' : stroke}
                      strokeWidth={1}
                      rx={3}
                    />
                    <text
                      x={x + 6}
                      y={labelY - 6}
                      fill="#FFFFFF"
                      fontSize="12"
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight={700}
                    >
                      {tagText}
                    </text>

                    <circle
                      cx={x + w / 2}
                      cy={y + h * 0.82}
                      r={isSelected ? 5 : 3.2}
                      fill={isSelected ? '#FFFFFF' : stroke}
                      stroke="#111827"
                      strokeWidth={1.5}
                    />
                  </g>
                );
              })}
            </svg>
          )}
        </div>

        {/* Measured Contrast Scrim HUD Over Aerial Media */}
        <div className="absolute top-3 left-3 px-3 py-1.5 rounded-lg bg-[#111827]/85 backdrop-blur-xs border border-white/15 font-mono text-[11px] tabular-nums text-white pointer-events-none space-y-0.5">
          <div>
            GNSS {currentFrame.gnss.lat.toFixed(5)}°N, {currentFrame.gnss.lon.toFixed(5)}°E · AGL{' '}
            {currentFrame.gnss.altM.toFixed(1)}m
          </div>
          <div className="text-slate-300">
            R {currentFrame.attitude.rollDeg.toFixed(1)}° · P {currentFrame.attitude.pitchDeg.toFixed(1)}° · Y{' '}
            {currentFrame.attitude.yawDeg.toFixed(1)}° · {currentFrame.gnss.navicFixQuality}
          </div>
        </div>

        <div className="absolute top-3 right-3 flex items-center gap-1.5">
          <div className="px-2.5 py-1 rounded-lg bg-[#111827]/85 backdrop-blur-xs border border-white/15 font-mono text-[11px] tabular-nums text-white">
            F{String(currentFrameIndex + 1).padStart(2, '0')}/{frames.length} ·{' '}
            {currentFrame.timestamp.slice(11, 19)} UTC
          </div>
          <button
            type="button"
            onClick={() => setShowBoxes((v) => !v)}
            className="px-2.5 py-1 rounded-lg bg-white/95 hover:bg-white text-[#111827] text-xs font-medium flex items-center gap-1 shadow-xs cursor-pointer"
            title="Toggle bounding box overlay"
          >
            {showBoxes ? (
              <Eye className="w-3.5 h-3.5 text-[#4F46E5]" />
            ) : (
              <EyeOff className="w-3.5 h-3.5 text-[#9CA3AF]" />
            )}
            Boxes
          </button>
          <button
            type="button"
            onClick={() => setShowAffectedBoxes((v) => !v)}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium shadow-xs cursor-pointer ${
              showAffectedBoxes
                ? 'bg-white/95 text-rose-600'
                : 'bg-[#111827]/75 text-slate-300'
            }`}
            title="Toggle affected zone bounding boxes"
          >
            Zones
          </button>
        </div>

        {selectedDet && (
          <div className="absolute bottom-3 inset-x-3 px-3.5 py-2 rounded-lg bg-[#111827]/88 backdrop-blur-xs border border-white/15 flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-white">
            <div className="flex items-center gap-2 min-w-0">
              <Crosshair className="w-4 h-4 text-indigo-400 shrink-0" />
              <span className="text-indigo-300 font-semibold">
                {selectedDet.object_id}
              </span>
              <span className="text-slate-200 truncate">{selectedDet.label}</span>
            </div>
            <div className="flex items-center gap-3 text-slate-200 shrink-0">
              <span>BBox {formatBoundingBox(selectedDet.bounding_box)}</span>
              <span className="text-slate-500">→</span>
              <span className="text-emerald-300">
                {selectedDet.latitude.toFixed(5)}°, {selectedDet.longitude.toFixed(5)}°
              </span>
              <span className="text-slate-300">
                Err {selectedDet.positional_error_m.toFixed(2)} m
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Clean White Interactive Playback Scrubber Bar */}
      <div className="px-5 py-3.5 bg-white border-t border-[#E5E7EB] flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              onChangeFrameIndex(
                (currentFrameIndex - 1 + frames.length) % frames.length
              )
            }
            className="w-9 h-9 rounded-lg bg-white hover:bg-[#FAFAFA] active:scale-[0.96] border border-[#E5E7EB] flex items-center justify-center text-[#111827] transition-all cursor-pointer"
            title="Previous frame"
            aria-label="Previous frame"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="w-10 h-9 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] active:scale-[0.96] text-white flex items-center justify-center transition-all cursor-pointer"
            title={isPlaying ? 'Pause UAV playback' : 'Play UAV playback'}
            aria-label={isPlaying ? 'Pause UAV playback' : 'Play UAV playback'}
          >
            {isPlaying ? (
              <Pause className="w-[18px] h-[18px]" />
            ) : (
              <Play className="w-[18px] h-[18px] ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              onChangeFrameIndex((currentFrameIndex + 1) % frames.length)
            }
            className="w-9 h-9 rounded-lg bg-white hover:bg-[#FAFAFA] active:scale-[0.96] border border-[#E5E7EB] flex items-center justify-center text-[#111827] transition-all cursor-pointer"
            title="Next frame"
            aria-label="Next frame"
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 flex items-center gap-3 min-w-[180px]">
          <span className="font-mono text-xs text-[#4B5563] tabular-nums shrink-0">
            T+{String(currentFrame.missionSeconds).padStart(2, '0')}s
          </span>
          <input
            type="range"
            min={0}
            max={frames.length - 1}
            value={currentFrameIndex}
            onChange={(e) => onChangeFrameIndex(Number(e.target.value))}
            className="w-full command-slider"
            aria-label="UAV mission timeline frame scrubber"
          />
          <span className="font-mono text-xs text-[#6B7280] tabular-nums shrink-0">
            {frameDetections.length} obj · f={intrinsics.focalLengthMm}mm
          </span>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg shrink-0">
          {([0.5, 1, 2] as const).map((spd) => (
            <button
              key={spd}
              type="button"
              onClick={() => setPlaybackSpeed(spd)}
              className={`px-2 py-1 rounded-md text-xs font-mono font-medium tabular-nums transition-all cursor-pointer ${
                playbackSpeed === spd
                  ? 'bg-[#4F46E5] text-white'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              {spd}x
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
