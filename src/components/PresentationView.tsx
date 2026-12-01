import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Presentation,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  FileText,
  TrendingUp,
  HardHat,
  Package,
  DollarSign,
  ShieldCheck,
  Award,
  Download,
  Play,
  Pause,
  CheckCircle2,
  SlidersHorizontal,
  Receipt,
  Siren,
  Car,
  MapPin,
  ArrowUp,
  ArrowDown,
  Check,
  Sun,
  Moon,
  FileDown,
  LayoutGrid,
  Monitor,
  ImagePlus,
  Trash2,
  Plus,
  RotateCcw,
  Edit3,
  Upload,
  Palette,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import {
  AttendanceRecord,
  BoqItem,
  BopItem,
  EmergencyWork,
  Equipment,
  LocationTag,
  LogisticsLaborCost,
  Mandor,
  ManpowerRecord,
  MapPoint,
  MapTrack,
  MaterialBongkarItem,
  MaterialSummaryItem,
  Project,
  SpbjContract,
  TaskAssignment,
  VehicleCompany,
  VehicleLease,
  WageAdvance,
  Worker,
} from '../types';
import logoPtSapta from '../assets/images/logo_pt_sapta_manunggal_karya_white.png';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { exportPdfCrossPlatform } from '../utils/pdfDownload';
import {
  BRANDING_COLOR_PRESETS,
  BrandingColorConfig,
  CustomSlideItem,
  DEFAULT_BRANDING_COLORS,
  exportPresentationToPptx,
  PRESENTATION_MENUS,
  PresentationDeckData,
  PresentationMenuId,
  PresentationSlideId,
  PresentationTheme,
  SlideOverride,
} from '../utils/pptExport';
import { loadCachedMapPoints, loadCachedMapTracks } from '../services/mapOfflineStorage';
import {
  subscribeMapPoints,
  subscribeMapTracks,
  subscribeWageAdvances,
} from '../services/firestoreSync';
import { formatDistance } from '../utils/geoUtils';

interface PresentationViewProps {
  spbjList: SpbjContract[];
  tasks: TaskAssignment[];
  boqItems: BoqItem[];
  mandors: Mandor[];
  mduMaterials: MaterialSummaryItem[];
  nonMduMaterials: MaterialSummaryItem[];
  bongkarMaterials: MaterialBongkarItem[];
  manpowerList?: ManpowerRecord[];
  bopItems?: BopItem[];
  logisticsLaborCosts?: LogisticsLaborCost[];
  companyVehicles?: VehicleCompany[];
  leaseVehicles?: VehicleLease[];
  emergencyWorks?: EmergencyWork[];
  equipment?: Equipment[];
  workers?: Worker[];
  attendanceLog?: AttendanceRecord[];
  locationTags?: LocationTag[];
  projects?: Project[];
}

const STORAGE_KEY = 'sm_ppt_studio_v2';

const MENU_ICON_MAP: Record<PresentationMenuId, React.ComponentType<{ className?: string }>> = {
  cover: Award,
  spbj: FileText,
  boq: DollarSign,
  mandor: HardHat,
  bop: Receipt,
  monitoring: TrendingUp,
  material: Package,
  alat_k3: ShieldCheck,
  emergency: Siren,
  kendaraan: Car,
  map_maker: MapPin,
};

const DEFAULT_SELECTED_SLIDES: PresentationSlideId[] = [
  'cover',
  'spbj',
  'boq',
  'monitoring',
  'bop',
  'material',
  'mandor',
  'map_maker',
];

const ALL_MENU_IDS: PresentationMenuId[] = PRESENTATION_MENUS.map((m) => m.id);

const formatRupiah = (val: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(val);

const formatShortRp = (val: number) => {
  if (Math.abs(val) >= 1_000_000_000) return `Rp ${(val / 1_000_000_000).toFixed(2)} M`;
  if (Math.abs(val) >= 1_000_000) return `Rp ${(val / 1_000_000).toFixed(1)} Jt`;
  return formatRupiah(val);
};

function hexToRgbTuple(hex: string, fallback: [number, number, number]): [number, number, number] {
  const raw = (hex || '').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(raw)) return fallback;
  return [
    parseInt(raw.slice(0, 2), 16),
    parseInt(raw.slice(2, 4), 16),
    parseInt(raw.slice(4, 6), 16),
  ];
}

function isHexLight(hex: string): boolean {
  const [r, g, b] = hexToRgbTuple(hex, [0, 32, 96]);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62;
}

