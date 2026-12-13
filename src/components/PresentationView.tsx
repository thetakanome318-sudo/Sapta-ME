import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Presentation,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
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
  ClipboardCheck,
  Calculator,
  Boxes,
  FolderOpen,
  Wrench,
  Activity,
  CalendarDays,
  PenTool,
  Warehouse,
  Truck,
  Users,
  Sparkles,
} from 'lucide-react';
import {
  AsbuiltDrawingSheet,
  AttendanceRecord,
  BoqItem,
  BopItem,
  EmergencyWork,
  Equipment,
  LocationTag,
  LogisticsLaborCost,
  Mandor,
  ManpowerRecord,
  ManualJobCalculation,
  MapPoint,
  MapTrack,
  MaterialAllocationSheet,
  MaterialBongkarItem,
  MaterialFileRecord,
  MaterialPickupRecord,
  MaterialSummaryItem,
  OperationalPmItem,
  PlanItem,
  Project,
  SCurveProject,
  SpbjContract,
  TaskAssignment,
  VehicleCompany,
  VehicleLease,
  WageAdvance,
  WorkPreparationItem,
  WorkRealizationSheet,
  Worker,
} from '../types';
import companyLogoPng from '../assets/images/logo_pt_sapta_manunggal_karya.png';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { exportPdfCrossPlatform } from '../utils/pdfDownload';
import {
  BRANDING_COLOR_PRESETS,
  BrandingColorConfig,
  CustomSlideItem,
  DEFAULT_BRANDING_COLORS,
  exportPresentationToPptx,
  normalizePresentationSlideId,
  PRESENTATION_MENU_GROUPS,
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
import { PresentationSlideBody, SlideRenderData } from './presentation/PresentationSlideBodies';

interface PresentationViewProps {
  spbjList: SpbjContract[];
  workPreparations?: WorkPreparationItem[];
  tasks: TaskAssignment[];
  boqItems: BoqItem[];
  manualJobCalculations?: ManualJobCalculation[];
  materialAllocations?: MaterialAllocationSheet[];
  materialPickups?: MaterialPickupRecord[];
  materialFiles?: MaterialFileRecord[];
  mandors: Mandor[];
  mduMaterials: MaterialSummaryItem[];
  nonMduMaterials: MaterialSummaryItem[];
  bongkarMaterials: MaterialBongkarItem[];
  manpowerList?: ManpowerRecord[];
  bopItems?: BopItem[];
  logisticsLaborCosts?: LogisticsLaborCost[];
  wageAdvances?: WageAdvance[];
  operationalPmItems?: OperationalPmItem[];
  companyVehicles?: VehicleCompany[];
  leaseVehicles?: VehicleLease[];
  emergencyWorks?: EmergencyWork[];
  equipment?: Equipment[];
  workers?: Worker[];
  attendanceLog?: AttendanceRecord[];
  locationTags?: LocationTag[];
  projects?: Project[];
  workRealizations?: WorkRealizationSheet[];
  sCurveProjects?: SCurveProject[];
  planItems?: PlanItem[];
  asbuiltDrawings?: AsbuiltDrawingSheet[];
}

const STORAGE_KEY = 'sm_ppt_studio_v3';
const LEGACY_STORAGE_KEY = 'sm_ppt_studio_v2';

const MENU_ICON_MAP: Record<PresentationMenuId, React.ComponentType<{ className?: string }>> = {
  cover: Award,
  spbj: FileText,
  persiapan: ClipboardCheck,
  boq: DollarSign,
  perhitungan_manual: Calculator,
  alokasi_material: Boxes,
  pengambilan_material: Package,
  file_material: FolderOpen,
  alat_kerja: Wrench,
  monitoring_apd: ShieldCheck,
  material_mdu: Package,
  material_nonmdu: Package,
  material_bongkar: RotateCcw,
  mandor: HardHat,
  bop_angkutan: Truck,
  bop_buruh: Users,
  bop_panjar: Receipt,
  bop_operasional: Receipt,
  bop_sewa_mobil: Car,
  operasional_pm: DollarSign,
  monitoring_realisasi: TrendingUp,
  monitoring_kurva_s: Activity,
  monitoring_timeline: CalendarDays,
  map_maker: MapPin,
  tagging_lokasi: MapPin,
  asbuilt_drawing: PenTool,
  warehouse_ambon: Warehouse,
  warehouse_tual: Warehouse,
  kendaraan: Car,
  emergency: Siren,
};

const DEFAULT_SELECTED_SLIDES: PresentationSlideId[] = [
  'cover',
  'spbj',
  'boq',
  'monitoring_realisasi',
  'monitoring_kurva_s',
  'bop_operasional',
  'operasional_pm',
  'material_mdu',
  'mandor',
  'map_maker',
  'asbuilt_drawing',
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
  const [r, g, b] = hexToRgbTuple(hex, [30, 58, 95]);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62;
}

function imageSrcToPngDataUrl(src: string, maxDim = 480): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const w = img.naturalWidth || 400;
      const h = img.naturalHeight || 200;
      const scale = Math.min(1, maxDim / Math.max(w, h));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('Gagal memuat aset logo perusahaan'));
    img.src = src;
  });
}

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
        const h = img.naturalHeight || 300;
        const scale = Math.min(1, maxDim / Math.max(w, h));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

interface StoredStudioState {
  selectedSlides?: string[];
  theme?: PresentationTheme;
  brandingColors?: BrandingColorConfig;
  companyName?: string;
  divisionName?: string;
  footerText?: string;
  logoDataUrl?: string;
  logoDisabled?: boolean;
  overrides?: Record<string, SlideOverride>;
  customSlides?: CustomSlideItem[];
}

