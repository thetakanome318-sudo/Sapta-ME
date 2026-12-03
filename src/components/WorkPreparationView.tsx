import React, { useMemo, useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ClipboardList,
  Plus,
  Search,
  Edit3,
  Trash2,
  FileDown,
  X,
  CheckCircle2,
  AlertTriangle,
  Clock,
  XCircle,
  PackageCheck,
  MapPin,
  UserCheck,
  FileText,
  Download,
} from 'lucide-react';
import {
  BoqItem,
  Mandor,
  MaterialSummaryItem,
  MduAvailabilityStatus,
  SpbjContract,
  UserAccount,
  WorkPreparationItem,
  WorkPreparationMduItem,
  WorkPreparationReadiness,
} from '../types';
import { exportPdfCrossPlatform } from '../utils/pdfDownload';

interface WorkPreparationViewProps {
  preparations: WorkPreparationItem[];
  spbjList: SpbjContract[];
  mandors: Mandor[];
  mduMaterials: MaterialSummaryItem[];
  boqItems: BoqItem[];
  currentUser: UserAccount;
  onUpsertPreparation: (item: WorkPreparationItem) => void;
  onDeletePreparation: (id: string) => void;
}

const MDU_STATUS_OPTIONS: MduAvailabilityStatus[] = [
  'Lengkap / Siap',
  'Sebagian Tersedia',
  'Menunggu Pengiriman',
  'Belum Tersedia',
];

const READINESS_OPTIONS: WorkPreparationReadiness[] = [
  'Siap Mobilisasi',
  'Persiapan',
  'Terkendala MDU',
  'Sudah Berjalan',
];

const parseRpString = (raw: string | undefined): number => {
  if (!raw) return 0;
  const digits = raw.replace(/[^\d]/g, '');
  return digits ? Number(digits) : 0;
};

const formatRp = (val: number): string =>
  `Rp ${Math.round(val || 0).toLocaleString('id-ID')}`;

const extractLocationFromProjectName = (name: string): string => {
  const match = /Lokasi\s+(.+)$/i.exec(name);
  if (match?.[1]) return match[1].trim();
  return name;
};

const getMduBadgeClasses = (status: MduAvailabilityStatus) => {
  switch (status) {
    case 'Lengkap / Siap':
      return {
        text: 'text-emerald-700 dark:text-emerald-400',
        bg: 'bg-emerald-500/10 border-emerald-500/25',
        icon: CheckCircle2,
      };
    case 'Sebagian Tersedia':
      return {
        text: 'text-amber-700 dark:text-amber-400',
        bg: 'bg-amber-500/10 border-amber-500/25',
        icon: AlertTriangle,
      };
    case 'Menunggu Pengiriman':
      return {
        text: 'text-sky-700 dark:text-sky-400',
        bg: 'bg-sky-500/10 border-sky-500/25',
        icon: Clock,
      };
    default:
      return {
        text: 'text-rose-700 dark:text-rose-400',
        bg: 'bg-rose-500/10 border-rose-500/25',
        icon: XCircle,
      };
  }
};

const getReadinessClasses = (status: WorkPreparationReadiness) => {
  switch (status) {
    case 'Sudah Berjalan':
      return 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/25';
    case 'Siap Mobilisasi':
      return 'text-sky-700 dark:text-sky-400 bg-sky-500/10 border-sky-500/25';
    case 'Terkendala MDU':
      return 'text-rose-700 dark:text-rose-400 bg-rose-500/10 border-rose-500/25';
    default:
      return 'text-amber-700 dark:text-amber-400 bg-amber-500/10 border-amber-500/25';
  }
};