// Normalize uploaded image (PNG/JPG/SVG/WEBP) to PNG Data URL so it renders cleanly in Live Paper, PPTX, and PDF
function fileToPngDataUrl(file: File, maxDim = 640): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('File gambar kosong.'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || 400;
        const h = img.naturalHeight || 400;
        const scale = Math.min(1, maxDim / Math.max(w, h));
        const targetW = Math.max(1, Math.round(w * scale));
        const targetH = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.clearRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

// Lightweight crisp SVG Donut Chart
const SvgDonutChart: React.FC<{
  title: string;
  segments: { label: string; value: number; color: string }[];
  isLight: boolean;
}> = ({ title, segments, isLight }) => {
  const total = segments.reduce((a, s) => a + Math.max(0, s.value), 0);
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  let cumulative = 0;

  return (
    <div
      className={`p-3.5 rounded-xl border h-full flex flex-col justify-between ${
        isLight ? 'bg-white border-slate-200' : 'bg-slate-900/90 border-slate-800'
      }`}
    >
      <h4 className={`text-xs font-semibold mb-2 ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
        {title}
      </h4>
      <div className="flex items-center gap-4 flex-1">
        <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
          <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
            <circle
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              stroke={isLight ? '#e2e8f0' : '#1e293b'}
              strokeWidth="16"
            />
            {total > 0 &&
              segments.map((seg) => {
                const val = Math.max(0, seg.value);
                if (val === 0) return null;
                const frac = val / total;
                const dash = frac * circumference;
                const offset = -cumulative * circumference;
                cumulative += frac;
                return (
                  <circle
                    key={seg.label}
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="16"
                    strokeDasharray={`${dash} ${circumference}`}
                    strokeDashoffset={offset}
                  />
                );
              })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
            <span className={`text-xs font-bold font-mono tabular-nums ${isLight ? 'text-slate-900' : 'text-white'}`}>
              {total > 10000 ? formatShortRp(total) : total}
            </span>
            <span className={`text-[9px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Total</span>
          </div>
        </div>

        <div className="flex-1 min-w-0 space-y-1.5">
          {segments.map((seg) => {
            const pct = total > 0 ? ((Math.max(0, seg.value) / total) * 100).toFixed(1) : '0.0';
            return (
              <div key={seg.label} className="flex items-center justify-between gap-2 text-[11px]">
                <span className={`flex items-center gap-1.5 truncate ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: seg.color }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{seg.label}</span>
                </span>
                <span className={`font-mono tabular-nums shrink-0 font-semibold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                  {pct}%
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

// Lightweight crisp SVG Comparison Bar Chart
const SvgComparisonBars: React.FC<{
  title: string;
  items: {
    label: string;
    primary: number;
    secondary?: number;
    colorPrimary: string;
    colorSecondary?: string;
    formatValue?: (v: number) => string;
  }[];
  legendPrimary?: string;
  legendSecondary?: string;
  isLight: boolean;
}> = ({ title, items, legendPrimary, legendSecondary, isLight }) => {
  const maxVal = Math.max(1, ...items.flatMap((it) => [it.primary, it.secondary ?? 0]));

  return (
    <div
      className={`p-3.5 rounded-xl border h-full flex flex-col justify-between ${
        isLight ? 'bg-white border-slate-200' : 'bg-slate-900/90 border-slate-800'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <h4 className={`text-xs font-semibold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
          {title}
        </h4>
        {(legendPrimary || legendSecondary) && (
          <div className="flex items-center gap-3 text-[10px]">
            {legendPrimary && (
              <span className={`flex items-center gap-1 ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                <span className="w-2 h-2 rounded-xs" style={{ backgroundColor: items[0]?.colorPrimary || '#38bdf8' }} />
                {legendPrimary}
              </span>
            )}
            {legendSecondary && (
              <span className={`flex items-center gap-1 ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                <span className="w-2 h-2 rounded-xs" style={{ backgroundColor: items[0]?.colorSecondary || '#10b981' }} />
                {legendSecondary}
              </span>
            )}
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <p className={`text-xs py-6 text-center ${isLight ? 'text-slate-400' : 'text-slate-500'}`}>
          Belum ada data untuk divisualisasikan.
        </p>
      ) : (
        <div className="space-y-2 flex-1 flex flex-col justify-center">
          {items.map((it) => {
            const w1 = Math.max(2, (it.primary / maxVal) * 100);
            const w2 =
              it.secondary !== undefined
                ? Math.max(it.secondary > 0 ? 2 : 0, (it.secondary / maxVal) * 100)
                : null;
            const fmt = it.formatValue || ((v: number) => String(v));
            return (
              <div key={it.label} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className={`truncate font-medium ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>
                    {it.label}
                  </span>
                  <span className={`font-mono tabular-nums shrink-0 ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                    {fmt(it.primary)}
                    {it.secondary !== undefined ? ` / ${fmt(it.secondary)}` : ''}
                  </span>
                </div>
                <div className={`w-full rounded-sm overflow-hidden space-y-0.5 ${isLight ? 'bg-slate-100' : 'bg-slate-800/80'}`}>
                  <div
                    className="h-2 rounded-sm transition-all"
                    style={{ width: `${w1}%`, backgroundColor: it.colorPrimary }}
                  />
                  {w2 !== null && (
                    <div
                      className="h-2 rounded-sm transition-all"
                      style={{ width: `${w2}%`, backgroundColor: it.colorSecondary || '#10b981' }}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

// Coordinate SVG Plotter Mini-Map for Map Maker slide
const SvgMapMiniPlot: React.FC<{
  points: MapPoint[];
  tracks: MapTrack[];
  isLight: boolean;
}> = ({ points, tracks, isLight }) => {
  const allCoords = [
    ...points.map((p) => ({ lat: p.lat, lng: p.lng })),
    ...tracks.flatMap((t) => t.points.map((pt) => ({ lat: pt.lat, lng: pt.lng }))),
  ];

  if (allCoords.length === 0) {
    return (
      <div
        className={`p-4 rounded-xl border h-full flex flex-col items-center justify-center text-center ${
          isLight ? 'bg-white border-slate-200 text-slate-500' : 'bg-slate-900/90 border-slate-800 text-slate-400'
        }`}
      >
        <MapPin className="w-7 h-7 mb-1.5 opacity-50" />
        <p className="text-xs font-medium">Belum ada koordinat Map Maker pada cakupan SPBJ ini.</p>
      </div>
    );
  }

  const lats = allCoords.map((c) => c.lat);
  const lngs = allCoords.map((c) => c.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const latSpan = Math.max(0.002, maxLat - minLat);
  const lngSpan = Math.max(0.002, maxLng - minLng);

  const project = (lat: number, lng: number) => {
    const x = 28 + ((lng - minLng) / lngSpan) * 264;
    const y = 148 - ((lat - minLat) / latSpan) * 120;
    return { x, y };
  };

  const catColor = (cat?: MapPoint['category']) => {
    switch (cat) {
      case 'Tiang':
        return '#38bdf8';
      case 'Gardu':
        return '#a78bfa';
      case 'Trafo':
        return '#fb923c';
      case 'Kendala':
        return '#f43f5e';
      default:
        return '#fbbf24';
    }
  };

  return (
    <div
      className={`p-3.5 rounded-xl border h-full flex flex-col justify-between ${
        isLight ? 'bg-white border-slate-200' : 'bg-slate-900/90 border-slate-800'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <h4 className={`text-xs font-semibold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
          Plot Koordinat GPS Lapangan
        </h4>
        <span className={`text-[10px] font-mono tabular-nums ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
          {points.length} titik · {tracks.length} jalur
        </span>
      </div>

      <svg
        viewBox="0 0 320 176"
        className={`w-full flex-1 rounded-lg border ${
          isLight ? 'bg-slate-900 border-slate-300' : 'bg-slate-950 border-slate-800'
        }`}
      >
        <defs>
          <pattern id="miniPlotGridV2" width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#1e293b" strokeWidth="0.7" />
          </pattern>
        </defs>
        <rect width="320" height="176" fill="url(#miniPlotGridV2)" />

        {tracks.map((tr) => {
          if (tr.points.length < 2) return null;
          const ptsAttr = tr.points
            .map((pt) => {
              const p = project(pt.lat, pt.lng);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <polyline
              key={tr.id}
              points={ptsAttr}
              fill="none"
              stroke={tr.type === 'Tracklog' ? '#10b981' : '#38bdf8'}
              strokeWidth="2.5"
              strokeDasharray={tr.type === 'Measurement' ? '4 3' : undefined}
            />
          );
        })}

        {points.map((pt) => {
          const p = project(pt.lat, pt.lng);
          const col = catColor(pt.category);
          return (
            <g key={pt.id}>
              <circle cx={p.x} cy={p.y} r="4.5" fill={col} stroke="#0f172a" strokeWidth="1.5" />
              <text
                x={p.x}
                y={p.y - 7}
                textAnchor="middle"
                fill="#e2e8f0"
                fontSize="7.5"
                fontFamily="monospace"
              >
                {pt.name.slice(0, 14)}
              </text>
            </g>
          );
        })}
      </svg>

      <div className={`flex flex-wrap items-center gap-3 mt-2 text-[10px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-sky-400" />Tiang</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-violet-400" />Gardu</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-orange-400" />Trafo</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-rose-500" />Kendala</span>
        <span className="flex items-center gap-1"><span className="w-3 h-0.5 bg-emerald-400" />Tracklog</span>
      </div>
    </div>
  );
};

interface PersistedStudioState {
  selectedSlides?: PresentationSlideId[];
  theme?: PresentationTheme;
  brandName?: string;
  footerNote?: string;
  logoDataUrl?: string;
  deckTitle?: string;
  deckSubtitle?: string;
  brandingColors?: BrandingColorConfig;
  brandingReady?: boolean;
  slideOverrides?: Record<string, SlideOverride>;
  customSlides?: CustomSlideItem[];
}

function loadStudioState(): PersistedStudioState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as PersistedStudioState;
  } catch {
    return {};
  }
}

export const PresentationView: React.FC<PresentationViewProps> = ({
  spbjList,
  tasks,
  boqItems,
  mandors,
  mduMaterials,
  nonMduMaterials,
  bongkarMaterials,
  manpowerList = [],
  bopItems = [],
  logisticsLaborCosts = [],
  companyVehicles = [],
  leaseVehicles = [],
  emergencyWorks = [],
  equipment = [],
  workers = [],
  attendanceLog = [],
  locationTags = [],
}) => {
  const saved = useMemo(() => loadStudioState(), []);

  const [selectedSpbjId, setSelectedSpbjId] = useState<string>('all');
  const [selectedSlides, setSelectedSlides] = useState<PresentationSlideId[]>(
    saved.selectedSlides && saved.selectedSlides.length > 0
      ? saved.selectedSlides
      : DEFAULT_SELECTED_SLIDES
  );
  const [theme, setTheme] = useState<PresentationTheme>(saved.theme || 'dark');
  const [brandingColors, setBrandingColors] = useState<BrandingColorConfig>(
    saved.brandingColors || DEFAULT_BRANDING_COLORS
  );
  const [brandingReady, setBrandingReady] = useState<boolean>(Boolean(saved.brandingReady));
  const [viewMode, setViewMode] = useState<'setup' | 'studio' | 'all-papers'>(
    saved.brandingReady ? 'studio' : 'setup'
  );
  const [drawerTab, setDrawerTab] = useState<'none' | 'menus' | 'branding'>('none');

  // Branding & Custom Content State
  const [brandName, setBrandName] = useState<string>(
    saved.brandName || 'PT SAPTA MANUNGGAL KARYA · DIVISI ME'
  );
  const [footerNote, setFooterNote] = useState<string>(
    saved.footerNote || 'Laporan Monitoring Proyek Kelistrikan · Divisi ME'
  );
  const [logoDataUrl, setLogoDataUrl] = useState<string | undefined>(saved.logoDataUrl);
  const [customTitle, setCustomTitle] = useState<string>(
    saved.deckTitle || 'PRESENTASI PROGRES PEKERJAAN KELISTRIKAN LAPANGAN'
  );
  const [customSubtitle, setCustomSubtitle] = useState<string>(
    saved.deckSubtitle ||
      'Laporan status pembangunan & pemasangan jaringan distribusi Lisdes UP3 PLN serta infrastruktur ME'
  );
  const [slideOverrides, setSlideOverrides] = useState<Record<string, SlideOverride>>(
    saved.slideOverrides || {}
  );
  const [customSlides, setCustomSlides] = useState<CustomSlideItem[]>(saved.customSlides || []);

  const [currentSlide, setCurrentSlide] = useState<number>(0);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isAutoPlay, setIsAutoPlay] = useState<boolean>(false);
  const [isExportingPpt, setIsExportingPpt] = useState<boolean>(false);
  const [showSlideEditor, setShowSlideEditor] = useState<boolean>(true);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const slideImageInputRef = useRef<HTMLInputElement | null>(null);

  // Persist Studio Configuration
  useEffect(() => {
    try {
      const payload: PersistedStudioState = {
        selectedSlides,
        theme,
        brandName,
        footerNote,
        logoDataUrl,
        deckTitle: customTitle,
        deckSubtitle: customSubtitle,
        brandingColors,
        brandingReady,
        slideOverrides,
        customSlides,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    selectedSlides,
    theme,
    brandName,
    footerNote,
    logoDataUrl,
    customTitle,
    customSubtitle,
    brandingColors,
    brandingReady,
    slideOverrides,
    customSlides,
  ]);

  // Real-time Map Maker & Panjar Mandor data
  const [mapPoints, setMapPoints] = useState<MapPoint[]>(() => loadCachedMapPoints());
  const [mapTracks, setMapTracks] = useState<MapTrack[]>(() => loadCachedMapTracks());
  const [wageAdvances, setWageAdvances] = useState<WageAdvance[]>([]);

  useEffect(() => {
    const unsubPts = subscribeMapPoints((pts) => {
      if (pts && pts.length > 0) setMapPoints(pts);
    });
    const unsubTrk = subscribeMapTracks((trks) => {
      if (trks && trks.length > 0) setMapTracks(trks);
    });
    const unsubWage = subscribeWageAdvances((wages) => {
      if (wages) setWageAdvances(wages);
    });
    return () => {
      unsubPts();
      unsubTrk();
      unsubWage();
    };
  }, []);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  // Scope datasets by selected SPBJ
  const scopedData: PresentationDeckData = useMemo(() => {
    const activeSpbj = spbjList.find((s) => s.id === selectedSpbjId);
    const isAll = selectedSpbjId === 'all' || !activeSpbj;
    const matchSpbj = (id?: string) => isAll || id === selectedSpbjId;
    const matchProject = (name?: string) =>
      isAll ||
      !name ||
      (activeSpbj &&
        (name.toLowerCase().includes(activeSpbj.projectName.toLowerCase().slice(0, 14)) ||
          name.toLowerCase().includes(activeSpbj.up3Name.toLowerCase())));

    const filteredSpbj = isAll ? spbjList : [activeSpbj];
    const filteredBoq = boqItems.filter((b) => matchSpbj(b.spbjId));
    const filteredManpower = manpowerList.filter((m) => matchSpbj(m.spbjId));
    const filteredMandors = isAll
      ? mandors
      : mandors.filter(
          (m) => matchProject(m.projectName) || filteredManpower.some((mp) => mp.mandorId === m.id)
        );
    const filteredBop = bopItems.filter((b) => matchSpbj(b.spbjId));
    const filteredCosts = logisticsLaborCosts.filter((c) => matchSpbj(c.spbjId));
    const filteredWages = wageAdvances.filter((w) => matchSpbj(w.spbjId));
    const filteredLease = leaseVehicles.filter((l) => matchSpbj(l.spbjId));
    const filteredCompanyVhc = companyVehicles.filter((v) => !v.spbjId || matchSpbj(v.spbjId));
    const filteredTasks = isAll ? tasks : tasks.filter((t) => matchProject(t.projectName));
    const filteredMdu = mduMaterials.filter((m) => matchSpbj(m.spbjId));
    const filteredNonMdu = nonMduMaterials.filter((m) => matchSpbj(m.spbjId));
    const filteredBongkar = bongkarMaterials.filter((b) => matchSpbj(b.spbjId));
    const filteredEmergency = emergencyWorks.filter((e) => !e.spbjId || matchSpbj(e.spbjId));
    const filteredMapPoints = mapPoints.filter((p) => matchSpbj(p.spbjId));
    const filteredMapTracks = mapTracks.filter((t) => matchSpbj(t.spbjId));
    const filteredTags = locationTags.filter((t) => matchSpbj(t.spbjId));

    return {
      scopeLabel: isAll
        ? `Semua SPBJ (${spbjList.length} Kontrak)`
        : `${activeSpbj.spbjNumber} — ${activeSpbj.up3Name}`,
      deckTitle: customTitle.trim() || 'PRESENTASI PROGRES PEKERJAAN KELISTRIKAN',
      deckSubtitle:
        customSubtitle.trim() || 'Laporan Status Pelaksanaan Pekerjaan ME & Distribusi PLN',
      brandName: brandName.trim() || 'PT SAPTA MANUNGGAL KARYA · DIVISI ME',
      logoDataUrl,
      footerNote: footerNote.trim() || undefined,
      brandingColors,
      slideOverrides,
      customSlides,
      spbjList: filteredSpbj,
      boqItems: filteredBoq,
      mandors: filteredMandors,
      manpowerList: filteredManpower,
      bopItems: filteredBop,
      logisticsLaborCosts: filteredCosts,
      wageAdvances: filteredWages,
      leaseVehicles: filteredLease,
      companyVehicles: filteredCompanyVhc,
      tasks: filteredTasks,
      mduMaterials: filteredMdu,
      nonMduMaterials: filteredNonMdu,
      bongkarMaterials: filteredBongkar,
      equipment,
      workers,
      attendanceLog,
      emergencyWorks: filteredEmergency,
      mapPoints: filteredMapPoints,
      mapTracks: filteredMapTracks,
      locationTags: filteredTags,
    };
  }, [
    selectedSpbjId,
    spbjList,
    boqItems,
    mandors,
    manpowerList,
    bopItems,
    logisticsLaborCosts,
    wageAdvances,
    leaseVehicles,
    companyVehicles,
    tasks,
    mduMaterials,
    nonMduMaterials,
    bongkarMaterials,
    equipment,
    workers,
    attendanceLog,
    emergencyWorks,
    mapPoints,
    mapTracks,
    locationTags,
    customTitle,
    customSubtitle,
    brandName,
    logoDataUrl,
    footerNote,
    brandingColors,
    slideOverrides,
    customSlides,
  ]);

  const menuCountMap: Record<PresentationMenuId, number> = {
    cover: scopedData.spbjList.length,
    spbj: scopedData.spbjList.length,
    boq: scopedData.boqItems.length,
    mandor: scopedData.mandors.length + scopedData.manpowerList.length,
    bop:
      scopedData.bopItems.length +
      scopedData.logisticsLaborCosts.length +
      scopedData.wageAdvances.length,
    monitoring: scopedData.tasks.length,
    material:
      scopedData.mduMaterials.length +
      scopedData.nonMduMaterials.length +
      scopedData.bongkarMaterials.length,
    alat_k3: scopedData.equipment.length + scopedData.workers.length,
    emergency: scopedData.emergencyWorks.length,
    kendaraan: scopedData.companyVehicles.length + scopedData.leaseVehicles.length,
    map_maker:
      scopedData.mapPoints.length + scopedData.mapTracks.length + scopedData.locationTags.length,
  };

  const getSlideMeta = (id: PresentationSlideId) => {
    const custom = customSlides.find((c) => c.id === id);
    const ov = slideOverrides[id] || {};
    if (custom) {
      return {
        label: custom.label || custom.title,
        defaultTitle: custom.title,
        defaultSubtitle: custom.subtitle,
        title: ov.title !== undefined ? ov.title : custom.title,
        subtitle: ov.subtitle !== undefined ? ov.subtitle : custom.subtitle,
        bodyNotes: ov.bodyNotes !== undefined ? ov.bodyNotes : custom.bodyNotes,
        hideDataVisuals: Boolean(ov.hideDataVisuals),
        imageDataUrl: ov.imageDataUrl || custom.imageDataUrl,
        isCustom: true,
        icon: FileText,
      };
    }
    const base = PRESENTATION_MENUS.find((m) => m.id === id) || PRESENTATION_MENUS[0];
    const defaultTitle = id === 'cover' ? customTitle : base.slideTitle;
    const defaultSubtitle = id === 'cover' ? customSubtitle : base.subtitle;
    return {
      label: base.label,
      defaultTitle,
      defaultSubtitle,
      title: ov.title !== undefined ? ov.title : defaultTitle,
      subtitle: ov.subtitle !== undefined ? ov.subtitle : defaultSubtitle,
      bodyNotes: ov.bodyNotes || '',
      hideDataVisuals: Boolean(ov.hideDataVisuals),
      imageDataUrl: ov.imageDataUrl,
      isCustom: false,
      icon: MENU_ICON_MAP[base.id] || Award,
    };
  };

  const toggleMenuSelection = (id: PresentationSlideId) => {
    setSelectedSlides((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev;
        return prev.filter((m) => m !== id);
      }
      return [...prev, id];
    });
  };

  const moveSlideOrder = (id: PresentationSlideId, dir: -1 | 1) => {
    setSelectedSlides((prev) => {
      const idx = prev.indexOf(id);
      if (idx < 0) return prev;
      const targetIdx = idx + dir;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, item);
      setCurrentSlide(targetIdx);
      return copy;
    });
  };

  const handleAddCustomSlide = () => {
    const newId: `custom_${string}` = `custom_${Date.now()}`;
    const num = customSlides.length + 1;
    const item: CustomSlideItem = {
      id: newId,
      label: `Slide Kustom ${num}`,
      title: `Pokok Pembahasan Tambahan #${num}`,
      subtitle: 'Catatan Lapangan & Rencana Tindak Lanjut',
      bodyNotes:
        'Poin pembahasan utama rapat proyek\nKendala teknis lapangan & solusi yang disepakati\nTarget penyelesaian & jadwal serah terima pekerjaan',
    };
    setCustomSlides((prev) => [...prev, item]);
    setSelectedSlides((prev) => {
      const next = [...prev, newId];
      setCurrentSlide(next.length - 1);
      return next;
    });
    setShowSlideEditor(true);
    setViewMode('studio');
    showToast(`Slide kustom "${item.label}" ditambahkan ke Live Paper PPT.`);
  };

  const handleDeleteCustomSlide = (id: `custom_${string}`) => {
    setCustomSlides((prev) => prev.filter((c) => c.id !== id));
    setSelectedSlides((prev) => {
      const filtered = prev.filter((s) => s !== id);
      return filtered.length > 0 ? filtered : ['cover'];
    });
    setSlideOverrides((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const applyPreset = (preset: 'all' | 'executive' | 'progress' | 'material' | 'finance' | 'field') => {
    const customIds = customSlides.map((c) => c.id);
    if (preset === 'all') {
      setSelectedSlides([...ALL_MENU_IDS, ...customIds]);
    } else if (preset === 'executive') {
      setSelectedSlides(['cover', 'spbj', 'boq', 'monitoring', 'map_maker']);
      showToast('Template Aktif: Ringkasan Eksekutif (Executive Summary)');
    } else if (preset === 'progress') {
      setSelectedSlides(['cover', 'monitoring', 'mandor', 'emergency', 'alat_k3']);
      showToast('Template Aktif: Laporan Progres Pekerjaan (Progress Update)');
    } else if (preset === 'material') {
      setSelectedSlides(['cover', 'boq', 'material', 'alat_k3']);
      showToast('Template Aktif: Laporan Material & Logistik (Material Report)');
    } else if (preset === 'finance') {
      setSelectedSlides(['cover', 'spbj', 'boq', 'bop', 'kendaraan']);
      showToast('Template Aktif: Ringkasan Keuangan & Kontrak (Financial Summary)');
    } else {
      setSelectedSlides([
        'cover',
        'monitoring',
        'mandor',
        'material',
        'alat_k3',
        'emergency',
        'map_maker',
      ]);
      showToast('Template Aktif: Lapangan & Peta GIS');
    }
    setCurrentSlide(0);
  };

  useEffect(() => {
    if (currentSlide >= selectedSlides.length) {
      setCurrentSlide(Math.max(0, selectedSlides.length - 1));
    }
  }, [selectedSlides.length, currentSlide]);

  const activeSlideId = selectedSlides[currentSlide] || selectedSlides[0] || 'cover';
  const activeMeta = getSlideMeta(activeSlideId);

  const updateSlideOverride = (id: PresentationSlideId, patch: Partial<SlideOverride>) => {
    if (id === 'cover') {
      if (patch.title !== undefined) setCustomTitle(patch.title);
      if (patch.subtitle !== undefined) setCustomSubtitle(patch.subtitle);
    }
    setSlideOverrides((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || {}), ...patch },
    }));
  };

  const resetSingleSlideOverride = (id: PresentationSlideId) => {
    setSlideOverrides((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    if (id === 'cover') {
      setCustomTitle('PRESENTASI PROGRES PEKERJAAN KELISTRIKAN LAPANGAN');
      setCustomSubtitle(
        'Laporan status pembangunan & pemasangan jaringan distribusi Lisdes UP3 PLN serta infrastruktur ME'
      );
    }
    showToast('Judul & isi slide dikembalikan ke bawaan.');
  };

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const pngUrl = await fileToPngDataUrl(file, 420);
      setLogoDataUrl(pngUrl);
      showToast('Logo presentasi berhasil diperbarui & tampil di semua slide.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat file logo.');
    } finally {
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  const handleUploadSlideImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const pngUrl = await fileToPngDataUrl(file, 1080);
      updateSlideOverride(activeSlideId, { imageDataUrl: pngUrl });
      showToast('Foto / gambar berhasil ditambahkan ke slide aktif.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat foto slide.');
    } finally {
      if (slideImageInputRef.current) slideImageInputRef.current.value = '';
    }
  };

  // Derived Calculations for Slides
  const totalTasks = scopedData.tasks.length;
  const completedTasks = scopedData.tasks.filter((t) => t.status === 'Selesai').length;
  const taskProgressPct = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;

  const totalContractVal = scopedData.boqItems.reduce((acc, i) => acc + i.totalPrice, 0);
  const totalRealizedVal = scopedData.boqItems.reduce((acc, i) => acc + i.realizedPrice, 0);
  const boqProgressPct = totalContractVal > 0 ? (totalRealizedVal / totalContractVal) * 100 : 0;

  const isLight = theme === 'light';
  const brandPrimary = brandingColors.primaryColor;
  const brandAccent = brandingColors.accentColor;
  const brandSecondary = brandingColors.secondaryColor;
  const brandHeaderText = isHexLight(brandPrimary) ? '#0F172A' : '#FFFFFF';
  const tableHeaderStyle: React.CSSProperties = {
    backgroundColor: brandPrimary,
    color: brandHeaderText,
  };

  const applyColorPreset = (presetId: (typeof BRANDING_COLOR_PRESETS)[number]['id']) => {
    const preset = BRANDING_COLOR_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setBrandingColors({
      schemeId: preset.id,
      primaryColor: preset.primaryColor,
      accentColor: preset.accentColor,
      secondaryColor: preset.secondaryColor,
    });
  };

  // Renders the body of ANY slide ID (used for main stage AND Live Paper Grid!)
  const renderSlideBody = (slideId: PresentationSlideId) => {
    const meta = getSlideMeta(slideId);
    const cardBg = isLight
      ? 'bg-white border-slate-200'
      : 'bg-slate-900/90 border-slate-800';
    const subCardBg = isLight
      ? 'bg-slate-100/80 border-slate-200'
      : 'bg-slate-900/60 border-slate-800';
    const textMain = isLight ? 'text-slate-900' : 'text-white';
    const textMuted = isLight ? 'text-slate-500' : 'text-slate-400';

    const renderNarrativeBox = (notes: string, imgUrl?: string, fullHeight = false) => {
      const lines = notes
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);

      if (fullHeight) {
        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch flex-1">
            <div
              className={`${imgUrl ? 'lg:col-span-7' : 'lg:col-span-12'} p-5 rounded-xl border ${cardBg}`}
            >
              {lines.length === 0 ? (
                <p className={`text-sm ${textMuted}`}>
                  Ketik isi atau poin pembahasan pada panel Edit Isi Slide di bawah.
                </p>
              ) : (
                <ul className={`space-y-2.5 text-sm leading-relaxed ${textMain}`}>
                  {lines.map((line, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-2 shrink-0" />
                      <span>{line.replace(/^[-•*]\s*/, '')}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {imgUrl && (
              <div className={`lg:col-span-5 p-3 rounded-xl border flex items-center justify-center ${cardBg}`}>
                <img
                  src={imgUrl}
                  alt={meta.title}
                  className="max-h-72 w-full object-contain rounded-lg"
                />
              </div>
            )}
          </div>
        );
      }

      if (lines.length === 0 && !imgUrl) return null;
      return (
        <div className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${subCardBg}`}>
          <div className="min-w-0 flex-1">
            <span className="font-semibold text-amber-500 mr-2">
              {lines.length > 0 ? 'Catatan:' : 'Lampiran Foto:'}
            </span>
            <span className={textMain}>
              {lines.length > 0 ? lines.join('  ·  ') : 'Foto lapangan tersemat pada slide ini.'}
            </span>
          </div>
          {imgUrl && (
            <img
              src={imgUrl}
              alt={meta.title}
              className="h-14 w-24 object-contain rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 shrink-0"
            />
          )}
        </div>
      );
    };

    if (meta.isCustom || meta.hideDataVisuals) {
      return renderNarrativeBox(meta.bodyNotes, meta.imageDataUrl, true);
    }

    if (slideId === 'cover') {
      const hasNotes = Boolean(meta.bodyNotes.trim());
      return (
        <div className="space-y-4">
          <div className="text-center space-y-2 py-1">
            <div className="flex items-center justify-center gap-2.5">
              {logoDataUrl && (
                <img
                  src={logoDataUrl}
                  alt="Logo"
                  className="h-9 w-auto object-contain rounded"
                />
              )}
              <p
                className="text-xs font-mono font-semibold tracking-wider"
                style={{ color: brandAccent }}
              >
                {brandName} · {scopedData.scopeLabel}
              </p>
            </div>
            <div
              className="w-20 h-1 mx-auto rounded-full"
              style={{ backgroundColor: brandAccent }}
            />
            <h1 className={`text-2xl sm:text-3xl font-extrabold tracking-tight text-balance max-w-4xl mx-auto ${textMain}`}>
              {meta.title}
            </h1>
            <p className={`text-xs sm:text-sm max-w-2xl mx-auto ${textMuted}`}>{meta.subtitle}</p>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className={`p-4 rounded-xl border space-y-1 ${cardBg}`}>
              <span className="text-[11px] font-semibold text-amber-500 block">Kontrak SPBJ</span>
              <p className={`text-xl sm:text-2xl font-bold font-mono tabular-nums ${textMain}`}>
                {scopedData.spbjList.length} SPBJ
              </p>
              <p className={`text-[11px] ${textMuted}`}>
                {scopedData.spbjList.filter((s) => s.status === 'Aktif').length} Aktif ·{' '}
                {scopedData.spbjList.filter((s) => s.status !== 'Aktif').length} Perhatian
              </p>
            </div>

            <div className={`p-4 rounded-xl border space-y-1 ${cardBg}`}>
              <span className="text-[11px] font-semibold text-emerald-500 block">Progres Pekerjaan</span>
              <p className="text-xl sm:text-2xl font-bold text-emerald-500 font-mono tabular-nums">
                {taskProgressPct.toFixed(1)}%
              </p>
              <p className={`text-[11px] ${textMuted}`}>
                {completedTasks} dari {totalTasks} Tugas Selesai
              </p>
            </div>

            <div className={`p-4 rounded-xl border space-y-1 ${cardBg}`}>
              <span className="text-[11px] font-semibold text-sky-500 block">Total Nilai BOQ</span>
              <p className={`text-lg sm:text-2xl font-bold font-mono tabular-nums truncate ${textMain}`}>
                {formatShortRp(totalContractVal)}
              </p>
              <p className={`text-[11px] font-mono tabular-nums ${textMuted}`}>
                Realisasi: {formatShortRp(totalRealizedVal)}
              </p>
            </div>

            <div className={`p-4 rounded-xl border space-y-1 ${cardBg}`}>
              <span className="text-[11px] font-semibold text-indigo-400 block">Peta GPS &amp; Tim</span>
              <p className={`text-xl sm:text-2xl font-bold font-mono tabular-nums ${textMain}`}>
                {scopedData.mapPoints.length} Titik
              </p>
              <p className={`text-[11px] ${textMuted}`}>
                {scopedData.mandors.length} Mandor · {scopedData.manpowerList.length} Man Power
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
            <div className={`${meta.imageDataUrl ? 'lg:col-span-8' : 'lg:col-span-12'} p-3.5 rounded-xl border ${subCardBg}`}>
              <p className={`text-[11px] font-semibold mb-1.5 ${textMuted}`}>
                {hasNotes
                  ? 'Ringkasan & Poin Presentasi:'
                  : `Daftar Menu dalam Deck Presentasi (${selectedSlides.length} Slide):`}
              </p>
              {hasNotes ? (
                <p className={`text-xs whitespace-pre-line leading-relaxed ${textMain}`}>{meta.bodyNotes}</p>
              ) : (
                <div className={`flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs ${textMain}`}>
                  {selectedSlides.map((mId, i) => (
                    <React.Fragment key={mId}>
                      {i > 0 && <span className={textMuted} aria-hidden="true">·</span>}
                      <span className="font-medium">
                        {i + 1}. {getSlideMeta(mId).label}
                      </span>
                    </React.Fragment>
                  ))}
                </div>
              )}
            </div>
            {meta.imageDataUrl && (
              <div className={`lg:col-span-4 p-2 rounded-xl border flex items-center justify-center ${cardBg}`}>
                <img
                  src={meta.imageDataUrl}
                  alt="Cover"
                  className="max-h-28 w-full object-contain rounded-lg"
                />
              </div>
            )}
          </div>
        </div>
      );
    }

    if (slideId === 'spbj') {
      const aktif = scopedData.spbjList.filter((s) => s.status === 'Aktif').length;
      const warn = scopedData.spbjList.filter((s) => s.status === 'Mendekati Expired').length;
      const exp = scopedData.spbjList.filter((s) => s.status === 'Expired / Addendum').length;
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
            <div className="lg:col-span-5">
              <SvgDonutChart
                title="Distribusi Status Kontrak SPBJ"
                isLight={isLight}
                segments={[
                  { label: 'Aktif', value: aktif, color: '#10b981' },
                  { label: 'Mendekati Expired', value: warn, color: '#f59e0b' },
                  { label: 'Expired / Addendum', value: exp, color: '#f43f5e' },
                ]}
              />
            </div>
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {scopedData.spbjList.slice(0, 6).map((spbj) => (
                <div key={spbj.id} className={`p-3 rounded-xl border space-y-1.5 ${cardBg}`}>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono font-bold text-amber-500 truncate">{spbj.spbjNumber}</span>
                    <span
                      className={`font-semibold shrink-0 ${
                        spbj.status === 'Aktif'
                          ? 'text-emerald-500'
                          : spbj.status === 'Mendekati Expired'
                            ? 'text-amber-500'
                            : 'text-rose-500'
                      }`}
                    >
                      {spbj.status}
                    </span>
                  </div>
                  <h4 className={`text-xs font-semibold leading-snug line-clamp-2 ${textMain}`}>
                    {spbj.projectName}
                  </h4>
                  <div className={`flex justify-between items-center text-[10px] pt-1.5 border-t font-mono tabular-nums ${isLight ? 'border-slate-200 text-slate-600' : 'border-slate-800 text-slate-300'}`}>
                    <span>{spbj.contractValue}</span>
                    <span className="text-amber-500 font-sans">{spbj.up3Name}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
          {renderNarrativeBox(meta.bodyNotes, meta.imageDataUrl)}
        </div>
      );
    }

    if (slideId === 'boq') {
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className={`p-3.5 rounded-xl border ${cardBg}`}>
              <span className={`text-[11px] font-medium block ${textMuted}`}>Total Anggaran BOQ</span>
              <p className={`text-lg font-bold font-mono tabular-nums mt-0.5 ${textMain}`}>
                {formatRupiah(totalContractVal)}
              </p>
            </div>
            <div className={`p-3.5 rounded-xl border ${cardBg}`}>
              <span className={`text-[11px] font-medium block ${textMuted}`}>Realisasi Biaya</span>
              <p className="text-lg font-bold text-emerald-500 font-mono tabular-nums mt-0.5">
                {formatRupiah(totalRealizedVal)}
              </p>
            </div>
            <div className={`p-3.5 rounded-xl border ${cardBg}`}>
              <span className={`text-[11px] font-medium block ${textMuted}`}>Sisa Kontrak</span>
              <p className="text-lg font-bold text-amber-500 font-mono tabular-nums mt-0.5">
                {formatRupiah(Math.max(0, totalContractVal - totalRealizedVal))}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
            <div className="lg:col-span-5">
              <SvgComparisonBars
                title="Kontrak vs Realisasi per Item BOQ"
                legendPrimary="Kontrak"
                legendSecondary="Realisasi"
                isLight={isLight}
                items={scopedData.boqItems.slice(0, 5).map((b) => ({
                  label: b.materialOrWork,
                  primary: b.totalPrice,
                  secondary: b.realizedPrice,
                  colorPrimary: '#0284c7',
                  colorSecondary: '#10b981',
                  formatValue: formatShortRp,
                }))}
              />
            </div>

            <div className={`lg:col-span-7 rounded-xl border overflow-hidden ${cardBg}`}>
              <table className="w-full text-left text-[11px]">
                <thead style={tableHeaderStyle}>
                  <tr>
                    <th className="p-2">Kode</th>
                    <th className="p-2">Uraian Pekerjaan</th>
                    <th className="p-2 text-right">Vol</th>
                    <th className="p-2 text-right">Realisasi</th>
                    <th className="p-2 text-right">Kontrak</th>
                  </tr>
                </thead>
                <tbody className={`divide-y font-mono tabular-nums ${isLight ? 'divide-slate-200 text-slate-700' : 'divide-slate-800 text-slate-200'}`}>
                  {scopedData.boqItems.slice(0, 5).map((item) => (
                    <tr key={item.id}>
                      <td className="p-2 text-amber-500 font-bold">{item.itemCode}</td>
                      <td className={`p-2 font-sans font-medium ${textMain}`}>{item.materialOrWork}</td>
                      <td className="p-2 text-right">{item.contractVolume} {item.unit}</td>
                      <td className="p-2 text-right text-emerald-500">{item.realizedVolume} {item.unit}</td>
                      <td className="p-2 text-right font-bold">{formatShortRp(item.totalPrice)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          {renderNarrativeBox(meta.bodyNotes, meta.imageDataUrl)}
        </div>
      );
    }

    if (slideId === 'mandor') {
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
            <div className="lg:col-span-5">
              <SvgComparisonBars
                title="Alokasi Teknisi per Mandor"
                isLight={isLight}
                items={scopedData.mandors.slice(0, 6).map((m) => ({
                  label: `${m.name} (${m.subcontractorTeam})`,
                  primary: m.workerCount,
                  colorPrimary: '#f59e0b',
                  formatValue: (v) => `${v} org`,
                }))}
              />
            </div>
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {scopedData.mandors.slice(0, 6).map((m) => (
                <div key={m.id} className={`p-3 rounded-xl border space-y-1 ${cardBg}`}>
                  <div className="flex items-center justify-between gap-2">
                    <h4 className={`font-bold text-xs truncate ${textMain}`}>{m.name}</h4>
                    <span className="text-[10px] font-semibold text-emerald-500 shrink-0">{m.status}</span>
                  </div>
                  <p className="text-[11px] text-amber-500 font-mono truncate">{m.subcontractorTeam}</p>
                  <div className={`text-[11px] pt-1 border-t space-y-0.5 ${isLight ? 'border-slate-200 text-slate-600' : 'border-slate-800 text-slate-300'}`}>
                    <p className="truncate">Lokasi: <strong className={textMain}>{m.workLocation}</strong></p>
                    <p className="font-mono tabular-nums">Teknisi: <strong className="text-amber-500">{m.workerCount} Personel</strong></p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          {renderNarrativeBox(meta.bodyNotes, meta.imageDataUrl)}
        </div>
      );
    }

    if (slideId === 'bop') {
      const bopSum = scopedData.bopItems.reduce((a, b) => a + b.amount, 0);
      const angkutanSum = scopedData.logisticsLaborCosts.filter((c) => c.type === 'Angkutan').reduce((a, c) => a + c.amount, 0);
      const buruhSum = scopedData.logisticsLaborCosts.filter((c) => c.type === 'Buruh').reduce((a, c) => a + c.amount, 0);
      const panjarSum = scopedData.wageAdvances.reduce((a, w) => a + w.amount, 0);
      const sewaSum = scopedData.leaseVehicles.reduce((a, l) => a + l.monthlyRate, 0);
      const grand = bopSum + angkutanSum + buruhSum + panjarSum + sewaSum;

      const rows = [
        { label: 'BOP Operasional & Site', count: scopedData.bopItems.length, amt: bopSum, color: '#f59e0b' },
        { label: 'Angkutan Material', count: scopedData.logisticsLaborCosts.filter((c) => c.type === 'Angkutan').length, amt: angkutanSum, color: '#0284c7' },
        { label: 'Upah Buruh Lapangan', count: scopedData.logisticsLaborCosts.filter((c) => c.type === 'Buruh').length, amt: buruhSum, color: '#10b981' },
        { label: 'Panjar Mandor', count: scopedData.wageAdvances.length, amt: panjarSum, color: '#818cf8' },
        { label: 'Sewa Mobil / Bulan', count: scopedData.leaseVehicles.length, amt: sewaSum, color: '#f43f5e' },
      ];

      return (
        <div className="space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
            <div className="lg:col-span-5">
              <SvgDonutChart
                title="Proporsi Biaya Operasional & Logistik"
                isLight={isLight}
                segments={rows.map((r) => ({ label: r.label, value: r.amt, color: r.color }))}
              />
            </div>
            <div className={`lg:col-span-7 rounded-xl border overflow-hidden ${cardBg}`}>
              <table className="w-full text-left text-xs">
                <thead style={tableHeaderStyle}>
                  <tr>
                    <th className="p-2.5">Pos Pengeluaran</th>
                    <th className="p-2.5 text-right">Item</th>
                    <th className="p-2.5 text-right">Nominal</th>
                    <th className="p-2.5 text-right">Porsi</th>
                  </tr>
                </thead>
                <tbody className={`divide-y font-mono tabular-nums ${isLight ? 'divide-slate-200 text-slate-700' : 'divide-slate-800 text-slate-200'}`}>
                  {rows.map((r) => (
                    <tr key={r.label}>
                      <td className={`p-2.5 font-sans font-semibold ${textMain}`}>{r.label}</td>
                      <td className="p-2.5 text-right">{r.count}</td>
                      <td className="p-2.5 text-right font-bold text-amber-500">{formatRupiah(r.amt)}</td>
                      <td className="p-2.5 text-right text-emerald-500">
                        {grand > 0 ? `${((r.amt / grand) * 100).toFixed(1)}%` : '0.0%'}
                      </td>
                    </tr>
                  ))}
                  <tr className={isLight ? 'bg-slate-100 font-bold' : 'bg-slate-950 font-bold'}>
                    <td className={`p-2.5 font-sans ${textMain}`}>Total Konsolidasi</td>
                    <td className="p-2.5 text-right">-</td>
                    <td className={`p-2.5 text-right ${textMain}`}>{formatRupiah(grand)}</td>
                    <td className="p-2.5 text-right">100%</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          {renderNarrativeBox(meta.bodyNotes, meta.imageDataUrl)}
        </div>
      );
    }

    if (slideId === 'monitoring') {
      const inProg = scopedData.tasks.filter((t) => t.status === 'Dalam Proses').length;
      const waitK3 = scopedData.tasks.filter((t) => t.status === 'Menunggu Inspeksi K3').length;
      const notStart = scopedData.tasks.filter((t) => t.status === 'Belum Mulai').length;

      return (
        <div className="space-y-3">
          <div className={`p-3.5 rounded-xl border space-y-2 ${cardBg}`}>
            <div className="flex items-center justify-between">
              <h3 className={`text-xs font-bold flex items-center gap-2 ${textMain}`}>
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                <span>Capaian Progres Fisik Lapangan</span>
              </h3>
              <span className="text-lg font-bold text-emerald-500 font-mono tabular-nums">
                {taskProgressPct.toFixed(1)}%
              </span>
            </div>
            <div className={`w-full h-2.5 rounded-full overflow-hidden ${isLight ? 'bg-slate-200' : 'bg-slate-800'}`}>
              <div
                className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                style={{ width: `${taskProgressPct}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
            <div className="lg:col-span-5">
              <SvgComparisonBars
                title="Distribusi Status Tugas"
                isLight={isLight}
                items={[
                  { label: 'Selesai 100%', primary: completedTasks, colorPrimary: '#10b981' },
                  { label: 'Dalam Proses', primary: inProg, colorPrimary: '#0284c7' },
                  { label: 'Menunggu Inspeksi K3', primary: waitK3, colorPrimary: '#f59e0b' },
                  { label: 'Belum Mulai', primary: notStart, colorPrimary: '#64748b' },
                ]}
              />
            </div>
            <div className={`lg:col-span-7 rounded-xl border overflow-hidden ${cardBg}`}>
              <table className="w-full text-left text-[11px]">
                <thead style={tableHeaderStyle}>
                  <tr>
                    <th className="p-2">Tugas Pekerjaan</th>
                    <th className="p-2">Tegangan</th>
                    <th className="p-2">Status</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isLight ? 'divide-slate-200 text-slate-700' : 'divide-slate-800 text-slate-200'}`}>
                  {scopedData.tasks.slice(0, 5).map((t) => (
                    <tr key={t.id}>
                      <td className={`p-2 font-medium ${textMain}`}>{t.taskTitle}</td>
                      <td className="p-2 font-mono">{t.voltageLevel}</td>
                      <td className="p-2 font-semibold text-emerald-500">{t.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          {renderNarrativeBox(meta.bodyNotes, meta.imageDataUrl)}
        </div>
      );
    }

    if (slideId === 'material') {
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
            <div className="lg:col-span-5">
              <SvgComparisonBars
                title="Perbandingan Kategori Material"
                isLight={isLight}
                items={[
                  { label: 'Material MDU', primary: scopedData.mduMaterials.length, colorPrimary: '#f59e0b', formatValue: (v) => `${v} jenis` },
                  { label: 'Material NON-MDU', primary: scopedData.nonMduMaterials.length, colorPrimary: '#0284c7', formatValue: (v) => `${v} jenis` },
                  { label: 'Material Bongkaran', primary: scopedData.bongkarMaterials.length, colorPrimary: '#f43f5e', formatValue: (v) => `${v} jenis` },
                ]}
              />
            </div>
            <div className={`lg:col-span-7 rounded-xl border overflow-hidden ${cardBg}`}>
              <table className="w-full text-left text-[11px]">
                <thead style={tableHeaderStyle}>
                  <tr>
                    <th className="p-2">Tipe</th>
                    <th className="p-2">Nama Material</th>
                    <th className="p-2 text-right">Volume</th>
                    <th className="p-2">Keterangan</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isLight ? 'divide-slate-200 text-slate-700' : 'divide-slate-800 text-slate-200'}`}>
                  {scopedData.mduMaterials.slice(0, 3).map((m) => (
                    <tr key={m.id}>
                      <td className="p-2 font-mono font-bold text-amber-500">MDU</td>
                      <td className={`p-2 font-medium ${textMain}`}>{m.material}</td>
                      <td className="p-2 text-right font-mono tabular-nums">{m.quantity} {m.unit}</td>
                      <td className="p-2">{m.category}</td>
                    </tr>
                  ))}
                  {scopedData.nonMduMaterials.slice(0, 2).map((m) => (
                    <tr key={m.id}>
                      <td className="p-2 font-mono font-bold text-sky-500">NON-MDU</td>
                      <td className={`p-2 font-medium ${textMain}`}>{m.material}</td>
                      <td className="p-2 text-right font-mono tabular-nums">{m.quantity} {m.unit}</td>
                      <td className="p-2">{m.category}</td>
                    </tr>
                  ))}
                  {scopedData.bongkarMaterials.slice(0, 2).map((b) => (
                    <tr key={b.id}>
                      <td className="p-2 font-mono font-bold text-rose-500">BONGKAR</td>
                      <td className={`p-2 font-medium ${textMain}`}>{b.materialName}</td>
                      <td className="p-2 text-right font-mono tabular-nums">{b.volumeBongkar} {b.unit}</td>
                      <td className="p-2">{b.warehouseLocation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          {renderNarrativeBox(meta.bodyNotes, meta.imageDataUrl)}
        </div>
      );
    }

    if (slideId === 'alat_k3') {
      const ready = scopedData.equipment.filter((e) => e.status === 'Siap Pakai' || e.status === 'Sedang Digunakan').length;
      const ppeOk = scopedData.workers.filter((w) => w.ppeVerified).length;
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className={`p-3.5 rounded-xl border ${cardBg}`}>
              <span className={`text-[11px] font-medium block ${textMuted}`}>Alat Kerja Siap Pakai</span>
              <p className={`text-lg font-bold font-mono tabular-nums mt-0.5 ${textMain}`}>
                {ready} / {scopedData.equipment.length} Unit
              </p>
            </div>
            <div className={`p-3.5 rounded-xl border ${cardBg}`}>
              <span className={`text-[11px] font-medium block ${textMuted}`}>Teknisi Verifikasi APD</span>
              <p className="text-lg font-bold text-emerald-500 font-mono tabular-nums mt-0.5">
                {ppeOk} / {scopedData.workers.length} Orang
              </p>
            </div>
            <div className={`p-3.5 rounded-xl border ${cardBg}`}>
              <span className={`text-[11px] font-medium block ${textMuted}`}>Log Presensi K3</span>
              <p className="text-lg font-bold text-amber-500 font-mono tabular-nums mt-0.5">
                {scopedData.attendanceLog.length} Presensi
              </p>
            </div>
          </div>

          <div className={`rounded-xl border overflow-hidden ${cardBg}`}>
            <table className="w-full text-left text-[11px]">
              <thead style={tableHeaderStyle}>
                <tr>
                  <th className="p-2">Kode</th>
                  <th className="p-2">Alat Kerja &amp; Ukur</th>
                  <th className="p-2">Kalibrasi Berikutnya</th>
                  <th className="p-2">Status</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isLight ? 'divide-slate-200 text-slate-700' : 'divide-slate-800 text-slate-200'}`}>
                {scopedData.equipment.slice(0, 5).map((eq) => (
                  <tr key={eq.id}>
                    <td className="p-2 font-mono font-bold text-amber-500">{eq.code}</td>
                    <td className={`p-2 font-medium ${textMain}`}>{eq.name}</td>
                    <td className="p-2 font-mono tabular-nums">{eq.nextCalibration}</td>
                    <td className="p-2 font-semibold text-emerald-500">{eq.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {renderNarrativeBox(meta.bodyNotes, meta.imageDataUrl)}
        </div>
      );
    }

    if (slideId === 'emergency') {
      const emgCount = scopedData.emergencyWorks.filter((e) => e.workType === 'Emergency' || !e.workType).length;
      const rehapCount = scopedData.emergencyWorks.filter((e) => e.workType === 'Rehap').length;
      const treeCount = scopedData.emergencyWorks.filter((e) => e.workType === 'Pohon Tumbang').length;
      const otherCount = scopedData.emergencyWorks.filter((e) => e.workType === 'Lain-lain').length;

      return (
        <div className="space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
            <div className="lg:col-span-5">
              <SvgComparisonBars
                title="Kategori Pekerjaan Emergency & Gangguan"
                isLight={isLight}
                items={[
                  { label: 'Emergency / Blackout', primary: emgCount, colorPrimary: '#f43f5e' },
                  { label: 'Rehap Jaringan', primary: rehapCount, colorPrimary: '#f59e0b' },
                  { label: 'Pohon Tumbang', primary: treeCount, colorPrimary: '#10b981' },
                  { label: 'Pekerjaan Lain-lain', primary: otherCount, colorPrimary: '#0284c7' },
                ]}
              />
            </div>
            <div className={`lg:col-span-7 rounded-xl border overflow-hidden ${cardBg}`}>
              <table className="w-full text-left text-[11px]">
                <thead style={tableHeaderStyle}>
                  <tr>
                    <th className="p-2">Tiket</th>
                    <th className="p-2">Lokasi &amp; Gangguan</th>
                    <th className="p-2">Jenis</th>
                    <th className="p-2">Status</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isLight ? 'divide-slate-200 text-slate-700' : 'divide-slate-800 text-slate-200'}`}>
                  {scopedData.emergencyWorks.slice(0, 5).map((em) => (
                    <tr key={em.id}>
                      <td className="p-2 font-mono font-bold text-amber-500">{em.ticketNumber}</td>
                      <td className={`p-2 font-medium ${textMain}`}>{em.locationName}</td>
                      <td className="p-2">{em.workType || 'Emergency'}</td>
                      <td className="p-2 font-semibold text-emerald-500">{em.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          {renderNarrativeBox(meta.bodyNotes, meta.imageDataUrl)}
        </div>
      );
    }

    if (slideId === 'kendaraan') {
      const leaseMonthly = scopedData.leaseVehicles.reduce((a, l) => a + l.monthlyRate, 0);
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className={`p-3.5 rounded-xl border ${cardBg}`}>
              <span className={`text-[11px] font-medium block ${textMuted}`}>Kendaraan Perusahaan</span>
              <p className={`text-lg font-bold font-mono tabular-nums mt-0.5 ${textMain}`}>
                {scopedData.companyVehicles.length} Unit
              </p>
            </div>
            <div className={`p-3.5 rounded-xl border ${cardBg}`}>
              <span className={`text-[11px] font-medium block ${textMuted}`}>Armada Sewa Mobil</span>
              <p className="text-lg font-bold text-amber-500 font-mono tabular-nums mt-0.5">
                {scopedData.leaseVehicles.length} Unit
              </p>
            </div>
            <div className={`p-3.5 rounded-xl border ${cardBg}`}>
              <span className={`text-[11px] font-medium block ${textMuted}`}>Biaya Sewa / Bulan</span>
              <p className="text-lg font-bold text-emerald-500 font-mono tabular-nums mt-0.5">
                {formatRupiah(leaseMonthly)}
              </p>
            </div>
          </div>

          <div className={`rounded-xl border overflow-hidden ${cardBg}`}>
            <table className="w-full text-left text-[11px]">
              <thead style={tableHeaderStyle}>
                <tr>
                  <th className="p-2">Kepemilikan</th>
                  <th className="p-2">Unit &amp; Plat Nomor</th>
                  <th className="p-2">Driver / Vendor</th>
                  <th className="p-2">Status</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isLight ? 'divide-slate-200 text-slate-700' : 'divide-slate-800 text-slate-200'}`}>
                {scopedData.companyVehicles.slice(0, 3).map((v) => (
                  <tr key={v.id}>
                    <td className="p-2 font-semibold text-sky-500">Perusahaan</td>
                    <td className={`p-2 font-medium ${textMain}`}>{v.vehicleName} ({v.plateNumber})</td>
                    <td className="p-2">{v.driverName}</td>
                    <td className="p-2 font-semibold text-emerald-500">{v.status}</td>
                  </tr>
                ))}
                {scopedData.leaseVehicles.slice(0, 3).map((l) => (
                  <tr key={l.id}>
                    <td className="p-2 font-semibold text-amber-500">Sewa</td>
                    <td className={`p-2 font-medium ${textMain}`}>{l.vehicleType} ({l.plateNumber})</td>
                    <td className="p-2">{l.vendorName}</td>
                    <td className="p-2 font-semibold text-emerald-500">{l.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {renderNarrativeBox(meta.bodyNotes, meta.imageDataUrl)}
        </div>
      );
    }

    // map_maker
    const totalDist = scopedData.mapTracks.reduce((a, t) => a + (t.distanceMeters || 0), 0);
    const tiangCnt = scopedData.mapPoints.filter((p) => p.category === 'Tiang').length;
    const garduCnt = scopedData.mapPoints.filter((p) => p.category === 'Gardu').length;
    const trafoCnt = scopedData.mapPoints.filter((p) => p.category === 'Trafo').length;
    const kendalaCnt = scopedData.mapPoints.filter((p) => p.category === 'Kendala').length;
    const wpCnt = scopedData.mapPoints.filter((p) => !p.category || p.category === 'Waypoint').length;

    return (
      <div className="space-y-3">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
          <div className="lg:col-span-6">
            <SvgMapMiniPlot
              points={scopedData.mapPoints}
              tracks={scopedData.mapTracks}
              isLight={isLight}
            />
          </div>
          <div className="lg:col-span-6 flex flex-col gap-3">
            <div className="grid grid-cols-3 gap-2">
              <div className={`p-3 rounded-xl border ${cardBg}`}>
                <span className={`text-[10px] font-medium block ${textMuted}`}>Titik GPS</span>
                <p className={`text-base font-bold font-mono tabular-nums ${textMain}`}>{scopedData.mapPoints.length}</p>
              </div>
              <div className={`p-3 rounded-xl border ${cardBg}`}>
                <span className={`text-[10px] font-medium block ${textMuted}`}>Panjang Jalur</span>
                <p className="text-base font-bold text-emerald-500 font-mono tabular-nums">
                  {formatDistance(totalDist)}
                </p>
              </div>
              <div className={`p-3 rounded-xl border ${cardBg}`}>
                <span className={`text-[10px] font-medium block ${textMuted}`}>Tag Lokasi</span>
                <p className="text-base font-bold text-sky-500 font-mono tabular-nums">
                  {scopedData.locationTags.length}
                </p>
              </div>
            </div>

            <SvgComparisonBars
              title="Kategori Titik Peta Lapangan"
              isLight={isLight}
              items={[
                { label: 'Tiang', primary: tiangCnt, colorPrimary: '#38bdf8' },
                { label: 'Gardu', primary: garduCnt, colorPrimary: '#a78bfa' },
                { label: 'Trafo', primary: trafoCnt, colorPrimary: '#fb923c' },
                { label: 'Kendala', primary: kendalaCnt, colorPrimary: '#f43f5e' },
                { label: 'Waypoint Umum', primary: wpCnt, colorPrimary: '#fbbf24' },
              ]}
            />
          </div>
        </div>
        {renderNarrativeBox(meta.bodyNotes, meta.imageDataUrl)}
      </div>
    );
  };

  // Renders a full 16:9 "Live Paper" sheet for any slideId (with header + logo + body + footer)
  const renderLivePaperSheet = (slideId: PresentationSlideId, slideIdx: number, compact = false) => {
    const meta = getSlideMeta(slideId);
    const SlideIcon = meta.icon;

    return (
      <div
        className={`rounded-2xl border shadow-xl relative overflow-hidden flex flex-col justify-between transition-colors ${
          compact ? 'p-4 min-h-[380px]' : 'p-5 sm:p-7 min-h-[470px]'
        } ${
          isLight
            ? 'bg-slate-50 border-slate-300 text-slate-900'
            : 'bg-slate-950 border-slate-800 text-white'
        }`}
      >
        {/* Subtle Watermark Logo Background (Seperti di Menu Login) */}
        <div className="absolute inset-0 z-0 flex items-center justify-center pointer-events-none select-none overflow-hidden">
          <img
            src={logoPtSapta}
            alt=""
            className="w-[72%] max-w-[620px] object-contain opacity-[0.06] filter grayscale"
            aria-hidden="true"
          />
        </div>

        {/* Subtle Blueprint Grid */}
        <div className="absolute inset-0 opacity-[0.05] pointer-events-none z-0">
          <svg className="w-full h-full" width="100%" height="100%">
            <defs>
              <pattern id={`grid-${slideId}`} width="40" height="40" patternUnits="userSpaceOnUse">
                <path
                  d="M 40 0 L 0 0 0 40"
                  fill="none"
                  stroke={isLight ? '#002060' : '#38bdf8'}
                  strokeWidth="0.6"
                />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill={`url(#grid-${slideId})`} />
          </svg>
        </div>

        {/* Slide Paper Top Header (Logo + Judul + Brand) */}
        <div
          className="relative z-10 -mx-5 sm:-mx-7 -mt-5 sm:-mt-7 px-5 sm:px-7 py-3.5 mb-4 flex items-center justify-between gap-3 border-b-2"
          style={{
            backgroundColor: brandPrimary,
            color: brandHeaderText,
            borderBottomColor: brandAccent,
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            {logoDataUrl ? (
              <div className="w-10 h-10 rounded-xl bg-white/95 border border-white/20 p-1 flex items-center justify-center shrink-0">
                <img src={logoDataUrl} alt="Logo" className="max-w-full max-h-full object-contain" />
              </div>
            ) : (
              <div
                className="w-10 h-10 rounded-xl border border-white/20 flex items-center justify-center shrink-0 bg-black/20"
                style={{ color: brandAccent }}
              >
                <SlideIcon className="w-5 h-5" />
              </div>
            )}

            <div className="min-w-0">
              <p
                className="text-[11px] font-mono font-semibold truncate"
                style={{ color: isHexLight(brandPrimary) ? '#334155' : brandAccent }}
              >
                Slide {slideIdx + 1} dari {selectedSlides.length} · {meta.subtitle}
              </p>
              <h3 className="text-base sm:text-lg font-extrabold truncate">
                {meta.title}
              </h3>
            </div>
          </div>

          <div className="hidden sm:block text-right text-[10px] font-mono shrink-0 opacity-90">
            <p className="font-semibold truncate max-w-[200px]">{brandName}</p>
            <p className="truncate max-w-[200px]">{scopedData.scopeLabel}</p>
          </div>
        </div>

        {/* Slide Body */}
        <div className="relative z-10 flex-1 flex flex-col justify-center">
          {renderSlideBody(slideId)}
        </div>

        {/* Slide Paper Footer */}
        <div
          className={`relative z-10 pt-3 mt-4 border-t flex items-center justify-between gap-2 text-[10px] ${
            isLight ? 'border-slate-200 text-slate-500' : 'border-slate-800 text-slate-400'
          }`}
        >
          <span className="truncate">{footerNote}</span>
          <span
            className="font-mono font-bold shrink-0 tabular-nums"
            style={{ color: brandAccent }}
          >
            Slide {slideIdx + 1} / {selectedSlides.length}
          </span>
        </div>
      </div>
    );
  };

  // AutoPlay Timer
  useEffect(() => {
    if (!isAutoPlay || selectedSlides.length <= 1) return;
    const interval = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % selectedSlides.length);
    }, 5500);
    return () => clearInterval(interval);
  }, [isAutoPlay, selectedSlides.length]);

  // Keyboard Navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowRight') {
        setCurrentSlide((prev) => (prev + 1) % selectedSlides.length);
      } else if (e.key === 'ArrowLeft') {
        setCurrentSlide((prev) => (prev - 1 + selectedSlides.length) % selectedSlides.length);
      } else if (e.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedSlides.length, isFullscreen]);

  const handleExportPptx = async () => {
    if (isExportingPpt) return;
    setIsExportingPpt(true);
    try {
      const fileName = await exportPresentationToPptx(scopedData, selectedSlides, theme);
      showToast(`File PowerPoint "${fileName}" (${selectedSlides.length} slide) berhasil diunduh.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membuat file PowerPoint (.pptx).');
    } finally {
      setIsExportingPpt(false);
    }
  };

  const exportPresentationPdf = async () => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const primaryRgb = hexToRgbTuple(brandPrimary, [0, 32, 96]);
    const accentRgb = hexToRgbTuple(brandAccent, [245, 158, 11]);
    const headerTxtRgb: [number, number, number] = isHexLight(brandPrimary) ? [15, 23, 42] : [255, 255, 255];

    selectedSlides.forEach((sId, idx) => {
      const meta = getSlideMeta(sId);
      if (idx > 0) doc.addPage();

      doc.setFillColor(...primaryRgb);
      doc.rect(0, 0, doc.internal.pageSize.getWidth(), 14, 'F');
      doc.setFillColor(...accentRgb);
      doc.rect(0, 14, doc.internal.pageSize.getWidth(), 1.2, 'F');

      // Watermark logo di PDF (tengah halaman dengan opacity lembut)
      try {
        doc.addImage(logoPtSapta, 'PNG', 46, 52, 205, 102, undefined, 'FAST');
      } catch {
        // Ignore watermark error if asset missing
      }

      if (logoDataUrl) {
        try {
          doc.addImage(logoDataUrl, 'PNG', 6, 2, 10, 10);
        } catch {
          // Ignore image error
        }
      }

      doc.setTextColor(...headerTxtRgb);
      doc.setFontSize(10.5);
      doc.setFont('helvetica', 'bold');
      doc.text(
        `${brandName} — ${scopedData.scopeLabel} (SLIDE ${idx + 1}/${selectedSlides.length})`,
        logoDataUrl ? 19 : 14,
        9.2
      );

      doc.setTextColor(...primaryRgb);
      doc.setFontSize(15);
      doc.text(meta.title, 14, 24);
      doc.setTextColor(100, 116, 139);
      doc.setFontSize(9.5);
      doc.setFont('helvetica', 'normal');
      doc.text(meta.subtitle, 14, 29.5);

      let startY = 35;
      if (meta.bodyNotes.trim()) {
        doc.setTextColor(30, 41, 59);
        doc.setFontSize(9.5);
        const splitNotes = doc.splitTextToSize(meta.bodyNotes.trim(), 265);
        doc.text(splitNotes, 14, startY);
        startY += splitNotes.length * 4.5 + 4;
      }

      if (meta.isCustom || meta.hideDataVisuals) {
        if (meta.imageDataUrl) {
          try {
            doc.addImage(meta.imageDataUrl, 'PNG', 14, startY, 95, 65);
          } catch {
            // Ignore image error
          }
        }
        return;
      }

      let head: string[] = [];
      let body: (string | number)[][] = [];

      if (sId === 'cover') {
        head = ['Indikator Utama', 'Capaian', 'Keterangan'];
        body = [
          ['Kontrak SPBJ', `${scopedData.spbjList.length} Kontrak`, scopedData.scopeLabel],
          ['Progres Pekerjaan', `${taskProgressPct.toFixed(1)}%`, `${completedTasks} dari ${totalTasks} Tugas Selesai`],
          ['Nilai Kontrak BOQ', formatRupiah(totalContractVal), `Realisasi: ${formatRupiah(totalRealizedVal)}`],
          ['Mandor & Man Power', `${scopedData.mandors.length} Mandor`, `${scopedData.manpowerList.length} Man Power`],
          ['Pemetaan Map Maker', `${scopedData.mapPoints.length} Titik`, `${scopedData.mapTracks.length} Jalur`],
        ];
      } else if (sId === 'spbj') {
        head = ['No. SPBJ', 'Nama Pekerjaan', 'UP3 PLN', 'Nilai Kontrak', 'Status'];
        body = scopedData.spbjList.map((s) => [s.spbjNumber, s.projectName, s.up3Name, s.contractValue, s.status]);
      } else if (sId === 'boq') {
        head = ['Kode', 'Uraian Pekerjaan', 'Vol Kontrak', 'Vol Realisasi', 'Nilai Kontrak', 'Realisasi'];
        body = scopedData.boqItems.map((b) => [
          b.itemCode,
          b.materialOrWork,
          `${b.contractVolume} ${b.unit}`,
          `${b.realizedVolume} ${b.unit}`,
          formatRupiah(b.totalPrice),
          formatRupiah(b.realizedPrice),
        ]);
      } else if (sId === 'mandor') {
        head = ['Mandor', 'Tim Subkontraktor', 'Lokasi Kerja', 'Teknisi', 'Status'];
        body = scopedData.mandors.map((m) => [m.name, m.subcontractorTeam, m.workLocation, m.workerCount, m.status]);
      } else if (sId === 'bop') {
        head = ['Pos Biaya', 'Jumlah Item', 'Total Nominal'];
        body = [
          ['BOP Operasional', scopedData.bopItems.length, formatRupiah(scopedData.bopItems.reduce((a, b) => a + b.amount, 0))],
          ['Angkutan Material', scopedData.logisticsLaborCosts.filter((c) => c.type === 'Angkutan').length, formatRupiah(scopedData.logisticsLaborCosts.filter((c) => c.type === 'Angkutan').reduce((a, c) => a + c.amount, 0))],
          ['Buruh Lapangan', scopedData.logisticsLaborCosts.filter((c) => c.type === 'Buruh').length, formatRupiah(scopedData.logisticsLaborCosts.filter((c) => c.type === 'Buruh').reduce((a, c) => a + c.amount, 0))],
          ['Panjar Mandor', scopedData.wageAdvances.length, formatRupiah(scopedData.wageAdvances.reduce((a, w) => a + w.amount, 0))],
          ['Sewa Mobil / Bulan', scopedData.leaseVehicles.length, formatRupiah(scopedData.leaseVehicles.reduce((a, l) => a + l.monthlyRate, 0))],
        ];
      } else if (sId === 'monitoring') {
        head = ['Uraian Tugas', 'Tegangan', 'Status JSA', 'Status Pekerjaan'];
        body = scopedData.tasks.map((t) => [t.taskTitle, t.voltageLevel, t.jsaStatus, t.status]);
      } else if (sId === 'material') {
        head = ['Tipe', 'Nama Material', 'Volume', 'Kategori / Gudang'];
        body = [
          ...scopedData.mduMaterials.map((m) => ['MDU', m.material, `${m.quantity} ${m.unit}`, m.category]),
          ...scopedData.nonMduMaterials.map((m) => ['NON-MDU', m.material, `${m.quantity} ${m.unit}`, m.category]),
          ...scopedData.bongkarMaterials.map((b) => ['BONGKAR', b.materialName, `${b.volumeBongkar} ${b.unit}`, b.warehouseLocation]),
        ];
      } else if (sId === 'alat_k3') {
        head = ['Kode', 'Alat Kerja', 'Kalibrasi Berikutnya', 'Status'];
        body = scopedData.equipment.map((eq) => [eq.code, eq.name, eq.nextCalibration, eq.status]);
      } else if (sId === 'emergency') {
        head = ['Tiket', 'Lokasi', 'Jenis', 'Severity', 'Status'];
        body = scopedData.emergencyWorks.map((e) => [e.ticketNumber, e.locationName, e.workType, e.severity, e.status]);
      } else if (sId === 'kendaraan') {
        head = ['Kepemilikan', 'Unit & Plat', 'Driver / Vendor', 'Status'];
        body = [
          ...scopedData.companyVehicles.map((v) => ['Perusahaan', `${v.vehicleName} (${v.plateNumber})`, v.driverName, v.status]),
          ...scopedData.leaseVehicles.map((l) => ['Sewa', `${l.vehicleType} (${l.plateNumber})`, l.vendorName, l.status]),
        ];
      } else if (sId === 'map_maker') {
        head = ['Tipe / Kategori', 'Nama Titik / Jalur', 'Koordinat / Panjang'];
        body = [
          ...scopedData.mapPoints.map((pt) => [pt.category || 'Waypoint', pt.name, `${pt.lat.toFixed(6)}, ${pt.lng.toFixed(6)}`]),
          ...scopedData.mapTracks.map((tr) => [tr.type, tr.name, formatDistance(tr.distanceMeters)]),
        ];
      }

      if (body.length > 0) {
        autoTable(doc, {
          startY,
          head: [head],
          body,
          styles: { fontSize: 8.5, cellPadding: 2.5 },
          headStyles: { fillColor: primaryRgb, textColor: headerTxtRgb },
        });
      }

      if (meta.imageDataUrl && sId !== 'cover') {
        const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || startY + 20;
        if (finalY < 165) {
          try {
            doc.addImage(meta.imageDataUrl, 'PNG', 14, finalY + 5, 55, 34);
          } catch {
            // Ignore image error
          }
        }
      }
    });

    await exportPdfCrossPlatform(doc, `Presentasi_Eksekutif_SMK_${new Date().toISOString().slice(0, 10)}.pdf`);
    showToast(`PDF Presentasi (${selectedSlides.length} slide) berhasil diunduh.`);
  };

  return (
    <div
      className={`space-y-4 pb-12 transition-all ${
        isFullscreen ? 'fixed inset-0 z-50 bg-slate-950 p-5 overflow-y-auto' : ''
      }`}
    >
      {/* Hidden File Inputs for Logo & Slide Photo */}
      <input
        ref={logoInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        className="hidden"
        onChange={handleUploadLogo}
      />
      <input
        ref={slideImageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleUploadSlideImage}
      />

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-950 text-emerald-200 border border-emerald-500/50 shadow-2xl text-xs font-semibold">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Top Action & Studio Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Presentation className="w-6 h-6 text-amber-500 shrink-0" />
            <span>Live Paper PPT &amp; Studio Presentasi</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Lihat seluruh kertas slide secara langsung, edit judul, logo, serta isi slide, lalu unduh sebagai file `.pptx` atau `.pdf`.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* SPBJ Filter */}
          <select
            aria-label="Pilih cakupan SPBJ untuk presentasi"
            value={selectedSpbjId}
            onChange={(e) => {
              setSelectedSpbjId(e.target.value);
              setCurrentSlide(0);
            }}
            className="px-3 py-2 min-h-[38px] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 max-w-[230px] truncate focus:outline-none focus:border-amber-400"
          >
            <option value="all">Semua SPBJ ({spbjList.length} Kontrak)</option>
            {spbjList.map((s) => (
              <option key={s.id} value={s.id}>
                {s.spbjNumber} — {s.projectName}
              </option>
            ))}
          </select>

          {/* View Mode: Setup Branding (Pra-Visualisasi) vs Live Paper Studio vs All Papers Grid */}
          <div className="flex items-center p-1 rounded-xl bg-slate-200/80 dark:bg-slate-800 border border-slate-300/60 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setViewMode('setup')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                viewMode === 'setup'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-amber-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Setup Branding</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setBrandingReady(true);
                setViewMode('studio');
              }}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                viewMode === 'studio'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-amber-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Editor Slide</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setBrandingReady(true);
                setViewMode('all-papers');
              }}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                viewMode === 'all-papers'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-amber-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Live Paper ({selectedSlides.length})</span>
            </button>
          </div>

          {/* Theme Toggle */}
          <div className="flex items-center p-1 rounded-xl bg-slate-200/80 dark:bg-slate-800 border border-slate-300/60 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                theme === 'dark' ? 'bg-slate-900 text-amber-400 shadow-sm' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              <span>Gelap</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                theme === 'light' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>Terang</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setDrawerTab((t) => (t === 'menus' ? 'none' : 'menus'))}
            className={`flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors ${
              drawerTab === 'menus'
                ? 'bg-amber-400/15 border-amber-400 text-amber-700 dark:text-amber-300'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Pilih Menu ({selectedSlides.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setDrawerTab((t) => (t === 'branding' ? 'none' : 'branding'))}
            className={`flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors ${
              drawerTab === 'branding'
                ? 'bg-amber-400/15 border-amber-400 text-amber-700 dark:text-amber-300'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            <ImagePlus className="w-3.5 h-3.5" />
            <span>Logo &amp; Header</span>
          </button>

          <button
            type="button"
            onClick={handleAddCustomSlide}
            className="flex items-center gap-1 px-3 py-2 min-h-[38px] rounded-xl text-xs font-semibold bg-sky-500/15 hover:bg-sky-500/25 text-sky-700 dark:text-sky-300 border border-sky-500/30 whitespace-nowrap shrink-0 transition-colors"
            title="Tambah slide kustom baru dengan judul, isi & foto bebas"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Slide Kustom</span>
          </button>

          <button
            type="button"
            onClick={() => setIsAutoPlay((v) => !v)}
            className={`flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              isAutoPlay
                ? 'bg-amber-400 text-slate-950'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {isAutoPlay ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isAutoPlay ? 'Jeda' : 'Putar'}</span>
          </button>

          <button
            type="button"
            onClick={exportPresentationPdf}
            className="flex items-center gap-1.5 px-3 py-2 min-h-[38px] bg-slate-800 hover:bg-slate-700 text-white font-semibold rounded-xl text-xs whitespace-nowrap shrink-0 transition-colors"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>

          <button
            type="button"
            disabled={isExportingPpt}
            onClick={handleExportPptx}
            className="flex items-center gap-1.5 px-4 py-2 min-h-[38px] bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold rounded-xl text-xs whitespace-nowrap shrink-0 transition-colors shadow-sm"
          >
            <Download className="w-4 h-4" />
            <span>{isExportingPpt ? 'Menyusun PPT...' : 'Download PPT (.pptx)'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            className="p-2 min-h-[38px] min-w-[38px] flex items-center justify-center bg-slate-900 text-white dark:bg-white dark:text-slate-900 rounded-xl hover:opacity-90 transition-opacity shrink-0"
            title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Collapsible Drawer: Menu Selection */}
      {drawerTab === 'menus' && !isFullscreen && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                Pilih Menu &amp; Susun Urutan Slide PPT ({selectedSlides.length} Slide Aktif)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Centang menu atau slide kustom yang ingin ditampilkan di Live Paper PPT dan diekspor ke PowerPoint.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => applyPreset('all')}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-amber-400/15 hover:bg-amber-400/25 text-amber-700 dark:text-amber-300 border border-amber-400/30 whitespace-nowrap"
              >
                Semua Menu ({ALL_MENU_IDS.length + customSlides.length})
              </button>
              <button
                type="button"
                onClick={() => applyPreset('executive')}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 whitespace-nowrap"
                title="Executive Summary"
              >
                Ringkasan Eksekutif
              </button>
              <button
                type="button"
                onClick={() => applyPreset('progress')}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 whitespace-nowrap"
                title="Progress Update"
              >
                Laporan Progres
              </button>
              <button
                type="button"
                onClick={() => applyPreset('material')}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 whitespace-nowrap"
                title="Material Report"
              >
                Laporan Material
              </button>
              <button
                type="button"
                onClick={() => applyPreset('finance')}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 whitespace-nowrap"
                title="Financial Summary"
              >
                Keuangan &amp; BOQ
              </button>
              <button
                type="button"
                onClick={() => applyPreset('field')}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 whitespace-nowrap"
                title="Field & Map GIS"
              >
                Lapangan &amp; Peta
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {PRESENTATION_MENUS.map((m) => {
              const Icon = MENU_ICON_MAP[m.id];
              const isSelected = selectedSlides.includes(m.id);
              const orderIdx = selectedSlides.indexOf(m.id);
              const count = menuCountMap[m.id];

              return (
                <div
                  key={m.id}
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border transition-colors ${
                    isSelected
                      ? 'bg-amber-400/10 border-amber-400/60 text-slate-900 dark:text-white'
                      : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleMenuSelection(m.id)}
                    className="flex items-center gap-2 min-w-0 flex-1 text-left"
                  >
                    <span
                      className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                        isSelected
                          ? 'bg-amber-400 border-amber-400 text-slate-950'
                          : 'border-slate-400 dark:border-slate-600'
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3" />}
                    </span>
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-amber-500' : 'text-slate-400'}`} />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{m.label}</p>
                      <p className="text-[10px] font-mono tabular-nums opacity-75">
                        {isSelected ? `Slide ${orderIdx + 1}` : 'Nonaktif'} · {count} data
                      </p>
                    </div>
                  </button>

                  {isSelected && (
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveSlideOrder(m.id, -1)}
                        disabled={orderIdx === 0}
                        className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-25"
                        title="Geser slide lebih awal"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveSlideOrder(m.id, 1)}
                        disabled={orderIdx === selectedSlides.length - 1}
                        className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-25"
                        title="Geser slide lebih akhir"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

            {customSlides.map((cs) => {
              const isSelected = selectedSlides.includes(cs.id);
              const orderIdx = selectedSlides.indexOf(cs.id);
              return (
                <div
                  key={cs.id}
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border transition-colors ${
                    isSelected
                      ? 'bg-sky-500/10 border-sky-400/60 text-slate-900 dark:text-white'
                      : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 text-slate-500'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleMenuSelection(cs.id)}
                    className="flex items-center gap-2 min-w-0 flex-1 text-left"
                  >
                    <span
                      className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                        isSelected ? 'bg-sky-500 border-sky-500 text-white' : 'border-slate-400'
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3" />}
                    </span>
                    <FileText className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{cs.title}</p>
                      <p className="text-[10px] font-mono tabular-nums opacity-75">
                        {isSelected ? `Slide ${orderIdx + 1}` : 'Nonaktif'} · Kustom
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCustomSlide(cs.id)}
                    className="p-1 text-rose-500 hover:bg-rose-500/10 rounded shrink-0"
                    title="Hapus slide kustom"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Collapsible Drawer: Branding, Logo, Header & Color Scheme */}
      {drawerTab === 'branding' && !isFullscreen && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                Pengaturan Logo, Judul Deck, Skema Warna &amp; Footer Presentasi
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Perubahan logo, judul, dan skema warna langsung memperbarui seluruh kertas Live Paper, PDF, dan file PowerPoint (.pptx).
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
            <div className="md:col-span-4 flex items-center gap-3">
              <div className="w-16 h-16 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-1.5 shrink-0 overflow-hidden">
                {logoDataUrl ? (
                  <img src={logoDataUrl} alt="Logo Preview" className="max-w-full max-h-full object-contain" />
                ) : (
                  <ImagePlus className="w-6 h-6 text-slate-400" />
                )}
              </div>
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{logoDataUrl ? 'Ganti Logo' : 'Upload Logo'}</span>
                </button>
                {logoDataUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setLogoDataUrl(undefined);
                      showToast('Logo dihapus dari presentasi.');
                    }}
                    className="block text-[11px] text-rose-500 hover:underline font-medium"
                  >
                    Hapus Logo
                  </button>
                )}
              </div>
            </div>

            <div className="md:col-span-4">
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Nama Brand / Perusahaan (Header Slide)
              </label>
              <input
                type="text"
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="md:col-span-4">
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Teks Footer Setiap Slide
              </label>
              <input
                type="text"
                value={footerNote}
                onChange={(e) => setFooterNote(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>

          {/* Quick Color Scheme Strip */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mr-1">
              Skema Warna:
            </span>
            {BRANDING_COLOR_PRESETS.map((preset) => {
              const active = brandingColors.schemeId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyColorPreset(preset.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                    active
                      ? 'border-amber-400 bg-amber-400/10 text-slate-900 dark:text-white'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-400'
                  }`}
                >
                  <span className="w-3 h-3 rounded-sm border border-black/15" style={{ backgroundColor: preset.primaryColor }} />
                  <span className="w-3 h-3 rounded-sm border border-black/15" style={{ backgroundColor: preset.accentColor }} />
                  <span>{preset.name}</span>
                </button>
              );
            })}
            <label className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
              <span>Utama</span>
              <input
                type="color"
                value={brandingColors.primaryColor}
                onChange={(e) =>
                  setBrandingColors((prev) => ({
                    ...prev,
                    schemeId: 'custom',
                    primaryColor: e.target.value.toUpperCase(),
                  }))
                }
                className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
              />
            </label>
            <label className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
              <span>Aksen</span>
              <input
                type="color"
                value={brandingColors.accentColor}
                onChange={(e) =>
                  setBrandingColors((prev) => ({
                    ...prev,
                    schemeId: 'custom',
                    accentColor: e.target.value.toUpperCase(),
                  }))
                }
                className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
              />
            </label>
          </div>
        </div>
      )}

      {/* VIEW MODE 1: PRE-VISUALIZATION BRANDING SETUP */}
      {viewMode === 'setup' && !isFullscreen ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Form: Logo, Title, & Color Scheme */}
          <div className="lg:col-span-7 space-y-4">
            {/* Step 1: Logo & Title */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-500" />
                    <span>1. Unggah Logo Perusahaan &amp; Judul Presentasi</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Atur identitas visual perusahaan terlebih dahulu sebelum konten data proyek divisualisasikan menjadi slide.
                  </p>
                </div>
              </div>

              {/* Logo Upload Row */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800">
                <div className="w-20 h-20 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center p-2 shrink-0 overflow-hidden">
                  {logoDataUrl ? (
                    <img src={logoDataUrl} alt="Logo Perusahaan" className="max-w-full max-h-full object-contain" />
                  ) : (
                    <ImagePlus className="w-7 h-7 text-slate-400" />
                  )}
                </div>
                <div className="flex-1 space-y-2">
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      Logo Perusahaan (PNG, JPG, WEBP, SVG)
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Logo akan otomatis disematkan pada sampul presentasi, header seluruh slide, PDF, dan file PowerPoint (.pptx).
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold transition-colors"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{logoDataUrl ? 'Ganti Logo Perusahaan' : 'Unggah Logo Perusahaan'}</span>
                    </button>
                    {logoDataUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setLogoDataUrl(undefined);
                          showToast('Logo perusahaan dihapus.');
                        }}
                        className="px-3 py-2 rounded-xl text-xs font-semibold text-rose-500 hover:bg-rose-500/10 border border-rose-500/20"
                      >
                        Hapus Logo
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Presentation Title, Subtitle, Brand & Footer */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Judul Utama Presentasi
                  </label>
                  <input
                    type="text"
                    value={customTitle}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCustomTitle(val);
                      setSlideOverrides((prev) =>
                        prev.cover ? { ...prev, cover: { ...prev.cover, title: val } } : prev
                      );
                    }}
                    placeholder="Contoh: LAPORAN PROGRES PEKERJAAN KELISTRIKAN UP3 TUAL"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Subjudul / Deskripsi Presentasi
                  </label>
                  <input
                    type="text"
                    value={customSubtitle}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCustomSubtitle(val);
                      setSlideOverrides((prev) =>
                        prev.cover ? { ...prev, cover: { ...prev.cover, subtitle: val } } : prev
                      );
                    }}
                    placeholder="Deskripsi singkat ruang lingkup proyek..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Nama Perusahaan / Divisi (Header)
                  </label>
                  <input
                    type="text"
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Teks Footer Slide
                  </label>
                  <input
                    type="text"
                    value={footerNote}
                    onChange={(e) => setFooterNote(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>
            </div>

            {/* Step 2: Color Scheme (Branding) */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Palette className="w-4 h-4 text-amber-500" />
                    <span>2. Pilih Skema Warna (Branding) &amp; Mode Kertas</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Pilih kombinasi warna korporat atau atur kode warna khusus perusahaan Anda.
                  </p>
                </div>

                <div className="flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 self-start">
                  <button
                    type="button"
                    onClick={() => setTheme('dark')}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold ${
                      theme === 'dark' ? 'bg-slate-900 text-amber-400 shadow-sm' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Moon className="w-3.5 h-3.5" />
                    <span>Kertas Gelap</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTheme('light')}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold ${
                      theme === 'light' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Sun className="w-3.5 h-3.5" />
                    <span>Kertas Terang</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {BRANDING_COLOR_PRESETS.map((preset) => {
                  const isActive = brandingColors.schemeId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyColorPreset(preset.id)}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        isActive
                          ? 'border-amber-400 bg-amber-400/10 ring-1 ring-amber-400'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 hover:border-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-1.5">
                          <span className="w-5 h-5 rounded-md border border-black/15" style={{ backgroundColor: preset.primaryColor }} />
                          <span className="w-5 h-5 rounded-md border border-black/15" style={{ backgroundColor: preset.accentColor }} />
                          <span className="w-5 h-5 rounded-md border border-black/15" style={{ backgroundColor: preset.secondaryColor }} />
                        </div>
                        {isActive && <Check className="w-4 h-4 text-amber-500 shrink-0" />}
                      </div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">{preset.name}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                        {preset.description}
                      </p>
                    </button>
                  );
                })}

                {/* Custom Color Picker Card */}
                <div
                  className={`p-3 rounded-xl border transition-all ${
                    brandingColors.schemeId === 'custom'
                      ? 'border-amber-400 bg-amber-400/10 ring-1 ring-amber-400'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60'
                  }`}
                >
                  <p className="text-xs font-bold text-slate-900 dark:text-white mb-2">
                    Warna Kustom Sendiri
                  </p>
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="color"
                        value={brandingColors.primaryColor}
                        onChange={(e) =>
                          setBrandingColors((prev) => ({
                            ...prev,
                            schemeId: 'custom',
                            primaryColor: e.target.value.toUpperCase(),
                          }))
                        }
                        className="w-7 h-7 rounded border-0 bg-transparent cursor-pointer p-0"
                      />
                      <span>Header</span>
                    </label>
                    <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="color"
                        value={brandingColors.accentColor}
                        onChange={(e) =>
                          setBrandingColors((prev) => ({
                            ...prev,
                            schemeId: 'custom',
                            accentColor: e.target.value.toUpperCase(),
                          }))
                        }
                        className="w-7 h-7 rounded border-0 bg-transparent cursor-pointer p-0"
                      />
                      <span>Aksen</span>
                    </label>
                  </div>
                  <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-1.5">
                    {brandingColors.primaryColor} · {brandingColors.accentColor}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Live Branding Preview & Visualize CTA */}
          <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                  Pratinjau Branding Slide (Pra-Visualisasi)
                </h3>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {selectedSlides.length} slide siap disusun
                </span>
              </div>

              {/* 16:9 Mini Branding Mockup */}
              <div
                className={`rounded-xl border overflow-hidden shadow-lg transition-colors ${
                  isLight
                    ? 'bg-slate-50 border-slate-300 text-slate-900'
                    : 'bg-slate-950 border-slate-800 text-white'
                }`}
              >
                {/* Header Mockup */}
                <div
                  className="px-4 py-3 flex items-center justify-between gap-2 border-b-2"
                  style={{
                    backgroundColor: brandPrimary,
                    color: brandHeaderText,
                    borderBottomColor: brandAccent,
                  }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {logoDataUrl ? (
                      <div className="w-8 h-8 rounded-lg bg-white/95 p-0.5 flex items-center justify-center shrink-0">
                        <img src={logoDataUrl} alt="Logo" className="max-w-full max-h-full object-contain" />
                      </div>
                    ) : (
                      <div
                        className="w-8 h-8 rounded-lg bg-black/20 flex items-center justify-center shrink-0"
                        style={{ color: brandAccent }}
                      >
                        <Presentation className="w-4 h-4" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p
                        className="text-[10px] font-mono font-semibold truncate"
                        style={{ color: isHexLight(brandPrimary) ? '#334155' : brandAccent }}
                      >
                        {brandName || 'NAMA PERUSAHAAN'}
                      </p>
                      <p className="text-xs font-bold truncate">Header &amp; Identitas Slide</p>
                    </div>
                  </div>
                  <span className="text-[9px] font-mono opacity-80 shrink-0">
                    {scopedData.scopeLabel}
                  </span>
                </div>

                {/* Cover Title Mockup Body */}
                <div className="p-5 space-y-3 text-center">
                  <div
                    className="w-12 h-1 mx-auto rounded-full"
                    style={{ backgroundColor: brandAccent }}
                  />
                  <h4 className="text-sm sm:text-base font-extrabold leading-snug line-clamp-2">
                    {customTitle || 'JUDUL UTAMA PRESENTASI'}
                  </h4>
                  <p className={`text-[11px] line-clamp-2 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                    {customSubtitle || 'Subjudul presentasi proyek kelistrikan'}
                  </p>

                  {/* Mini Sample Table Header & KPI Swatch */}
                  <div className="grid grid-cols-3 gap-2 pt-2 text-left">
                    <div className={`p-2 rounded-lg border ${isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'}`}>
                      <span className="text-[9px] font-bold block" style={{ color: brandAccent }}>
                        SPBJ
                      </span>
                      <span className="text-xs font-bold font-mono">{scopedData.spbjList.length} Kontrak</span>
                    </div>
                    <div className={`p-2 rounded-lg border ${isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'}`}>
                      <span className="text-[9px] font-bold block" style={{ color: brandSecondary }}>
                        BOQ Item
                      </span>
                      <span className="text-xs font-bold font-mono">{scopedData.boqItems.length} Item</span>
                    </div>
                    <div className={`p-2 rounded-lg border ${isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'}`}>
                      <span className="text-[9px] font-bold block text-emerald-500">
                        Map GPS
                      </span>
                      <span className="text-xs font-bold font-mono">{scopedData.mapPoints.length} Titik</span>
                    </div>
                  </div>
                </div>

                {/* Footer Mockup */}
                <div
                  className={`px-4 py-2 border-t flex items-center justify-between text-[9px] ${
                    isLight ? 'border-slate-200 text-slate-500' : 'border-slate-800 text-slate-400'
                  }`}
                >
                  <span className="truncate">{footerNote}</span>
                  <span className="font-mono font-bold shrink-0" style={{ color: brandAccent }}>
                    Slide 1 / {selectedSlides.length}
                  </span>
                </div>
              </div>

              {/* Action Buttons to Visualize Content */}
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setBrandingReady(true);
                    setViewMode('studio');
                    showToast('Branding diterapkan. Konten presentasi siap divisualisasikan!');
                  }}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs sm:text-sm transition-colors shadow-md"
                >
                  <span>Visualisasikan Konten Presentasi</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setBrandingReady(true);
                    setViewMode('all-papers');
                    showToast('Menampilkan seluruh Live Paper PPT dengan branding terbaru.');
                  }}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-semibold text-xs transition-colors"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Langsung Lihat Semua Live Paper ({selectedSlides.length} Slide)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : viewMode === 'all-papers' && !isFullscreen ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between px-1">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Menampilkan {selectedSlides.length} Kertas Slide PPT Terpilih (Klik kertas mana saja untuk edit judul/isi)
            </p>
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {selectedSlides.map((sId, idx) => {
              const meta = getSlideMeta(sId);
              const isActive = idx === currentSlide;
              return (
                <div
                  key={sId}
                  className={`rounded-2xl transition-all ${
                    isActive ? 'ring-2 ring-amber-400 ring-offset-2 ring-offset-slate-100 dark:ring-offset-slate-950' : ''
                  }`}
                >
                  <div className="flex items-center justify-between px-2 py-1.5 text-xs">
                    <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                      Kertas Slide {idx + 1} · {meta.label}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => moveSlideOrder(sId, -1)}
                        disabled={idx === 0}
                        className="p-1 rounded bg-slate-200 dark:bg-slate-800 disabled:opacity-30"
                        title="Naikkan urutan"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveSlideOrder(sId, 1)}
                        disabled={idx === selectedSlides.length - 1}
                        className="p-1 rounded bg-slate-200 dark:bg-slate-800 disabled:opacity-30"
                        title="Turunkan urutan"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentSlide(idx);
                          setViewMode('studio');
                          setShowSlideEditor(true);
                        }}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-bold"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Edit Slide</span>
                      </button>
                    </div>
                  </div>
                  {renderLivePaperSheet(sId, idx, true)}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* VIEW MODE: LIVE PAPER STUDIO (LEFT MINI-PAPER RAIL + RIGHT LIVE STAGE & INLINE EDITOR) */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Live Paper Miniature Strip (Hidden in Fullscreen) */}
          {!isFullscreen && (
            <aside className="lg:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 space-y-2.5 max-h-[760px] overflow-y-auto">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  Live Paper ({selectedSlides.length} Slide)
                </span>
                <button
                  type="button"
                  onClick={() => setViewMode('all-papers')}
                  className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:underline"
                >
                  Lihat Semua
                </button>
              </div>

              <div className="space-y-2">
                {selectedSlides.map((sId, idx) => {
                  const meta = getSlideMeta(sId);
                  const isActive = idx === currentSlide;
                  const SlideIcon = meta.icon;
                  return (
                    <div
                      key={sId}
                      className={`rounded-xl border p-2.5 transition-all cursor-pointer ${
                        isActive
                          ? 'bg-amber-400/10 border-amber-400 shadow-sm'
                          : 'bg-slate-50 dark:bg-slate-950/70 border-slate-200 dark:border-slate-800 hover:border-slate-400'
                      }`}
                      onClick={() => setCurrentSlide(idx)}
                    >
                      <div className="flex items-center justify-between gap-1.5 mb-1.5">
                        <span className="text-[10px] font-mono font-bold text-amber-500 tabular-nums">
                          Slide {idx + 1}
                        </span>
                        <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => moveSlideOrder(sId, -1)}
                            disabled={idx === 0}
                            className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-25"
                            title="Geser naik"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveSlideOrder(sId, 1)}
                            disabled={idx === selectedSlides.length - 1}
                            className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-25"
                            title="Geser turun"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          {selectedSlides.length > 1 && (
                            <button
                              type="button"
                              onClick={() => toggleMenuSelection(sId)}
                              className="p-0.5 rounded text-rose-500 hover:bg-rose-500/10"
                              title="Keluarkan slide ini dari PPT"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Mini 16:9 Live Paper Card */}
                      <div
                        className={`rounded-lg border aspect-[16/9] flex flex-col justify-between overflow-hidden ${
                          isLight
                            ? 'bg-white border-slate-300 text-slate-900'
                            : 'bg-slate-950 border-slate-800 text-white'
                        }`}
                      >
                        <div
                          className="flex items-center gap-1.5 px-2 py-1 border-b"
                          style={{
                            backgroundColor: brandPrimary,
                            color: brandHeaderText,
                            borderBottomColor: brandAccent,
                          }}
                        >
                          {logoDataUrl ? (
                            <img src={logoDataUrl} alt="" className="w-3.5 h-3.5 object-contain shrink-0 bg-white/95 rounded-xs p-0.5" />
                          ) : (
                            <SlideIcon className="w-3 h-3 shrink-0" />
                          )}
                          <span className="text-[10px] font-bold truncate">{meta.title}</span>
                        </div>
                        <p className={`px-2 text-[9px] line-clamp-2 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                          {meta.bodyNotes.trim() || meta.subtitle}
                        </p>
                        <div
                          className="px-2 pb-1.5 flex items-center justify-between text-[8px] font-mono"
                          style={{ color: brandAccent }}
                        >
                          <span className="truncate">{meta.label}</span>
                          <span>{meta.hideDataVisuals ? 'Teks' : 'Grafik+Data'}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </aside>
          )}

          {/* Right Main Stage + Live Content Editor */}
          <div className={`${isFullscreen ? 'lg:col-span-12' : 'lg:col-span-9'} space-y-4 min-w-0`}>
            {/* Main Slide Live Paper */}
            {renderLivePaperSheet(activeSlideId, currentSlide, false)}

            {/* Navigation Strip */}
            <div className="flex items-center justify-between gap-2 px-1">
              <button
                type="button"
                onClick={() =>
                  setCurrentSlide((prev) => (prev - 1 + selectedSlides.length) % selectedSlides.length)
                }
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Sebelumnya</span>
              </button>

              {!isFullscreen && (
                <button
                  type="button"
                  onClick={() => setShowSlideEditor((v) => !v)}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap ${
                    showSlideEditor
                      ? 'bg-amber-400/15 border-amber-400 text-amber-700 dark:text-amber-300'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{showSlideEditor ? 'Sembunyikan Editor Slide' : 'Edit Judul & Isi Slide Ini'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setCurrentSlide((prev) => (prev + 1) % selectedSlides.length)}
                className="flex items-center gap-1.5 px-4 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-xl text-xs font-bold whitespace-nowrap"
              >
                <span>Berikutnya</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Inline Slide Content Editor (Per Active Slide) */}
            {showSlideEditor && !isFullscreen && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <Edit3 className="w-4 h-4 text-amber-500" />
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                      Edit Slide {currentSlide + 1}: {activeMeta.label}
                    </h4>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => slideImageInputRef.current?.click()}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold whitespace-nowrap"
                    >
                      <ImagePlus className="w-3.5 h-3.5 text-sky-500" />
                      <span>{activeMeta.imageDataUrl ? 'Ganti Foto Slide' : 'Tambah Foto Slide'}</span>
                    </button>
                    {activeMeta.imageDataUrl && (
                      <button
                        type="button"
                        onClick={() => updateSlideOverride(activeSlideId, { imageDataUrl: undefined })}
                        className="px-2 py-1 rounded-lg text-[11px] font-semibold text-rose-500 hover:bg-rose-500/10"
                      >
                        Hapus Foto
                      </button>
                    )}
                    {!activeMeta.isCustom && (
                      <button
                        type="button"
                        onClick={() => resetSingleSlideOverride(activeSlideId)}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Judul Slide
                    </label>
                    <input
                      type="text"
                      value={activeMeta.title}
                      onChange={(e) => updateSlideOverride(activeSlideId, { title: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Subjudul / Keterangan Slide
                    </label>
                    <input
                      type="text"
                      value={activeMeta.subtitle}
                      onChange={(e) => updateSlideOverride(activeSlideId, { subtitle: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Isi / Poin Catatan Slide (tiap baris menjadi poin di slide &amp; file PPT)
                    </label>
                    {!activeMeta.isCustom && (
                      <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={!activeMeta.hideDataVisuals}
                          onChange={(e) =>
                            updateSlideOverride(activeSlideId, {
                              hideDataVisuals: !e.target.checked,
                            })
                          }
                          className="rounded border-slate-400 text-amber-500 focus:ring-amber-400"
                        />
                        <span>Tampilkan Grafik &amp; Tabel Data Otomatis</span>
                      </label>
                    )}
                  </div>
                  <textarea
                    rows={3}
                    value={activeMeta.bodyNotes}
                    onChange={(e) => updateSlideOverride(activeSlideId, { bodyNotes: e.target.value })}
                    placeholder="Tulis poin ringkasan, catatan rapat, atau keterangan khusus yang ingin tampil di slide ini..."
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>
            )}

            {/* Horizontal Slide Preview Carousel (Pratinjau Tata Letak Slide Deck) */}
            {!isFullscreen && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <LayoutGrid className="w-4 h-4 text-amber-500" />
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                      Pratinjau Tata Letak Slide Deck ({selectedSlides.length} Slide)
                    </h4>
                  </div>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    Klik kartu untuk lompat ke slide
                  </span>
                </div>

                <div className="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-thin">
                  {selectedSlides.map((sId, idx) => {
                    const meta = getSlideMeta(sId);
                    const isSelected = idx === currentSlide;
                    const SlideIcon = meta.icon;
                    return (
                      <div
                        key={sId}
                        onClick={() => setCurrentSlide(idx)}
                        className={`shrink-0 w-44 rounded-xl border p-2 cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-amber-400/10 border-amber-400 ring-2 ring-amber-400/50 shadow-md'
                            : 'bg-slate-50 dark:bg-slate-950/70 border-slate-200 dark:border-slate-800 hover:border-slate-400'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px] font-mono mb-1">
                          <span className="font-bold text-amber-500">Slide {idx + 1}</span>
                          <span className="opacity-70 truncate max-w-[80px]">{meta.label}</span>
                        </div>
                        <div
                          className={`rounded-lg border aspect-[16/9] flex flex-col justify-between overflow-hidden p-1.5 ${
                            isLight
                              ? 'bg-white border-slate-300 text-slate-900'
                              : 'bg-slate-950 border-slate-800 text-white'
                          }`}
                        >
                          <div
                            className="flex items-center gap-1 px-1.5 py-0.5 rounded-xs"
                            style={{
                              backgroundColor: brandPrimary,
                              color: brandHeaderText,
                            }}
                          >
                            {logoDataUrl ? (
                              <img src={logoDataUrl} alt="" className="w-2.5 h-2.5 object-contain bg-white rounded-2xs" />
                            ) : (
                              <SlideIcon className="w-2.5 h-2.5" />
                            )}
                            <span className="text-[9px] font-bold truncate">{meta.title}</span>
                          </div>
                          <p className={`text-[8px] line-clamp-2 px-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                            {meta.bodyNotes.trim() || meta.subtitle}
                          </p>
                          <div
                            className="text-[7px] font-mono px-0.5 flex items-center justify-between"
                            style={{ color: brandAccent }}
                          >
                            <span>{meta.hideDataVisuals ? 'Narasi' : 'Chart & Data'}</span>
                            <span>✓ Aktif</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
