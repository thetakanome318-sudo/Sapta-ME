import React, { useEffect, useMemo, useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Calculator,
  Plus,
  Search,
  Download,
  Pencil,
  Trash2,
  X,
  FileSpreadsheet,
  FileText,
  Printer,
  CheckCircle2,
  TrendingUp,
  TrendingDown,
  Scale,
  PackageCheck,
  Import,
  Share2,
  Eye,
  BarChart3,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  BoqItem,
  ManualCalcMaterialItem,
  ManualJobCalculation,
  SpbjContract,
  UserAccount,
} from '../types';
import {
  exportPdfCrossPlatform,
  PdfExportResult,
  sharePdfFile,
  triggerAnchorDownload,
} from '../utils/pdfDownload';

interface ManualCalculationViewProps {
  calculations: ManualJobCalculation[];
  spbjList: SpbjContract[];
  boqItems: BoqItem[];
  currentUser?: UserAccount | null;
  onUpsertCalculation: (calc: ManualJobCalculation) => void;
  onDeleteCalculation: (id: string) => void;
}

const MATERIAL_CATEGORIES = [
  'MDU JTM',
  'MDU JTR',
  'NON MDU JTM',
  'NON MDU JTR',
  'Gardu / Trafo',
  'Pekerjaan Sipil',
  'Jasa / Lainnya',
];

const UNIT_OPTIONS = ['btg', 'mtr', 'kms', 'set', 'unit', 'bh', 'ls', 'lot', 'ttk'];

const formatRupiah = (val: number) => {
  const abs = Math.abs(Math.round(val));
  const formatted = new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 0,
  }).format(abs);
  return val < 0 ? `-Rp ${formatted}` : `Rp ${formatted}`;
};

const formatSignedRupiah = (val: number) => {
  const abs = Math.abs(Math.round(val));
  const formatted = new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 0,
  }).format(abs);
  if (val > 0) return `+Rp ${formatted}`;
  if (val < 0) return `-Rp ${formatted}`;
  return `Rp 0`;
};

const formatNumber = (val: number) => {
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 3,
  }).format(val);
};

const parseContractValueString = (raw?: string): number => {
  if (!raw) return 0;
  const digits = raw.replace(/[^0-9]/g, '');
  return digits ? Number(digits) : 0;
};

const calcItemPercentages = (contractTotal: number, installedTotal: number) => {
  const diff = installedTotal - contractTotal;
  const realPct =
    contractTotal > 0 ? (installedTotal / contractTotal) * 100 : installedTotal > 0 ? 100 : 0;
  const diffPct =
    contractTotal > 0 ? (diff / contractTotal) * 100 : installedTotal > 0 ? 100 : 0;
  return {
    realPct,
    diffPct,
    realLabel: `${realPct.toFixed(1)}%`,
    diffLabel:
      contractTotal === 0 && installedTotal > 0
        ? '+100.0%'
        : `${diffPct > 0 ? '+' : ''}${diffPct.toFixed(1)}%`,
  };
};