export const WorkPreparationView: React.FC<WorkPreparationViewProps> = ({
  preparations,
  spbjList,
  mandors,
  mduMaterials,
  boqItems,
  currentUser,
  onUpsertPreparation,
  onDeletePreparation,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [mduFilter, setMduFilter] = useState<'Semua' | MduAvailabilityStatus>('Semua');
  const [mandorFilter, setMandorFilter] = useState<string>('Semua');

  // Form Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formSpbjId, setFormSpbjId] = useState<string>('');
  const [formSpbjNumber, setFormSpbjNumber] = useState('');
  const [formJobName, setFormJobName] = useState('');
  const [formContractValue, setFormContractValue] = useState<number>(0);
  const [formWorkLocation, setFormWorkLocation] = useState('');
  const [formMduAvailability, setFormMduAvailability] =
    useState<MduAvailabilityStatus>('Lengkap / Siap');
  const [formMduNotes, setFormMduNotes] = useState('');
  const [formMduItems, setFormMduItems] = useState<WorkPreparationMduItem[]>([]);
  const [formMandorId, setFormMandorId] = useState<string>('');
  const [formMandorName, setFormMandorName] = useState('');
  const [formMandorPhone, setFormMandorPhone] = useState('');
  const [formWorkerCount, setFormWorkerCount] = useState<number>(6);
  const [formReadiness, setFormReadiness] = useState<WorkPreparationReadiness>('Persiapan');
  const [formPlannedStartDate, setFormPlannedStartDate] = useState('');
  const [formNotes, setFormNotes] = useState('');

  // Quick MDU Checklist Modal State
  const [checklistTarget, setChecklistTarget] = useState<WorkPreparationItem | null>(null);
  const [checklistItemsDraft, setChecklistItemsDraft] = useState<WorkPreparationMduItem[]>([]);
  const [checklistStatusDraft, setChecklistStatusDraft] =
    useState<MduAvailabilityStatus>('Lengkap / Siap');

  // Delete confirm modal (avoid window.alert/confirm issues)
  const [deleteTarget, setDeleteTarget] = useState<WorkPreparationItem | null>(null);

  const uniqueMandorNames = useMemo(() => {
    const names = new Set<string>();
    preparations.forEach((p) => {
      if (p.mandorName?.trim()) names.add(p.mandorName.trim());
    });
    return Array.from(names).sort();
  }, [preparations]);

  const filteredPreparations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return preparations.filter((item) => {
      const matchesSearch =
        !q ||
        item.spbjNumber.toLowerCase().includes(q) ||
        item.jobName.toLowerCase().includes(q) ||
        item.workLocation.toLowerCase().includes(q) ||
        item.mandorName.toLowerCase().includes(q) ||
        (item.mduNotes || '').toLowerCase().includes(q);
      const matchesMdu = mduFilter === 'Semua' || item.mduAvailability === mduFilter;
      const matchesMandor = mandorFilter === 'Semua' || item.mandorName === mandorFilter;
      return matchesSearch && matchesMdu && matchesMandor;
    });
  }, [preparations, searchQuery, mduFilter, mandorFilter]);

  const kpis = useMemo(() => {
    const totalCount = preparations.length;
    const totalValue = preparations.reduce((acc, p) => acc + (Number(p.contractValue) || 0), 0);
    const mduReadyCount = preparations.filter(
      (p) => p.mduAvailability === 'Lengkap / Siap'
    ).length;
    const mduReadyPct = totalCount > 0 ? Math.round((mduReadyCount / totalCount) * 100) : 0;
    const mandorSet = new Set(
      preparations.map((p) => p.mandorName.trim()).filter(Boolean)
    );
    return {
      totalCount,
      totalValue,
      mduReadyCount,
      mduReadyPct,
      mandorCount: mandorSet.size,
    };
  }, [preparations]);

  const applySpbjSelection = (spbjId: string) => {
    setFormSpbjId(spbjId);
    if (!spbjId) return;
    const found = spbjList.find((s) => s.id === spbjId);
    if (found) {
      setFormSpbjNumber(found.spbjNumber);
      setFormJobName(found.scopeOfWork || found.projectName);
      setFormContractValue(parseRpString(found.contractValue));
      setFormWorkLocation(extractLocationFromProjectName(found.projectName));
      if (found.startDate) setFormPlannedStartDate(found.startDate);
    }
  };

  const applyMandorSelection = (mandorId: string) => {
    setFormMandorId(mandorId);
    if (!mandorId) return;
    const found = mandors.find((m) => m.id === mandorId);
    if (found) {
      setFormMandorName(found.name);
      setFormMandorPhone(found.phone || '');
      setFormWorkerCount(found.workerCount || 6);
    }
  };

  const openAddModal = () => {
    const firstSpbj = spbjList[0];
    const firstMandor = mandors[0];
    setEditingId(null);
    if (firstSpbj) {
      setFormSpbjId(firstSpbj.id);
      setFormSpbjNumber(firstSpbj.spbjNumber);
      setFormJobName(firstSpbj.scopeOfWork || firstSpbj.projectName);
      setFormContractValue(parseRpString(firstSpbj.contractValue));
      setFormWorkLocation(extractLocationFromProjectName(firstSpbj.projectName));
      setFormPlannedStartDate(firstSpbj.startDate || new Date().toISOString().slice(0, 10));
    } else {
      setFormSpbjId('');
      setFormSpbjNumber('');
      setFormJobName('');
      setFormContractValue(0);
      setFormWorkLocation('');
      setFormPlannedStartDate(new Date().toISOString().slice(0, 10));
    }
    setFormMduAvailability('Sebagian Tersedia');
    setFormMduNotes('');
    setFormMduItems([]);
    if (firstMandor) {
      setFormMandorId(firstMandor.id);
      setFormMandorName(firstMandor.name);
      setFormMandorPhone(firstMandor.phone || '');
      setFormWorkerCount(firstMandor.workerCount || 6);
    } else {
      setFormMandorId('');
      setFormMandorName('');
      setFormMandorPhone('');
      setFormWorkerCount(6);
    }
    setFormReadiness('Persiapan');
    setFormNotes('');
    setModalOpen(true);
  };

  const openEditModal = (item: WorkPreparationItem) => {
    setEditingId(item.id);
    setFormSpbjId(item.spbjId || '');
    setFormSpbjNumber(item.spbjNumber);
    setFormJobName(item.jobName);
    setFormContractValue(item.contractValue || 0);
    setFormWorkLocation(item.workLocation);
    setFormMduAvailability(item.mduAvailability);
    setFormMduNotes(item.mduNotes || '');
    setFormMduItems(item.mduItems ? item.mduItems.map((m) => ({ ...m })) : []);
    setFormMandorId(item.mandorId || '');
    setFormMandorName(item.mandorName);
    setFormMandorPhone(item.mandorPhone || '');
    setFormWorkerCount(item.workerCount ?? 0);
    setFormReadiness(item.readinessStatus);
    setFormPlannedStartDate(item.plannedStartDate || '');
    setFormNotes(item.notes || '');
    setModalOpen(true);
  };

  const handleImportMduFromSpbj = () => {
    const linkedMdu = mduMaterials.filter(
      (m) => !formSpbjId || m.spbjId === formSpbjId
    );
    if (linkedMdu.length > 0) {
      const mapped: WorkPreparationMduItem[] = linkedMdu.slice(0, 20).map((m, idx) => {
        const qty = parseFloat(String(m.quantity || '0').replace(/[^\d.]/g, '')) || 0;
        return {
          id: `PMDU-${Date.now()}-${idx}`,
          materialName: m.material,
          unit: m.unit || 'bh',
          requiredQty: qty,
          availableQty: qty,
        };
      });
      setFormMduItems(mapped);
      return;
    }

    const linkedBoq = boqItems.filter(
      (b) => (!formSpbjId || b.spbjId === formSpbjId) && b.category.toUpperCase().includes('MDU')
    );
    if (linkedBoq.length > 0) {
      const mapped: WorkPreparationMduItem[] = linkedBoq.slice(0, 20).map((b, idx) => ({
        id: `PMDU-${Date.now()}-${idx}`,
        materialName: b.materialOrWork,
        unit: b.unit || 'bh',
        requiredQty: Number(b.contractVolume) || 0,
        availableQty: Number(b.realizedVolume) || 0,
      }));
      setFormMduItems(mapped);
    }
  };

  const handleAddFormMduRow = () => {
    setFormMduItems((prev) => [
      ...prev,
      {
        id: `PMDU-${Date.now()}-${prev.length}`,
        materialName: '',
        unit: 'bh',
        requiredQty: 1,
        availableQty: 0,
      },
    ]);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formSpbjNumber.trim() || !formJobName.trim() || !formWorkLocation.trim() || !formMandorName.trim()) {
      return;
    }

    const cleanMduItems = formMduItems
      .filter((m) => m.materialName.trim())
      .map((m) => ({
        ...m,
        materialName: m.materialName.trim(),
        unit: m.unit.trim() || 'bh',
        requiredQty: Math.max(0, Number(m.requiredQty) || 0),
        availableQty: Math.max(0, Number(m.availableQty) || 0),
      }));

    const payload: WorkPreparationItem = {
      id: editingId || `PREP-${Date.now().toString().slice(-6)}`,
      spbjId: formSpbjId || undefined,
      spbjNumber: formSpbjNumber.trim(),
      jobName: formJobName.trim(),
      contractValue: Math.max(0, Number(formContractValue) || 0),
      workLocation: formWorkLocation.trim(),
      mduAvailability: formMduAvailability,
      mduNotes: formMduNotes.trim() || undefined,
      mduItems: cleanMduItems,
      mandorId: formMandorId || undefined,
      mandorName: formMandorName.trim(),
      mandorPhone: formMandorPhone.trim() || undefined,
      workerCount: Math.max(0, Number(formWorkerCount) || 0),
      readinessStatus: formReadiness,
      plannedStartDate: formPlannedStartDate.trim() || undefined,
      notes: formNotes.trim() || undefined,
      updatedAt: new Date().toISOString().slice(0, 10),
      createdBy: currentUser.name,
    };

    onUpsertPreparation(payload);
    setModalOpen(false);
  };

  const openChecklistModal = (item: WorkPreparationItem) => {
    setChecklistTarget(item);
    setChecklistItemsDraft(item.mduItems ? item.mduItems.map((m) => ({ ...m })) : []);
    setChecklistStatusDraft(item.mduAvailability);
  };

  const handleSaveChecklist = () => {
    if (!checklistTarget) return;
    const cleanItems = checklistItemsDraft.filter((m) => m.materialName.trim());
    onUpsertPreparation({
      ...checklistTarget,
      mduItems: cleanItems,
      mduAvailability: checklistStatusDraft,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
    setChecklistTarget(null);
  };

  const handleExportPdf = async () => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, pageWidth, 22, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text('DAFTAR PERSIAPAN PEKERJAAN PROYEK - PT SAPTA MANUNGGAL KARYA', 14, 10);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(
      `Tanggal Cetak: ${new Date().toISOString().slice(0, 10)}  |  Total Paket: ${filteredPreparations.length}  |  Akumulasi Nilai: ${formatRp(kpis.totalValue)}`,
      14,
      17
    );

    autoTable(doc, {
      startY: 28,
      head: [
        [
          'NO',
          'NO SPBJ',
          'NAMA PEKERJAAN',
          'NILAI PEKERJAAN',
          'LOKASI PEKERJAAN',
          'KETERSEDIAAN MDU',
          'MANDOR PELAKSANA',
          'STATUS',
        ],
      ],
      body: filteredPreparations.map((item, idx) => [
        idx + 1,
        item.spbjNumber,
        item.jobName,
        formatRp(item.contractValue),
        item.workLocation,
        item.mduAvailability +
          (item.mduItems?.length
            ? ` (${item.mduItems.filter((m) => m.availableQty >= m.requiredQty).length}/${item.mduItems.length} item siap)`
            : ''),
        `${item.mandorName}${item.workerCount ? ` (${item.workerCount} org)` : ''}`,
        item.readinessStatus,
      ]),
      styles: { fontSize: 8, cellPadding: 2.5 },
      headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { halign: 'center', cellWidth: 10 },
        3: { halign: 'right', cellWidth: 34 },
      },
    });

    await exportPdfCrossPlatform(
      doc,
      `Persiapan_Pekerjaan_${new Date().toISOString().slice(0, 10)}.pdf`
    );
  };

  return (
    <div className="space-y-5 pb-16">
      {/* Header Toolbar */}
      <div className="bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-sm"
            style={{
              backgroundColor: 'var(--app-accent)',
              color: 'var(--app-accent-fg)',
            }}
          >
            <ClipboardList className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white truncate">
              Persiapan Pekerjaan &amp; Kesiapan Lapangan
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Pantau NO SPBJ, nilai kontrak pekerjaan, lokasi pekerjaan, status ketersediaan MDU, dan mandor pelaksana sebelum mobilisasi tim.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => void handleExportPdf()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileDown className="w-4 h-4" />
            <span>Download PDF</span>
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="app-accent-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold shadow-sm transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Persiapan</span>
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
            Total Paket Pekerjaan
          </span>
          <span className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1 block">
            {kpis.totalCount} Paket
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">
            Terdaftar pada persiapan
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
            Akumulasi Nilai Pekerjaan
          </span>
          <span className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-1 block truncate">
            {formatRp(kpis.totalValue)}
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">
            Total nilai kontrak aktif
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
            Ketersediaan MDU Siap
          </span>
          <span className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1 block">
            {kpis.mduReadyCount}/{kpis.totalCount}{' '}
            <span className="text-sm font-semibold">({kpis.mduReadyPct}%)</span>
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">
            Status MDU Lengkap / Siap
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
            Mandor Pelaksana
          </span>
          <span className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1 block">
            {kpis.mandorCount} Mandor
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">
            Penanggung jawab lokasi
          </span>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari NO SPBJ, pekerjaan, lokasi, atau mandor pelaksana..."
            className="w-full pl-9 pr-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={mduFilter}
            onChange={(e) => setMduFilter(e.target.value as any)}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
          >
            <option value="Semua">Semua Ketersediaan MDU</option>
            {MDU_STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            value={mandorFilter}
            onChange={(e) => setMandorFilter(e.target.value)}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
          >
            <option value="Semua">Semua Mandor Pelaksana</option>
            {uniqueMandorNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Data Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="app-table-head text-white text-[10px] font-bold uppercase tracking-wider divide-x divide-white/10">
                <th className="py-3.5 px-3 text-center w-12">NO</th>
                <th className="py-3.5 px-4 min-w-[230px]">NO SPBJ &amp; PEKERJAAN</th>
                <th className="py-3.5 px-4 text-right whitespace-nowrap">NILAI PEKERJAAN</th>
                <th className="py-3.5 px-4 min-w-[190px]">LOKASI PEKERJAAN</th>
                <th className="py-3.5 px-4 min-w-[210px]">KETERSEDIAAN MDU</th>
                <th className="py-3.5 px-4 min-w-[180px]">MANDOR PELAKSANA</th>
                <th className="py-3.5 px-4 text-center whitespace-nowrap">KESIAPAN</th>
                <th className="py-3.5 px-4 text-center whitespace-nowrap">AKSI</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
              {filteredPreparations.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 px-4 text-center">
                    <div className="max-w-sm mx-auto space-y-2">
                      <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                        Belum ada data persiapan pekerjaan
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Tambahkan paket persiapan baru untuk mencatat NO SPBJ, nilai pekerjaan, lokasi, ketersediaan MDU, dan mandor pelaksana.
                      </p>
                      <button
                        type="button"
                        onClick={openAddModal}
                        className="app-accent-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold mt-2 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Tambah Persiapan Pertama</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredPreparations.map((item, idx) => {
                  const mduStyle = getMduBadgeClasses(item.mduAvailability);
                  const MduIcon = mduStyle.icon;
                  const totalItems = item.mduItems?.length || 0;
                  const readyItems =
                    item.mduItems?.filter((m) => m.availableQty >= m.requiredQty).length || 0;

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/90 dark:hover:bg-slate-800/40 transition-colors align-top"
                    >
                      <td className="py-3.5 px-3 text-center font-mono tabular-nums text-slate-500">
                        {idx + 1}
                      </td>

                      <td className="py-3.5 px-4 space-y-1">
                        <div className="font-mono font-bold text-slate-900 dark:text-white text-xs">
                          {item.spbjNumber}
                        </div>
                        <div className="text-xs font-medium text-slate-700 dark:text-slate-300 leading-snug">
                          {item.jobName}
                        </div>
                        {item.plannedStartDate && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            Target Mulai: {item.plannedStartDate}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                        {formatRp(item.contractValue)}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex items-start gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                          <span className="text-xs text-slate-800 dark:text-slate-200 leading-snug">
                            {item.workLocation}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 space-y-1.5">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold whitespace-nowrap ${mduStyle.bg} ${mduStyle.text}`}
                        >
                          <MduIcon className="w-3.5 h-3.5 shrink-0" />
                          <span>{item.mduAvailability}</span>
                        </span>

                        {totalItems > 0 && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                            {readyItems}/{totalItems} item MDU siap
                          </div>
                        )}

                        {item.mduNotes && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-snug">
                            {item.mduNotes}
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-4 space-y-1">
                        <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                          <UserCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{item.mandorName}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {[
                            item.workerCount ? `${item.workerCount} personil` : null,
                            item.mandorPhone || null,
                          ]
                            .filter(Boolean)
                            .join(' · ') || 'Tim Pelaksana'}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-center">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-lg border text-[11px] font-bold whitespace-nowrap ${getReadinessClasses(
                            item.readinessStatus
                          )}`}
                        >
                          {item.readinessStatus}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openChecklistModal(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                            title="Cek & Edit Rincian MDU"
                          >
                            <PackageCheck className="w-3.5 h-3.5" />
                            <span>MDU</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="p-1.5 rounded-lg text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-900/30 transition-colors cursor-pointer"
                            title="Edit Persiapan Pekerjaan"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/30 transition-colors cursor-pointer"
                            title="Hapus Data"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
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

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 bg-slate-950 text-white flex items-center justify-between border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-2.5">
                <ClipboardList className="w-5 h-5 text-amber-400" />
                <div>
                  <h3 className="text-sm font-bold">
                    {editingId ? 'Edit Persiapan Pekerjaan' : 'Tambah Persiapan Pekerjaan Baru'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Lengkapi NO SPBJ, nilai pekerjaan, lokasi, ketersediaan MDU, dan mandor pelaksana.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="p-5 space-y-4 overflow-y-auto flex-1 text-xs">
              {/* SPBJ Connection */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Pilih dari Daftar SPBJ (Otomatis Isi)
                  </label>
                  <select
                    value={formSpbjId}
                    onChange={(e) => applySpbjSelection(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                  >
                    <option value="">-- Input NO SPBJ Manual --</option>
                    {spbjList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.spbjNumber} — {s.up3Name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    NO SPBJ <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formSpbjNumber}
                    onChange={(e) => setFormSpbjNumber(e.target.value)}
                    placeholder="Contoh: 0009.SPBJ/DIS.01.01/F17070000/2026"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Nama / Uraian Pekerjaan <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formJobName}
                  onChange={(e) => setFormJobName(e.target.value)}
                  placeholder="Contoh: Pembangunan Jaringan Distribusi Lisdes Desa Tamangil"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Nilai Pekerjaan (Rp) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={formContractValue}
                    onChange={(e) => setFormContractValue(Number(e.target.value) || 0)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                  />
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block tabular-nums">
                    Format: {formatRp(formContractValue)}
                  </span>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Lokasi Pekerjaan <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formWorkLocation}
                    onChange={(e) => setFormWorkLocation(e.target.value)}
                    placeholder="Contoh: Desa Tamangil, Kec. Kei Besar"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                  />
                </div>
              </div>

              {/* Mandor Pelaksana */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Pilih Database Mandor
                  </label>
                  <select
                    value={formMandorId}
                    onChange={(e) => applyMandorSelection(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                  >
                    <option value="">-- Input Mandor Manual --</option>
                    {mandors.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.workerCount} org)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Mandor Pelaksana <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formMandorName}
                    onChange={(e) => setFormMandorName(e.target.value)}
                    placeholder="Nama mandor pelaksana..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Personil
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={formWorkerCount}
                      onChange={(e) => setFormWorkerCount(Number(e.target.value) || 0)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-2 text-xs tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      No. HP
                    </label>
                    <input
                      type="text"
                      value={formMandorPhone}
                      onChange={(e) => setFormMandorPhone(e.target.value)}
                      placeholder="0812..."
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                    />
                  </div>
                </div>
              </div>

              {/* Ketersediaan MDU & Status Kesiapan */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Status Ketersediaan MDU
                  </label>
                  <select
                    value={formMduAvailability}
                    onChange={(e) =>
                      setFormMduAvailability(e.target.value as MduAvailabilityStatus)
                    }
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                  >
                    {MDU_STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Status Kesiapan Lapangan
                  </label>
                  <select
                    value={formReadiness}
                    onChange={(e) =>
                      setFormReadiness(e.target.value as WorkPreparationReadiness)
                    }
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                  >
                    {READINESS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Target Mulai Kerja
                  </label>
                  <input
                    type="date"
                    value={formPlannedStartDate}
                    onChange={(e) => setFormPlannedStartDate(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Keterangan Ketersediaan MDU
                </label>
                <input
                  type="text"
                  value={formMduNotes}
                  onChange={(e) => setFormMduNotes(e.target.value)}
                  placeholder="Contoh: Tiang 12M & konduktor siap di Gudang Tual; trafo menunggu jadwal angkut..."
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                />
              </div>

              {/* Checklist Item MDU */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200 block">
                      Rincian Ketersediaan Material MDU ({formMduItems.length} item)
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Opsional — catat item MDU yang dibutuhkan vs sudah tersedia.
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleImportMduFromSpbj}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Impor MDU SPBJ</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAddFormMduRow}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg app-accent-soft border text-[11px] font-bold cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Item</span>
                    </button>
                  </div>
                </div>

                {formMduItems.length > 0 && (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {formMduItems.map((mItem, idx) => (
                      <div
                        key={mItem.id}
                        className="grid grid-cols-12 gap-2 items-center bg-slate-50 dark:bg-slate-800/60 p-2 rounded-xl border border-slate-200 dark:border-slate-700"
                      >
                        <input
                          type="text"
                          value={mItem.materialName}
                          onChange={(e) => {
                            const val = e.target.value;
                            setFormMduItems((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, materialName: val } : row))
                            );
                          }}
                          placeholder="Nama material MDU..."
                          className="col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                        />
                        <input
                          type="text"
                          value={mItem.unit}
                          onChange={(e) => {
                            const val = e.target.value;
                            setFormMduItems((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, unit: val } : row))
                            );
                          }}
                          placeholder="Sat"
                          className="col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs text-center text-slate-900 dark:text-white"
                        />
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={mItem.requiredQty}
                          onChange={(e) => {
                            const val = Number(e.target.value) || 0;
                            setFormMduItems((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, requiredQty: val } : row))
                            );
                          }}
                          title="Kebutuhan"
                          placeholder="Butuh"
                          className="col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs text-right tabular-nums text-slate-900 dark:text-white"
                        />
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={mItem.availableQty}
                          onChange={(e) => {
                            const val = Number(e.target.value) || 0;
                            setFormMduItems((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, availableQty: val } : row))
                            );
                          }}
                          title="Tersedia"
                          placeholder="Ada"
                          className="col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs text-right tabular-nums text-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setFormMduItems((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="col-span-1 flex justify-center p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/30 rounded-lg cursor-pointer"
                          title="Hapus baris"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Catatan Persiapan Tambahan
                </label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Catatan logistik, perizinan desa, alat kerja, atau kendala akses lokasi..."
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="app-accent-btn px-5 py-2 rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                >
                  {editingId ? 'Simpan Perubahan' : 'Simpan Persiapan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Checklist MDU Quick Modal */}
      {checklistTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 bg-slate-950 text-white flex items-center justify-between border-b border-slate-800">
              <div className="min-w-0">
                <h3 className="text-sm font-bold truncate">
                  Checklist Ketersediaan MDU — {checklistTarget.spbjNumber}
                </h3>
                <p className="text-[11px] text-slate-400 truncate">
                  {checklistTarget.workLocation} · Mandor: {checklistTarget.mandorName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setChecklistTarget(null)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto flex-1 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-700 dark:text-slate-200">
                    Status Ketersediaan MDU:
                  </span>
                  <select
                    value={checklistStatusDraft}
                    onChange={(e) =>
                      setChecklistStatusDraft(e.target.value as MduAvailabilityStatus)
                    }
                    className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-white"
                  >
                    {MDU_STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setChecklistItemsDraft((prev) => [
                      ...prev,
                      {
                        id: `PMDU-${Date.now()}-${prev.length}`,
                        materialName: '',
                        unit: 'bh',
                        requiredQty: 1,
                        availableQty: 0,
                      },
                    ])
                  }
                  className="app-accent-soft border inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Material MDU</span>
                </button>
              </div>

              {checklistItemsDraft.length === 0 ? (
                <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">
                  Belum ada daftar rincian item MDU. Klik "Tambah Material MDU" untuk mencatat kebutuhan vs stok tersedia.
                </div>
              ) : (
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 dark:bg-slate-800 text-[10px] font-bold uppercase text-slate-600 dark:text-slate-300">
                        <th className="py-2.5 px-3">Material MDU</th>
                        <th className="py-2.5 px-2 text-center w-16">Sat</th>
                        <th className="py-2.5 px-2 text-right w-24">Kebutuhan</th>
                        <th className="py-2.5 px-2 text-right w-24">Tersedia</th>
                        <th className="py-2.5 px-2 text-right w-20">Selisih</th>
                        <th className="py-2.5 px-2 text-center w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {checklistItemsDraft.map((row, idx) => {
                        const diff = (Number(row.availableQty) || 0) - (Number(row.requiredQty) || 0);
                        return (
                          <tr key={row.id}>
                            <td className="p-2">
                              <input
                                type="text"
                                value={row.materialName}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setChecklistItemsDraft((prev) =>
                                    prev.map((r, i) =>
                                      i === idx ? { ...r, materialName: val } : r
                                    )
                                  );
                                }}
                                placeholder="Nama material..."
                                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="text"
                                value={row.unit}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setChecklistItemsDraft((prev) =>
                                    prev.map((r, i) => (i === idx ? { ...r, unit: val } : r))
                                  );
                                }}
                                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-center"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="number"
                                min={0}
                                step="any"
                                value={row.requiredQty}
                                onChange={(e) => {
                                  const val = Number(e.target.value) || 0;
                                  setChecklistItemsDraft((prev) =>
                                    prev.map((r, i) =>
                                      i === idx ? { ...r, requiredQty: val } : r
                                    )
                                  );
                                }}
                                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-right tabular-nums"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="number"
                                min={0}
                                step="any"
                                value={row.availableQty}
                                onChange={(e) => {
                                  const val = Number(e.target.value) || 0;
                                  setChecklistItemsDraft((prev) =>
                                    prev.map((r, i) =>
                                      i === idx ? { ...r, availableQty: val } : r
                                    )
                                  );
                                }}
                                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-right tabular-nums"
                              />
                            </td>
                            <td
                              className={`p-2 text-right font-mono font-bold tabular-nums ${
                                diff >= 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {diff > 0 ? `+${diff}` : diff}
                            </td>
                            <td className="p-2 text-center">
                              <button
                                type="button"
                                onClick={() =>
                                  setChecklistItemsDraft((prev) =>
                                    prev.filter((_, i) => i !== idx)
                                  )
                                }
                                className="p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/30 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setChecklistTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={handleSaveChecklist}
                className="app-accent-btn px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
              >
                Simpan Checklist MDU
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-rose-500/10 text-rose-600 shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Hapus Data Persiapan Pekerjaan?
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Data persiapan untuk <span className="font-semibold text-slate-700 dark:text-slate-200">{deleteTarget.spbjNumber}</span> ({deleteTarget.workLocation}) akan dihapus permanen.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeletePreparation(deleteTarget.id);
                  setDeleteTarget(null);
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
              >
                Hapus Permanen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
