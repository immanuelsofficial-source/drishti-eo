import React, { useState } from 'react';
import {
  ArrowDown,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  GitMerge,
  Loader2,
  Play,
  RotateCcw,
  StepForward,
  Workflow,
} from 'lucide-react';
import { AgentStepTrace } from '../types/disaster';

export type OrchestrationMode = 'auto' | 'step';

interface AgenticAIPipelineProps {
  agents: AgentStepTrace[];
  orchestrationMode: OrchestrationMode;
  onChangeOrchestrationMode: (mode: OrchestrationMode) => void;
  completedCount: number;
  processingIndex: number | null;
  onRunAutoPipeline: () => void;
  onStepNextAgent: () => void;
  onResetPipeline: () => void;
  onJumpToResponsePlans?: () => void;
}

export const AgenticAIPipeline: React.FC<AgenticAIPipelineProps> = ({
  agents,
  orchestrationMode,
  onChangeOrchestrationMode,
  completedCount,
  processingIndex,
  onRunAutoPipeline,
  onStepNextAgent,
  onResetPipeline,
  onJumpToResponsePlans,
}) => {
  const [showDataHandoffs, setShowDataHandoffs] = useState(true);
  const [expandedAgentId, setExpandedAgentId] = useState<string>('agent-1');

  const getRuntimeStatus = (
    idx: number
  ): 'pending' | 'processing' | 'success' => {
    if (processingIndex === idx) return 'processing';
    if (idx < completedCount) return 'success';
    return 'pending';
  };

  const isRunning = processingIndex !== null;
  const allComplete = completedCount >= agents.length && !isRunning;

  return (
    <div className="bg-white border border-[#E4E4E7] rounded-[12px] p-6 sm:p-8 flex flex-col">
      {/* Section Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-[#E5E7EB]">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.05em] text-[#4F46E5]">
            <Workflow className="w-[18px] h-[18px]" />
            Multi-Agent Orchestration
          </div>
          <h3 className="font-display text-xl font-bold text-[#111827] mt-1">
            Agentic AI Pipeline
          </h3>
          <p className="text-sm text-[#4B5563] mt-1">
            Inspect how outputs from each specialized agent feed into the next stage.
          </p>
        </div>

        <span className="font-mono text-xs font-semibold tabular-nums text-[#4B5563] pt-1">
          {completedCount}/{agents.length} Complete
        </span>
      </div>

      {/* Orchestration Mode & Handoff Controls */}
      <div className="py-5 border-b border-[#E5E7EB] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="radiogroup"
            aria-label="Agent Orchestration Mode"
            className="flex items-center gap-1 p-1 bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg"
          >
            <button
              type="button"
              onClick={() => onChangeOrchestrationMode('auto')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer whitespace-nowrap ${
                orchestrationMode === 'auto'
                  ? 'bg-[#4F46E5] text-white shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              Auto-Flow
            </button>
            <button
              type="button"
              onClick={() => onChangeOrchestrationMode('step')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer whitespace-nowrap ${
                orchestrationMode === 'step'
                  ? 'bg-[#4F46E5] text-white shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              Step-by-Step
            </button>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-[#4B5563] cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={showDataHandoffs}
              onChange={(e) => setShowDataHandoffs(e.target.checked)}
              className="w-4 h-4 accent-[#4F46E5] cursor-pointer"
            />
            <GitMerge className="w-4 h-4 text-[#4F46E5]" />
            Show Data Handoffs
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {orchestrationMode === 'auto' ? (
            <button
              type="button"
              onClick={onRunAutoPipeline}
              disabled={isRunning}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] active:scale-[0.98] disabled:bg-[#E4E4E7] disabled:text-[#9CA3AF] rounded-lg flex items-center gap-2 transition-all duration-150 cursor-pointer whitespace-nowrap"
            >
              <Play className="w-[18px] h-[18px]" />
              {isRunning ? 'Orchestrating...' : 'Run Pipeline'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onStepNextAgent}
              disabled={isRunning || allComplete}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] active:scale-[0.98] disabled:bg-[#E4E4E7] disabled:text-[#9CA3AF] rounded-lg flex items-center gap-2 transition-all duration-150 cursor-pointer whitespace-nowrap"
            >
              <StepForward className="w-[18px] h-[18px]" />
              {allComplete
                ? 'All 5 Agents Complete'
                : `Execute Agent ${completedCount + 1}`}
            </button>
          )}

          <button
            type="button"
            onClick={onResetPipeline}
            disabled={isRunning}
            className="px-4 py-2.5 text-sm font-medium text-[#4B5563] bg-white hover:bg-[#FAFAFA] hover:text-[#111827] active:scale-[0.98] disabled:opacity-50 border border-[#E5E7EB] rounded-lg flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            Reset
          </button>
        </div>
      </div>

      {/* Vertical 5-Agent Flow */}
      <div className="pt-6 space-y-0">
        {agents.map((agent, idx) => {
          const status = getRuntimeStatus(idx);
          const isExpanded =
            expandedAgentId === agent.agentId || status === 'processing';
          const handoffActive = status === 'success';
          const nextStatus =
            idx + 1 < agents.length ? getRuntimeStatus(idx + 1) : null;

          return (
            <div key={agent.agentId} className="relative">
              {/* Interactive Agent Card */}
              <div
                className={`rounded-[12px] border transition-all ${
                  status === 'processing'
                    ? 'bg-indigo-50/40 border-[#4F46E5]'
                    : status === 'success'
                    ? 'bg-white border-[#E4E4E7] hover:border-[#D4D4D8]'
                    : 'bg-[#FAFAFA] border-[#E5E7EB]'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    setExpandedAgentId((prev) =>
                      prev === agent.agentId ? '' : agent.agentId
                    )
                  }
                  className="w-full p-4 text-left flex items-start justify-between gap-3 cursor-pointer"
                  aria-expanded={isExpanded}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="mt-0.5 shrink-0">
                      {status === 'success' ? (
                        <CheckCircle2 className="w-[18px] h-[18px] text-emerald-600" />
                      ) : status === 'processing' ? (
                        <Loader2 className="w-[18px] h-[18px] text-[#4F46E5] animate-spin" />
                      ) : (
                        <Clock className="w-[18px] h-[18px] text-[#9CA3AF]" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="font-display text-sm font-bold text-[#111827] leading-snug">
                        {agent.stepNumber}. {agent.name}
                      </div>
                      <div className="text-xs text-[#4B5563] mt-0.5 leading-snug">
                        {agent.role}
                      </div>
                      <div className="mt-1.5 flex items-center gap-2 font-mono text-xs tabular-nums">
                        <span
                          className={
                            status === 'success'
                              ? 'text-emerald-700 font-semibold'
                              : status === 'processing'
                              ? 'text-[#4F46E5] font-semibold'
                              : 'text-[#6B7280]'
                          }
                        >
                          {status === 'success'
                            ? 'Success'
                            : status === 'processing'
                            ? 'Processing'
                            : 'Pending'}
                        </span>
                        <span className="text-[#D4D4D8]" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-[#6B7280]">
                          {status === 'success'
                            ? `${agent.durationMs} ms`
                            : status === 'processing'
                            ? 'Running inference'
                            : 'Awaiting handoff'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="text-[#9CA3AF] shrink-0 mt-0.5">
                    {isExpanded ? (
                      <ChevronDown className="w-[18px] h-[18px]" />
                    ) : (
                      <ChevronRight className="w-[18px] h-[18px]" />
                    )}
                  </div>
                </button>

                {!isExpanded && status === 'success' && (
                  <div className="px-4 pb-4 pt-2.5 text-xs text-[#4B5563] leading-relaxed border-t border-[#E5E7EB]">
                    <span className="font-mono font-semibold text-[#111827] mr-1.5">
                      Output:
                    </span>
                    {agent.recommendationSummary}
                  </div>
                )}

                {isExpanded && (
                  <div className="px-4 pb-4 pt-3.5 border-t border-[#E5E7EB] space-y-3.5 text-xs">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#6B7280] mb-1">
                        Inputs Consumed
                      </div>
                      <ul className="space-y-1 text-[#4B5563]">
                        {agent.inputs.map((inp, i) => (
                          <li key={i} className="leading-relaxed">
                            – {inp}
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Reasoning Trace Log */}
                    <div className="p-3 rounded-lg bg-[#FAFAFA] border border-[#E5E7EB] space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.05em]">
                        <span className="text-[#4F46E5]">Reasoning Trace</span>
                        <span className="font-mono text-[#6B7280] tabular-nums">
                          {status === 'pending'
                            ? 'Standby'
                            : `${agent.traceLogs.length} steps`}
                        </span>
                      </div>

                      {status === 'pending' ? (
                        <div className="font-mono text-[#6B7280]">
                          Waiting for upstream agent output handoff...
                        </div>
                      ) : (
                        <div className="space-y-1.5 font-mono text-[11px] leading-relaxed">
                          {agent.traceLogs.map((entry, logIdx) => (
                            <div
                              key={logIdx}
                              className="flex items-start gap-2.5 text-[#374151]"
                            >
                              <span className="text-[#9CA3AF] tabular-nums shrink-0">
                                +{String(entry.timeOffsetMs).padStart(3, '0')}ms
                              </span>
                              <span>{entry.message}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Final Output / Recommendation */}
                    <div className="pt-1 space-y-1">
                      <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-emerald-700">
                        Final Output &amp; Recommendation
                      </div>
                      {status === 'pending' ? (
                        <div className="text-[#6B7280]">
                          Will compute once upstream dependencies complete.
                        </div>
                      ) : (
                        <>
                          <p className="text-sm text-[#111827] leading-relaxed font-medium">
                            {agent.recommendationSummary}
                          </p>
                          {idx === agents.length - 1 &&
                            status === 'success' &&
                            onJumpToResponsePlans && (
                              <button
                                type="button"
                                onClick={onJumpToResponsePlans}
                                className="mt-1 text-xs font-semibold text-[#4F46E5] hover:text-[#4338CA] cursor-pointer"
                              >
                                View Dispatch Plans →
                              </button>
                            )}
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Vertical Connector & Interactive Data Handoff Bus */}
              {agent.handoffTo && (
                <div className="flex flex-col items-center py-1.5">
                  <div
                    className={`w-px h-3.5 ${
                      handoffActive ? 'bg-[#4F46E5]' : 'bg-[#E5E7EB]'
                    }`}
                  />

                  {showDataHandoffs && agent.handoffPayload ? (
                    <div
                      className={`w-full px-3.5 py-2.5 rounded-lg border text-xs transition-colors ${
                        handoffActive
                          ? nextStatus === 'processing'
                            ? 'bg-indigo-50/70 border-[#4F46E5] text-[#111827]'
                            : 'bg-[#FAFAFA] border-indigo-200 text-[#111827]'
                          : 'bg-[#FAFAFA] border-[#E5E7EB] text-[#9CA3AF]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 font-mono">
                        <span className="flex items-center gap-1.5 text-[#4F46E5] font-semibold truncate">
                          <GitMerge className="w-3.5 h-3.5 shrink-0" />
                          {agent.handoffPayload.schemaName}
                        </span>
                        <span className="text-[11px] text-[#6B7280] shrink-0">
                          {handoffActive ? 'Transferred' : 'Queued'}
                        </span>
                      </div>
                      <div className="text-[#4B5563] mt-0.5 leading-snug">
                        {agent.handoffPayload.summary}
                      </div>
                      <div className="mt-2 pt-2 border-t border-[#E5E7EB] grid grid-cols-2 gap-x-3 gap-y-1 font-mono tabular-nums text-[11px]">
                        {Object.entries(agent.handoffPayload.fields).map(
                          ([k, v]) => (
                            <div
                              key={k}
                              className="flex items-center justify-between gap-1 truncate"
                            >
                              <span className="text-[#6B7280] truncate">
                                {k}:
                              </span>
                              <span
                                className={
                                  handoffActive
                                    ? 'text-[#111827] font-semibold'
                                    : 'text-[#9CA3AF]'
                                }
                              >
                                {v}
                              </span>
                            </div>
                          )
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-xs font-mono text-[#6B7280]">
                      <ArrowDown
                        className={`w-3.5 h-3.5 ${
                          handoffActive ? 'text-[#4F46E5]' : 'text-[#9CA3AF]'
                        }`}
                      />
                      <span>Feeds {agent.handoffTo}</span>
                    </div>
                  )}

                  <div
                    className={`w-px h-3.5 ${
                      handoffActive ? 'bg-[#4F46E5]' : 'bg-[#E5E7EB]'
                    }`}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
