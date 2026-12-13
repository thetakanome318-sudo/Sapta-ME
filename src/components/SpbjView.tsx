import React, { useMemo, useState } from 'react';
import { SpbjContract, Project, BoqItem, Mandor, ManpowerRecord, LogisticsLaborCost, BopItem, VehicleLease, EmergencyWork, MaterialBongkarItem, MaterialSummaryItem, Equipment, TaskAssignment, LocationTag, Worker, SCurveProject, WorkRealizationSheet, WorkPreparationItem, ManualJobCalculation, MaterialAllocationSheet, MaterialPickupRecord, MaterialFileRecord, AsbuiltDrawingSheet, VehicleCompany, WageAdvance, PlanItem } from '../types';
import { 
  FileText, 
  Plus, 
  Search, 
  Calendar, 
  Building2, 
  DollarSign, 
  AlertTriangle, 
  CheckCircle2, 
  Clock, 
  Edit3, 
  Zap,
  ShieldCheck,
  ChevronRight,
  Layers,
  Eye,
  ArrowLeft,
  Trash2,
  X,
  TrendingUp,
  Briefcase
} from 'lucide-react';
import { SpbjSummaryView } from './SpbjSummaryView';
import { SCurvePreviewCard } from './SCurvePreviewCard';

interface SpbjViewProps {
  spbjList: SpbjContract[];
  projects: Project[];
  onAddSpbj: (newSpbj: SpbjContract) => void;
  onUpdateSpbjEndDate: (spbjId: string, newEndDate: string, newStatus?: SpbjContract['status']) => void;
  onUpdateSpbj?: (updatedSpbj: SpbjContract) => void;
  onDeleteSpbj?: (spbjId: string) => void;
  activeTab?: string;
  setActiveTab?: (tab: string) => void;
  onOpenSummary?: (spbjId: string) => void;
  boqItems?: BoqItem[];
  mandors?: Mandor[];
  manpowerList?: ManpowerRecord[];
  logisticsLaborCosts?: LogisticsLaborCost[];
  bopItems?: BopItem[];
  leaseVehicles?: VehicleLease[];
  emergencyWorks?: EmergencyWork[];
  materialBongkarItems?: MaterialBongkarItem[];
  mduMaterials?: MaterialSummaryItem[];
  nonMduMaterials?: MaterialSummaryItem[];
  equipment?: Equipment[];
  tasks?: TaskAssignment[];
  locationTags?: LocationTag[];
  workers?: Worker[];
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
  onOpenKurvaS?: (spbjId?: string) => void;
}

const parseContractRupiah = (val?: string): number => {
  if (!val) return 0;
  const digits = val.replace(/[^0-9]/g, '');
  return digits ? Number(digits) : 0;
};

const formatCompactRupiah = (val: number): string => {
  if (val >= 1_000_000_000) {
    return `Rp${(val / 1_000_000_000).toFixed(2).replace('.', ',')} M`;
  }
  if (val >= 1_000_000) {
    return `Rp${(val / 1_000_000).toFixed(1).replace('.', ',')} Jt`;
  }
  return `Rp${Math.round(val).toLocaleString('id-ID')}`;
};

