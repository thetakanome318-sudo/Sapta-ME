import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  FileSpreadsheet,
  Layers,
  MapPin,
  Plus,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
  Building2,
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  SpbjContract,
  UserAccount,
  WorkRealizationRow,
  WorkRealizationSheet,
} from '../types';
import { exportPdfCrossPlatform } from '../utils/pdfDownload';

interface WorkRealizationViewProps {
  sheets: WorkRealizationSheet[];
  spbjList?: SpbjContract[];
  currentUser?: UserAccount | null;
  onUpsertSheet: (sheet: WorkRealizationSheet) => void;
  onDeleteSheet: (id: string) => void;
}

const STANDARD_LISDES_TEMPLATE_ROWS: Omit<WorkRealizationRow, 'id'>[] = [
  {
    description: 'Pematokan Jalur & Titik Tiang',
    unit: 'btg/titik',
    plannedVolume: 57,
    realizedVolume: 0,
    decimals: 0,
    tmPlanned: 46,
    tmRealized: 0,
    trPlanned: 11,
    trRealized: 0,
  },
  {
    description: 'Penggalian Tanah',
    unit: 'titik',
    plannedVolume: 57,
    realizedVolume: 0,
    decimals: 0,
    tmPlanned: 46,
    tmRealized: 0,
    trPlanned: 11,
    trRealized: 0,
  },
  {
    description: 'Pengeceran Tiang',
    unit: 'btg',
    plannedVolume: 57,
    realizedVolume: 0,
    decimals: 0,
    tmPlanned: 46,
    tmRealized: 0,
    trPlanned: 11,
    trRealized: 0,
  },
  {
    description: 'Perambasan Pohon (ROW)',
    unit: 'kms',
    plannedVolume: 2.24,
    realizedVolume: 0,
    decimals: 3,
  },
  {
    description: 'Penanaman Tiang Total',
    unit: 'btg',
    plannedVolume: 57,
    realizedVolume: 0,
    decimals: 0,
    tmPlanned: 46,
    tmRealized: 0,
    trPlanned: 11,
    trRealized: 0,
  },
  {
    description: 'Penanaman Tiang TM',
    unit: 'btg',
    plannedVolume: 46,
    realizedVolume: 0,
    decimals: 0,
  },
  {
    description: 'Penarikan Konduktor TM',
    unit: 'kms',
    plannedVolume: 2.24,
    realizedVolume: 0,
    decimals: 3,
  },
  {
    description: 'Penanaman Tiang TR',
    unit: 'btg',
    plannedVolume: 11,
    realizedVolume: 0,
    decimals: 0,
  },
  {
    description: 'Penarikan Konduktor TR',
    unit: 'kms',
    plannedVolume: 0.77,
    realizedVolume: 0,
    decimals: 3,
  },
  {
    description: 'Pekerjaan Gardu Distribusi',
    unit: 'unit',
    plannedVolume: 1,
    realizedVolume: 0,
    decimals: 0,
  },
];

function computeCapaian(planned: number, realized: number): number {
  if (!planned || planned <= 0) return 0;
  const pct = (realized / planned) * 100;
  return Math.max(0, Math.min(999.99, pct));
}

function formatVol(val: number, decimals?: number, unit?: string): string {
  const dec =
    decimals !== undefined
      ? decimals
      : unit?.toLowerCase().includes('kms')
      ? 3
      : Number.isInteger(val)
      ? 0
      : 2;
  return Number(val || 0).toFixed(dec);
}

