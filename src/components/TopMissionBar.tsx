import React from 'react';
import { BookOpen, FileText, Satellite } from 'lucide-react';

interface TopMissionBarProps {
  onOpenAccuracyModal: () => void;
  onOpenArchitectureModal: () => void;
  onOpenSitrepModal: () => void;
}

export const TopMissionBar: React.FC<TopMissionBarProps> = ({
  onOpenAccuracyModal,
  onOpenArchitectureModal,
  onOpenSitrepModal,
}) => {
  return (
    <header className="no-print sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#E5E7EB]">
      <div className="max-w-[1200px] mx-auto px-6 sm:px-8 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="#mission-overview"
          className="flex items-center gap-2.5 text-[#111827] whitespace-nowrap shrink-0"
        >
          <div className="w-8 h-8 rounded-lg bg-[#4F46E5] text-white flex items-center justify-center shrink-0">
            <Satellite className="w-[18px] h-[18px]" />
          </div>
          <span className="font-display text-base font-bold tracking-[-0.02em] whitespace-nowrap shrink-0">
            DRISHTI-EO
          </span>
        </a>

        {/* Zone 2: Clean Single-Line Navigation Links */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#4B5563]"
        >
          <a
            href="#workspace"
            className="hover:text-[#111827] transition-colors whitespace-nowrap shrink-0"
          >
            Map &amp; UAV
          </a>
          <a
            href="#agent-command"
            className="hover:text-[#111827] transition-colors whitespace-nowrap shrink-0"
          >
            AI Pipeline
          </a>
          <a
            href="#mission-timeline"
            className="hover:text-[#111827] transition-colors whitespace-nowrap shrink-0"
          >
            Timeline Replay
          </a>
          <a
            href="#ai-commander"
            className="hover:text-[#111827] transition-colors whitespace-nowrap shrink-0"
          >
            AI Commander
          </a>
          <button
            type="button"
            onClick={onOpenAccuracyModal}
            className="hover:text-[#111827] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Accuracy
          </button>
        </nav>

        {/* Zone 3: SITREP Export & System Overview */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenSitrepModal}
            className="px-4 py-2 text-sm font-semibold text-[#111827] bg-white hover:bg-[#FAFAFA] active:scale-[0.98] border border-[#E4E4E7] rounded-lg transition-all duration-150 flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileText className="w-4 h-4 text-[#4F46E5]" />
            SITREP
          </button>
          <button
            type="button"
            onClick={onOpenArchitectureModal}
            className="px-4 py-2 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] active:scale-[0.98] rounded-lg transition-all duration-150 flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
            System Overview
          </button>
        </div>
      </div>
    </header>
  );
};
