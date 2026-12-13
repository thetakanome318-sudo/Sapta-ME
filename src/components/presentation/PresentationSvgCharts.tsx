import React, { useState } from 'react';
import {
  AsbuiltDrawingSheet,
  MapPoint,
  MapTrack,
  SCurveProject,
} from '../../types';
import { formatDistance } from '../../utils/geoUtils';
import companyLogoPng from '../../assets/images/logo_pt_sapta_manunggal_karya.png';

export interface DonutSegment {
  label: string;
  value: number;
  color: string;
}

export const SvgDonutChart: React.FC<{
  segments: DonutSegment[];
  centerLabel: string;
  centerValue: string;
  size?: number;
  isLight?: boolean;
}> = ({ segments, centerLabel, centerValue, size = 148, isLight = true }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const total = segments.reduce((acc, s) => acc + Math.max(0, s.value), 0);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  const activeSeg = hoveredIdx !== null ? segments[hoveredIdx] : null;
  const activePct = activeSeg && total > 0 ? Math.round((activeSeg.value / total) * 100) : null;

  return (
    <div className="flex items-center gap-3.5">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke={isLight ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.1)'}
            strokeWidth="16"
          />
          {total > 0 &&
            segments.map((seg, idx) => {
              const val = Math.max(0, seg.value);
              const dash = (val / total) * circumference;
              const currentOffset = offset;
              offset += dash;
              const isHov = hoveredIdx === idx;
              return (
                <circle
                  key={`${seg.label}-${idx}`}
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={isHov ? '19' : '16'}
                  strokeDasharray={`${dash} ${circumference - dash}`}
                  strokeDashoffset={-currentOffset}
                  strokeLinecap="butt"
                  className="cursor-pointer transition-all duration-150"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2 pointer-events-none">
          <span className={`text-[9px] uppercase tracking-wider font-semibold truncate max-w-[92px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
            {activeSeg ? activeSeg.label : centerLabel}
          </span>
          <span className={`text-sm font-bold leading-tight tabular-nums ${isLight ? 'text-slate-900' : 'text-white'}`}>
            {activeSeg ? `${activeSeg.value.toLocaleString('id-ID')} (${activePct}%)` : centerValue}
          </span>
        </div>
      </div>
      <div className="flex-1 space-y-1.5 min-w-0">
        {segments.map((seg, i) => {
          const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
          const isHov = hoveredIdx === i;
          return (
            <div
              key={`${seg.label}-${i}`}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              className={`flex items-center justify-between gap-2 text-[11px] rounded px-1.5 py-0.5 cursor-pointer transition-colors ${
                isHov
                  ? isLight
                    ? 'bg-slate-100'
                    : 'bg-white/10'
                  : ''
              }`}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: seg.color }} />
                <span className={`truncate ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>{seg.label}</span>
              </div>
              <span className={`font-semibold shrink-0 tabular-nums ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                {seg.value.toLocaleString('id-ID')} <span className={`text-[10px] ${isLight ? 'text-slate-400' : 'text-slate-400'}`}>({pct}%)</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const SvgComparisonBars: React.FC<{
  items: { label: string; planned: number; actual: number; hint?: string }[];
  plannedColor?: string;
  actualColor?: string;
  plannedLabel?: string;
  actualLabel?: string;
  isLight?: boolean;
}> = ({
  items,
  plannedColor = '#2563EB',
  actualColor = '#0F766E',
  plannedLabel = 'Rencana / Kontrak',
  actualLabel = 'Realisasi',
  isLight = true,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const maxVal = Math.max(1, ...items.flatMap((i) => [i.planned, i.actual]));
  return (
    <div className="space-y-2.5">
      <div className={`flex items-center gap-4 text-[10px] ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: plannedColor }} />
          {plannedLabel}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: actualColor }} />
          {actualLabel}
        </span>
      </div>
      <div className="space-y-2">
        {items.map((item, idx) => {
          const pPct = Math.min(100, (item.planned / maxVal) * 100);
          const aPct = Math.min(100, (item.actual / maxVal) * 100);
          const isHov = hoveredIdx === idx;
          return (
            <div
              key={`${item.label}-${idx}`}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className={`space-y-1 rounded-md px-1.5 py-1 transition-colors ${
                isHov ? (isLight ? 'bg-slate-50' : 'bg-white/5') : ''
              }`}
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className={`truncate font-medium pr-2 ${isLight ? 'text-slate-800' : 'text-slate-100'}`}>
                  {item.label}
                </span>
                {item.hint && (
                  <span className={`font-semibold shrink-0 tabular-nums ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                    {item.hint}
                  </span>
                )}
              </div>
              <div className="space-y-1">
                <div className={`w-full h-2 rounded-full overflow-hidden ${isLight ? 'bg-slate-200' : 'bg-slate-800'}`}>
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${Math.max(2, pPct)}%`, backgroundColor: plannedColor }}
                  />
                </div>
                <div className={`w-full h-2 rounded-full overflow-hidden ${isLight ? 'bg-slate-200' : 'bg-slate-800'}`}>
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${item.actual > 0 ? Math.max(2, aPct) : 0}%`, backgroundColor: actualColor }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const SvgSCurveChart: React.FC<{
  project: SCurveProject;
  isLight: boolean;
  plannedColor?: string;
  actualColor?: string;
}> = ({ project, isLight, plannedColor = '#2563EB', actualColor = '#0F766E' }) => {
  const [hoveredWeek, setHoveredWeek] = useState<number | null>(null);
  const totalWeeks = Math.max(1, project.totalWeeks || 1);

  const weeklyPlan: number[] = Array(totalWeeks).fill(0);
  const weeklyActual: number[] = Array(totalWeeks).fill(0);
  project.items.forEach((it) => {
    for (let w = 0; w < totalWeeks; w++) {
      weeklyPlan[w] += Number(it.plannedWeekly?.[w] || 0);
      weeklyActual[w] += Number(it.actualWeekly?.[w] || 0);
    }
  });

  const cumPlan: number[] = [];
  const cumActual: number[] = [];
  let rp = 0;
  let ra = 0;
  for (let w = 0; w < totalWeeks; w++) {
    rp += weeklyPlan[w];
    ra += weeklyActual[w];
    cumPlan.push(Math.min(100, Number(rp.toFixed(2))));
    cumActual.push(Math.min(100, Number(ra.toFixed(2))));
  }

  const W = 540;
  const H = 195;
  const padL = 36;
  const padR = 16;
  const padT = 16;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const getX = (idx: number) =>
    totalWeeks <= 1 ? padL + plotW / 2 : padL + (idx / (totalWeeks - 1)) * plotW;
  const getY = (pct: number) => padT + plotH - (Math.max(0, Math.min(100, pct)) / 100) * plotH;

  const planPoints = cumPlan.map((v, i) => `${getX(i)},${getY(v)}`).join(' ');
  const actualSliceEnd = Math.min(totalWeeks, Math.max(1, project.currentWeek || totalWeeks));
  const actualPoints = cumActual
    .slice(0, actualSliceEnd)
    .map((v, i) => `${getX(i)},${getY(v)}`)
    .join(' ');

  const areaPlanPoints = `${padL},${padT + plotH} ${planPoints} ${getX(totalWeeks - 1)},${padT + plotH}`;

  const activeWeek = hoveredWeek !== null ? hoveredWeek : Math.max(0, actualSliceEnd - 1);
  const activePlan = cumPlan[activeWeek] ?? 0;
  const activeAct = cumActual[activeWeek] ?? 0;
  const activeDev = Number((activeAct - activePlan).toFixed(2));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-3">
          <span className={`inline-flex items-center gap-1.5 font-medium ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>
            <span className="w-3 h-0.5 rounded-full" style={{ backgroundColor: plannedColor }} />
            Rencana Kumulatif
          </span>
          <span className={`inline-flex items-center gap-1.5 font-medium ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>
            <span className="w-3 h-0.5 rounded-full" style={{ backgroundColor: actualColor }} />
            Realisasi Aktual
          </span>
        </div>
        <div className={`px-2 py-0.5 rounded border text-[10px] font-semibold tabular-nums ${isLight ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-slate-800/80 border-slate-700 text-slate-200'}`}>
          M{activeWeek + 1}: Rencana {activePlan.toFixed(1)}% · Aktual {activeAct.toFixed(1)}% · Dev{' '}
          <span className={activeDev >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
            {activeDev >= 0 ? `+${activeDev.toFixed(1)}%` : `${activeDev.toFixed(1)}%`}
          </span>
        </div>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto overflow-visible">
        {[0, 25, 50, 75, 100].map((tick) => {
          const y = getY(tick);
          return (
            <g key={tick}>
              <line
                x1={padL}
                y1={y}
                x2={W - padR}
                y2={y}
                stroke={isLight ? '#E2E8F0' : 'rgba(255,255,255,0.08)'}
                strokeDasharray="3,3"
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                fontSize="9"
                fill={isLight ? '#64748B' : '#94A3B8'}
              >
                {tick}%
              </text>
            </g>
          );
        })}

        <polygon points={areaPlanPoints} fill={plannedColor} opacity={isLight ? 0.08 : 0.14} />

        {cumPlan.length > 1 && (
          <polyline
            fill="none"
            stroke={plannedColor}
            strokeWidth="2.2"
            strokeDasharray="5,3"
            points={planPoints}
          />
        )}
        {actualSliceEnd > 1 && (
          <polyline fill="none" stroke={actualColor} strokeWidth="2.8" points={actualPoints} />
        )}

        {cumPlan.map((v, i) => {
          const x = getX(i);
          const yPlan = getY(v);
          const yAct = getY(cumActual[i]);
          const showActual = i < actualSliceEnd;
          const isHov = hoveredWeek === i;
          return (
            <g
              key={i}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredWeek(i)}
              onMouseLeave={() => setHoveredWeek(null)}
            >
              {isHov && (
                <line
                  x1={x}
                  y1={padT}
                  x2={x}
                  y2={padT + plotH}
                  stroke={isLight ? '#94A3B8' : '#64748B'}
                  strokeWidth="1"
                  strokeDasharray="2,2"
                />
              )}
              <circle
                cx={x}
                cy={yPlan}
                r={isHov ? 4.5 : 3}
                fill={isLight ? '#FFFFFF' : '#0F172A'}
                stroke={plannedColor}
                strokeWidth="2"
              />
              {showActual && (
                <circle
                  cx={x}
                  cy={yAct}
                  r={isHov ? 5 : 3.5}
                  fill={actualColor}
                  stroke={isLight ? '#FFFFFF' : '#0F172A'}
                  strokeWidth="1.5"
                />
              )}
              {(totalWeeks <= 12 || i % Math.ceil(totalWeeks / 10) === 0 || i === totalWeeks - 1) && (
                <text
                  x={x}
                  y={H - 6}
                  textAnchor="middle"
                  fontSize="9"
                  fill={isLight ? '#475569' : '#94A3B8'}
                  fontWeight={isHov ? 'bold' : 'normal'}
                >
                  M{i + 1}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};

export const SvgMapMiniPlot: React.FC<{
  points: MapPoint[];
  tracks: MapTrack[];
  isLight: boolean;
}> = ({ points, tracks, isLight }) => {
  const [hoveredPt, setHoveredPt] = useState<MapPoint | null>(null);
  const allCoords: { lat: number; lng: number }[] = [];
  points.forEach((p) => {
    if (Number.isFinite(p.lat) && Number.isFinite(p.lng)) allCoords.push({ lat: p.lat, lng: p.lng });
  });
  tracks.forEach((t) =>
    t.points.forEach((pt) => {
      if (Number.isFinite(pt.lat) && Number.isFinite(pt.lng)) allCoords.push({ lat: pt.lat, lng: pt.lng });
    })
  );

  if (allCoords.length === 0) {
    return (
      <div
        className={`h-40 rounded-xl border border-dashed flex items-center justify-center text-xs ${
          isLight ? 'border-slate-300 text-slate-500 bg-slate-50' : 'border-slate-700 text-slate-400 bg-slate-900/40'
        }`}
      >
        Belum ada koordinat GPS tersimpan di lingkup SPBJ ini
      </div>
    );
  }

  const minLat = Math.min(...allCoords.map((c) => c.lat));
  const maxLat = Math.max(...allCoords.map((c) => c.lat));
  const minLng = Math.min(...allCoords.map((c) => c.lng));
  const maxLng = Math.max(...allCoords.map((c) => c.lng));
  const latSpan = Math.max(0.0005, maxLat - minLat);
  const lngSpan = Math.max(0.0005, maxLng - minLng);

  const projectX = (lng: number) => 22 + ((lng - minLng) / lngSpan) * 256;
  const projectY = (lat: number) => 152 - ((lat - minLat) / latSpan) * 124;

  const colorMap: Record<string, string> = {
    Tiang: '#0284C7',
    Gardu: '#0F766E',
    Trafo: '#D97706',
    Kendala: '#E11D48',
    Waypoint: '#059669',
  };

  return (
    <div className="space-y-1.5">
      <svg
        viewBox="0 0 300 175"
        className={`w-full h-40 rounded-xl border ${
          isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/70 border-slate-700'
        }`}
      >
        {[40, 80, 120, 160, 200, 240, 280].map((x) => (
          <line
            key={`gx-${x}`}
            x1={x}
            y1={10}
            x2={x}
            y2={165}
            stroke={isLight ? 'rgba(15,23,42,0.06)' : 'rgba(255,255,255,0.05)'}
          />
        ))}
        {[35, 70, 105, 140].map((y) => (
          <line
            key={`gy-${y}`}
            x1={10}
            y1={y}
            x2={290}
            y2={y}
            stroke={isLight ? 'rgba(15,23,42,0.06)' : 'rgba(255,255,255,0.05)'}
          />
        ))}

        {tracks.slice(0, 12).map((tr) => {
          const pts = tr.points.map((pt) => `${projectX(pt.lng)},${projectY(pt.lat)}`).join(' ');
          return (
            <polyline
              key={tr.id}
              fill="none"
              stroke={tr.type === 'Tracklog' ? '#059669' : '#0284C7'}
              strokeWidth="2.2"
              strokeDasharray={tr.type === 'Measurement' ? '4,3' : undefined}
              points={pts}
            />
          );
        })}

        {points.slice(0, 80).map((pt) => {
          const cx = projectX(pt.lng);
          const cy = projectY(pt.lat);
          const col = colorMap[pt.category || 'Waypoint'] || '#059669';
          const isHov = hoveredPt?.id === pt.id;
          return (
            <g
              key={pt.id}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredPt(pt)}
              onMouseLeave={() => setHoveredPt(null)}
            >
              <circle cx={cx} cy={cy} r={isHov ? 7.5 : 5} fill={col} fillOpacity="0.25" />
              <circle
                cx={cx}
                cy={cy}
                r={isHov ? 4 : 2.8}
                fill={col}
                stroke="#ffffff"
                strokeWidth="0.9"
              />
            </g>
          );
        })}
      </svg>
      <div className={`flex items-center justify-between text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
        <span className="truncate">
          {hoveredPt
            ? `${hoveredPt.name} (${hoveredPt.lat.toFixed(5)}, ${hoveredPt.lng.toFixed(5)})`
            : `${points.length} titik aset · ${tracks.length} jalur (${formatDistance(
                tracks.reduce((a, b) => a + b.distanceMeters, 0)
              )})`}
        </span>
        <span className="shrink-0">Arahkan kursor ke titik</span>
      </div>
    </div>
  );
};

const WORK_STATUS_COLORS: Record<string, string> = {
  baru: '#0284C7',
  rehab: '#D97706',
  bongkar: '#DC2626',
  existing: '#0F172A',
};

export const SvgAsbuiltPreview: React.FC<{
  sheet: AsbuiltDrawingSheet;
  isLight: boolean;
}> = ({ sheet, isLight }) => {
  const cw = Math.max(400, sheet.canvasWidth || 1050);
  const ch = Math.max(300, sheet.canvasHeight || 720);

  return (
    <div className={`rounded-xl border overflow-hidden grid grid-cols-12 ${isLight ? 'bg-white border-slate-300' : 'bg-slate-900 border-slate-700'}`}>
      {/* Drawing canvas (9 cols) */}
      <div className="col-span-9 bg-white relative border-r border-slate-300">
        <svg viewBox={`0 0 ${cw} ${ch}`} className="w-full h-56 block bg-white">
          <defs>
            <pattern id="ppt-asbuilt-grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#F1F5F9" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width={cw} height={ch} fill="url(#ppt-asbuilt-grid)" />

          {/* Roads */}
          {(sheet.roads || []).map((road) => {
            if (!road.points || road.points.length < 2) return null;
            const d = road.points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
            return (
              <g key={road.id} opacity={road.opacity ?? 0.85}>
                <path
                  d={d}
                  fill="none"
                  stroke={road.color || '#CBD5E1'}
                  strokeWidth={Math.max(8, road.width || 18)}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {road.showCenterline && (
                  <path
                    d={d}
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                    strokeDasharray="10,8"
                    strokeLinecap="round"
                  />
                )}
              </g>
            );
          })}

          {/* Lines (SUTM / SUTR) */}
          {sheet.lines.map((ln) => {
            const col = WORK_STATUS_COLORS[ln.workStatus] || '#0284C7';
            return (
              <g key={ln.id}>
                <line
                  x1={ln.x1}
                  y1={ln.y1}
                  x2={ln.x2}
                  y2={ln.y2}
                  stroke={col}
                  strokeWidth={ln.kind === 'sutm' ? 3.5 : 2.5}
                  strokeDasharray={ln.kind === 'sutm' ? '14,5,3,5' : undefined}
                  strokeLinecap="round"
                />
                {ln.label && (
                  <text
                    x={(ln.x1 + ln.x2) / 2}
                    y={(ln.y1 + ln.y2) / 2 - 6}
                    fontSize="11"
                    fill="#334155"
                    textAnchor="middle"
                    fontWeight="600"
                  >
                    {ln.label}
                  </text>
                )}
              </g>
            );
          })}

          {/* Stays */}
          {sheet.stays.map((st) => {
            const rad = ((st.angleDeg || 0) * Math.PI) / 180;
            const len = st.length || 34;
            const ex = st.x + Math.cos(rad) * len;
            const ey = st.y + Math.sin(rad) * len;
            const col = WORK_STATUS_COLORS[st.workStatus] || '#0284C7';
            return (
              <line
                key={st.id}
                x1={st.x}
                y1={st.y}
                x2={ex}
                y2={ey}
                stroke={col}
                strokeWidth="2.5"
              />
            );
          })}

          {/* Nodes */}
          {sheet.nodes.map((nd) => {
            const col = WORK_STATUS_COLORS[nd.workStatus] || '#0284C7';
            const isBox =
              nd.kind === 'gardu-portal' ||
              nd.kind === 'bangunan' ||
              nd.kind === 'power-house' ||
              nd.kind.startsWith('cubicle') ||
              nd.kind === 'pmcb' ||
              nd.kind === 'recloser';
            return (
              <g key={nd.id} transform={`translate(${nd.x}, ${nd.y})`}>
                {isBox ? (
                  <rect
                    x="-9"
                    y="-9"
                    width="18"
                    height="18"
                    rx="2"
                    fill="#FFFFFF"
                    stroke={col}
                    strokeWidth="2.5"
                  />
                ) : nd.kind === 'gardu-cantol' ? (
                  <polygon points="0,-11 10,8 -10,8" fill="#FFFFFF" stroke={col} strokeWidth="2.5" />
                ) : (
                  <circle
                    r="7"
                    fill={nd.kind === 'tiang-tm' ? col : '#FFFFFF'}
                    stroke={col}
                    strokeWidth="2.5"
                  />
                )}
                {nd.code && (
                  <text
                    x="11"
                    y="-8"
                    fontSize="11"
                    fontWeight="700"
                    fill="#0F172A"
                  >
                    {nd.code}
                  </text>
                )}
              </g>
            );
          })}

          {/* North indicator */}
          <g transform={`translate(${cw - 36}, 34)`}>
            <circle r="14" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
            <text x="0" y="-16" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0F172A">
              {sheet.northLabel || 'U'}
            </text>
            <polygon points="0,-9 4,5 0,2 -4,5" fill="#1E3A5F" />
          </g>
        </svg>
      </div>

      {/* Etiket block with PT. Sapta Manunggal Karya logo (3 cols) */}
      <div className="col-span-3 bg-white text-slate-900 flex flex-col justify-between p-2 text-[9px] leading-tight">
        <div className="border-b border-slate-300 pb-1.5 text-center space-y-0.5">
          <img
            src={companyLogoPng}
            alt="PT. Sapta Manunggal Karya"
            className="h-7 w-auto mx-auto object-contain"
          />
          <p className="font-extrabold text-[9.5px] tracking-tight text-slate-900">
            {sheet.companyName || 'PT. SAPTA MANUNGGAL KARYA'}
          </p>
          <p className="text-[8px] text-slate-500">{sheet.companyAddress || 'Jl. Passo Indah Blok C1/15'}</p>
          <p className="text-[8px] font-bold text-slate-800">{sheet.companyCity || 'AMBON'}</p>
        </div>

        <div className="space-y-1 py-1 text-[8.5px]">
          <div className="border-b border-slate-200 pb-0.5">
            <span className="text-[7.5px] uppercase text-slate-400 block">Judul Gambar</span>
            <span className="font-bold text-slate-900 line-clamp-2">{sheet.drawingTitle || sheet.sheetTitle}</span>
          </div>
          <div className="border-b border-slate-200 pb-0.5">
            <span className="text-[7.5px] uppercase text-slate-400 block">Lokasi</span>
            <span className="font-semibold text-slate-800 truncate block">{sheet.locationName || '-'}</span>
          </div>
          <div className="grid grid-cols-2 gap-1 border-b border-slate-200 pb-0.5">
            <div>
              <span className="text-[7px] uppercase text-slate-400 block">Digambar</span>
              <span className="font-medium truncate block">{sheet.drawnBy || '-'}</span>
            </div>
            <div>
              <span className="text-[7px] uppercase text-slate-400 block">Tanggal</span>
              <span className="font-medium truncate block">{sheet.drawingDate || '-'}</span>
            </div>
          </div>
        </div>

        <div className="pt-0.5 space-y-0.5 text-[8px]">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#0284C7] inline-block" /> Baru
            <span className="w-2.5 h-2.5 rounded-xs bg-[#D97706] inline-block ml-1" /> Rehab
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#DC2626] inline-block" /> Bongkar
            <span className="w-2.5 h-2.5 rounded-xs bg-[#0F172A] inline-block ml-1" /> Existing
          </div>
        </div>
      </div>
    </div>
  );
};