export const SpbjView: React.FC<SpbjViewProps> = ({
  spbjList,
  projects,
  onAddSpbj,
  onUpdateSpbjEndDate,
  onUpdateSpbj,
  onDeleteSpbj,
  activeTab,
  setActiveTab,
  onOpenSummary,
  boqItems = [],
  mandors = [],
  manpowerList = [],
  logisticsLaborCosts = [],
  bopItems = [],
  leaseVehicles = [],
  emergencyWorks = [],
  materialBongkarItems = [],
  mduMaterials = [],
  nonMduMaterials = [],
  equipment = [],
  tasks = [],
  locationTags = [],
  workers = [],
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
  onOpenKurvaS,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [up3Filter, setUp3Filter] = useState('all');
  const [showForm, setShowForm] = useState(false);

  // View Mode: 'table' or 'summary'
  const [viewMode, setViewMode] = useState<'table' | 'summary'>('table');
  const [selectedSummarySpbjId, setSelectedSummarySpbjId] = useState<string>(spbjList[0]?.id || '');

  // Form Input State
  const [spbjNumber, setSpbjNumber] = useState('');
  const [projectNameInput, setProjectNameInput] = useState('');
  const [up3Name, setUp3Name] = useState('UP3 Tual');
  const [contractEndDate, setContractEndDate] = useState('2026-12-31');
  const [startDate, setStartDate] = useState('2026-08-19');
  const [contractValue, setContractValue] = useState('');
  const [scopeOfWork, setScopeOfWork] = useState('');
  const [notes, setNotes] = useState('');

  // Addendum Modal State
  const [editingSpbj, setEditingSpbj] = useState<SpbjContract | null>(null);
  const [editDateInput, setEditDateInput] = useState('');

  // Full Edit Modal State
  const [editFullTarget, setEditFullTarget] = useState<SpbjContract | null>(null);
  const [editSpbjNumber, setEditSpbjNumber] = useState('');
  const [editUp3Name, setEditUp3Name] = useState('');
  const [editProjectName, setEditProjectName] = useState('');
  const [editContractValue, setEditContractValue] = useState('');
  const [editStartDate, setEditStartDate] = useState('');
  const [editEndDate, setEditEndDate] = useState('');
  const [editScopeOfWork, setEditScopeOfWork] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Delete Confirmation Modal State
  const [deleteTarget, setDeleteTarget] = useState<SpbjContract | null>(null);

  const presetUp3Options = [
    'UP3 Tual',
    'UP3 Ambon',
    'UP3 Masohi',
    'UP3 Saumlaki',
    'UP3 Sorong',
    'UP3 Jayapura',
    'UP3 Cengkareng',
    'UP3 Bandara Soekarno-Hatta',
    'UP3 Bekasi',
    'UP3 Cikarang',
    'UP3 Kebon Jeruk',
  ];

  const availableUp3Options = useMemo(() => {
    const map = new Map<string, string>();
    [...presetUp3Options, ...spbjList.map((s) => s.up3Name?.trim()).filter((v): v is string => Boolean(v))].forEach(
      (name) => {
        const key = name.trim().toLowerCase();
        if (key && !map.has(key)) map.set(key, name.trim());
      }
    );
    return Array.from(map.values());
  }, [spbjList]);

  const up3Summary = useMemo(() => {
    const grouped = new Map<string, { label: string; count: number; totalValue: number }>();
    let totalValueAll = 0;

    spbjList.forEach((item) => {
      const rawName = (item.up3Name || 'UP3 Lainnya').trim() || 'UP3 Lainnya';
      const key = rawName.toLowerCase();
      const val = parseContractRupiah(item.contractValue);
      totalValueAll += val;

      const existing = grouped.get(key);
      if (existing) {
        existing.count += 1;
        existing.totalValue += val;
      } else {
        grouped.set(key, { label: rawName, count: 1, totalValue: val });
      }
    });

    const list = Array.from(grouped.values()).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
    return { list, totalValueAll };
  }, [spbjList]);

  const calculateDaysRemaining = (endDateStr: string) => {
    const today = new Date();
    const end = new Date(endDateStr);
    const diffTime = end.getTime() - today.getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  };

  const getStatusBadge = (endDateStr: string, currentStatus: SpbjContract['status']) => {
    const daysLeft = calculateDaysRemaining(endDateStr);
    if (daysLeft < 0) {
      return (
        <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
          Expired
        </span>
      );
    } else if (daysLeft <= 30) {
      return (
        <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
          &lt; {daysLeft} Hari
        </span>
      );
    } else {
      return (
        <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
          Aktif
        </span>
      );
    }
  };

  const formatDateDisplay = (dateStr: string) => {
    if (!dateStr) return '-';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      const day = String(d.getDate()).padStart(2, '0');
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const month = months[d.getMonth()];
      const year = d.getFullYear();
      return `${day}-${month}-${year}`;
    } catch {
      return dateStr;
    }
  };

  const filteredSpbj = spbjList.filter((item) => {
    const matchesSearch =
      item.spbjNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.up3Name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.projectName.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesUp3 =
      up3Filter === 'all' ||
      (item.up3Name || '').trim().toLowerCase() === up3Filter.trim().toLowerCase();

    let matchesStatus = true;
    const daysLeft = calculateDaysRemaining(item.contractEndDate);
    if (statusFilter === 'active') matchesStatus = daysLeft > 30;
    if (statusFilter === 'warning') matchesStatus = daysLeft >= 0 && daysLeft <= 30;
    if (statusFilter === 'expired') matchesStatus = daysLeft < 0;

    return matchesSearch && matchesUp3 && matchesStatus;
  });

  const handleSubmitSpbj = (e: React.FormEvent) => {
    e.preventDefault();
    if (!spbjNumber.trim() || !projectNameInput.trim() || !up3Name.trim() || !contractEndDate) return;

    const daysLeft = calculateDaysRemaining(contractEndDate);
    let initialStatus: SpbjContract['status'] = 'Aktif';
    if (daysLeft < 0) initialStatus = 'Expired / Addendum';
    else if (daysLeft <= 30) initialStatus = 'Mendekati Expired';

    const newRecord: SpbjContract = {
      id: `SPBJ-${Date.now().toString().slice(-4)}`,
      spbjNumber: spbjNumber.trim(),
      up3Name: up3Name.trim(),
      contractEndDate,
      startDate,
      projectName: projectNameInput.trim(),
      contractValue: contractValue.trim() || 'Rp 1.000.000.000',
      vendorCompany: 'PT Sapta Manunggal Karya',
      status: initialStatus,
      scopeOfWork: scopeOfWork.trim() || projectNameInput.trim(),
      notes: notes.trim() || 'Kontrak SPBJ baru terdaftar.',
    };

    onAddSpbj(newRecord);

    // Reset Form
    setSpbjNumber('');
    setProjectNameInput('');
    setContractValue('');
    setScopeOfWork('');
    setNotes('');
    setShowForm(false);
  };

  const handleSaveEditDate = () => {
    if (!editingSpbj || !editDateInput) return;
    const daysLeft = calculateDaysRemaining(editDateInput);
    let newStatus: SpbjContract['status'] = 'Aktif';
    if (daysLeft < 0) newStatus = 'Expired / Addendum';
    else if (daysLeft <= 30) newStatus = 'Mendekati Expired';

    onUpdateSpbjEndDate(editingSpbj.id, editDateInput, newStatus);
    setEditingSpbj(null);
    setEditDateInput('');
  };

  const openFullEditModal = (spbj: SpbjContract) => {
    setEditFullTarget(spbj);
    setEditSpbjNumber(spbj.spbjNumber || '');
    setEditUp3Name(spbj.up3Name || 'UP3 Tual');
    setEditProjectName(spbj.projectName || '');
    setEditContractValue(spbj.contractValue || '');
    setEditStartDate(spbj.startDate || '2026-08-19');
    setEditEndDate(spbj.contractEndDate || '2026-12-31');
    setEditScopeOfWork(spbj.scopeOfWork || '');
    setEditNotes(spbj.notes || '');
  };

  const handleSaveFullEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editFullTarget || !editSpbjNumber.trim() || !editProjectName.trim() || !editUp3Name.trim() || !editEndDate) {
      return;
    }

    const daysLeft = calculateDaysRemaining(editEndDate);
    let newStatus: SpbjContract['status'] = 'Aktif';
    if (daysLeft < 0) newStatus = 'Expired / Addendum';
    else if (daysLeft <= 30) newStatus = 'Mendekati Expired';

    const updated: SpbjContract = {
      ...editFullTarget,
      spbjNumber: editSpbjNumber.trim(),
      up3Name: editUp3Name.trim(),
      projectName: editProjectName.trim(),
      contractValue: editContractValue.trim() || 'Rp 1.000.000.000',
      startDate: editStartDate,
      contractEndDate: editEndDate,
      status: newStatus,
      scopeOfWork: editScopeOfWork.trim() || editProjectName.trim(),
      notes: editNotes.trim() || editFullTarget.notes || '',
    };

    onUpdateSpbj?.(updated);
    setEditFullTarget(null);
  };

  const activeCount = spbjList.filter((s) => calculateDaysRemaining(s.contractEndDate) > 30).length;
  const warningCount = spbjList.filter((s) => {
    const d = calculateDaysRemaining(s.contractEndDate);
    return d >= 0 && d <= 30;
  }).length;
  const expiredCount = spbjList.filter((s) => calculateDaysRemaining(s.contractEndDate) < 0).length;

  const handleOpenSpbjSummary = (spbjId: string) => {
    setSelectedSummarySpbjId(spbjId);
    setViewMode('summary');
  };

  return (
    <div className="space-y-8 pb-12">
      {/* Title Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
            <span
              className="w-9 h-9 rounded-xl app-accent-soft border flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <FileText className="w-5 h-5" />
            </span>
            <span>Daftar Pekerjaan &amp; Rangkuman</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Manajemen daftar pekerjaan SPBJ PLN dan rangkuman seluruh inputan terkait per pekerjaan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-slate-200/80 dark:bg-slate-800 p-1 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700/80">
            <button
              onClick={() => setViewMode('table')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                viewMode === 'table'
                  ? 'app-accent-btn font-bold'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Daftar Pekerjaan ({spbjList.length})
            </button>
            <button
              onClick={() => {
                if (!selectedSummarySpbjId && spbjList.length > 0) setSelectedSummarySpbjId(spbjList[0].id);
                setViewMode('summary');
              }}
              className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                viewMode === 'summary'
                  ? 'app-accent-btn font-bold'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Rangkuman</span>
            </button>
          </div>

          <button
            onClick={() => setShowForm(!showForm)}
            className="flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl app-accent-btn cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{showForm ? 'Tutup Menu Input' : 'Input SPBJ Baru'}</span>
          </button>
        </div>
      </div>

      {viewMode === 'summary' ? (
        <SpbjSummaryView
          spbjList={spbjList}
          initialSpbjId={selectedSummarySpbjId}
          boqItems={boqItems}
          mandors={mandors}
          manpowerList={manpowerList}
          logisticsLaborCosts={logisticsLaborCosts}
          bopItems={bopItems}
          leaseVehicles={leaseVehicles}
          emergencyWorks={emergencyWorks}
          materialBongkarItems={materialBongkarItems}
          mduMaterials={mduMaterials}
          nonMduMaterials={nonMduMaterials}
          equipment={equipment}
          tasks={tasks}
          locationTags={locationTags}
          workers={workers}
          setActiveTab={setActiveTab}
          sCurveProjects={sCurveProjects}
          workRealizations={workRealizations}
          workPreparations={workPreparations}
          manualJobCalculations={manualJobCalculations}
          materialAllocations={materialAllocations}
          materialPickups={materialPickups}
          materialFiles={materialFiles}
          asbuiltDrawings={asbuiltDrawings}
          companyVehicles={companyVehicles}
          wageAdvances={wageAdvances}
          planItems={planItems}
        />
      ) : (
        <>

      {/* Interactive KPI Filter Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`text-left bg-white dark:bg-slate-900 p-4 rounded-xl border shadow-xs app-interactive-card cursor-pointer ${
            statusFilter === 'all'
              ? 'app-accent-soft ring-2 ring-[var(--app-accent)]'
              : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
                Total SPBJ
              </span>
              <span className="text-2xl font-bold font-mono text-slate-900 dark:text-white tabular-nums mt-0.5 block">
                {spbjList.length} Kontrak
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl app-accent-soft border flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{ width: '100%', backgroundColor: 'var(--app-accent)' }}
            />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'active' ? 'all' : 'active')}
          className={`text-left bg-white dark:bg-slate-900 p-4 rounded-xl border shadow-xs app-interactive-card cursor-pointer ${
            statusFilter === 'active'
              ? 'border-emerald-500 ring-2 ring-emerald-500/40 bg-emerald-50/50 dark:bg-emerald-950/20'
              : 'border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-800'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
                Kontrak Aktif
              </span>
              <span className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5 block">
                {activeCount}
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${spbjList.length ? (activeCount / spbjList.length) * 100 : 0}%` }}
            />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'warning' ? 'all' : 'warning')}
          className={`text-left bg-white dark:bg-slate-900 p-4 rounded-xl border shadow-xs app-interactive-card cursor-pointer ${
            statusFilter === 'warning'
              ? 'border-amber-500 ring-2 ring-amber-500/40 bg-amber-50/50 dark:bg-amber-950/20'
              : 'border-slate-200 dark:border-slate-800 hover:border-amber-300 dark:hover:border-amber-800'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
                Mendekati Expired (&lt; 30 Hari)
              </span>
              <span className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-400 tabular-nums mt-0.5 block">
                {warningCount}
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-amber-500 transition-all duration-300"
              style={{ width: `${spbjList.length ? (warningCount / spbjList.length) * 100 : 0}%` }}
            />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'expired' ? 'all' : 'expired')}
          className={`text-left bg-white dark:bg-slate-900 p-4 rounded-xl border shadow-xs app-interactive-card cursor-pointer ${
            statusFilter === 'expired'
              ? 'border-rose-500 ring-2 ring-rose-500/40 bg-rose-50/50 dark:bg-rose-950/20'
              : 'border-slate-200 dark:border-slate-800 hover:border-rose-300 dark:hover:border-rose-800'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
                Expired / Addendum
              </span>
              <span className="text-2xl font-bold font-mono text-rose-600 dark:text-rose-400 tabular-nums mt-0.5 block">
                {expiredCount}
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-rose-500 transition-all duration-300"
              style={{ width: `${spbjList.length ? (expiredCount / spbjList.length) * 100 : 0}%` }}
            />
          </div>
        </button>
      </div>

      {/* Kotak Jumlah Pekerjaan & Jumlah Pekerjaan per Masing-masing UP3 */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
            <Building2 className="w-4 h-4" style={{ color: 'var(--app-accent)' }} />
            <span>Jumlah Pekerjaan &amp; Sebaran per UP3</span>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Klik kotak UP3 untuk memfilter daftar pekerjaan di bawah
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3">
          {/* Kotak Utama: Jumlah Seluruh Pekerjaan */}
          <button
            type="button"
            onClick={() => setUp3Filter('all')}
            className={`text-left p-4 rounded-xl border transition-all cursor-pointer shadow-xs ${
              up3Filter === 'all'
                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-transparent ring-2 ring-[var(--app-accent)]'
                : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`text-[11px] font-bold uppercase tracking-wide ${
                  up3Filter === 'all' ? 'opacity-80' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Jumlah Pekerjaan
              </span>
              <Briefcase className="w-4 h-4 shrink-0 opacity-80" />
            </div>
            <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums">
              {spbjList.length}{' '}
              <span className="text-xs font-sans font-semibold opacity-80">Pekerjaan</span>
            </div>
            <div className="mt-1.5 text-[11px] font-mono tabular-nums opacity-85 truncate">
              {formatCompactRupiah(up3Summary.totalValueAll)} · {up3Summary.list.length} UP3
            </div>
          </button>

          {/* Kotak per Masing-Masing UP3 */}
          {up3Summary.list.map((up3) => {
            const isSelected = up3Filter.trim().toLowerCase() === up3.label.trim().toLowerCase();
            const pct = spbjList.length > 0 ? Math.round((up3.count / spbjList.length) * 100) : 0;
            return (
              <button
                key={up3.label}
                type="button"
                onClick={() => setUp3Filter(isSelected ? 'all' : up3.label)}
                className={`text-left p-4 rounded-xl border transition-all cursor-pointer shadow-xs ${
                  isSelected
                    ? 'app-accent-soft ring-2 ring-[var(--app-accent)] border-transparent'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {up3.label}
                  </span>
                  <span className="text-[11px] font-mono font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                    {pct}%
                  </span>
                </div>
                <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  {up3.count}{' '}
                  <span className="text-xs font-sans font-semibold text-slate-500 dark:text-slate-400">
                    Pekerjaan
                  </span>
                </div>
                <div className="mt-1 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300 truncate">
                  {formatCompactRupiah(up3.totalValue)}
                </div>
                <div className="mt-2 h-1 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: 'var(--app-accent)',
                    }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Menu Input SPBJ Form */}
      {showForm && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[var(--app-accent-border)] p-6 shadow-md space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <FileText className="w-5 h-5" style={{ color: 'var(--app-accent)' }} />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Form Input SPBJ (NO SPBJ, UP3, & Tanggal Akhir Kontrak)
              </h3>
            </div>
            <span className="text-xs text-slate-400 font-mono">PT Sapta Manunggal Karya</span>
          </div>

          <form onSubmit={handleSubmitSpbj} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  NO SURAT PERJANJIAN / SPBJ <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="misal: 0009.SPBJ/DIS.01.01/F17070000/2026"
                  value={spbjNumber}
                  onChange={(e) => setSpbjNumber(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  UP3 (Unit Pelaksana Pelayanan Pelanggan) <span className="text-rose-500">*</span>
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Ketik manual nama UP3 (misal: UP3 Tual, UP3 Namlea)..."
                    value={up3Name}
                    onChange={(e) => setUp3Name(e.target.value)}
                    className="flex-1 px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <select
                    value={availableUp3Options.includes(up3Name) ? up3Name : ''}
                    onChange={(e) => {
                      if (e.target.value) setUp3Name(e.target.value);
                    }}
                    aria-label="Pilih preset UP3"
                    className="sm:w-44 px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="">-- Pilih Preset --</option>
                    {availableUp3Options.map((opt, i) => (
                      <option key={i} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Bisa diketik manual langsung atau pilih dari daftar preset di samping.
                </p>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nama Pekerjaan <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={2}
                required
                placeholder="misal: PEMBANGUNAN DAN PEMASANGAN JARINGAN DISTRIBUSI LISDES - Lokasi Desa Tamangil UP3 Tual"
                value={projectNameInput}
                onChange={(e) => setProjectNameInput(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500 leading-relaxed"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nilai Kontrak (Rp)
                </label>
                <input
                  type="text"
                  placeholder="misal: Rp2.085.339.668"
                  value={contractValue}
                  onChange={(e) => setContractValue(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Tanggal Mulai
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Tanggal Akhir Kontrak <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={contractEndDate}
                  onChange={(e) => setContractEndDate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 text-slate-600 dark:text-slate-400 font-semibold hover:underline"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 app-accent-btn font-bold rounded-lg cursor-pointer"
              >
                Simpan Kontrak SPBJ
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="md:col-span-6 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Cari No SPBJ, Nama Pekerjaan, UP3..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>

        <div className="md:col-span-3">
          <select
            value={up3Filter}
            onChange={(e) => setUp3Filter(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
          >
            <option value="all">Semua UP3 PLN</option>
            {availableUp3Options.map((u, i) => (
              <option key={i} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]"
          >
            <option value="all">Semua Status Expiry</option>
            <option value="active">Kontrak Aktif (&gt; 30 Hari)</option>
            <option value="warning">Mendekati Expired (&lt;= 30 Hari)</option>
            <option value="expired">Expired / Addendum</option>
          </select>
          {(searchQuery || up3Filter !== 'all' || statusFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setUp3Filter('all');
                setStatusFilter('all');
              }}
              className="px-3 py-2 text-xs font-semibold rounded-lg app-accent-soft border whitespace-nowrap shrink-0 cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Tabel Monitoring SPBJ - Styled with dynamic themed header */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-md">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="app-table-head text-white font-bold uppercase tracking-wider text-[11px] border-b">
                <th className="p-4 text-center w-16 border-r">NO</th>
                <th className="p-4 border-r">NAMA PEKERJAAN</th>
                <th className="p-4 border-r">NO SURAT PERJANJIAN / SPBJ</th>
                <th className="p-4 border-r">NILAI KONTRAK</th>
                <th className="p-4 border-r">TANGGAL MULAI</th>
                <th className="p-4 border-r">TANGGAL AKHIR</th>
                <th className="p-4 text-center">STATUS / RANGKUMAN</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
              {filteredSpbj.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-10 text-center text-slate-500 dark:text-slate-400">
                    <div className="max-w-sm mx-auto space-y-2">
                      <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                        Tidak ada kontrak SPBJ yang sesuai filter
                      </p>
                      <p className="text-xs">
                        Ubah kata kunci pencarian atau tekan tombol Reset untuk menampilkan seluruh data kontrak.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredSpbj.map((spbj, index) => {
                  return (
                    <tr 
                      key={spbj.id} 
                      className={`group hover:bg-[var(--app-accent-soft)] transition-colors ${
                        index % 2 === 1 ? 'bg-slate-50/75 dark:bg-slate-900/50' : 'bg-white dark:bg-slate-900'
                      }`}
                    >
                      <td className="p-4 text-center font-mono font-bold tabular-nums text-slate-900 dark:text-white border-r border-slate-200 dark:border-slate-800">
                        {index + 1}
                      </td>

                      <td className="p-4 font-medium text-slate-900 dark:text-white border-r border-slate-200 dark:border-slate-800 leading-relaxed">
                        {spbj.projectName}
                        <span
                          className="block text-[11px] font-mono font-semibold mt-0.5"
                          style={{ color: 'var(--app-accent-text)' }}
                        >
                          UP3: {spbj.up3Name}
                        </span>
                      </td>

                      <td className="p-4 font-mono font-bold text-slate-800 dark:text-slate-200 border-r border-slate-200 dark:border-slate-800 whitespace-nowrap">
                        {spbj.spbjNumber}
                      </td>

                      <td className="p-4 font-mono font-bold tabular-nums text-slate-900 dark:text-white border-r border-slate-200 dark:border-slate-800 whitespace-nowrap">
                        {spbj.contractValue}
                      </td>

                      <td className="p-4 font-mono tabular-nums text-slate-700 dark:text-slate-300 border-r border-slate-200 dark:border-slate-800 whitespace-nowrap">
                        {formatDateDisplay(spbj.startDate || '2026-08-19')}
                      </td>

                      <td className="p-4 font-mono font-bold tabular-nums text-slate-900 dark:text-white border-r border-slate-200 dark:border-slate-800 whitespace-nowrap">
                        {formatDateDisplay(spbj.contractEndDate)}
                      </td>

                      <td className="p-4 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-2">
                          {getStatusBadge(spbj.contractEndDate, spbj.status)}
                          
                          <button
                            onClick={() => handleOpenSpbjSummary(spbj.id)}
                            className="px-3 py-1.5 app-accent-btn font-bold rounded-lg text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                            title="Lihat Rangkuman Konsolidasi SPBJ ini"
                          >
                            <Layers className="w-3.5 h-3.5" />
                            <span>Rangkuman</span>
                          </button>

                          {onOpenKurvaS && (
                            <button
                              type="button"
                              onClick={() => onOpenKurvaS(spbj.id)}
                              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-[11px] flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                              title="Lihat & Input Kurva S SPBJ ini"
                            >
                              <TrendingUp className="w-3.5 h-3.5" />
                              <span>Kurva S</span>
                            </button>
                          )}

                          <button
                            onClick={() => {
                              setEditingSpbj(spbj);
                              setEditDateInput(spbj.contractEndDate);
                            }}
                            className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold rounded-lg text-[11px] transition-colors border border-slate-700 cursor-pointer whitespace-nowrap shrink-0"
                            title="Perpanjang / Addendum Tanggal Akhir"
                          >
                            Addendum
                          </button>

                          {onUpdateSpbj && (
                            <button
                              type="button"
                              onClick={() => openFullEditModal(spbj)}
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-amber-600 dark:hover:text-amber-400 transition-colors cursor-pointer shrink-0"
                              title="Edit Kontrak SPBJ"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {onDeleteSpbj && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(spbj)}
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-rose-50 dark:hover:bg-rose-900/30 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer shrink-0"
                              title="Hapus Kontrak SPBJ"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Embedded Kurva S Chart right under SPBJ Table */}
      <SCurvePreviewCard
        sCurveProjects={sCurveProjects}
        spbjList={spbjList}
        selectedUp3Filter={up3Filter}
        onOpenFullKurvaS={(spbjId) => {
          if (onOpenKurvaS) onOpenKurvaS(spbjId);
          else setActiveTab?.('monitoring-kurva-s');
        }}
      />

      {/* Modal Addendum / Perpanjangan Tanggal Akhir Kontrak */}
      {editingSpbj && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-800 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Addendum / Perpanjangan Tanggal Akhir Kontrak
            </h3>
            <div className="text-xs space-y-1 text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800 p-3 rounded-lg border border-slate-100 dark:border-slate-700">
              <p>NO SPBJ: <strong className="text-slate-900 dark:text-white font-mono">{editingSpbj.spbjNumber}</strong></p>
              <p>Pekerjaan: <strong className="text-slate-900 dark:text-white">{editingSpbj.projectName}</strong></p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Tanggal Akhir Kontrak Baru (Addendum)
              </label>
              <input
                type="date"
                value={editDateInput}
                onChange={(e) => setEditDateInput(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditingSpbj(null)}
                className="px-4 py-2 text-xs text-slate-600 dark:text-slate-400 font-semibold"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveEditDate}
                className="px-4 py-2 text-xs app-accent-btn font-semibold rounded-lg cursor-pointer"
              >
                Simpan Tanggal Akhir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Full Edit Kontrak SPBJ */}
      {editFullTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-4 bg-slate-950 text-white flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2 min-w-0">
                <Edit3 className="w-4 h-4 text-amber-400 shrink-0" />
                <h3 className="text-sm font-bold truncate">
                  Edit Kontrak SPBJ — {editFullTarget.spbjNumber}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditFullTarget(null)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveFullEdit} className="p-5 space-y-4 text-xs overflow-y-auto flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    NO SURAT PERJANJIAN / SPBJ <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={editSpbjNumber}
                    onChange={(e) => setEditSpbjNumber(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    UP3 (Unit Pelaksana Pelayanan Pelanggan) <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      required
                      value={editUp3Name}
                      onChange={(e) => setEditUp3Name(e.target.value)}
                      placeholder="Ketik nama UP3 manual..."
                      className="flex-1 px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                    <select
                      value={availableUp3Options.includes(editUp3Name) ? editUp3Name : ''}
                      onChange={(e) => {
                        if (e.target.value) setEditUp3Name(e.target.value);
                      }}
                      className="sm:w-36 px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    >
                      <option value="">-- Preset --</option>
                      {availableUp3Options.map((opt, i) => (
                        <option key={i} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Pekerjaan <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={2}
                  required
                  value={editProjectName}
                  onChange={(e) => setEditProjectName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nilai Kontrak (Rp)
                  </label>
                  <input
                    type="text"
                    value={editContractValue}
                    onChange={(e) => setEditContractValue(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Tanggal Mulai
                  </label>
                  <input
                    type="date"
                    value={editStartDate}
                    onChange={(e) => setEditStartDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Tanggal Akhir Kontrak <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={editEndDate}
                    onChange={(e) => setEditEndDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Lingkup Pekerjaan
                  </label>
                  <input
                    type="text"
                    value={editScopeOfWork}
                    onChange={(e) => setEditScopeOfWork(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Catatan
                  </label>
                  <input
                    type="text"
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditFullTarget(null)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg text-xs font-bold app-accent-btn cursor-pointer"
                >
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Kontrak SPBJ */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-5 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-rose-500/10 text-rose-600 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Hapus Kontrak SPBJ?
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Kontrak <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">{deleteTarget.spbjNumber}</span> ({deleteTarget.projectName}) akan dihapus dari daftar SPBJ.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteSpbj?.(deleteTarget.id);
                  setDeleteTarget(null);
                }}
                className="px-4 py-2 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
              >
                Hapus Permanen
              </button>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
};
