import React, { useEffect, useMemo, useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Box,
  Calendar,
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  DollarSign,
  Download,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  HardHat,
  Layers,
  MapPin,
  Package,
  PencilRuler,
  Receipt,
  Search,
  Siren,
  SlidersHorizontal,
  TrendingUp,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import {
  AsbuiltDrawingSheet,
  BoqItem,
  BopItem,
  EmergencyWork,
  Equipment,
  LocationTag,
  LogisticsLaborCost,
  Mandor,
  ManpowerRecord,
  ManualJobCalculation,
  MaterialAllocationSheet,
  MaterialBongkarItem,
  MaterialFileRecord,
  MaterialPickupRecord,
  MaterialSummaryItem,
  PlanItem,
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
import { SCurvePreviewCard } from './SCurvePreviewCard';
import { exportPdfCrossPlatform } from '../utils/pdfDownload';

interface SpbjSummaryViewProps {
  spbjList: SpbjContract[];
  initialSpbjId?: string;
  boqItems: BoqItem[];
  mandors: Mandor[];
  manpowerList: ManpowerRecord[];
  logisticsLaborCosts: LogisticsLaborCost[];
  bopItems: BopItem[];
  leaseVehicles: VehicleLease[];
  emergencyWorks: EmergencyWork[];
  materialBongkarItems: MaterialBongkarItem[];
  mduMaterials?: MaterialSummaryItem[];
  nonMduMaterials?: MaterialSummaryItem[];
  equipment?: Equipment[];
  tasks?: TaskAssignment[];
  locationTags?: LocationTag[];
  workers?: Worker[];
  setActiveTab?: (tab: string) => void;
  sCurveProjects?: SCurveProject[];
  workRealizations?: WorkRealizationSheet[];
  workPreparations?: WorkPreparationItem[];
  manualJobCalculations?: ManualJobCalculation[];
  materialAllocations?: MaterialAllocationSheet[];
  materialPickups?: MaterialPickupRecord[];
  materialFiles?: MaterialFileRecord[];
  asbuiltDrawings?: AsbuiltDrawingSheet[];
  companyVehicles?: VehicleCompany[];
  wageAdvances?: WageAdvance[];
  planItems?: PlanItem[];
}

type CategoryKey =
  | 'boq'
  | 'realisasi'
  | 'kurva-s'
  | 'persiapan'
  | 'manual'
  | 'alokasi'
  | 'pengambilan'
  | 'mdu-nonmdu'
  | 'bongkar-file'
  | 'asbuilt-lokasi'
  | 'manpower'
  | 'costs-vehicles'
  | 'field-ops';

type SummaryTabKey = 'all-items' | 'overview' | CategoryKey;

type StatusGroup = 'selesai' | 'proses' | 'belum';
type SortMode = 'default' | 'pct-desc' | 'pct-asc' | 'value-desc';

interface SubBarMetric {
  label: string;
  actual: number;
  planned: number;
  unit: string;
  pct: number;
}

interface UnifiedProgressItem {
  id: string;
  categoryId: CategoryKey;
  categoryLabel: string;
  sourceTab: string;
  title: string;
  subtitle: string;
  unit: string;
  plannedValue: number;
  actualValue: number;
  pct: number;
  metricLabel: string;
  rupiahValue?: number;
  statusGroup: StatusGroup;
  statusText: string;
  subBars?: SubBarMetric[];
  details: { label: string; value: string }[];
  notes?: string;
}

const formatRupiah = (val: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(val || 0);

const formatNum = (val: number, decimals = 2) => {
  const n = Number(val) || 0;
  if (Number.isInteger(n)) return n.toLocaleString('id-ID');
  return n.toLocaleString('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
};

const parseQuantityNumber = (raw: string | number | undefined): number => {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  if (!raw) return 0;
  const cleaned = String(raw).trim().replace(/\s+/g, '');
  if (!cleaned) return 0;
  // Handle Indonesian thousands/decimals like "39.066" or "13,022"
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
    return Number(cleaned.replace(/\./g, '').replace(',', '.')) || 0;
  }
  if (/^\d+(,\d+)$/.test(cleaned)) {
    return Number(cleaned.replace(',', '.')) || 0;
  }
  const parsed = Number(cleaned.replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
};

const clampBarWidth = (pct: number) => Math.max(0, Math.min(100, pct));

const getBarTone = (pct: number, statusGroup: StatusGroup) => {
  if (statusGroup === 'selesai' || pct >= 100) {
    return {
      fill: 'bg-emerald-500 dark:bg-emerald-400',
      text: 'text-emerald-700 dark:text-emerald-400',
      dot: 'bg-emerald-500',
    };
  }
  if (statusGroup === 'proses' || pct > 0) {
    return {
      fill: 'bg-sky-500 dark:bg-sky-400',
      text: 'text-sky-700 dark:text-sky-400',
      dot: 'bg-sky-500',
    };
  }
  return {
    fill: 'bg-slate-400 dark:bg-slate-600',
    text: 'text-slate-600 dark:text-slate-400',
    dot: 'bg-slate-400',
  };
};

const CATEGORY_META: {
  id: CategoryKey;
  label: string;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
  sourceTab: string;
}[] = [
  { id: 'boq', label: 'BOQ Pekerjaan', shortLabel: 'BOQ', icon: FileSpreadsheet, sourceTab: 'boq' },
  { id: 'realisasi', label: 'Realisasi Fisik', shortLabel: 'Realisasi', icon: TrendingUp, sourceTab: 'monitoring-realisasi' },
  { id: 'kurva-s', label: 'Kurva S Mingguan', shortLabel: 'Kurva S', icon: BarChart3, sourceTab: 'monitoring-kurva-s' },
  { id: 'persiapan', label: 'Persiapan & MDU', shortLabel: 'Persiapan', icon: ClipboardCheck, sourceTab: 'persiapan-pekerjaan' },
  { id: 'manual', label: 'Perhitungan Manual', shortLabel: 'Manual', icon: Layers, sourceTab: 'perhitungan-manual' },
  { id: 'alokasi', label: 'Alokasi Material', shortLabel: 'Alokasi', icon: Box, sourceTab: 'alokasi-material' },
  { id: 'pengambilan', label: 'Pengambilan Material', shortLabel: 'Pengambilan', icon: Package, sourceTab: 'pengambilan-material' },
  { id: 'mdu-nonmdu', label: 'MDU & Non-MDU', shortLabel: 'MDU/Non-MDU', icon: Box, sourceTab: 'monitoring-mdu' },
  { id: 'bongkar-file', label: 'Bongkar & Dokumen', shortLabel: 'Bongkar/File', icon: FolderOpen, sourceTab: 'monitoring-bongkar' },
  { id: 'asbuilt-lokasi', label: 'As-Built & Lokasi', shortLabel: 'As-Built/GPS', icon: PencilRuler, sourceTab: 'asbuilt-drawing' },
  { id: 'manpower', label: 'Mandor & Manpower', shortLabel: 'Manpower', icon: Users, sourceTab: 'monitoring-manpower' },
  { id: 'costs-vehicles', label: 'Biaya, Panjar & Armada', shortLabel: 'Biaya/Armada', icon: Wallet, sourceTab: 'bop-operasional' },
  { id: 'field-ops', label: 'Alat, APD, Timeline & Emergency', shortLabel: 'Lapangan/K3', icon: HardHat, sourceTab: 'monitoring-alat' },
];

export const SpbjSummaryView: React.FC<SpbjSummaryViewProps> = ({
  spbjList,
  initialSpbjId,
  boqItems,
  mandors,
  manpowerList,
  logisticsLaborCosts,
  bopItems,
  leaseVehicles,
  emergencyWorks,
  materialBongkarItems,
  mduMaterials = [],
  nonMduMaterials = [],
  equipment = [],
  tasks = [],
  locationTags = [],
  workers = [],
  setActiveTab,
  sCurveProjects = [],
  workRealizations = [],
  workPreparations = [],
  manualJobCalculations = [],
  materialAllocations = [],
  materialPickups = [],
  materialFiles = [],
  asbuiltDrawings = [],
  companyVehicles = [],
  wageAdvances = [],
  planItems = [],
}) => {
  const [selectedSpbjId, setSelectedSpbjId] = useState<string>(
    initialSpbjId || (spbjList.length > 0 ? spbjList[0].id : '')
  );

  useEffect(() => {
    if (initialSpbjId && spbjList.some((s) => s.id === initialSpbjId)) {
      setSelectedSpbjId(initialSpbjId);
    }
  }, [initialSpbjId, spbjList]);

  const [activeSummaryTab, setActiveSummaryTab] = useState<SummaryTabKey>('all-items');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | StatusGroup>('all');
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [compactView, setCompactView] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [hoveredCat, setHoveredCat] = useState<CategoryKey | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const selectedSpbj = spbjList.find((s) => s.id === selectedSpbjId) || spbjList[0];

  const daysLeft = useMemo(() => {
    if (!selectedSpbj?.contractEndDate) return 0;
    const today = new Date();
    const end = new Date(selectedSpbj.contractEndDate);
    if (Number.isNaN(end.getTime())) return 0;
    return Math.ceil((end.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  }, [selectedSpbj?.contractEndDate]);

  // Match helper for flexible SPBJ linkage
  const matchesSpbj = (
    spbjId?: string,
    spbjNumber?: string,
    projectName?: string,
    up3Name?: string
  ): boolean => {
    if (!selectedSpbj) return false;
    if (spbjId && spbjId === selectedSpbj.id) return true;
    if (spbjNumber && selectedSpbj.spbjNumber && spbjNumber === selectedSpbj.spbjNumber) return true;
    if (projectName) {
      if (projectName.includes(selectedSpbj.id)) return true;
      if (selectedSpbj.spbjNumber && projectName.includes(selectedSpbj.spbjNumber)) return true;
      if (selectedSpbj.up3Name && projectName.includes(selectedSpbj.up3Name)) return true;
    }
    if (up3Name && selectedSpbj.up3Name && up3Name === selectedSpbj.up3Name) return true;
    return false;
  };

  // Filtered per-SPBJ raw collections
  const matchedBoq = useMemo(
    () => (selectedSpbj ? boqItems.filter((b) => b.spbjId === selectedSpbj.id) : []),
    [boqItems, selectedSpbj]
  );

  const matchedRealizations = useMemo(
    () =>
      selectedSpbj
        ? workRealizations.filter(
            (r) =>
              r.spbjId === selectedSpbj.id ||
              (r.spbjNumber && r.spbjNumber === selectedSpbj.spbjNumber)
          )
        : [],
    [workRealizations, selectedSpbj]
  );

  const matchedSCurves = useMemo(
    () =>
      selectedSpbj
        ? sCurveProjects.filter(
            (p) =>
              p.spbjId === selectedSpbj.id ||
              (p.spbjNumber && p.spbjNumber === selectedSpbj.spbjNumber)
          )
        : [],
    [sCurveProjects, selectedSpbj]
  );

  const matchedPreparations = useMemo(
    () =>
      selectedSpbj
        ? workPreparations.filter(
            (p) =>
              p.spbjId === selectedSpbj.id ||
              (p.spbjNumber && p.spbjNumber === selectedSpbj.spbjNumber)
          )
        : [],
    [workPreparations, selectedSpbj]
  );

  const matchedManualCalcs = useMemo(
    () =>
      selectedSpbj
        ? manualJobCalculations.filter(
            (c) =>
              c.spbjId === selectedSpbj.id ||
              (c.spbjNumber && c.spbjNumber === selectedSpbj.spbjNumber)
          )
        : [],
    [manualJobCalculations, selectedSpbj]
  );

  const matchedAllocations = useMemo(() => {
    if (!selectedSpbj) return [];
    return materialAllocations.filter(
      (a) =>
        a.spbjId === selectedSpbj.id ||
        (a.spbjNumber && a.spbjNumber === selectedSpbj.spbjNumber) ||
        a.sites.some((site) => site.spbjId === selectedSpbj.id)
    );
  }, [materialAllocations, selectedSpbj]);

  const matchedPickups = useMemo(
    () =>
      selectedSpbj
        ? materialPickups.filter(
            (p) =>
              p.spbjId === selectedSpbj.id ||
              (p.spbjNumber && p.spbjNumber === selectedSpbj.spbjNumber)
          )
        : [],
    [materialPickups, selectedSpbj]
  );

  const matchedMdu = useMemo(
    () => (selectedSpbj ? mduMaterials.filter((m) => m.spbjId === selectedSpbj.id) : []),
    [mduMaterials, selectedSpbj]
  );

  const matchedNonMdu = useMemo(
    () => (selectedSpbj ? nonMduMaterials.filter((m) => m.spbjId === selectedSpbj.id) : []),
    [nonMduMaterials, selectedSpbj]
  );

  const matchedBongkar = useMemo(
    () => (selectedSpbj ? materialBongkarItems.filter((m) => m.spbjId === selectedSpbj.id) : []),
    [materialBongkarItems, selectedSpbj]
  );

  const matchedMaterialFiles = useMemo(
    () => (selectedSpbj ? materialFiles.filter((f) => f.spbjId === selectedSpbj.id) : []),
    [materialFiles, selectedSpbj]
  );

  const matchedAsbuilt = useMemo(
    () =>
      selectedSpbj
        ? asbuiltDrawings.filter(
            (d) =>
              d.spbjId === selectedSpbj.id ||
              (d.spbjNumber && d.spbjNumber === selectedSpbj.spbjNumber)
          )
        : [],
    [asbuiltDrawings, selectedSpbj]
  );

  const matchedLocationTags = useMemo(
    () => (selectedSpbj ? locationTags.filter((l) => l.spbjId === selectedSpbj.id) : []),
    [locationTags, selectedSpbj]
  );

  const matchedMandors = useMemo(
    () =>
      selectedSpbj
        ? mandors.filter((m) => matchesSpbj(m.projectId, undefined, m.projectName))
        : [],
    [mandors, selectedSpbj]
  );

  const matchedManpower = useMemo(
    () =>
      selectedSpbj
        ? manpowerList.filter(
            (mp) =>
              mp.spbjId === selectedSpbj.id ||
              matchedMandors.some((m) => m.id === mp.mandorId)
          )
        : [],
    [manpowerList, matchedMandors, selectedSpbj]
  );

  const matchedAngkutan = useMemo(
    () =>
      selectedSpbj
        ? logisticsLaborCosts.filter((c) => c.spbjId === selectedSpbj.id && c.type === 'Angkutan')
        : [],
    [logisticsLaborCosts, selectedSpbj]
  );

  const matchedBuruh = useMemo(
    () =>
      selectedSpbj
        ? logisticsLaborCosts.filter((c) => c.spbjId === selectedSpbj.id && c.type === 'Buruh')
        : [],
    [logisticsLaborCosts, selectedSpbj]
  );

  const matchedBop = useMemo(
    () => (selectedSpbj ? bopItems.filter((b) => b.spbjId === selectedSpbj.id) : []),
    [bopItems, selectedSpbj]
  );

  const matchedWageAdvances = useMemo(
    () => (selectedSpbj ? wageAdvances.filter((w) => w.spbjId === selectedSpbj.id) : []),
    [wageAdvances, selectedSpbj]
  );

  const matchedVehicles = useMemo(
    () => (selectedSpbj ? leaseVehicles.filter((v) => v.spbjId === selectedSpbj.id) : []),
    [leaseVehicles, selectedSpbj]
  );

  const matchedCompanyVehicles = useMemo(
    () => (selectedSpbj ? companyVehicles.filter((v) => v.spbjId === selectedSpbj.id) : []),
    [companyVehicles, selectedSpbj]
  );

  const matchedEquipment = useMemo(
    () =>
      selectedSpbj
        ? equipment.filter(
            (e) =>
              e.currentProjectId === selectedSpbj.id ||
              e.currentProjectId === selectedSpbj.up3Name
          )
        : [],
    [equipment, selectedSpbj]
  );

  const matchedWorkers = useMemo(
    () =>
      selectedSpbj
        ? workers.filter((w) => matchesSpbj(w.projectId, undefined, w.projectName))
        : [],
    [workers, selectedSpbj]
  );

  const matchedTasks = useMemo(
    () =>
      selectedSpbj
        ? tasks.filter((t) => matchesSpbj(t.projectId, undefined, t.projectName))
        : [],
    [tasks, selectedSpbj]
  );

  const matchedPlanItems = useMemo(
    () =>
      selectedSpbj
        ? planItems.filter((p) => matchesSpbj(p.projectId, undefined, p.projectName))
        : [],
    [planItems, selectedSpbj]
  );

  const matchedEmergency = useMemo(
    () => (selectedSpbj ? emergencyWorks.filter((e) => e.spbjId === selectedSpbj.id) : []),
    [emergencyWorks, selectedSpbj]
  );

  // Financial aggregates
  const totalBoqContractValue = useMemo(
    () => matchedBoq.reduce((sum, item) => sum + (Number(item.totalPrice) || 0), 0),
    [matchedBoq]
  );
  const totalBoqRealizedValue = useMemo(
    () => matchedBoq.reduce((sum, item) => sum + (Number(item.realizedPrice) || 0), 0),
    [matchedBoq]
  );
  const totalAngkutanCost = useMemo(
    () => matchedAngkutan.reduce((sum, item) => sum + (Number(item.amount) || 0), 0),
    [matchedAngkutan]
  );
  const totalBuruhCost = useMemo(
    () => matchedBuruh.reduce((sum, item) => sum + (Number(item.amount) || 0), 0),
    [matchedBuruh]
  );
  const totalBopCost = useMemo(
    () => matchedBop.reduce((sum, item) => sum + (Number(item.amount) || 0), 0),
    [matchedBop]
  );
  const totalWageAdvanceCost = useMemo(
    () => matchedWageAdvances.reduce((sum, item) => sum + (Number(item.amount) || 0), 0),
    [matchedWageAdvances]
  );
  const totalVehicleLeaseCost = useMemo(
    () => matchedVehicles.reduce((sum, item) => sum + (Number(item.monthlyRate) || 0), 0),
    [matchedVehicles]
  );

  const totalAllOperationalCosts =
    totalAngkutanCost +
    totalBuruhCost +
    totalBopCost +
    totalWageAdvanceCost +
    totalVehicleLeaseCost;

  // Build Unified Interactive Progress Items across ALL work modules
  const allUnifiedItems: UnifiedProgressItem[] = useMemo(() => {
    if (!selectedSpbj) return [];
    const items: UnifiedProgressItem[] = [];

    // 1. BOQ Pekerjaan
    matchedBoq.forEach((b) => {
      const planned = Number(b.contractVolume) || 0;
      const actual = Number(b.realizedVolume) || 0;
      const pct = planned > 0 ? Math.round((actual / planned) * 1000) / 10 : actual > 0 ? 100 : 0;
      const statusGroup: StatusGroup = pct >= 100 ? 'selesai' : pct > 0 ? 'proses' : 'belum';
      items.push({
        id: `boq-${b.id}`,
        categoryId: 'boq',
        categoryLabel: 'BOQ Pekerjaan',
        sourceTab: 'boq',
        title: b.materialOrWork,
        subtitle: `${b.category} · Satuan ${b.unit}`,
        unit: b.unit,
        plannedValue: planned,
        actualValue: actual,
        pct,
        metricLabel: `${formatNum(actual)} / ${formatNum(planned)} ${b.unit}`,
        rupiahValue: Number(b.realizedPrice) || 0,
        statusGroup,
        statusText: pct >= 100 ? 'Tuntas' : pct > 0 ? 'Progres Berjalan' : 'Belum Terealisasi',
        subBars: [
          {
            label: 'Progres Volume Fisik',
            actual,
            planned: planned || 1,
            unit: b.unit,
            pct,
          },
          {
            label: 'Penyerapan Nilai Kontrak (Rp)',
            actual: Number(b.realizedPrice) || 0,
            planned: Number(b.totalPrice) || 1,
            unit: 'Rp',
            pct:
              (Number(b.totalPrice) || 0) > 0
                ? Math.round(((Number(b.realizedPrice) || 0) / Number(b.totalPrice)) * 1000) / 10
                : 0,
          },
        ],
        details: [
          { label: 'Kategori BOQ', value: b.category },
          { label: 'Volume Kontrak', value: `${formatNum(planned)} ${b.unit}` },
          { label: 'Volume Realisasi', value: `${formatNum(actual)} ${b.unit}` },
          { label: 'Sisa Volume', value: `${formatNum(Math.max(0, planned - actual))} ${b.unit}` },
          { label: 'Harga Satuan', value: formatRupiah(b.unitPrice) },
          { label: 'Total RAB Kontrak', value: formatRupiah(b.totalPrice) },
          { label: 'Nilai Realisasi', value: formatRupiah(b.realizedPrice || 0) },
        ],
      });
    });

    // 2. Realisasi Fisik Pekerjaan
    matchedRealizations.forEach((sheet) => {
      sheet.rows.forEach((row) => {
        const planned = Number(row.plannedVolume) || 0;
        const actual = Number(row.realizedVolume) || 0;
        const dec = row.decimals ?? 2;
        const pct = planned > 0 ? Math.round((actual / planned) * 1000) / 10 : actual > 0 ? 100 : 0;
        const statusGroup: StatusGroup = pct >= 100 ? 'selesai' : pct > 0 ? 'proses' : 'belum';

        const subBars: SubBarMetric[] = [];
        if (row.tmPlanned !== undefined || row.tmRealized !== undefined) {
          const tmP = Number(row.tmPlanned) || 0;
          const tmR = Number(row.tmRealized) || 0;
          subBars.push({
            label: 'Jaringan TM',
            actual: tmR,
            planned: tmP,
            unit: row.unit,
            pct: tmP > 0 ? Math.round((tmR / tmP) * 1000) / 10 : tmR > 0 ? 100 : 0,
          });
        }
        if (row.trPlanned !== undefined || row.trRealized !== undefined) {
          const trP = Number(row.trPlanned) || 0;
          const trR = Number(row.trRealized) || 0;
          subBars.push({
            label: 'Jaringan TR',
            actual: trR,
            planned: trP,
            unit: row.unit,
            pct: trP > 0 ? Math.round((trR / trP) * 1000) / 10 : trR > 0 ? 100 : 0,
          });
        }

        items.push({
          id: `real-${sheet.id}-${row.id}`,
          categoryId: 'realisasi',
          categoryLabel: 'Realisasi Fisik',
          sourceTab: 'monitoring-realisasi',
          title: row.description,
          subtitle: `${sheet.title} · Satuan ${row.unit}`,
          unit: row.unit,
          plannedValue: planned,
          actualValue: actual,
          pct,
          metricLabel: `${formatNum(actual, dec)} / ${formatNum(planned, dec)} ${row.unit}`,
          statusGroup,
          statusText: pct >= 100 ? 'Selesai Target' : pct > 0 ? 'Dalam Realisasi' : 'Belum Mulai',
          subBars: subBars.length > 0 ? subBars : undefined,
          details: [
            { label: 'Lembar Realisasi', value: sheet.title },
            { label: 'Lokasi', value: sheet.locationName || selectedSpbj.projectName },
            { label: 'Volume Rencana', value: `${formatNum(planned, dec)} ${row.unit}` },
            { label: 'Volume Realisasi', value: `${formatNum(actual, dec)} ${row.unit}` },
            { label: 'Sisa Target', value: `${formatNum(Math.max(0, planned - actual), dec)} ${row.unit}` },
          ],
          notes: row.notes || sheet.notes,
        });
      });
    });

    // 3. Kurva S Mingguan
    matchedSCurves.forEach((proj) => {
      proj.items.forEach((item) => {
        const weight = Number(item.weightPercent) || 0;
        const plannedTotal = item.plannedWeekly.reduce((s, v) => s + (Number(v) || 0), 0) || weight;
        const actualTotal = item.actualWeekly.reduce((s, v) => s + (Number(v) || 0), 0);
        const target = weight > 0 ? weight : plannedTotal;
        const pct = target > 0 ? Math.round((actualTotal / target) * 1000) / 10 : actualTotal > 0 ? 100 : 0;
        const statusGroup: StatusGroup = pct >= 100 ? 'selesai' : pct > 0 ? 'proses' : 'belum';

        const activeWeeksCount = Math.max(
          item.plannedWeekly.length,
          item.actualWeekly.length,
          proj.totalWeeks || 1
        );
        const subBars: SubBarMetric[] = [];
        for (let w = 0; w < Math.min(activeWeeksCount, 12); w++) {
          const wp = Number(item.plannedWeekly[w]) || 0;
          const wa = Number(item.actualWeekly[w]) || 0;
          if (wp > 0 || wa > 0) {
            subBars.push({
              label: `Minggu ${w + 1}`,
              actual: wa,
              planned: wp,
              unit: '%',
              pct: wp > 0 ? Math.round((wa / wp) * 1000) / 10 : wa > 0 ? 100 : 0,
            });
          }
        }

        items.push({
          id: `scurve-${proj.id}-${item.id}`,
          categoryId: 'kurva-s',
          categoryLabel: 'Kurva S Mingguan',
          sourceTab: 'monitoring-kurva-s',
          title: item.itemName,
          subtitle: `${proj.title} · Bobot ${formatNum(target)}% · Vol ${formatNum(item.contractVolume)} ${item.unit}`,
          unit: '%',
          plannedValue: target,
          actualValue: actualTotal,
          pct,
          metricLabel: `${formatNum(actualTotal)}% / ${formatNum(target)}% bobot`,
          statusGroup,
          statusText: pct >= 100 ? 'Bobot Penuh' : pct > 0 ? `Minggu ke-${proj.currentWeek}` : 'Belum Ada Realisasi',
          subBars: subBars.length > 0 ? subBars : undefined,
          details: [
            { label: 'Proyek Kurva S', value: proj.title },
            { label: 'Kategori', value: item.category || 'Pekerjaan Utama' },
            { label: 'Volume Kontrak', value: `${formatNum(item.contractVolume)} ${item.unit}` },
            { label: 'Bobot Kontrak', value: `${formatNum(weight)}%` },
            { label: 'Kumulatif Rencana', value: `${formatNum(plannedTotal)}%` },
            { label: 'Kumulatif Aktual', value: `${formatNum(actualTotal)}%` },
          ],
        });
      });
    });

    // 4. Persiapan Pekerjaan & MDU
    matchedPreparations.forEach((prep) => {
      if (prep.mduItems && prep.mduItems.length > 0) {
        prep.mduItems.forEach((mdu) => {
          const req = Number(mdu.requiredQty) || 0;
          const avail = Number(mdu.availableQty) || 0;
          const pct = req > 0 ? Math.round((avail / req) * 1000) / 10 : avail > 0 ? 100 : 0;
          const statusGroup: StatusGroup = pct >= 100 ? 'selesai' : pct > 0 ? 'proses' : 'belum';
          items.push({
            id: `prep-${prep.id}-${mdu.id}`,
            categoryId: 'persiapan',
            categoryLabel: 'Persiapan & MDU',
            sourceTab: 'persiapan-pekerjaan',
            title: mdu.materialName,
            subtitle: `${prep.jobName} · Mandor: ${prep.mandorName || '-'} · ${prep.readinessStatus}`,
            unit: mdu.unit,
            plannedValue: req,
            actualValue: avail,
            pct,
            metricLabel: `${formatNum(avail)} / ${formatNum(req)} ${mdu.unit}`,
            statusGroup,
            statusText: pct >= 100 ? 'MDU Lengkap' : pct > 0 ? 'Sebagian Siap' : 'Belum Tersedia',
            details: [
              { label: 'Paket Pekerjaan', value: prep.jobName },
              { label: 'Status Kesiapan', value: prep.readinessStatus },
              { label: 'Status MDU', value: prep.mduAvailability },
              { label: 'Kebutuhan MDU', value: `${formatNum(req)} ${mdu.unit}` },
              { label: 'Tersedia', value: `${formatNum(avail)} ${mdu.unit}` },
              { label: 'Mandor & Tim', value: `${prep.mandorName} (${prep.workerCount || 0} org)` },
            ],
            notes: mdu.notes || prep.mduNotes || prep.notes,
          });
        });
      } else {
        const pct =
          prep.readinessStatus === 'Siap Mobilisasi' || prep.readinessStatus === 'Sudah Berjalan'
            ? 100
            : prep.readinessStatus === 'Persiapan'
              ? 55
              : 25;
        items.push({
          id: `prep-${prep.id}`,
          categoryId: 'persiapan',
          categoryLabel: 'Persiapan & MDU',
          sourceTab: 'persiapan-pekerjaan',
          title: prep.jobName,
          subtitle: `Mandor: ${prep.mandorName || '-'} · ${prep.mduAvailability}`,
          unit: 'status',
          plannedValue: 100,
          actualValue: pct,
          pct,
          metricLabel: prep.readinessStatus,
          rupiahValue: prep.contractValue,
          statusGroup: pct >= 100 ? 'selesai' : 'proses',
          statusText: prep.readinessStatus,
          details: [
            { label: 'Lokasi Kerja', value: prep.workLocation },
            { label: 'Status MDU', value: prep.mduAvailability },
            { label: 'Nilai Kontrak', value: formatRupiah(prep.contractValue) },
            { label: 'Mandor', value: prep.mandorName },
          ],
          notes: prep.notes || prep.mduNotes,
        });
      }
    });

    // 5. Perhitungan Manual
    matchedManualCalcs.forEach((calc) => {
      calc.items.forEach((item) => {
        const target = Number(item.contractQty) || 0;
        const installed = Number(item.installedQty) || 0;
        const pct = target > 0 ? Math.round((installed / target) * 1000) / 10 : installed > 0 ? 100 : 0;
        const statusGroup: StatusGroup = pct >= 100 ? 'selesai' : pct > 0 ? 'proses' : 'belum';
        const diff = installed - target;
        items.push({
          id: `manual-${calc.id}-${item.id}`,
          categoryId: 'manual',
          categoryLabel: 'Perhitungan Manual',
          sourceTab: 'perhitungan-manual',
          title: item.materialName,
          subtitle: `${calc.jobName} · ${item.category} · ${item.unit}`,
          unit: item.unit,
          plannedValue: target,
          actualValue: installed,
          pct,
          metricLabel: `${formatNum(installed)} / ${formatNum(target)} ${item.unit}`,
          rupiahValue: installed * (Number(item.unitPrice) || 0),
          statusGroup,
          statusText:
            diff > 0
              ? `Surplus +${formatNum(diff)} ${item.unit}`
              : diff === 0 && target > 0
                ? 'Sesuai Kontrak'
                : `Sisa ${formatNum(Math.abs(diff))} ${item.unit}`,
          details: [
            { label: 'Judul Perhitungan', value: calc.jobName },
            { label: 'Kategori', value: item.category },
            { label: 'Qty Kontrak', value: `${formatNum(target)} ${item.unit}` },
            { label: 'Qty Terpasang', value: `${formatNum(installed)} ${item.unit}` },
            { label: 'Selisih', value: `${diff >= 0 ? '+' : ''}${formatNum(diff)} ${item.unit}` },
            { label: 'Harga Satuan', value: formatRupiah(item.unitPrice) },
          ],
          notes: item.notes || calc.notes,
        });
      });
    });

    // 6. Alokasi Material (RAB vs Revisi per row)
    matchedAllocations.forEach((sheet) => {
      const relevantSites = sheet.sites.some((s) => s.spbjId === selectedSpbj.id)
        ? sheet.sites.filter((s) => s.spbjId === selectedSpbj.id)
        : sheet.sites;

      sheet.rows.forEach((row) => {
        const rabSum = relevantSites.reduce(
          (s, site) => s + (Number(row.rabValues?.[site.id]) || 0),
          0
        );
        const revSum = relevantSites.reduce(
          (s, site) =>
            s +
            (site.hasRevision && row.revisiValues?.[site.id] !== undefined
              ? Number(row.revisiValues[site.id]) || 0
              : Number(row.rabValues?.[site.id]) || 0),
          0
        );
        const maxAlloc = Math.max(rabSum, revSum, 1);
        const pct = rabSum > 0 ? Math.round((revSum / rabSum) * 1000) / 10 : revSum > 0 ? 100 : 0;
        const statusGroup: StatusGroup = revSum > 0 ? (pct >= 100 ? 'selesai' : 'proses') : 'belum';

        const subBars: SubBarMetric[] = relevantSites
          .map((site) => {
            const rVal = Number(row.rabValues?.[site.id]) || 0;
            const revVal =
              site.hasRevision && row.revisiValues?.[site.id] !== undefined
                ? Number(row.revisiValues[site.id]) || 0
                : rVal;
            if (rVal === 0 && revVal === 0) return null;
            return {
              label: `${site.groupName} - ${site.name}`,
              actual: revVal,
              planned: rVal || revVal,
              unit: row.unit,
              pct: rVal > 0 ? Math.round((revVal / rVal) * 1000) / 10 : 100,
            };
          })
          .filter((x): x is SubBarMetric => Boolean(x));

        items.push({
          id: `alloc-${sheet.id}-${row.id}`,
          categoryId: 'alokasi',
          categoryLabel: 'Alokasi Material',
          sourceTab: 'alokasi-material',
          title: row.materialName,
          subtitle: `${sheet.title} · ${row.category} · ${relevantSites.length} lokasi`,
          unit: row.unit,
          plannedValue: rabSum || maxAlloc,
          actualValue: revSum,
          pct,
          metricLabel: `${formatNum(revSum)} / ${formatNum(rabSum)} ${row.unit}`,
          statusGroup,
          statusText: revSum === rabSum ? 'Sesuai RAB' : revSum > rabSum ? 'Penambahan Revisi' : 'Penyesuaian',
          subBars: subBars.length > 0 ? subBars : undefined,
          details: [
            { label: 'Lembar Alokasi', value: sheet.title },
            { label: 'Kategori', value: row.category },
            { label: 'Total RAB', value: `${formatNum(rabSum)} ${row.unit}` },
            { label: 'Total Revisi / Aktual', value: `${formatNum(revSum)} ${row.unit}` },
            { label: 'Jumlah Lokasi', value: `${relevantSites.length} titik lokasi` },
          ],
          notes: row.notes,
        });
      });
    });

    // 7. Pengambilan Material (Gudang)
    matchedPickups.forEach((pickup) => {
      pickup.items.forEach((item) => {
        const target = Number(item.targetQty) || 0;
        const taken = Number(item.takenQty) || 0;
        const pct = target > 0 ? Math.round((taken / target) * 1000) / 10 : taken > 0 ? 100 : 0;
        const statusGroup: StatusGroup = pct >= 100 ? 'selesai' : pct > 0 ? 'proses' : 'belum';
        items.push({
          id: `pickup-${pickup.id}-${item.id}`,
          categoryId: 'pengambilan',
          categoryLabel: 'Pengambilan Material',
          sourceTab: 'pengambilan-material',
          title: item.materialName,
          subtitle: `${pickup.docCategory} ${pickup.documentNumber} · ${pickup.warehouseName}`,
          unit: item.unit,
          plannedValue: target,
          actualValue: taken,
          pct,
          metricLabel: `${formatNum(taken)} / ${formatNum(target)} ${item.unit}`,
          statusGroup,
          statusText: pct >= 100 ? 'Diambil Penuh' : pct > 0 ? 'Pengambilan Parsial' : 'Belum Diambil',
          details: [
            { label: 'Nomor Dokumen', value: `${pickup.docCategory} · ${pickup.documentNumber}` },
            { label: 'Gudang', value: pickup.warehouseName },
            { label: 'Tanggal Ambil', value: pickup.pickupDate },
            { label: 'Penerima', value: pickup.receiverName },
            { label: 'Target', value: `${formatNum(target)} ${item.unit}` },
            { label: 'Sudah Diambil', value: `${formatNum(taken)} ${item.unit}` },
          ],
          notes: item.notes || pickup.notes,
        });
      });
    });

    // 8. Material MDU & Non-MDU Summary
    const allMatSummary = [
      ...matchedMdu.map((m) => ({ ...m, groupType: 'MDU' as const })),
      ...matchedNonMdu.map((m) => ({ ...m, groupType: 'Non-MDU' as const })),
    ];
    const maxMatQty = Math.max(
      1,
      ...allMatSummary.map((m) => parseQuantityNumber(m.quantity))
    );
    allMatSummary.forEach((m) => {
      const qtyNum = parseQuantityNumber(m.quantity);
      const pct = Math.round((qtyNum / maxMatQty) * 1000) / 10;
      items.push({
        id: `mat-${m.groupType}-${m.id}`,
        categoryId: 'mdu-nonmdu',
        categoryLabel: 'MDU & Non-MDU',
        sourceTab: m.groupType === 'MDU' ? 'monitoring-mdu' : 'monitoring-nonmdu',
        title: m.material,
        subtitle: `${m.groupType} · ${m.category} · Satuan ${m.unit}`,
        unit: m.unit,
        plannedValue: maxMatQty,
        actualValue: qtyNum,
        pct,
        metricLabel: `${m.quantity} ${m.unit}`,
        statusGroup: qtyNum > 0 ? 'selesai' : 'belum',
        statusText: `${m.groupType} Terdata`,
        details: [
          { label: 'Jenis Material', value: m.groupType },
          { label: 'Kategori', value: m.category },
          { label: 'Kebutuhan / Kuantitas', value: `${m.quantity} ${m.unit}` },
          { label: 'Proporsi terhadap Max Item', value: `${pct}%` },
        ],
      });
    });

    // 9. Material Bongkar & Dokumen File Material
    const maxBongkarVol = Math.max(
      1,
      ...matchedBongkar.map((b) => Number(b.volumeBongkar) || 0)
    );
    matchedBongkar.forEach((b) => {
      const vol = Number(b.volumeBongkar) || 0;
      const pct =
        b.condition === 'Baik / Layak Pakai'
          ? 100
          : b.condition === 'Perlu Perbaikan'
            ? 60
            : Math.max(25, Math.round((vol / maxBongkarVol) * 100));
      const statusGroup: StatusGroup =
        b.condition === 'Baik / Layak Pakai' ? 'selesai' : 'proses';
      items.push({
        id: `bongkar-${b.id}`,
        categoryId: 'bongkar-file',
        categoryLabel: 'Bongkar & Dokumen',
        sourceTab: 'monitoring-bongkar',
        title: b.materialName,
        subtitle: `${b.category} · ${b.warehouseLocation} · ${b.dateBongkar}`,
        unit: b.unit,
        plannedValue: maxBongkarVol,
        actualValue: vol,
        pct,
        metricLabel: `${formatNum(vol)} ${b.unit} (${b.condition})`,
        statusGroup,
        statusText: b.condition,
        details: [
          { label: 'Kategori Bongkaran', value: b.category },
          { label: 'Volume Bongkar', value: `${formatNum(vol)} ${b.unit}` },
          { label: 'Kondisi', value: b.condition },
          { label: 'Lokasi Gudang', value: b.warehouseLocation },
          { label: 'Tanggal Bongkar', value: b.dateBongkar },
        ],
        notes: b.notes,
      });
    });

    matchedMaterialFiles.forEach((f) => {
      items.push({
        id: `file-${f.id}`,
        categoryId: 'bongkar-file',
        categoryLabel: 'Bongkar & Dokumen',
        sourceTab: 'file-material',
        title: f.title,
        subtitle: `${f.category} · ${f.fileName} (${f.fileType.toUpperCase()})`,
        unit: 'dokumen',
        plannedValue: 1,
        actualValue: 1,
        pct: 100,
        metricLabel: `Tersedia (${f.fileType.toUpperCase()})`,
        statusGroup: 'selesai',
        statusText: 'Dokumen Tersimpan',
        details: [
          { label: 'Kategori Dokumen', value: f.category },
          { label: 'Nama File', value: f.fileName },
          { label: 'Tanggal Upload', value: f.uploadedDate },
          { label: 'Diupload Oleh', value: f.uploadedBy || '-' },
        ],
        notes: f.notes,
      });
    });

    // 10. As-Built Drawing & Tagging Lokasi
    matchedAsbuilt.forEach((d) => {
      const nodeCount = d.nodes.length;
      const lineCount = d.lines.length;
      const stayCount = d.stays.length;
      const totalElements = nodeCount + lineCount + stayCount;
      const tmNodes = d.nodes.filter((n) => n.kind === 'tiang-tm').length;
      const trNodes = d.nodes.filter((n) => n.kind === 'tiang-tr').length;
      const garduNodes = d.nodes.filter((n) => n.kind.startsWith('gardu')).length;
      const pct = totalElements > 0 ? 100 : 25;

      items.push({
        id: `asbuilt-${d.id}`,
        categoryId: 'asbuilt-lokasi',
        categoryLabel: 'As-Built & Lokasi',
        sourceTab: 'asbuilt-drawing',
        title: d.drawingTitle || d.sheetTitle,
        subtitle: `As-Built Drawing · ${d.locationName} · ${d.drawingDate}`,
        unit: 'elemen',
        plannedValue: Math.max(totalElements, 1),
        actualValue: totalElements,
        pct,
        metricLabel: `${totalElements} elemen (${nodeCount} titik, ${lineCount} jalur)`,
        statusGroup: totalElements > 0 ? 'selesai' : 'proses',
        statusText: totalElements > 0 ? 'Gambar Terisi' : 'Draft Kosong',
        subBars: [
          {
            label: 'Tiang TM',
            actual: tmNodes,
            planned: Math.max(nodeCount, 1),
            unit: 'btg',
            pct: nodeCount > 0 ? Math.round((tmNodes / nodeCount) * 100) : 0,
          },
          {
            label: 'Tiang TR',
            actual: trNodes,
            planned: Math.max(nodeCount, 1),
            unit: 'btg',
            pct: nodeCount > 0 ? Math.round((trNodes / nodeCount) * 100) : 0,
          },
          {
            label: 'Gardu / Trafo',
            actual: garduNodes,
            planned: Math.max(nodeCount, 1),
            unit: 'unit',
            pct: nodeCount > 0 ? Math.round((garduNodes / nodeCount) * 100) : 0,
          },
          {
            label: 'Jalur Tarikan (SUTM/SUTR)',
            actual: lineCount,
            planned: Math.max(totalElements, 1),
            unit: 'segmen',
            pct: totalElements > 0 ? Math.round((lineCount / totalElements) * 100) : 0,
          },
        ],
        details: [
          { label: 'Judul Sheet', value: d.sheetTitle },
          { label: 'Lokasi', value: d.locationName },
          { label: 'Digambar / Diperiksa', value: `${d.drawnBy || '-'} / ${d.checkedBy || '-'}` },
          { label: 'Total Titik / Jalur / Stay', value: `${nodeCount} / ${lineCount} / ${stayCount}` },
        ],
        notes: d.notes,
      });
    });

    matchedLocationTags.forEach((tag) => {
      const isVerified = tag.status === 'Verified';
      const pct = isVerified ? 100 : 45;
      items.push({
        id: `tag-${tag.id}`,
        categoryId: 'asbuilt-lokasi',
        categoryLabel: 'As-Built & Lokasi',
        sourceTab: 'monitoring-tagging',
        title: tag.name,
        subtitle: `GPS Tagging · ${tag.type} · ${tag.lat.toFixed(5)}, ${tag.lng.toFixed(5)}`,
        unit: 'titik',
        plannedValue: 1,
        actualValue: isVerified ? 1 : 0,
        pct,
        metricLabel: isVerified ? 'Verified (1/1)' : 'Pending Verifikasi',
        statusGroup: isVerified ? 'selesai' : 'proses',
        statusText: tag.status,
        details: [
          { label: 'Tipe Titik', value: tag.type },
          { label: 'Koordinat', value: `${tag.lat.toFixed(6)}, ${tag.lng.toFixed(6)}` },
          { label: 'Cek Terakhir', value: tag.lastChecked },
          { label: 'Status', value: tag.status },
        ],
      });
    });

    // 11. Mandor & Man Power
    matchedMandors.forEach((mandor) => {
      const assignedCount = manpowerList.filter((mp) => mp.mandorId === mandor.id).length;
      const target = Math.max(Number(mandor.workerCount) || 0, assignedCount, 1);
      const pct = Math.round((assignedCount / target) * 1000) / 10;
      const statusGroup: StatusGroup =
        assignedCount >= target && mandor.status === 'Aktif On-Site'
          ? 'selesai'
          : assignedCount > 0 || mandor.status === 'Aktif On-Site'
            ? 'proses'
            : 'belum';
      items.push({
        id: `mandor-${mandor.id}`,
        categoryId: 'manpower',
        categoryLabel: 'Mandor & Manpower',
        sourceTab: 'mandor',
        title: `Mandor: ${mandor.name}`,
        subtitle: `${mandor.specialization} · ${mandor.workLocation} · ${mandor.status}`,
        unit: 'personil',
        plannedValue: target,
        actualValue: assignedCount,
        pct: Math.max(pct, mandor.status === 'Aktif On-Site' && assignedCount === 0 ? 35 : pct),
        metricLabel: `${assignedCount} / ${target} anggota terdata`,
        statusGroup,
        statusText: mandor.status,
        details: [
          { label: 'Vendor / Tim', value: mandor.subcontractorTeam },
          { label: 'Lokasi Utama', value: mandor.workLocation },
          { label: 'No. HP', value: mandor.phone },
          { label: 'Target Tim', value: `${mandor.workerCount} personil` },
          { label: 'Anggota Terdaftar', value: `${assignedCount} personil` },
        ],
        notes: mandor.notes,
      });
    });

    matchedManpower.forEach((mp) => {
      const hasNik = Boolean(mp.ktpNumber && mp.ktpNumber.trim());
      const hasPhoto = Boolean(mp.ktpPhotoUrl);
      const hasPhone = Boolean(mp.phone && mp.phone.trim());
      const isAktif = mp.status === 'Aktif On-Site';
      const score = (hasNik ? 1 : 0) + (hasPhoto ? 1 : 0) + (hasPhone ? 1 : 0) + (isAktif ? 1 : 0);
      const pct = Math.round((score / 4) * 100);
      items.push({
        id: `mp-${mp.id}`,
        categoryId: 'manpower',
        categoryLabel: 'Mandor & Manpower',
        sourceTab: 'monitoring-manpower',
        title: mp.name,
        subtitle: `${mp.role} · Mandor: ${mp.mandorName || '-'} · ${mp.status}`,
        unit: 'kelengkapan',
        plannedValue: 4,
        actualValue: score,
        pct,
        metricLabel: `${score}/4 berkas (${pct}%)`,
        statusGroup: pct >= 100 ? 'selesai' : pct >= 50 ? 'proses' : 'belum',
        statusText: mp.status,
        subBars: [
          { label: 'NIK KTP', actual: hasNik ? 1 : 0, planned: 1, unit: 'item', pct: hasNik ? 100 : 0 },
          { label: 'Foto KTP', actual: hasPhoto ? 1 : 0, planned: 1, unit: 'item', pct: hasPhoto ? 100 : 0 },
          { label: 'Kontak HP', actual: hasPhone ? 1 : 0, planned: 1, unit: 'item', pct: hasPhone ? 100 : 0 },
          { label: 'Status On-Site', actual: isAktif ? 1 : 0, planned: 1, unit: 'item', pct: isAktif ? 100 : 0 },
        ],
        details: [
          { label: 'Posisi / Keahlian', value: mp.role },
          { label: 'NIK KTP', value: mp.ktpNumber || 'Belum Diisi' },
          { label: 'Foto KTP', value: hasPhoto ? 'Terlampir' : 'Belum Ada' },
          { label: 'Mandor PJ', value: mp.mandorName || '-' },
          { label: 'No. HP', value: mp.phone || '-' },
          { label: 'Status', value: mp.status },
        ],
        notes: mp.notes,
      });
    });

    // 12. Biaya Operasional, Panjar & Armada
    const maxExpenseNominal = Math.max(
      1,
      ...matchedAngkutan.map((x) => Number(x.amount) || 0),
      ...matchedBuruh.map((x) => Number(x.amount) || 0),
      ...matchedBop.map((x) => Number(x.amount) || 0),
      ...matchedWageAdvances.map((x) => Number(x.amount) || 0),
      ...matchedVehicles.map((x) => Number(x.monthlyRate) || 0)
    );

    [...matchedAngkutan, ...matchedBuruh].forEach((c) => {
      const amt = Number(c.amount) || 0;
      const sharePct = Math.round((amt / maxExpenseNominal) * 1000) / 10;
      const isPaid = c.status === 'Paid' || c.status === 'Approved';
      items.push({
        id: `logcost-${c.id}`,
        categoryId: 'costs-vehicles',
        categoryLabel: 'Biaya, Panjar & Armada',
        sourceTab: c.type === 'Angkutan' ? 'bop-angkutan' : 'bop-buruh',
        title: `${c.type}: ${c.description || c.category}`,
        subtitle: `${c.category} · Tgl ${c.date} · Oleh ${c.submittedBy || '-'}`,
        unit: 'Rp',
        plannedValue: maxExpenseNominal,
        actualValue: amt,
        pct: sharePct,
        metricLabel: formatRupiah(amt),
        rupiahValue: amt,
        statusGroup: isPaid ? 'selesai' : 'proses',
        statusText: c.status,
        details: [
          { label: 'Jenis Biaya', value: `${c.type} - ${c.category}` },
          { label: 'Nominal', value: formatRupiah(amt) },
          { label: 'Tanggal', value: c.date },
          { label: 'Pengaju', value: c.submittedBy || '-' },
          { label: 'Status', value: c.status },
        ],
        notes: c.notes,
      });
    });

    matchedBop.forEach((b) => {
      const amt = Number(b.amount) || 0;
      const sharePct = Math.round((amt / maxExpenseNominal) * 1000) / 10;
      const statusGroup: StatusGroup =
        b.status === 'Disetujui' ? 'selesai' : b.status === 'Ditolak' ? 'belum' : 'proses';
      items.push({
        id: `bop-${b.id}`,
        categoryId: 'costs-vehicles',
        categoryLabel: 'Biaya, Panjar & Armada',
        sourceTab: 'bop-operasional',
        title: `BOP: ${b.description || b.category}`,
        subtitle: `${b.voucherNumber} · ${b.category} · ${b.date}`,
        unit: 'Rp',
        plannedValue: maxExpenseNominal,
        actualValue: amt,
        pct: sharePct,
        metricLabel: formatRupiah(amt),
        rupiahValue: amt,
        statusGroup,
        statusText: b.status,
        details: [
          { label: 'No. Voucher', value: b.voucherNumber },
          { label: 'Kategori', value: b.category },
          { label: 'Nominal', value: formatRupiah(amt) },
          { label: 'Pengaju / Disetujui', value: `${b.submittedBy} / ${b.approvedBy || '-'}` },
          { label: 'Status', value: b.status },
        ],
        notes: b.notes,
      });
    });

    matchedWageAdvances.forEach((w) => {
      const amt = Number(w.amount) || 0;
      const sharePct = Math.round((amt / maxExpenseNominal) * 1000) / 10;
      const statusGroup: StatusGroup =
        w.status === 'Paid' || w.status === 'Approved'
          ? 'selesai'
          : w.status === 'Rejected'
            ? 'belum'
            : 'proses';
      items.push({
        id: `panjar-${w.id}`,
        categoryId: 'costs-vehicles',
        categoryLabel: 'Biaya, Panjar & Armada',
        sourceTab: 'wage-advance',
        title: `Panjar Mandor ${w.mandorName}: ${w.description}`,
        subtitle: `Panjar Upah · Tgl ${w.date} · Pengaju ${w.submittedBy}`,
        unit: 'Rp',
        plannedValue: maxExpenseNominal,
        actualValue: amt,
        pct: sharePct,
        metricLabel: formatRupiah(amt),
        rupiahValue: amt,
        statusGroup,
        statusText: w.status,
        details: [
          { label: 'Mandor Penerima', value: w.mandorName },
          { label: 'Nominal Panjar', value: formatRupiah(amt) },
          { label: 'Tanggal', value: w.date },
          { label: 'Status', value: w.status },
        ],
        notes: w.notes,
      });
    });

    matchedVehicles.forEach((v) => {
      const rate = Number(v.monthlyRate) || 0;
      const sharePct = Math.round((rate / maxExpenseNominal) * 1000) / 10;
      items.push({
        id: `lease-${v.id}`,
        categoryId: 'costs-vehicles',
        categoryLabel: 'Biaya, Panjar & Armada',
        sourceTab: 'vehicle-lease',
        title: `Sewa ${v.vehicleType} (${v.plateNumber})`,
        subtitle: `Vendor: ${v.vendorName} · Kontrak ${v.contractNumber}`,
        unit: 'Rp/bln',
        plannedValue: maxExpenseNominal,
        actualValue: rate,
        pct: sharePct,
        metricLabel: `${formatRupiah(rate)}/bln`,
        rupiahValue: rate,
        statusGroup: v.status === 'Aktif' ? 'selesai' : 'proses',
        statusText: v.status,
        details: [
          { label: 'Plat Nomor', value: v.plateNumber },
          { label: 'Vendor Sewa', value: v.vendorName },
          { label: 'Biaya Sewa / Bulan', value: formatRupiah(rate) },
          { label: 'Periode', value: `${v.startDate} s.d ${v.endDate}` },
          { label: 'Status', value: v.status },
        ],
        notes: v.notes,
      });
    });

    matchedCompanyVehicles.forEach((v) => {
      const pct =
        v.status === 'Aktif Operasional' ? 100 : v.status === 'Standby / Pool' ? 70 : 35;
      items.push({
        id: `compveh-${v.id}`,
        categoryId: 'costs-vehicles',
        categoryLabel: 'Biaya, Panjar & Armada',
        sourceTab: 'vehicle-company',
        title: `${v.vehicleName} (${v.plateNumber})`,
        subtitle: `Kendaraan PT · ${v.type} · Driver: ${v.driverName}`,
        unit: 'status',
        plannedValue: 100,
        actualValue: pct,
        pct,
        metricLabel: v.status,
        statusGroup: v.status === 'Aktif Operasional' ? 'selesai' : 'proses',
        statusText: v.status,
        details: [
          { label: 'Tipe', value: v.type },
          { label: 'Driver', value: v.driverName },
          { label: 'Servis Terakhir', value: v.lastServiceDate },
          { label: 'Pajak Berikutnya', value: v.nextTaxDate },
        ],
        notes: v.notes,
      });
    });

    // 13. Alat Kerja, APD, Timeline, Tasks & Emergency
    matchedEquipment.forEach((eq) => {
      const pct =
        eq.status === 'Siap Pakai' || eq.status === 'Sedang Digunakan'
          ? 100
          : eq.status === 'Jadwal Kalibrasi'
            ? 50
            : 25;
      items.push({
        id: `eq-${eq.id}`,
        categoryId: 'field-ops',
        categoryLabel: 'Alat, APD, Timeline & Emergency',
        sourceTab: 'monitoring-alat',
        title: `${eq.name} (${eq.code})`,
        subtitle: `Alat Kerja · ${eq.category} · SN: ${eq.serialNumber}`,
        unit: 'status',
        plannedValue: 100,
        actualValue: pct,
        pct,
        metricLabel: eq.status,
        statusGroup: pct === 100 ? 'selesai' : 'proses',
        statusText: eq.status,
        details: [
          { label: 'Kategori Alat', value: eq.category },
          { label: 'Serial Number', value: eq.serialNumber },
          { label: 'Kalibrasi Terakhir', value: eq.lastCalibrated },
          { label: 'Kalibrasi Berikutnya', value: eq.nextCalibration },
          { label: 'Penanggung Jawab', value: eq.assignedWorkerName || '-' },
        ],
      });
    });

    matchedWorkers.forEach((w) => {
      const verified = Boolean(w.ppeVerified);
      const pct = verified ? 100 : 40;
      items.push({
        id: `apd-${w.id}`,
        categoryId: 'field-ops',
        categoryLabel: 'Alat, APD, Timeline & Emergency',
        sourceTab: 'monitoring-apd',
        title: `APD: ${w.name}`,
        subtitle: `${w.role} · ${w.certification} · Presensi: ${w.status}`,
        unit: 'APD',
        plannedValue: 1,
        actualValue: verified ? 1 : 0,
        pct,
        metricLabel: verified ? 'APD Terverifikasi' : 'Perlu Cek APD',
        statusGroup: verified ? 'selesai' : 'proses',
        statusText: verified ? 'Lengkap K3' : 'Belum Verifikasi',
        details: [
          { label: 'NIP', value: w.nip },
          { label: 'Keahlian', value: w.role },
          { label: 'Sertifikasi K3', value: w.certification },
          { label: 'Masa Berlaku K3', value: w.k3CertExpiry },
          { label: 'Status Presensi', value: w.status },
        ],
      });
    });

    matchedTasks.forEach((t) => {
      const pct =
        t.status === 'Selesai'
          ? 100
          : t.status === 'Menunggu Inspeksi K3'
            ? 80
            : t.status === 'Dalam Proses'
              ? 50
              : 0;
      items.push({
        id: `task-${t.id}`,
        categoryId: 'field-ops',
        categoryLabel: 'Alat, APD, Timeline & Emergency',
        sourceTab: 'tasks',
        title: t.taskTitle,
        subtitle: `Tugas Kerja · Prioritas ${t.priority} · Due ${t.dueDate}`,
        unit: 'progres',
        plannedValue: 100,
        actualValue: pct,
        pct,
        metricLabel: `${pct}% (${t.status})`,
        statusGroup: t.status === 'Selesai' ? 'selesai' : pct > 0 ? 'proses' : 'belum',
        statusText: t.status,
        details: [
          { label: 'Prioritas', value: t.priority },
          { label: 'Status JSA', value: t.jsaStatus },
          { label: 'Tegangan', value: t.voltageLevel },
          { label: 'Lokasi', value: t.locationDetails },
          { label: 'Target Selesai', value: t.dueDate },
        ],
      });
    });

    matchedPlanItems.forEach((p) => {
      const done = p.status === 'Selesai';
      items.push({
        id: `plan-${p.id}`,
        categoryId: 'field-ops',
        categoryLabel: 'Alat, APD, Timeline & Emergency',
        sourceTab: 'monitoring-timeline',
        title: p.description,
        subtitle: `Timeline Rencana · Tanggal ${p.date}`,
        unit: 'milestone',
        plannedValue: 1,
        actualValue: done ? 1 : 0,
        pct: done ? 100 : 25,
        metricLabel: p.status,
        statusGroup: done ? 'selesai' : 'proses',
        statusText: p.status,
        details: [
          { label: 'Tanggal Rencana', value: p.date },
          { label: 'Status', value: p.status },
        ],
      });
    });

    matchedEmergency.forEach((e) => {
      const done = e.status === 'Selesai / Normal';
      const pct = done ? 100 : e.status === 'Dalam Penanganan (On-Site)' ? 55 : 25;
      items.push({
        id: `emg-${e.id}`,
        categoryId: 'field-ops',
        categoryLabel: 'Alat, APD, Timeline & Emergency',
        sourceTab: 'monitoring-pekerjaan',
        title: `${e.workType || 'Emergency'}: ${e.locationName}`,
        subtitle: `Tiket ${e.ticketNumber} · ${e.severity} · Mandor ${e.mandorName}`,
        unit: 'penanganan',
        plannedValue: 100,
        actualValue: pct,
        pct,
        metricLabel: `${pct}% (${e.status})`,
        statusGroup: done ? 'selesai' : 'proses',
        statusText: e.status,
        details: [
          { label: 'Nomor Tiket', value: e.ticketNumber },
          { label: 'Severity', value: e.severity },
          { label: 'Mandor & Tim', value: `${e.mandorName} (${e.teamCount} orang)` },
          { label: 'Waktu Lapor', value: e.reportedTime },
          { label: 'Tindakan', value: e.actionTaken || '-' },
        ],
        notes: e.description || e.notes,
      });
    });

    return items;
  }, [
    selectedSpbj,
    matchedBoq,
    matchedRealizations,
    matchedSCurves,
    matchedPreparations,
    matchedManualCalcs,
    matchedAllocations,
    matchedPickups,
    matchedMdu,
    matchedNonMdu,
    matchedBongkar,
    matchedMaterialFiles,
    matchedAsbuilt,
    matchedLocationTags,
    matchedMandors,
    matchedManpower,
    manpowerList,
    matchedAngkutan,
    matchedBuruh,
    matchedBop,
    matchedWageAdvances,
    matchedVehicles,
    matchedCompanyVehicles,
    matchedEquipment,
    matchedWorkers,
    matchedTasks,
    matchedPlanItems,
    matchedEmergency,
  ]);

  // Category-level statistics for interactive Category Progress Bar Chart
  const categoryStats = useMemo(() => {
    return CATEGORY_META.map((cat) => {
      const catItems = allUnifiedItems.filter((i) => i.categoryId === cat.id);
      const count = catItems.length;
      const doneCount = catItems.filter((i) => i.statusGroup === 'selesai').length;
      const avgPct =
        count > 0
          ? Math.round(
              (catItems.reduce((sum, i) => sum + clampBarWidth(i.pct), 0) / count) * 10
            ) / 10
          : 0;
      return {
        ...cat,
        count,
        doneCount,
        avgPct,
      };
    });
  }, [allUnifiedItems]);

  const populatedCategories = useMemo(
    () => categoryStats.filter((c) => c.count > 0),
    [categoryStats]
  );

  const overallWeightedProgress = useMemo(() => {
    if (allUnifiedItems.length === 0) return 0;
    const sum = allUnifiedItems.reduce((acc, item) => acc + clampBarWidth(item.pct), 0);
    return Math.round((sum / allUnifiedItems.length) * 10) / 10;
  }, [allUnifiedItems]);

  // Filtered & sorted list for active tab
  const visibleItems = useMemo(() => {
    let list = allUnifiedItems;
    if (activeSummaryTab !== 'all-items' && activeSummaryTab !== 'overview') {
      list = list.filter((i) => i.categoryId === activeSummaryTab);
    }
    if (statusFilter !== 'all') {
      list = list.filter((i) => i.statusGroup === statusFilter);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (i) =>
          i.title.toLowerCase().includes(q) ||
          i.subtitle.toLowerCase().includes(q) ||
          i.categoryLabel.toLowerCase().includes(q) ||
          i.statusText.toLowerCase().includes(q) ||
          (i.notes || '').toLowerCase().includes(q)
      );
    }
    if (sortMode === 'pct-desc') {
      list = [...list].sort((a, b) => b.pct - a.pct);
    } else if (sortMode === 'pct-asc') {
      list = [...list].sort((a, b) => a.pct - b.pct);
    } else if (sortMode === 'value-desc') {
      list = [...list].sort(
        (a, b) => (b.rupiahValue ?? b.actualValue) - (a.rupiahValue ?? a.actualValue)
      );
    }
    return list;
  }, [allUnifiedItems, activeSummaryTab, statusFilter, searchQuery, sortMode]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleExpandAllVisible = () => {
    const anyCollapsed = visibleItems.some((item) => !expandedIds[item.id]);
    if (anyCollapsed) {
      const next: Record<string, boolean> = { ...expandedIds };
      visibleItems.forEach((item) => {
        next[item.id] = true;
      });
      setExpandedIds(next);
    } else {
      setExpandedIds({});
    }
  };

  // Cross-platform jsPDF export (replaces legacy window.open)
  const handleExportPdf = async () => {
    if (!selectedSpbj || isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();

      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, pageWidth, 28, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text('PT SAPTA MANUNGGAL KARYA - DIVISI ME', 14, 11);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.text('Laporan Rangkuman Konsolidasi Progress Semua Item SPBJ', 14, 17.5);
      doc.setFontSize(8);
      doc.text(
        `Dicetak: ${new Date().toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })}`,
        14,
        23
      );

      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(`SPBJ: ${selectedSpbj.spbjNumber} (${selectedSpbj.up3Name})`, 14, 36);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(`Proyek: ${selectedSpbj.projectName}`, 14, 41.5, { maxWidth: pageWidth - 28 });
      doc.text(
        `Nilai Kontrak: ${selectedSpbj.contractValue} | Masa Berlaku: ${selectedSpbj.startDate || '-'} s.d ${selectedSpbj.contractEndDate} (${daysLeft} hari)`,
        14,
        49
      );
      doc.text(
        `Total Item Terkonsolidasi: ${allUnifiedItems.length} item | Rata-rata Progres Keseluruhan: ${overallWeightedProgress}%`,
        14,
        54.5
      );

      // Section 1: Category Progress Matrix
      autoTable(doc, {
        startY: 60,
        head: [['Kategori Pekerjaan', 'Jumlah Item', 'Item Selesai', 'Rata-rata Progres (%)']],
        body: populatedCategories.map((c) => [
          c.label,
          String(c.count),
          String(c.doneCount),
          `${c.avgPct}%`,
        ]),
        styles: { fontSize: 8, cellPadding: 2.2 },
        headStyles: { fillColor: [15, 23, 42], textColor: 255 },
      });

      // Section 2: All Items Progress
      const lastY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 110;
      autoTable(doc, {
        startY: lastY + 7,
        head: [['No', 'Kategori', 'Uraian Item Pekerjaan', 'Capaian / Metrik', 'Progres (%)', 'Status']],
        body: allUnifiedItems.map((item, idx) => [
          String(idx + 1),
          item.categoryLabel,
          item.title,
          item.metricLabel,
          `${item.pct}%`,
          item.statusText,
        ]),
        styles: { fontSize: 7.5, cellPadding: 2 },
        headStyles: { fillColor: [30, 41, 59], textColor: 255 },
        columnStyles: {
          0: { cellWidth: 8, halign: 'center' },
          1: { cellWidth: 28 },
          2: { cellWidth: 58 },
          3: { cellWidth: 36 },
          4: { cellWidth: 18, halign: 'right' },
          5: { cellWidth: 28 },
        },
      });

      const safeNo = selectedSpbj.spbjNumber.replace(/[^a-zA-Z0-9_-]+/g, '_');
      await exportPdfCrossPlatform(doc, `Rangkuman_Progress_${safeNo}.pdf`);
    } finally {
      setIsExportingPdf(false);
    }
  };

  if (!selectedSpbj) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center text-slate-500 dark:text-slate-400">
        <FileText className="w-12 h-12 mx-auto mb-3 text-slate-400 dark:text-slate-600" />
        <h3 className="text-base font-bold text-slate-900 dark:text-white">
          Belum Ada Data SPBJ Kontrak
        </h3>
        <p className="text-xs mt-1">
          Silakan daftarkan SPBJ kontrak baru terlebih dahulu untuk melihat rangkuman progres.
        </p>
      </div>
    );
  }

  const hoveredStat = hoveredCat
    ? populatedCategories.find((c) => c.id === hoveredCat) || null
    : null;

  const doneTotal = allUnifiedItems.filter((i) => i.statusGroup === 'selesai').length;
  const inProgressTotal = allUnifiedItems.filter((i) => i.statusGroup === 'proses').length;
  const notStartedTotal = allUnifiedItems.filter((i) => i.statusGroup === 'belum').length;

  const renderInteractiveBarCard = (item: UnifiedProgressItem) => {
    const tone = getBarTone(item.pct, item.statusGroup);
    const fillWidth = clampBarWidth(item.pct);
    const isExpanded = Boolean(expandedIds[item.id]);

    return (
      <div
        key={item.id}
        className={`rounded-xl border transition-colors ${
          isExpanded
            ? 'bg-slate-50/90 dark:bg-slate-950/90 border-amber-400/60 dark:border-amber-500/50'
            : 'bg-white dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
        }`}
      >
        {/* Main Clickable Bar Row */}
        <button
          type="button"
          onClick={() => toggleExpand(item.id)}
          className={`w-full text-left cursor-pointer ${compactView ? 'p-3' : 'p-3.5 sm:p-4'}`}
          aria-expanded={isExpanded}
        >
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 min-w-0">
                <span className={`w-2 h-2 rounded-full shrink-0 ${tone.dot}`} />
                <span className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                  {item.title}
                </span>
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {item.categoryLabel} · {item.subtitle} · <span className="font-semibold text-slate-700 dark:text-slate-300">{item.statusText}</span>
              </div>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
              <div className="text-left sm:text-right">
                <div className={`font-mono tabular-nums font-bold text-xs sm:text-sm ${tone.text}`}>
                  {formatNum(item.pct, 1)}%
                </div>
                <div className="font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-400">
                  {item.metricLabel}
                </div>
              </div>
              <span className="text-slate-400 dark:text-slate-500">
                {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </span>
            </div>
          </div>

          {/* Interactive Horizontal Bar Chart per Item */}
          <div className="mt-2.5">
            <div className="relative w-full h-3 bg-slate-100 dark:bg-slate-900 rounded-full overflow-hidden border border-slate-200 dark:border-slate-800">
              {/* Subtle reference tick lines at 25%, 50%, 75% */}
              <div className="absolute inset-y-0 left-1/4 w-px bg-slate-300/60 dark:bg-slate-700/70 z-10 pointer-events-none" />
              <div className="absolute inset-y-0 left-1/2 w-px bg-slate-300/60 dark:bg-slate-700/70 z-10 pointer-events-none" />
              <div className="absolute inset-y-0 left-3/4 w-px bg-slate-300/60 dark:bg-slate-700/70 z-10 pointer-events-none" />

              <div
                className={`h-full rounded-full transition-all duration-500 ease-out ${tone.fill}`}
                style={{ width: `${fillWidth}%` }}
              />
            </div>
            {!compactView && (
              <div className="mt-1 flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                <span>0%</span>
                <span>25%</span>
                <span>50%</span>
                <span>75%</span>
                <span>100%</span>
              </div>
            )}
          </div>
        </button>

        {/* Expanded Interactive Inspector */}
        {isExpanded && (
          <div className="px-3.5 sm:px-4 pb-4 pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-3">
            {/* Sub-bar charts if item has TM/TR, weekly, site, or completeness breakdown */}
            {item.subBars && item.subBars.length > 0 && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-2">
                <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <BarChart3 className="w-3.5 h-3.5 text-amber-500" />
                  Rincian Diagram Batang Komponen
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {item.subBars.map((sb, idx) => {
                    const sbTone = getBarTone(
                      sb.pct,
                      sb.pct >= 100 ? 'selesai' : sb.pct > 0 ? 'proses' : 'belum'
                    );
                    return (
                      <div key={idx} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-medium text-slate-700 dark:text-slate-300 truncate pr-2">
                            {sb.label}
                          </span>
                          <span className={`font-mono tabular-nums font-bold shrink-0 ${sbTone.text}`}>
                            {formatNum(sb.pct, 1)}% ({sb.unit === 'Rp' ? formatRupiah(sb.actual) : `${formatNum(sb.actual)}/${formatNum(sb.planned)} ${sb.unit}`})
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${sbTone.fill}`}
                            style={{ width: `${clampBarWidth(sb.pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Key-Value Metadata Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 text-xs">
              {item.details.map((d, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800"
                >
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">{d.label}</div>
                  <div className="font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                    {d.value}
                  </div>
                </div>
              ))}
            </div>

            {item.notes && (
              <div className="text-[11px] text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5">
                <span className="font-bold text-slate-700 dark:text-slate-200">Catatan: </span>
                {item.notes}
              </div>
            )}

            {setActiveTab && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveTab(item.sourceTab);
                  }}
                  className="app-accent-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer"
                >
                  <span>Buka di Menu Asli ({item.categoryLabel})</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Top Header & SPBJ Selector */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-600 dark:text-amber-400 mb-1">
              <BarChart3 className="w-4 h-4" />
              <span>Rangkuman Progress Interaktif · Semua Item Pekerjaan</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Konsolidasi Progress Per Item SPBJ
            </h1>
            <p className="text-slate-600 dark:text-slate-400 text-xs sm:text-sm mt-1 max-w-2xl">
              Diagram batang interaktif untuk seluruh item pekerjaan dari BOQ, Realisasi Fisik, Kurva S, Persiapan MDU, Alokasi, Pengambilan, Perhitungan Manual, As-Built, Manpower, Biaya hingga K3.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={isExportingPdf}
              className="app-accent-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              <span>{isExportingPdf ? 'Menyiapkan PDF...' : 'Cetak Rangkuman (PDF)'}</span>
            </button>
          </div>
        </div>

        {/* SPBJ Selector Bar */}
        <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <FileText className="w-4 h-4 text-amber-500 shrink-0" />
            <label htmlFor="spbj-summary-select" className="text-xs font-bold text-slate-700 dark:text-slate-300 shrink-0">
              Pilih SPBJ:
            </label>
            <select
              id="spbj-summary-select"
              value={selectedSpbj.id}
              onChange={(e) => {
                setSelectedSpbjId(e.target.value);
                setExpandedIds({});
              }}
              className="flex-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-bold rounded-lg px-3 py-2 focus:outline-hidden focus:border-amber-500 min-w-0"
            >
              {spbjList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id} · {s.spbjNumber} ({s.up3Name} - {s.projectName})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums font-bold shrink-0 text-slate-700 dark:text-slate-300">
            <span>
              Kontrak: <strong className="text-amber-600 dark:text-amber-400">{selectedSpbj.contractValue}</strong>
            </span>
            <span className="text-slate-300 dark:text-slate-700">·</span>
            <span className={daysLeft > 30 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
              Sisa {daysLeft} Hari
            </span>
          </div>
        </div>

        {/* 6 Compact Executive KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Total Item Pekerjaan</span>
            <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
              {allUnifiedItems.length} Item
            </div>
          </div>
          <div className="bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Rata-rata Progres</span>
            <div className="text-base font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
              {overallWeightedProgress}%
            </div>
          </div>
          <div className="bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Realisasi BOQ</span>
            <div className="text-sm font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1 truncate">
              {formatRupiah(totalBoqRealizedValue)}
            </div>
          </div>
          <div className="bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Biaya Operasional & Armada</span>
            <div className="text-sm font-bold font-mono tabular-nums text-sky-600 dark:text-sky-400 mt-1 truncate">
              {formatRupiah(totalAllOperationalCosts)}
            </div>
          </div>
          <div className="bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Manpower On-Site</span>
            <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
              {matchedManpower.length} Org
            </div>
          </div>
          <div className="bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Kategori Terisi</span>
            <div className="text-base font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
              {populatedCategories.length} / {CATEGORY_META.length}
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Category Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setActiveSummaryTab('all-items')}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer border ${
            activeSummaryTab === 'all-items'
              ? 'app-accent-btn border-transparent'
              : 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>Semua Item ({allUnifiedItems.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSummaryTab('overview')}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer border ${
            activeSummaryTab === 'overview'
              ? 'app-accent-btn border-transparent'
              : 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Grafik Kategori & Kontrak</span>
        </button>

        {categoryStats.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSummaryTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSummaryTab(tab.id)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer border ${
                isActive
                  ? 'app-accent-btn border-transparent'
                  : 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.shortLabel}</span>
              <span className="font-mono tabular-nums opacity-75">({tab.count})</span>
            </button>
          );
        })}
      </div>

      {/* INTERACTIVE CATEGORY BAR CHART + CONTRACT OVERVIEW */}
      {(activeSummaryTab === 'overview' || activeSummaryTab === 'all-items') && (
        <div className="space-y-5">
          {/* Interactive Master Bar Chart across ALL Categories */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-amber-500" />
                  Diagram Batang Progres per Kategori Pekerjaan
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Klik batang kategori di bawah untuk langsung memfilter diagram batang item pada kategori tersebut.
                </p>
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                {hoveredStat
                  ? `${hoveredStat.label}: ${hoveredStat.avgPct}% (${hoveredStat.doneCount}/${hoveredStat.count} selesai)`
                  : `Selesai: ${doneTotal} · Proses: ${inProgressTotal} · Belum: ${notStartedTotal}`}
              </div>
            </div>

            {populatedCategories.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">
                Belum ada item pekerjaan yang terhubung dengan SPBJ ini.
              </p>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {populatedCategories.map((cat) => {
                  const Icon = cat.icon;
                  const tone = getBarTone(
                    cat.avgPct,
                    cat.avgPct >= 100 ? 'selesai' : cat.avgPct > 0 ? 'proses' : 'belum'
                  );
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onMouseEnter={() => setHoveredCat(cat.id)}
                      onMouseLeave={() => setHoveredCat(null)}
                      onClick={() => setActiveSummaryTab(cat.id)}
                      className="text-left p-3 rounded-xl border transition-all cursor-pointer bg-slate-50/70 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 hover:border-amber-400/70"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                        <span className="font-bold text-slate-900 dark:text-white flex items-center gap-2 truncate">
                          <Icon className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          <span className="truncate">{cat.label}</span>
                        </span>
                        <span className={`font-mono tabular-nums font-bold shrink-0 ${tone.text}`}>
                          {cat.avgPct}% · {cat.count} item
                        </span>
                      </div>
                      <div className="relative w-full h-3 bg-white dark:bg-slate-900 rounded-full overflow-hidden border border-slate-200 dark:border-slate-800">
                        <div className="absolute inset-y-0 left-1/4 w-px bg-slate-200 dark:bg-slate-800 z-10" />
                        <div className="absolute inset-y-0 left-1/2 w-px bg-slate-200 dark:bg-slate-800 z-10" />
                        <div className="absolute inset-y-0 left-3/4 w-px bg-slate-200 dark:bg-slate-800 z-10" />
                        <div
                          className={`h-full rounded-full transition-all duration-500 ease-out ${tone.fill}`}
                          style={{ width: `${clampBarWidth(cat.avgPct)}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {activeSummaryTab === 'overview' && (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* Contract Document Card */}
                <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <FileText className="w-4 h-4 text-amber-500" />
                      Informasi Dokumen SPBJ Kontrak
                    </h3>
                    <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      {selectedSpbj.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 text-[11px]">Nomor SPBJ Contract</span>
                      <p className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">{selectedSpbj.spbjNumber}</p>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 text-[11px]">Unit Listrik / UP3</span>
                      <p className="font-bold text-amber-600 dark:text-amber-400 mt-0.5">{selectedSpbj.up3Name}</p>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 text-[11px]">Nama Proyek & Lokasi</span>
                      <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">{selectedSpbj.projectName}</p>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 text-[11px]">Vendor Pelaksana</span>
                      <p className="font-bold text-slate-900 dark:text-white mt-0.5">{selectedSpbj.vendorCompany || 'PT Sapta Manunggal Karya'}</p>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 text-[11px]">Masa Berlaku Kontrak</span>
                      <p className="font-mono text-slate-700 dark:text-slate-300 mt-0.5">
                        {selectedSpbj.startDate || '-'} s.d {selectedSpbj.contractEndDate}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 text-[11px]">Nilai Total SPBJ</span>
                      <p className="font-mono font-bold text-emerald-600 dark:text-emerald-400 text-sm mt-0.5">
                        {selectedSpbj.contractValue}
                      </p>
                    </div>
                  </div>

                  {selectedSpbj.scopeOfWork && (
                    <div className="bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
                      <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider block mb-1">
                        Scope Pekerjaan SPBJ
                      </span>
                      <p className="text-slate-700 dark:text-slate-300 text-xs">{selectedSpbj.scopeOfWork}</p>
                    </div>
                  )}
                </div>

                {/* Site Finance Recap */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-3">
                  <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <DollarSign className="w-4 h-4 text-emerald-500" />
                      Rekap Keuangan Lapangan
                    </h3>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-800/60">
                      <span className="text-slate-500 dark:text-slate-400">Total Nilai BOQ (RAB)</span>
                      <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-200">{formatRupiah(totalBoqContractValue)}</span>
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-800/60">
                      <span className="text-slate-500 dark:text-slate-400">Realisasi BOQ Fisik</span>
                      <span className="font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">{formatRupiah(totalBoqRealizedValue)}</span>
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-800/60">
                      <span className="text-slate-500 dark:text-slate-400">Angkutan & Logistik</span>
                      <span className="font-mono tabular-nums font-semibold text-sky-600 dark:text-sky-400">{formatRupiah(totalAngkutanCost)}</span>
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-800/60">
                      <span className="text-slate-500 dark:text-slate-400">Upah Buruh Lapangan</span>
                      <span className="font-mono tabular-nums font-semibold text-amber-600 dark:text-amber-400">{formatRupiah(totalBuruhCost)}</span>
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-800/60">
                      <span className="text-slate-500 dark:text-slate-400">BOP Kas Kecil</span>
                      <span className="font-mono tabular-nums font-semibold text-purple-600 dark:text-purple-400">{formatRupiah(totalBopCost)}</span>
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-800/60">
                      <span className="text-slate-500 dark:text-slate-400">Panjar Mandor</span>
                      <span className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-300">{formatRupiah(totalWageAdvanceCost)}</span>
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-800/60">
                      <span className="text-slate-500 dark:text-slate-400">Sewa Armada Mobil</span>
                      <span className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-300">{formatRupiah(totalVehicleLeaseCost)}</span>
                    </div>
                    <div className="pt-2">
                      <div className="bg-slate-50 dark:bg-slate-950 p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex justify-between items-center">
                        <span className="text-slate-700 dark:text-slate-300 font-bold text-xs">Total Pengeluaran Site</span>
                        <span className="font-mono tabular-nums font-extrabold text-amber-600 dark:text-amber-400 text-sm">{formatRupiah(totalAllOperationalCosts)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <SCurvePreviewCard
                sCurveProjects={matchedSCurves.length > 0 ? matchedSCurves : sCurveProjects}
                selectedUp3Filter={selectedSpbj.up3Name}
                onOpenFullKurvaS={() => setActiveTab?.('monitoring-kurva-s')}
              />
            </>
          )}
        </div>
      )}

      {/* ALL-ITEMS & PER-CATEGORY INTERACTIVE BAR CHART EXPLORER */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
        {/* Interactive Filter & Sort Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-500" />
              {activeSummaryTab === 'all-items' || activeSummaryTab === 'overview'
                ? `Diagram Batang Semua Item Pekerjaan (${visibleItems.length} Item)`
                : `Diagram Batang ${CATEGORY_META.find((c) => c.id === activeSummaryTab)?.label} (${visibleItems.length} Item)`}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Klik baris item mana saja untuk membuka detail rincian, sub-diagram komponen, serta akses cepat ke menu sumbernya.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCompactView((v) => !v)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer hover:border-amber-400"
            >
              {compactView ? 'Mode Detail' : 'Mode Ringkas'}
            </button>
            <button
              type="button"
              onClick={toggleExpandAllVisible}
              disabled={visibleItems.length === 0}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer hover:border-amber-400 disabled:opacity-50"
            >
              {visibleItems.some((item) => !expandedIds[item.id]) ? 'Buka Semua Detail' : 'Tutup Semua Detail'}
            </button>
          </div>
        </div>

        {/* Search + Status Filter + Sort */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama pekerjaan, material, mandor, gudang, catatan..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-amber-500"
            />
          </div>

          <div className="md:col-span-4 flex items-center gap-1 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl p-1">
            {[
              { key: 'all' as const, label: 'Semua' },
              { key: 'selesai' as const, label: 'Selesai' },
              { key: 'proses' as const, label: 'Proses' },
              { key: 'belum' as const, label: 'Belum' },
            ].map((st) => (
              <button
                key={st.key}
                type="button"
                onClick={() => setStatusFilter(st.key)}
                className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  statusFilter === st.key
                    ? 'app-accent-btn'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          <div className="md:col-span-3 flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-slate-400 shrink-0" />
            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              aria-label="Urutkan item progres"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-amber-500"
            >
              <option value="default">Urutan Per Kategori</option>
              <option value="pct-desc">Progres Tertinggi (%)</option>
              <option value="pct-asc">Progres Terendah (%)</option>
              <option value="value-desc">Volume / Nilai Terbesar</option>
            </select>
          </div>
        </div>

        {/* Item Bar Chart Stack */}
        {visibleItems.length === 0 ? (
          <div className="py-10 text-center text-slate-500 dark:text-slate-400 space-y-2 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
            <AlertTriangle className="w-8 h-8 mx-auto text-slate-400" />
            <p className="text-xs font-semibold">Tidak ada item pekerjaan yang sesuai filter.</p>
            {(searchQuery || statusFilter !== 'all' || activeSummaryTab !== 'all-items') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                  setActiveSummaryTab('all-items');
                }}
                className="text-xs font-bold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
              >
                Reset Filter & Tampilkan Semua Item
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            {visibleItems.map(renderInteractiveBarCard)}
          </div>
        )}
      </div>
    </div>
  );
};
