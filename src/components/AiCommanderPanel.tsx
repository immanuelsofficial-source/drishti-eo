import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  FileText,
  Loader2,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  AccuracyMetrics,
  CustomHazardPin,
  DisasterScenario,
  ExplainableResponsePlan,
  GeoreferencedDetection,
  ResponseResource,
} from '../types/disaster';

interface AiCommanderPanelProps {
  scenario: DisasterScenario;
  detections: GeoreferencedDetection[];
  accuracy: AccuracyMetrics;
  plans: ExplainableResponsePlan[];
  resources: ResponseResource[];
  customHazards: CustomHazardPin[];
  roadOverrideCount: number;
  missionClockMin: number;
}

interface CommanderMessage {
  id: string;
  role: 'operator' | 'commander';
  mode: 'qa' | 'briefing';
  text: string;
  timestamp: string;
  model?: string;
}

const QUICK_DIRECTIVES: {
  label: string;
  question: string;
  mode: 'qa' | 'briefing';
}[] = [
  {
    label: 'Synthesize Tactical Briefing',
    question:
      'Generate a concise executive tactical briefing for the Emergency Operations Center covering top life-safety priorities, blocked roads, georeferencing accuracy, and immediate dispatch recommendations.',
    mode: 'briefing',
  },
  {
    label: 'Explain Top Route Trade-Offs',
    question:
      'Analyze the active Dijkstra rescue routes and explain the key trade-offs between distance, partial road segments, and arrival ETAs for the top two priority sectors.',
    mode: 'qa',
  },
  {
    label: 'Assess Road Cutoff Risk',
    question:
      'Which single currently passable road segment is the highest-risk single point of failure right now, and how would losing it affect rescue access?',
    mode: 'qa',
  },
  {
    label: 'Audit Resource Bottlenecks',
    question:
      'Review our remaining standby NDRF, boat, crane, and medical units against the detected person clusters and flag any capacity shortfalls.',
    mode: 'qa',
  },
];