export const ManualCalculationView: React.FC<ManualCalculationViewProps> = ({
  calculations,
  spbjList,
  boqItems,
  currentUser,
  onUpsertCalculation,
  onDeleteCalculation,
}) => {
  const [selectedJobId, setSelectedJobId] = useState<string>(calculations[0]?.id || '');
  const [viewMode, setViewMode] = useState<'table' | 'live-paper'>('table');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'SURPLUS' | 'DEVIASI' | 'SESUAI'>('ALL');
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Android PDF ready modal
  const [readyPdf, setReadyPdf] = useState<PdfExportResult | null>(null);
  const [showPdfModal, setShowPdfModal] = useState(false);
  const [showInlinePreview, setShowInlinePreview] = useState(false);

  // Chart UI controls
  const [chartTab, setChartTab] = useState<'jobs' | 'items'>('jobs');
  const [chartStyle, setChartStyle] = useState<'diverging' | 'bars'>('diverging');
  const [chartScale, setChartScale] = useState<'rp' | 'pct'>('rp');
  const [chartScope, setChartScope] = useState<'all' | 'manual'>('all');
  const [isChartExpanded, setIsChartExpanded] = useState(true);

  // Job Create/Edit Modal
  const [isJobModalOpen, setIsJobModalOpen] = useState(false);
  const [editingJobMeta, setEditingJobMeta] = useState<ManualJobCalculation | null>(null);
  const [jobNameInput, setJobNameInput] = useState('');
  const [jobSpbjIdInput, setJobSpbjIdInput] = useState('');
  const [jobLocationInput, setJobLocationInput] = useState('');
  const [jobContractModeInput, setJobContractModeInput] =
    useState<'auto_items' | 'manual_override'>('auto_items');
  const [jobManualContractInput, setJobManualContractInput] = useState('0');
  const [jobNotesInput, setJobNotesInput] = useState('');
  const [importBoqOnCreate, setImportBoqOnCreate] = useState(true);

  // Confirm Delete Job Modal
  const [confirmDeleteJobId, setConfirmDeleteJobId] = useState<string | null>(null);

  // Material Item Add/Edit Modal
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ManualCalcMaterialItem | null>(null);
  const [itemCodeInput, setItemCodeInput] = useState('');
  const [itemCategoryInput, setItemCategoryInput] = useState('MDU JTM');
  const [itemNameInput, setItemNameInput] = useState('');
  const [itemUnitInput, setItemUnitInput] = useState('btg');
  const [itemUnitPriceInput, setItemUnitPriceInput] = useState('0');
  const [itemContractQtyInput, setItemContractQtyInput] = useState('0');
  const [itemInstalledQtyInput, setItemInstalledQtyInput] = useState('0');
  const [itemNotesInput, setItemNotesInput] = useState('');

  // Import BOQ Modal
  const [isImportBoqOpen, setIsImportBoqOpen] = useState(false);
  const [importSourceSpbjId, setImportSourceSpbjId] = useState(spbjList[0]?.id || '');

  // Keep selectedJobId valid when calculations list changes
  useEffect(() => {
    if (calculations.length === 0) {
      setSelectedJobId('');
      return;
    }
    if (!calculations.some((c) => c.id === selectedJobId)) {
      setSelectedJobId(calculations[0].id);
    }
  }, [calculations, selectedJobId]);

  const activeJob = useMemo(
    () => calculations.find((c) => c.id === selectedJobId) || null,
    [calculations, selectedJobId]
  );

  const linkedSpbjFromList = useMemo(() => {
    if (!activeJob) return null;
    return (
      spbjList.find((s) => s.id === activeJob.spbjId) ||
      spbjList.find(
        (s) =>
          activeJob.spbjNumber &&
          s.spbjNumber.trim().toLowerCase() === activeJob.spbjNumber.trim().toLowerCase()
      ) ||
      null
    );
  }, [activeJob, spbjList]);

  const notify = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => {
      setStatusNotice((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  // Calculations for Active Job
  const summary = useMemo(() => {
    if (!activeJob) {
      return {
        sumContractItems: 0,
        effectiveContractValue: 0,
        sumInstalledItems: 0,
        totalSurplusItems: 0,
        totalDeviationItems: 0,
        netVariance: 0,
        realizationPct: 0,
        variancePct: 0,
        itemLevelRealPct: 0,
        itemLevelDiffPct: 0,
        surplusCount: 0,
        deviationCount: 0,
        matchCount: 0,
      };
    }

    let sumContractItems = 0;
    let sumInstalledItems = 0;
    let totalSurplusItems = 0;
    let totalDeviationItems = 0;
    let surplusCount = 0;
    let deviationCount = 0;
    let matchCount = 0;

    activeJob.items.forEach((it) => {
      const cTotal = it.contractQty * it.unitPrice;
      const iTotal = it.installedQty * it.unitPrice;
      const diff = iTotal - cTotal;
      sumContractItems += cTotal;
      sumInstalledItems += iTotal;
      if (diff > 0.5) {
        totalSurplusItems += diff;
        surplusCount += 1;
      } else if (diff < -0.5) {
        totalDeviationItems += Math.abs(diff);
        deviationCount += 1;
      } else {
        matchCount += 1;
      }
    });

    const effectiveContractValue =
      activeJob.contractMode === 'manual_override'
        ? activeJob.manualContractValue
        : sumContractItems;
    const netVariance = sumInstalledItems - effectiveContractValue;
    const realizationPct =
      effectiveContractValue > 0
        ? (sumInstalledItems / effectiveContractValue) * 100
        : sumInstalledItems > 0
        ? 100
        : 0;
    const variancePct =
      effectiveContractValue > 0
        ? (netVariance / effectiveContractValue) * 100
        : sumInstalledItems > 0
        ? 100
        : 0;
    const itemLevelRealPct =
      sumContractItems > 0
        ? (sumInstalledItems / sumContractItems) * 100
        : sumInstalledItems > 0
        ? 100
        : 0;
    const itemLevelDiffPct =
      sumContractItems > 0
        ? ((sumInstalledItems - sumContractItems) / sumContractItems) * 100
        : sumInstalledItems > 0
        ? 100
        : 0;

    return {
      sumContractItems,
      effectiveContractValue,
      sumInstalledItems,
      totalSurplusItems,
      totalDeviationItems,
      netVariance,
      realizationPct,
      variancePct,
      itemLevelRealPct,
      itemLevelDiffPct,
      surplusCount,
      deviationCount,
      matchCount,
    };
  }, [activeJob]);

  const jobSummaries = useMemo(() => {
    return calculations.map((job) => {
      const sumContract = job.items.reduce((s, it) => s + it.contractQty * it.unitPrice, 0);
      const sumInstalled = job.items.reduce((s, it) => s + it.installedQty * it.unitPrice, 0);
      const contractVal =
        job.contractMode === 'manual_override' ? job.manualContractValue : sumContract;
      const net = sumInstalled - contractVal;
      const realPct =
        contractVal > 0 ? (sumInstalled / contractVal) * 100 : sumInstalled > 0 ? 100 : 0;
      const diffPct =
        contractVal > 0 ? (net / contractVal) * 100 : sumInstalled > 0 ? 100 : 0;
      return {
        job,
        contractVal,
        sumInstalled,
        net,
        realPct,
        diffPct,
      };
    });
  }, [calculations]);

  const maxJobBarValue = useMemo(() => {
    return Math.max(
      1,
      ...jobSummaries.map((j) => Math.max(j.contractVal, j.sumInstalled))
    );
  }, [jobSummaries]);

  const maxItemBarValue = useMemo(() => {
    if (!activeJob || activeJob.items.length === 0) return 1;
    return Math.max(
      1,
      ...activeJob.items.map((it) =>
        Math.max(it.contractQty * it.unitPrice, it.installedQty * it.unitPrice)
      )
    );
  }, [activeJob]);

  const allWorkChartEntries = useMemo(() => {
    const manualEntries = jobSummaries.map(
      ({ job, contractVal, sumInstalled, net, realPct, diffPct }) => ({
        key: `manual:${job.id}`,
        source: 'manual' as const,
        jobId: job.id,
        spbj: undefined as SpbjContract | undefined,
        name: job.jobName,
        subtitle: [job.spbjNumber, job.location].filter(Boolean).join(' · '),
        contractVal,
        installedVal: sumInstalled,
        net,
        realPct,
        diffPct,
        itemCount: job.items.length,
      })
    );

    const linkedSpbjIds = new Set(
      calculations.map((c) => c.spbjId).filter((v): v is string => Boolean(v))
    );
    const linkedSpbjNumbers = new Set(
      calculations
        .map((c) => c.spbjNumber?.trim().toLowerCase())
        .filter((v): v is string => Boolean(v))
    );

    const spbjEntries = spbjList
      .filter(
        (s) =>
          !linkedSpbjIds.has(s.id) &&
          !linkedSpbjNumbers.has(s.spbjNumber.trim().toLowerCase())
      )
      .map((spbj) => {
        const matchingBoq = boqItems.filter((b) => b.spbjId === spbj.id);
        const boqContract = matchingBoq.reduce(
          (sum, b) => sum + (b.totalPrice || b.contractVolume * b.unitPrice),
          0
        );
        const boqRealized = matchingBoq.reduce(
          (sum, b) => sum + (b.realizedPrice || b.realizedVolume * b.unitPrice),
          0
        );
        const spbjContractNum = parseContractValueString(spbj.contractValue);
        const contractVal = boqContract > 0 ? boqContract : spbjContractNum;
        const installedVal = boqRealized;
        const net = installedVal - contractVal;
        const realPct =
          contractVal > 0
            ? (installedVal / contractVal) * 100
            : installedVal > 0
            ? 100
            : 0;
        const diffPct =
          contractVal > 0 ? (net / contractVal) * 100 : installedVal > 0 ? 100 : 0;

        return {
          key: `spbj:${spbj.id}`,
          source: 'spbj' as const,
          jobId: undefined as string | undefined,
          spbj,
          name: spbj.projectName,
          subtitle: `${spbj.spbjNumber} · ${spbj.up3Name} · ${
            matchingBoq.length > 0 ? `${matchingBoq.length} item BOQ` : 'SPBJ Kontrak'
          }`,
          contractVal,
          installedVal,
          net,
          realPct,
          diffPct,
          itemCount: matchingBoq.length,
        };
      });

    return [...manualEntries, ...spbjEntries];
  }, [jobSummaries, calculations, spbjList, boqItems]);

  const visibleJobChartEntries = useMemo(() => {
    return chartScope === 'manual'
      ? allWorkChartEntries.filter((e) => e.source === 'manual')
      : allWorkChartEntries;
  }, [allWorkChartEntries, chartScope]);

  const allJobsDiagramStats = useMemo(() => {
    let totalContract = 0;
    let totalInstalled = 0;
    let totalSurplusOnly = 0;
    let totalDeviationOnly = 0;
    let surplusJobs = 0;
    let deviationJobs = 0;
    let matchJobs = 0;
    let maxAbsRp = 1;
    let maxAbsPct = 10;
    let maxBarVal = 1;

    visibleJobChartEntries.forEach((entry) => {
      totalContract += entry.contractVal;
      totalInstalled += entry.installedVal;
      if (entry.net > 0.5) {
        totalSurplusOnly += entry.net;
        surplusJobs += 1;
      } else if (entry.net < -0.5) {
        totalDeviationOnly += Math.abs(entry.net);
        deviationJobs += 1;
      } else {
        matchJobs += 1;
      }
      maxAbsRp = Math.max(maxAbsRp, Math.abs(entry.net));
      maxAbsPct = Math.max(maxAbsPct, Math.min(200, Math.abs(entry.diffPct)));
      maxBarVal = Math.max(maxBarVal, entry.contractVal, entry.installedVal);
    });

    const totalNet = totalInstalled - totalContract;
    const totalDiffPct =
      totalContract > 0 ? (totalNet / totalContract) * 100 : 0;

    return {
      totalContract,
      totalInstalled,
      totalSurplusOnly,
      totalDeviationOnly,
      totalNet,
      totalDiffPct,
      surplusJobs,
      deviationJobs,
      matchJobs,
      maxAbsRp,
      maxAbsPct,
      maxBarVal,
    };
  }, [visibleJobChartEntries]);

  const activeItemsDiagramStats = useMemo(() => {
    if (!activeJob || activeJob.items.length === 0) {
      return { maxAbsRp: 1, maxAbsPct: 10 };
    }
    let maxAbsRp = 1;
    let maxAbsPct = 10;
    activeJob.items.forEach((it) => {
      const cVal = it.contractQty * it.unitPrice;
      const iVal = it.installedQty * it.unitPrice;
      const diff = iVal - cVal;
      const pct = calcItemPercentages(cVal, iVal);
      maxAbsRp = Math.max(maxAbsRp, Math.abs(diff));
      maxAbsPct = Math.max(maxAbsPct, Math.min(200, Math.abs(pct.diffPct)));
    });
    return { maxAbsRp, maxAbsPct };
  }, [activeJob]);

  const filteredItems = useMemo(() => {
    if (!activeJob) return [];
    const q = searchTerm.trim().toLowerCase();
    return activeJob.items.filter((it) => {
      const diff = it.installedQty * it.unitPrice - it.contractQty * it.unitPrice;
      const matchesStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'SURPLUS' && diff > 0.5) ||
        (statusFilter === 'DEVIASI' && diff < -0.5) ||
        (statusFilter === 'SESUAI' && Math.abs(diff) <= 0.5);

      const matchesSearch =
        !q ||
        it.materialName.toLowerCase().includes(q) ||
        it.category.toLowerCase().includes(q) ||
        (it.itemCode || '').toLowerCase().includes(q) ||
        (it.notes || '').toLowerCase().includes(q);

      return matchesStatus && matchesSearch;
    });
  }, [activeJob, searchTerm, statusFilter]);

  // Helper to save modified activeJob
  const saveActiveJob = (updated: ManualJobCalculation) => {
    onUpsertCalculation({
      ...updated,
      updatedAt: new Date().toISOString().split('T')[0],
    });
  };

  // Connect or switch No. SPBJ from Daftar SPBJ directly on active job
  const handleConnectSpbjDirect = (spbjId: string) => {
    if (!activeJob) return;
    if (!spbjId) {
      saveActiveJob({
        ...activeJob,
        spbjId: '',
        spbjNumber: '',
      });
      notify('Koneksi No. SPBJ dilepas.');
      return;
    }
    const spbj = spbjList.find((s) => s.id === spbjId);
    if (!spbj) return;
    const spbjContractNum = parseContractValueString(spbj.contractValue);
    saveActiveJob({
      ...activeJob,
      spbjId: spbj.id,
      spbjNumber: spbj.spbjNumber,
      location: activeJob.location || spbj.up3Name,
      manualContractValue:
        activeJob.contractMode === 'manual_override' && activeJob.manualContractValue === 0 && spbjContractNum > 0
          ? spbjContractNum
          : activeJob.manualContractValue,
    });
    notify(`Terhubung ke No. SPBJ: ${spbj.spbjNumber}`);
  };

  // Inline table cell numeric update
  const handleInlineItemChange = (
    itemId: string,
    field: 'unitPrice' | 'contractQty' | 'installedQty',
    rawVal: string
  ) => {
    if (!activeJob) return;
    const num = Math.max(0, Number(rawVal) || 0);
    const nextItems = activeJob.items.map((it) =>
      it.id === itemId ? { ...it, [field]: num } : it
    );
    saveActiveJob({ ...activeJob, items: nextItems });
  };

  // Open Job Modal (Add or Edit)
  const openCreateJobModal = () => {
    setEditingJobMeta(null);
    setJobNameInput('');
    setJobSpbjIdInput('');
    setJobLocationInput('');
    setJobContractModeInput('auto_items');
    setJobManualContractInput('0');
    setJobNotesInput('');
    setImportBoqOnCreate(true);
    setIsJobModalOpen(true);
  };

  const openEditJobModal = (job: ManualJobCalculation) => {
    setEditingJobMeta(job);
    setJobNameInput(job.jobName);
    setJobSpbjIdInput(job.spbjId || '');
    setJobLocationInput(job.location || '');
    setJobContractModeInput(job.contractMode);
    setJobManualContractInput(String(job.manualContractValue || 0));
    setJobNotesInput(job.notes || '');
    setImportBoqOnCreate(false);
    setIsJobModalOpen(true);
  };

  const handleSelectSpbjInModal = (spbjId: string) => {
    setJobSpbjIdInput(spbjId);
    const spbj = spbjList.find((s) => s.id === spbjId);
    if (spbj) {
      if (!jobNameInput.trim()) {
        setJobNameInput(spbj.projectName);
      }
      if (!jobLocationInput.trim()) {
        setJobLocationInput(spbj.up3Name);
      }
      const parsedVal = parseContractValueString(spbj.contractValue);
      if (parsedVal > 0) {
        setJobManualContractInput(String(parsedVal));
      }
    }
  };

  const handleSubmitJobModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobNameInput.trim()) return;

    const linkedSpbj = spbjList.find((s) => s.id === jobSpbjIdInput);
    const manualVal = Math.max(0, Number(jobManualContractInput) || 0);

    if (editingJobMeta) {
      const updated: ManualJobCalculation = {
        ...editingJobMeta,
        jobName: jobNameInput.trim(),
        spbjId: linkedSpbj?.id || '',
        spbjNumber: linkedSpbj?.spbjNumber || '',
        location: jobLocationInput.trim(),
        contractMode: jobContractModeInput,
        manualContractValue: manualVal,
        notes: jobNotesInput.trim(),
        updatedAt: new Date().toISOString().split('T')[0],
      };
      onUpsertCalculation(updated);
      setIsJobModalOpen(false);
      notify('Data pekerjaan diperbarui.');
      return;
    }

    // Creating new job calculation
    let initialItems: ManualCalcMaterialItem[] = [];
    if (linkedSpbj && importBoqOnCreate) {
      const matchingBoq = boqItems.filter((b) => b.spbjId === linkedSpbj.id);
      initialItems = matchingBoq.map((b, idx) => ({
        id: `MCI-${Date.now()}-${idx}`,
        itemCode: b.itemCode,
        category: b.category,
        materialName: b.materialOrWork,
        unit: b.unit,
        unitPrice: b.unitPrice,
        contractQty: b.contractVolume,
        installedQty: b.realizedVolume,
        notes: 'Diimpor dari BOQ kontrak',
      }));
    }

    const newJob: ManualJobCalculation = {
      id: `MCALC-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      jobName: jobNameInput.trim(),
      spbjId: linkedSpbj?.id || '',
      spbjNumber: linkedSpbj?.spbjNumber || '',
      location: jobLocationInput.trim(),
      contractMode: jobContractModeInput,
      manualContractValue: manualVal,
      updatedAt: new Date().toISOString().split('T')[0],
      createdBy: currentUser?.name || 'Estimator ME',
      notes: jobNotesInput.trim(),
      items: initialItems,
    };

    onUpsertCalculation(newJob);
    setSelectedJobId(newJob.id);
    setIsJobModalOpen(false);
    notify(
      initialItems.length > 0
        ? `Pekerjaan baru dibuat dengan ${initialItems.length} item dari BOQ.`
        : 'Pekerjaan baru berhasil dibuat.'
    );
  };

  // Item Add / Edit Modal
  const openAddItemModal = () => {
    setEditingItem(null);
    setItemCodeInput('');
    setItemCategoryInput('MDU JTM');
    setItemNameInput('');
    setItemUnitInput('btg');
    setItemUnitPriceInput('0');
    setItemContractQtyInput('0');
    setItemInstalledQtyInput('0');
    setItemNotesInput('');
    setIsItemModalOpen(true);
  };

  const openEditItemModal = (item: ManualCalcMaterialItem) => {
    setEditingItem(item);
    setItemCodeInput(item.itemCode || '');
    setItemCategoryInput(item.category || 'MDU JTM');
    setItemNameInput(item.materialName);
    setItemUnitInput(item.unit || 'btg');
    setItemUnitPriceInput(String(item.unitPrice));
    setItemContractQtyInput(String(item.contractQty));
    setItemInstalledQtyInput(String(item.installedQty));
    setItemNotesInput(item.notes || '');
    setIsItemModalOpen(true);
  };

  const handleSubmitItemModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeJob || !itemNameInput.trim()) return;

    const parsedUnitPrice = Math.max(0, Number(itemUnitPriceInput) || 0);
    const parsedContractQty = Math.max(0, Number(itemContractQtyInput) || 0);
    const parsedInstalledQty = Math.max(0, Number(itemInstalledQtyInput) || 0);

    if (editingItem) {
      const updatedItems = activeJob.items.map((it) =>
        it.id === editingItem.id
          ? {
              ...it,
              itemCode: itemCodeInput.trim(),
              category: itemCategoryInput.trim() || 'Material',
              materialName: itemNameInput.trim(),
              unit: itemUnitInput.trim() || 'unit',
              unitPrice: parsedUnitPrice,
              contractQty: parsedContractQty,
              installedQty: parsedInstalledQty,
              notes: itemNotesInput.trim(),
            }
          : it
      );
      saveActiveJob({ ...activeJob, items: updatedItems });
      setIsItemModalOpen(false);
      notify('Item material berhasil diperbarui.');
      return;
    }

    const newItem: ManualCalcMaterialItem = {
      id: `MCI-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      itemCode: itemCodeInput.trim(),
      category: itemCategoryInput.trim() || 'Material',
      materialName: itemNameInput.trim(),
      unit: itemUnitInput.trim() || 'unit',
      unitPrice: parsedUnitPrice,
      contractQty: parsedContractQty,
      installedQty: parsedInstalledQty,
      notes: itemNotesInput.trim(),
    };

    saveActiveJob({ ...activeJob, items: [...activeJob.items, newItem] });
    setIsItemModalOpen(false);
    notify('Material baru ditambahkan ke perhitungan.');
  };

  const handleDeleteMaterialItem = (itemId: string) => {
    if (!activeJob) return;
    const nextItems = activeJob.items.filter((it) => it.id !== itemId);
    saveActiveJob({ ...activeJob, items: nextItems });
    notify('Item material dihapus.');
  };

  const handleCreateCalculationFromSpbj = (spbj: SpbjContract) => {
    const matchingBoq = boqItems.filter((b) => b.spbjId === spbj.id);
    const initialItems: ManualCalcMaterialItem[] = matchingBoq.map((b, idx) => ({
      id: `MCI-${Date.now()}-${idx}`,
      itemCode: b.itemCode,
      category: b.category,
      materialName: b.materialOrWork,
      unit: b.unit,
      unitPrice: b.unitPrice,
      contractQty: b.contractVolume,
      installedQty: b.realizedVolume,
      notes: 'Diimpor dari BOQ kontrak',
    }));
    const parsedContract = parseContractValueString(spbj.contractValue);
    const newJob: ManualJobCalculation = {
      id: `MCALC-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      jobName: spbj.projectName,
      spbjId: spbj.id,
      spbjNumber: spbj.spbjNumber,
      location: spbj.up3Name,
      contractMode: initialItems.length > 0 ? 'auto_items' : 'manual_override',
      manualContractValue: parsedContract,
      updatedAt: new Date().toISOString().split('T')[0],
      createdBy: currentUser?.name || 'Estimator ME',
      notes: spbj.scopeOfWork || 'Perhitungan deviasi & surplus SPBJ',
      items: initialItems,
    };
    onUpsertCalculation(newJob);
    setSelectedJobId(newJob.id);
    notify(`Perhitungan ${spbj.spbjNumber} dibuka dengan ${initialItems.length} item BOQ.`);
  };

  const handleImportBoqToActiveJob = () => {
    if (!activeJob || !importSourceSpbjId) return;
    const sourceItems = boqItems.filter((b) => b.spbjId === importSourceSpbjId);
    if (sourceItems.length === 0) {
      notify('Tidak ada item BOQ pada SPBJ tersebut.');
      return;
    }
    const existingCodes = new Set(
      activeJob.items.map((it) => `${it.itemCode || ''}::${it.materialName.toLowerCase()}`)
    );
    const additions: ManualCalcMaterialItem[] = sourceItems
      .filter((b) => !existingCodes.has(`${b.itemCode}::${b.materialOrWork.toLowerCase()}`))
      .map((b, idx) => ({
        id: `MCI-${Date.now()}-${idx}`,
        itemCode: b.itemCode,
        category: b.category,
        materialName: b.materialOrWork,
        unit: b.unit,
        unitPrice: b.unitPrice,
        contractQty: b.contractVolume,
        installedQty: b.realizedVolume,
        notes: 'Impor dari BOQ',
      }));

    if (additions.length === 0) {
      notify('Semua item BOQ dari SPBJ ini sudah ada dalam daftar.');
      setIsImportBoqOpen(false);
      return;
    }

    saveActiveJob({ ...activeJob, items: [...activeJob.items, ...additions] });
    setIsImportBoqOpen(false);
    notify(`${additions.length} item BOQ berhasil diimpor.`);
  };

  // Export PDF (Desktop & Android compatible)
  const handleDownloadPdf = async () => {
    if (!activeJob) return;
    setIsExportingPdf(true);
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();
      const margin = 12;

      // Header Banner
      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, pageWidth, 25, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13.5);
      doc.text('PERHITUNGAN MANUAL PEKERJAAN (DEVIASI & SURPLUS MATERIAL)', pageWidth / 2, 10, {
        align: 'center',
      });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(226, 232, 240);
      doc.text(
        `PT SAPTA MANUNGGAL KARYA | Pekerjaan: ${activeJob.jobName}`,
        pageWidth / 2,
        16,
        { align: 'center' }
      );
      doc.text(
        `${activeJob.spbjNumber ? `No. SPBJ: ${activeJob.spbjNumber} | ` : ''}Update: ${activeJob.updatedAt} | Acuan: ${
          activeJob.contractMode === 'manual_override'
            ? 'Nilai Kontrak Manual/SPBJ'
            : 'Total Harga Item Kontrak'
        }`,
        pageWidth / 2,
        21.2,
        { align: 'center' }
      );

      // Summary 4-Column Box
      const boxY = 29;
      const boxGap = 4;
      const boxW = (pageWidth - margin * 2 - boxGap * 3) / 4;
      const netIsSurplus = summary.netVariance >= 0;
      const boxes = [
        {
          label: 'NILAI KONTRAK ACUAN',
          value: formatRupiah(summary.effectiveContractValue),
          bg: [239, 246, 255] as [number, number, number],
          fg: [30, 58, 138] as [number, number, number],
        },
        {
          label: `TOTAL TERPASANG (${summary.realizationPct.toFixed(1)}%)`,
          value: `${formatRupiah(summary.sumInstalledItems)} (${summary.realizationPct.toFixed(2)}%)`,
          bg: [248, 250, 252] as [number, number, number],
          fg: [15, 23, 42] as [number, number, number],
        },
        {
          label: 'SURPLUS (+) / DEVIASI (-) ITEM',
          value: `+${formatRupiah(summary.totalSurplusItems)} / -${formatRupiah(summary.totalDeviationItems)}`,
          bg: [255, 251, 235] as [number, number, number],
          fg: [146, 64, 14] as [number, number, number],
        },
        {
          label:
            summary.netVariance > 0
              ? 'NETTO SURPLUS KESELURUHAN (+)'
              : summary.netVariance < 0
              ? 'NETTO DEVIASI KESELURUHAN (-)'
              : 'SESUAI KONTRAK (100%)',
          value: `${formatSignedRupiah(summary.netVariance)} (${summary.variancePct >= 0 ? '+' : ''}${summary.variancePct.toFixed(2)}%)`,
          bg: (netIsSurplus ? [236, 253, 245] : [254, 242, 242]) as [number, number, number],
          fg: (netIsSurplus ? [6, 95, 70] : [153, 27, 27]) as [number, number, number],
        },
      ];

      boxes.forEach((b, i) => {
        const bx = margin + i * (boxW + boxGap);
        doc.setFillColor(...b.bg);
        doc.setDrawColor(203, 213, 225);
        doc.roundedRect(bx, boxY, boxW, 15, 1.5, 1.5, 'FD');
        doc.setTextColor(71, 85, 105);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.5);
        doc.text(b.label, bx + 2.5, boxY + 5);
        doc.setTextColor(...b.fg);
        doc.setFontSize(8);
        doc.text(b.value, bx + 2.5, boxY + 11.5);
      });

      const tableRows = activeJob.items.map((it, idx) => {
        const cTotal = it.contractQty * it.unitPrice;
        const iTotal = it.installedQty * it.unitPrice;
        const qtyDiff = it.installedQty - it.contractQty;
        const priceDiff = iTotal - cTotal;
        const pct = calcItemPercentages(cTotal, iTotal);
        const statusText =
          priceDiff > 0.5 ? 'SURPLUS (+)' : priceDiff < -0.5 ? 'DEVIASI (-)' : 'SESUAI';
        return [
          String(idx + 1),
          `${it.materialName}${it.notes ? `\n(${it.notes})` : ''}`,
          it.unit,
          formatRupiah(it.unitPrice),
          formatNumber(it.contractQty),
          formatRupiah(cTotal),
          formatNumber(it.installedQty),
          formatRupiah(iTotal),
          `${qtyDiff > 0 ? '+' : ''}${formatNumber(qtyDiff)}`,
          formatSignedRupiah(priceDiff),
          `${pct.realLabel}\n(${pct.diffLabel})`,
          statusText,
        ];
      });

      autoTable(doc, {
        startY: boxY + 19,
        margin: { left: margin, right: margin },
        head: [
          [
            'NO',
            'URAIAN MATERIAL / PEKERJAAN',
            'SAT',
            'HARGA SATUAN',
            'VOL KONTRAK',
            'JML HARGA KONTRAK',
            'VOL TERPASANG',
            'JML HARGA TERPASANG',
            'SELISIH VOL',
            'DEVIASI / SURPLUS (RP)',
            '% ITEM',
            'STATUS',
          ],
        ],
        body: tableRows,
        foot: [
          [
            '',
            'TOTAL KESELURUHAN',
            '',
            '',
            '',
            formatRupiah(summary.sumContractItems),
            '',
            formatRupiah(summary.sumInstalledItems),
            '',
            formatSignedRupiah(summary.sumInstalledItems - summary.sumContractItems),
            `${summary.realizationPct.toFixed(1)}%\n(${summary.variancePct >= 0 ? '+' : ''}${summary.variancePct.toFixed(1)}%)`,
            summary.netVariance > 0.5
              ? 'SURPLUS'
              : summary.netVariance < -0.5
              ? 'DEVIASI'
              : 'SESUAI',
          ],
        ],
        theme: 'grid',
        headStyles: {
          fillColor: [30, 58, 138],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 6.5,
          halign: 'center',
          valign: 'middle',
        },
        footStyles: {
          fillColor: [241, 245, 249],
          textColor: [15, 23, 42],
          fontStyle: 'bold',
          fontSize: 7,
        },
        styles: {
          fontSize: 6.8,
          cellPadding: 1.8,
          lineColor: [203, 213, 225],
          lineWidth: 0.2,
          valign: 'middle',
        },
        columnStyles: {
          0: { halign: 'center', cellWidth: 7 },
          1: { cellWidth: 48 },
          2: { halign: 'center', cellWidth: 10 },
          3: { halign: 'right', cellWidth: 23 },
          4: { halign: 'right', cellWidth: 17 },
          5: { halign: 'right', cellWidth: 27 },
          6: { halign: 'right', cellWidth: 17 },
          7: { halign: 'right', cellWidth: 27 },
          8: { halign: 'right', cellWidth: 16 },
          9: { halign: 'right', cellWidth: 27 },
          10: { halign: 'center', cellWidth: 21 },
          11: { halign: 'center', cellWidth: 19 },
        },
        didParseCell: (data) => {
          if (
            (data.section === 'body' || data.section === 'foot') &&
            (data.column.index === 9 || data.column.index === 10 || data.column.index === 11)
          ) {
            const raw = String(data.cell.raw || '');
            if (raw.includes('(+') || raw.startsWith('+') || raw.includes('SURPLUS')) {
              data.cell.styles.textColor = [5, 150, 105];
              data.cell.styles.fontStyle = 'bold';
            } else if (raw.includes('(-') || raw.startsWith('-') || raw.includes('DEVIASI')) {
              data.cell.styles.textColor = [220, 38, 38];
              data.cell.styles.fontStyle = 'bold';
            }
          }
        },
      });

      const safeName = activeJob.jobName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
        .slice(0, 48);
      const finalFileName = `perhitungan_${safeName || 'pekerjaan'}_${new Date().toISOString().split('T')[0]}.pdf`;

      const result = await exportPdfCrossPlatform(doc, finalFileName, { suppressGlobalSheet: true });
      setReadyPdf((prev) => {
        if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
        return result;
      });
      setShowInlinePreview(false);
      if (result.needsManualFallback) {
        setShowPdfModal(true);
        notify('PDF Perhitungan siap diunduh / dibagikan.');
      } else {
        notify('File PDF Perhitungan Manual berhasil diunduh.');
      }
    } catch (err) {
      console.error('Export PDF manual calc failed:', err);
      notify('Gagal membuat file PDF.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="space-y-4 pb-10">
      {/* Toast Notice */}
      {statusNotice && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-3 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border border-slate-700 dark:border-slate-300 px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold">
          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>{statusNotice}</span>
          {readyPdf && (
            <button
              type="button"
              onClick={() => setShowPdfModal(true)}
              className="px-2.5 py-1 rounded-lg bg-slate-700 dark:bg-slate-200 hover:opacity-90 text-[11px] font-semibold cursor-pointer"
            >
              Opsi HP / Bagikan
            </button>
          )}
        </div>
      )}

      {/* Compact Neutral Header & Selector Workspace */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4 space-y-3 print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                Perhitungan Manual Deviasi &amp; Surplus Kontrak
              </h1>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                · {calculations.length} pekerjaan tersimpan
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Perbandingan nilai kontrak acuan terhadap material terpasang per pekerjaan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-0.5 rounded-lg text-xs font-medium">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-2.5 py-1.5 rounded-md transition-colors cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Tabel
              </button>
              <button
                type="button"
                onClick={() => setViewMode('live-paper')}
                className={`px-2.5 py-1.5 rounded-md transition-colors flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'live-paper'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Live Paper</span>
              </button>
            </div>

            {activeJob && (
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={isExportingPdf}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 font-semibold rounded-lg text-xs transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isExportingPdf ? 'Menyusun...' : 'PDF'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={openCreateJobModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 font-semibold rounded-lg text-xs transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Pekerjaan Baru</span>
            </button>
          </div>
        </div>

        {activeJob && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 pt-2.5 border-t border-slate-200 dark:border-slate-800 items-end">
            {/* Pekerjaan Selector */}
            <div className="lg:col-span-5 min-w-0">
              <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                Pekerjaan Aktif
              </label>
              <div className="flex items-center gap-1.5">
                <select
                  value={activeJob.id}
                  onChange={(e) => setSelectedJobId(e.target.value)}
                  className="flex-1 min-w-0 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-slate-500"
                >
                  {jobSummaries.map(({ job, net }) => (
                    <option key={job.id} value={job.id}>
                      {job.jobName} ({net >= 0 ? 'Surplus ' : 'Deviasi '}
                      {formatSignedRupiah(net)})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => openEditJobModal(activeJob)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-medium cursor-pointer shrink-0"
                  title="Edit Informasi Pekerjaan"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteJobId(activeJob.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-600 hover:text-rose-600 dark:text-slate-300 dark:hover:text-rose-400 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-medium cursor-pointer shrink-0"
                  title="Hapus Pekerjaan Ini"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* SPBJ Selector */}
            <div className="lg:col-span-4 min-w-0">
              <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                Koneksi No. SPBJ ({spbjList.length})
              </label>
              <div className="flex items-center gap-1.5">
                <select
                  value={linkedSpbjFromList?.id || activeJob.spbjId || ''}
                  onChange={(e) => handleConnectSpbjDirect(e.target.value)}
                  className="flex-1 min-w-0 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:border-slate-500"
                >
                  <option value="">-- Tanpa SPBJ --</option>
                  {spbjList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.spbjNumber} — {s.projectName} ({s.contractValue})
                    </option>
                  ))}
                </select>
                {linkedSpbjFromList && (
                  <button
                    type="button"
                    onClick={() => {
                      const val = parseContractValueString(linkedSpbjFromList.contractValue);
                      if (val > 0) {
                        saveActiveJob({
                          ...activeJob,
                          contractMode: 'manual_override',
                          manualContractValue: val,
                        });
                        notify(
                          `Acuan nilai kontrak diset ke ${linkedSpbjFromList.contractValue} dari SPBJ.`
                        );
                      }
                    }}
                    className="px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg text-[11px] font-semibold cursor-pointer shrink-0"
                    title="Gunakan nilai kontrak dari SPBJ sebagai acuan"
                  >
                    Pakai SPBJ
                  </button>
                )}
              </div>
            </div>

            {/* Acuan Kontrak */}
            <div className="lg:col-span-3 min-w-0">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Acuan Kontrak
                </span>
                <div className="flex bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-0.5 rounded-md text-[10px] font-semibold">
                  <button
                    type="button"
                    onClick={() =>
                      saveActiveJob({ ...activeJob, contractMode: 'auto_items' })
                    }
                    className={`px-2 py-0.5 rounded cursor-pointer transition-colors ${
                      activeJob.contractMode === 'auto_items'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Otomatis
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      saveActiveJob({
                        ...activeJob,
                        contractMode: 'manual_override',
                        manualContractValue:
                          activeJob.manualContractValue || summary.sumContractItems,
                      })
                    }
                    className={`px-2 py-0.5 rounded cursor-pointer transition-colors ${
                      activeJob.contractMode === 'manual_override'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Manual Rp
                  </button>
                </div>
              </div>

              {activeJob.contractMode === 'manual_override' ? (
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    Rp
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={activeJob.manualContractValue}
                    onChange={(e) =>
                      saveActiveJob({
                        ...activeJob,
                        manualContractValue: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-mono font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-slate-500"
                  />
                </div>
              ) : (
                <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs font-mono font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-between">
                  <span className="text-[10px] font-sans text-slate-500 dark:text-slate-400">
                    Total Item
                  </span>
                  <span>{formatRupiah(summary.sumContractItems)}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {activeJob &&
          (linkedSpbjFromList?.spbjNumber ||
            activeJob.spbjNumber ||
            activeJob.location ||
            activeJob.notes) && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800/70">
              {(linkedSpbjFromList?.spbjNumber || activeJob.spbjNumber) && (
                <span>
                  SPBJ:{' '}
                  <strong className="font-mono text-slate-700 dark:text-slate-200">
                    {linkedSpbjFromList?.spbjNumber || activeJob.spbjNumber}
                  </strong>
                  {linkedSpbjFromList ? ` (${linkedSpbjFromList.contractValue})` : ''}
                </span>
              )}
              {activeJob.location && (
                <span>
                  Lokasi: <strong className="text-slate-700 dark:text-slate-200">{activeJob.location}</strong>
                </span>
              )}
              {activeJob.notes && (
                <span>
                  Catatan: <span className="text-slate-600 dark:text-slate-300">{activeJob.notes}</span>
                </span>
              )}
            </div>
          )}
      </div>

      {/* Empty State when no jobs exist */}
      {!activeJob ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-3">
          <Calculator className="w-10 h-10 text-slate-400 mx-auto" />
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Belum Ada Perhitungan Pekerjaan
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Buat dokumen perhitungan manual untuk menghitung deviasi atau surplus nilai kontrak berdasarkan material terpasang.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateJobModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 font-semibold rounded-lg text-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Buat Perhitungan Pertama</span>
          </button>
        </div>
      ) : (
        <>
          {/* 4 Compact Neutral Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 print:hidden">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                <span className="font-semibold uppercase tracking-wider">Nilai Kontrak Acuan</span>
                <FileSpreadsheet className="w-3.5 h-3.5 text-slate-400" />
              </div>
              <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {formatRupiah(summary.effectiveContractValue)}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                {activeJob.contractMode === 'manual_override'
                  ? `Manual (Item: ${formatRupiah(summary.sumContractItems)})`
                  : `Akumulasi ${activeJob.items.length} item kontrak`}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                <span className="font-semibold uppercase tracking-wider">Material Terpasang</span>
                <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
                  {summary.realizationPct.toFixed(2)}%
                </span>
              </div>
              <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {formatRupiah(summary.sumInstalledItems)}
              </div>
              <div className="mt-2 flex items-center gap-2">
                <div className="flex-1 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      summary.realizationPct >= 100
                        ? 'bg-emerald-600 dark:bg-emerald-500'
                        : 'bg-slate-700 dark:bg-slate-300'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(0, summary.realizationPct))}%` }}
                  />
                </div>
                <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  Realisasi
                </span>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                <span className="font-semibold uppercase tracking-wider">Surplus vs Deviasi Item</span>
                <Scale className="w-3.5 h-3.5 text-slate-400" />
              </div>
              <div className="space-y-1 mt-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600 dark:text-slate-300 font-medium">
                    Surplus ({summary.surplusCount})
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                    +{formatRupiah(summary.totalSurplusItems)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600 dark:text-slate-300 font-medium">
                    Deviasi ({summary.deviationCount})
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-rose-600 dark:text-rose-400">
                    -{formatRupiah(summary.totalDeviationItems)}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                <span className="font-semibold uppercase tracking-wider">
                  {summary.netVariance > 0.5
                    ? 'Netto Surplus (+)'
                    : summary.netVariance < -0.5
                    ? 'Netto Deviasi (-)'
                    : 'Sesuai Kontrak'}
                </span>
                <span
                  className={`font-mono font-bold text-xs ${
                    summary.netVariance > 0.5
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : summary.netVariance < -0.5
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {summary.variancePct >= 0 ? '+' : ''}
                  {summary.variancePct.toFixed(2)}%
                </span>
              </div>
              <div
                className={`text-lg sm:text-xl font-bold font-mono tabular-nums flex items-center gap-1.5 ${
                  summary.netVariance > 0.5
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : summary.netVariance < -0.5
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {summary.netVariance > 0.5 ? (
                  <TrendingUp className="w-4 h-4 shrink-0" />
                ) : summary.netVariance < -0.5 ? (
                  <TrendingDown className="w-4 h-4 shrink-0" />
                ) : null}
                <span>{formatSignedRupiah(summary.netVariance)}</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex items-center justify-between">
                <span>Persentase Keseluruhan</span>
                <strong className="font-mono text-slate-800 dark:text-slate-200">
                  {summary.realizationPct.toFixed(2)}%
                </strong>
              </p>
            </div>
          </div>

          {/* Interactive Diverging & Comparison Bar Diagram (Include Semua Pekerjaan) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden print:hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-950/60">
              <div className="flex items-center gap-2 min-w-0">
                <BarChart3 className="w-4 h-4 text-slate-600 dark:text-slate-300 shrink-0" />
                <h2 className="text-xs font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider truncate">
                  Diagram Batang Surplus &amp; Deviasi Semua Pekerjaan
                </h2>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 hidden lg:inline">
                  {chartTab === 'jobs'
                    ? `(${visibleJobChartEntries.length} pekerjaan · kiri Deviasi (-), kanan Surplus (+))`
                    : `(${activeJob.items.length} item pada ${activeJob.jobName})`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {/* Tab: Semua Pekerjaan vs Item Aktif */}
                <div className="flex bg-slate-200/70 dark:bg-slate-800 p-0.5 rounded-lg text-[11px] font-medium">
                  <button
                    type="button"
                    onClick={() => setChartTab('jobs')}
                    className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                      chartTab === 'jobs'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Semua Pekerjaan ({allWorkChartEntries.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartTab('items')}
                    className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                      chartTab === 'items'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Item Aktif ({activeJob.items.length})
                  </button>
                </div>

                {/* Scope toggle for Semua Pekerjaan */}
                {chartTab === 'jobs' && (
                  <div className="flex bg-slate-200/70 dark:bg-slate-800 p-0.5 rounded-lg text-[11px] font-medium">
                    <button
                      type="button"
                      onClick={() => setChartScope('all')}
                      className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                        chartScope === 'all'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold shadow-2xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Manual + SPBJ
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartScope('manual')}
                      className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                        chartScope === 'manual'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold shadow-2xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Manual ({jobSummaries.length})
                    </button>
                  </div>
                )}

                {/* Style: Diverging Surplus/Deviasi vs Kontrak vs Terpasang */}
                <div className="flex bg-slate-200/70 dark:bg-slate-800 p-0.5 rounded-lg text-[11px] font-medium">
                  <button
                    type="button"
                    onClick={() => setChartStyle('diverging')}
                    className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                      chartStyle === 'diverging'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Surplus / Deviasi
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartStyle('bars')}
                    className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                      chartStyle === 'bars'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Kontrak vs Terpasang
                  </button>
                </div>

                {/* Scale toggle Rp vs % when diverging */}
                {chartStyle === 'diverging' && (
                  <div className="flex bg-slate-200/70 dark:bg-slate-800 p-0.5 rounded-lg text-[11px] font-mono font-semibold">
                    <button
                      type="button"
                      onClick={() => setChartScale('rp')}
                      className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                        chartScale === 'rp'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Rp
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartScale('pct')}
                      className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                        chartScale === 'pct'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      %
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setIsChartExpanded((prev) => !prev)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                  title={isChartExpanded ? 'Sembunyikan diagram' : 'Tampilkan diagram'}
                >
                  {isChartExpanded ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {isChartExpanded && (
              <div className="p-3.5 sm:p-4 space-y-3">
                {/* Summary Strip across all included jobs */}
                {chartTab === 'jobs' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pb-2 border-b border-slate-100 dark:border-slate-800 text-xs">
                    <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 flex items-center justify-between">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                        Surplus ({allJobsDiagramStats.surplusJobs} pek.)
                      </span>
                      <strong className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                        +{formatRupiah(allJobsDiagramStats.totalSurplusOnly)}
                      </strong>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 flex items-center justify-between">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                        Deviasi ({allJobsDiagramStats.deviationJobs} pek.)
                      </span>
                      <strong className="font-mono tabular-nums text-rose-600 dark:text-rose-400">
                        -{formatRupiah(allJobsDiagramStats.totalDeviationOnly)}
                      </strong>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 flex items-center justify-between">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                        Netto Semua Pekerjaan
                      </span>
                      <strong
                        className={`font-mono tabular-nums ${
                          allJobsDiagramStats.totalNet > 0.5
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : allJobsDiagramStats.totalNet < -0.5
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {formatSignedRupiah(allJobsDiagramStats.totalNet)} (
                        {allJobsDiagramStats.totalDiffPct >= 0 ? '+' : ''}
                        {allJobsDiagramStats.totalDiffPct.toFixed(1)}%)
                      </strong>
                    </div>
                  </div>
                )}

                {/* Legend */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  {chartStyle === 'diverging' ? (
                    <div className="flex flex-wrap items-center gap-4">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-2 rounded-xs bg-rose-500 inline-block" />
                        <span>Deviasi (-) · Kiri garis acuan (Kurang dari kontrak)</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-0.5 h-3 bg-slate-500 dark:bg-slate-400 inline-block" />
                        <span>Garis Acuan Kontrak (0)</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-2 rounded-xs bg-emerald-600 dark:bg-emerald-500 inline-block" />
                        <span>Surplus (+) · Kanan garis acuan (Melebihi kontrak)</span>
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-4">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-2 rounded-xs bg-slate-300 dark:bg-slate-600 inline-block" />
                        <span>Nilai Kontrak Acuan</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-2 rounded-xs bg-slate-700 dark:bg-slate-300 inline-block" />
                        <span>Terpasang (Sesuai)</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-2 rounded-xs bg-emerald-600 dark:bg-emerald-500 inline-block" />
                        <span>Surplus (+)</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-2 rounded-xs bg-rose-500 inline-block" />
                        <span>Deviasi (-)</span>
                      </span>
                    </div>
                  )}
                </div>

                {chartTab === 'jobs' ? (
                  chartStyle === 'diverging' ? (
                    <div className="space-y-1.5">
                      {/* Axis Scale Header */}
                      <div className="hidden md:grid md:grid-cols-12 gap-3 px-3 py-1 text-[10px] font-mono font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                        <div className="col-span-4 uppercase font-sans">Pekerjaan</div>
                        <div className="col-span-5 grid grid-cols-3 items-center">
                          <span className="text-left text-rose-600 dark:text-rose-400">
                            ← Deviasi (
                            {chartScale === 'rp'
                              ? `-${formatRupiah(allJobsDiagramStats.maxAbsRp)}`
                              : `-${allJobsDiagramStats.maxAbsPct.toFixed(0)}%`}
                            )
                          </span>
                          <span className="text-center text-slate-700 dark:text-slate-300 font-bold">
                            0 (Acuan)
                          </span>
                          <span className="text-right text-emerald-600 dark:text-emerald-400">
                            Surplus (
                            {chartScale === 'rp'
                              ? `+${formatRupiah(allJobsDiagramStats.maxAbsRp)}`
                              : `+${allJobsDiagramStats.maxAbsPct.toFixed(0)}%`}
                            ) →
                          </span>
                        </div>
                        <div className="col-span-3 text-right uppercase font-sans">
                          Selisih &amp; Status
                        </div>
                      </div>

                      <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                        {visibleJobChartEntries.map((entry) => {
                          const isActive =
                            entry.source === 'manual' && entry.jobId === activeJob.id;
                          const isSurplus = entry.net > 0.5;
                          const isDeviasi = entry.net < -0.5;
                          const rawMagnitude =
                            chartScale === 'rp'
                              ? Math.abs(entry.net) / allJobsDiagramStats.maxAbsRp
                              : Math.min(200, Math.abs(entry.diffPct)) /
                                allJobsDiagramStats.maxAbsPct;
                          const halfBarPct =
                            isSurplus || isDeviasi
                              ? Math.max(3, Math.min(100, rawMagnitude * 100))
                              : 0;

                          return (
                            <div
                              key={entry.key}
                              onClick={() => {
                                if (entry.source === 'manual' && entry.jobId) {
                                  setSelectedJobId(entry.jobId);
                                } else if (entry.spbj) {
                                  handleCreateCalculationFromSpbj(entry.spbj);
                                }
                              }}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  if (entry.source === 'manual' && entry.jobId) {
                                    setSelectedJobId(entry.jobId);
                                  } else if (entry.spbj) {
                                    handleCreateCalculationFromSpbj(entry.spbj);
                                  }
                                }
                              }}
                              className={`grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-3 items-center rounded-lg border px-3 py-2 transition-colors cursor-pointer ${
                                isActive
                                  ? 'bg-slate-50 dark:bg-slate-800/70 border-slate-400 dark:border-slate-600'
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                              }`}
                            >
                              {/* Job Info */}
                              <div className="md:col-span-4 min-w-0">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`w-2 h-2 rounded-full shrink-0 ${
                                      isSurplus
                                        ? 'bg-emerald-600 dark:bg-emerald-500'
                                        : isDeviasi
                                        ? 'bg-rose-500'
                                        : 'bg-slate-400'
                                    }`}
                                  />
                                  <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                    {entry.name}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 mt-0.5 pl-4 text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                  <span className="truncate">{entry.subtitle || 'Manual'}</span>
                                  {entry.source === 'spbj' && (
                                    <span className="font-semibold text-slate-600 dark:text-slate-300 underline shrink-0">
                                      + Hitung
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Diverging Center-Zero Bar */}
                              <div className="md:col-span-5">
                                <div className="relative h-6 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden flex items-center">
                                  {/* Quarter Reference Gridlines */}
                                  <div className="absolute inset-y-0 left-1/4 border-l border-dashed border-slate-200 dark:border-slate-800 pointer-events-none" />
                                  <div className="absolute inset-y-0 left-3/4 border-l border-dashed border-slate-200 dark:border-slate-800 pointer-events-none" />

                                  {/* Left Half: DEVIASI (-) */}
                                  <div className="w-1/2 h-full flex items-center justify-end pr-[1px]">
                                    {isDeviasi && (
                                      <div
                                        className="h-3.5 bg-rose-500 rounded-l-sm transition-all duration-300"
                                        style={{ width: `${halfBarPct}%` }}
                                        title={`Deviasi: ${formatSignedRupiah(entry.net)} (${entry.diffPct.toFixed(1)}%)`}
                                      />
                                    )}
                                  </div>

                                  {/* Center Axis Line (Acuan 0) */}
                                  <div className="w-0.5 h-full bg-slate-400 dark:bg-slate-500 shrink-0 z-10" />

                                  {/* Right Half: SURPLUS (+) */}
                                  <div className="w-1/2 h-full flex items-center justify-start pl-[1px]">
                                    {isSurplus && (
                                      <div
                                        className="h-3.5 bg-emerald-600 dark:bg-emerald-500 rounded-r-sm transition-all duration-300"
                                        style={{ width: `${halfBarPct}%` }}
                                        title={`Surplus: ${formatSignedRupiah(entry.net)} (+${entry.diffPct.toFixed(1)}%)`}
                                      />
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Numeric Readout */}
                              <div className="md:col-span-3 text-left md:text-right font-mono tabular-nums">
                                <div
                                  className={`text-xs font-bold ${
                                    isSurplus
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : isDeviasi
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : 'text-slate-600 dark:text-slate-300'
                                  }`}
                                >
                                  {formatSignedRupiah(entry.net)} ({entry.diffPct >= 0 ? '+' : ''}
                                  {entry.diffPct.toFixed(1)}%)
                                </div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                  Kontrak {formatRupiah(entry.contractVal)} · Terpasang{' '}
                                  {formatRupiah(entry.installedVal)}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                      {visibleJobChartEntries.map((entry) => {
                        const isActive =
                          entry.source === 'manual' && entry.jobId === activeJob.id;
                        const isSurplus = entry.net > 0.5;
                        const isDeviasi = entry.net < -0.5;
                        const contractBarW = Math.max(
                          entry.contractVal > 0 ? 3 : 0,
                          (entry.contractVal / allJobsDiagramStats.maxBarVal) * 100
                        );
                        const installedBarW = Math.max(
                          entry.installedVal > 0 ? 3 : 0,
                          (entry.installedVal / allJobsDiagramStats.maxBarVal) * 100
                        );

                        return (
                          <button
                            key={entry.key}
                            type="button"
                            onClick={() => {
                              if (entry.source === 'manual' && entry.jobId) {
                                setSelectedJobId(entry.jobId);
                              } else if (entry.spbj) {
                                handleCreateCalculationFromSpbj(entry.spbj);
                              }
                            }}
                            className={`w-full text-left rounded-lg border px-3 py-2 transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-slate-50 dark:bg-slate-800/70 border-slate-400 dark:border-slate-600'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                            }`}
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-1.5">
                              <div className="min-w-0 flex items-center gap-2">
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                    isActive
                                      ? 'bg-slate-900 dark:bg-white'
                                      : 'bg-slate-300 dark:bg-slate-700'
                                  }`}
                                />
                                <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                  {entry.name}
                                </span>
                                {entry.source === 'spbj' && (
                                  <span className="text-[10px] text-slate-500 dark:text-slate-400 underline shrink-0">
                                    + Hitung
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono tabular-nums shrink-0">
                                <span className="text-slate-500 dark:text-slate-400">
                                  Kontrak: {formatRupiah(entry.contractVal)}
                                </span>
                                <span className="font-semibold text-slate-800 dark:text-slate-200">
                                  Terpasang: {formatRupiah(entry.installedVal)}
                                </span>
                                <span
                                  className={`font-bold ${
                                    isSurplus
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : isDeviasi
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : 'text-slate-600 dark:text-slate-300'
                                  }`}
                                >
                                  {entry.realPct.toFixed(1)}% ({entry.diffPct >= 0 ? '+' : ''}
                                  {entry.diffPct.toFixed(1)}%) · {formatSignedRupiah(entry.net)}
                                </span>
                              </div>
                            </div>

                            <div className="space-y-1">
                              <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-950 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-slate-300 dark:bg-slate-600 rounded-full transition-all duration-300"
                                  style={{ width: `${Math.min(100, contractBarW)}%` }}
                                />
                              </div>
                              <div className="w-full h-2 bg-slate-100 dark:bg-slate-950 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ${
                                    isSurplus
                                      ? 'bg-emerald-600 dark:bg-emerald-500'
                                      : isDeviasi
                                      ? 'bg-rose-500'
                                      : 'bg-slate-700 dark:bg-slate-300'
                                  }`}
                                  style={{ width: `${Math.min(100, installedBarW)}%` }}
                                />
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )
                ) : activeJob.items.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                    Belum ada item material pada pekerjaan ini.
                  </p>
                ) : chartStyle === 'diverging' ? (
                  <div className="space-y-1.5">
                    <div className="hidden md:grid md:grid-cols-12 gap-3 px-3 py-1 text-[10px] font-mono font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                      <div className="col-span-4 uppercase font-sans">Item Material</div>
                      <div className="col-span-5 grid grid-cols-3 items-center">
                        <span className="text-left text-rose-600 dark:text-rose-400">
                          ← Deviasi (
                          {chartScale === 'rp'
                            ? `-${formatRupiah(activeItemsDiagramStats.maxAbsRp)}`
                            : `-${activeItemsDiagramStats.maxAbsPct.toFixed(0)}%`}
                          )
                        </span>
                        <span className="text-center text-slate-700 dark:text-slate-300 font-bold">
                          0 (Kontrak)
                        </span>
                        <span className="text-right text-emerald-600 dark:text-emerald-400">
                          Surplus (
                          {chartScale === 'rp'
                            ? `+${formatRupiah(activeItemsDiagramStats.maxAbsRp)}`
                            : `+${activeItemsDiagramStats.maxAbsPct.toFixed(0)}%`}
                          ) →
                        </span>
                      </div>
                      <div className="col-span-3 text-right uppercase font-sans">
                        Selisih Item
                      </div>
                    </div>

                    <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                      {activeJob.items.map((it) => {
                        const cVal = it.contractQty * it.unitPrice;
                        const iVal = it.installedQty * it.unitPrice;
                        const diff = iVal - cVal;
                        const isSurplus = diff > 0.5;
                        const isDeviasi = diff < -0.5;
                        const pct = calcItemPercentages(cVal, iVal);
                        const rawMag =
                          chartScale === 'rp'
                            ? Math.abs(diff) / activeItemsDiagramStats.maxAbsRp
                            : Math.min(200, Math.abs(pct.diffPct)) /
                              activeItemsDiagramStats.maxAbsPct;
                        const halfBarPct =
                          isSurplus || isDeviasi
                            ? Math.max(3, Math.min(100, rawMag * 100))
                            : 0;

                        return (
                          <div
                            key={it.id}
                            className="grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-3 items-center rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 bg-slate-50/40 dark:bg-slate-950/40"
                          >
                            <div className="md:col-span-4 min-w-0">
                              <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                {it.materialName}
                              </div>
                              <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                                {formatNumber(it.installedQty)}/{formatNumber(it.contractQty)}{' '}
                                {it.unit}
                              </div>
                            </div>

                            <div className="md:col-span-5">
                              <div className="relative h-6 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden flex items-center">
                                <div className="absolute inset-y-0 left-1/4 border-l border-dashed border-slate-200 dark:border-slate-800 pointer-events-none" />
                                <div className="absolute inset-y-0 left-3/4 border-l border-dashed border-slate-200 dark:border-slate-800 pointer-events-none" />
                                <div className="w-1/2 h-full flex items-center justify-end pr-[1px]">
                                  {isDeviasi && (
                                    <div
                                      className="h-3.5 bg-rose-500 rounded-l-sm"
                                      style={{ width: `${halfBarPct}%` }}
                                    />
                                  )}
                                </div>
                                <div className="w-0.5 h-full bg-slate-400 dark:bg-slate-500 shrink-0 z-10" />
                                <div className="w-1/2 h-full flex items-center justify-start pl-[1px]">
                                  {isSurplus && (
                                    <div
                                      className="h-3.5 bg-emerald-600 dark:bg-emerald-500 rounded-r-sm"
                                      style={{ width: `${halfBarPct}%` }}
                                    />
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="md:col-span-3 text-left md:text-right font-mono tabular-nums">
                              <div
                                className={`text-xs font-bold ${
                                  isSurplus
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : isDeviasi
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {formatSignedRupiah(diff)} ({pct.diffLabel})
                              </div>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                {pct.realLabel} terpasang
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {activeJob.items.map((it) => {
                      const cVal = it.contractQty * it.unitPrice;
                      const iVal = it.installedQty * it.unitPrice;
                      const diff = iVal - cVal;
                      const isSurplus = diff > 0.5;
                      const isDeviasi = diff < -0.5;
                      const pct = calcItemPercentages(cVal, iVal);
                      const cW = Math.max(cVal > 0 ? 3 : 0, (cVal / maxItemBarValue) * 100);
                      const iW = Math.max(iVal > 0 ? 3 : 0, (iVal / maxItemBarValue) * 100);

                      return (
                        <div
                          key={it.id}
                          className="rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 bg-slate-50/40 dark:bg-slate-950/40"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-1.5">
                            <div className="min-w-0 flex items-center gap-2">
                              <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                {it.materialName}
                              </span>
                              <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                                {formatNumber(it.installedQty)}/{formatNumber(it.contractQty)}{' '}
                                {it.unit}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 text-[11px] font-mono tabular-nums shrink-0">
                              <span className="text-slate-500 dark:text-slate-400">
                                Kontrak: {formatRupiah(cVal)}
                              </span>
                              <span className="font-semibold text-slate-800 dark:text-slate-200">
                                Terpasang: {formatRupiah(iVal)}
                              </span>
                              <span
                                className={`font-bold ${
                                  isSurplus
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : isDeviasi
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {pct.realLabel} ({pct.diffLabel}) · {formatSignedRupiah(diff)}
                              </span>
                            </div>
                          </div>

                          <div className="space-y-1">
                            <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-900 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-slate-300 dark:bg-slate-600 rounded-full"
                                style={{ width: `${Math.min(100, cW)}%` }}
                              />
                            </div>
                            <div className="w-full h-2 bg-slate-100 dark:bg-slate-900 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  isSurplus
                                    ? 'bg-emerald-600 dark:bg-emerald-500'
                                    : isDeviasi
                                    ? 'bg-rose-500'
                                    : 'bg-slate-700 dark:bg-slate-300'
                                }`}
                                style={{ width: `${Math.min(100, iW)}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {viewMode === 'live-paper' ? (
            <div className="bg-white text-slate-900 rounded-xl border border-slate-300 p-5 sm:p-7 shadow-sm space-y-5">
              {/* Formal Letterhead */}
              <div className="border-b-2 border-slate-800 pb-4 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
                <div>
                  <span className="text-[10px] font-bold text-slate-600 tracking-widest uppercase block mb-0.5">
                    PT SAPTA MANUNGGAL KARYA
                  </span>
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900 uppercase tracking-tight">
                    Kertas Kerja Perhitungan Manual — {activeJob.jobName}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Acuan Deviasi / Surplus Nilai Kontrak Berdasarkan Material Terpasang
                    {activeJob.spbjNumber ? ` · No. SPBJ: ${activeJob.spbjNumber}` : ''} · Update:{' '}
                    {activeJob.updatedAt}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 print:hidden">
                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    disabled={isExportingPdf}
                    className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{isExportingPdf ? 'Menyusun PDF...' : 'Download PDF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Cetak</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('table')}
                    className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Kembali ke Tabel
                  </button>
                </div>
              </div>

              {/* Paper Summary Strip */}
              <div className="border border-slate-300 rounded-lg overflow-hidden text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-300">
                  <div className="p-3 bg-slate-50">
                    <span className="text-[10px] font-bold text-slate-500 uppercase block">
                      Nilai Kontrak Acuan
                    </span>
                    <strong className="text-sm font-bold font-mono text-slate-900">
                      {formatRupiah(summary.effectiveContractValue)}
                    </strong>
                  </div>
                  <div className="p-3 bg-white">
                    <span className="text-[10px] font-bold text-slate-500 uppercase block">
                      Total Material Terpasang ({summary.realizationPct.toFixed(2)}%)
                    </span>
                    <strong className="text-sm font-bold font-mono text-slate-900">
                      {formatRupiah(summary.sumInstalledItems)}
                    </strong>
                  </div>
                  <div className="p-3 bg-slate-50">
                    <span className="text-[10px] font-bold text-slate-500 uppercase block">
                      Surplus (+) / Deviasi (-) Item
                    </span>
                    <strong className="text-xs font-bold font-mono text-slate-800 block">
                      +{formatRupiah(summary.totalSurplusItems)} / -{formatRupiah(summary.totalDeviationItems)}
                    </strong>
                  </div>
                  <div
                    className={`p-3 ${
                      summary.netVariance >= 0 ? 'bg-emerald-50/70' : 'bg-rose-50/70'
                    }`}
                  >
                    <span className="text-[10px] font-bold text-slate-500 uppercase block">
                      {summary.netVariance >= 0
                        ? 'Netto Surplus Keseluruhan'
                        : 'Netto Deviasi Keseluruhan'}
                    </span>
                    <strong
                      className={`text-sm font-bold font-mono ${
                        summary.netVariance >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {formatSignedRupiah(summary.netVariance)} ({summary.variancePct >= 0 ? '+' : ''}
                      {summary.variancePct.toFixed(2)}%)
                    </strong>
                  </div>
                </div>
              </div>

              {/* Paper Detailed Table */}
              <div className="overflow-x-auto border border-slate-300 rounded-lg">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-slate-800 text-white uppercase font-semibold">
                      <th className="px-2.5 py-2 border-r border-slate-700 text-center w-9">NO</th>
                      <th className="px-3 py-2 border-r border-slate-700">MATERIAL / PEKERJAAN</th>
                      <th className="px-2.5 py-2 border-r border-slate-700 text-center">SAT</th>
                      <th className="px-2.5 py-2 border-r border-slate-700 text-right">HARGA SATUAN</th>
                      <th className="px-2.5 py-2 border-r border-slate-700 text-right">VOL KONTRAK</th>
                      <th className="px-2.5 py-2 border-r border-slate-700 text-right">JML HARGA KONTRAK</th>
                      <th className="px-2.5 py-2 border-r border-slate-700 text-right">VOL TERPASANG</th>
                      <th className="px-2.5 py-2 border-r border-slate-700 text-right">JML HARGA TERPASANG</th>
                      <th className="px-2.5 py-2 border-r border-slate-700 text-right">SELISIH VOL</th>
                      <th className="px-2.5 py-2 border-r border-slate-700 text-right">DEVIASI / SURPLUS (RP)</th>
                      <th className="px-2.5 py-2 border-r border-slate-700 text-center">% ITEM</th>
                      <th className="px-2.5 py-2 text-center">STATUS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredItems.map((it, idx) => {
                      const cTotal = it.contractQty * it.unitPrice;
                      const iTotal = it.installedQty * it.unitPrice;
                      const qtyDiff = it.installedQty - it.contractQty;
                      const priceDiff = iTotal - cTotal;
                      const pct = calcItemPercentages(cTotal, iTotal);
                      return (
                        <tr key={it.id} className="hover:bg-slate-50">
                          <td className="px-2.5 py-2 text-center border-r border-slate-200 font-mono">
                            {idx + 1}
                          </td>
                          <td className="px-3 py-2 border-r border-slate-200">
                            <div className="font-semibold text-slate-900">{it.materialName}</div>
                            <div className="text-[10px] text-slate-500">
                              {it.category}
                              {it.notes ? ` · ${it.notes}` : ''}
                            </div>
                          </td>
                          <td className="px-2.5 py-2 text-center border-r border-slate-200">
                            {it.unit}
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono border-r border-slate-200">
                            {formatRupiah(it.unitPrice)}
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono border-r border-slate-200">
                            {formatNumber(it.contractQty)}
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono font-semibold border-r border-slate-200">
                            {formatRupiah(cTotal)}
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono border-r border-slate-200">
                            {formatNumber(it.installedQty)}
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono font-semibold border-r border-slate-200">
                            {formatRupiah(iTotal)}
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono border-r border-slate-200">
                            {qtyDiff > 0 ? '+' : ''}
                            {formatNumber(qtyDiff)}
                          </td>
                          <td
                            className={`px-2.5 py-2 text-right font-mono font-bold border-r border-slate-200 ${
                              priceDiff > 0.5
                                ? 'text-emerald-700'
                                : priceDiff < -0.5
                                ? 'text-rose-700'
                                : 'text-slate-600'
                            }`}
                          >
                            {formatSignedRupiah(priceDiff)}
                          </td>
                          <td className="px-2.5 py-2 text-center font-mono border-r border-slate-200">
                            <div className="font-bold text-slate-900">{pct.realLabel}</div>
                            <div
                              className={`text-[10px] font-bold ${
                                priceDiff > 0.5
                                  ? 'text-emerald-700'
                                  : priceDiff < -0.5
                                  ? 'text-rose-700'
                                  : 'text-slate-500'
                              }`}
                            >
                              {pct.diffLabel}
                            </div>
                          </td>
                          <td className="px-2.5 py-2 text-center font-bold">
                            {priceDiff > 0.5 ? (
                              <span className="text-emerald-700">SURPLUS (+)</span>
                            ) : priceDiff < -0.5 ? (
                              <span className="text-rose-700">DEVIASI (-)</span>
                            ) : (
                              <span className="text-slate-500">SESUAI</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-100 font-bold border-t-2 border-slate-400">
                      <td colSpan={5} className="px-3 py-2 text-right border-r border-slate-300">
                        TOTAL KESELURUHAN:
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono border-r border-slate-300">
                        {formatRupiah(summary.sumContractItems)}
                      </td>
                      <td className="px-2.5 py-2 border-r border-slate-300" />
                      <td className="px-2.5 py-2 text-right font-mono border-r border-slate-300">
                        {formatRupiah(summary.sumInstalledItems)}
                      </td>
                      <td className="px-2.5 py-2 border-r border-slate-300" />
                      <td
                        className={`px-2.5 py-2 text-right font-mono border-r border-slate-300 ${
                          summary.sumInstalledItems - summary.sumContractItems >= 0
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {formatSignedRupiah(summary.sumInstalledItems - summary.sumContractItems)}
                      </td>
                      <td className="px-2.5 py-2 text-center font-mono border-r border-slate-300">
                        <div className="text-slate-900">{summary.realizationPct.toFixed(1)}%</div>
                        <div
                          className={`text-[10px] ${
                            summary.variancePct >= 0 ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {summary.variancePct >= 0 ? '+' : ''}
                          {summary.variancePct.toFixed(2)}%
                        </div>
                      </td>
                      <td className="px-2.5 py-2 text-center">
                        {summary.netVariance > 0.5
                          ? 'SURPLUS'
                          : summary.netVariance < -0.5
                          ? 'DEVIASI'
                          : 'SESUAI'}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Signature Block */}
              <div className="grid grid-cols-2 gap-8 pt-4 text-xs text-center">
                <div className="space-y-12">
                  <div>
                    <p className="font-bold text-slate-700">Disusun Oleh,</p>
                    <p className="text-slate-500 text-[11px]">Estimator / Pelaksana Lapangan</p>
                  </div>
                  <div className="border-t border-slate-400 pt-1.5 max-w-[200px] mx-auto font-bold text-slate-800">
                    {activeJob.createdBy || currentUser?.name || 'Tim Teknik ME'}
                  </div>
                </div>
                <div className="space-y-12">
                  <div>
                    <p className="font-bold text-slate-700">Diperiksa &amp; Disetujui,</p>
                    <p className="text-slate-500 text-[11px]">Project Manager PT Sapta Manunggal Karya</p>
                  </div>
                  <div className="border-t border-slate-400 pt-1.5 max-w-[200px] mx-auto font-bold text-slate-800">
                    Project Manager
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* Compact Neutral Filter & Action Toolbar */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2 flex-1">
                  <div className="relative flex-1 min-w-[200px] max-w-xs">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Cari material, kode, kategori..."
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-slate-500"
                    />
                  </div>

                  <div className="flex flex-wrap bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-0.5 rounded-lg text-[11px] font-medium">
                    {(
                      [
                        { id: 'ALL', label: `Semua (${activeJob.items.length})` },
                        { id: 'SURPLUS', label: `Surplus + (${summary.surplusCount})` },
                        { id: 'DEVIASI', label: `Deviasi - (${summary.deviationCount})` },
                        { id: 'SESUAI', label: `Sesuai (${summary.matchCount})` },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setStatusFilter(tab.id)}
                        className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                          statusFilter === tab.id
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold shadow-2xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setImportSourceSpbjId(activeJob.spbjId || spbjList[0]?.id || '');
                      setIsImportBoqOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    <Import className="w-3.5 h-3.5" />
                    <span>Impor dari BOQ</span>
                  </button>

                  <button
                    type="button"
                    onClick={openAddItemModal}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Material</span>
                  </button>
                </div>
              </div>

              {/* Neutral Compact Calculation Table */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white uppercase tracking-tight">
                    {activeJob.jobName}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Edit harga &amp; volume langsung di tabel — selisih &amp; grafik otomatis dihitung
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 uppercase text-[10px] font-bold border-b border-slate-200 dark:border-slate-700">
                        <th className="px-2.5 py-2.5 text-center border-r border-slate-200 dark:border-slate-700/70 w-9">
                          NO
                        </th>
                        <th className="px-3 py-2.5 border-r border-slate-200 dark:border-slate-700/70 min-w-[200px]">
                          MATERIAL / URAIAN PEKERJAAN
                        </th>
                        <th className="px-2 py-2.5 text-center border-r border-slate-200 dark:border-slate-700/70">
                          SAT
                        </th>
                        <th className="px-2.5 py-2.5 text-right border-r border-slate-200 dark:border-slate-700/70 min-w-[115px]">
                          HARGA SATUAN
                        </th>
                        <th className="px-2.5 py-2.5 text-right border-r border-slate-200 dark:border-slate-700/70 min-w-[90px]">
                          VOL. KONTRAK
                        </th>
                        <th className="px-3 py-2.5 text-right border-r border-slate-200 dark:border-slate-700/70 whitespace-nowrap">
                          JML KONTRAK
                        </th>
                        <th className="px-2.5 py-2.5 text-right border-r border-slate-200 dark:border-slate-700/70 min-w-[90px]">
                          VOL. TERPASANG
                        </th>
                        <th className="px-3 py-2.5 text-right border-r border-slate-200 dark:border-slate-700/70 whitespace-nowrap">
                          JML TERPASANG
                        </th>
                        <th className="px-2.5 py-2.5 text-right border-r border-slate-200 dark:border-slate-700/70 whitespace-nowrap">
                          SELISIH VOL
                        </th>
                        <th className="px-3 py-2.5 text-right border-r border-slate-200 dark:border-slate-700/70 whitespace-nowrap">
                          DEVIASI / SURPLUS
                        </th>
                        <th className="px-3 py-2.5 text-center border-r border-slate-200 dark:border-slate-700/70 whitespace-nowrap min-w-[105px]">
                          GRAFIK &amp; %
                        </th>
                        <th className="px-2.5 py-2.5 text-center border-r border-slate-200 dark:border-slate-700/70">
                          STATUS
                        </th>
                        <th className="px-2.5 py-2.5 text-center">AKSI</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {filteredItems.length === 0 ? (
                        <tr>
                          <td
                            colSpan={13}
                            className="text-center py-8 text-slate-500 dark:text-slate-400"
                          >
                            Belum ada material dalam daftar ini. Klik{' '}
                            <strong className="text-slate-800 dark:text-white">
                              Tambah Material
                            </strong>{' '}
                            atau{' '}
                            <strong className="text-slate-800 dark:text-white">
                              Impor dari BOQ
                            </strong>
                            .
                          </td>
                        </tr>
                      ) : (
                        filteredItems.map((it, idx) => {
                          const cTotal = it.contractQty * it.unitPrice;
                          const iTotal = it.installedQty * it.unitPrice;
                          const qtyDiff = it.installedQty - it.contractQty;
                          const priceDiff = iTotal - cTotal;
                          const isSurplus = priceDiff > 0.5;
                          const isDeviasi = priceDiff < -0.5;
                          const pct = calcItemPercentages(cTotal, iTotal);
                          const barWidthPct = Math.min(100, Math.max(0, pct.realPct));

                          return (
                            <tr
                              key={it.id}
                              className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                            >
                              <td className="px-2.5 py-2 text-center font-mono text-slate-500 dark:text-slate-400 border-r border-slate-200 dark:border-slate-800/70">
                                {idx + 1}
                              </td>
                              <td className="px-3 py-2 border-r border-slate-200 dark:border-slate-800/70">
                                <div className="font-semibold text-slate-900 dark:text-white leading-snug">
                                  {it.materialName}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-[280px]">
                                  <span>{it.category}</span>
                                  {it.itemCode && (
                                    <span className="font-mono"> · {it.itemCode}</span>
                                  )}
                                  {it.notes && <span> · {it.notes}</span>}
                                </div>
                              </td>
                              <td className="px-2 py-2 text-center font-mono text-slate-600 dark:text-slate-300 border-r border-slate-200 dark:border-slate-800/70">
                                {it.unit}
                              </td>
                              <td className="px-2 py-1.5 border-r border-slate-200 dark:border-slate-800/70">
                                <input
                                  type="number"
                                  min={0}
                                  step={1}
                                  value={it.unitPrice}
                                  onChange={(e) =>
                                    handleInlineItemChange(it.id, 'unitPrice', e.target.value)
                                  }
                                  aria-label={`Harga satuan ${it.materialName}`}
                                  className="w-full min-w-[100px] text-right bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 hover:border-slate-400 focus:border-slate-600 dark:focus:border-slate-400 rounded-md px-2 py-1 font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none"
                                />
                              </td>
                              <td className="px-2 py-1.5 border-r border-slate-200 dark:border-slate-800/70">
                                <input
                                  type="number"
                                  min={0}
                                  step="any"
                                  value={it.contractQty}
                                  onChange={(e) =>
                                    handleInlineItemChange(it.id, 'contractQty', e.target.value)
                                  }
                                  aria-label={`Volume kontrak ${it.materialName}`}
                                  className="w-full min-w-[78px] text-right bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 hover:border-slate-400 focus:border-slate-600 dark:focus:border-slate-400 rounded-md px-2 py-1 font-mono tabular-nums text-slate-800 dark:text-slate-200 focus:outline-none"
                                />
                              </td>
                              <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-300 border-r border-slate-200 dark:border-slate-800/70 whitespace-nowrap">
                                {formatRupiah(cTotal)}
                              </td>
                              <td className="px-2 py-1.5 border-r border-slate-200 dark:border-slate-800/70">
                                <input
                                  type="number"
                                  min={0}
                                  step="any"
                                  value={it.installedQty}
                                  onChange={(e) =>
                                    handleInlineItemChange(it.id, 'installedQty', e.target.value)
                                  }
                                  aria-label={`Volume terpasang ${it.materialName}`}
                                  className="w-full min-w-[78px] text-right bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 hover:border-slate-400 focus:border-slate-600 dark:focus:border-slate-400 rounded-md px-2 py-1 font-mono tabular-nums text-slate-900 dark:text-white font-semibold focus:outline-none"
                                />
                              </td>
                              <td className="px-3 py-2 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-white border-r border-slate-200 dark:border-slate-800/70 whitespace-nowrap">
                                {formatRupiah(iTotal)}
                              </td>
                              <td
                                className={`px-2.5 py-2 text-right font-mono tabular-nums font-semibold border-r border-slate-200 dark:border-slate-800/70 whitespace-nowrap ${
                                  isSurplus
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : isDeviasi
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {qtyDiff > 0 ? '+' : ''}
                                {formatNumber(qtyDiff)}
                              </td>
                              <td
                                className={`px-3 py-2 text-right font-mono tabular-nums font-bold border-r border-slate-200 dark:border-slate-800/70 whitespace-nowrap ${
                                  isSurplus
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : isDeviasi
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {formatSignedRupiah(priceDiff)}
                              </td>
                              <td className="px-3 py-2 border-r border-slate-200 dark:border-slate-800/70 whitespace-nowrap">
                                <div className="flex items-center justify-between gap-1.5 font-mono tabular-nums text-[11px] mb-1">
                                  <span className="font-bold text-slate-900 dark:text-white">
                                    {pct.realLabel}
                                  </span>
                                  <span
                                    className={`text-[10px] font-semibold ${
                                      isSurplus
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : isDeviasi
                                        ? 'text-rose-600 dark:text-rose-400'
                                        : 'text-slate-500 dark:text-slate-400'
                                    }`}
                                  >
                                    {pct.diffLabel}
                                  </span>
                                </div>
                                <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full transition-all ${
                                      isSurplus
                                        ? 'bg-emerald-600 dark:bg-emerald-500'
                                        : isDeviasi
                                        ? 'bg-rose-500'
                                        : 'bg-slate-700 dark:bg-slate-300'
                                    }`}
                                    style={{ width: `${barWidthPct}%` }}
                                  />
                                </div>
                              </td>
                              <td className="px-2.5 py-2 text-center border-r border-slate-200 dark:border-slate-800/70 whitespace-nowrap">
                                {isSurplus ? (
                                  <span className="text-emerald-600 dark:text-emerald-400 font-bold text-[10px] tracking-wide">
                                    SURPLUS (+)
                                  </span>
                                ) : isDeviasi ? (
                                  <span className="text-rose-600 dark:text-rose-400 font-bold text-[10px] tracking-wide">
                                    DEVIASI (-)
                                  </span>
                                ) : (
                                  <span className="text-slate-500 dark:text-slate-400 font-semibold text-[10px] tracking-wide">
                                    SESUAI
                                  </span>
                                )}
                              </td>
                              <td className="px-2.5 py-2 text-center whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openEditItemModal(it)}
                                    className="inline-flex items-center gap-1 px-2 py-1 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-md text-[11px] font-medium cursor-pointer"
                                  >
                                    <Pencil className="w-3 h-3" />
                                    <span>Edit</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteMaterialItem(it.id)}
                                    className="inline-flex items-center gap-1 px-2 py-1 bg-slate-50 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-600 hover:text-rose-600 dark:text-slate-300 dark:hover:text-rose-400 border border-slate-200 dark:border-slate-700 rounded-md text-[11px] font-medium cursor-pointer"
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
                    {activeJob.items.length > 0 && (
                      <tfoot>
                        <tr className="bg-slate-50 dark:bg-slate-950 border-t-2 border-slate-300 dark:border-slate-700 font-bold text-xs">
                          <td
                            colSpan={5}
                            className="px-3 py-2.5 text-right text-slate-700 dark:text-slate-300 border-r border-slate-200 dark:border-slate-800"
                          >
                            TOTAL ({activeJob.items.length} Baris):
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 border-r border-slate-200 dark:border-slate-800 whitespace-nowrap">
                            {formatRupiah(summary.sumContractItems)}
                          </td>
                          <td className="px-2.5 py-2.5 border-r border-slate-200 dark:border-slate-800" />
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-900 dark:text-white border-r border-slate-200 dark:border-slate-800 whitespace-nowrap">
                            {formatRupiah(summary.sumInstalledItems)}
                          </td>
                          <td className="px-2.5 py-2.5 border-r border-slate-200 dark:border-slate-800" />
                          <td
                            className={`px-3 py-2.5 text-right font-mono tabular-nums border-r border-slate-200 dark:border-slate-800 whitespace-nowrap ${
                              summary.sumInstalledItems - summary.sumContractItems >= 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {formatSignedRupiah(summary.sumInstalledItems - summary.sumContractItems)}
                          </td>
                          <td className="px-3 py-2.5 text-center font-mono tabular-nums border-r border-slate-200 dark:border-slate-800 whitespace-nowrap">
                            <div className="text-slate-900 dark:text-white">
                              {summary.itemLevelRealPct.toFixed(1)}%
                            </div>
                            <div
                              className={`text-[10px] ${
                                summary.itemLevelDiffPct >= 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {summary.itemLevelDiffPct >= 0 ? '+' : ''}
                              {summary.itemLevelDiffPct.toFixed(2)}%
                            </div>
                          </td>
                          <td colSpan={2} className="px-3 py-2.5 text-center text-[11px] text-slate-600 dark:text-slate-300">
                            <div>
                              Netto:{' '}
                              <span
                                className={`font-mono font-bold ${
                                  summary.netVariance >= 0
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {formatSignedRupiah(summary.netVariance)}
                              </span>
                            </div>
                            <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                              Realisasi {summary.realizationPct.toFixed(2)}%
                            </div>
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>
            </>
          )}
        </>
      )}

      {/* Modal: Create / Edit Pekerjaan */}
      {isJobModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="bg-slate-50 dark:bg-slate-950 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calculator className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                  {editingJobMeta ? 'Edit Informasi Pekerjaan' : 'Buat Perhitungan Pekerjaan Baru'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsJobModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitJobModal} className="p-5 space-y-3.5 overflow-y-auto text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  No. SPBJ (Koneksi dari Daftar SPBJ · {spbjList.length} Kontrak)
                </label>
                <select
                  value={jobSpbjIdInput}
                  onChange={(e) => handleSelectSpbjInModal(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-slate-500"
                >
                  <option value="">-- Input Pekerjaan Manual Tanpa SPBJ --</option>
                  {spbjList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.spbjNumber} · {s.projectName} ({s.contractValue})
                    </option>
                  ))}
                </select>
                {(() => {
                  const chosen = spbjList.find((s) => s.id === jobSpbjIdInput);
                  if (!chosen) return null;
                  return (
                    <div className="mt-1.5 p-2 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-700 dark:text-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        <strong className="font-mono">{chosen.spbjNumber}</strong> · {chosen.up3Name}
                      </span>
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        Nilai: {chosen.contractValue}
                      </span>
                    </div>
                  );
                })()}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Pekerjaan *
                </label>
                <input
                  type="text"
                  required
                  value={jobNameInput}
                  onChange={(e) => setJobNameInput(e.target.value)}
                  placeholder="Contoh: Pembangunan Jaringan Lisdes Desa Tamangil"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-slate-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Lokasi / Unit
                  </label>
                  <input
                    type="text"
                    value={jobLocationInput}
                    onChange={(e) => setJobLocationInput(e.target.value)}
                    placeholder="Contoh: UP3 Tual / Desa Tamangil"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-slate-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Acuan Nilai Kontrak
                  </label>
                  <select
                    value={jobContractModeInput}
                    onChange={(e) =>
                      setJobContractModeInput(e.target.value as 'auto_items' | 'manual_override')
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-slate-500"
                  >
                    <option value="auto_items">Otomatis Total Harga Item Kontrak</option>
                    <option value="manual_override">Input Manual Nilai Kontrak (Rp)</option>
                  </select>
                </div>
              </div>

              {jobContractModeInput === 'manual_override' && (
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nilai Kontrak Manual / SPBJ (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={jobManualContractInput}
                    onChange={(e) => setJobManualContractInput(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-slate-500"
                  />
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-1 block">
                    {formatRupiah(Number(jobManualContractInput) || 0)}
                  </span>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Catatan
                </label>
                <input
                  type="text"
                  value={jobNotesInput}
                  onChange={(e) => setJobNotesInput(e.target.value)}
                  placeholder="Keterangan tambahan opname / CCO..."
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-slate-500"
                />
              </div>

              {!editingJobMeta && jobSpbjIdInput && (
                <label className="flex items-center gap-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={importBoqOnCreate}
                    onChange={(e) => setImportBoqOnCreate(e.target.checked)}
                    className="w-4 h-4 accent-slate-800 dark:accent-slate-200 rounded"
                  />
                  <span className="text-slate-700 dark:text-slate-200 font-medium">
                    Otomatis impor item BOQ dari SPBJ terpilih sebagai daftar awal
                  </span>
                </label>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsJobModalOpen(false)}
                  className="px-3.5 py-2 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded-lg font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 font-semibold rounded-lg cursor-pointer"
                >
                  {editingJobMeta ? 'Simpan Perubahan' : 'Simpan Pekerjaan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add / Edit Material Item */}
      {isItemModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="bg-slate-50 dark:bg-slate-950 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <PackageCheck className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                  {editingItem ? 'Edit Material Perhitungan' : 'Tambah Material / Item Pekerjaan'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsItemModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitItemModal} className="p-5 space-y-3.5 overflow-y-auto text-xs">
              {activeJob && (
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                  <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    No. SPBJ (Terkoneksi dari Daftar SPBJ)
                  </label>
                  <select
                    value={linkedSpbjFromList?.id || activeJob.spbjId || ''}
                    onChange={(e) => handleConnectSpbjDirect(e.target.value)}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-slate-500"
                  >
                    <option value="">-- Tanpa Koneksi SPBJ --</option>
                    {spbjList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.spbjNumber} — {s.projectName} ({s.contractValue})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Kategori
                  </label>
                  <select
                    value={itemCategoryInput}
                    onChange={(e) => setItemCategoryInput(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-slate-500"
                  >
                    {MATERIAL_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Kode Item (Opsional)
                  </label>
                  <input
                    type="text"
                    value={itemCodeInput}
                    onChange={(e) => setItemCodeInput(e.target.value)}
                    placeholder="Contoh: JTM-01"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-slate-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Material / Uraian Pekerjaan *
                </label>
                <input
                  type="text"
                  required
                  value={itemNameInput}
                  onChange={(e) => setItemNameInput(e.target.value)}
                  placeholder="Contoh: Tiang Besi 12 Meter 200 daN"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-slate-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Satuan *
                  </label>
                  <select
                    value={itemUnitInput}
                    onChange={(e) => setItemUnitInput(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-slate-500"
                  >
                    {UNIT_OPTIONS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Harga Satuan (Rp) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    required
                    value={itemUnitPriceInput}
                    onChange={(e) => setItemUnitPriceInput(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-slate-500"
                  />
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-1 block">
                    {formatRupiah(Number(itemUnitPriceInput) || 0)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Volume Kontrak (Acuan) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    required
                    value={itemContractQtyInput}
                    onChange={(e) => setItemContractQtyInput(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-slate-500"
                  />
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-1 block">
                    Kontrak:{' '}
                    {formatRupiah(
                      (Number(itemContractQtyInput) || 0) * (Number(itemUnitPriceInput) || 0)
                    )}
                  </span>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Volume Material Terpasang *
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    required
                    value={itemInstalledQtyInput}
                    onChange={(e) => setItemInstalledQtyInput(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-slate-500"
                  />
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-1 block">
                    Terpasang:{' '}
                    {formatRupiah(
                      (Number(itemInstalledQtyInput) || 0) * (Number(itemUnitPriceInput) || 0)
                    )}
                  </span>
                </div>
              </div>

              {/* Live Preview Box in Modal */}
              {(() => {
                const cTotalPreview =
                  (Number(itemContractQtyInput) || 0) * (Number(itemUnitPriceInput) || 0);
                const iTotalPreview =
                  (Number(itemInstalledQtyInput) || 0) * (Number(itemUnitPriceInput) || 0);
                const previewDiff = iTotalPreview - cTotalPreview;
                const pctPreview = calcItemPercentages(cTotalPreview, iTotalPreview);
                return (
                  <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span
                        className={`font-bold block ${
                          previewDiff > 0.5
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : previewDiff < -0.5
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        Estimasi{' '}
                        {previewDiff > 0.5
                          ? 'SURPLUS (+)'
                          : previewDiff < -0.5
                          ? 'DEVIASI (-)'
                          : 'SESUAI KONTRAK'}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        Realisasi: <strong>{pctPreview.realLabel}</strong> · Selisih:{' '}
                        <strong>{pctPreview.diffLabel}</strong>
                      </span>
                    </div>
                    <span
                      className={`font-mono font-bold text-sm ${
                        previewDiff > 0.5
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : previewDiff < -0.5
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {formatSignedRupiah(previewDiff)}
                    </span>
                  </div>
                );
              })()}

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Catatan Lapangan (Opsional)
                </label>
                <input
                  type="text"
                  value={itemNotesInput}
                  onChange={(e) => setItemNotesInput(e.target.value)}
                  placeholder="Contoh: Tambahan 2 tiang karena kondisi jalur"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-slate-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsItemModalOpen(false)}
                  className="px-3.5 py-2 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded-lg font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 font-semibold rounded-lg cursor-pointer"
                >
                  {editingItem ? 'Simpan Perubahan' : 'Tambahkan Material'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Import from BOQ */}
      {isImportBoqOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Import className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                <span>Impor Material dari BOQ Kontrak</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsImportBoqOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <label className="block font-semibold text-slate-700 dark:text-slate-300">
                Pilih Kontrak SPBJ Sumber
              </label>
              <select
                value={importSourceSpbjId}
                onChange={(e) => setImportSourceSpbjId(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-slate-500"
              >
                {spbjList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.spbjNumber} · {s.up3Name}
                  </option>
                ))}
              </select>
              <p className="text-slate-500 dark:text-slate-400 text-[11px]">
                Item BOQ yang belum ada di daftar akan ditambahkan beserta volume kontrak, realisasi terpasang, dan harga satuannya.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsImportBoqOpen(false)}
                className="px-3.5 py-2 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleImportBoqToActiveJob}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-semibold rounded-lg cursor-pointer"
              >
                Impor Item Sekarang
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirm Delete Job */}
      {confirmDeleteJobId && (
        <div className="fixed inset-0 z-[60] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl max-w-sm w-full p-5 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Hapus Perhitungan Pekerjaan?
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Seluruh rincian material pada pekerjaan ini akan dihapus permanen.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteJobId(null)}
                className="px-3.5 py-2 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteCalculation(confirmDeleteJobId);
                  setConfirmDeleteJobId(null);
                  notify('Perhitungan pekerjaan dihapus.');
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Download / Share PDF untuk Android & HP */}
      {showPdfModal && readyPdf && (
        <div className="fixed inset-0 z-[70] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-xl p-5 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    PDF Perhitungan Manual Siap
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono break-all">
                    {readyPdf.filename} · {Math.max(1, Math.round(readyPdf.sizeBytes / 1024))} KB
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPdfModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2">
              {readyPdf.httpDownloadUrl && (
                <a
                  href={readyPdf.httpDownloadUrl}
                  download={readyPdf.filename}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 font-semibold text-xs sm:text-sm rounded-lg text-center"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>Unduh File PDF (Android / Download Manager)</span>
                </a>
              )}

              {(readyPdf.chromeIntentUrl || readyPdf.httpDownloadUrl) && (
                <a
                  href={readyPdf.chromeIntentUrl || readyPdf.httpDownloadUrl || '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 font-semibold text-xs sm:text-sm rounded-lg text-center"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>Buka & Unduh via Chrome / Browser HP</span>
                </a>
              )}

              {readyPdf.canShareFile && (
                <button
                  type="button"
                  onClick={() => sharePdfFile(readyPdf.file, readyPdf.filename)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs sm:text-sm rounded-lg cursor-pointer"
                >
                  <Share2 className="w-4 h-4 shrink-0" />
                  <span>Bagikan / Simpan ke Files, WhatsApp, Drive</span>
                </button>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setShowInlinePreview((prev) => !prev)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 font-semibold text-xs rounded-lg cursor-pointer"
                >
                  <Eye className="w-4 h-4 shrink-0" />
                  <span>{showInlinePreview ? 'Tutup Preview' : 'Lihat Preview PDF'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => triggerAnchorDownload(readyPdf.dataUrl || readyPdf.blobUrl, readyPdf.filename)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 font-semibold text-xs rounded-lg cursor-pointer"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>Unduh Offline</span>
                </button>
              </div>
            </div>

            {showInlinePreview && (
              <div className="border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden bg-white">
                <iframe
                  title="Preview PDF Perhitungan Manual"
                  src={readyPdf.httpInlineUrl || readyPdf.blobUrl}
                  className="w-full h-96"
                />
              </div>
            )}

            <div className="flex justify-end pt-1 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowPdfModal(false)}
                className="px-3.5 py-1.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
