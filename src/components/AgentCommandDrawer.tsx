import React from 'react';
import {
  Check,
  CheckCircle2,
  MapPin,
  RefreshCw,
  Send,
  ShieldAlert,
} from 'lucide-react';
import {
  ExplainableResponsePlan,
  ResponseResource,
} from '../types/disaster';

interface AgentCommandDrawerProps {
  plans: ExplainableResponsePlan[];
  resources: ResponseResource[];
  highlightedZoneId: string | null;
  onSelectZone: (zoneId: string) => void;
  onApprovePlan: (planId: string) => void;
  onDispatchPlan: (planId: string) => void;
  onRecalculatePlans: () => void;
  isRecalculating: boolean;
}

export const AgentCommandDrawer: React.FC<AgentCommandDrawerProps> = ({
  plans,
  resources,
  highlightedZoneId,
  onSelectZone,
  onApprovePlan,
  onDispatchPlan,
  onRecalculatePlans,
  isRecalculating,
}) => {
  const urgencyStyles = (urgency: ExplainableResponsePlan['urgency']) => {
    if (urgency === 'Critical') return 'text-red-600';
    if (urgency === 'High') return 'text-amber-700';
    return 'text-[#4F46E5]';
  };

  return (
    <div className="bg-white border border-[#E4E4E7] rounded-[12px] p-6 sm:p-8 flex flex-col">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-[#E5E7EB]">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.05em] text-[#4F46E5]">
            <ShieldAlert className="w-[18px] h-[18px]" />
            Explainable Decision Support
          </div>
          <h3 className="font-display text-xl font-bold text-[#111827] mt-1">
            Emergency Response Plans
          </h3>
          <p className="text-sm text-[#4B5563] mt-1">
            Prioritized deployment directives synced to live staging inventory and passable road detours.
          </p>
        </div>

        <button
          type="button"
          onClick={onRecalculatePlans}
          disabled={isRecalculating}
          className="px-4 py-2.5 text-sm font-medium text-[#111827] bg-white hover:bg-[#FAFAFA] active:scale-[0.98] disabled:opacity-50 border border-[#E5E7EB] rounded-lg flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0"
        >
          <RefreshCw
            className={`w-4 h-4 text-[#4F46E5] ${
              isRecalculating ? 'animate-spin' : ''
            }`}
          />
          Recalculate Plan
        </button>
      </div>

      {/* Live Staging Resource Inventory Strip */}
      <div className="py-5 border-b border-[#E5E7EB]">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <span className="text-xs font-semibold uppercase tracking-[0.05em] text-[#6B7280]">
            Available Response Resources
          </span>
          <span className="font-mono text-xs text-[#4B5563] tabular-nums">
            <strong className="text-emerald-700">
              {resources.reduce((s, r) => s + r.availableUnits, 0)} Ready
            </strong>{' '}
            ·{' '}
            <strong className="text-[#4F46E5]">
              {resources.reduce((s, r) => s + r.deployedUnits, 0)} Deployed
            </strong>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
          {resources.map((res) => (
            <div
              key={res.id}
              className="flex items-center justify-between py-2 border-b border-[#F4F4F5]"
            >
              <span className="text-[#4B5563] truncate pr-3">{res.label}</span>
              <span className="font-mono text-xs tabular-nums shrink-0">
                <span
                  className={
                    res.availableUnits === 0
                      ? 'text-red-600 font-semibold'
                      : 'text-emerald-700 font-semibold'
                  }
                >
                  {res.availableUnits}
                </span>
                <span className="text-[#9CA3AF]"> / {res.totalUnits}</span>
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Explainable Priority Zone Recommendations */}
      <div className="divide-y divide-[#E5E7EB]">
        {plans.map((plan, idx) => {
          const isSelected = highlightedZoneId === plan.zoneId;
          const isDispatched = plan.status === 'dispatched';
          const isApproved = plan.status === 'approved';
          const canDispatch = plan.allocations.length > 0 && !isDispatched;

          return (
            <article
              key={plan.planId}
              onClick={() => onSelectZone(plan.zoneId)}
              className={`py-6 transition-colors cursor-pointer ${
                isSelected ? 'bg-indigo-50/25 -mx-6 sm:-mx-8 px-6 sm:px-8' : ''
              }`}
            >
              {/* Title & Clean Unboxed Metadata */}
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h4 className="font-display text-base font-bold text-[#111827] leading-snug">
                    {idx + 1}. {plan.zoneName}
                  </h4>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs font-mono text-[#6B7280]">
                    <span>{plan.sectorCode}</span>
                    <span aria-hidden="true">·</span>
                    <span className={`font-semibold ${urgencyStyles(plan.urgency)}`}>
                      {plan.urgency} Urgency
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        isDispatched
                          ? 'text-emerald-700 font-semibold'
                          : isApproved
                          ? 'text-[#4F46E5] font-semibold'
                          : 'text-[#4B5563]'
                      }
                    >
                      {isDispatched
                        ? 'Dispatched'
                        : isApproved
                        ? 'Approved'
                        : 'Awaiting Approval'}
                    </span>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="font-mono text-2xl font-bold tabular-nums text-[#111827] leading-none">
                    {plan.priorityScore}
                    <span className="text-xs font-normal text-[#9CA3AF]">
                      /100
                    </span>
                  </div>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#6B7280] mt-1">
                    Priority
                  </div>
                </div>
              </div>

              {/* Recommended Deployment Action */}
              <div className="mt-4 p-4 rounded-lg bg-[#FAFAFA] border border-[#E5E7EB]">
                <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#4F46E5] mb-1">
                  Recommended Action
                </div>
                <p className="text-sm font-medium text-[#111827] leading-relaxed">
                  {plan.recommendedAction}
                </p>
              </div>

              {/* Human-Readable Causal Explanation */}
              <p className="mt-3.5 text-sm text-[#4B5563] leading-relaxed">
                {plan.explanation}
              </p>

              {/* Factor Breakdown */}
              <div className="mt-4 grid grid-cols-3 gap-4 text-xs">
                {plan.reasoningFactors.map((factor) => (
                  <div key={factor.label}>
                    <div className="text-[#6B7280] truncate">{factor.label}</div>
                    <div className="font-mono font-semibold text-[#111827] tabular-nums mt-0.5">
                      {factor.value}
                    </div>
                  </div>
                ))}
              </div>

              {/* Route & Dispatch Actions */}
              <div
                className="mt-5 pt-4 border-t border-[#F4F4F5] flex flex-wrap items-center justify-between gap-3"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="text-xs font-mono text-[#4B5563] flex items-center gap-1.5 min-w-0 truncate">
                  <MapPin className="w-4 h-4 text-[#4F46E5] shrink-0" />
                  {plan.route
                    ? `Route ${plan.route.routeId} · ${plan.route.distanceKm} km · ETA ${plan.route.etaMinutes} min`
                    : 'Air / Boat Corridor'}
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  {!isDispatched && !isApproved && (
                    <button
                      type="button"
                      onClick={() => onApprovePlan(plan.planId)}
                      className="px-4 py-2 text-sm font-medium text-[#111827] bg-white hover:bg-[#FAFAFA] active:scale-[0.98] border border-[#E5E7EB] rounded-lg flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                    >
                      <Check className="w-4 h-4 text-[#4F46E5]" />
                      Approve
                    </button>
                  )}

                  {isDispatched ? (
                    <span className="px-3 py-2 text-xs font-mono font-semibold text-emerald-700 flex items-center gap-1.5 whitespace-nowrap">
                      <CheckCircle2 className="w-[18px] h-[18px]" />
                      Dispatched {plan.dispatchedAt}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onDispatchPlan(plan.planId)}
                      disabled={!canDispatch}
                      className="px-5 py-2.5 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] active:scale-[0.98] disabled:bg-[#E4E4E7] disabled:text-[#9CA3AF] rounded-lg flex items-center gap-2 transition-all duration-150 cursor-pointer whitespace-nowrap"
                    >
                      <Send className="w-4 h-4" />
                      Dispatch Units
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