function renderFormattedText(text: string): React.ReactNode {
  const lines = text.split('\n');
  return lines.map((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) {
      return <div key={idx} className="h-2" />;
    }
    const cleanBold = trimmed.replace(/\*\*/g, '');
    if (trimmed.startsWith('### ') || trimmed.startsWith('## ')) {
      return (
        <div
          key={idx}
          className="font-display text-xs font-bold uppercase tracking-[0.05em] text-[#4F46E5] pt-2"
        >
          {cleanBold.replace(/^#+\s*/, '')}
        </div>
      );
    }
    if (/^[A-Z0-9\s&/-]{4,42}:?$/.test(cleanBold) && cleanBold === cleanBold.toUpperCase()) {
      return (
        <div
          key={idx}
          className="font-display text-xs font-bold uppercase tracking-[0.05em] text-[#4F46E5] pt-2"
        >
          {cleanBold}
        </div>
      );
    }
    if (trimmed.startsWith('- ') || trimmed.startsWith('* ') || trimmed.startsWith('• ')) {
      return (
        <div key={idx} className="flex items-start gap-2 text-sm text-[#374151] leading-relaxed pl-1">
          <span className="text-[#4F46E5] font-bold mt-0.5">•</span>
          <span>{cleanBold.replace(/^[-*•]\s*/, '')}</span>
        </div>
      );
    }
    return (
      <p key={idx} className="text-sm text-[#374151] leading-relaxed">
        {cleanBold}
      </p>
    );
  });
}

export const AiCommanderPanel: React.FC<AiCommanderPanelProps> = ({
  scenario,
  detections,
  accuracy,
  plans,
  resources,
  customHazards,
  roadOverrideCount,
  missionClockMin,
}) => {
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<CommanderMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const missionContext = useMemo(
    () => ({
      scenario: {
        id: scenario.id,
        title: scenario.title,
        region: scenario.region,
        eventCode: scenario.eventCode,
        eventDate: scenario.eventDate,
        isSimulated: Boolean(scenario.isSimulated),
        prePostMetadata: scenario.prePostMetadata ?? null,
        satelliteSources: scenario.satelliteSources,
      },
      missionClockMin: Number(missionClockMin.toFixed(1)),
      georeferencingAccuracy: {
        meanErrorM: accuracy.meanErrorM,
        rmseM: accuracy.rmseM,
        p90ErrorM: accuracy.p90ErrorM,
        maxErrorM: accuracy.maxErrorM,
        passedSub10m: accuracy.passed,
        sampleCount: accuracy.sampleCount,
      },
      detectionsSummary: {
        total: detections.length,
        personsClusters: detections.filter((d) => d.object_class === 'person').length,
        damagedBuildings: detections.filter(
          (d) =>
            d.object_class === 'building' &&
            (d.damage_level === 'Severe' ||
              d.damage_level === 'Submerged' ||
              d.damage_level === 'Collapsed')
        ).length,
        vehicles: detections.filter((d) => d.object_class === 'vehicle').length,
        affectedZones: detections.filter((d) => d.object_class === 'affected_area').length,
        topDetections: detections.slice(0, 10).map((d) => ({
          id: d.object_id,
          class: d.object_class,
          label: d.label,
          damage: d.damage_level,
          zoneId: d.zone_id,
          errM: d.positional_error_m,
        })),
      },
      roadNetwork: {
        manualOverrideCount: roadOverrideCount,
        segments: scenario.roadSegments.map((r) => ({
          id: r.id,
          name: r.name,
          status: r.status,
          lengthKm: r.lengthKm,
          note: r.obstructionNote ?? null,
        })),
      },
      customHazards: customHazards.map((h) => ({
        id: h.id,
        label: h.label,
        severity: h.severity,
        lat: h.lat,
        lon: h.lon,
        affectedRoadId: h.affectedRoadId ?? null,
      })),
      responsePlans: plans.map((p) => ({
        planId: p.planId,
        sectorCode: p.sectorCode,
        zoneName: p.zoneName,
        priorityScore: p.priorityScore,
        urgency: p.urgency,
        detectedPersons: p.detectedPersons,
        damagedBuildings: p.damagedBuildings,
        status: p.status,
        route: p.route
          ? {
              routeId: p.route.routeId,
              distanceKm: p.route.distanceKm,
              etaMinutes: p.route.etaMinutes,
              usesPartialSegments: p.route.usesPartialSegments,
              avoidsBlocked: p.route.avoidsBlockedSegments,
            }
          : null,
        allocations: p.allocations.map((a) => `${a.quantity}x ${a.label}`),
        nearestHospital: p.nearestHospital,
      })),
      resources: resources.map((r) => ({
        label: r.label,
        base: r.baseName,
        available: r.availableUnits,
        deployed: r.deployedUnits,
        total: r.totalUnits,
        speedKmh: r.speedKmh,
      })),
    }),
    [
      scenario,
      missionClockMin,
      accuracy,
      detections,
      roadOverrideCount,
      customHazards,
      plans,
      resources,
    ]
  );

  const submitDirective = async (promptText: string, mode: 'qa' | 'briefing') => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    setErrorMsg(null);
    setLoading(true);

    const nowLabel = new Date().toISOString().slice(11, 16) + 'Z';
    const userMsg: CommanderMessage = {
      id: `op-${Date.now()}`,
      role: 'operator',
      mode,
      text: trimmed,
      timestamp: nowLabel,
    };
    setMessages((prev) => [...prev, userMsg]);
    if (mode === 'qa') setQuestion('');

    try {
      const res = await fetch('/api/commander', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          mode,
          missionContext,
        }),
      });

      const payload = (await res.json()) as {
        answer?: string;
        model?: string;
        error?: string;
      };

      if (!res.ok || !payload.answer) {
        throw new Error(
          payload.error ||
            `Server returned HTTP ${res.status} while querying Gemini AI Commander.`
        );
      }

      const aiMsg: CommanderMessage = {
        id: `cmd-${Date.now()}`,
        role: 'commander',
        mode,
        text: payload.answer,
        timestamp: new Date().toISOString().slice(11, 16) + 'Z',
        model: payload.model,
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to reach Gemini AI Commander endpoint.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitDirective(question, 'qa');
  };

  return (
    <div className="bg-white border border-[#E4E4E7] rounded-[12px] p-6 sm:p-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#E5E7EB]">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.05em] text-[#4F46E5]">
            Live Grounded Intelligence · Gemini AI
          </div>
          <h3 className="font-display text-xl font-bold text-[#111827] mt-1">
            AI Mission Commander Q&amp;A &amp; Tactical Briefing Synthesizer
          </h3>
          <p className="text-sm text-[#4B5563] mt-1">
            Ask operational questions grounded in the live detections, road edits, custom hazards, Dijkstra detours, and resource inventory for{' '}
            <span className="font-semibold text-[#111827]">{scenario.eventCode}</span>.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={loading}
            onClick={() =>
              void submitDirective(
                QUICK_DIRECTIVES[0].question,
                QUICK_DIRECTIVES[0].mode
              )
            }
            className="px-4 py-2.5 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-50 active:scale-[0.98] rounded-lg flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-4 h-4" />
            Synthesize Briefing
          </button>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMessages([]);
                setErrorMsg(null);
              }}
              className="p-2.5 text-[#6B7280] hover:text-[#111827] bg-white hover:bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg transition-colors cursor-pointer"
              title="Clear commander thread"
              aria-label="Clear commander thread"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Interactive Tactical Prompt Buttons */}
      <div className="flex flex-wrap items-center gap-2">
        {QUICK_DIRECTIVES.map((item) => (
          <button
            key={item.label}
            type="button"
            disabled={loading}
            onClick={() => void submitDirective(item.question, item.mode)}
            className="px-3.5 py-2 text-xs font-semibold text-[#111827] bg-[#FAFAFA] hover:bg-indigo-50 hover:text-[#4F46E5] hover:border-indigo-200 disabled:opacity-50 border border-[#E5E7EB] rounded-lg transition-all cursor-pointer"
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Live Error Display (honest server error propagation) */}
      {errorMsg && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 flex items-start gap-3 text-sm text-red-800">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold text-red-900">
              AI Commander Request Failed
            </div>
            <div className="mt-0.5 text-xs leading-relaxed">{errorMsg}</div>
          </div>
        </div>
      )}

      {/* Grounded Conversation Output */}
      {messages.length > 0 ? (
        <div className="space-y-4 max-h-[460px] overflow-y-auto pr-1">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`p-5 rounded-xl border ${
                msg.role === 'operator'
                  ? 'bg-[#FAFAFA] border-[#E5E7EB]'
                  : 'bg-white border-indigo-200/80 shadow-xs'
              }`}
            >
              <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[#E5E7EB]/80 text-xs">
                <span className="font-semibold text-[#111827] flex items-center gap-1.5">
                  {msg.role === 'commander' && (
                    <Sparkles className="w-4 h-4 text-[#4F46E5]" />
                  )}
                  {msg.role === 'operator'
                    ? 'Mission Operator'
                    : msg.mode === 'briefing'
                    ? 'DRISHTI-EO Tactical Briefing'
                    : 'DRISHTI-EO AI Commander'}
                </span>
                <span className="font-mono text-[#6B7280] tabular-nums">
                  {msg.model ? `${msg.model} · ` : ''}
                  {msg.timestamp}
                </span>
              </div>
              <div className="space-y-1.5">
                {msg.role === 'operator' ? (
                  <p className="text-sm text-[#111827] font-medium leading-relaxed">
                    {msg.text}
                  </p>
                ) : (
                  renderFormattedText(msg.text)
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="p-4 rounded-xl bg-[#FAFAFA] border border-[#E5E7EB] flex items-center gap-3 text-sm text-[#4B5563]">
              <Loader2 className="w-4 h-4 text-[#4F46E5] animate-spin" />
              Analyzing live telemetry, road graph, and response trade-offs…
            </div>
          )}
        </div>
      ) : (
        <div className="p-6 rounded-xl bg-[#FAFAFA] border border-dashed border-[#D4D4D8] text-center space-y-1.5">
          <div className="text-sm font-semibold text-[#111827]">
            Ready for grounded operational queries
          </div>
          <p className="text-xs text-[#6B7280] max-w-xl mx-auto">
            Select a tactical directive above or ask a question below. Every answer cites the active {scenario.id} detections ({detections.length} targets), {accuracy.meanErrorM.toFixed(2)} m georeferencing MPE, road edits, and current unit inventory.
          </p>
        </div>
      )}

      {/* Natural Language Question Input */}
      <form onSubmit={handleFormSubmit} className="space-y-2">
        <label
          htmlFor="ai-commander-input"
          className="block text-xs font-semibold uppercase tracking-[0.05em] text-[#6B7280]"
        >
          Ask Tactical Question
        </label>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            id="ai-commander-input"
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g., Why is Sector A1 prioritized over B2, and what if the bridge detour floods?"
            maxLength={1200}
            className="flex-1 px-4 py-2.5 text-sm bg-white border border-[#E5E7EB] rounded-lg text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/15"
          />
          <button
            type="submit"
            disabled={loading || !question.trim()}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-50 active:scale-[0.98] rounded-lg flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            Ask Commander
          </button>
        </div>
      </form>
    </div>
  );
};
