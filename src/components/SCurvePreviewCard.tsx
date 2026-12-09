import React, { useEffect, useMemo, useState } from 'react';
import { TrendingUp, ArrowUpRight, Calendar, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { SCurveProject, SpbjContract } from '../types';

interface SCurvePreviewCardProps {
  sCurveProjects: SCurveProject[];
  spbjList?: SpbjContract[];
  selectedUp3Filter?: string;
  onOpenFullKurvaS: (spbjId?: string) => void;
}

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

export const SCurvePreviewCard: React.FC<SCurvePreviewCardProps> = ({
  sCurveProjects,
  selectedUp3Filter = 'all',
  onOpenFullKurvaS,
}) => {
  const matchingProjects = useMemo(() => {
    if (!selectedUp3Filter || selectedUp3Filter === 'all') return sCurveProjects;
    const normFilter = selectedUp3Filter.trim().toLowerCase();
    const filtered = sCurveProjects.filter(
      (p) => (p.up3Name || '').trim().toLowerCase() === normFilter
    );
    return filtered.length > 0 ? filtered : sCurveProjects;
  }, [sCurveProjects, selectedUp3Filter]);

  const [selectedId, setSelectedId] = useState<string>(matchingProjects[0]?.id || '');
  const [hoveredWeek, setHoveredWeek] = useState<number | null>(null);

  useEffect(() => {
    if (
      matchingProjects.length > 0 &&
      !matchingProjects.some((p) => p.id === selectedId)
    ) {
      setSelectedId(matchingProjects[0].id);
    }
  }, [matchingProjects, selectedId]);

  const active = useMemo(
    () => matchingProjects.find((p) => p.id === selectedId) || matchingProjects[0] || null,
    [matchingProjects, selectedId]
  );

  const analytics = useMemo(() => {
    if (!active) {
      return {
        weeks: [] as {
          week: number;
          plannedWeekly: number;
          actualWeekly: number;
          cumPlanned: number;
          cumActual: number;
          deviation: number;
        }[],
        cumPlannedNow: 0,
        cumActualNow: 0,
        deviationNow: 0,
      };
    }

    const totalWeeks = Math.max(1, active.totalWeeks || 12);
    const curWeek = Math.max(1, Math.min(totalWeeks, active.currentWeek || 1));
    let cumP = 0;
    let cumA = 0;

    const weeks = Array.from({ length: totalWeeks }, (_, idx) => {
      const wP = round2(
        active.items.reduce((acc, item) => acc + (Number(item.plannedWeekly?.[idx]) || 0), 0)
      );
      const wA = round2(
        active.items.reduce((acc, item) => acc + (Number(item.actualWeekly?.[idx]) || 0), 0)
      );
      cumP = round2(Math.min(100, cumP + wP));
      cumA = round2(Math.min(100, cumA + wA));
      return {
        week: idx + 1,
        plannedWeekly: wP,
        actualWeekly: wA,
        cumPlanned: cumP,
        cumActual: cumA,
        deviation: round2(cumA - cumP),
      };
    });

    const curRow = weeks[curWeek - 1] || weeks[weeks.length - 1];
    return {
      weeks,
      cumPlannedNow: curRow?.cumPlanned || 0,
      cumActualNow: curRow?.cumActual || 0,
      deviationNow: curRow?.deviation || 0,
    };
  }, [active]);

  if (!active) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl app-accent-soft border flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Monitoring Kurva S Pekerjaan (Progres Mingguan)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Belum ada data Kurva S tersimpan. Buat lembar Kurva S dari SPBJ atau BOQ sekarang.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onOpenFullKurvaS()}
          className="app-accent-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer shrink-0"
        >
          <span>Buat Kurva S</span>
          <ArrowUpRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  const SVG_W = 860;
  const SVG_H = 230;
  const PAD_L = 44;
  const PAD_R = 20;
  const PAD_T = 22;
  const PAD_B = 34;
  const PLOT_W = SVG_W - PAD_L - PAD_R;
  const PLOT_H = SVG_H - PAD_T - PAD_B;
  const count = Math.max(1, analytics.weeks.length);
  const xForIdx = (idxZero: number) => PAD_L + ((idxZero + 1) / count) * PLOT_W;
  const yForPct = (pct: number) =>
    PAD_T + PLOT_H - (Math.min(100, Math.max(0, pct)) / 100) * PLOT_H;

  const plannedPoints = [
    `${PAD_L},${PAD_T + PLOT_H}`,
    ...analytics.weeks.map((w, i) => `${xForIdx(i).toFixed(1)},${yForPct(w.cumPlanned).toFixed(1)}`),
  ].join(' ');
  const plannedArea = `${plannedPoints} ${xForIdx(count - 1).toFixed(1)},${(PAD_T + PLOT_H).toFixed(1)} ${PAD_L},${(PAD_T + PLOT_H).toFixed(1)}`;

  const visibleActual = analytics.weeks.filter((w) => w.week <= active.currentWeek);
  const actualPoints =
    visibleActual.length > 0
      ? [
          `${PAD_L},${PAD_T + PLOT_H}`,
          ...visibleActual.map(
            (w, i) => `${xForIdx(i).toFixed(1)},${yForPct(w.cumActual).toFixed(1)}`
          ),
        ].join(' ')
      : '';
  const actualArea =
    visibleActual.length > 0
      ? `${actualPoints} ${xForIdx(Math.max(0, visibleActual.length - 1)).toFixed(1)},${(PAD_T + PLOT_H).toFixed(1)} ${PAD_L},${(PAD_T + PLOT_H).toFixed(1)}`
      : '';

  const inspectWeek = hoveredWeek ?? active.currentWeek;
  const inspectData =
    analytics.weeks.find((w) => w.week === inspectWeek) || analytics.weeks[0];

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl app-accent-soft border flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
              Grafik Kurva S Pekerjaan (Acuan Progres Mingguan)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {active.title} · {active.spbjNumber || '-'} · {active.up3Name || '-'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={active.id}
            onChange={(e) => {
              setSelectedId(e.target.value);
              setHoveredWeek(null);
            }}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 max-w-xs"
            aria-label="Pilih proyek Kurva S"
          >
            {matchingProjects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} (M-{p.currentWeek}/{p.totalWeeks})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => onOpenFullKurvaS(active.spbjId)}
            className="app-accent-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <span>Buka Menu Kurva S Lengkap</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Compact Metric Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-[11px] font-medium">
            <span>Rencana s/d M-{active.currentWeek}</span>
            <Calendar className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="mt-1 text-lg font-bold font-mono tabular-nums text-blue-700 dark:text-blue-300">
            {analytics.cumPlannedNow.toFixed(2)}%
          </div>
        </div>

        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-[11px] font-medium">
            <span>Realisasi s/d M-{active.currentWeek}</span>
            <TrendingUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-1 text-lg font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
            {analytics.cumActualNow.toFixed(2)}%
          </div>
        </div>

        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-[11px] font-medium">
            <span>Deviasi Progres</span>
            {analytics.deviationNow < -0.5 ? (
              <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            )}
          </div>
          <div
            className={`mt-1 text-lg font-bold font-mono tabular-nums ${
              analytics.deviationNow >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {analytics.deviationNow >= 0 ? '+' : ''}
            {analytics.deviationNow.toFixed(2)}%
          </div>
        </div>

        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80">
          <div className="text-slate-500 dark:text-slate-400 text-[11px] font-medium">
            Inspeksi Minggu ke-{inspectWeek}
          </div>
          {inspectData && (
            <div className="mt-1 text-xs font-mono tabular-nums text-slate-800 dark:text-slate-200 space-y-0.5">
              <div>
                Renc: <strong className="text-blue-600 dark:text-blue-400">{inspectData.cumPlanned.toFixed(1)}%</strong>{' '}
                · Real: <strong className="text-emerald-600 dark:text-emerald-400">{inspectWeek <= active.currentWeek ? `${inspectData.cumActual.toFixed(1)}%` : '-'}</strong>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Responsive SVG Kurva S */}
      <div className="w-full overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5 text-[11px]">
          <div className="flex items-center gap-4 text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <span className="w-4 h-0.5 border-t-2 border-dashed border-blue-600 inline-block" />
              Kumulatif Rencana (%)
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <span className="w-4 h-0.5 bg-emerald-600 inline-block" />
              Kumulatif Realisasi (%)
            </span>
          </div>
          <span className="text-slate-400 font-mono">
            Durasi: {active.totalWeeks} Minggu · Posisi M-{active.currentWeek}
          </span>
        </div>

        <svg
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          width={SVG_W}
          height={SVG_H}
          style={{ width: '100%', minWidth: 560, height: 'auto', minHeight: 200 }}
          className="select-none block"
          role="img"
          aria-label="Grafik Kurva S Mingguan"
        >
          <defs>
            <linearGradient id="previewPlanGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2563EB" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#2563EB" stopOpacity="0.01" />
            </linearGradient>
            <linearGradient id="previewActualGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#059669" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#059669" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {[0, 20, 40, 60, 80, 100].map((pct) => {
            const gy = yForPct(pct);
            return (
              <g key={pct}>
                <line
                  x1={PAD_L}
                  y1={gy}
                  x2={SVG_W - PAD_R}
                  y2={gy}
                  stroke={pct === 0 ? '#94A3B8' : '#CBD5E1'}
                  strokeOpacity={pct === 0 ? 0.8 : 0.45}
                  strokeWidth={pct === 0 ? 1.5 : 1}
                />
                <text
                  x={PAD_L - 6}
                  y={gy + 3.5}
                  textAnchor="end"
                  fill="#64748B"
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {pct}%
                </text>
              </g>
            );
          })}

          {analytics.weeks.map((w, idx) => {
            const wx = xForIdx(idx);
            const isCur = w.week === active.currentWeek;
            return (
              <g key={w.week}>
                <line
                  x1={wx}
                  y1={PAD_T}
                  x2={wx}
                  y2={PAD_T + PLOT_H}
                  stroke={isCur ? '#D97706' : '#CBD5E1'}
                  strokeOpacity={isCur ? 0.9 : 0.35}
                  strokeWidth={isCur ? 1.5 : 1}
                  strokeDasharray={isCur ? '4 3' : undefined}
                />
                <text
                  x={wx}
                  y={PAD_T + PLOT_H + 16}
                  textAnchor="middle"
                  fill={isCur ? '#D97706' : '#64748B'}
                  fontWeight={isCur ? 'bold' : 'normal'}
                  fontSize="10.5"
                  fontFamily="monospace"
                >
                  M{w.week}
                </text>
              </g>
            );
          })}

          <polygon points={plannedArea} fill="url(#previewPlanGrad)" />
          <polyline
            fill="none"
            stroke="#2563EB"
            strokeWidth="2.5"
            strokeDasharray="6 4"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={plannedPoints}
          />

          {actualPoints && (
            <>
              <polygon points={actualArea} fill="url(#previewActualGrad)" />
              <polyline
                fill="none"
                stroke="#059669"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={actualPoints}
              />
            </>
          )}

          {analytics.weeks.map((w, idx) => {
            const wx = xForIdx(idx);
            const py = yForPct(w.cumPlanned);
            const ay = yForPct(w.cumActual);
            const slotW = PLOT_W / count;
            return (
              <g
                key={`dot-${w.week}`}
                onMouseEnter={() => setHoveredWeek(w.week)}
                onClick={() => setHoveredWeek(w.week)}
                className="cursor-pointer"
              >
                <rect
                  x={wx - slotW / 2}
                  y={PAD_T}
                  width={slotW}
                  height={PLOT_H + 20}
                  fill="transparent"
                />
                <circle
                  cx={wx}
                  cy={py}
                  r={inspectWeek === w.week ? 4.5 : 3.2}
                  fill="#FFFFFF"
                  stroke="#2563EB"
                  strokeWidth={2}
                />
                {w.week <= active.currentWeek && (
                  <circle
                    cx={wx}
                    cy={ay}
                    r={inspectWeek === w.week ? 5 : 3.8}
                    fill="#059669"
                    stroke="#FFFFFF"
                    strokeWidth={2}
                  />
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