function loadStudioState(): StoredStudioState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export const PresentationView: React.FC<PresentationViewProps> = ({
  spbjList,
  workPreparations = [],
  tasks,
  boqItems,
  manualJobCalculations = [],
  materialAllocations = [],
  materialPickups = [],
  materialFiles = [],
  mandors,
  mduMaterials,
  nonMduMaterials,
  bongkarMaterials,
  manpowerList = [],
  bopItems = [],
  logisticsLaborCosts = [],
  wageAdvances: propWageAdvances = [],
  operationalPmItems = [],
  companyVehicles = [],
  leaseVehicles = [],
  emergencyWorks = [],
  equipment = [],
  workers = [],
  attendanceLog = [],
  locationTags = [],
  projects = [],
  workRealizations = [],
  sCurveProjects = [],
  planItems = [],
  asbuiltDrawings = [],
}) => {
  const initialSaved = useMemo(() => loadStudioState(), []);
  const normalizedInitialSlides = useMemo(() => {
    const rawList = initialSaved.selectedSlides?.length
      ? initialSaved.selectedSlides
      : DEFAULT_SELECTED_SLIDES;
    const seen = new Set<PresentationSlideId>();
    const out: PresentationSlideId[] = [];
    for (const r of rawList) {
      const norm = normalizePresentationSlideId(String(r));
      if (norm && !seen.has(norm)) {
        seen.add(norm);
        out.push(norm);
      }
    }
    return out.length > 0 ? out : DEFAULT_SELECTED_SLIDES;
  }, [initialSaved.selectedSlides]);

  const [selectedSpbjId, setSelectedSpbjId] = useState<string>('ALL');
  const [selectedSlides, setSelectedSlides] = useState<PresentationSlideId[]>(normalizedInitialSlides);
  const [theme, setTheme] = useState<PresentationTheme>(initialSaved.theme || 'light');
  const [brandingColors, setBrandingColors] = useState<BrandingColorConfig>(
    initialSaved.brandingColors || DEFAULT_BRANDING_COLORS
  );
  const [companyName, setCompanyName] = useState<string>(
    initialSaved.companyName || 'PT SAPTA MANUNGGAL KARYA'
  );
  const [divisionName, setDivisionName] = useState<string>(
    initialSaved.divisionName || 'DIVISI ME · KELISTRIKAN'
  );
  const [footerText, setFooterText] = useState<string>(
    initialSaved.footerText || 'Laporan Monitoring Proyek Kelistrikan · Divisi ME'
  );
  const [logoDataUrl, setLogoDataUrl] = useState<string | undefined>(initialSaved.logoDataUrl);
  const [logoDisabled, setLogoDisabled] = useState<boolean>(Boolean(initialSaved.logoDisabled));
  const [defaultLogoDataUrl, setDefaultLogoDataUrl] = useState<string | undefined>(undefined);
  const [overrides, setOverrides] = useState<Record<string, SlideOverride>>(
    initialSaved.overrides || {}
  );
  const [customSlides, setCustomSlides] = useState<CustomSlideItem[]>(
    initialSaved.customSlides || []
  );

  // Studio navigation & dock state
  const [viewMode, setViewMode] = useState<'studio' | 'grid' | 'setup'>('studio');
  const [dockTab, setDockTab] = useState<'menus' | 'slides'>('menus');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    PRESENTATION_MENU_GROUPS.forEach((g) => {
      init[g.id] = true;
    });
    return init;
  });

  const [currentSlide, setCurrentSlide] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showSlideEditor, setShowSlideEditor] = useState(false);
  const [showSelectorModal, setShowSelectorModal] = useState(false);
  const [showBrandingModal, setShowBrandingModal] = useState(false);
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [isExportingPpt, setIsExportingPpt] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  // Interactive slide sub-selectors
  const [selectedAsbuiltId, setSelectedAsbuiltId] = useState<string>('');
  const [selectedSCurveId, setSelectedSCurveId] = useState<string>('');
  const [selectedManualCalcId, setSelectedManualCalcId] = useState<string>('');
  const [selectedAllocId, setSelectedAllocId] = useState<string>('');
  const [selectedRealizationId, setSelectedRealizationId] = useState<string>('');

  // Custom slide creation state
  const [newCustomTitle, setNewCustomTitle] = useState('');
  const [newCustomSubtitle, setNewCustomSubtitle] = useState('');
  const [newCustomNotes, setNewCustomNotes] = useState('');
  const [newCustomImage, setNewCustomImage] = useState<string | undefined>(undefined);

  // Real-time Map & Wage Advance state
  const [mapPoints, setMapPoints] = useState<MapPoint[]>(() => loadCachedMapPoints());
  const [mapTracks, setMapTracks] = useState<MapTrack[]>(() => loadCachedMapTracks());
  const [subscribedWageAdvances, setSubscribedWageAdvances] = useState<WageAdvance[]>([]);

  const logoInputRef = useRef<HTMLInputElement>(null);
  const slideImageInputRef = useRef<HTMLInputElement>(null);
  const customImageInputRef = useRef<HTMLInputElement>(null);

  // Load PT. Sapta Manunggal Karya company logo (matching As-Built Drawing Etiket)
  useEffect(() => {
    let active = true;
    imageSrcToPngDataUrl(companyLogoPng, 480)
      .then((dataUrl) => {
        if (active) setDefaultLogoDataUrl(dataUrl);
      })
      .catch(() => {
        // Fallback smoothly if unavailable
      });
    return () => {
      active = false;
    };
  }, []);

  const effectiveLogoDataUrl = logoDisabled ? undefined : logoDataUrl || defaultLogoDataUrl;

  useEffect(() => {
    const unsubPts = subscribeMapPoints((pts) => setMapPoints(pts));
    const unsubTrk = subscribeMapTracks((trks) => setMapTracks(trks));
    const unsubAdv = subscribeWageAdvances((advs) => setSubscribedWageAdvances(advs));
    return () => {
      unsubPts();
      unsubTrk();
      unsubAdv();
    };
  }, []);

  const wageAdvances =
    subscribedWageAdvances.length > 0 ? subscribedWageAdvances : propWageAdvances;

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          selectedSlides,
          theme,
          brandingColors,
          companyName,
          divisionName,
          footerText,
          logoDataUrl,
          logoDisabled,
          overrides,
          customSlides,
        })
      );
    } catch {
      // Ignore quota errors
    }
  }, [
    selectedSlides,
    theme,
    brandingColors,
    companyName,
    divisionName,
    footerText,
    logoDataUrl,
    logoDisabled,
    overrides,
    customSlides,
  ]);

  // Filter all operational datasets by selectedSpbjId
  const scoped = useMemo(() => {
    const isAll = selectedSpbjId === 'ALL';
    const matchSpbj = (sid?: string) => isAll || sid === selectedSpbjId;
    const spbjObj = spbjList.find((s) => s.id === selectedSpbjId);
    const matchingProjectIds = new Set(
      spbjObj
        ? projects
            .filter(
              (p) =>
                p.name.toLowerCase().includes(spbjObj.projectName.slice(0, 12).toLowerCase()) ||
                spbjObj.projectName.toLowerCase().includes(p.name.slice(0, 12).toLowerCase())
            )
            .map((p) => p.id)
        : projects.map((p) => p.id)
    );

    return {
      spbjObj,
      scopeLabel: isAll
        ? `Semua SPBJ (${spbjList.length} Kontrak)`
        : `${spbjObj?.spbjNumber || 'SPBJ'} · ${spbjObj?.up3Name || ''}`,
      spbjList: isAll ? spbjList : spbjList.filter((s) => s.id === selectedSpbjId),
      workPreparations: workPreparations.filter((w) => matchSpbj(w.spbjId)),
      tasks: isAll
        ? tasks
        : tasks.filter((t) => matchingProjectIds.size === 0 || matchingProjectIds.has(t.projectId)),
      boqItems: boqItems.filter((b) => matchSpbj(b.spbjId)),
      manualJobCalculations: manualJobCalculations.filter((m) => matchSpbj(m.spbjId)),
      materialAllocations: materialAllocations.filter((m) => matchSpbj(m.spbjId)),
      materialPickups: materialPickups.filter((m) => matchSpbj(m.spbjId)),
      materialFiles: materialFiles.filter((m) => matchSpbj(m.spbjId)),
      mandors: isAll
        ? mandors
        : mandors.filter(
            (m) => matchingProjectIds.size === 0 || matchingProjectIds.has(m.projectId)
          ),
      mduMaterials: mduMaterials.filter((m) => matchSpbj(m.spbjId)),
      nonMduMaterials: nonMduMaterials.filter((m) => matchSpbj(m.spbjId)),
      bongkarMaterials: bongkarMaterials.filter((b) => matchSpbj(b.spbjId)),
      manpowerList: manpowerList.filter((mp) => matchSpbj(mp.spbjId)),
      bopItems: bopItems.filter((b) => matchSpbj(b.spbjId)),
      logisticsLaborCosts: logisticsLaborCosts.filter((c) => matchSpbj(c.spbjId)),
      wageAdvances: wageAdvances.filter((w) => matchSpbj(w.spbjId)),
      operationalPmItems: operationalPmItems.filter((o) => matchSpbj(o.spbjId)),
      companyVehicles: companyVehicles.filter((v) => matchSpbj(v.spbjId)),
      leaseVehicles: leaseVehicles.filter((v) => matchSpbj(v.spbjId)),
      emergencyWorks: emergencyWorks.filter((e) => matchSpbj(e.spbjId)),
      equipment: isAll
        ? equipment
        : equipment.filter(
            (eq) =>
              !eq.currentProjectId ||
              matchingProjectIds.size === 0 ||
              matchingProjectIds.has(eq.currentProjectId)
          ),
      workers: isAll
        ? workers
        : workers.filter(
            (w) => matchingProjectIds.size === 0 || matchingProjectIds.has(w.projectId)
          ),
      attendanceLog: isAll
        ? attendanceLog
        : attendanceLog.filter(
            (a) => matchingProjectIds.size === 0 || matchingProjectIds.has(a.projectId)
          ),
      locationTags: locationTags.filter((l) => matchSpbj(l.spbjId)),
      workRealizations: workRealizations.filter((r) => matchSpbj(r.spbjId)),
      sCurveProjects: sCurveProjects.filter((s) => matchSpbj(s.spbjId)),
      planItems: isAll
        ? planItems
        : planItems.filter(
            (pl) => matchingProjectIds.size === 0 || matchingProjectIds.has(pl.projectId)
          ),
      asbuiltDrawings: asbuiltDrawings.filter((d) => matchSpbj(d.spbjId)),
      mapPoints: mapPoints.filter((p) => matchSpbj(p.spbjId)),
      mapTracks: mapTracks.filter((t) => matchSpbj(t.spbjId)),
    };
  }, [
    selectedSpbjId,
    spbjList,
    workPreparations,
    projects,
    tasks,
    boqItems,
    manualJobCalculations,
    materialAllocations,
    materialPickups,
    materialFiles,
    mandors,
    mduMaterials,
    nonMduMaterials,
    bongkarMaterials,
    manpowerList,
    bopItems,
    logisticsLaborCosts,
    wageAdvances,
    operationalPmItems,
    companyVehicles,
    leaseVehicles,
    emergencyWorks,
    equipment,
    workers,
    attendanceLog,
    locationTags,
    workRealizations,
    sCurveProjects,
    planItems,
    asbuiltDrawings,
    mapPoints,
    mapTracks,
  ]);

  // Item count badge per menu ID for the Menu & Sub-Menu Dock
  const menuCountMap = useMemo<Record<PresentationMenuId, string>>(() => {
    const angkutanCount = scoped.logisticsLaborCosts.filter((c) => c.type === 'Angkutan').length;
    const buruhCount = scoped.logisticsLaborCosts.filter((c) => c.type === 'Buruh').length;
    return {
      cover: `${selectedSlides.length} Slide`,
      spbj: `${scoped.spbjList.length}`,
      persiapan: `${scoped.workPreparations.length}`,
      boq: `${scoped.boqItems.length}`,
      perhitungan_manual: `${scoped.manualJobCalculations.length}`,
      alokasi_material: `${scoped.materialAllocations.length}`,
      pengambilan_material: `${scoped.materialPickups.length}`,
      file_material: `${scoped.materialFiles.length}`,
      alat_kerja: `${scoped.equipment.length}`,
      monitoring_apd: `${scoped.workers.length}`,
      material_mdu: `${scoped.mduMaterials.length}`,
      material_nonmdu: `${scoped.nonMduMaterials.length}`,
      material_bongkar: `${scoped.bongkarMaterials.length}`,
      mandor: `${scoped.mandors.length}`,
      bop_angkutan: `${angkutanCount}`,
      bop_buruh: `${buruhCount}`,
      bop_panjar: `${scoped.wageAdvances.length}`,
      bop_operasional: `${scoped.bopItems.length}`,
      bop_sewa_mobil: `${scoped.leaseVehicles.length}`,
      operasional_pm: `${scoped.operationalPmItems.length}`,
      monitoring_realisasi: `${scoped.workRealizations.length || scoped.tasks.length}`,
      monitoring_kurva_s: `${scoped.sCurveProjects.length}`,
      monitoring_timeline: `${scoped.planItems.length}`,
      map_maker: `${scoped.mapPoints.length}`,
      tagging_lokasi: `${scoped.locationTags.length}`,
      asbuilt_drawing: `${scoped.asbuiltDrawings.length}`,
      warehouse_ambon: '4 SKU',
      warehouse_tual: '4 SKU',
      kendaraan: `${scoped.companyVehicles.length}`,
      emergency: `${scoped.emergencyWorks.length}`,
    };
  }, [scoped, selectedSlides.length]);

  useEffect(() => {
    if (currentSlide >= selectedSlides.length) {
      setCurrentSlide(Math.max(0, selectedSlides.length - 1));
    }
  }, [selectedSlides.length, currentSlide]);

  useEffect(() => {
    if (!isPlaying || selectedSlides.length <= 1) return;
    const id = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % selectedSlides.length);
    }, 6500);
    return () => clearInterval(id);
  }, [isPlaying, selectedSlides.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') {
        setCurrentSlide((p) => (p + 1) % Math.max(1, selectedSlides.length));
      } else if (e.key === 'ArrowLeft') {
        setCurrentSlide((p) => (p - 1 + selectedSlides.length) % Math.max(1, selectedSlides.length));
      } else if (e.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen, selectedSlides.length]);

  const activeSlideId = selectedSlides[currentSlide] || 'cover';

  const getSlideMeta = (slideId: PresentationSlideId) => {
    const custom = customSlides.find((c) => c.id === slideId);
    if (custom) {
      return {
        label: custom.label,
        defaultTitle: custom.title,
        defaultSubtitle: custom.subtitle,
        isCustom: true,
        customItem: custom,
      };
    }
    const menuMeta = PRESENTATION_MENUS.find((m) => m.id === slideId);
    return {
      label: menuMeta?.label || 'Slide',
      defaultTitle: menuMeta?.slideTitle || 'Laporan Proyek',
      defaultSubtitle: menuMeta?.subtitle || '',
      isCustom: false,
      customItem: undefined,
    };
  };

  // Click a Menu or Sub-Menu in the Dock: ensure it's in selectedSlides and jump immediately to it!
  const handleDockMenuClick = (menuId: PresentationMenuId) => {
    setViewMode('studio');
    const existingIdx = selectedSlides.indexOf(menuId);
    if (existingIdx >= 0) {
      setCurrentSlide(existingIdx);
      return;
    }
    const nextSlides = [...selectedSlides, menuId];
    setSelectedSlides(nextSlides);
    setCurrentSlide(nextSlides.length - 1);
  };

  const toggleSlideSelection = (id: PresentationSlideId) => {
    setSelectedSlides((prev) => {
      if (prev.includes(id)) {
        if (prev.length <= 1) return prev;
        return prev.filter((item) => item !== id);
      }
      return [...prev, id];
    });
  };

  const moveSlideOrder = (idx: number, direction: -1 | 1) => {
    setSelectedSlides((prev) => {
      const target = idx + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
    setCurrentSlide((prev) => {
      if (prev === idx) return idx + direction;
      if (prev === idx + direction) return idx;
      return prev;
    });
  };

  const selectAllMenus = () => {
    const customIds = customSlides.map((c) => c.id);
    setSelectedSlides([...ALL_MENU_IDS, ...customIds]);
  };

  const updateOverride = (slideId: PresentationSlideId, patch: Partial<SlideOverride>) => {
    setOverrides((prev) => ({
      ...prev,
      [slideId]: { ...(prev[slideId] || {}), ...patch },
    }));
  };

  const resetSlideOverride = (slideId: PresentationSlideId) => {
    setOverrides((prev) => {
      const next = { ...prev };
      delete next[slideId];
      return next;
    });
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const pngUrl = await fileToPngDataUrl(file, 480);
      setLogoDataUrl(pngUrl);
      setLogoDisabled(false);
    } catch (err) {
      setExportMessage(err instanceof Error ? err.message : 'Gagal memuat logo.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSlideImageUpload = async (
    slideId: PresentationSlideId,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const pngUrl = await fileToPngDataUrl(file, 720);
      updateOverride(slideId, { imageDataUrl: pngUrl });
    } catch (err) {
      setExportMessage(err instanceof Error ? err.message : 'Gagal memuat gambar slide.');
    } finally {
      e.target.value = '';
    }
  };

  const handleCustomImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const pngUrl = await fileToPngDataUrl(file, 720);
      setNewCustomImage(pngUrl);
    } catch (err) {
      setExportMessage(err instanceof Error ? err.message : 'Gagal memuat foto slide.');
    } finally {
      e.target.value = '';
    }
  };

  const handleAddCustomSlide = () => {
    if (!newCustomTitle.trim()) return;
    const id = `custom_${Date.now()}` as `custom_${string}`;
    const item: CustomSlideItem = {
      id,
      label: newCustomTitle.trim().slice(0, 28),
      title: newCustomTitle.trim(),
      subtitle: newCustomSubtitle.trim() || 'Informasi & Dokumentasi Proyek',
      bodyNotes: newCustomNotes.trim(),
      imageDataUrl: newCustomImage,
    };
    setCustomSlides((prev) => [...prev, item]);
    setSelectedSlides((prev) => {
      const next = [...prev, id];
      setCurrentSlide(next.length - 1);
      return next;
    });
    setNewCustomTitle('');
    setNewCustomSubtitle('');
    setNewCustomNotes('');
    setNewCustomImage(undefined);
    setShowCustomModal(false);
    setViewMode('studio');
  };

  const handleDeleteCustomSlide = (id: `custom_${string}`) => {
    setCustomSlides((prev) => prev.filter((c) => c.id !== id));
    setSelectedSlides((prev) => {
      const filtered = prev.filter((s) => s !== id);
      return filtered.length > 0 ? filtered : ['cover'];
    });
  };

  const deckPayload: PresentationDeckData = useMemo(
    () => ({
      scopeLabel: scoped.scopeLabel,
      deckTitle:
        overrides.cover?.title?.trim() || 'Laporan Eksekutif Monitoring Proyek ME',
      deckSubtitle:
        overrides.cover?.subtitle?.trim() ||
        'Ringkasan Utama & Key Performance Indicator Proyek',
      brandName: `${companyName} · ${divisionName}`,
      logoDataUrl: effectiveLogoDataUrl,
      footerNote: footerText,
      brandingColors,
      slideOverrides: overrides,
      customSlides,
      spbjList: scoped.spbjList,
      workPreparations: scoped.workPreparations,
      tasks: scoped.tasks,
      boqItems: scoped.boqItems,
      manualJobCalculations: scoped.manualJobCalculations,
      materialAllocations: scoped.materialAllocations,
      materialPickups: scoped.materialPickups,
      materialFiles: scoped.materialFiles,
      mandors: scoped.mandors,
      mduMaterials: scoped.mduMaterials,
      nonMduMaterials: scoped.nonMduMaterials,
      bongkarMaterials: scoped.bongkarMaterials,
      manpowerList: scoped.manpowerList,
      bopItems: scoped.bopItems,
      logisticsLaborCosts: scoped.logisticsLaborCosts,
      wageAdvances: scoped.wageAdvances,
      operationalPmItems: scoped.operationalPmItems,
      companyVehicles: scoped.companyVehicles,
      leaseVehicles: scoped.leaseVehicles,
      emergencyWorks: scoped.emergencyWorks,
      equipment: scoped.equipment,
      workers: scoped.workers,
      attendanceLog: scoped.attendanceLog,
      locationTags: scoped.locationTags,
      workRealizations: scoped.workRealizations,
      sCurveProjects: scoped.sCurveProjects,
      planItems: scoped.planItems,
      asbuiltDrawings: scoped.asbuiltDrawings,
      mapPoints: scoped.mapPoints,
      mapTracks: scoped.mapTracks,
    }),
    [
      scoped,
      companyName,
      divisionName,
      footerText,
      effectiveLogoDataUrl,
      brandingColors,
      overrides,
      customSlides,
    ]
  );

  const slideRenderData: SlideRenderData = useMemo(
    () => ({
      ...scoped,
      projects,
      companyName,
      divisionName,
      effectiveLogoDataUrl,
    }),
    [scoped, projects, companyName, divisionName, effectiveLogoDataUrl]
  );

  const handleDownloadPpt = async () => {
    setIsExportingPpt(true);
    setExportMessage(null);
    try {
      const fileName = await exportPresentationToPptx(deckPayload, selectedSlides, theme);
      setExportMessage(`File PowerPoint "${fileName}" (${selectedSlides.length} slide) berhasil diunduh.`);
      setTimeout(() => setExportMessage(null), 5000);
    } catch (err) {
      setExportMessage(err instanceof Error ? err.message : 'Gagal membuat file .pptx.');
    } finally {
      setIsExportingPpt(false);
    }
  };

  const handleDownloadPdf = async () => {
    setIsExportingPdf(true);
    setExportMessage(null);
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();
      const isLight = theme === 'light';

      const primaryRgb = hexToRgbTuple(brandingColors.primaryColor, [30, 58, 95]);
      const accentRgb = hexToRgbTuple(brandingColors.accentColor, [15, 118, 110]);
      const headerLightText = !isHexLight(brandingColors.primaryColor);
      const bgColor: [number, number, number] = isLight ? [248, 250, 252] : [15, 23, 42];
      const textMain: [number, number, number] = isLight ? [15, 23, 42] : [241, 245, 249];
      const textMuted: [number, number, number] = isLight ? [100, 116, 139] : [148, 163, 184];

      selectedSlides.forEach((slideId, idx) => {
        if (idx > 0) doc.addPage();
        doc.setFillColor(...bgColor);
        doc.rect(0, 0, pageW, pageH, 'F');

        doc.setFillColor(...primaryRgb);
        doc.rect(0, 0, pageW, 20, 'F');
        doc.setFillColor(...accentRgb);
        doc.rect(0, 20, pageW, 1.4, 'F');

        if (effectiveLogoDataUrl) {
          try {
            doc.setFillColor(255, 255, 255);
            doc.roundedRect(8, 3.2, 22, 13.6, 1.8, 1.8, 'F');
            doc.addImage(effectiveLogoDataUrl, 'PNG', 9.2, 4.2, 19.6, 11.6);
          } catch {
            // Skip invalid image
          }
        }

        const meta = getSlideMeta(slideId);
        const ov = overrides[slideId] || {};
        const title = ov.title?.trim() || meta.defaultTitle;
        const subtitle = ov.subtitle?.trim() || meta.defaultSubtitle;
        const titleX = effectiveLogoDataUrl ? 34 : 10;

        doc.setTextColor(
          headerLightText ? 255 : 15,
          headerLightText ? 255 : 23,
          headerLightText ? 255 : 42
        );
        doc.setFontSize(13);
        doc.setFont('helvetica', 'bold');
        doc.text(title, titleX, 10.5);
        doc.setFontSize(8.5);
        doc.setFont('helvetica', 'normal');
        doc.text(`${subtitle} · ${scoped.scopeLabel}`, titleX, 16);

        let curY = 29;
        const tableTheme = isLight ? 'grid' : 'plain';
        const headStyles = { fillColor: primaryRgb, textColor: 255, fontSize: 8.5 };
        const bodyFill: [number, number, number] = isLight ? [255, 255, 255] : [30, 41, 59];
        const bodyStyles = {
          textColor: textMain,
          fillColor: bodyFill,
          fontSize: 8,
        };

        const notesText = (ov.bodyNotes || meta.customItem?.bodyNotes || '').trim();
        if (notesText) {
          const lines = notesText.split('\n').filter(Boolean).slice(0, 5);
          doc.setFontSize(9);
          doc.setTextColor(...textMain);
          lines.forEach((ln) => {
            doc.text(`• ${ln}`, 12, curY);
            curY += 5.2;
          });
          curY += 2;
        }

        const imgData = ov.imageDataUrl || meta.customItem?.imageDataUrl;
        if (imgData && (ov.hideDataVisuals || meta.isCustom)) {
          try {
            doc.addImage(imgData, 'PNG', pageW - 92, 28, 80, 54);
          } catch {
            // ignore
          }
        }

        if (!ov.hideDataVisuals && !meta.isCustom) {
          if (slideId === 'cover') {
            autoTable(doc, {
              startY: curY,
              head: [['Metrik Utama', 'Nilai / Total', 'Keterangan']],
              body: [
                ['Kontrak SPBJ', `${scoped.spbjList.length} SPBJ`, `${scoped.workPreparations.length} persiapan pekerjaan`],
                ['Nilai BOQ vs Realisasi', formatRupiah(scoped.boqItems.reduce((a, b) => a + b.totalPrice, 0)), `Realisasi: ${formatRupiah(scoped.boqItems.reduce((a, b) => a + b.realizedPrice, 0))}`],
                ['Operasional PM & BOP', `${scoped.operationalPmItems.length} Kas PM / ${scoped.bopItems.length} BOP`, `${scoped.wageAdvances.length} Panjar Mandor`],
                ['Peta GPS & As-Built', `${scoped.mapPoints.length} Titik / ${scoped.asbuiltDrawings.length} Sheet`, `${scoped.mandors.length} Mandor · ${scoped.manpowerList.length} Man Power`],
              ],
              theme: tableTheme,
              headStyles,
              bodyStyles,
            });
          } else if (slideId === 'spbj') {
            autoTable(doc, {
              startY: curY,
              head: [['No. SPBJ', 'UP3', 'Pekerjaan', 'Nilai', 'Status']],
              body: scoped.spbjList.slice(0, 10).map((s) => [s.spbjNumber, s.up3Name, s.projectName, s.contractValue, s.status]),
              theme: tableTheme,
              headStyles,
              bodyStyles,
            });
          } else if (slideId === 'persiapan') {
            autoTable(doc, {
              startY: curY,
              head: [['No. SPBJ', 'Pekerjaan', 'Lokasi', 'Mandor', 'MDU', 'Status']],
              body: scoped.workPreparations.slice(0, 10).map((w) => [w.spbjNumber, w.jobName, w.workLocation, w.mandorName, w.mduAvailability, w.readinessStatus]),
              theme: tableTheme,
              headStyles,
              bodyStyles,
            });
          } else if (slideId === 'boq') {
            autoTable(doc, {
              startY: curY,
              head: [['Kategori', 'Uraian Pekerjaan', 'Vol Kontrak', 'Realisasi', 'Nilai Kontrak', 'Nilai Realisasi']],
              body: scoped.boqItems.slice(0, 10).map((b) => [b.category, b.materialOrWork, `${b.contractVolume} ${b.unit}`, `${b.realizedVolume} ${b.unit}`, formatRupiah(b.totalPrice), formatRupiah(b.realizedPrice)]),
              theme: tableTheme,
              headStyles,
              bodyStyles,
            });
          } else if (slideId === 'perhitungan_manual') {
            const c = scoped.manualJobCalculations[0];
            autoTable(doc, {
              startY: curY,
              head: [['Material', 'Satuan', 'Kontrak', 'Terpasang', 'Selisih']],
              body: (c?.items || []).slice(0, 10).map((it) => [it.materialName, it.unit, String(it.contractQty), String(it.installedQty), String(it.contractQty - it.installedQty)]),
              theme: tableTheme,
              headStyles,
              bodyStyles,
            });
          } else if (slideId === 'alokasi_material') {
            const sh = scoped.materialAllocations[0];
            autoTable(doc, {
              startY: curY,
              head: [['Kategori', 'Material', 'Satuan', 'Total Alokasi']],
              body: (sh?.rows || []).slice(0, 10).map((r) => [r.category, r.materialName, r.unit, String(r.manualGrandTotal ?? Object.values(r.rabValues || {}).reduce((a, b) => a + Number(b || 0), 0))]),
              theme: tableTheme,
              headStyles,
              bodyStyles,
            });
          } else if (slideId === 'pengambilan_material') {
            autoTable(doc, {
              startY: curY,
              head: [['Tanggal', 'Kode/No. Dok', 'Gudang', 'Lokasi', 'Penerima']],
              body: scoped.materialPickups.slice(0, 10).map((p) => [p.pickupDate, `${p.docCode} ${p.documentNumber}`, p.warehouseName, p.locationName, p.receiverName]),
              theme: tableTheme,
              headStyles,
              bodyStyles,
            });
          } else if (slideId === 'file_material') {
            autoTable(doc, {
              startY: curY,
              head: [['Tanggal', 'Judul Dokumen', 'Kategori', 'Tipe', 'Pengunggah']],
              body: scoped.materialFiles.slice(0, 10).map((f) => [f.uploadedDate, f.title, f.category, f.fileType.toUpperCase(), f.uploadedBy || '-']),
              theme: tableTheme,
              headStyles,
              bodyStyles,
            });
          } else if (slideId === 'operasional_pm') {
            autoTable(doc, {
              startY: curY,
              head: [['Tanggal', 'Uraian', 'Pekerjaan', 'Jenis', 'Nominal']],
              body: scoped.operationalPmItems.slice(0, 10).map((o) => [o.date, o.description, o.pekerjaan, o.type, formatRupiah(o.amount)]),
              theme: tableTheme,
              headStyles,
              bodyStyles,
            });
          } else if (slideId === 'bop_angkutan' || slideId === 'bop_buruh') {
            const t = slideId === 'bop_angkutan' ? 'Angkutan' : 'Buruh';
            autoTable(doc, {
              startY: curY,
              head: [['Tanggal', 'Kategori', 'Uraian', 'Biaya', 'Status']],
              body: scoped.logisticsLaborCosts.filter((c) => c.type === t).slice(0, 10).map((c) => [c.date, c.category, c.description, formatRupiah(c.amount), c.status]),
              theme: tableTheme,
              headStyles,
              bodyStyles,
            });
          } else if (slideId === 'bop_panjar') {
            autoTable(doc, {
              startY: curY,
              head: [['Tanggal', 'Mandor', 'Uraian', 'Nominal', 'Status']],
              body: scoped.wageAdvances.slice(0, 10).map((w) => [w.date, w.mandorName, w.description, formatRupiah(w.amount), w.status]),
              theme: tableTheme,
              headStyles,
              bodyStyles,
            });
          } else if (slideId === 'bop_operasional') {
            autoTable(doc, {
              startY: curY,
              head: [['Voucher', 'Tanggal', 'Kategori', 'Uraian', 'Biaya']],
              body: scoped.bopItems.slice(0, 10).map((b) => [b.voucherNumber, b.date, b.category, b.description, formatRupiah(b.amount)]),
              theme: tableTheme,
              headStyles,
              bodyStyles,
            });
          } else if (slideId === 'bop_sewa_mobil' || slideId === 'kendaraan') {
            autoTable(doc, {
              startY: curY,
              head: [['No. Polisi', 'Unit / Tipe', 'Driver / Vendor', 'Status']],
              body: [
                ...scoped.companyVehicles.map((v) => [v.plateNumber, v.vehicleName, v.driverName, v.status]),
                ...scoped.leaseVehicles.map((v) => [v.plateNumber, v.vehicleType, `${v.vendorName} (${formatRupiah(v.monthlyRate)}/bln)`, v.status]),
              ].slice(0, 10),
              theme: tableTheme,
              headStyles,
              bodyStyles,
            });
          } else if (slideId === 'monitoring_kurva_s') {
            const p = scoped.sCurveProjects[0];
            autoTable(doc, {
              startY: curY,
              head: [['Item Pekerjaan', 'Satuan', 'Volume', 'Bobot (%)']],
              body: (p?.items || []).slice(0, 10).map((it) => [it.itemName, it.unit, String(it.contractVolume), `${it.weightPercent}%`]),
              theme: tableTheme,
              headStyles,
              bodyStyles,
            });
          } else if (slideId === 'monitoring_timeline') {
            autoTable(doc, {
              startY: curY,
              head: [['Tanggal', 'Proyek', 'Kegiatan', 'Status']],
              body: scoped.planItems.slice(0, 10).map((pl) => [pl.date, pl.projectName, pl.description, pl.status]),
              theme: tableTheme,
              headStyles,
              bodyStyles,
            });
          } else if (slideId === 'monitoring_realisasi') {
            const r = scoped.workRealizations[0];
            autoTable(doc, {
              startY: curY,
              head: [['Uraian', 'Rencana', 'Realisasi', 'Capaian (%)']],
              body: (r?.rows || []).slice(0, 10).map((row) => [row.description, `${row.plannedVolume} ${row.unit}`, `${row.realizedVolume} ${row.unit}`, `${row.plannedVolume > 0 ? ((row.realizedVolume / row.plannedVolume) * 100).toFixed(1) : '0.0'}%`]),
              theme: tableTheme,
              headStyles,
              bodyStyles,
            });
          } else if (slideId === 'asbuilt_drawing') {
            autoTable(doc, {
              startY: curY,
              head: [['Judul Gambar', 'Lokasi', 'Digambar', 'Tiang/Gardu', 'Kabel', 'Topang']],
              body: scoped.asbuiltDrawings.slice(0, 10).map((d) => [d.drawingTitle || d.sheetTitle, d.locationName, d.drawnBy, String(d.nodes.length), String(d.lines.length), String(d.stays.length)]),
              theme: tableTheme,
              headStyles,
              bodyStyles,
            });
          } else if (slideId === 'material_mdu' || slideId === 'material_nonmdu') {
            const src = slideId === 'material_mdu' ? scoped.mduMaterials : scoped.nonMduMaterials;
            autoTable(doc, {
              startY: curY,
              head: [['Kategori', 'Uraian Material', 'Volume', 'Satuan']],
              body: src.slice(0, 12).map((m) => [m.category, m.material, m.quantity, m.unit]),
              theme: tableTheme,
              headStyles,
              bodyStyles,
            });
          } else if (slideId === 'material_bongkar') {
            autoTable(doc, {
              startY: curY,
              head: [['Material Bongkar', 'Gudang', 'Volume', 'Kondisi']],
              body: scoped.bongkarMaterials.slice(0, 10).map((b) => [b.materialName, b.warehouseLocation, `${b.volumeBongkar} ${b.unit}`, b.condition]),
              theme: tableTheme,
              headStyles,
              bodyStyles,
            });
          } else if (slideId === 'mandor') {
            autoTable(doc, {
              startY: curY,
              head: [['Nama Mandor', 'Subkontraktor', 'Lokasi Kerja', 'Anggota', 'Status']],
              body: scoped.mandors.slice(0, 10).map((m) => [m.name, m.subcontractorTeam, m.workLocation, `${m.workerCount} Org`, m.status]),
              theme: tableTheme,
              headStyles,
              bodyStyles,
            });
          } else if (slideId === 'alat_kerja' || slideId === 'monitoring_apd') {
            autoTable(doc, {
              startY: curY,
              head: [['Kode', 'Nama Alat / Teknisi', 'Kategori / Keahlian', 'Status']],
              body:
                slideId === 'alat_kerja'
                  ? scoped.equipment.slice(0, 10).map((eq) => [eq.code, eq.name, eq.category, eq.status])
                  : scoped.workers.slice(0, 10).map((w) => [w.nip, w.name, w.role, w.ppeVerified ? 'APD Lengkap' : 'Perlu Cek']),
              theme: tableTheme,
              headStyles,
              bodyStyles,
            });
          } else if (slideId === 'map_maker' || slideId === 'tagging_lokasi') {
            autoTable(doc, {
              startY: curY,
              head: [['Kategori / Tipe', 'Nama Lokasi / Titik', 'Koordinat / Jarak', 'Status']],
              body:
                slideId === 'tagging_lokasi'
                  ? scoped.locationTags.slice(0, 10).map((t) => [t.type, t.name, `${t.lat.toFixed(5)}, ${t.lng.toFixed(5)}`, t.status])
                  : [
                      ...scoped.mapPoints.slice(0, 7).map((pt) => [pt.category || 'Waypoint', pt.name, `${pt.lat.toFixed(5)}, ${pt.lng.toFixed(5)}`, 'GPS']),
                      ...scoped.mapTracks.slice(0, 3).map((tr) => [tr.type, tr.name, formatDistance(tr.distanceMeters), 'Track']),
                    ],
              theme: tableTheme,
              headStyles,
              bodyStyles,
            });
          } else if (slideId === 'emergency') {
            autoTable(doc, {
              startY: curY,
              head: [['Tiket', 'Lokasi', 'Mandor', 'Keterangan', 'Status']],
              body: scoped.emergencyWorks.slice(0, 10).map((e) => [e.ticketNumber, e.locationName, e.mandorName, e.description, e.status]),
              theme: tableTheme,
              headStyles,
              bodyStyles,
            });
          }
        }

        doc.setFontSize(8);
        doc.setTextColor(...textMuted);
        doc.text(`${footerText} · ${companyName}`, 10, pageH - 6);
        doc.setTextColor(...accentRgb);
        doc.text(`Slide ${idx + 1} / ${selectedSlides.length}`, pageW - 10, pageH - 6, { align: 'right' });
      });

      const fileName = `Presentasi_ME_SMK_${new Date().toISOString().slice(0, 10)}.pdf`;
      await exportPdfCrossPlatform(doc, fileName);
      setExportMessage(`File PDF "${fileName}" berhasil diunduh.`);
      setTimeout(() => setExportMessage(null), 5000);
    } catch (err) {
      setExportMessage(err instanceof Error ? err.message : 'Gagal membuat file PDF.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const renderLivePaperSheet = (slideId: PresentationSlideId, slideIndex: number) => {
    const isLight = theme === 'light';
    const meta = getSlideMeta(slideId);
    const ov = overrides[slideId] || {};
    const displayTitle = ov.title?.trim() || meta.defaultTitle;
    const displaySubtitle = ov.subtitle?.trim() || meta.defaultSubtitle;
    const bodyNotes = ov.bodyNotes ?? meta.customItem?.bodyNotes ?? '';
    const hideDataVisuals = Boolean(ov.hideDataVisuals);
    const imageDataUrl = ov.imageDataUrl ?? meta.customItem?.imageDataUrl;
    const headerLightText = !isHexLight(brandingColors.primaryColor);

    const Icon = !meta.isCustom
      ? MENU_ICON_MAP[slideId as PresentationMenuId] || FileText
      : Sparkles;

    return (
      <div
        className={`relative rounded-2xl border overflow-hidden shadow-lg transition-colors flex flex-col justify-between ${
          isLight
            ? 'bg-slate-50 border-slate-200 text-slate-900'
            : 'bg-slate-900 border-slate-700 text-slate-100'
        }`}
        style={{ minHeight: isFullscreen ? '78vh' : '540px' }}
      >
        {/* Top Branded Header Bar */}
        <div
          className="relative z-10 px-5 py-3 flex items-center justify-between gap-4 border-b"
          style={{
            backgroundColor: brandingColors.primaryColor,
            borderBottomColor: brandingColors.accentColor,
            borderBottomWidth: '3px',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            {effectiveLogoDataUrl ? (
              <div className="h-10 px-2 rounded-lg bg-white border border-slate-200 shadow-xs flex items-center justify-center shrink-0">
                <img
                  src={effectiveLogoDataUrl}
                  alt={companyName}
                  className="max-h-7 w-auto object-contain"
                />
              </div>
            ) : (
              <div
                className="p-2 rounded-lg shrink-0"
                style={{ backgroundColor: brandingColors.accentColor }}
              >
                <Icon className="w-5 h-5 text-white" />
              </div>
            )}
            <div className="min-w-0">
              <p
                className={`text-[10px] font-semibold uppercase tracking-wider truncate ${
                  headerLightText ? 'text-white/80' : 'text-slate-700'
                }`}
              >
                Slide {slideIndex + 1} dari {selectedSlides.length} · {meta.label}
              </p>
              <h3
                className={`text-sm lg:text-base font-extrabold truncate ${
                  headerLightText ? 'text-white' : 'text-slate-900'
                }`}
              >
                {displayTitle}
              </h3>
            </div>
          </div>

          <div className="text-right shrink-0 hidden sm:block">
            <p
              className={`text-[11px] font-bold truncate max-w-[230px] ${
                headerLightText ? 'text-white' : 'text-slate-900'
              }`}
            >
              {companyName}
            </p>
            <p
              className={`text-[10px] truncate max-w-[230px] ${
                headerLightText ? 'text-white/75' : 'text-slate-600'
              }`}
            >
              {scoped.scopeLabel}
            </p>
          </div>
        </div>

        {/* Slide Body Content */}
        <div className="relative z-10 flex-1 p-5 flex flex-col justify-center">
          <PresentationSlideBody
            slideId={slideId}
            customSlide={meta.customItem}
            displayTitle={displayTitle}
            displaySubtitle={displaySubtitle}
            bodyNotes={bodyNotes}
            hideDataVisuals={hideDataVisuals}
            imageDataUrl={imageDataUrl}
            isLight={isLight}
            accentColor={brandingColors.accentColor}
            secondaryColor={brandingColors.secondaryColor}
            data={slideRenderData}
            selectedSlides={selectedSlides}
            interactive={{
              selectedAsbuiltId,
              onSelectAsbuiltId: setSelectedAsbuiltId,
              selectedSCurveId,
              onSelectSCurveId: setSelectedSCurveId,
              selectedManualCalcId,
              onSelectManualCalcId: setSelectedManualCalcId,
              selectedAllocId,
              onSelectAllocId: setSelectedAllocId,
              selectedRealizationId,
              onSelectRealizationId: setSelectedRealizationId,
              onJumpToSlide: (id) => {
                const idx = selectedSlides.indexOf(id);
                if (idx >= 0) setCurrentSlide(idx);
              },
            }}
          />
        </div>

        {/* Bottom Footer */}
        <div
          className={`relative z-10 px-5 py-2.5 border-t flex items-center justify-between text-[10px] ${
            isLight
              ? 'border-slate-200 bg-white/90 text-slate-500'
              : 'border-slate-800 bg-slate-950/60 text-slate-400'
          }`}
        >
          <span className="truncate font-medium">
            {footerText} · {companyName}
          </span>
          <span className="font-bold shrink-0" style={{ color: brandingColors.accentColor }}>
            Slide {slideIndex + 1} / {selectedSlides.length}
          </span>
        </div>
      </div>
    );
  };

  const activeMeta = getSlideMeta(activeSlideId);
  const activeOverride = overrides[activeSlideId] || {};

  return (
    <div className={isFullscreen ? 'fixed inset-0 z-50 bg-slate-900 p-4 overflow-y-auto' : 'space-y-4'}>
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {effectiveLogoDataUrl ? (
            <div className="h-10 px-2 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0">
              <img src={effectiveLogoDataUrl} alt="Logo" className="h-7 w-auto object-contain" />
            </div>
          ) : (
            <div className="p-2.5 rounded-xl bg-teal-50 text-teal-700 border border-teal-200">
              <Presentation className="w-5 h-5" />
            </div>
          )}
          <div>
            <h1 className="text-base font-bold text-slate-900 leading-tight">
              Presentasi Dock & Live Paper Studio
            </h1>
            <p className="text-xs text-slate-500">
              Klik menu atau sub-menu di dock kiri untuk menampilkan slide data secara otomatis.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedSpbjId}
            onChange={(e) => setSelectedSpbjId(e.target.value)}
            className="text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-slate-700 outline-none focus:ring-2 focus:ring-teal-500"
          >
            <option value="ALL">Semua SPBJ ({spbjList.length} Kontrak)</option>
            {spbjList.map((s) => (
              <option key={s.id} value={s.id}>
                {s.spbjNumber} · {s.up3Name}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('studio')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                viewMode === 'studio' ? 'bg-white text-teal-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" /> Dock & Stage
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                viewMode === 'grid' ? 'bg-white text-teal-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Semua ({selectedSlides.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('setup')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                viewMode === 'setup' ? 'bg-white text-teal-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              <Palette className="w-3.5 h-3.5" /> Warna & Brand
            </button>
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-semibold ${
                theme === 'light' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
              }`}
            >
              <Sun className="w-3.5 h-3.5" /> Terang
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-semibold ${
                theme === 'dark' ? 'bg-slate-800 text-white shadow-xs' : 'text-slate-500'
              }`}
            >
              <Moon className="w-3.5 h-3.5" /> Gelap
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowSelectorModal(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" /> Pilih Slide ({selectedSlides.length})
          </button>

          <button
            type="button"
            onClick={() => setShowBrandingModal(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700"
          >
            <ImagePlus className="w-3.5 h-3.5" /> Logo
          </button>

          <button
            type="button"
            onClick={() => setShowCustomModal(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200"
          >
            <Plus className="w-3.5 h-3.5" /> Slide Kustom
          </button>

          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isPlaying ? 'Jeda' : 'Putar'}
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={isExportingPdf}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-700 hover:bg-slate-800 text-white disabled:opacity-50"
          >
            <FileDown className="w-3.5 h-3.5" /> {isExportingPdf ? '...' : 'PDF'}
          </button>

          <button
            type="button"
            onClick={handleDownloadPpt}
            disabled={isExportingPpt}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white shadow-xs disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" /> {isExportingPpt ? 'Memproses...' : 'Download PPT (.pptx)'}
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen((f) => !f)}
            className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
            title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {exportMessage && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium px-4 py-2.5 rounded-xl flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" /> {exportMessage}
          </span>
          <button
            type="button"
            onClick={() => setExportMessage(null)}
            className="text-emerald-700 hover:underline text-[11px]"
          >
            Tutup
          </button>
        </div>
      )}

      {/* SETUP VIEW */}
      {viewMode === 'setup' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Pengaturan Warna Natural & Identitas As-Built Logo</h2>
              <p className="text-xs text-slate-500">
                Sesuaikan skema warna yang tenang dan identitas perusahaan untuk Slide Stage, PDF, dan PPTX.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setViewMode('studio')}
              className="px-3.5 py-2 rounded-lg text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white"
            >
              Kembali ke Presentasi Dock
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-3">
              <p className="text-xs font-bold text-slate-700 uppercase tracking-wider">Pilih Palet Warna</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {BRANDING_COLOR_PRESETS.map((preset) => {
                  const active = brandingColors.schemeId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        setBrandingColors({
                          schemeId: preset.id,
                          primaryColor: preset.primaryColor,
                          accentColor: preset.accentColor,
                          secondaryColor: preset.secondaryColor,
                        })
                      }
                      className={`text-left p-3 rounded-xl border transition-all ${
                        active
                          ? 'border-teal-600 bg-teal-50/50 ring-2 ring-teal-500/20'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-bold text-slate-900">{preset.name}</span>
                        <div className="flex items-center gap-1">
                          <span className="w-3.5 h-3.5 rounded-full border border-slate-200" style={{ backgroundColor: preset.primaryColor }} />
                          <span className="w-3.5 h-3.5 rounded-full border border-slate-200" style={{ backgroundColor: preset.accentColor }} />
                          <span className="w-3.5 h-3.5 rounded-full border border-slate-200" style={{ backgroundColor: preset.secondaryColor }} />
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-500">{preset.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-5 space-y-4">
              <p className="text-xs font-bold text-slate-700 uppercase tracking-wider">Identitas & Logo Perusahaan</p>
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="h-14 w-28 rounded-lg bg-white border border-slate-200 flex items-center justify-center p-1.5 shrink-0">
                    {effectiveLogoDataUrl ? (
                      <img src={effectiveLogoDataUrl} alt="Logo" className="max-h-full max-w-full object-contain" />
                    ) : (
                      <span className="text-[10px] text-slate-400">Tanpa Logo</span>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 hover:bg-slate-100 text-slate-700"
                    >
                      <Upload className="w-3.5 h-3.5" /> Ganti Logo
                    </button>
                    {logoDataUrl || logoDisabled ? (
                      <button
                        type="button"
                        onClick={() => {
                          setLogoDataUrl(undefined);
                          setLogoDisabled(false);
                        }}
                        className="block text-[11px] text-teal-700 hover:underline"
                      >
                        Pakai Logo As-Built PT. SMK
                      </button>
                    ) : (
                      <p className="text-[10px] text-emerald-700 font-medium">
                        Logo resmi PT. Sapta Manunggal Karya aktif
                      </p>
                    )}
                  </div>
                </div>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Nama Perusahaan"
                  className="w-full text-xs bg-white border border-slate-200 rounded-lg px-3 py-2"
                />
                <input
                  type="text"
                  value={divisionName}
                  onChange={(e) => setDivisionName(e.target.value)}
                  placeholder="Divisi"
                  className="w-full text-xs bg-white border border-slate-200 rounded-lg px-3 py-2"
                />
                <input
                  type="text"
                  value={footerText}
                  onChange={(e) => setFooterText(e.target.value)}
                  placeholder="Teks Footer"
                  className="w-full text-xs bg-white border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* GRID VIEW */}
      {viewMode === 'grid' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {selectedSlides.map((slideId, idx) => (
            <div key={`${slideId}-${idx}`} className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-bold text-slate-700">
                  Slide {idx + 1}: {getSlideMeta(slideId).label}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCurrentSlide(idx);
                    setViewMode('studio');
                  }}
                  className="text-xs font-semibold text-teal-700 hover:underline"
                >
                  Buka di Stage
                </button>
              </div>
              {renderLivePaperSheet(slideId, idx)}
            </div>
          ))}
        </div>
      )}

      {/* STUDIO VIEW: LEFT MENU & SUB-MENU DOCK + RIGHT LIVE PAPER STAGE */}
      {viewMode === 'studio' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT INTERACTIVE DOCK */}
          <div className="lg:col-span-3 bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden flex flex-col max-h-[760px]">
            <div className="p-2.5 border-b border-slate-200 bg-slate-50/80 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setDockTab('menus')}
                className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-colors ${
                  dockTab === 'menus'
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                Menu & Sub-Menu
              </button>
              <button
                type="button"
                onClick={() => setDockTab('slides')}
                className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-colors ${
                  dockTab === 'slides'
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                Susunan ({selectedSlides.length})
              </button>
            </div>

            {dockTab === 'menus' ? (
              <div className="p-2.5 overflow-y-auto space-y-2">
                {PRESENTATION_MENU_GROUPS.map((group) => {
                  const isOpen = expandedGroups[group.id] !== false;
                  return (
                    <div key={group.id} className="border border-slate-200/80 rounded-xl overflow-hidden bg-slate-50/40">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedGroups((prev) => ({ ...prev, [group.id]: !isOpen }))
                        }
                        className="w-full px-2.5 py-2 flex items-center justify-between text-left bg-slate-100/70 hover:bg-slate-100 transition-colors"
                      >
                        <span className="text-[11px] font-bold text-slate-700 truncate pr-2">
                          {group.label}
                        </span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-slate-500 transition-transform ${
                            isOpen ? 'rotate-0' : '-rotate-90'
                          }`}
                        />
                      </button>

                      {isOpen && (
                        <div className="p-1 space-y-0.5 bg-white">
                          {group.items.map((item) => {
                            const Icon = MENU_ICON_MAP[item.id] || FileText;
                            const isActive = activeSlideId === item.id;
                            const isIncluded = selectedSlides.includes(item.id);
                            return (
                              <div
                                key={item.id}
                                className={`flex items-center justify-between gap-1 rounded-lg px-2 py-1.5 transition-colors ${
                                  isActive
                                    ? 'bg-teal-50 border border-teal-200 text-teal-900'
                                    : 'hover:bg-slate-50 text-slate-700 border border-transparent'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => handleDockMenuClick(item.id)}
                                  className="flex items-center gap-2 min-w-0 flex-1 text-left"
                                >
                                  <Icon
                                    className={`w-3.5 h-3.5 shrink-0 ${
                                      isActive ? 'text-teal-700' : 'text-slate-400'
                                    }`}
                                  />
                                  <span className="text-[11px] font-medium truncate">
                                    {item.label}
                                  </span>
                                </button>
                                <div className="flex items-center gap-1 shrink-0">
                                  <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 tabular-nums">
                                    {menuCountMap[item.id]}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleSlideSelection(item.id);
                                    }}
                                    title={isIncluded ? 'Sertakan di PPT/PDF (Klik untuk lepas)' : 'Tambahkan ke PPT/PDF'}
                                    className={`w-4 h-4 rounded flex items-center justify-center border text-[9px] ${
                                      isIncluded
                                        ? 'bg-teal-600 border-teal-600 text-white'
                                        : 'bg-white border-slate-300 text-slate-400 hover:border-teal-500'
                                    }`}
                                  >
                                    {isIncluded && <Check className="w-2.5 h-2.5" />}
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-2.5 overflow-y-auto space-y-2">
                {selectedSlides.map((slideId, idx) => {
                  const meta = getSlideMeta(slideId);
                  const isActive = idx === currentSlide;
                  return (
                    <div
                      key={`${slideId}-${idx}`}
                      onClick={() => setCurrentSlide(idx)}
                      className={`rounded-xl border p-2.5 cursor-pointer transition-all ${
                        isActive
                          ? 'border-teal-600 bg-teal-50/70 ring-1 ring-teal-500/30'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className="text-[10px] font-bold text-teal-700">Slide {idx + 1}</span>
                        <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveSlideOrder(idx, -1)}
                            className="p-0.5 rounded hover:bg-slate-200 disabled:opacity-30"
                          >
                            <ArrowUp className="w-3 h-3 text-slate-600" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === selectedSlides.length - 1}
                            onClick={() => moveSlideOrder(idx, 1)}
                            className="p-0.5 rounded hover:bg-slate-200 disabled:opacity-30"
                          >
                            <ArrowDown className="w-3 h-3 text-slate-600" />
                          </button>
                          {selectedSlides.length > 1 && (
                            <button
                              type="button"
                              onClick={() => toggleSlideSelection(slideId)}
                              className="p-0.5 rounded hover:bg-rose-100 text-rose-500"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-xs font-semibold text-slate-800 truncate">{meta.label}</p>
                      <p className="text-[10px] text-slate-500 truncate">{meta.defaultSubtitle}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* RIGHT LIVE PAPER STAGE */}
          <div className="lg:col-span-9 space-y-3">
            {renderLivePaperSheet(activeSlideId, currentSlide)}

            {/* Navigation & Editor Toggle */}
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() =>
                  setCurrentSlide((p) => (p - 1 + selectedSlides.length) % selectedSlides.length)
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 shadow-xs"
              >
                <ChevronLeft className="w-4 h-4" /> Sebelumnya
              </button>

              <button
                type="button"
                onClick={() => setShowSlideEditor((s) => !s)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold border shadow-xs transition-colors ${
                  showSlideEditor
                    ? 'bg-teal-600 border-teal-600 text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                {showSlideEditor ? 'Sembunyikan Editor Slide' : 'Edit Judul, Catatan & Foto Slide'}
              </button>

              <button
                type="button"
                onClick={() => setCurrentSlide((p) => (p + 1) % selectedSlides.length)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white shadow-xs"
              >
                Berikutnya <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {showSlideEditor && (
              <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-slate-800">
                    Editor Slide {currentSlide + 1}: {activeMeta.label}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => slideImageInputRef.current?.click()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700"
                    >
                      <ImagePlus className="w-3.5 h-3.5" /> Lampirkan Foto
                    </button>
                    {activeOverride.imageDataUrl && (
                      <button
                        type="button"
                        onClick={() => updateOverride(activeSlideId, { imageDataUrl: undefined })}
                        className="text-[11px] font-semibold text-rose-600 hover:underline"
                      >
                        Hapus Foto
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => resetSlideOverride(activeSlideId)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                    >
                      <RotateCcw className="w-3 h-3" /> Reset
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-bold uppercase text-slate-500 block mb-1">
                      Judul Slide
                    </label>
                    <input
                      type="text"
                      value={activeOverride.title ?? activeMeta.defaultTitle}
                      onChange={(e) => updateOverride(activeSlideId, { title: e.target.value })}
                      className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase text-slate-500 block mb-1">
                      Subjudul Slide
                    </label>
                    <input
                      type="text"
                      value={activeOverride.subtitle ?? activeMeta.defaultSubtitle}
                      onChange={(e) => updateOverride(activeSlideId, { subtitle: e.target.value })}
                      className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[10px] font-bold uppercase text-slate-500">
                      Poin Catatan Slide (tiap baris menjadi poin di PPT & PDF)
                    </label>
                    {!activeMeta.isCustom && (
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={!activeOverride.hideDataVisuals}
                          onChange={(e) =>
                            updateOverride(activeSlideId, { hideDataVisuals: !e.target.checked })
                          }
                          className="rounded text-teal-600"
                        />
                        Tampilkan Grafik & Tabel Otomatis
                      </label>
                    )}
                  </div>
                  <textarea
                    rows={3}
                    value={activeOverride.bodyNotes ?? activeMeta.customItem?.bodyNotes ?? ''}
                    onChange={(e) => updateOverride(activeSlideId, { bodyNotes: e.target.value })}
                    placeholder="Tulis poin ringkasan, catatan rapat, atau keterangan khusus..."
                    className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Hidden File Inputs */}
      <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
      <input
        ref={slideImageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handleSlideImageUpload(activeSlideId, e)}
      />
      <input ref={customImageInputRef} type="file" accept="image/*" className="hidden" onChange={handleCustomImageUpload} />

      {/* MODAL: SELECT SLIDES */}
      {showSelectorModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-3xl max-h-[85vh] flex flex-col shadow-xl">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Pilih Menu & Sub-Menu untuk Export Deck</h3>
                <p className="text-xs text-slate-500">Centang slide yang ingin dimasukkan ke file .pptx dan .pdf.</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={selectAllMenus}
                  className="text-xs font-semibold text-teal-700 hover:underline"
                >
                  Pilih Semua ({ALL_MENU_IDS.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedSlides(DEFAULT_SELECTED_SLIDES)}
                  className="text-xs font-semibold text-slate-500 hover:underline"
                >
                  Default
                </button>
              </div>
            </div>

            <div className="p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3">
              {PRESENTATION_MENU_GROUPS.map((g) => (
                <div key={g.id} className="border border-slate-200 rounded-xl p-3 space-y-1.5 bg-slate-50/50">
                  <p className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">{g.label}</p>
                  {g.items.map((m) => {
                    const checked = selectedSlides.includes(m.id);
                    return (
                      <label
                        key={m.id}
                        className="flex items-center justify-between gap-2 text-xs text-slate-700 cursor-pointer hover:bg-white px-2 py-1 rounded-lg"
                      >
                        <span className="flex items-center gap-2 truncate">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSlideSelection(m.id)}
                            className="rounded text-teal-600"
                          />
                          <span className="truncate">{m.label}</span>
                        </span>
                        <span className="text-[10px] text-slate-400 tabular-nums">{menuCountMap[m.id]}</span>
                      </label>
                    );
                  })}
                </div>
              ))}

              {customSlides.length > 0 && (
                <div className="border border-slate-200 rounded-xl p-3 space-y-1.5 bg-sky-50/40 sm:col-span-2">
                  <p className="text-[11px] font-bold text-sky-800 uppercase tracking-wider">Slide Kustom</p>
                  {customSlides.map((cs) => (
                    <div key={cs.id} className="flex items-center justify-between text-xs px-2 py-1">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedSlides.includes(cs.id)}
                          onChange={() => toggleSlideSelection(cs.id)}
                          className="rounded text-teal-600"
                        />
                        <span>{cs.title}</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomSlide(cs.id)}
                        className="text-rose-500 hover:text-rose-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-3.5 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setShowSelectorModal(false)}
                className="px-4 py-2 rounded-lg text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white"
              >
                Selesai ({selectedSlides.length} Slide Aktif)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: LOGO & HEADER */}
      {showBrandingModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-md p-5 space-y-4 shadow-xl">
            <h3 className="text-sm font-bold text-slate-900">Logo & Identitas Header Slide</h3>
            <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="h-14 w-24 rounded-lg bg-white border border-slate-200 flex items-center justify-center p-1">
                {effectiveLogoDataUrl ? (
                  <img src={effectiveLogoDataUrl} alt="Logo" className="max-h-full max-w-full object-contain" />
                ) : (
                  <span className="text-[10px] text-slate-400">Off</span>
                )}
              </div>
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 hover:bg-slate-100"
                >
                  Upload Logo Baru
                </button>
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setLogoDataUrl(undefined);
                      setLogoDisabled(false);
                    }}
                    className="text-teal-700 hover:underline font-medium"
                  >
                    Logo As-Built PT. SMK
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    type="button"
                    onClick={() => setLogoDisabled((d) => !d)}
                    className="text-slate-500 hover:underline"
                  >
                    {logoDisabled ? 'Tampilkan Logo' : 'Sembunyikan'}
                  </button>
                </div>
              </div>
            </div>
            <div className="space-y-2.5">
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Nama Perusahaan"
                className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
              />
              <input
                type="text"
                value={divisionName}
                onChange={(e) => setDivisionName(e.target.value)}
                placeholder="Nama Divisi"
                className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
              />
              <input
                type="text"
                value={footerText}
                onChange={(e) => setFooterText(e.target.value)}
                placeholder="Footer Slide"
                className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowBrandingModal(false)}
                className="px-4 py-2 rounded-lg text-xs font-bold bg-teal-600 text-white"
              >
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD CUSTOM SLIDE */}
      {showCustomModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-md p-5 space-y-3.5 shadow-xl">
            <h3 className="text-sm font-bold text-slate-900">Tambah Slide Kustom / Dokumentasi</h3>
            <input
              type="text"
              value={newCustomTitle}
              onChange={(e) => setNewCustomTitle(e.target.value)}
              placeholder="Judul Slide (mis. Dokumentasi Pemancangan Tiang)"
              className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
            />
            <input
              type="text"
              value={newCustomSubtitle}
              onChange={(e) => setNewCustomSubtitle(e.target.value)}
              placeholder="Subjudul / Lokasi"
              className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
            />
            <textarea
              rows={3}
              value={newCustomNotes}
              onChange={(e) => setNewCustomNotes(e.target.value)}
              placeholder="Poin catatan slide..."
              className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
            />
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => customImageInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700"
              >
                <ImagePlus className="w-3.5 h-3.5" /> {newCustomImage ? 'Ganti Foto' : 'Upload Foto'}
              </button>
              {newCustomImage && (
                <span className="text-[11px] font-semibold text-emerald-600">Foto siap disisipkan</span>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleAddCustomSlide}
                disabled={!newCustomTitle.trim()}
                className="px-4 py-2 rounded-lg text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white disabled:opacity-50"
              >
                Tambah ke Deck
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
