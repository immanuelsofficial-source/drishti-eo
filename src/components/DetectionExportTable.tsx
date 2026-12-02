import React, { useMemo, useState } from 'react';
import { ArrowUpDown, Download, FileJson, Search, Table2 } from 'lucide-react';
import {
  DamageLevel,
  DisasterScenario,
  GeoreferencedDetection,
  ObjectClass,
} from '../types/disaster';
import {
  downloadDetectionsCSV,
  downloadDetectionsGeoJSON,
} from '../utils/exportData';
import { formatBoundingBox } from '../utils/georeferencing';

interface DetectionExportTableProps {
  scenario: DisasterScenario;
  detections: GeoreferencedDetection[];
  selectedDetectionId: string | null;
  onSelectDetection: (det: GeoreferencedDetection) => void;
}

type SortKey =
  | 'object_id'
  | 'object_class'
  | 'damage_level'
  | 'confidence'
  | 'positional_error_m'
  | 'timestamp';

export const DetectionExportTable: React.FC<DetectionExportTableProps> = ({
  scenario,
  detections,
  selectedDetectionId,
  onSelectDetection,
}) => {
  const [query, setQuery] = useState('');
  const [classFilter, setClassFilter] = useState<ObjectClass | 'all'>('all');
  const [damageFilter, setDamageFilter] = useState<DamageLevel | 'all'>('all');
  const [sortKey, setSortKey] = useState<SortKey>('object_id');
  const [sortAsc, setSortAsc] = useState(true);
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = detections.filter((d) => {
      if (classFilter !== 'all' && d.object_class !== classFilter) return false;
      if (damageFilter !== 'all' && d.damage_level !== damageFilter) return false;
      if (!q) return true;
      return (
        d.object_id.toLowerCase().includes(q) ||
        d.object_class.toLowerCase().includes(q) ||
        d.label.toLowerCase().includes(q) ||
        d.damage_level.toLowerCase().includes(q) ||
        d.zone_id.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortAsc ? av - bv : bv - av;
      }
      return sortAsc
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av));
    });
  }, [detections, query, classFilter, damageFilter, sortKey, sortAsc]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const triggerExport = (format: 'geojson' | 'csv') => {
    if (filtered.length === 0) return;
    if (format === 'geojson') {
      downloadDetectionsGeoJSON(filtered, scenario);
      setExportFeedback(`Exported ${filtered.length} features to .geojson`);
    } else {
      downloadDetectionsCSV(filtered, scenario);
      setExportFeedback(`Exported ${filtered.length} records to .csv`);
    }
    window.setTimeout(() => setExportFeedback(null), 3200);
  };

  const damageTextColor = (lvl: DamageLevel) => {
    if (lvl === 'Collapsed' || lvl === 'Submerged') return 'text-red-600';
    if (lvl === 'Severe') return 'text-amber-700';
    if (lvl === 'Minor') return 'text-[#4F46E5]';
    return 'text-emerald-700';
  };

  return (
    <div className="bg-white border border-[#E4E4E7] rounded-[12px] overflow-hidden">
      {/* Header & Export Actions */}
      <div className="p-6 sm:p-8 border-b border-[#E5E7EB] flex flex-wrap items-start justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.05em] text-[#4F46E5]">
            <Table2 className="w-[18px] h-[18px]" />
            Georeferenced Dataset &amp; Interoperability
          </div>
          <h3 className="font-display text-xl font-bold text-[#111827] mt-1">
            Detection Records &amp; Export
          </h3>
          <p className="text-sm text-[#4B5563] mt-1">
            Click any row to synchronize the GIS map and UAV video timeline. Export filtered targets directly to GeoJSON or CSV.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {exportFeedback && (
            <span className="text-xs font-mono font-medium text-emerald-700">
              {exportFeedback}
            </span>
          )}
          <button
            type="button"
            onClick={() => triggerExport('geojson')}
            disabled={filtered.length === 0}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] active:scale-[0.98] disabled:bg-[#E4E4E7] disabled:text-[#9CA3AF] rounded-lg flex items-center gap-2 transition-all duration-150 cursor-pointer whitespace-nowrap"
          >
            <FileJson className="w-[18px] h-[18px]" />
            Export GeoJSON
          </button>
          <button
            type="button"
            onClick={() => triggerExport('csv')}
            disabled={filtered.length === 0}
            className="px-5 py-2.5 text-sm font-semibold text-[#111827] bg-white hover:bg-[#FAFAFA] active:scale-[0.98] disabled:opacity-50 border border-[#E5E7EB] rounded-lg flex items-center gap-2 transition-all duration-150 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-[18px] h-[18px] text-[#4F46E5]" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Form Filter Row with Labels Above Fields */}
      <div className="px-6 sm:px-8 py-5 bg-[#FAFAFA] border-b border-[#E5E7EB] grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
        <div className="md:col-span-5 space-y-1.5">
          <label
            htmlFor="detection-search"
            className="block text-xs font-semibold uppercase tracking-[0.05em] text-[#6B7280]"
          >
            Search Detections
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="detection-search"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by object_id, label, damage, or zone..."
              className="w-full pl-9 pr-3.5 py-2 text-sm bg-white border border-[#E5E7EB] rounded-lg text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/15"
            />
          </div>
        </div>

        <div className="md:col-span-3 space-y-1.5">
          <label
            htmlFor="detection-class-filter"
            className="block text-xs font-semibold uppercase tracking-[0.05em] text-[#6B7280]"
          >
            Object Class
          </label>
          <select
            id="detection-class-filter"
            value={classFilter}
            onChange={(e) =>
              setClassFilter(e.target.value as ObjectClass | 'all')
            }
            className="w-full px-3.5 py-2 text-sm bg-white border border-[#E5E7EB] rounded-lg text-[#111827] focus:outline-none focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/15 cursor-pointer"
          >
            <option value="all">All Classes</option>
            <option value="person">person</option>
            <option value="vehicle">vehicle</option>
            <option value="building">building</option>
            <option value="affected_area">affected_area</option>
          </select>
        </div>

        <div className="md:col-span-2 space-y-1.5">
          <label
            htmlFor="detection-damage-filter"
            className="block text-xs font-semibold uppercase tracking-[0.05em] text-[#6B7280]"
          >
            Damage Level
          </label>
          <select
            id="detection-damage-filter"
            value={damageFilter}
            onChange={(e) =>
              setDamageFilter(e.target.value as DamageLevel | 'all')
            }
            className="w-full px-3.5 py-2 text-sm bg-white border border-[#E5E7EB] rounded-lg text-[#111827] focus:outline-none focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/15 cursor-pointer"
          >
            <option value="all">All Severities</option>
            <option value="Collapsed">Collapsed</option>
            <option value="Submerged">Submerged</option>
            <option value="Severe">Severe</option>
            <option value="Minor">Minor</option>
            <option value="Intact">Intact</option>
          </select>
        </div>

        <div className="md:col-span-2 md:text-right pb-2">
          <span className="text-xs font-mono text-[#6B7280] tabular-nums whitespace-nowrap">
            {filtered.length} of {detections.length} records
          </span>
        </div>
      </div>

      {/* Responsive Scrollable Data Table */}
      <div className="overflow-x-auto max-h-[480px] overflow-y-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="sticky top-0 bg-white border-b border-[#E5E7EB] text-[11px] font-mono uppercase tracking-[0.04em] text-[#6B7280] z-10">
            <tr>
              <th className="py-3.5 px-4 font-semibold whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort('object_id')}
                  className="flex items-center gap-1 hover:text-[#111827] cursor-pointer"
                >
                  object_id <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="py-3.5 px-4 font-semibold whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort('object_class')}
                  className="flex items-center gap-1 hover:text-[#111827] cursor-pointer"
                >
                  object_class <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="py-3.5 px-4 font-semibold whitespace-nowrap">
                bounding_box
              </th>
              <th className="py-3.5 px-4 font-semibold text-right whitespace-nowrap">
                latitude
              </th>
              <th className="py-3.5 px-4 font-semibold text-right whitespace-nowrap">
                longitude
              </th>
              <th className="py-3.5 px-4 font-semibold text-right whitespace-nowrap">
                alt (m)
              </th>
              <th className="py-3.5 px-4 font-semibold whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort('timestamp')}
                  className="flex items-center gap-1 hover:text-[#111827] cursor-pointer"
                >
                  timestamp <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="py-3.5 px-4 font-semibold whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort('damage_level')}
                  className="flex items-center gap-1 hover:text-[#111827] cursor-pointer"
                >
                  damage_level <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="py-3.5 px-4 font-semibold text-right whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort('confidence')}
                  className="inline-flex items-center gap-1 hover:text-[#111827] cursor-pointer"
                >
                  conf <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="py-3.5 px-4 font-semibold text-right whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort('positional_error_m')}
                  className="inline-flex items-center gap-1 hover:text-[#111827] cursor-pointer"
                >
                  error_m <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#F4F4F5] font-mono tabular-nums">
            {filtered.length === 0 ? (
              <tr>
                <td
                  colSpan={10}
                  className="py-12 text-center text-sm text-[#6B7280] font-sans"
                >
                  No detection records match the current filter criteria. Clear filters to view all georeferenced records.
                </td>
              </tr>
            ) : (
              filtered.map((det) => {
                const isSelected = det.object_id === selectedDetectionId;
                return (
                  <tr
                    key={det.object_id}
                    onClick={() => onSelectDetection(det)}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-indigo-50/70 text-[#111827]'
                        : 'hover:bg-[#FAFAFA] text-[#4B5563]'
                    }`}
                  >
                    <td className="py-3 px-4 font-semibold text-[#4F46E5] whitespace-nowrap">
                      {det.object_id}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="text-[#111827] font-medium">
                        {det.object_class}
                      </span>
                      <div className="font-sans text-xs text-[#6B7280] max-w-[210px] truncate">
                        {det.label}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-[#4B5563] whitespace-nowrap">
                      {formatBoundingBox(det.bounding_box)}
                    </td>
                    <td className="py-3 px-4 text-right text-[#111827] whitespace-nowrap">
                      {det.latitude.toFixed(6)}
                    </td>
                    <td className="py-3 px-4 text-right text-[#111827] whitespace-nowrap">
                      {det.longitude.toFixed(6)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {det.altitude.toFixed(1)}
                    </td>
                    <td className="py-3 px-4 text-[#6B7280] whitespace-nowrap">
                      {det.timestamp.replace('T', ' ').slice(0, 19)}Z
                    </td>
                    <td
                      className={`py-3 px-4 font-semibold whitespace-nowrap ${damageTextColor(
                        det.damage_level
                      )}`}
                    >
                      {det.damage_level}
                    </td>
                    <td className="py-3 px-4 text-right text-[#111827] whitespace-nowrap">
                      {(det.confidence * 100).toFixed(0)}%
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <span
                        className={
                          det.positional_error_m <= 10
                            ? 'text-emerald-700 font-semibold'
                            : 'text-red-600 font-semibold'
                        }
                      >
                        {det.positional_error_m.toFixed(2)} m
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