export const WorkRealizationView: React.FC<WorkRealizationViewProps> = ({
  sheets,
  spbjList = [],
  currentUser,
  onUpsertSheet,
  onDeleteSheet,
}) => {
  const [selectedSheetId, setSelectedSheetId] = useState<string>(
    () => sheets[0]?.id || ''
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'selesai' | 'proses'>('all');

  // Inline editing cell state
  const [editingCell, setEditingCell] = useState<{
    rowId: string;
    field: 'plannedVolume' | 'realizedVolume';
    draft: string;
  } | null>(null);

  // Inline delete confirmations (no window.confirm)
  const [confirmDeleteRowId, setConfirmDeleteRowId] = useState<string | null>(null);
  const [confirmDeleteSheetId, setConfirmDeleteSheetId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Modal Create/Edit Sheet
  const [sheetModalOpen, setSheetModalOpen] = useState(false);
  const [editingSheetTarget, setEditingSheetTarget] = useState<WorkRealizationSheet | null>(null);
  const [sheetFormTitle, setSheetFormTitle] = useState('');
  const [sheetFormSpbjId, setSheetFormSpbjId] = useState('');
  const [sheetFormUp3, setSheetFormUp3] = useState('');
  const [sheetFormLocation, setSheetFormLocation] = useState('');
  const [sheetFormNotes, setSheetFormNotes] = useState('');
  const [sheetLoadTemplate, setSheetLoadTemplate] = useState(true);

  // Modal Create/Edit Row
  const [rowModalOpen, setRowModalOpen] = useState(false);
  const [editingRowTarget, setEditingRowTarget] = useState<WorkRealizationRow | null>(null);
  const [rowFormDesc, setRowFormDesc] = useState('');
  const [rowFormUnit, setRowFormUnit] = useState('btg');
  const [rowFormPlanned, setRowFormPlanned] = useState('57');
  const [rowFormRealized, setRowFormRealized] = useState('0');
  const [rowFormDecimals, setRowFormDecimals] = useState<number>(0);
  const [rowFormHasTmTr, setRowFormHasTmTr] = useState(false);
  const [rowFormTmPlanned, setRowFormTmPlanned] = useState('46');
  const [rowFormTmRealized, setRowFormTmRealized] = useState('0');
  const [rowFormTrPlanned, setRowFormTrPlanned] = useState('11');
  const [rowFormTrRealized, setRowFormTrRealized] = useState('0');
  const [rowFormNotes, setRowFormNotes] = useState('');

  useEffect(() => {
    if (sheets.length > 0 && !sheets.some((s) => s.id === selectedSheetId)) {
      setSelectedSheetId(sheets[0].id);
    }
  }, [sheets, selectedSheetId]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2600);
  };

  const activeSheet = useMemo(
    () => sheets.find((s) => s.id === selectedSheetId) || sheets[0] || null,
    [sheets, selectedSheetId]
  );

  const filteredRows = useMemo(() => {
    if (!activeSheet) return [];
    const q = searchTerm.trim().toLowerCase();
    return activeSheet.rows.filter((r) => {
      const pct = computeCapaian(r.plannedVolume, r.realizedVolume);
      const isDone = pct >= 100 && r.plannedVolume > 0;
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'selesai' && isDone) ||
        (statusFilter === 'proses' && !isDone);
      const matchesSearch =
        !q ||
        r.description.toLowerCase().includes(q) ||
        r.unit.toLowerCase().includes(q) ||
        (r.notes || '').toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [activeSheet, searchTerm, statusFilter]);

  // Summary metrics
  const summaryStats = useMemo(() => {
    const rows = activeSheet?.rows || [];
    if (rows.length === 0) {
      return { avgPct: 0, doneCount: 0, processCount: 0, totalItems: 0 };
    }
    let sumPct = 0;
    let doneCount = 0;
    rows.forEach((r) => {
      const pct = Math.min(100, computeCapaian(r.plannedVolume, r.realizedVolume));
      sumPct += pct;
      if (pct >= 100 && r.plannedVolume > 0) doneCount += 1;
    });
    return {
      avgPct: sumPct / rows.length,
      doneCount,
      processCount: rows.length - doneCount,
      totalItems: rows.length,
    };
  }, [activeSheet]);

  const commitRowsUpdate = (nextRows: WorkRealizationRow[]) => {
    if (!activeSheet) return;
    const updated: WorkRealizationSheet = {
      ...activeSheet,
      rows: nextRows,
      updatedAt: new Date().toISOString().split('T')[0],
      createdBy: currentUser?.name || activeSheet.createdBy,
    };
    onUpsertSheet(updated);
  };

  const commitInlineEdit = () => {
    if (!editingCell || !activeSheet) {
      setEditingCell(null);
      return;
    }
    const numeric = Math.max(0, Number(editingCell.draft.replace(',', '.')) || 0);
    const nextRows = activeSheet.rows.map((r) =>
      r.id === editingCell.rowId
        ? { ...r, [editingCell.field]: numeric }
        : r
    );
    commitRowsUpdate(nextRows);
    setEditingCell(null);
  };

  // Open Sheet Modal (New or Edit Info)
  const openNewSheetModal = () => {
    const firstSpbj = spbjList[0];
    setEditingSheetTarget(null);
    setSheetFormTitle(firstSpbj ? `Realisasi ${firstSpbj.projectName}` : 'Monitoring Realisasi Pekerjaan Baru');
    setSheetFormSpbjId(firstSpbj?.id || '');
    setSheetFormUp3(firstSpbj?.up3Name || 'UP3 TUAL');
    setSheetFormLocation(firstSpbj?.projectName || '');
    setSheetFormNotes('');
    setSheetLoadTemplate(true);
    setSheetModalOpen(true);
  };

  const openEditSheetModal = () => {
    if (!activeSheet) return;
    setEditingSheetTarget(activeSheet);
    setSheetFormTitle(activeSheet.title);
    setSheetFormSpbjId(activeSheet.spbjId || '');
    setSheetFormUp3(activeSheet.up3Name || '');
    setSheetFormLocation(activeSheet.locationName || '');
    setSheetFormNotes(activeSheet.notes || '');
    setSheetLoadTemplate(false);
    setSheetModalOpen(true);
  };

  const handleSaveSheet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sheetFormTitle.trim()) return;
    const spbj = spbjList.find((s) => s.id === sheetFormSpbjId);
    const today = new Date().toISOString().split('T')[0];

    if (editingSheetTarget) {
      const updated: WorkRealizationSheet = {
        ...editingSheetTarget,
        title: sheetFormTitle.trim(),
        spbjId: sheetFormSpbjId || undefined,
        spbjNumber: spbj?.spbjNumber || editingSheetTarget.spbjNumber,
        up3Name: sheetFormUp3.trim() || spbj?.up3Name || undefined,
        locationName: sheetFormLocation.trim() || undefined,
        notes: sheetFormNotes.trim() || undefined,
        updatedAt: today,
      };
      onUpsertSheet(updated);
      showToast('Informasi pekerjaan realisasi diperbarui.');
    } else {
      const newId = `RLZS-${Date.now().toString().slice(-6)}`;
      const templateRows: WorkRealizationRow[] = sheetLoadTemplate
        ? STANDARD_LISDES_TEMPLATE_ROWS.map((tpl, idx) => ({
            ...tpl,
            id: `RLZR-${Date.now()}-${idx}`,
          }))
        : [];
      const created: WorkRealizationSheet = {
        id: newId,
        title: sheetFormTitle.trim(),
        spbjId: sheetFormSpbjId || undefined,
        spbjNumber: spbj?.spbjNumber,
        up3Name: sheetFormUp3.trim() || spbj?.up3Name || 'UP3 TUAL',
        locationName: sheetFormLocation.trim() || spbj?.projectName,
        rows: templateRows,
        notes: sheetFormNotes.trim() || undefined,
        updatedAt: today,
        createdBy: currentUser?.name || 'Admin',
      };
      onUpsertSheet(created);
      setSelectedSheetId(newId);
      showToast('Lembar Monitoring Realisasi baru dibuat.');
    }
    setSheetModalOpen(false);
  };

  // Load 10 standard items into existing sheet
  const handleAppendTemplateRows = () => {
    if (!activeSheet) return;
    const existingNames = new Set(activeSheet.rows.map((r) => r.description.toLowerCase()));
    const toAdd: WorkRealizationRow[] = STANDARD_LISDES_TEMPLATE_ROWS.filter(
      (tpl) => !existingNames.has(tpl.description.toLowerCase())
    ).map((tpl, idx) => ({
      ...tpl,
      id: `RLZR-${Date.now()}-${idx}`,
    }));

    if (toAdd.length === 0) {
      showToast('Semua 10 item standar TM/TR sudah ada di daftar.');
      return;
    }
    commitRowsUpdate([...activeSheet.rows, ...toAdd]);
    showToast(`Berhasil menambahkan ${toAdd.length} item pekerjaan TM/TR.`);
  };

  // Row Modal (Add or Edit)
  const openAddRowModal = () => {
    setEditingRowTarget(null);
    setRowFormDesc('');
    setRowFormUnit('btg');
    setRowFormPlanned('57');
    setRowFormRealized('0');
    setRowFormDecimals(0);
    setRowFormHasTmTr(false);
    setRowFormTmPlanned('46');
    setRowFormTmRealized('0');
    setRowFormTrPlanned('11');
    setRowFormTrRealized('0');
    setRowFormNotes('');
    setRowModalOpen(true);
  };

  const openEditRowModal = (row: WorkRealizationRow) => {
    setEditingRowTarget(row);
    setRowFormDesc(row.description);
    setRowFormUnit(row.unit);
    setRowFormPlanned(String(row.plannedVolume));
    setRowFormRealized(String(row.realizedVolume));
    setRowFormDecimals(
      row.decimals !== undefined ? row.decimals : row.unit.includes('kms') ? 3 : 0
    );
    const hasTmTr =
      row.tmPlanned !== undefined ||
      row.tmRealized !== undefined ||
      row.trPlanned !== undefined ||
      row.trRealized !== undefined;
    setRowFormHasTmTr(hasTmTr);
    setRowFormTmPlanned(String(row.tmPlanned ?? 0));
    setRowFormTmRealized(String(row.tmRealized ?? 0));
    setRowFormTrPlanned(String(row.trPlanned ?? 0));
    setRowFormTrRealized(String(row.trRealized ?? 0));
    setRowFormNotes(row.notes || '');
    setRowModalOpen(true);
  };

  const handleSaveRow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSheet || !rowFormDesc.trim()) return;

    const tmP = Math.max(0, Number(rowFormTmPlanned) || 0);
    const tmR = Math.max(0, Number(rowFormTmRealized) || 0);
    const trP = Math.max(0, Number(rowFormTrPlanned) || 0);
    const trR = Math.max(0, Number(rowFormTrRealized) || 0);

    const planned = Math.max(0, Number(rowFormPlanned.replace(',', '.')) || 0);
    const realized = Math.max(0, Number(rowFormRealized.replace(',', '.')) || 0);

    const rowData: WorkRealizationRow = {
      id: editingRowTarget ? editingRowTarget.id : `RLZR-${Date.now().toString().slice(-6)}`,
      description: rowFormDesc.trim(),
      unit: rowFormUnit.trim() || 'btg',
      plannedVolume: planned,
      realizedVolume: realized,
      decimals: Number(rowFormDecimals),
      ...(rowFormHasTmTr
        ? {
            tmPlanned: tmP,
            tmRealized: tmR,
            trPlanned: trP,
            trRealized: trR,
          }
        : {
            tmPlanned: undefined,
            tmRealized: undefined,
            trPlanned: undefined,
            trRealized: undefined,
          }),
      notes: rowFormNotes.trim() || undefined,
    };

    const nextRows = editingRowTarget
      ? activeSheet.rows.map((r) => (r.id === editingRowTarget.id ? rowData : r))
      : [...activeSheet.rows, rowData];

    commitRowsUpdate(nextRows);
    setRowModalOpen(false);
    showToast(editingRowTarget ? 'Item realisasi diperbarui.' : 'Uraian pekerjaan ditambahkan.');
  };

  const handleSyncFromTmTr = () => {
    const tmP = Math.max(0, Number(rowFormTmPlanned) || 0);
    const tmR = Math.max(0, Number(rowFormTmRealized) || 0);
    const trP = Math.max(0, Number(rowFormTrPlanned) || 0);
    const trR = Math.max(0, Number(rowFormTrRealized) || 0);
    setRowFormPlanned(String(tmP + trP));
    setRowFormRealized(String(tmR + trR));
  };

  const handleDeleteRow = (rowId: string) => {
    if (!activeSheet) return;
    commitRowsUpdate(activeSheet.rows.filter((r) => r.id !== rowId));
    setConfirmDeleteRowId(null);
    showToast('Item uraian pekerjaan dihapus.');
  };

  const handleExportPDF = async () => {
    if (!activeSheet) return;
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();

    // Header Banner
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, pageW, 18, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('MONITORING REALISASI PEKERJAAN DISTRIBUSI', 14, 8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text('PT SAPTA MANUNGGAL KARYA — DIVISI MECHANICAL ELECTRICAL', 14, 14);
    doc.text(`Tanggal Cetak: ${new Date().toLocaleDateString('id-ID')}`, pageW - 14, 14, {
      align: 'right',
    });

    // Metadata Info Box
    doc.setTextColor(30, 41, 59);
    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'bold');
    doc.text(`Pekerjaan : ${activeSheet.title}`, 14, 25);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(
      `SPBJ: ${activeSheet.spbjNumber || '-'}   |   UP3: ${
        activeSheet.up3Name || '-'
      }   |   Lokasi: ${activeSheet.locationName || '-'}`,
      14,
      30
    );
    doc.text(
      `Rata-rata Capaian Fisik: ${summaryStats.avgPct.toFixed(2)}%   |   Selesai: ${
        summaryStats.doneCount
      }/${summaryStats.totalItems} Item`,
      14,
      35
    );

    const tableRows = activeSheet.rows.map((row, idx) => {
      const pct = computeCapaian(row.plannedVolume, row.realizedVolume);
      const isDone = pct >= 100 && row.plannedVolume > 0;
      const subText =
        row.tmPlanned !== undefined || row.trPlanned !== undefined
          ? `\nTM: ${row.tmRealized ?? 0}/${row.tmPlanned ?? 0}   TR: ${row.trRealized ?? 0}/${
              row.trPlanned ?? 0
            }`
          : '';
      return [
        String(idx + 1),
        `${row.description}${subText}`,
        row.unit,
        formatVol(row.plannedVolume, row.decimals, row.unit),
        formatVol(row.realizedVolume, row.decimals, row.unit),
        `${pct.toFixed(2)}%`,
        isDone ? 'Selesai' : pct === 0 ? 'Belum Mulai' : 'Proses',
      ];
    });

    autoTable(doc, {
      startY: 40,
      head: [['NO', 'URAIAN PEKERJAAN', 'SATUAN', 'RENCANA', 'REALISASI', 'CAPAIAN (%)', 'STATUS']],
      body: tableRows,
      theme: 'grid',
      styles: {
        fontSize: 8.5,
        cellPadding: 3,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [248, 250, 252],
        textColor: [71, 85, 105],
        fontStyle: 'bold',
        halign: 'left',
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 12 },
        1: { cellWidth: 105 },
        2: { halign: 'center', cellWidth: 26 },
        3: { halign: 'right', cellWidth: 28 },
        4: { halign: 'right', cellWidth: 28, fontStyle: 'bold' },
        5: { halign: 'right', cellWidth: 30, fontStyle: 'bold' },
        6: { halign: 'center', cellWidth: 30 },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && (data.column.index === 5 || data.column.index === 6)) {
          const pctStr = String(tableRows[data.row.index]?.[5] || '0');
          const num = parseFloat(pctStr.replace('%', '')) || 0;
          data.cell.styles.textColor = num >= 100 ? [5, 150, 105] : [8, 145, 178];
        }
      },
    });

    const slug = (activeSheet.spbjNumber || activeSheet.title)
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .slice(0, 40);
    await exportPdfCrossPlatform(doc, `Monitoring_Realisasi_${slug}.pdf`);
  };

  return (
    <div className="space-y-5">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-xl border border-slate-700 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Header & Toolbar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                  Monitoring Realisasi Pekerjaan
                </h2>
                {activeSheet?.up3Name && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800">
                    <Building2 className="w-3 h-3" />
                    {activeSheet.up3Name}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Rekapitulasi progres fisik rincian TM, TR & Gardu Distribusi • Klik angka{' '}
                <span className="font-semibold text-slate-700 dark:text-slate-200">Rencana</span> atau{' '}
                <span className="font-semibold text-slate-700 dark:text-slate-200">Realisasi</span> untuk edit cepat
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openNewSheetModal}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white flex items-center gap-1.5 shadow-xs transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Proyek Baru
            </button>

            <button
              type="button"
              onClick={handleAppendTemplateRows}
              disabled={!activeSheet}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-cyan-50 hover:bg-cyan-100 text-cyan-700 border border-cyan-200 dark:bg-cyan-950/50 dark:hover:bg-cyan-900/50 dark:text-cyan-300 dark:border-cyan-800 flex items-center gap-1.5 disabled:opacity-50 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Template 10 Item TM/TR
            </button>

            <button
              type="button"
              onClick={openAddRowModal}
              disabled={!activeSheet}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5 shadow-xs disabled:opacity-50 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Uraian
            </button>

            <button
              type="button"
              onClick={handleExportPDF}
              disabled={!activeSheet || activeSheet.rows.length === 0}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center gap-1.5 shadow-xs disabled:opacity-50 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Download PDF
            </button>
          </div>
        </div>

        {/* Filter & Sheet Selector Strip */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="md:col-span-5">
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Pilih Lembar Pekerjaan / SPBJ
            </label>
            <div className="flex items-center gap-1.5">
              <select
                value={activeSheet?.id || ''}
                onChange={(e) => setSelectedSheetId(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 rounded-xl text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
              >
                {sheets.length === 0 && <option value="">Belum ada data realisasi</option>}
                {sheets.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} {s.spbjNumber ? `(${s.spbjNumber})` : ''}
                  </option>
                ))}
              </select>
              {activeSheet && (
                <>
                  <button
                    type="button"
                    onClick={openEditSheetModal}
                    title="Edit Info Pekerjaan"
                    className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-cyan-600 transition-colors shrink-0"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  {confirmDeleteSheetId === activeSheet.id ? (
                    <div className="flex items-center gap-1 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 px-2 py-1 rounded-xl shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteSheet(activeSheet.id);
                          setConfirmDeleteSheetId(null);
                          showToast('Lembar realisasi dihapus.');
                        }}
                        className="text-[11px] font-bold text-rose-600 hover:underline"
                      >
                        Hapus
                      </button>
                      <span className="text-slate-300">|</span>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSheetId(null)}
                        className="text-[11px] font-semibold text-slate-500 hover:underline"
                      >
                        Batal
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteSheetId(activeSheet.id)}
                      title="Hapus Lembar Realisasi"
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-500 hover:text-rose-600 transition-colors shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="md:col-span-4">
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Cari Uraian Pekerjaan
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari pematokan, tiang TM, konduktor, gardu..."
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 pl-9 pr-3 py-2 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
            </div>
          </div>

          <div className="md:col-span-3">
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Filter Status
            </label>
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | 'selesai' | 'proses')
              }
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 rounded-xl text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
            >
              <option value="all">Semua Status ({summaryStats.totalItems})</option>
              <option value="selesai">Selesai ({summaryStats.doneCount})</option>
              <option value="proses">Proses ({summaryStats.processCount})</option>
            </select>
          </div>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Rata-Rata Capaian
            </span>
            <TrendingUp className="w-4 h-4 text-cyan-500" />
          </div>
          <p
            className={`text-2xl font-bold font-mono tabular-nums mt-1.5 ${
              summaryStats.avgPct >= 100
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-cyan-600 dark:text-cyan-400'
            }`}
          >
            {summaryStats.avgPct.toFixed(2)}%
          </p>
          <div className="mt-2.5 h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                summaryStats.avgPct >= 100 ? 'bg-emerald-500' : 'bg-cyan-500'
              }`}
              style={{ width: `${Math.min(100, summaryStats.avgPct)}%` }}
            />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Item Selesai (100%)
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1.5">
            {summaryStats.doneCount}
            <span className="text-sm font-semibold text-slate-400 ml-1.5">
              / {summaryStats.totalItems} item
            </span>
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Mencapai target rencana 100%
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Dalam Proses
            </span>
            <Clock className="w-4 h-4 text-cyan-500" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1.5">
            {summaryStats.processCount}
            <span className="text-sm font-semibold text-slate-400 ml-1.5">item</span>
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Sedang dikerjakan di lapangan
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Lokasi & Referensi SPBJ
            </span>
            <MapPin className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-xs font-bold text-slate-900 dark:text-white mt-1.5 line-clamp-1">
            {activeSheet?.locationName || activeSheet?.title || '-'}
          </p>
          <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-1 truncate">
            {activeSheet?.spbjNumber || 'Non-SPBJ / Manual'}
          </p>
          <p className="text-[10px] text-slate-400 mt-0.5">
            Update: {activeSheet?.updatedAt || '-'}
          </p>
        </div>
      </div>

      {/* Main Progress Table (Exact Clean Screenshot Design) */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left min-w-[920px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
                <th className="py-3.5 pl-6 pr-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 w-14">
                  NO
                </th>
                <th className="py-3.5 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  URAIAN PEKERJAAN
                </th>
                <th className="py-3.5 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 w-28">
                  SATUAN
                </th>
                <th className="py-3.5 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 text-right w-28">
                  RENCANA
                </th>
                <th className="py-3.5 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 text-right w-28">
                  REALISASI
                </th>
                <th className="py-3.5 px-5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 w-52">
                  VISUAL PROGRES
                </th>
                <th className="py-3.5 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 text-right w-28">
                  CAPAIAN (%)
                </th>
                <th className="py-3.5 px-4 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 text-center w-32">
                  STATUS
                </th>
                <th className="py-3.5 pl-2 pr-5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 text-center w-24">
                  AKSI
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center">
                    <div className="flex flex-col items-center justify-center text-slate-400">
                      <FileSpreadsheet className="w-10 h-10 mb-2 opacity-40" />
                      <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                        Belum ada item realisasi pekerjaan
                      </p>
                      <p className="text-xs mt-1">
                        Klik <span className="font-bold">Template 10 Item TM/TR</span> atau{' '}
                        <span className="font-bold">Tambah Uraian</span> untuk mulai mengisi.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredRows.map((row, index) => {
                  const pct = computeCapaian(row.plannedVolume, row.realizedVolume);
                  const barPct = Math.min(100, Math.max(0, pct));
                  const isDone = pct >= 100 && row.plannedVolume > 0;
                  const isZero = pct <= 0;
                  const hasSubTmTr =
                    row.tmPlanned !== undefined ||
                    row.tmRealized !== undefined ||
                    row.trPlanned !== undefined ||
                    row.trRealized !== undefined;

                  const isEditingPlanned =
                    editingCell?.rowId === row.id && editingCell.field === 'plannedVolume';
                  const isEditingRealized =
                    editingCell?.rowId === row.id && editingCell.field === 'realizedVolume';

                  return (
                    <tr
                      key={row.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors group"
                    >
                      {/* NO */}
                      <td className="py-4 pl-6 pr-3 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 align-middle">
                        {index + 1}
                      </td>

                      {/* URAIAN PEKERJAAN */}
                      <td className="py-3.5 px-3 align-middle">
                        <div className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                          {row.description}
                        </div>
                        {hasSubTmTr && (
                          <div className="flex items-center gap-3 mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                            <span>
                              TM: {row.tmRealized ?? 0}/{row.tmPlanned ?? 0}
                            </span>
                            <span>
                              TR: {row.trRealized ?? 0}/{row.trPlanned ?? 0}
                            </span>
                          </div>
                        )}
                        {row.notes && (
                          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 line-clamp-1">
                            {row.notes}
                          </p>
                        )}
                      </td>

                      {/* SATUAN */}
                      <td className="py-3.5 px-3 text-xs font-mono text-slate-600 dark:text-slate-300 align-middle">
                        {row.unit}
                      </td>

                      {/* RENCANA (click to edit inline) */}
                      <td className="py-3.5 px-3 text-right align-middle">
                        {isEditingPlanned ? (
                          <input
                            type="number"
                            step="any"
                            min={0}
                            autoFocus
                            value={editingCell.draft}
                            onChange={(e) =>
                              setEditingCell({ ...editingCell, draft: e.target.value })
                            }
                            onBlur={commitInlineEdit}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitInlineEdit();
                              if (e.key === 'Escape') setEditingCell(null);
                            }}
                            className="w-24 text-right font-mono tabular-nums text-[13px] font-semibold bg-white dark:bg-slate-800 border border-cyan-500 rounded-lg px-2 py-1 text-slate-900 dark:text-white focus:outline-none"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setEditingCell({
                                rowId: row.id,
                                field: 'plannedVolume',
                                draft: String(row.plannedVolume),
                              })
                            }
                            title="Klik untuk ubah volume Rencana"
                            className="font-mono tabular-nums text-[13px] font-medium text-slate-700 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-cyan-400 px-2 py-0.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          >
                            {formatVol(row.plannedVolume, row.decimals, row.unit)}
                          </button>
                        )}
                      </td>

                      {/* REALISASI (click to edit inline) */}
                      <td className="py-3.5 px-3 text-right align-middle">
                        {isEditingRealized ? (
                          <input
                            type="number"
                            step="any"
                            min={0}
                            autoFocus
                            value={editingCell.draft}
                            onChange={(e) =>
                              setEditingCell({ ...editingCell, draft: e.target.value })
                            }
                            onBlur={commitInlineEdit}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitInlineEdit();
                              if (e.key === 'Escape') setEditingCell(null);
                            }}
                            className="w-24 text-right font-mono tabular-nums text-[13px] font-bold bg-white dark:bg-slate-800 border border-cyan-500 rounded-lg px-2 py-1 text-slate-900 dark:text-white focus:outline-none"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setEditingCell({
                                rowId: row.id,
                                field: 'realizedVolume',
                                draft: String(row.realizedVolume),
                              })
                            }
                            title="Klik untuk ubah volume Realisasi"
                            className="font-mono tabular-nums text-[13px] font-bold text-slate-900 dark:text-white hover:text-cyan-600 dark:hover:text-cyan-400 px-2 py-0.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          >
                            {formatVol(row.realizedVolume, row.decimals, row.unit)}
                          </button>
                        )}
                      </td>

                      {/* VISUAL PROGRES */}
                      <td className="py-3.5 px-5 align-middle">
                        <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              isDone
                                ? 'bg-emerald-500'
                                : isZero
                                ? 'bg-slate-300 dark:bg-slate-700'
                                : 'bg-cyan-500'
                            }`}
                            style={{ width: `${barPct}%` }}
                          />
                        </div>
                      </td>

                      {/* CAPAIAN (%) */}
                      <td
                        className={`py-3.5 px-3 text-right font-mono tabular-nums text-[13px] font-bold align-middle ${
                          isDone
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : isZero
                            ? 'text-slate-400 dark:text-slate-500'
                            : 'text-cyan-600 dark:text-cyan-400'
                        }`}
                      >
                        {pct.toFixed(2)}%
                      </td>

                      {/* STATUS */}
                      <td className="py-3.5 px-4 text-center align-middle">
                        {isDone ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/80">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Selesai
                          </span>
                        ) : isZero ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
                            <Clock className="w-3.5 h-3.5" />
                            Belum
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-cyan-50 text-cyan-700 border border-cyan-200 dark:bg-cyan-950/50 dark:text-cyan-300 dark:border-cyan-800/80">
                            <Clock className="w-3.5 h-3.5" />
                            Proses
                          </span>
                        )}
                      </td>

                      {/* AKSI */}
                      <td className="py-3.5 pl-2 pr-5 text-center align-middle">
                        {confirmDeleteRowId === row.id ? (
                          <div className="inline-flex items-center gap-1.5 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 px-2 py-1 rounded-lg">
                            <button
                              type="button"
                              onClick={() => handleDeleteRow(row.id)}
                              className="text-[11px] font-bold text-rose-600 hover:underline"
                            >
                              Ya
                            </button>
                            <span className="text-slate-300">/</span>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteRowId(null)}
                              className="text-[11px] font-medium text-slate-500 hover:underline"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditRowModal(row)}
                              title="Edit Uraian & Rincian TM/TR"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-600 hover:bg-cyan-50 dark:hover:bg-cyan-950/40 transition-colors"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteRowId(row.id)}
                              title="Hapus Item"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Tambah / Edit Proyek Realisasi */}
      {sheetModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-cyan-600" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {editingSheetTarget
                    ? 'Edit Info Pekerjaan Realisasi'
                    : 'Buat Proyek Realisasi Baru'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSheetModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSheet} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                  Hubungkan dengan SPBJ (Opsional)
                </label>
                <select
                  value={sheetFormSpbjId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSheetFormSpbjId(id);
                    const matched = spbjList.find((s) => s.id === id);
                    if (matched) {
                      if (!editingSheetTarget) {
                        setSheetFormTitle(`Realisasi ${matched.projectName}`);
                      }
                      setSheetFormUp3(matched.up3Name || '');
                      setSheetFormLocation(matched.projectName || '');
                    }
                  }}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2.5 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                >
                  <option value="">-- Pekerjaan Manual / Non-SPBJ --</option>
                  {spbjList.map((spbj) => (
                    <option key={spbj.id} value={spbj.id}>
                      {spbj.spbjNumber} — {spbj.projectName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                  Nama Lembar / Judul Pekerjaan *
                </label>
                <input
                  type="text"
                  required
                  value={sheetFormTitle}
                  onChange={(e) => setSheetFormTitle(e.target.value)}
                  placeholder="misal: Realisasi Fisik Jaringan Lisdes Desa Ngurko"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2.5 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Nama UP3 (Manual / Otomatis)
                  </label>
                  <input
                    type="text"
                    value={sheetFormUp3}
                    onChange={(e) => setSheetFormUp3(e.target.value)}
                    placeholder="misal: UP3 TUAL"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2.5 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Lokasi Pekerjaan
                  </label>
                  <input
                    type="text"
                    value={sheetFormLocation}
                    onChange={(e) => setSheetFormLocation(e.target.value)}
                    placeholder="misal: Desa Ngurko, Kei Besar"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2.5 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                  Catatan Pekerjaan
                </label>
                <textarea
                  rows={2}
                  value={sheetFormNotes}
                  onChange={(e) => setSheetFormNotes(e.target.value)}
                  placeholder="Catatan progres fisik lapangan..."
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2.5 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>

              {!editingSheetTarget && (
                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-cyan-50/60 dark:bg-cyan-950/30 border border-cyan-200 dark:border-cyan-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sheetLoadTemplate}
                    onChange={(e) => setSheetLoadTemplate(e.target.checked)}
                    className="rounded text-cyan-600 focus:ring-cyan-500"
                  />
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Otomatis isi 10 item standar pekerjaan jaringan (Pematokan, Galian, Pengeceran, ROW, Tiang & Konduktor TM/TR, Gardu)
                  </span>
                </label>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setSheetModalOpen(false)}
                  className="px-4 py-2 text-slate-600 dark:text-slate-400 font-semibold hover:underline"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white font-bold rounded-xl shadow-xs"
                >
                  {editingSheetTarget ? 'Simpan Perubahan' : 'Buat Lembar Realisasi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Tambah / Edit Uraian Pekerjaan */}
      {rowModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {editingRowTarget ? 'Edit Uraian Pekerjaan' : 'Tambah Uraian Pekerjaan'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRowModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveRow} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                  Uraian Pekerjaan *
                </label>
                <input
                  type="text"
                  required
                  value={rowFormDesc}
                  onChange={(e) => setRowFormDesc(e.target.value)}
                  placeholder="misal: Pematokan Jalur & Titik Tiang"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2.5 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Satuan
                  </label>
                  <input
                    type="text"
                    required
                    value={rowFormUnit}
                    onChange={(e) => setRowFormUnit(e.target.value)}
                    placeholder="btg, titik, kms"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2.5 rounded-xl font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Rencana
                  </label>
                  <input
                    type="number"
                    step="any"
                    min={0}
                    required
                    value={rowFormPlanned}
                    onChange={(e) => setRowFormPlanned(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2.5 rounded-xl font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Realisasi
                  </label>
                  <input
                    type="number"
                    step="any"
                    min={0}
                    required
                    value={rowFormRealized}
                    onChange={(e) => setRowFormRealized(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2.5 rounded-xl font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Desimal
                  </label>
                  <select
                    value={rowFormDecimals}
                    onChange={(e) => setRowFormDecimals(Number(e.target.value))}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2.5 rounded-xl font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  >
                    <option value={0}>0 (Bil. Bulat)</option>
                    <option value={2}>2 (0.00)</option>
                    <option value={3}>3 (2.240)</option>
                  </select>
                </div>
              </div>

              {/* Sub-Rincian TM & TR */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="font-bold text-slate-700 dark:text-slate-200">
                    Tampilkan Rincian Sub-Item TM / TR
                  </span>
                  <input
                    type="checkbox"
                    checked={rowFormHasTmTr}
                    onChange={(e) => setRowFormHasTmTr(e.target.checked)}
                    className="rounded text-cyan-600 focus:ring-cyan-500"
                  />
                </label>

                {rowFormHasTmTr && (
                  <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-700">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                          TM Realisasi
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={rowFormTmRealized}
                          onChange={(e) => setRowFormTmRealized(e.target.value)}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-2 rounded-lg font-mono font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                          TM Rencana
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={rowFormTmPlanned}
                          onChange={(e) => setRowFormTmPlanned(e.target.value)}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-2 rounded-lg font-mono text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                          TR Realisasi
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={rowFormTrRealized}
                          onChange={(e) => setRowFormTrRealized(e.target.value)}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-2 rounded-lg font-mono font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                          TR Rencana
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={rowFormTrPlanned}
                          onChange={(e) => setRowFormTrPlanned(e.target.value)}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-2 rounded-lg font-mono text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleSyncFromTmTr}
                      className="text-[11px] font-bold text-cyan-600 dark:text-cyan-400 hover:underline"
                    >
                      Hitung Rencana & Realisasi dari jumlah TM + TR
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                  Catatan Tambahan (Opsional)
                </label>
                <input
                  type="text"
                  value={rowFormNotes}
                  onChange={(e) => setRowFormNotes(e.target.value)}
                  placeholder="misal: Kendala akses tanah keras / selesai"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2.5 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setRowModalOpen(false)}
                  className="px-4 py-2 text-slate-600 dark:text-slate-400 font-semibold hover:underline"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl shadow-xs"
                >
                  Simpan Uraian
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
