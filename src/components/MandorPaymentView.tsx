import React, { useEffect, useMemo, useRef, useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Plus,
  Trash2,
  Download,
  FileSpreadsheet,
  Printer,
  Copy,
  CheckCircle2,
  ArrowUp,
  ArrowDown,
  Import,
  Wallet,
  X,
  Save,
  Share2,
  Eye,
  PencilLine,
  FolderPlus,
} from 'lucide-react';
import {
  BoqItem,
  Mandor,
  MandorPaymentItem,
  MandorPaymentSection,
  MandorPaymentSheet,
  SpbjContract,
  UserAccount,
  WageAdvance,
} from '../types';
import {
  exportPdfCrossPlatform,
  PdfExportResult,
  sharePdfFile,
  triggerAnchorDownload,
} from '../utils/pdfDownload';

interface MandorPaymentViewProps {
  payments: MandorPaymentSheet[];
  mandors: Mandor[];
  spbjList: SpbjContract[];
  boqItems: BoqItem[];
  wageAdvances: WageAdvance[];
  currentUser?: UserAccount | null;
  onUpsertPayment: (sheet: MandorPaymentSheet) => void;
  onDeletePayment: (id: string) => void;
}

const UNIT_SUGGESTIONS = ['bh', 'set', 'mtr', 'btg', 'unit', 'kms', 'ttk', 'ls', 'lot'];

const STATUS_OPTIONS: MandorPaymentSheet['paymentStatus'][] = [
  'Draft',
  'Disepakati',
  'Panjar Dibayar',
  'Lunas',
];

function formatNumberId(val: number): string {
  const rounded = Math.round(Number(val) || 0);
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 0,
  }).format(rounded);
}

function formatVolumeId(val: number): string {
  const num = Number(val) || 0;
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 3,
  }).format(num);
}

function terbilangSegment(n: number): string {
  const units = [
    '',
    'Satu',
    'Dua',
    'Tiga',
    'Empat',
    'Lima',
    'Enam',
    'Tujuh',
    'Delapan',
    'Sembilan',
    'Sepuluh',
    'Sebelas',
  ];
  if (n < 12) return units[n];
  if (n < 20) return `${terbilangSegment(n - 10)} Belas`;
  if (n < 100) {
    const tens = Math.floor(n / 10);
    const rem = n % 10;
    return `${units[tens]} Puluh${rem ? ` ${terbilangSegment(rem)}` : ''}`;
  }
  if (n < 200) {
    const rem = n - 100;
    return `Seratus${rem ? ` ${terbilangSegment(rem)}` : ''}`;
  }
  if (n < 1000) {
    const hundreds = Math.floor(n / 100);
    const rem = n % 100;
    return `${units[hundreds]} Ratus${rem ? ` ${terbilangSegment(rem)}` : ''}`;
  }
  if (n < 2000) {
    const rem = n - 1000;
    return `Seribu${rem ? ` ${terbilangSegment(rem)}` : ''}`;
  }
  if (n < 1_000_000) {
    const thousands = Math.floor(n / 1000);
    const rem = n % 1000;
    return `${terbilangSegment(thousands)} Ribu${rem ? ` ${terbilangSegment(rem)}` : ''}`;
  }
  if (n < 1_000_000_000) {
    const millions = Math.floor(n / 1_000_000);
    const rem = n % 1_000_000;
    return `${terbilangSegment(millions)} Juta${rem ? ` ${terbilangSegment(rem)}` : ''}`;
  }
  if (n < 1_000_000_000_000) {
    const billions = Math.floor(n / 1_000_000_000);
    const rem = n % 1_000_000_000;
    return `${terbilangSegment(billions)} Miliar${rem ? ` ${terbilangSegment(rem)}` : ''}`;
  }
  const trillions = Math.floor(n / 1_000_000_000_000);
  const rem = n % 1_000_000_000_000;
  return `${terbilangSegment(trillions)} Triliun${rem ? ` ${terbilangSegment(rem)}` : ''}`;
}

function terbilangRupiah(amount: number): string {
  const rounded = Math.round(amount);
  if (rounded === 0) return 'Nol Rupiah';
  const prefix = rounded < 0 ? 'Minus ' : '';
  const words = terbilangSegment(Math.abs(rounded)).replace(/\s+/g, ' ').trim();
  return `${prefix}${words} Rupiah`;
}

function getItemTotal(item: MandorPaymentItem): number {
  if (item.customTotalPrice !== undefined && item.customTotalPrice !== null) {
    return Math.round(Number(item.customTotalPrice) || 0);
  }
  return Math.round((Number(item.volume) || 0) * (Number(item.unitPrice) || 0));
}

function computeSheetTotals(sheet: MandorPaymentSheet) {
  let subtotal = 0;
  let itemCount = 0;
  for (const sec of sheet.sections) {
    for (const item of sec.items) {
      subtotal += getItemTotal(item);
      itemCount += 1;
    }
  }
  const panjar = Math.max(0, Math.round(Number(sheet.panjarAmount) || 0));
  const netTotal = subtotal - panjar;
  return { subtotal, panjar, netTotal, itemCount };
}

