import React, { useMemo, useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Plus,
  Search,
  Download,
  FileSpreadsheet,
  Edit3,
  Trash2,
  X,
  Check,
  Filter,
  MessageSquare,
  Highlighter,
  EyeOff,
  Eye,
  RotateCcw,
} from 'lucide-react';
import {
  DataHitCategory,
  DataHitCellValue,
  DataHitGroupId,
  DataHitHighlight,
  DataHitRow,
  Mandor,
  SpbjContract,
  UserAccount,
} from '../types';
import { DATA_HIT_GROUPS, DATA_HIT_MATERIALS } from '../data/dataHitData';
import { exportPdfCrossPlatform, triggerAnchorDownload } from '../utils/pdfDownload';

interface DataHitViewProps {
  mode?: DataHitCategory;
  onChangeMode?: (mode: DataHitCategory) => void;
  rows: DataHitRow[];
  spbjList: SpbjContract[];
  mandors: Mandor[];
  currentUser?: UserAccount | null;
  onUpsertRow: (row: DataHitRow) => void;
  onDeleteRow: (id: string) => void;
}

function formatNum(val: number): string {
  const num = Number(val) || 0;
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 3,
  }).format(num);
}

export const DataHitView: React.FC<DataHitViewProps> = ({
  mode = 'spbj',
  onChangeMode,
  rows,
  spbjList,
  mandors,
  currentUser,
  onUpsertRow,
  onDeleteRow,
}) => {
  const isEmergency = mode === 'emergency';
  const [searchQuery, setSearchQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<'ALL' | DataHitGroupId>('ALL');
  const [highlightFilter, setHighlightFilter] = useState<'ALL' | DataHitHighlight>('ALL');
  const [hideEmptyCols, setHideEmptyCols] = useState(false);

  // Active inline numeric editing cell
  const [editingCell, setEditingCell] = useState<{
    rowId: string;
    matKey: string;
    field: 'kon' | 'rea';
    draft: string;
  } | null>(null);

  // Cell highlight / note inspector popover modal
  const [cellNoteModal, setCellNoteModal] = useState<{
    rowId: string;
    matKey: string;
    matLabel: string;
    jobTitle: string;
    highlight: DataHitHighlight;
    note: string;
  } | null>(null);

  // Add / Edit Row modal
  const [rowModal, setRowModal] = useState<{
    isNew: boolean;
    row: DataHitRow;
  } | null>(null);

  // Delete confirmation modal
  const [confirmDeleteRow, setConfirmDeleteRow] = useState<DataHitRow | null>(null);
  const [exportStatus, setExportStatus] = useState<string>('');

  const modeRows = useMemo(() => {
    return rows.filter((r) =>
      isEmergency ? r.category === 'emergency' : r.category !== 'emergency'
    );
  }, [rows, isEmergency]);

  const sortedRows = useMemo(() => {
    return [...modeRows].sort((a, b) => (a.rowNumber || 0) - (b.rowNumber || 0));
  }, [modeRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedRows.filter((r) => {
      if (highlightFilter !== 'ALL' && r.rowHighlight !== highlightFilter) {
        return false;
      }
      if (!q) return true;
      return (
        (r.jobTitle || '').toLowerCase().includes(q) ||
        (r.spbjNumber || '').toLowerCase().includes(q) ||
        (r.mandorName || '').toLowerCase().includes(q) ||
        String(r.rowNumber).includes(q)
      );
    });
  }, [sortedRows, searchQuery, highlightFilter]);

  const visibleMaterials = useMemo(() => {
    const byGroup =
      groupFilter === 'ALL'
        ? DATA_HIT_MATERIALS
        : DATA_HIT_MATERIALS.filter((m) => m.group === groupFilter);

    if (!hideEmptyCols) return byGroup;

    return byGroup.filter((m) =>
      filteredRows.some((r) => {
        const v = r.values?.[m.key];
        return v && ((Number(v.kon) || 0) !== 0 || (Number(v.rea) || 0) !== 0);
      })
    );
  }, [groupFilter, hideEmptyCols, filteredRows]);

  const groupColCounts = useMemo(() => {
    const counts: Record<DataHitGroupId, number> = { JTM: 0, JTR: 0, GARDU: 0 };
    visibleMaterials.forEach((m) => {
      counts[m.group] += 1;
    });
    return counts;
  }, [visibleMaterials]);

  const totalsByMaterial = useMemo(() => {
    const map: Record<string, { kon: number; rea: number; sel: number }> = {};
    DATA_HIT_MATERIALS.forEach((m) => {
      let konSum = 0;
      let reaSum = 0;
      filteredRows.forEach((r) => {
        const cell = r.values?.[m.key];
        if (cell) {
          konSum += Number(cell.kon) || 0;
          reaSum += Number(cell.rea) || 0;
        }
      });
      map[m.key] = {
        kon: Math.round(konSum * 1000) / 1000,
        rea: Math.round(reaSum * 1000) / 1000,
        sel: Math.round((reaSum - konSum) * 1000) / 1000,
      };
    });
    return map;
  }, [filteredRows]);

  const summaryStats = useMemo(() => {
    let yellowCount = 0;
    let greenCount = 0;
    let normalCount = 0;
    modeRows.forEach((r) => {
      if (r.rowHighlight === 'yellow') yellowCount += 1;
      else if (r.rowHighlight === 'green') greenCount += 1;
      else normalCount += 1;
    });
    return {
      totalRows: modeRows.length,
      yellowCount,
      greenCount,
      normalCount,
    };
  }, [modeRows]);

  const commitInlineEdit = () => {
    if (!editingCell) return;
    const targetRow = rows.find((r) => r.id === editingCell.rowId);
    if (!targetRow) {
      setEditingCell(null);
      return;
    }

    const cleaned = editingCell.draft.replace(/\./g, '').replace(/,/g, '.').trim();
    const numericVal = cleaned === '' ? 0 : Math.max(0, Number(cleaned) || 0);

    const existingCell: DataHitCellValue = targetRow.values?.[editingCell.matKey] || {
      kon: 0,
      rea: 0,
    };

    const updatedCell: DataHitCellValue = {
      ...existingCell,
      [editingCell.field]: numericVal,
    };

    const nextValues = { ...(targetRow.values || {}) };
    if (
      updatedCell.kon === 0 &&
      updatedCell.rea === 0 &&
      !updatedCell.highlight &&
      !updatedCell.note
    ) {
      delete nextValues[editingCell.matKey];
    } else {
      nextValues[editingCell.matKey] = updatedCell;
    }

    const nowDate = new Date().toISOString().split('T')[0];
    onUpsertRow({
      ...targetRow,
      values: nextValues,
      updatedAt: nowDate,
    });
    setEditingCell(null);
  };

  const handleCycleRowHighlight = (row: DataHitRow) => {
    const order: DataHitHighlight[] = ['none', 'yellow', 'green'];
    const nextIdx = (order.indexOf(row.rowHighlight || 'none') + 1) % order.length;
    onUpsertRow({
      ...row,
      rowHighlight: order[nextIdx],
      updatedAt: new Date().toISOString().split('T')[0],
    });
  };

  const openAddRowModal = () => {
    const maxNo = modeRows.reduce((acc, r) => Math.max(acc, Number(r.rowNumber) || 0), 0);
    const nowDate = new Date().toISOString().split('T')[0];
    setRowModal({
      isNew: true,
      row: {
        id: `${isEmergency ? 'DHIT-EMG-' : 'DHIT-'}${Date.now().toString().slice(-6)}`,
        category: mode,
        rowNumber: maxNo + 1,
        jobTitle: '',
        spbjId: '',
        spbjNumber: isEmergency ? 'PEKERJAAN EMERGENCY UP3 AMBON' : '',
        mandorName: '',
        periodText: '',
        rowHighlight: 'none',
        values: {},
        notes: '',
        updatedAt: nowDate,
        createdBy: currentUser?.name || 'Admin',
      },
    });
  };

  const openEditRowModal = (row: DataHitRow) => {
    setRowModal({
      isNew: false,
      row: { ...row },
    });
  };

  const handleSaveRowModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rowModal) return;
    if (!rowModal.row.jobTitle.trim()) return;
    onUpsertRow({
      ...rowModal.row,
      jobTitle: rowModal.row.jobTitle.trim(),
      spbjNumber: rowModal.row.spbjNumber.trim(),
      mandorName: rowModal.row.mandorName?.trim() || undefined,
      periodText: rowModal.row.periodText?.trim() || undefined,
      updatedAt: new Date().toISOString().split('T')[0],
    });
    setRowModal(null);
  };

  const handleSaveCellNote = () => {
    if (!cellNoteModal) return;
    const targetRow = rows.find((r) => r.id === cellNoteModal.rowId);
    if (!targetRow) {
      setCellNoteModal(null);
      return;
    }

    const existing = targetRow.values?.[cellNoteModal.matKey] || { kon: 0, rea: 0 };
    const nextCell: DataHitCellValue = {
      kon: Number(existing.kon) || 0,
      rea: Number(existing.rea) || 0,
      highlight: cellNoteModal.highlight !== 'none' ? cellNoteModal.highlight : undefined,
      note: cellNoteModal.note.trim() || undefined,
    };

    const nextValues = { ...(targetRow.values || {}) };
    if (nextCell.kon === 0 && nextCell.rea === 0 && !nextCell.highlight && !nextCell.note) {
      delete nextValues[cellNoteModal.matKey];
    } else {
      nextValues[cellNoteModal.matKey] = nextCell;
    }

    onUpsertRow({
      ...targetRow,
      values: nextValues,
      updatedAt: new Date().toISOString().split('T')[0],
    });
    setCellNoteModal(null);
  };

  const handleExportCsv = () => {
    const headerRow1 = ['NO', 'DATA SPBJ'];
    const headerRow2 = ['', ''];
    const headerRow3 = ['', ''];

    visibleMaterials.forEach((m) => {
      const grpLabel =
        DATA_HIT_GROUPS.find((g) => g.id === m.group)?.label || m.group;
      headerRow1.push(grpLabel, '', '');
      headerRow2.push(m.label, '', '');
      headerRow3.push('KON', 'REA', 'SEL');
    });

    const csvLines: string[] = [
      headerRow1.map((c) => `"${c.replace(/"/g, '""')}"`).join(','),
      headerRow2.map((c) => `"${c.replace(/"/g, '""')}"`).join(','),
      headerRow3.map((c) => `"${c.replace(/"/g, '""')}"`).join(','),
    ];

    filteredRows.forEach((r) => {
      const spbjText = [
        r.jobTitle + (r.mandorName ? ` (${r.mandorName})` : ''),
        r.spbjNumber,
        r.periodText,
      ]
        .filter(Boolean)
        .join(' | ');
      const line: (string | number)[] = [r.rowNumber, spbjText];
      visibleMaterials.forEach((m) => {
        const cell = r.values?.[m.key];
        const kon = Number(cell?.kon) || 0;
        const rea = Number(cell?.rea) || 0;
        const sel = rea - kon;
        line.push(kon === 0 ? '' : kon, rea === 0 ? '' : rea, kon === 0 && rea === 0 ? '' : sel);
      });
      csvLines.push(line.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','));
    });

    const totalLine: (string | number)[] = ['', 'TOTAL'];
    visibleMaterials.forEach((m) => {
      const t = totalsByMaterial[m.key] || { kon: 0, rea: 0, sel: 0 };
      totalLine.push(t.kon || 0, t.rea || 0, t.sel || 0);
    });
    csvLines.push(totalLine.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','));

    const bom = '\uFEFF' + csvLines.join('\r\n');
    const blob = new Blob([bom], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    triggerAnchorDownload(
      url,
      `${isEmergency ? 'Data_Hit_Pekerjaan_Emergency' : 'Data_Hit_Material'}_${new Date().toISOString().slice(0, 10)}.csv`
    );
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setExportStatus(
      `File CSV ${isEmergency ? 'Data Hit Pekerjaan Emergency' : 'Data Hit'} berhasil diunduh.`
    );
    setTimeout(() => setExportStatus(''), 3000);
  };

  const handleExportPdf = async () => {
    const activeMats = visibleMaterials.slice(0, 14);
    const docPdf = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a3',
    });

    docPdf.setFontSize(13);
    docPdf.setFont('helvetica', 'bold');
    docPdf.text(
      isEmergency
        ? 'DATA HIT — PEKERJAAN EMERGENCY UP3 AMBON (KON / REA / SEL)'
        : 'DATA HIT — MONITORING MATERIAL KONTRAK (KON) VS REALISASI (REA) VS SELISIH (SEL)',
      14,
      14
    );

    docPdf.setFontSize(8.5);
    docPdf.setFont('helvetica', 'normal');
    const filterInfo =
      groupFilter === 'ALL'
        ? `Menampilkan ${activeMats.length} dari ${visibleMaterials.length} kolom material (gunakan filter JTM/JTR/Gardu untuk cetak penuh per kelompok).`
        : `Kelompok: ${DATA_HIT_GROUPS.find((g) => g.id === groupFilter)?.label || groupFilter} (${visibleMaterials.length} material)`;
    docPdf.text(filterInfo, 14, 20);

    const headRow1: any[] = [
      { content: 'NO', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } },
      { content: 'DATA SPBJ', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } },
    ];
    const headRow2: any[] = [];

    activeMats.forEach((m) => {
      headRow1.push({
        content: m.label,
        colSpan: 3,
        styles: { halign: 'center', fillColor: [241, 245, 249], textColor: [15, 23, 42] },
      });
      headRow2.push(
        { content: 'KON', styles: { halign: 'center', fillColor: [255, 255, 255] } },
        { content: 'REA', styles: { halign: 'center', fillColor: [226, 239, 218] } },
        { content: 'SEL', styles: { halign: 'center', fillColor: [248, 203, 173] } }
      );
    });

    const bodyRows: any[] = filteredRows.map((r) => {
      const spbjText = [
        r.jobTitle + (r.mandorName ? ` (${r.mandorName})` : ''),
        r.spbjNumber,
        r.periodText,
      ]
        .filter(Boolean)
        .join('\n');

      const spbjFill =
        r.rowHighlight === 'yellow'
          ? [255, 255, 0]
          : r.rowHighlight === 'green'
          ? [0, 176, 80]
          : [255, 255, 255];
      const spbjTextColor = r.rowHighlight === 'green' ? [255, 255, 255] : [15, 23, 42];

      const rowArr: any[] = [
        { content: String(r.rowNumber), styles: { halign: 'center', fillColor: spbjFill, textColor: spbjTextColor, fontStyle: 'bold' } },
        { content: spbjText, styles: { halign: 'left', fillColor: spbjFill, textColor: spbjTextColor } },
      ];

      activeMats.forEach((m) => {
        const c = r.values?.[m.key];
        const kon = Number(c?.kon) || 0;
        const rea = Number(c?.rea) || 0;
        const sel = rea - kon;
        const hasVal = kon !== 0 || rea !== 0;

        rowArr.push(
          { content: kon === 0 ? '' : formatNum(kon), styles: { halign: 'right' } },
          { content: rea === 0 ? '' : formatNum(rea), styles: { halign: 'right', fillColor: [226, 239, 218] } },
          {
            content: !hasVal ? '' : sel === 0 ? '-' : sel < 0 ? `- ${formatNum(Math.abs(sel))}` : formatNum(sel),
            styles: { halign: 'right', fillColor: [248, 203, 173] },
          }
        );
      });

      return rowArr;
    });

    const totalRowArr: any[] = [
      { content: '', styles: { fillColor: [241, 245, 249] } },
      { content: 'TOTAL', styles: { halign: 'center', fontStyle: 'bold', fillColor: [241, 245, 249] } },
    ];
    activeMats.forEach((m) => {
      const t = totalsByMaterial[m.key] || { kon: 0, rea: 0, sel: 0 };
      totalRowArr.push(
        { content: t.kon === 0 ? '-' : formatNum(t.kon), styles: { halign: 'right', fontStyle: 'bold' } },
        { content: t.rea === 0 ? '-' : formatNum(t.rea), styles: { halign: 'right', fontStyle: 'bold', fillColor: [226, 239, 218] } },
        {
          content: t.sel === 0 ? '-' : t.sel < 0 ? `- ${formatNum(Math.abs(t.sel))}` : formatNum(t.sel),
          styles: { halign: 'right', fontStyle: 'bold', fillColor: [248, 203, 173] },
        }
      );
    });
    bodyRows.push(totalRowArr);

    autoTable(docPdf, {
      startY: 24,
      head: [headRow1, headRow2],
      body: bodyRows,
      theme: 'grid',
      styles: { fontSize: 6.5, cellPadding: 1.4, lineColor: [100, 116, 139], lineWidth: 0.15 },
      columnStyles: {
        0: { cellWidth: 8 },
        1: { cellWidth: 68 },
      },
      margin: { left: 10, right: 10 },
    });

    const filename = `${isEmergency ? 'Data_Hit_Emergency' : 'Data_Hit'}_${groupFilter}_${new Date().toISOString().slice(0, 10)}.pdf`;
    await exportPdfCrossPlatform(docPdf, filename);
    setExportStatus('File PDF Data Hit berhasil diunduh.');
    setTimeout(() => setExportStatus(''), 3000);
  };

  return (
    <div className="space-y-4">
      {/* Top Header & Summary Strip */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl app-accent-soft flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-5 h-5" style={{ color: 'var(--app-accent)' }} />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                    {isEmergency
                      ? 'Data Hit — Pekerjaan Emergency UP3 Ambon'
                      : 'Data Hit — Matriks Material JTM, JTR & Gardu Distribusi'}
                  </h1>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Klik sel <span className="font-bold text-slate-700 dark:text-slate-200">KON</span> atau{' '}
                  <span className="font-bold text-emerald-700 dark:text-emerald-300">REA</span> untuk edit langsung ·{' '}
                  <span className="font-bold text-orange-700 dark:text-orange-300">SEL = REA - KON</span> dihitung otomatis.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onChangeMode && (
              <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => onChangeMode('spbj')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    !isEmergency
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                  }`}
                >
                  Data Hit SPBJ
                </button>
                <button
                  type="button"
                  onClick={() => onChangeMode('emergency')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    isEmergency
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                  }`}
                >
                  Pekerjaan Emergency
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={openAddRowModal}
              className="app-accent-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isEmergency ? 'Tambah Pekerjaan' : 'Tambah SPBJ'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export Excel (CSV)</span>
            </button>

            <button
              type="button"
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white shadow-xs transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download PDF</span>
            </button>
          </div>
        </div>

        {exportStatus && (
          <div className="px-3.5 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{exportStatus}</span>
          </div>
        )}

        {/* Filter Controls */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          {/* Group Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'ALL' as const, label: `Semua Material (${DATA_HIT_MATERIALS.length})` },
              { id: 'JTM' as const, label: 'MATERIAL KONSTRUKSI JTM (17)' },
              { id: 'JTR' as const, label: 'MATERIAL KONSTRUKSI JTR (12)' },
              { id: 'GARDU' as const, label: 'MATERIAL GARDU DISTRIBUSI (14)' },
            ].map((tab) => {
              const active = groupFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setGroupFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-amber-400 dark:bg-amber-400 dark:text-slate-950 shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Search, Color Filter & Empty Column Toggle */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px] sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari SPBJ, lokasi, mandor..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              />
            </div>

            <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              <Filter className="w-3.5 h-3.5 text-slate-500 ml-1.5 mr-0.5" />
              {[
                { id: 'ALL' as const, label: `Semua (${summaryStats.totalRows})` },
                { id: 'yellow' as const, label: `Kuning (${summaryStats.yellowCount})` },
                { id: 'green' as const, label: `Hijau (${summaryStats.greenCount})` },
                { id: 'none' as const, label: `Putih (${summaryStats.normalCount})` },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setHighlightFilter(st.id)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    highlightFilter === st.id
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setHideEmptyCols((p) => !p)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
                hideEmptyCols
                  ? 'bg-sky-50 dark:bg-sky-900/30 border-sky-300 dark:border-sky-700 text-sky-700 dark:text-sky-300'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
              title="Sembunyikan kolom material yang seluruh nilai KON dan REA-nya nol"
            >
              {hideEmptyCols ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span>{hideEmptyCols ? 'Tampilkan Semua Kolom' : 'Sembunyikan Kolom Kosong'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Spreadsheet Matrix Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-300 dark:border-slate-700 shadow-sm overflow-hidden">
        <div className="overflow-auto max-h-[72vh] relative">
          <table className="border-collapse text-[11px] leading-tight select-none bg-white text-slate-950 w-max min-w-full">
            <thead className="sticky top-0 z-30">
              {/* Row 1: Group Sections */}
              <tr>
                <th
                  rowSpan={3}
                  className="sticky left-0 z-40 bg-white border border-slate-400 px-2 py-1.5 font-extrabold text-center align-middle w-[44px] min-w-[44px] text-slate-900"
                >
                  NO
                </th>
                <th
                  rowSpan={3}
                  className="sticky left-[44px] z-40 bg-white border border-slate-400 border-r-2 border-r-red-600 px-3 py-1.5 font-extrabold text-center align-middle w-[330px] min-w-[330px] text-slate-900"
                >
                  DATA SPBJ
                </th>

                {DATA_HIT_GROUPS.map((grp) => {
                  const count = groupColCounts[grp.id];
                  if (count === 0) return null;
                  const isLastGroup =
                    grp.id === 'GARDU' ||
                    (grp.id === 'JTR' && groupColCounts.GARDU === 0) ||
                    (grp.id === 'JTM' && groupColCounts.JTR === 0 && groupColCounts.GARDU === 0);
                  return (
                    <th
                      key={grp.id}
                      colSpan={count * 3}
                      className={`border border-slate-400 px-2 py-1.5 font-extrabold text-center uppercase tracking-wide text-slate-900 ${
                        grp.id === 'JTM'
                          ? 'bg-slate-50'
                          : grp.id === 'JTR'
                          ? 'bg-amber-50/70'
                          : 'bg-emerald-50/70'
                      } ${!isLastGroup ? 'border-r-2 border-r-red-600' : ''}`}
                    >
                      {grp.label}
                    </th>
                  );
                })}

                <th
                  rowSpan={3}
                  className="bg-slate-100 border border-slate-400 px-2.5 py-1.5 font-extrabold text-center align-middle min-w-[92px] text-slate-900"
                >
                  AKSI
                </th>
              </tr>

              {/* Row 2: Material Names */}
              <tr>
                {visibleMaterials.map((mat, idx) => {
                  const nextMat = visibleMaterials[idx + 1];
                  const isGroupBoundary = nextMat && nextMat.group !== mat.group;
                  return (
                    <th
                      key={mat.key}
                      colSpan={3}
                      className={`bg-white border border-slate-400 px-1.5 py-1 font-extrabold text-center whitespace-nowrap text-slate-900 ${
                        isGroupBoundary ? 'border-r-2 border-r-red-600' : ''
                      }`}
                    >
                      {mat.label}
                    </th>
                  );
                })}
              </tr>

              {/* Row 3: KON | REA | SEL */}
              <tr>
                {visibleMaterials.map((mat, idx) => {
                  const nextMat = visibleMaterials[idx + 1];
                  const isGroupBoundary = nextMat && nextMat.group !== mat.group;
                  return (
                    <React.Fragment key={`${mat.key}-sub`}>
                      <th className="bg-white border border-slate-400 px-1.5 py-1 font-bold text-center min-w-[44px] text-slate-800">
                        KON
                      </th>
                      <th className="bg-[#e2efda] border border-slate-400 px-1.5 py-1 font-bold text-center min-w-[44px] text-slate-800">
                        REA
                      </th>
                      <th
                        className={`bg-[#f8cbad] border border-slate-400 px-1.5 py-1 font-bold text-center min-w-[46px] text-slate-800 ${
                          isGroupBoundary ? 'border-r-2 border-r-red-600' : ''
                        }`}
                      >
                        SEL
                      </th>
                    </React.Fragment>
                  );
                })}
              </tr>
            </thead>

            <tbody>
              {isEmergency && (
                <tr className="bg-white border-b-2 border-b-slate-500">
                  <td className="sticky left-0 z-20 bg-white border border-slate-300 px-1.5 py-1.5" />
                  <td className="sticky left-[44px] z-20 bg-white border border-slate-300 border-r-2 border-r-red-600 px-2.5 py-1.5 text-center font-extrabold tracking-wide text-slate-950 uppercase">
                    PEKERJAAN EMERGENCY UP3 AMBON
                  </td>
                  {visibleMaterials.map((mat, idx) => {
                    const nextMat = visibleMaterials[idx + 1];
                    const isGroupBoundary = nextMat && nextMat.group !== mat.group;
                    return (
                      <td
                        key={`emg-banner-${mat.key}`}
                        colSpan={3}
                        className={`bg-white border border-slate-300 ${
                          isGroupBoundary ? 'border-r-2 border-r-red-600' : ''
                        }`}
                      />
                    );
                  })}
                  <td className="bg-slate-50 border border-slate-300 px-1.5 py-1.5" />
                </tr>
              )}

              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={3 + visibleMaterials.length * 3}
                    className="py-12 text-center text-slate-500 font-semibold border border-slate-300"
                  >
                    Tidak ada baris {isEmergency ? 'Pekerjaan Emergency' : 'DATA SPBJ'} yang cocok dengan pencarian atau filter.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const spbjBgClass =
                    row.rowHighlight === 'yellow'
                      ? 'bg-[#ffff00] text-slate-950'
                      : row.rowHighlight === 'green'
                      ? 'bg-[#00b050] text-white'
                      : 'bg-white text-slate-950';

                  const showSpbjSubline =
                    Boolean(row.spbjNumber) &&
                    !(isEmergency && row.spbjNumber.trim().toUpperCase() === 'PEKERJAAN EMERGENCY UP3 AMBON');

                  return (
                    <tr key={row.id} className="group hover:brightness-[0.985]">
                      {/* NO (Sticky Left) */}
                      <td
                        className={`sticky left-0 z-20 border border-slate-300 px-1.5 py-1.5 text-center font-bold align-middle ${spbjBgClass}`}
                      >
                        {row.rowNumber}
                      </td>

                      {/* DATA SPBJ (Sticky Left + Red Right Border) */}
                      <td
                        className={`sticky left-[44px] z-20 border border-slate-300 border-r-2 border-r-red-600 px-2.5 py-1.5 align-middle w-[330px] max-w-[330px] ${spbjBgClass}`}
                      >
                        <div className="space-y-0.5 leading-snug">
                          <div className="font-semibold text-[11px] break-words">
                            {row.jobTitle}
                            {row.mandorName ? (
                              <span className="font-extrabold"> ({row.mandorName})</span>
                            ) : null}
                          </div>
                          {showSpbjSubline && (
                            <div className="font-bold text-[10.5px] tracking-tight">
                              {row.spbjNumber}
                            </div>
                          )}
                          {row.periodText && (
                            <div className="font-semibold text-[10px] opacity-90">
                              {row.periodText}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Material Cells (KON | REA | SEL) */}
                      {visibleMaterials.map((mat, idx) => {
                        const nextMat = visibleMaterials[idx + 1];
                        const isGroupBoundary = nextMat && nextMat.group !== mat.group;

                        const cell = row.values?.[mat.key];
                        const kon = Number(cell?.kon) || 0;
                        const rea = Number(cell?.rea) || 0;
                        const sel = Math.round((rea - kon) * 1000) / 1000;
                        const hasAny = kon !== 0 || rea !== 0;

                        const isEditingKon =
                          editingCell?.rowId === row.id &&
                          editingCell?.matKey === mat.key &&
                          editingCell?.field === 'kon';

                        const isEditingRea =
                          editingCell?.rowId === row.id &&
                          editingCell?.matKey === mat.key &&
                          editingCell?.field === 'rea';

                        const reaBgClass =
                          cell?.highlight === 'yellow'
                            ? 'bg-[#ffff00] text-slate-950'
                            : cell?.highlight === 'green'
                            ? 'bg-[#00b050] text-white'
                            : 'bg-[#e2efda] text-slate-950';

                        return (
                          <React.Fragment key={`${row.id}-${mat.key}`}>
                            {/* KON */}
                            <td
                              onClick={() =>
                                setEditingCell({
                                  rowId: row.id,
                                  matKey: mat.key,
                                  field: 'kon',
                                  draft: kon === 0 ? '' : String(kon),
                                })
                              }
                              className="bg-white border border-slate-300 px-1.5 py-1 text-right tabular-nums font-bold cursor-pointer hover:ring-1 hover:ring-inset hover:ring-sky-500 min-w-[44px]"
                              title={`Klik untuk edit KON (${mat.label})`}
                            >
                              {isEditingKon ? (
                                <input
                                  type="text"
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
                                  className="w-12 px-1 py-0.5 text-right text-[11px] font-bold bg-sky-50 border border-sky-500 rounded outline-none"
                                />
                              ) : kon === 0 ? (
                                ''
                              ) : (
                                formatNum(kon)
                              )}
                            </td>

                            {/* REA */}
                            <td
                              onClick={() =>
                                setEditingCell({
                                  rowId: row.id,
                                  matKey: mat.key,
                                  field: 'rea',
                                  draft: rea === 0 ? '' : String(rea),
                                })
                              }
                              onContextMenu={(e) => {
                                e.preventDefault();
                                setCellNoteModal({
                                  rowId: row.id,
                                  matKey: mat.key,
                                  matLabel: mat.label,
                                  jobTitle: row.jobTitle,
                                  highlight: cell?.highlight || 'none',
                                  note: cell?.note || '',
                                });
                              }}
                              className={`relative border border-slate-300 px-1.5 py-1 text-right tabular-nums font-bold cursor-pointer hover:ring-1 hover:ring-inset hover:ring-emerald-600 min-w-[44px] ${reaBgClass}`}
                              title={
                                cell?.note
                                  ? `${cell.note} (Klik kanan untuk ubah tanda/catatan)`
                                  : `Klik untuk edit REA · Klik kanan untuk beri warna/catatan (${mat.label})`
                              }
                            >
                              {/* Red comment triangle in top-right if cell has note/highlight */}
                              {(cell?.note || cell?.highlight) && (
                                <span
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setCellNoteModal({
                                      rowId: row.id,
                                      matKey: mat.key,
                                      matLabel: mat.label,
                                      jobTitle: row.jobTitle,
                                      highlight: cell?.highlight || 'none',
                                      note: cell?.note || '',
                                    });
                                  }}
                                  className="absolute top-0 right-0 w-0 h-0 border-t-[6px] border-t-red-600 border-l-[6px] border-l-transparent cursor-pointer"
                                  title={cell?.note || 'Tandai / Catatan sel'}
                                />
                              )}

                              {isEditingRea ? (
                                <input
                                  type="text"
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
                                  className="w-12 px-1 py-0.5 text-right text-[11px] font-bold bg-white text-slate-900 border border-emerald-600 rounded outline-none"
                                />
                              ) : rea === 0 ? (
                                ''
                              ) : (
                                formatNum(rea)
                              )}
                            </td>

                            {/* SEL (Auto = REA - KON) */}
                            <td
                              className={`bg-[#f8cbad] border border-slate-300 px-1.5 py-1 text-right tabular-nums font-bold min-w-[46px] ${
                                isGroupBoundary ? 'border-r-2 border-r-red-600' : ''
                              }`}
                              title={`${mat.label} · SEL = REA (${formatNum(rea)}) - KON (${formatNum(kon)})`}
                            >
                              {!hasAny ? (
                                ''
                              ) : sel === 0 ? (
                                <span className="inline-block w-full text-center text-slate-700">-</span>
                              ) : sel < 0 ? (
                                <span className="inline-flex items-center justify-between w-full gap-1 text-slate-950">
                                  <span>-</span>
                                  <span>{formatNum(Math.abs(sel))}</span>
                                </span>
                              ) : (
                                <span className="text-slate-950">{formatNum(sel)}</span>
                              )}
                            </td>
                          </React.Fragment>
                        );
                      })}

                      {/* Row Actions */}
                      <td className="bg-slate-50 border border-slate-300 px-1.5 py-1 text-center align-middle">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleCycleRowHighlight(row)}
                            className={`p-1 rounded border cursor-pointer transition-colors ${
                              row.rowHighlight === 'yellow'
                                ? 'bg-[#ffff00] border-amber-500 text-slate-900'
                                : row.rowHighlight === 'green'
                                ? 'bg-[#00b050] border-emerald-700 text-white'
                                : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'
                            }`}
                            title="Ganti warna status baris (Putih → Kuning → Hijau)"
                          >
                            <Highlighter className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditRowModal(row)}
                            className="p-1 rounded bg-white border border-slate-300 text-sky-700 hover:bg-sky-50 cursor-pointer"
                            title="Edit info SPBJ & baris"
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteRow(row)}
                            className="p-1 rounded bg-white border border-slate-300 text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="Hapus baris SPBJ"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>

            {/* TOTAL Summary Footer */}
            <tfoot className="sticky bottom-0 z-30">
              <tr className="bg-slate-100 font-extrabold text-slate-950 border-t-2 border-t-slate-500">
                <td className="sticky left-0 z-40 bg-slate-100 border border-slate-400 px-1.5 py-2 text-center" />
                <td className="sticky left-[44px] z-40 bg-slate-100 border border-slate-400 border-r-2 border-r-red-600 px-3 py-2 text-center uppercase tracking-wider text-xs">
                  TOTAL
                </td>
                {visibleMaterials.map((mat, idx) => {
                  const nextMat = visibleMaterials[idx + 1];
                  const isGroupBoundary = nextMat && nextMat.group !== mat.group;
                  const t = totalsByMaterial[mat.key] || { kon: 0, rea: 0, sel: 0 };

                  return (
                    <React.Fragment key={`total-${mat.key}`}>
                      <td className="bg-white border border-slate-400 px-1.5 py-2 text-right tabular-nums">
                        {t.kon === 0 ? '-' : formatNum(t.kon)}
                      </td>
                      <td className="bg-[#e2efda] border border-slate-400 px-1.5 py-2 text-right tabular-nums">
                        {t.rea === 0 ? '-' : formatNum(t.rea)}
                      </td>
                      <td
                        className={`bg-[#f8cbad] border border-slate-400 px-1.5 py-2 text-right tabular-nums ${
                          isGroupBoundary ? 'border-r-2 border-r-red-600' : ''
                        }`}
                      >
                        {t.sel === 0 ? (
                          <span className="inline-block w-full text-center">-</span>
                        ) : t.sel < 0 ? (
                          <span className="inline-flex items-center justify-between w-full gap-1">
                            <span>-</span>
                            <span>{formatNum(Math.abs(t.sel))}</span>
                          </span>
                        ) : (
                          formatNum(t.sel)
                        )}
                      </td>
                    </React.Fragment>
                  );
                })}
                <td className="bg-slate-100 border border-slate-400 px-2 py-2 text-center text-[10px] text-slate-500">
                  {filteredRows.length} {isEmergency ? 'Pekerjaan' : 'SPBJ'}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* NOTED Legend Footer (Exact Match to Screenshot) */}
        <div className="bg-slate-50 dark:bg-slate-800/70 border-t border-slate-300 dark:border-slate-700 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <span className="font-extrabold text-slate-900 dark:text-white tracking-wide">
              NOTED :
            </span>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Tanda</span>
              <span className="w-10 h-4 bg-[#ffff00] border border-slate-500 inline-block shrink-0" />
              <span className="font-bold text-slate-900 dark:text-white">
                Pengalihan ke halong atas
              </span>
            </div>

            <span className="hidden sm:inline text-slate-400">|</span>

            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Tanda</span>
              <span className="w-10 h-4 bg-[#00b050] border border-slate-500 inline-block shrink-0" />
              <span className="font-bold text-slate-900 dark:text-white">
                Sebagian sudah di ambil tapi masih belum mendapatkan izin lahan
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <MessageSquare className="w-3.5 h-3.5 text-red-500 shrink-0" />
            <span>Klik kanan sel REA untuk memberi tanda warna &amp; catatan.</span>
          </div>
        </div>
      </div>

      {/* Add / Edit Row Modal */}
      {rowModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveRowModal}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                {rowModal.isNew ? 'Tambah Baris SPBJ ke Data Hit' : 'Edit Data Baris SPBJ'}
              </h3>
              <button
                type="button"
                onClick={() => setRowModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Quick Pick From SPBJ Contracts */}
            {spbjList.length > 0 && (
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Ambil Otomatis dari Daftar Pekerjaan (Opsional)
                </label>
                <select
                  value={rowModal.row.spbjId || ''}
                  onChange={(e) => {
                    const picked = spbjList.find((s) => s.id === e.target.value);
                    if (!picked) {
                      setRowModal({
                        ...rowModal,
                        row: { ...rowModal.row, spbjId: '' },
                      });
                      return;
                    }
                    setRowModal({
                      ...rowModal,
                      row: {
                        ...rowModal.row,
                        spbjId: picked.id,
                        spbjNumber: picked.spbjNumber,
                        jobTitle: picked.projectName,
                        periodText: [picked.startDate, picked.contractEndDate].filter(Boolean).join(' - '),
                      },
                    });
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                >
                  <option value="">-- Pilih Kontrak SPBJ --</option>
                  {spbjList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.spbjNumber} — {s.projectName}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  No Urut
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={rowModal.row.rowNumber}
                  onChange={(e) =>
                    setRowModal({
                      ...rowModal,
                      row: { ...rowModal.row, rowNumber: Number(e.target.value) || 1 },
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Nomor SPBJ
                </label>
                <input
                  type="text"
                  value={rowModal.row.spbjNumber}
                  onChange={(e) =>
                    setRowModal({
                      ...rowModal,
                      row: { ...rowModal.row, spbjNumber: e.target.value },
                    })
                  }
                  placeholder="Contoh: 0024.SPBJ/DIS.01.01/F17010000/2026"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Uraian Pekerjaan / Lokasi
              </label>
              <textarea
                rows={2}
                required
                value={rowModal.row.jobTitle}
                onChange={(e) =>
                  setRowModal({
                    ...rowModal,
                    row: { ...rowModal.row, jobTitle: e.target.value },
                  })
                }
                placeholder="Perluasan SUTM, SUTR, dan Pemasangan Gardu untuk Pelanggan..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Mandor Pelaksana
                </label>
                <input
                  type="text"
                  list="data-hit-mandor-list"
                  value={rowModal.row.mandorName || ''}
                  onChange={(e) =>
                    setRowModal({
                      ...rowModal,
                      row: { ...rowModal.row, mandorName: e.target.value },
                    })
                  }
                  placeholder="Contoh: Mandor Defi"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
                <datalist id="data-hit-mandor-list">
                  {mandors.map((m) => (
                    <option key={m.id} value={m.name} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Periode Kontrak
                </label>
                <input
                  type="text"
                  value={rowModal.row.periodText || ''}
                  onChange={(e) =>
                    setRowModal({
                      ...rowModal,
                      row: { ...rowModal.row, periodText: e.target.value },
                    })
                  }
                  placeholder="16/04/2026 - 12/11/2026"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Tanda Warna Baris (Sesuai NOTED)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  { id: 'none' as const, label: 'Putih (Normal)', swatch: 'bg-white border-slate-300' },
                  {
                    id: 'yellow' as const,
                    label: 'Kuning (Pengalihan Halong Atas)',
                    swatch: 'bg-[#ffff00] border-amber-500',
                  },
                  {
                    id: 'green' as const,
                    label: 'Hijau (Belum Izin Lahan)',
                    swatch: 'bg-[#00b050] border-emerald-700',
                  },
                ].map((opt) => {
                  const selected = rowModal.row.rowHighlight === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setRowModal({
                          ...rowModal,
                          row: { ...rowModal.row, rowHighlight: opt.id },
                        })
                      }
                      className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-left text-[11px] font-bold cursor-pointer transition-all ${
                        selected
                          ? 'ring-2 ring-sky-500 border-sky-500 bg-sky-50 dark:bg-sky-900/30 text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <span className={`w-4 h-4 rounded border shrink-0 ${opt.swatch}`} />
                      <span className="leading-tight">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setRowModal(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="app-accent-btn px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
              >
                Simpan Baris
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Cell Highlight & Note Modal (Triggered on Right-Click REA or Note Indicator) */}
      {cellNoteModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Tanda &amp; Catatan Sel REA — {cellNoteModal.matLabel}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                  {cellNoteModal.jobTitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCellNoteModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Warna Highlight Sel
              </label>
              <div className="flex items-center gap-2">
                {[
                  { id: 'none' as const, label: 'Default', cls: 'bg-[#e2efda] border-slate-300' },
                  { id: 'yellow' as const, label: 'Kuning', cls: 'bg-[#ffff00] border-amber-500' },
                  { id: 'green' as const, label: 'Hijau', cls: 'bg-[#00b050] border-emerald-700' },
                ].map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCellNoteModal({ ...cellNoteModal, highlight: c.id })}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                      cellNoteModal.highlight === c.id
                        ? 'ring-2 ring-sky-500 border-sky-500'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <span className={`w-4 h-4 rounded border ${c.cls}`} />
                    <span className="text-slate-800 dark:text-slate-200">{c.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Catatan Sel (Komentar)
              </label>
              <textarea
                rows={3}
                value={cellNoteModal.note}
                onChange={(e) => setCellNoteModal({ ...cellNoteModal, note: e.target.value })}
                placeholder="Tulis keterangan selisih atau izin lahan..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={() =>
                  setCellNoteModal({ ...cellNoteModal, highlight: 'none', note: '' })
                }
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCellNoteModal(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleSaveCellNote}
                  className="app-accent-btn px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Simpan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Modal */}
      {confirmDeleteRow && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-md p-5 space-y-4">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              Hapus Baris Data Hit?
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Baris #{confirmDeleteRow.rowNumber} ({confirmDeleteRow.spbjNumber || confirmDeleteRow.jobTitle}) akan dihapus permanen dari daftar Data Hit.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteRow(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteRow(confirmDeleteRow.id);
                  setConfirmDeleteRow(null);
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