export const MandorPaymentView: React.FC<MandorPaymentViewProps> = ({
  payments,
  mandors,
  spbjList,
  boqItems,
  wageAdvances,
  currentUser,
  onUpsertPayment,
  onDeletePayment,
}) => {
  const [selectedId, setSelectedId] = useState<string>(payments[0]?.id || '');
  const [viewMode, setViewMode] = useState<'edit' | 'paper'>('edit');
  const [draftSheet, setDraftSheet] = useState<MandorPaymentSheet | null>(
    payments[0] || null
  );
  const [saveState, setSaveState] = useState<'idle' | 'dirty' | 'saved'>('idle');
  const [noticeText, setNoticeText] = useState<string | null>(null);

  // Modals
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [newJobDesc, setNewJobDesc] = useState('');
  const [newMandorId, setNewMandorId] = useState('');
  const [newMandorName, setNewMandorName] = useState('');
  const [newSpbjId, setNewSpbjId] = useState('');
  const [newTemplateType, setNewTemplateType] = useState<'standard' | 'keypoint' | 'blank'>(
    'standard'
  );

  const [isBoqImportOpen, setIsBoqImportOpen] = useState(false);
  const [boqTargetSectionId, setBoqTargetSectionId] = useState('');
  const [boqFilterSpbjId, setBoqFilterSpbjId] = useState('ALL');
  const [selectedBoqIds, setSelectedBoqIds] = useState<string[]>([]);

  const [isAddSectionOpen, setIsAddSectionOpen] = useState(false);
  const [newSectionTitle, setNewSectionTitle] = useState('');

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // PDF states
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [readyPdf, setReadyPdf] = useState<PdfExportResult | null>(null);
  const [showPdfOptionsModal, setShowPdfOptionsModal] = useState(false);

  const saveTimerRef = useRef<number | null>(null);
  const lastSavedSnapshotRef = useRef<string>('');

  // Keep selectedId valid when payments list changes
  useEffect(() => {
    if (payments.length === 0) {
      setSelectedId('');
      setDraftSheet(null);
      return;
    }
    const found = payments.find((p) => p.id === selectedId);
    if (!found) {
      setSelectedId(payments[0].id);
      setDraftSheet(payments[0]);
      lastSavedSnapshotRef.current = JSON.stringify(payments[0]);
      setSaveState('idle');
    } else if (saveState === 'idle') {
      // Sync remote updates when user isn't mid-edit
      const remoteJson = JSON.stringify(found);
      if (remoteJson !== lastSavedSnapshotRef.current) {
        setDraftSheet(found);
        lastSavedSnapshotRef.current = remoteJson;
      }
    }
  }, [payments, selectedId, saveState]);

  const showToast = (msg: string) => {
    setNoticeText(msg);
    window.setTimeout(() => {
      setNoticeText((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const commitSave = (sheetToSave: MandorPaymentSheet) => {
    const stamped: MandorPaymentSheet = {
      ...sheetToSave,
      updatedAt: new Date().toISOString().split('T')[0],
      createdBy: sheetToSave.createdBy || currentUser?.name || 'Admin',
    };
    const nextJson = JSON.stringify(stamped);
    if (nextJson === lastSavedSnapshotRef.current) {
      setSaveState('saved');
      return;
    }
    lastSavedSnapshotRef.current = nextJson;
    onUpsertPayment(stamped);
    setSaveState('saved');
  };

  const scheduleUpdate = (updater: (prev: MandorPaymentSheet) => MandorPaymentSheet, immediate = false) => {
    setDraftSheet((prev) => {
      if (!prev) return prev;
      const updated = updater(prev);
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (immediate) {
        commitSave(updated);
      } else {
        setSaveState('dirty');
        saveTimerRef.current = window.setTimeout(() => {
          commitSave(updated);
        }, 900);
      }
      return updated;
    });
  };

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  const handleSelectSheet = (id: string) => {
    if (draftSheet && saveState === 'dirty') {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      commitSave(draftSheet);
    }
    const target = payments.find((p) => p.id === id);
    if (target) {
      setSelectedId(id);
      setDraftSheet(target);
      lastSavedSnapshotRef.current = JSON.stringify(target);
      setSaveState('idle');
    }
  };

  const totals = useMemo(() => {
    if (!draftSheet) return { subtotal: 0, panjar: 0, netTotal: 0, itemCount: 0 };
    return computeSheetTotals(draftSheet);
  }, [draftSheet]);

  // Matching Panjar records from wageAdvances for quick sync
  const matchingWageAdvancesTotal = useMemo(() => {
    if (!draftSheet) return 0;
    const mandorLower = (draftSheet.mandorName || '').trim().toLowerCase();
    const spbjId = draftSheet.spbjId;
    return wageAdvances
      .filter((adv) => {
        const matchMandor =
          mandorLower && adv.mandorName.trim().toLowerCase() === mandorLower;
        const matchSpbj = spbjId && adv.spbjId === spbjId;
        return matchMandor || matchSpbj;
      })
      .reduce((sum, adv) => sum + (Number(adv.amount) || 0), 0);
  }, [draftSheet, wageAdvances]);

  // Create new sheet
  const handleCreateSheet = (e: React.FormEvent) => {
    e.preventDefault();
    const selectedMandor = mandors.find((m) => m.id === newMandorId);
    const selectedSpbj = spbjList.find((s) => s.id === newSpbjId);
    const today = new Date().toISOString().split('T')[0];

    const resolvedJobDesc =
      newJobDesc.trim() ||
      (selectedSpbj
        ? `Pekerjaan ${selectedSpbj.projectName}, Lokasi: ${selectedSpbj.up3Name}.`
        : 'Pekerjaan Borongan Jaringan Distribusi');

    let sections: MandorPaymentSection[] = [];
    if (newTemplateType === 'keypoint') {
      sections = [
        {
          id: `SEC-PASANG-${Date.now()}`,
          title: 'PEMASANGAN',
          items: [
            { id: `MPI-${Date.now()}-1`, description: 'Pemasangan isolator tumpu', volume: 1, unit: 'bh', unitPrice: 21905 },
            { id: `MPI-${Date.now()}-2`, description: 'Pemasangan isolator tarik', volume: 6, unit: 'set', unitPrice: 50550 },
            { id: `MPI-${Date.now()}-3`, description: 'Pemasangan Konstruksi TM-5', volume: 1, unit: 'set', unitPrice: 391065 },
            { id: `MPI-${Date.now()}-4`, description: 'Pemasangan A3C-S 70 mm2', volume: 15, unit: 'mtr', unitPrice: 2554 },
            { id: `MPI-${Date.now()}-5`, description: 'Pemasangan PMCB', volume: 1, unit: 'set', unitPrice: 1678050 },
          ],
        },
        {
          id: `SEC-BONGKAR-${Date.now() + 1}`,
          title: 'PEMBONGKARAN',
          items: [
            { id: `MPB-${Date.now()}-1`, description: 'Pembongkaran isolator tumpu', volume: 1, unit: 'bh', unitPrice: 10550 },
            { id: `MPB-${Date.now()}-2`, description: 'Pembongkaran isolator tarik', volume: 6, unit: 'set', unitPrice: 22920 },
            { id: `MPB-${Date.now()}-3`, description: 'Pembongkaran Konstruksi TM-5', volume: 1, unit: 'set', unitPrice: 191475 },
          ],
        },
      ];
    } else if (newTemplateType === 'standard') {
      sections = [
        {
          id: `SEC-PASANG-${Date.now()}`,
          title: 'PEMASANGAN',
          items: [
            {
              id: `MPI-${Date.now()}-1`,
              description: 'Pekerjaan Pemasangan Material Utama',
              volume: 1,
              unit: 'set',
              unitPrice: 0,
            },
          ],
        },
        {
          id: `SEC-BONGKAR-${Date.now() + 1}`,
          title: 'PEMBONGKARAN',
          items: [],
        },
      ];
    } else {
      sections = [
        {
          id: `SEC-UMUM-${Date.now()}`,
          title: 'PEMASANGAN',
          items: [],
        },
      ];
    }

    const newSheet: MandorPaymentSheet = {
      id: `MPAY-${Date.now()}`,
      headerTitle: 'HARGA SATUAN',
      clauseText: '1. Harga BORONGAN yang disepakati kedua belah pihak untuk :',
      jobDescription: resolvedJobDesc,
      mandorId: selectedMandor?.id,
      mandorName: newMandorName.trim() || selectedMandor?.name || 'Mandor Lapangan',
      mandorPhone: selectedMandor?.phone || '',
      spbjId: selectedSpbj?.id,
      spbjNumber: selectedSpbj?.spbjNumber || '',
      paymentStatus: 'Draft',
      panjarAmount: 0,
      paymentDate: today,
      sections,
      updatedAt: today,
      createdBy: currentUser?.name || 'Admin',
    };

    onUpsertPayment(newSheet);
    setSelectedId(newSheet.id);
    setDraftSheet(newSheet);
    lastSavedSnapshotRef.current = JSON.stringify(newSheet);
    setSaveState('idle');
    setIsNewModalOpen(false);
    setNewJobDesc('');
    setNewMandorId('');
    setNewMandorName('');
    setNewSpbjId('');
    showToast('Lembar pembayaran mandor baru berhasil dibuat');
  };

  const handleDuplicateSheet = () => {
    if (!draftSheet) return;
    const today = new Date().toISOString().split('T')[0];
    const cloned: MandorPaymentSheet = {
      ...draftSheet,
      id: `MPAY-${Date.now()}`,
      jobDescription: `${draftSheet.jobDescription} (Salinan)`,
      paymentStatus: 'Draft',
      updatedAt: today,
      sections: draftSheet.sections.map((sec, sIdx) => ({
        ...sec,
        id: `SEC-${Date.now()}-${sIdx}`,
        items: sec.items.map((item, iIdx) => ({
          ...item,
          id: `MPI-${Date.now()}-${sIdx}-${iIdx}`,
        })),
      })),
    };
    onUpsertPayment(cloned);
    setSelectedId(cloned.id);
    setDraftSheet(cloned);
    lastSavedSnapshotRef.current = JSON.stringify(cloned);
    setSaveState('idle');
    showToast('Lembar borongan berhasil diduplikat');
  };

  // Section & Item Mutations
  const handleAddSection = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newSectionTitle.trim().toUpperCase();
    if (!title || !draftSheet) return;
    scheduleUpdate(
      (prev) => ({
        ...prev,
        sections: [
          ...prev.sections,
          {
            id: `SEC-${Date.now()}`,
            title,
            items: [],
          },
        ],
      }),
      true
    );
    setNewSectionTitle('');
    setIsAddSectionOpen(false);
  };

  const handleRenameSection = (sectionId: string, title: string) => {
    scheduleUpdate((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.id === sectionId ? { ...s, title } : s)),
    }));
  };

  const handleDeleteSection = (sectionId: string) => {
    scheduleUpdate(
      (prev) => ({
        ...prev,
        sections: prev.sections.filter((s) => s.id !== sectionId),
      }),
      true
    );
  };

  const handleAddItem = (sectionId: string) => {
    const newItem: MandorPaymentItem = {
      id: `MPI-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      description: '',
      volume: 1,
      unit: 'bh',
      unitPrice: 0,
    };
    scheduleUpdate(
      (prev) => ({
        ...prev,
        sections: prev.sections.map((s) =>
          s.id === sectionId ? { ...s, items: [...s.items, newItem] } : s
        ),
      }),
      true
    );
  };

  const handleUpdateItemField = (
    sectionId: string,
    itemId: string,
    patch: Partial<MandorPaymentItem>
  ) => {
    scheduleUpdate((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === sectionId
          ? {
              ...s,
              items: s.items.map((item) => {
                if (item.id !== itemId) return item;
                const next = { ...item, ...patch };
                // Clear customTotalPrice if user edits volume or unitPrice so math stays live
                if ('volume' in patch || 'unitPrice' in patch) {
                  delete next.customTotalPrice;
                }
                return next;
              }),
            }
          : s
      ),
    }));
  };

  const handleDeleteItem = (sectionId: string, itemId: string) => {
    scheduleUpdate(
      (prev) => ({
        ...prev,
        sections: prev.sections.map((s) =>
          s.id === sectionId
            ? { ...s, items: s.items.filter((item) => item.id !== itemId) }
            : s
        ),
      }),
      true
    );
  };

  const handleMoveItem = (sectionId: string, itemIndex: number, dir: -1 | 1) => {
    scheduleUpdate(
      (prev) => ({
        ...prev,
        sections: prev.sections.map((s) => {
          if (s.id !== sectionId) return s;
          const targetIdx = itemIndex + dir;
          if (targetIdx < 0 || targetIdx >= s.items.length) return s;
          const nextItems = [...s.items];
          const [moved] = nextItems.splice(itemIndex, 1);
          nextItems.splice(targetIdx, 0, moved);
          return { ...s, items: nextItems };
        }),
      }),
      true
    );
  };

  // Import items from BOQ
  const filteredBoq = useMemo(() => {
    return boqItems.filter(
      (b) => boqFilterSpbjId === 'ALL' || b.spbjId === boqFilterSpbjId
    );
  }, [boqItems, boqFilterSpbjId]);

  const handleImportBoqItems = () => {
    if (!draftSheet || selectedBoqIds.length === 0) return;
    const targetSecId = boqTargetSectionId || draftSheet.sections[0]?.id;
    if (!targetSecId) return;

    const imported: MandorPaymentItem[] = boqItems
      .filter((b) => selectedBoqIds.includes(b.id))
      .map((b, idx) => ({
        id: `MPI-BOQ-${Date.now()}-${idx}`,
        description: b.materialOrWork,
        volume: Number(b.contractVolume) || 1,
        unit: b.unit || 'set',
        unitPrice: Number(b.unitPrice) || 0,
      }));

    scheduleUpdate(
      (prev) => ({
        ...prev,
        sections: prev.sections.map((s) =>
          s.id === targetSecId ? { ...s, items: [...s.items, ...imported] } : s
        ),
      }),
      true
    );
    setSelectedBoqIds([]);
    setIsBoqImportOpen(false);
    showToast(`${imported.length} item berhasil diimpor dari BOQ`);
  };

  // Export CSV
  const handleExportCsv = () => {
    if (!draftSheet) return;
    const rows: string[][] = [
      [draftSheet.headerTitle || 'HARGA SATUAN'],
      [draftSheet.clauseText],
      [`${draftSheet.jobDescription} yakni sebesar :`],
      ['No', 'Bagian / Uraian Pekerjaan', 'Volume', 'Satuan', 'X', 'Harga Satuan (Rp)', 'Jumlah Harga (Rp)'],
    ];

    draftSheet.sections.forEach((sec) => {
      rows.push(['', sec.title.toUpperCase(), '', '', '', '', '']);
      sec.items.forEach((item, idx) => {
        rows.push([
          String(idx + 1),
          item.description,
          String(item.volume),
          item.unit,
          'X',
          String(Math.round(item.unitPrice)),
          String(getItemTotal(item)),
        ]);
      });
    });

    rows.push(['', 'JUMLAH', '', '', '', '', String(totals.subtotal)]);
    rows.push(['', 'PANJAR', '', '', '', '', String(totals.panjar)]);
    rows.push(['', 'TOTAL', '', '', '', '', String(totals.netTotal)]);
    rows.push(['', terbilangRupiah(totals.netTotal), '', '', '', '', '']);

    const csvContent = rows
      .map((r) => r.map((cell) => `"${String(cell || '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const safeName = (draftSheet.mandorName || 'Mandor').replace(/[^a-zA-Z0-9_-]/g, '_');
    triggerAnchorDownload(url, `Pembayaran_Mandor_${safeName}.csv`);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Export PDF matching the screenshot layout faithfully
  const handleExportPdf = async () => {
    if (!draftSheet) return;
    setIsExportingPdf(true);
    try {
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });
      const pageWidth = doc.internal.pageSize.getWidth();
      const margin = 12;
      const contentWidth = pageWidth - margin * 2;

      // Top Orange Header Bar: HARGA SATUAN
      doc.setFillColor(235, 125, 49);
      doc.setDrawColor(15, 23, 42);
      doc.setLineWidth(0.35);
      doc.rect(margin, 12, contentWidth, 10, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(15, 23, 42);
      doc.text((draftSheet.headerTitle || 'HARGA SATUAN').toUpperCase(), pageWidth / 2, 18.6, {
        align: 'center',
      });

      // Agreement Clause
      let cursorY = 28;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.text(
        draftSheet.clauseText || '1. Harga BORONGAN yang disepakati kedua belah pihak untuk :',
        margin,
        cursorY
      );
      cursorY += 5.5;

      const jobLine = `${draftSheet.jobDescription} yakni sebesar :`;
      doc.setFont('helvetica', 'bold');
      const wrappedJob = doc.splitTextToSize(jobLine, contentWidth);
      doc.text(wrappedJob, margin, cursorY);
      cursorY += wrappedJob.length * 4.5 + 2;

      // Build Table Rows
      const tableBody: any[] = [];

      draftSheet.sections.forEach((sec) => {
        tableBody.push([
          { content: '', styles: { fontStyle: 'bold' } },
          { content: sec.title.toUpperCase(), styles: { fontStyle: 'bold', halign: 'left' } },
          { content: '' },
          { content: '' },
          { content: '' },
          { content: '' },
          { content: '' },
          { content: '' },
          { content: '' },
        ]);

        sec.items.forEach((item, idx) => {
          const lineTotal = getItemTotal(item);
          tableBody.push([
            { content: String(idx + 1), styles: { halign: 'right' } },
            { content: item.description || '-', styles: { halign: 'left' } },
            { content: formatVolumeId(item.volume), styles: { halign: 'right' } },
            { content: item.unit || '-', styles: { halign: 'center' } },
            { content: 'X', styles: { halign: 'center' } },
            { content: 'Rp', styles: { halign: 'left' } },
            { content: formatNumberId(item.unitPrice), styles: { halign: 'right' } },
            { content: 'Rp', styles: { halign: 'left' } },
            { content: formatNumberId(lineTotal), styles: { halign: 'right' } },
          ]);
        });
      });

      // Summary Rows: JUMLAH (gray), PANJAR (orange), TOTAL (gray), Terbilang (italic)
      tableBody.push([
        {
          content: '',
          colSpan: 5,
          styles: { fillColor: [191, 191, 191] },
        },
        {
          content: 'JUMLAH',
          colSpan: 2,
          styles: { fillColor: [191, 191, 191], fontStyle: 'bold', halign: 'left' },
        },
        {
          content: 'Rp',
          styles: { fillColor: [191, 191, 191], fontStyle: 'bold', halign: 'left' },
        },
        {
          content: formatNumberId(totals.subtotal),
          styles: { fillColor: [191, 191, 191], fontStyle: 'bold', halign: 'right' },
        },
      ]);

      tableBody.push([
        {
          content: '',
          colSpan: 5,
          styles: { fillColor: [235, 125, 49] },
        },
        {
          content: 'PANJAR',
          colSpan: 2,
          styles: { fillColor: [235, 125, 49], fontStyle: 'bold', halign: 'left' },
        },
        {
          content: 'Rp',
          styles: { fillColor: [235, 125, 49], fontStyle: 'bold', halign: 'left' },
        },
        {
          content: totals.panjar > 0 ? formatNumberId(totals.panjar) : '-',
          styles: {
            fillColor: [235, 125, 49],
            fontStyle: 'bold',
            halign: 'right',
            textColor: totals.panjar > 0 ? [15, 23, 42] : [185, 28, 28],
          },
        },
      ]);

      tableBody.push([
        {
          content: '',
          colSpan: 5,
          styles: { fillColor: [191, 191, 191] },
        },
        {
          content: 'TOTAL',
          colSpan: 2,
          styles: { fillColor: [191, 191, 191], fontStyle: 'bold', halign: 'left' },
        },
        {
          content: 'Rp',
          styles: { fillColor: [191, 191, 191], fontStyle: 'bold', halign: 'left' },
        },
        {
          content: formatNumberId(totals.netTotal),
          styles: { fillColor: [191, 191, 191], fontStyle: 'bold', halign: 'right' },
        },
      ]);

      tableBody.push([
        {
          content: terbilangRupiah(totals.netTotal),
          colSpan: 9,
          styles: {
            fillColor: [255, 255, 255],
            fontStyle: 'bolditalic',
            halign: 'left',
          },
        },
      ]);

      autoTable(doc, {
        startY: cursorY,
        margin: { left: margin, right: margin },
        theme: 'grid',
        body: tableBody,
        styles: {
          font: 'helvetica',
          fontSize: 8.5,
          textColor: [15, 23, 42],
          lineColor: [148, 163, 184],
          lineWidth: 0.15,
          cellPadding: { top: 1.5, bottom: 1.5, left: 2, right: 2 },
        },
        columnStyles: {
          0: { cellWidth: 10 },
          1: { cellWidth: 'auto' },
          2: { cellWidth: 14 },
          3: { cellWidth: 13 },
          4: { cellWidth: 7 },
          5: { cellWidth: 8 },
          6: { cellWidth: 23 },
          7: { cellWidth: 8 },
          8: { cellWidth: 26 },
        },
        didParseCell: (hookData) => {
          const rowCount = tableBody.length;
          // Heavy outer and summary dividers
          if (hookData.row.index >= rowCount - 4) {
            hookData.cell.styles.lineColor = [15, 23, 42];
            hookData.cell.styles.lineWidth = 0.25;
          }
        },
      });

      const finalY = (doc as any).lastAutoTable?.finalY || cursorY + 40;
      if (finalY + 34 < doc.internal.pageSize.getHeight()) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(71, 85, 105);
        doc.text(
          `Mandor Pelaksana: ${draftSheet.mandorName || '-'} · Status: ${draftSheet.paymentStatus} · Tanggal: ${draftSheet.paymentDate || draftSheet.updatedAt}`,
          margin,
          finalY + 8
        );

        const sigY = finalY + 18;
        doc.setTextColor(15, 23, 42);
        doc.text('Pihak Pertama (PT. Sapta Manunggal Karya)', margin + 15, sigY);
        doc.text('Pihak Kedua (Mandor Pelaksana)', pageWidth - margin - 65, sigY);

        doc.setFont('helvetica', 'bold');
        doc.text(currentUser?.name || 'Project Manager', margin + 15, sigY + 18);
        doc.text(draftSheet.mandorName || '____________________', pageWidth - margin - 65, sigY + 18);
      }

      const safeFile = `Pembayaran_Mandor_${(draftSheet.mandorName || 'Borongan').replace(
        /[^a-zA-Z0-9_-]/g,
        '_'
      )}.pdf`;
      const result = await exportPdfCrossPlatform(doc, safeFile);
      setReadyPdf(result);
      if (result.isMobileOrAndroid || result.needsManualFallback) {
        setShowPdfOptionsModal(true);
      } else {
        showToast('PDF Harga Satuan Borongan berhasil diunduh');
      }
    } catch (err) {
      console.error('Export PDF Pembayaran Mandor error:', err);
      showToast('Gagal membuat PDF. Coba ulangi.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="space-y-5 pb-12">
      {/* Toast Notice */}
      {noticeText && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-4 py-2.5 rounded-xl shadow-lg text-xs font-medium print:hidden">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
          <span>{noticeText}</span>
        </div>
      )}

      {/* Top Workspace Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 print:hidden">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Pembayaran Mandor</span>
              <span aria-hidden="true">·</span>
              <span>Harga Satuan Borongan Pekerjaan</span>
              <span aria-hidden="true">·</span>
              <span>
                {saveState === 'dirty'
                  ? 'Menyimpan perubahan...'
                  : saveState === 'saved'
                  ? 'Tersimpan ke Cloud'
                  : `${payments.length} lembar tersimpan`}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Daftar Harga Satuan & Borongan Mandor
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Segmented View Toggle */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-lg text-xs font-medium">
              <button
                type="button"
                onClick={() => setViewMode('edit')}
                className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  viewMode === 'edit'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <PencilLine className="w-3.5 h-3.5" />
                <span>Mode Edit</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('paper')}
                className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  viewMode === 'paper'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Tampilan Dokumen</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsNewModalOpen(true)}
              className="px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Buat Borongan Baru</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={!draftSheet}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Excel / CSV</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              disabled={!draftSheet}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak</span>
            </button>

            <button
              type="button"
              onClick={handleExportPdf}
              disabled={!draftSheet || isExportingPdf}
              className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isExportingPdf ? 'Menyiapkan...' : 'Download PDF'}</span>
            </button>
          </div>
        </div>

        {/* Sheet Selector & Summary Strip */}
        <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          <div className="lg:col-span-5 flex flex-wrap items-center gap-2">
            <label htmlFor="sheet-select" className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
              Lembar Borongan:
            </label>
            <select
              id="sheet-select"
              value={selectedId}
              onChange={(e) => handleSelectSheet(e.target.value)}
              className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-orange-500"
            >
              {payments.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.mandorName ? `${p.mandorName} — ` : ''}
                  {p.jobDescription.slice(0, 65)}
                </option>
              ))}
            </select>
            {draftSheet && (
              <>
                <button
                  type="button"
                  onClick={handleDuplicateSheet}
                  title="Duplikat lembar borongan"
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                {payments.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(draftSheet.id)}
                    title="Hapus lembar borongan"
                    className="p-2 rounded-lg border border-rose-200 dark:border-rose-900/50 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </>
            )}
          </div>

          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3 text-right sm:text-left">
            <div className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Jumlah Borongan</div>
              <div className="text-sm font-bold text-slate-900 dark:text-white font-mono tabular-nums">
                Rp {formatNumberId(totals.subtotal)}
              </div>
            </div>
            <div className="px-3 py-2 rounded-lg bg-orange-50/70 dark:bg-orange-950/20 border border-orange-200/80 dark:border-orange-900/40">
              <div className="text-[11px] text-orange-700 dark:text-orange-300">Panjar Diberikan</div>
              <div className="text-sm font-bold text-orange-700 dark:text-orange-300 font-mono tabular-nums">
                {totals.panjar > 0 ? `Rp ${formatNumberId(totals.panjar)}` : 'Rp -'}
              </div>
            </div>
            <div className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Sisa Total Bayar</div>
              <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                Rp {formatNumberId(totals.netTotal)}
              </div>
            </div>
            <div className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Total Item Pekerjaan</div>
              <div className="text-sm font-bold text-slate-900 dark:text-white font-mono tabular-nums">
                {totals.itemCount} item
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Empty State */}
      {!draftSheet ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center space-y-3">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Belum ada lembar pembayaran borongan mandor.
          </p>
          <button
            type="button"
            onClick={() => setIsNewModalOpen(true)}
            className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Buat Borongan Pertama</span>
          </button>
        </div>
      ) : (
        <>
          {/* Metadata Assignment Controls (Edit mode only, hidden on print) */}
          {viewMode === 'edit' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 print:hidden">
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3 items-end">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Mandor Pelaksana
                  </label>
                  <input
                    type="text"
                    list="mandor-name-suggestions"
                    value={draftSheet.mandorName}
                    onChange={(e) => {
                      const val = e.target.value;
                      const match = mandors.find(
                        (m) => m.name.toLowerCase() === val.trim().toLowerCase()
                      );
                      scheduleUpdate((prev) => ({
                        ...prev,
                        mandorName: val,
                        mandorId: match?.id ?? prev.mandorId,
                        mandorPhone: match?.phone ?? prev.mandorPhone,
                      }));
                    }}
                    placeholder="Nama Mandor"
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                  <datalist id="mandor-name-suggestions">
                    {mandors.map((m) => (
                      <option key={m.id} value={m.name} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Kontrak SPBJ (Opsional)
                  </label>
                  <select
                    value={draftSheet.spbjId || ''}
                    onChange={(e) => {
                      const spbj = spbjList.find((s) => s.id === e.target.value);
                      scheduleUpdate(
                        (prev) => ({
                          ...prev,
                          spbjId: spbj?.id,
                          spbjNumber: spbj?.spbjNumber || '',
                        }),
                        true
                      );
                    }}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500"
                  >
                    <option value="">-- Tidak terikat SPBJ --</option>
                    {spbjList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.spbjNumber} — {s.up3Name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Status Pembayaran
                  </label>
                  <select
                    value={draftSheet.paymentStatus}
                    onChange={(e) =>
                      scheduleUpdate(
                        (prev) => ({
                          ...prev,
                          paymentStatus: e.target.value as MandorPaymentSheet['paymentStatus'],
                        }),
                        true
                      )
                    }
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500"
                  >
                    {STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Tanggal Kesepakatan
                  </label>
                  <input
                    type="date"
                    value={draftSheet.paymentDate || draftSheet.updatedAt}
                    onChange={(e) =>
                      scheduleUpdate((prev) => ({ ...prev, paymentDate: e.target.value }), true)
                    }
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setBoqTargetSectionId(draftSheet.sections[0]?.id || '');
                      setIsBoqImportOpen(true);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Import className="w-3.5 h-3.5" />
                    <span>Ambil dari BOQ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsAddSectionOpen(true)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    <span>+ Bagian</span>
                  </button>
                  {saveState === 'dirty' && (
                    <button
                      type="button"
                      onClick={() => commitSave(draftSheet)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Simpan</span>
                    </button>
                  )}
                </div>
              </div>

              {matchingWageAdvancesTotal > 0 && (
                <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-600 dark:text-slate-400">
                    Terdapat catatan Panjar Mandor di BOP untuk mandor/SPBJ ini sebesar{' '}
                    <strong className="font-mono text-slate-900 dark:text-white">
                      Rp {formatNumberId(matchingWageAdvancesTotal)}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      scheduleUpdate(
                        (prev) => ({
                          ...prev,
                          panjarAmount: matchingWageAdvancesTotal,
                          paymentStatus:
                            prev.paymentStatus === 'Draft' ? 'Panjar Dibayar' : prev.paymentStatus,
                        }),
                        true
                      );
                      showToast('Nilai Panjar disinkronkan dari BOP Panjar Mandor');
                    }}
                    className="px-2.5 py-1 rounded-md bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-800 text-orange-700 dark:text-orange-300 font-semibold flex items-center gap-1.5 hover:bg-orange-100 cursor-pointer whitespace-nowrap"
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    <span>Pakai Panjar Ini</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* MAIN DOCUMENT SHEET — Faithful to HARGA SATUAN Borongan Screenshot */}
          <div className="bg-white text-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl shadow-xs overflow-hidden print:border-0 print:rounded-none print:shadow-none">
            {/* Orange Top Banner */}
            <div className="bg-[#eb7d31] border-b-2 border-slate-900 px-4 py-2.5 text-center">
              {viewMode === 'edit' ? (
                <input
                  type="text"
                  value={draftSheet.headerTitle}
                  onChange={(e) =>
                    scheduleUpdate((prev) => ({ ...prev, headerTitle: e.target.value }))
                  }
                  onBlur={() => commitSave(draftSheet)}
                  aria-label="Judul Header Tabel"
                  className="w-full text-center bg-transparent text-lg sm:text-xl font-extrabold tracking-wide text-slate-950 uppercase focus:outline-none focus:bg-white/25 rounded px-2 py-0.5"
                />
              ) : (
                <h3 className="text-lg sm:text-xl font-extrabold tracking-wide text-slate-950 uppercase">
                  {draftSheet.headerTitle || 'HARGA SATUAN'}
                </h3>
              )}
            </div>

            {/* Agreement Clause Header */}
            <div className="px-4 sm:px-6 py-3.5 bg-white border-b-2 border-slate-900 space-y-1 text-sm text-slate-900">
              {viewMode === 'edit' ? (
                <>
                  <input
                    type="text"
                    value={draftSheet.clauseText}
                    onChange={(e) =>
                      scheduleUpdate((prev) => ({ ...prev, clauseText: e.target.value }))
                    }
                    onBlur={() => commitSave(draftSheet)}
                    aria-label="Kalimat Pembuka Kesepakatan"
                    className="w-full text-xs sm:text-sm text-slate-800 bg-slate-50/70 hover:bg-slate-100/80 focus:bg-white border border-transparent focus:border-slate-300 rounded px-2 py-1 focus:outline-none"
                  />
                  <div className="flex flex-col sm:flex-row sm:items-center gap-1.5">
                    <input
                      type="text"
                      value={draftSheet.jobDescription}
                      onChange={(e) =>
                        scheduleUpdate((prev) => ({ ...prev, jobDescription: e.target.value }))
                      }
                      onBlur={() => commitSave(draftSheet)}
                      aria-label="Nama Pekerjaan dan Lokasi"
                      className="flex-1 text-xs sm:text-sm font-bold text-slate-950 bg-slate-50/70 hover:bg-slate-100/80 focus:bg-white border border-transparent focus:border-slate-300 rounded px-2 py-1 focus:outline-none"
                    />
                    <span className="text-xs sm:text-sm text-slate-800 shrink-0 px-1">
                      yakni sebesar :
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-xs sm:text-sm text-slate-800">
                    {draftSheet.clauseText}
                  </p>
                  <p className="text-xs sm:text-sm text-slate-950 leading-relaxed pl-3">
                    <strong className="font-bold">{draftSheet.jobDescription}</strong>{' '}
                    <span className="font-normal">yakni sebesar :</span>
                  </p>
                </>
              )}
            </div>

            {/* Bordered Data Spreadsheet Table */}
            <div className="p-3 sm:p-5 bg-white overflow-x-auto">
              <div className="min-w-[780px] border-2 border-slate-900">
                <table className="w-full border-collapse text-xs sm:text-[13px] text-slate-900">
                  <thead className="sr-only">
                    <tr>
                      <th>No</th>
                      <th>Uraian Pekerjaan</th>
                      <th>Volume</th>
                      <th>Satuan</th>
                      <th>Kali</th>
                      <th>Harga Satuan</th>
                      <th>Jumlah Harga</th>
                      {viewMode === 'edit' && <th>Aksi</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {draftSheet.sections.map((section, sIdx) => (
                      <React.Fragment key={section.id}>
                        {/* Section Header Row (e.g. PEMASANGAN, PEMBONGKARAN) */}
                        <tr className="border-b border-slate-300 bg-slate-50/70">
                          <td className="w-11 border-r border-slate-300 py-1.5 px-2 text-center text-[11px] text-slate-400">
                            {viewMode === 'edit' ? `#${sIdx + 1}` : ''}
                          </td>
                          <td
                            colSpan={viewMode === 'edit' ? 7 : 6}
                            className="py-1.5 px-2.5 font-extrabold uppercase tracking-wide text-slate-950"
                          >
                            <div className="flex items-center justify-between gap-2">
                              {viewMode === 'edit' ? (
                                <input
                                  type="text"
                                  value={section.title}
                                  onChange={(e) =>
                                    handleRenameSection(section.id, e.target.value)
                                  }
                                  onBlur={() => commitSave(draftSheet)}
                                  aria-label={`Nama bagian ${section.title}`}
                                  className="font-extrabold uppercase bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-slate-300 rounded px-1.5 py-0.5 focus:outline-none w-64"
                                />
                              ) : (
                                <span>{section.title}</span>
                              )}

                              {viewMode === 'edit' && (
                                <div className="flex items-center gap-1.5 print:hidden">
                                  <button
                                    type="button"
                                    onClick={() => handleAddItem(section.id)}
                                    className="px-2 py-0.5 rounded bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                  >
                                    <Plus className="w-3 h-3" />
                                    <span>Tambah Item</span>
                                  </button>
                                  {draftSheet.sections.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteSection(section.id)}
                                      title={`Hapus bagian ${section.title}`}
                                      className="p-1 rounded text-rose-600 hover:bg-rose-50 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>

                        {/* Items inside section */}
                        {section.items.length === 0 ? (
                          <tr className="border-b border-slate-200">
                            <td className="border-r border-slate-300 py-2 px-2" />
                            <td
                              colSpan={viewMode === 'edit' ? 7 : 6}
                              className="py-2 px-2.5 text-xs text-slate-400 italic"
                            >
                              Belum ada item pada bagian {section.title}.{' '}
                              {viewMode === 'edit' && (
                                <button
                                  type="button"
                                  onClick={() => handleAddItem(section.id)}
                                  className="text-orange-600 hover:underline font-medium not-italic cursor-pointer"
                                >
                                  + Tambah baris sekarang
                                </button>
                              )}
                            </td>
                          </tr>
                        ) : (
                          section.items.map((item, idx) => {
                            const lineTotal = getItemTotal(item);
                            return (
                              <tr
                                key={item.id}
                                className="border-b border-slate-200 hover:bg-amber-50/40 transition-colors"
                              >
                                {/* No */}
                                <td className="w-11 border-r border-slate-300 py-1 px-2 text-right font-mono tabular-nums text-slate-800">
                                  {idx + 1}
                                </td>

                                {/* Uraian Pekerjaan */}
                                <td className="border-r border-slate-300 py-1 px-2.5 text-slate-900">
                                  {viewMode === 'edit' ? (
                                    <input
                                      type="text"
                                      value={item.description}
                                      onChange={(e) =>
                                        handleUpdateItemField(section.id, item.id, {
                                          description: e.target.value,
                                        })
                                      }
                                      onBlur={() => commitSave(draftSheet)}
                                      placeholder="Uraian pekerjaan / item borongan..."
                                      className="w-full bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-orange-400 rounded px-1.5 py-0.5 focus:outline-none"
                                    />
                                  ) : (
                                    <span>{item.description || '-'}</span>
                                  )}
                                </td>

                                {/* Volume */}
                                <td className="w-20 border-r border-slate-300 py-1 px-2 text-right font-mono tabular-nums">
                                  {viewMode === 'edit' ? (
                                    <input
                                      type="number"
                                      step="any"
                                      min={0}
                                      value={item.volume}
                                      onChange={(e) =>
                                        handleUpdateItemField(section.id, item.id, {
                                          volume: Math.max(0, Number(e.target.value) || 0),
                                        })
                                      }
                                      onBlur={() => commitSave(draftSheet)}
                                      aria-label="Volume"
                                      className="w-full text-right bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-orange-400 rounded px-1 py-0.5 font-mono tabular-nums focus:outline-none"
                                    />
                                  ) : (
                                    <span>{formatVolumeId(item.volume)}</span>
                                  )}
                                </td>

                                {/* Satuan */}
                                <td className="w-16 border-r border-slate-300 py-1 px-1.5 text-center">
                                  {viewMode === 'edit' ? (
                                    <input
                                      type="text"
                                      list="mandor-unit-options"
                                      value={item.unit}
                                      onChange={(e) =>
                                        handleUpdateItemField(section.id, item.id, {
                                          unit: e.target.value,
                                        })
                                      }
                                      onBlur={() => commitSave(draftSheet)}
                                      aria-label="Satuan"
                                      className="w-full text-center bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-orange-400 rounded px-1 py-0.5 focus:outline-none"
                                    />
                                  ) : (
                                    <span>{item.unit}</span>
                                  )}
                                </td>

                                {/* X Multiplier */}
                                <td className="w-8 border-r border-slate-300 py-1 px-1 text-center font-medium text-slate-700">
                                  X
                                </td>

                                {/* Harga Satuan: Rp + amount */}
                                <td className="w-36 border-r border-slate-300 py-1 px-2">
                                  <div className="flex items-center justify-between gap-1.5">
                                    <span className="text-slate-700 shrink-0">Rp</span>
                                    {viewMode === 'edit' ? (
                                      <input
                                        type="number"
                                        step="1"
                                        min={0}
                                        value={item.unitPrice}
                                        onChange={(e) =>
                                          handleUpdateItemField(section.id, item.id, {
                                            unitPrice: Math.max(0, Number(e.target.value) || 0),
                                          })
                                        }
                                        onBlur={() => commitSave(draftSheet)}
                                        aria-label="Harga Satuan"
                                        className="w-full text-right bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-orange-400 rounded px-1 py-0.5 font-mono tabular-nums focus:outline-none"
                                      />
                                    ) : (
                                      <span className="font-mono tabular-nums text-right">
                                        {formatNumberId(item.unitPrice)}
                                      </span>
                                    )}
                                  </div>
                                </td>

                                {/* Jumlah Harga: Rp + total */}
                                <td className="w-40 border-r border-slate-300 py-1 px-2">
                                  <div className="flex items-center justify-between gap-1.5">
                                    <span className="text-slate-700 shrink-0">Rp</span>
                                    <span className="font-mono tabular-nums text-right font-medium text-slate-950">
                                      {formatNumberId(lineTotal)}
                                    </span>
                                  </div>
                                </td>

                                {/* Edit Actions */}
                                {viewMode === 'edit' && (
                                  <td className="w-20 py-1 px-1.5 text-center print:hidden">
                                    <div className="flex items-center justify-center gap-0.5">
                                      <button
                                        type="button"
                                        onClick={() => handleMoveItem(section.id, idx, -1)}
                                        disabled={idx === 0}
                                        title="Geser ke atas"
                                        className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                                      >
                                        <ArrowUp className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleMoveItem(section.id, idx, 1)}
                                        disabled={idx === section.items.length - 1}
                                        title="Geser ke bawah"
                                        className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                                      >
                                        <ArrowDown className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteItem(section.id, item.id)}
                                        title="Hapus baris"
                                        className="p-1 text-rose-500 hover:text-rose-700 cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                )}
                              </tr>
                            );
                          })
                        )}
                      </React.Fragment>
                    ))}

                    {/* Summary Row 1: JUMLAH (Gray #bfbfbf) */}
                    <tr className="bg-[#bfbfbf] border-t-2 border-slate-900 border-b border-slate-900 font-bold text-slate-950">
                      <td colSpan={5} className="py-1.5 px-2.5" />
                      <td className="border-l border-r border-slate-900 py-1.5 px-2.5 tracking-wide">
                        JUMLAH
                      </td>
                      <td
                        colSpan={viewMode === 'edit' ? 2 : 1}
                        className="py-1.5 px-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 font-mono tabular-nums">
                          <span>Rp</span>
                          <span>{formatNumberId(totals.subtotal)}</span>
                        </div>
                      </td>
                    </tr>

                    {/* Summary Row 2: PANJAR (Orange #eb7d31) */}
                    <tr className="bg-[#eb7d31] border-b border-slate-900 font-bold text-slate-950">
                      <td colSpan={5} className="py-1.5 px-2.5 text-xs font-normal text-slate-900">
                        {viewMode === 'edit' && (
                          <span className="text-[11px] font-medium text-slate-950/80">
                            Isi nominal Panjar di kolom kanan jika sudah dibayarkan
                          </span>
                        )}
                      </td>
                      <td className="border-l border-r border-slate-900 py-1.5 px-2.5 tracking-wide">
                        PANJAR
                      </td>
                      <td
                        colSpan={viewMode === 'edit' ? 2 : 1}
                        className="py-1.5 px-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 font-mono tabular-nums">
                          <span>Rp</span>
                          {viewMode === 'edit' ? (
                            <input
                              type="number"
                              min={0}
                              step="1000"
                              value={draftSheet.panjarAmount}
                              onChange={(e) =>
                                scheduleUpdate((prev) => ({
                                  ...prev,
                                  panjarAmount: Math.max(0, Number(e.target.value) || 0),
                                }))
                              }
                              onBlur={() => commitSave(draftSheet)}
                              aria-label="Nominal Panjar"
                              className="w-32 text-right bg-white/75 hover:bg-white focus:bg-white border border-slate-900/30 rounded px-1.5 py-0.5 text-slate-950 font-mono tabular-nums focus:outline-none"
                            />
                          ) : (
                            <span
                              className={
                                totals.panjar > 0 ? 'text-slate-950' : 'text-red-700 font-bold'
                              }
                            >
                              {totals.panjar > 0 ? formatNumberId(totals.panjar) : '-'}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>

                    {/* Summary Row 3: TOTAL (Gray #bfbfbf) */}
                    <tr className="bg-[#bfbfbf] border-b-2 border-slate-900 font-extrabold text-slate-950">
                      <td colSpan={5} className="py-1.5 px-2.5" />
                      <td className="border-l border-r border-slate-900 py-1.5 px-2.5 tracking-wide">
                        TOTAL
                      </td>
                      <td
                        colSpan={viewMode === 'edit' ? 2 : 1}
                        className="py-1.5 px-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 font-mono tabular-nums">
                          <span>Rp</span>
                          <span>{formatNumberId(totals.netTotal)}</span>
                        </div>
                      </td>
                    </tr>

                    {/* Terbilang Row */}
                    <tr className="bg-white">
                      <td
                        colSpan={viewMode === 'edit' ? 8 : 7}
                        className="py-2.5 px-4 font-bold italic text-slate-950 text-xs sm:text-sm"
                      >
                        {terbilangRupiah(totals.netTotal)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <datalist id="mandor-unit-options">
                {UNIT_SUGGESTIONS.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>

              {/* Document Footer & Signatures (Shown in Paper Mode & Print) */}
              <div className="mt-6 flex flex-col sm:flex-row sm:items-end justify-between gap-6 px-2 text-xs text-slate-700">
                <div className="space-y-1">
                  <div>
                    <span className="text-slate-500">Mandor Pelaksana:</span>{' '}
                    <strong className="text-slate-900">{draftSheet.mandorName || '-'}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Status:</span>{' '}
                    <strong className="text-slate-900">{draftSheet.paymentStatus}</strong>
                    <span aria-hidden="true"> · </span>
                    <span className="text-slate-500">Tanggal:</span>{' '}
                    <span>{draftSheet.paymentDate || draftSheet.updatedAt}</span>
                  </div>
                </div>

                {viewMode === 'paper' && (
                  <div className="grid grid-cols-2 gap-10 text-center pt-2">
                    <div>
                      <div className="text-slate-600 mb-12">Pihak Pertama (PT. Sapta Manunggal Karya)</div>
                      <div className="font-bold text-slate-900 border-t border-slate-400 pt-1 px-3">
                        {currentUser?.name || 'Project Manager'}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-600 mb-12">Pihak Kedua (Mandor Pelaksana)</div>
                      <div className="font-bold text-slate-900 border-t border-slate-400 pt-1 px-3">
                        {draftSheet.mandorName || 'Mandor'}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Modal: Buat Borongan Baru */}
      {isNewModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-lg p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Buat Lembar Borongan Mandor Baru
              </h3>
              <button
                type="button"
                onClick={() => setIsNewModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSheet} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nama Pekerjaan & Lokasi (Sesuai Klausul)
                </label>
                <textarea
                  rows={2}
                  value={newJobDesc}
                  onChange={(e) => setNewJobDesc(e.target.value)}
                  placeholder="Contoh: Pekerjaan Rehabilitasi Keypoint Tersebar UP3 Tual, Lokasi: PT.PLN (Persero) UP3 Tual - ULP TUAL KOTA."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Pilih Mandor
                  </label>
                  <select
                    value={newMandorId}
                    onChange={(e) => {
                      const m = mandors.find((item) => item.id === e.target.value);
                      setNewMandorId(e.target.value);
                      if (m) setNewMandorName(m.name);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
                  >
                    <option value="">-- Ketik Manual / Pilih --</option>
                    {mandors.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.workLocation})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Nama Mandor
                  </label>
                  <input
                    type="text"
                    value={newMandorName}
                    onChange={(e) => setNewMandorName(e.target.value)}
                    placeholder="Nama Mandor"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Tautkan Kontrak SPBJ (Opsional)
                </label>
                <select
                  value={newSpbjId}
                  onChange={(e) => setNewSpbjId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
                >
                  <option value="">-- Tanpa SPBJ --</option>
                  {spbjList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.spbjNumber} — {s.projectName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Template Bagian Awal
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'standard', label: 'Pemasangan & Bongkar' },
                    { id: 'keypoint', label: 'Preset Keypoint' },
                    { id: 'blank', label: 'Kosong (1 Bagian)' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setNewTemplateType(opt.id as 'standard' | 'keypoint' | 'blank')
                      }
                      className={`px-2.5 py-2 rounded-lg border text-center font-medium cursor-pointer ${
                        newTemplateType === opt.id
                          ? 'bg-orange-50 dark:bg-orange-950/40 border-orange-500 text-orange-700 dark:text-orange-300 font-semibold'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-medium cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-semibold cursor-pointer"
                >
                  Buat Lembar Borongan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Tambah Bagian Baru */}
      {isAddSectionOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-sm p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Tambah Bagian Pekerjaan
              </h3>
              <button
                type="button"
                onClick={() => setIsAddSectionOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddSection} className="space-y-3 text-xs">
              <input
                type="text"
                value={newSectionTitle}
                onChange={(e) => setNewSectionTitle(e.target.value)}
                placeholder="Contoh: PEKERJAAN SIPIL / LAIN-LAIN"
                required
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 uppercase focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddSectionOpen(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-semibold cursor-pointer"
                >
                  Tambah
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Import Item dari BOQ */}
      {isBoqImportOpen && draftSheet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-2xl p-5 space-y-4 shadow-xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Ambil Item dari BOQ Proyek
              </h3>
              <button
                type="button"
                onClick={() => setIsBoqImportOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Masukkan ke Bagian
                </label>
                <select
                  value={boqTargetSectionId}
                  onChange={(e) => setBoqTargetSectionId(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  {draftSheet.sections.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Filter Kontrak SPBJ
                </label>
                <select
                  value={boqFilterSpbjId}
                  onChange={(e) => setBoqFilterSpbjId(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  <option value="ALL">Semua SPBJ ({boqItems.length} item)</option>
                  {spbjList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.spbjNumber} — {s.up3Name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800">
              {filteredBoq.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  Tidak ada item BOQ pada filter ini.
                </div>
              ) : (
                filteredBoq.map((b) => {
                  const checked = selectedBoqIds.includes(b.id);
                  return (
                    <label
                      key={b.id}
                      className="flex items-center justify-between gap-3 px-3 py-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedBoqIds((prev) =>
                              checked ? prev.filter((id) => id !== b.id) : [...prev, b.id]
                            )
                          }
                          className="rounded border-slate-300 text-orange-600 focus:ring-orange-500"
                        />
                        <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {b.materialOrWork}
                        </span>
                      </div>
                      <div className="shrink-0 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {formatVolumeId(b.contractVolume)} {b.unit} · Rp{' '}
                        {formatNumberId(b.unitPrice)}
                      </div>
                    </label>
                  );
                })
              )}
            </div>

            <div className="flex items-center justify-between gap-3 pt-1 text-xs">
              <span className="text-slate-500">
                {selectedBoqIds.length} item dipilih
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsBoqImportOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleImportBoqItems}
                  disabled={selectedBoqIds.length === 0}
                  className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
                >
                  Tambahkan Item
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Sheet Modal */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-sm p-5 space-y-4 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Hapus Lembar Pembayaran Mandor?
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Lembar harga satuan borongan ini akan dihapus permanen dari cloud dan perangkat lokal.
            </p>
            <div className="flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeletePayment(confirmDeleteId);
                  setConfirmDeleteId(null);
                  showToast('Lembar borongan dihapus');
                }}
                className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile PDF Export Options Modal */}
      {showPdfOptionsModal && readyPdf && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-sm p-5 space-y-4 shadow-xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                PDF Pembayaran Mandor Siap
              </h3>
              <button
                type="button"
                onClick={() => setShowPdfOptionsModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-600 dark:text-slate-400">
              File <strong className="text-slate-900 dark:text-white">{readyPdf.filename}</strong> siap dibagikan atau disimpan.
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => sharePdfFile(readyPdf.file, readyPdf.filename)}
                className="w-full px-4 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>Bagikan via WhatsApp / Share</span>
              </button>
              <button
                type="button"
                onClick={() => triggerAnchorDownload(readyPdf.blobUrl, readyPdf.filename)}
                className="w-full px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Simpan ke Perangkat</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
