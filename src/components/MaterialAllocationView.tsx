import React, { useEffect, useMemo, useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Layers,
  Plus,
  Search,
  Download,
  Pencil,
  Trash2,
  X,
  FileText,
  Printer,
  CheckCircle2,
  MapPin,
  Package,
  Share2,
  Eye,
  Settings2,
  RotateCcw,
  ArrowLeft,
  ArrowRight,
  Check,
} from 'lucide-react';
import {
  MaterialAllocationRow,
  MaterialAllocationSheet,
  MaterialAllocationSite,
  SpbjContract,
  UserAccount,
} from '../types';
import {
  exportPdfCrossPlatform,
  PdfExportResult,
  sharePdfFile,
  triggerAnchorDownload,
} from '../utils/pdfDownload';

interface MaterialAllocationViewProps {
  allocations: MaterialAllocationSheet[];
  spbjList: SpbjContract[];
  currentUser?: UserAccount | null;
  onUpsertAllocation: (sheet: MaterialAllocationSheet) => void;
  onDeleteAllocation: (id: string) => void;
}

const DEFAULT_CATEGORIES = ['MDU JTM', 'MDU JTR', 'MDU GARDU', 'NON MDU JTM', 'NON MDU JTR', 'LAINNYA'];
const UNIT_OPTIONS = ['btg', 'mtr', 'bh', 'set', 'unit', 'kms', 'ls', 'lot'];

const formatQty = (val: number | undefined): string => {
  const num = Number(val) || 0;
  if (num === 0) return '-';
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 3,
  }).format(num);
};

interface LocationGroup {
  groupId: string;
  groupName: string;
  sites: MaterialAllocationSite[];
}

export const MaterialAllocationView: React.FC<MaterialAllocationViewProps> = ({
  allocations,
  spbjList,
  currentUser,
  onUpsertAllocation,
  onDeleteAllocation,
}) => {
  const [selectedSheetId, setSelectedSheetId] = useState<string>(allocations[0]?.id || '');
  const [viewMode, setViewMode] = useState<'table' | 'live-paper'>('table');
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Cell currently focused for clean '-' vs numeric editing
  const [editingCellKey, setEditingCellKey] = useState<string | null>(null);

  // Header inline editing state
  const [editingHeaderKey, setEditingHeaderKey] = useState<string | null>(null);
  const [headerDraft, setHeaderDraft] = useState('');

  // Android PDF ready modal
  const [readyPdf, setReadyPdf] = useState<PdfExportResult | null>(null);
  const [showPdfModal, setShowPdfModal] = useState(false);
  const [showInlinePreview, setShowInlinePreview] = useState(false);

  // Sheet Create / Edit Modal
  const [isSheetModalOpen, setIsSheetModalOpen] = useState(false);
  const [editingSheetMeta, setEditingSheetMeta] = useState<MaterialAllocationSheet | null>(null);
  const [sheetTitleInput, setSheetTitleInput] = useState('');
  const [sheetSpbjIdInput, setSheetSpbjIdInput] = useState('');
  const [sheetNotesInput, setSheetNotesInput] = useState('');
  const [confirmDeleteSheetId, setConfirmDeleteSheetId] = useState<string | null>(null);

  // Material Row Add / Edit Modal
  const [isRowModalOpen, setIsRowModalOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<MaterialAllocationRow | null>(null);
  const [rowCategoryInput, setRowCategoryInput] = useState('MDU JTM');
  const [rowMaterialInput, setRowMaterialInput] = useState('');
  const [rowUnitInput, setRowUnitInput] = useState('btg');
  const [rowNotesInput, setRowNotesInput] = useState('');
  const [rowRabValuesInput, setRowRabValuesInput] = useState<Record<string, string>>({});
  const [rowRevisiValuesInput, setRowRevisiValuesInput] = useState<Record<string, string>>({});
  const [rowManualGroupTotalsInput, setRowManualGroupTotalsInput] = useState<Record<string, string>>({});
  const [rowManualGrandTotalInput, setRowManualGrandTotalInput] = useState<string>('');

  // Site / Location Columns Modal
  const [isSiteModalOpen, setIsSiteModalOpen] = useState(false);
  const [newSiteGroupName, setNewSiteGroupName] = useState('LOKASI KEI BESAR');
  const [newSiteName, setNewSiteName] = useState('');
  const [newSiteHasRevision, setNewSiteHasRevision] = useState(false);
  const [newSiteSpbjId, setNewSiteSpbjId] = useState('');

  useEffect(() => {
    if (allocations.length === 0) {
      setSelectedSheetId('');
      return;
    }
    if (!allocations.some((a) => a.id === selectedSheetId)) {
      setSelectedSheetId(allocations[0].id);
    }
  }, [allocations, selectedSheetId]);

  const activeSheet = useMemo(
    () => allocations.find((a) => a.id === selectedSheetId) || null,
    [allocations, selectedSheetId]
  );

  const notify = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => {
      setStatusNotice((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const saveActiveSheet = (updated: MaterialAllocationSheet) => {
    onUpsertAllocation({
      ...updated,
      updatedAt: new Date().toISOString().split('T')[0],
    });
  };

  // Group sites preserving insertion order
  const locationGroups = useMemo<LocationGroup[]>(() => {
    if (!activeSheet) return [];
    const map = new Map<string, LocationGroup>();
    activeSheet.sites.forEach((site) => {
      const existing = map.get(site.groupId);
      if (existing) {
        existing.sites.push(site);
      } else {
        map.set(site.groupId, {
          groupId: site.groupId,
          groupName: site.groupName,
          sites: [site],
        });
      }
    });
    return Array.from(map.values());
  }, [activeSheet]);

  // Distinct categories in order of appearance
  const categoriesInSheet = useMemo(() => {
    if (!activeSheet) return [];
    const seen = new Set<string>();
    const list: string[] = [];
    activeSheet.rows.forEach((r) => {
      if (!seen.has(r.category)) {
        seen.add(r.category);
        list.push(r.category);
      }
    });
    return list;
  }, [activeSheet]);

  const filteredRows = useMemo(() => {
    if (!activeSheet) return [];
    const q = searchTerm.trim().toLowerCase();
    return activeSheet.rows.filter((r) => {
      const matchesCat = categoryFilter === 'ALL' || r.category === categoryFilter;
      const matchesSearch =
        !q ||
        r.materialName.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.unit.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [activeSheet, searchTerm, categoryFilter]);

  // Group filteredRows by category preserving category order
  const groupedDisplayRows = useMemo(() => {
    const groups: { category: string; rows: MaterialAllocationRow[] }[] = [];
    const map = new Map<string, MaterialAllocationRow[]>();
    filteredRows.forEach((r) => {
      if (!map.has(r.category)) {
        const arr: MaterialAllocationRow[] = [];
        map.set(r.category, arr);
        groups.push({ category: r.category, rows: arr });
      }
      map.get(r.category)!.push(r);
    });
    return groups;
  }, [filteredRows]);

  const getEffectiveSiteQty = (row: MaterialAllocationRow, site: MaterialAllocationSite): number => {
    if (site.hasRevision) {
      if (row.revisiValues && row.revisiValues[site.id] !== undefined) {
        return Number(row.revisiValues[site.id]) || 0;
      }
    }
    return Number(row.rabValues?.[site.id]) || 0;
  };

  const getAutoGroupTotal = (row: MaterialAllocationRow, group: LocationGroup): number => {
    return group.sites.reduce((sum, site) => sum + getEffectiveSiteQty(row, site), 0);
  };

  const isGroupTotalManual = (row: MaterialAllocationRow, group: LocationGroup): boolean => {
    return (
      row.manualGroupTotals !== undefined &&
      Object.prototype.hasOwnProperty.call(row.manualGroupTotals, group.groupId) &&
      row.manualGroupTotals[group.groupId] !== undefined
    );
  };

  const getGroupTotal = (row: MaterialAllocationRow, group: LocationGroup): number => {
    if (isGroupTotalManual(row, group)) {
      return Number(row.manualGroupTotals![group.groupId]) || 0;
    }
    return getAutoGroupTotal(row, group);
  };

  const getAutoRowGrandTotal = (row: MaterialAllocationRow): number => {
    return locationGroups.reduce((sum, grp) => sum + getGroupTotal(row, grp), 0);
  };

  const isGrandTotalManual = (row: MaterialAllocationRow): boolean => {
    return row.manualGrandTotal !== undefined;
  };

  const getRowGrandTotal = (row: MaterialAllocationRow): number => {
    if (isGrandTotalManual(row)) {
      return Number(row.manualGrandTotal) || 0;
    }
    return getAutoRowGrandTotal(row);
  };

  // Custom header label helpers
  const headerNo = activeSheet?.customHeaders?.no?.trim() || 'NO';
  const headerMaterial = activeSheet?.customHeaders?.material?.trim() || 'MATERIAL';
  const headerSat = activeSheet?.customHeaders?.sat?.trim() || 'SAT';
  const headerTotalAll = activeSheet?.customHeaders?.totalAll?.trim() || 'TOTAL SEMUA';
  const getGroupJumlahLabel = (groupId: string) =>
    activeSheet?.customHeaders?.groupJumlah?.[groupId]?.trim() || 'JUMLAH';
  const getSiteRabLabel = (site: MaterialAllocationSite) => site.rabLabel?.trim() || 'RAB';
  const getSiteRevisiLabel = (site: MaterialAllocationSite) => site.revisiLabel?.trim() || 'REVISI';

  // Inline header edit helpers
  const startEditHeader = (key: string, currentValue: string) => {
    setEditingHeaderKey(key);
    setHeaderDraft(currentValue);
  };

  const commitHeaderEdit = () => {
    if (!activeSheet || !editingHeaderKey) return;
    const trimmed = headerDraft.trim();
    if (!trimmed) {
      setEditingHeaderKey(null);
      return;
    }

    if (editingHeaderKey === 'title') {
      saveActiveSheet({ ...activeSheet, title: trimmed });
    } else if (
      editingHeaderKey === 'no' ||
      editingHeaderKey === 'material' ||
      editingHeaderKey === 'sat' ||
      editingHeaderKey === 'totalAll'
    ) {
      saveActiveSheet({
        ...activeSheet,
        customHeaders: {
          ...(activeSheet.customHeaders || {}),
          [editingHeaderKey]: trimmed,
        },
      });
    } else if (editingHeaderKey.startsWith('group::')) {
      const targetGroupId = editingHeaderKey.slice('group::'.length);
      const nextSites = activeSheet.sites.map((s) =>
        s.groupId === targetGroupId ? { ...s, groupName: trimmed.toUpperCase() } : s
      );
      saveActiveSheet({ ...activeSheet, sites: nextSites });
    } else if (editingHeaderKey.startsWith('groupJumlah::')) {
      const targetGroupId = editingHeaderKey.slice('groupJumlah::'.length);
      saveActiveSheet({
        ...activeSheet,
        customHeaders: {
          ...(activeSheet.customHeaders || {}),
          groupJumlah: {
            ...(activeSheet.customHeaders?.groupJumlah || {}),
            [targetGroupId]: trimmed,
          },
        },
      });
    } else if (editingHeaderKey.startsWith('site::')) {
      const targetSiteId = editingHeaderKey.slice('site::'.length);
      const nextSites = activeSheet.sites.map((s) =>
        s.id === targetSiteId ? { ...s, name: trimmed.toUpperCase() } : s
      );
      saveActiveSheet({ ...activeSheet, sites: nextSites });
    } else if (editingHeaderKey.startsWith('rabLabel::')) {
      const targetSiteId = editingHeaderKey.slice('rabLabel::'.length);
      const nextSites = activeSheet.sites.map((s) =>
        s.id === targetSiteId ? { ...s, rabLabel: trimmed } : s
      );
      saveActiveSheet({ ...activeSheet, sites: nextSites });
    } else if (editingHeaderKey.startsWith('revisiLabel::')) {
      const targetSiteId = editingHeaderKey.slice('revisiLabel::'.length);
      const nextSites = activeSheet.sites.map((s) =>
        s.id === targetSiteId ? { ...s, revisiLabel: trimmed } : s
      );
      saveActiveSheet({ ...activeSheet, sites: nextSites });
    } else if (editingHeaderKey.startsWith('category::')) {
      const oldCat = editingHeaderKey.slice('category::'.length);
      const nextRows = activeSheet.rows.map((r) =>
        r.category === oldCat ? { ...r, category: trimmed } : r
      );
      saveActiveSheet({ ...activeSheet, rows: nextRows });
      if (categoryFilter === oldCat) {
        setCategoryFilter(trimmed);
      }
    }

    setEditingHeaderKey(null);
    notify('Nama header berhasil diperbarui.');
  };

  // KPI Metrics
  const kpiStats = useMemo(() => {
    if (!activeSheet) {
      return { totalMaterials: 0, totalLocations: 0, totalCategories: 0, revisionSitesCount: 0 };
    }
    return {
      totalMaterials: activeSheet.rows.length,
      totalLocations: activeSheet.sites.length,
      totalCategories: categoriesInSheet.length,
      revisionSitesCount: activeSheet.sites.filter((s) => s.hasRevision).length,
    };
  }, [activeSheet, categoriesInSheet]);

  // Inline cell update
  const handleCellChange = (
    rowId: string,
    siteId: string,
    kind: 'rab' | 'revisi',
    rawVal: string
  ) => {
    if (!activeSheet) return;
    const cleanNum = Math.max(0, Number(rawVal) || 0);
    const nextRows = activeSheet.rows.map((r) => {
      if (r.id !== rowId) return r;
      if (kind === 'revisi') {
        return {
          ...r,
          revisiValues: { ...(r.revisiValues || {}), [siteId]: cleanNum },
        };
      }
      return {
        ...r,
        rabValues: { ...(r.rabValues || {}), [siteId]: cleanNum },
      };
    });
    saveActiveSheet({ ...activeSheet, rows: nextRows });
  };

  const handleGroupTotalChange = (rowId: string, groupId: string, rawVal: string) => {
    if (!activeSheet) return;
    const cleanNum = Math.max(0, Number(rawVal) || 0);
    const nextRows = activeSheet.rows.map((r) => {
      if (r.id !== rowId) return r;
      return {
        ...r,
        manualGroupTotals: { ...(r.manualGroupTotals || {}), [groupId]: cleanNum },
      };
    });
    saveActiveSheet({ ...activeSheet, rows: nextRows });
  };

  const handleResetGroupTotal = (rowId: string, groupId: string) => {
    if (!activeSheet) return;
    const nextRows = activeSheet.rows.map((r) => {
      if (r.id !== rowId) return r;
      const nextManual = { ...(r.manualGroupTotals || {}) };
      delete nextManual[groupId];
      const cleaned: MaterialAllocationRow = { ...r };
      if (Object.keys(nextManual).length > 0) {
        cleaned.manualGroupTotals = nextManual;
      } else {
        delete cleaned.manualGroupTotals;
      }
      return cleaned;
    });
    saveActiveSheet({ ...activeSheet, rows: nextRows });
    notify('JUMLAH dikembalikan ke hitung otomatis.');
  };

  const handleGrandTotalChange = (rowId: string, rawVal: string) => {
    if (!activeSheet) return;
    const cleanNum = Math.max(0, Number(rawVal) || 0);
    const nextRows = activeSheet.rows.map((r) =>
      r.id === rowId ? { ...r, manualGrandTotal: cleanNum } : r
    );
    saveActiveSheet({ ...activeSheet, rows: nextRows });
  };

  const handleResetGrandTotal = (rowId: string) => {
    if (!activeSheet) return;
    const nextRows = activeSheet.rows.map((r) => {
      if (r.id !== rowId) return r;
      const cleaned: MaterialAllocationRow = { ...r };
      delete cleaned.manualGrandTotal;
      return cleaned;
    });
    saveActiveSheet({ ...activeSheet, rows: nextRows });
    notify('TOTAL SEMUA dikembalikan ke hitung otomatis.');
  };

  // Sheet Modal handlers
  const openCreateSheetModal = () => {
    setEditingSheetMeta(null);
    setSheetTitleInput('');
    setSheetSpbjIdInput('');
    setSheetNotesInput('');
    setIsSheetModalOpen(true);
  };

  const openEditSheetModal = (sheet: MaterialAllocationSheet) => {
    setEditingSheetMeta(sheet);
    setSheetTitleInput(sheet.title);
    setSheetSpbjIdInput(sheet.spbjId || '');
    setSheetNotesInput(sheet.notes || '');
    setIsSheetModalOpen(true);
  };

  const handleSubmitSheetModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sheetTitleInput.trim()) return;
    const linkedSpbj = spbjList.find((s) => s.id === sheetSpbjIdInput);

    if (editingSheetMeta) {
      saveActiveSheet({
        ...editingSheetMeta,
        title: sheetTitleInput.trim(),
        spbjId: linkedSpbj?.id || '',
        spbjNumber: linkedSpbj?.spbjNumber || '',
        notes: sheetNotesInput.trim(),
      });
      setIsSheetModalOpen(false);
      notify('Info lembar alokasi material diperbarui.');
      return;
    }

    const templateSites: MaterialAllocationSite[] = activeSheet?.sites.length
      ? activeSheet.sites.map((s, idx) => ({
          ...s,
          id: `SITE-${Date.now()}-${idx}`,
        }))
      : [
          {
            id: `SITE-${Date.now()}-1`,
            groupId: 'GRP-1',
            groupName: 'LOKASI AREA 1',
            name: 'LOKASI A',
            hasRevision: false,
          },
          {
            id: `SITE-${Date.now()}-2`,
            groupId: 'GRP-1',
            groupName: 'LOKASI AREA 1',
            name: 'LOKASI B',
            hasRevision: true,
          },
        ];

    const newSheet: MaterialAllocationSheet = {
      id: `ALLOC-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      title: sheetTitleInput.trim(),
      spbjId: linkedSpbj?.id || '',
      spbjNumber: linkedSpbj?.spbjNumber || '',
      updatedAt: new Date().toISOString().split('T')[0],
      createdBy: currentUser?.name || 'Estimator ME',
      notes: sheetNotesInput.trim(),
      sites: templateSites,
      rows: [],
    };
    onUpsertAllocation(newSheet);
    setSelectedSheetId(newSheet.id);
    setIsSheetModalOpen(false);
    notify('Lembar alokasi material baru dibuat.');
  };

  // Row Modal handlers
  const openAddRowModal = () => {
    if (!activeSheet) return;
    setEditingRow(null);
    setRowCategoryInput(categoriesInSheet[0] || 'MDU JTM');
    setRowMaterialInput('');
    setRowUnitInput('btg');
    setRowNotesInput('');
    const initRab: Record<string, string> = {};
    const initRev: Record<string, string> = {};
    activeSheet.sites.forEach((s) => {
      initRab[s.id] = '0';
      if (s.hasRevision) initRev[s.id] = '0';
    });
    setRowRabValuesInput(initRab);
    setRowRevisiValuesInput(initRev);
    setRowManualGroupTotalsInput({});
    setRowManualGrandTotalInput('');
    setIsRowModalOpen(true);
  };

  const openEditRowModal = (row: MaterialAllocationRow) => {
    if (!activeSheet) return;
    setEditingRow(row);
    setRowCategoryInput(row.category);
    setRowMaterialInput(row.materialName);
    setRowUnitInput(row.unit);
    setRowNotesInput(row.notes || '');
    const initRab: Record<string, string> = {};
    const initRev: Record<string, string> = {};
    activeSheet.sites.forEach((s) => {
      initRab[s.id] = String(row.rabValues?.[s.id] ?? 0);
      if (s.hasRevision) {
        initRev[s.id] = String(row.revisiValues?.[s.id] ?? row.rabValues?.[s.id] ?? 0);
      }
    });
    const initManualGroup: Record<string, string> = {};
    locationGroups.forEach((g) => {
      if (row.manualGroupTotals && row.manualGroupTotals[g.groupId] !== undefined) {
        initManualGroup[g.groupId] = String(row.manualGroupTotals[g.groupId]);
      }
    });
    setRowRabValuesInput(initRab);
    setRowRevisiValuesInput(initRev);
    setRowManualGroupTotalsInput(initManualGroup);
    setRowManualGrandTotalInput(
      row.manualGrandTotal !== undefined ? String(row.manualGrandTotal) : ''
    );
    setIsRowModalOpen(true);
  };

  const handleSubmitRowModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSheet || !rowMaterialInput.trim()) return;

    const parsedRab: Record<string, number> = {};
    const parsedRev: Record<string, number> = {};
    activeSheet.sites.forEach((s) => {
      parsedRab[s.id] = Math.max(0, Number(rowRabValuesInput[s.id]) || 0);
      if (s.hasRevision) {
        parsedRev[s.id] = Math.max(0, Number(rowRevisiValuesInput[s.id]) || 0);
      }
    });

    const parsedManualGroup: Record<string, number> = {};
    locationGroups.forEach((g) => {
      const raw = rowManualGroupTotalsInput[g.groupId];
      if (raw !== undefined && raw.trim() !== '') {
        parsedManualGroup[g.groupId] = Math.max(0, Number(raw) || 0);
      }
    });
    const hasManualGrand = rowManualGrandTotalInput.trim() !== '';
    const parsedManualGrand = hasManualGrand
      ? Math.max(0, Number(rowManualGrandTotalInput) || 0)
      : undefined;

    if (editingRow) {
      const nextRows = activeSheet.rows.map((r) => {
        if (r.id !== editingRow.id) return r;
        const updated: MaterialAllocationRow = {
          ...r,
          category: rowCategoryInput.trim() || 'MDU JTM',
          materialName: rowMaterialInput.trim(),
          unit: rowUnitInput.trim() || 'unit',
          rabValues: parsedRab,
          revisiValues: parsedRev,
          notes: rowNotesInput.trim(),
        };
        if (Object.keys(parsedManualGroup).length > 0) {
          updated.manualGroupTotals = parsedManualGroup;
        } else {
          delete updated.manualGroupTotals;
        }
        if (parsedManualGrand !== undefined) {
          updated.manualGrandTotal = parsedManualGrand;
        } else {
          delete updated.manualGrandTotal;
        }
        return updated;
      });
      saveActiveSheet({ ...activeSheet, rows: nextRows });
      setIsRowModalOpen(false);
      notify('Data material alokasi diperbarui.');
      return;
    }

    const newRow: MaterialAllocationRow = {
      id: `ALR-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      category: rowCategoryInput.trim() || 'MDU JTM',
      materialName: rowMaterialInput.trim(),
      unit: rowUnitInput.trim() || 'unit',
      rabValues: parsedRab,
      revisiValues: parsedRev,
      ...(Object.keys(parsedManualGroup).length > 0 ? { manualGroupTotals: parsedManualGroup } : {}),
      ...(parsedManualGrand !== undefined ? { manualGrandTotal: parsedManualGrand } : {}),
      notes: rowNotesInput.trim(),
    };
    saveActiveSheet({ ...activeSheet, rows: [...activeSheet.rows, newRow] });
    setIsRowModalOpen(false);
    notify('Material baru ditambahkan ke alokasi.');
  };

  const handleDeleteRow = (rowId: string) => {
    if (!activeSheet) return;
    saveActiveSheet({
      ...activeSheet,
      rows: activeSheet.rows.filter((r) => r.id !== rowId),
    });
    notify('Material dihapus dari daftar alokasi.');
  };

  // Site & Group management handlers
  const openSiteModalForGroup = (groupName?: string) => {
    if (groupName) {
      setNewSiteGroupName(groupName);
    } else if (locationGroups[0]?.groupName) {
      setNewSiteGroupName(locationGroups[0].groupName);
    }
    setIsSiteModalOpen(true);
  };

  const handleAddSite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSheet || !newSiteName.trim() || !newSiteGroupName.trim()) return;
    const normalizedGroupName = newSiteGroupName.trim().toUpperCase();
    const existingGroup = locationGroups.find(
      (g) => g.groupName.toUpperCase() === normalizedGroupName
    );
    const groupId = existingGroup
      ? existingGroup.groupId
      : `GRP-${normalizedGroupName.replace(/[^A-Z0-9]+/g, '-').slice(0, 24)}-${Date.now().toString().slice(-4)}`;

    const newSite: MaterialAllocationSite = {
      id: `SITE-${Date.now()}-${Math.floor(10 + Math.random() * 90)}`,
      groupId,
      groupName: normalizedGroupName,
      name: newSiteName.trim().toUpperCase(),
      hasRevision: newSiteHasRevision,
      spbjId: newSiteSpbjId || undefined,
    };

    // Keep sites grouped together by groupId
    const nextSites: MaterialAllocationSite[] = [];
    let inserted = false;
    locationGroups.forEach((g) => {
      g.sites.forEach((s) => nextSites.push(s));
      if (g.groupId === groupId) {
        nextSites.push(newSite);
        inserted = true;
      }
    });
    if (!inserted) {
      nextSites.push(newSite);
    }

    saveActiveSheet({ ...activeSheet, sites: nextSites });
    setNewSiteName('');
    setNewSiteHasRevision(false);
    setNewSiteSpbjId('');
    notify(`Lokasi "${newSite.name}" ditambahkan ke ${normalizedGroupName}.`);
  };

  const handleRenameSite = (siteId: string, newName: string) => {
    if (!activeSheet || !newName.trim()) return;
    const nextSites = activeSheet.sites.map((s) =>
      s.id === siteId ? { ...s, name: newName.trim().toUpperCase() } : s
    );
    saveActiveSheet({ ...activeSheet, sites: nextSites });
  };

  const handleRenameGroup = (groupId: string, newGroupName: string) => {
    if (!activeSheet || !newGroupName.trim()) return;
    const upper = newGroupName.trim().toUpperCase();
    const nextSites = activeSheet.sites.map((s) =>
      s.groupId === groupId ? { ...s, groupName: upper } : s
    );
    saveActiveSheet({ ...activeSheet, sites: nextSites });
  };

  const handleMoveSiteInGroup = (groupId: string, siteId: string, direction: -1 | 1) => {
    if (!activeSheet) return;
    const nextSites: MaterialAllocationSite[] = [];
    locationGroups.forEach((grp) => {
      if (grp.groupId !== groupId) {
        nextSites.push(...grp.sites);
        return;
      }
      const arr = [...grp.sites];
      const idx = arr.findIndex((s) => s.id === siteId);
      const targetIdx = idx + direction;
      if (idx >= 0 && targetIdx >= 0 && targetIdx < arr.length) {
        [arr[idx], arr[targetIdx]] = [arr[targetIdx], arr[idx]];
      }
      nextSites.push(...arr);
    });
    saveActiveSheet({ ...activeSheet, sites: nextSites });
  };

  const handleToggleSiteRevision = (siteId: string) => {
    if (!activeSheet) return;
    const nextSites = activeSheet.sites.map((s) =>
      s.id === siteId ? { ...s, hasRevision: !s.hasRevision } : s
    );
    saveActiveSheet({ ...activeSheet, sites: nextSites });
  };

  const handleDeleteSite = (siteId: string) => {
    if (!activeSheet) return;
    if (activeSheet.sites.length <= 1) {
      notify('Minimal harus tersisa 1 lokasi pada tabel.');
      return;
    }
    const target = activeSheet.sites.find((s) => s.id === siteId);
    const nextSites = activeSheet.sites.filter((s) => s.id !== siteId);
    saveActiveSheet({ ...activeSheet, sites: nextSites });
    notify(`Lokasi "${target?.name || ''}" dihapus dari tabel.`);
  };

  const handleDeleteGroup = (groupId: string) => {
    if (!activeSheet) return;
    const remainingSites = activeSheet.sites.filter((s) => s.groupId !== groupId);
    if (remainingSites.length === 0) {
      notify('Minimal harus tersisa 1 kelompok lokasi pada tabel.');
      return;
    }
    const target = locationGroups.find((g) => g.groupId === groupId);
    saveActiveSheet({ ...activeSheet, sites: remainingSites });
    notify(`Kelompok wilayah "${target?.groupName || ''}" dihapus.`);
  };

  // Export PDF (Landscape A4 matching the exact multi-row teal table)
  const handleDownloadPdf = async () => {
    if (!activeSheet) return;
    setIsExportingPdf(true);
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();
      const margin = 10;

      // Top Header Banner
      doc.setFillColor(30, 41, 59); // Neutral dark slate
      doc.rect(0, 0, pageWidth, 21, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text('ALOKASI MATERIAL PER LOKASI PEKERJAAN', pageWidth / 2, 9, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(
        `PT SAPTA MANUNGGAL KARYA | ${activeSheet.title}${
          activeSheet.spbjNumber ? ` | No. SPBJ: ${activeSheet.spbjNumber}` : ''
        } | Update: ${activeSheet.updatedAt}`,
        pageWidth / 2,
        15.8,
        { align: 'center' }
      );

      // Build 3-row autoTable head using custom header labels
      const headRow1: any[] = [
        { content: headerNo, rowSpan: 3, styles: { halign: 'center', valign: 'middle' } },
        { content: headerMaterial, rowSpan: 3, styles: { halign: 'center', valign: 'middle' } },
        { content: headerSat, rowSpan: 3, styles: { halign: 'center', valign: 'middle' } },
      ];
      const headRow2: any[] = [];
      const headRow3: any[] = [];

      const redColumnIndices = new Set<number>();
      const sumColumnIndices = new Set<number>();
      let colCursor = 3;

      locationGroups.forEach((grp) => {
        const grpSpan = grp.sites.reduce((acc, s) => acc + (s.hasRevision ? 2 : 1), 0) + 1;
        headRow1.push({
          content: grp.groupName,
          colSpan: grpSpan,
          styles: { halign: 'center', valign: 'middle' },
        });
        grp.sites.forEach((site) => {
          if (site.hasRevision) {
            headRow2.push({
              content: site.name,
              colSpan: 2,
              styles: { halign: 'center', valign: 'middle' },
            });
            headRow3.push({ content: getSiteRabLabel(site), styles: { halign: 'center' } });
            redColumnIndices.add(colCursor);
            colCursor += 1;
            headRow3.push({ content: getSiteRevisiLabel(site), styles: { halign: 'center' } });
            colCursor += 1;
          } else {
            headRow2.push({
              content: site.name,
              styles: { halign: 'center', valign: 'middle' },
            });
            headRow3.push({ content: getSiteRabLabel(site), styles: { halign: 'center' } });
            colCursor += 1;
          }
        });
        headRow2.push({
          content: getGroupJumlahLabel(grp.groupId),
          rowSpan: 2,
          styles: { halign: 'center', valign: 'middle' },
        });
        sumColumnIndices.add(colCursor);
        colCursor += 1;
      });

      const totalCols = colCursor;
      const bodyRows: any[] = [];

      groupedDisplayRows.forEach((grpCat) => {
        // Category header row
        bodyRows.push([
          {
            content: grpCat.category,
            colSpan: totalCols,
            styles: {
              fillColor: [203, 213, 225],
              textColor: [15, 23, 42],
              fontStyle: 'bolditalic',
              halign: 'left',
            },
          },
        ]);

        grpCat.rows.forEach((row, idx) => {
          const cells: any[] = [
            { content: String(idx + 1), styles: { halign: 'center' } },
            { content: row.materialName, styles: { halign: 'left' } },
            { content: row.unit, styles: { halign: 'center', fontStyle: 'bold' } },
          ];
          locationGroups.forEach((locGrp) => {
            locGrp.sites.forEach((site) => {
              const rabVal = row.rabValues?.[site.id] ?? 0;
              if (site.hasRevision) {
                cells.push({
                  content: formatQty(rabVal),
                  styles: { halign: 'right', textColor: [220, 38, 38], fontStyle: 'bold' },
                });
                const revVal = row.revisiValues?.[site.id] ?? rabVal;
                cells.push({
                  content: formatQty(revVal),
                  styles: { halign: 'right' },
                });
              } else {
                cells.push({
                  content: formatQty(rabVal),
                  styles: { halign: 'right' },
                });
              }
            });
            const grpSum = getGroupTotal(row, locGrp);
            cells.push({
              content: formatQty(grpSum),
              styles: { halign: 'right', fontStyle: 'bold' },
            });
          });
          bodyRows.push(cells);
        });
      });

      autoTable(doc, {
        startY: 25,
        margin: { left: margin, right: margin },
        head: [headRow1, headRow2, headRow3],
        body: bodyRows,
        theme: 'grid',
        headStyles: {
          fillColor: [51, 65, 85], // Neutral slate header
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 6.5,
          lineColor: [148, 163, 184],
          lineWidth: 0.2,
          cellPadding: 1.8,
        },
        styles: {
          fontSize: 6.8,
          cellPadding: 1.6,
          lineColor: [148, 163, 184],
          lineWidth: 0.2,
          textColor: [15, 23, 42],
          valign: 'middle',
        },
        columnStyles: {
          0: { cellWidth: 8 },
          1: { cellWidth: 56 },
          2: { cellWidth: 10 },
        },
      });

      const safeTitle = activeSheet.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
        .slice(0, 48);
      const finalFileName = `alokasi_material_${safeTitle || 'proyek'}_${
        new Date().toISOString().split('T')[0]
      }.pdf`;

      const result = await exportPdfCrossPlatform(doc, finalFileName, { suppressGlobalSheet: true });
      setReadyPdf((prev) => {
        if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
        return result;
      });
      setShowInlinePreview(false);
      if (result.needsManualFallback) {
        setShowPdfModal(true);
        notify('PDF Alokasi Material siap diunduh / dibagikan.');
      } else {
        notify('PDF Alokasi Material berhasil diunduh.');
      }
    } catch (err) {
      console.error('Export PDF Alokasi Material failed:', err);
      notify('Gagal membuat file PDF Alokasi Material.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="space-y-4 pb-12">
      {/* Toast Notice */}
      {statusNotice && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-3 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border border-slate-700 dark:border-slate-300 px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400 dark:text-emerald-600" />
          <span>{statusNotice}</span>
          {readyPdf && (
            <button
              type="button"
              onClick={() => setShowPdfModal(true)}
              className="px-2.5 py-1 rounded-lg bg-white/15 dark:bg-slate-900/10 hover:bg-white/25 dark:hover:bg-slate-900/20 text-xs font-semibold cursor-pointer"
            >
              Opsi HP / Bagikan
            </button>
          )}
        </div>
      )}

      {/* Top Banner Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              Distribusi Material RAB &amp; Revisi
            </span>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight">
              Alokasi Material Per Lokasi Pekerjaan
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-xs max-w-2xl">
              Kelola distribusi material MDU JTM, MDU JTR, MDU GARDU dan lainnya per wilayah kerja lengkap dengan perbandingan kolom RAB vs Revisi serta total otomatis.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-1 rounded-lg text-xs font-medium">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Tabel Edit Matriks
              </button>
              <button
                type="button"
                onClick={() => setViewMode('live-paper')}
                className={`px-3 py-1.5 rounded-md transition-colors flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'live-paper'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Live Paper</span>
              </button>
            </div>

            {activeSheet && (
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={isExportingPdf}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 font-semibold rounded-lg text-xs transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isExportingPdf ? 'Menyusun PDF...' : 'Download PDF'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={openCreateSheetModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 font-semibold rounded-lg text-xs transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Lembar Baru</span>
            </button>
          </div>
        </div>
      </div>

      {/* Empty State */}
      {!activeSheet ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-4">
          <Layers className="w-10 h-10 text-slate-400 mx-auto" />
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Belum Ada Lembar Alokasi Material
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Buat lembar alokasi material baru untuk membagi kuantitas material ke beberapa lokasi pekerjaan.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateSheetModal}
            className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 font-semibold rounded-lg text-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Buat Alokasi Material Pertama</span>
          </button>
        </div>
      ) : (
        <>
          {/* Sheet Selector & Location Control Bar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 print:hidden">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
              <div className="flex-1 min-w-0">
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                  Pilih Dokumen Alokasi ({allocations.length} Tersimpan)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={activeSheet.id}
                    onChange={(e) => setSelectedSheetId(e.target.value)}
                    className="flex-1 min-w-[240px] bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-slate-500"
                  >
                    {allocations.map((sheet) => (
                      <option key={sheet.id} value={sheet.id}>
                        {sheet.title} ({sheet.rows.length} Item · {sheet.sites.length} Lokasi)
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => openEditSheetModal(activeSheet)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit Info</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsSiteModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                    <span>Kelola Kolom Lokasi</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfirmDeleteSheetId(activeSheet.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 border border-slate-300 dark:border-slate-700 hover:border-rose-300 dark:hover:border-rose-800 rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus Lembar</span>
                  </button>
                </div>
              </div>

              {/* KPI Summary */}
              <div className="grid grid-cols-3 gap-2 shrink-0">
                <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-center">
                  <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase">
                    Item Material
                  </div>
                  <div className="text-base font-bold text-slate-900 dark:text-white font-mono tabular-nums">
                    {kpiStats.totalMaterials}
                  </div>
                </div>
                <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-center">
                  <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase">
                    Lokasi / Desa
                  </div>
                  <div className="text-base font-bold text-slate-900 dark:text-white font-mono tabular-nums">
                    {kpiStats.totalLocations}
                  </div>
                </div>
                <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-center">
                  <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase">
                    Kolom Revisi
                  </div>
                  <div className="text-base font-bold text-slate-900 dark:text-white font-mono tabular-nums">
                    {kpiStats.revisionSitesCount}
                  </div>
                </div>
              </div>
            </div>

            {(activeSheet.spbjNumber || activeSheet.notes) && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400 pt-2.5 border-t border-slate-200 dark:border-slate-800">
                {activeSheet.spbjNumber && (
                  <span>
                    <strong className="text-slate-700 dark:text-slate-200">No. SPBJ:</strong>{' '}
                    <span className="font-mono text-slate-800 dark:text-slate-200">
                      {activeSheet.spbjNumber}
                    </span>
                  </span>
                )}
                {activeSheet.notes && (
                  <span>
                    <strong className="text-slate-700 dark:text-slate-200">Keterangan:</strong>{' '}
                    {activeSheet.notes}
                  </span>
                )}
              </div>
            )}
          </div>

          {viewMode === 'live-paper' ? (
            <div className="bg-white text-slate-900 rounded-xl border border-slate-300 p-4 sm:p-6 shadow-sm space-y-5">
              {/* Paper Header */}
              <div className="border-b-2 border-slate-800 pb-4 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
                <div>
                  <span className="text-[10px] font-bold text-slate-600 tracking-widest uppercase block mb-0.5">
                    PT SAPTA MANUNGGAL KARYA
                  </span>
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900 uppercase tracking-tight">
                    Alokasi Material — {activeSheet.title}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {activeSheet.spbjNumber ? `No. SPBJ: ${activeSheet.spbjNumber} · ` : ''}
                    Update: {activeSheet.updatedAt} · Angka berwarna merah menandakan nilai RAB sebelum Revisi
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
                    className="px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Cetak / Print</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('table')}
                    className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Kembali ke Edit
                  </button>
                </div>
              </div>

              {/* Spreadsheet Matrix Paper View */}
              <div className="overflow-x-auto border border-slate-800">
                <table className="w-full border-collapse text-[11px] text-slate-900">
                  <thead>
                    <tr className="bg-slate-800 text-white font-bold uppercase text-[10px]">
                      <th rowSpan={3} className="border border-slate-400 px-2 py-2 text-center w-9">
                        {headerNo}
                      </th>
                      <th rowSpan={3} className="border border-slate-400 px-3 py-2 text-center min-w-[230px]">
                        {headerMaterial}
                      </th>
                      <th rowSpan={3} className="border border-slate-400 px-2 py-2 text-center w-12">
                        {headerSat}
                      </th>
                      {locationGroups.map((grp) => {
                        const grpSpan =
                          grp.sites.reduce((acc, s) => acc + (s.hasRevision ? 2 : 1), 0) + 1;
                        return (
                          <th
                            key={grp.groupId}
                            colSpan={grpSpan}
                            className="border border-slate-400 px-2 py-2 text-center tracking-wide"
                          >
                            {grp.groupName}
                          </th>
                        );
                      })}
                    </tr>
                    <tr className="bg-slate-700 text-white font-bold uppercase text-[10px]">
                      {locationGroups.map((grp) => (
                        <React.Fragment key={grp.groupId}>
                          {grp.sites.map((site) => (
                            <th
                              key={site.id}
                              colSpan={site.hasRevision ? 2 : 1}
                              className="border border-slate-400 px-2 py-1.5 text-center"
                            >
                              {site.name}
                            </th>
                          ))}
                          <th
                            rowSpan={2}
                            className="border border-slate-400 px-2.5 py-1.5 text-center"
                          >
                            {getGroupJumlahLabel(grp.groupId)}
                          </th>
                        </React.Fragment>
                      ))}
                    </tr>
                    <tr className="bg-slate-700 text-slate-100 font-bold uppercase text-[10px]">
                      {locationGroups.map((grp) => (
                        <React.Fragment key={grp.groupId}>
                          {grp.sites.map((site) => (
                            <React.Fragment key={site.id}>
                              <th className="border border-slate-400 px-2 py-1 text-center">
                                {getSiteRabLabel(site)}
                              </th>
                              {site.hasRevision && (
                                <th className="border border-slate-400 px-2 py-1 text-center">
                                  {getSiteRevisiLabel(site)}
                                </th>
                              )}
                            </React.Fragment>
                          ))}
                        </React.Fragment>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {groupedDisplayRows.map((catGrp) => {
                      const totalDataCols =
                        3 +
                        locationGroups.reduce(
                          (acc, g) =>
                            acc + g.sites.reduce((a, s) => a + (s.hasRevision ? 2 : 1), 0) + 1,
                          0
                        );
                      return (
                        <React.Fragment key={catGrp.category}>
                          <tr className="bg-slate-200/90 font-bold italic text-slate-900">
                            <td
                              colSpan={totalDataCols}
                              className="border border-slate-400 px-2.5 py-1 text-left uppercase tracking-wide"
                            >
                              {catGrp.category}
                            </td>
                          </tr>
                          {catGrp.rows.map((row, idx) => (
                            <tr key={row.id} className="hover:bg-slate-50">
                              <td className="border border-slate-300 px-2 py-1.5 text-center font-mono tabular-nums">
                                {idx + 1}
                              </td>
                              <td className="border border-slate-300 px-2.5 py-1.5 font-medium text-slate-900">
                                {row.materialName}
                              </td>
                              <td className="border border-slate-300 px-2 py-1.5 text-center font-bold">
                                {row.unit}
                              </td>
                              {locationGroups.map((locGrp) => (
                                <React.Fragment key={locGrp.groupId}>
                                  {locGrp.sites.map((site) => {
                                    const rabVal = row.rabValues?.[site.id] ?? 0;
                                    const revVal = row.revisiValues?.[site.id] ?? rabVal;
                                    return (
                                      <React.Fragment key={site.id}>
                                        <td
                                          className={`border border-slate-300 px-2 py-1.5 text-right font-mono tabular-nums font-bold ${
                                            site.hasRevision ? 'text-rose-600' : 'text-slate-900'
                                          }`}
                                        >
                                          {formatQty(rabVal)}
                                        </td>
                                        {site.hasRevision && (
                                          <td className="border border-slate-300 px-2 py-1.5 text-right font-mono tabular-nums font-bold text-slate-900">
                                            {formatQty(revVal)}
                                          </td>
                                        )}
                                      </React.Fragment>
                                    );
                                  })}
                                  <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono tabular-nums font-bold bg-slate-50 text-slate-900">
                                    {formatQty(getGroupTotal(row, locGrp))}
                                  </td>
                                </React.Fragment>
                              ))}
                            </tr>
                          ))}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <>
              {/* Filter & Action Toolbar */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 flex-1">
                  <div className="relative flex-1 min-w-[200px] max-w-sm">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Cari material, kategori, satuan..."
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-slate-500"
                    />
                  </div>

                  <div className="flex flex-wrap bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-1 rounded-lg text-[11px] font-medium">
                    <button
                      type="button"
                      onClick={() => setCategoryFilter('ALL')}
                      className={`px-2.5 py-1.5 rounded-md cursor-pointer transition-colors ${
                        categoryFilter === 'ALL'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold shadow-2xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Semua ({activeSheet.rows.length})
                    </button>
                    {categoriesInSheet.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategoryFilter(cat)}
                        className={`px-2.5 py-1.5 rounded-md cursor-pointer transition-colors ${
                          categoryFilter === cat
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold shadow-2xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openSiteModalForGroup()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Tambah / Kurangi Lokasi</span>
                  </button>
                  <button
                    type="button"
                    onClick={openAddRowModal}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Material</span>
                  </button>
                </div>
              </div>

              {/* Interactive Matrix Table */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
                <div className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                  {editingHeaderKey === 'title' ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        autoFocus
                        value={headerDraft}
                        onChange={(e) => setHeaderDraft(e.target.value)}
                        onBlur={commitHeaderEdit}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitHeaderEdit();
                          if (e.key === 'Escape') setEditingHeaderKey(null);
                        }}
                        className="bg-white dark:bg-slate-900 border border-slate-400 dark:border-slate-500 rounded-lg px-2.5 py-1 text-xs sm:text-sm font-bold uppercase text-slate-900 dark:text-white focus:outline-none min-w-[260px]"
                      />
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          commitHeaderEdit();
                        }}
                        className="p-1 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-md cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => startEditHeader('title', activeSheet.title)}
                      className="group inline-flex items-center gap-2 font-bold text-xs sm:text-sm tracking-wide uppercase hover:text-slate-600 dark:hover:text-slate-300 transition-colors cursor-pointer text-left"
                      title="Klik untuk edit judul tabel"
                    >
                      <span>{activeSheet.title}</span>
                      <Pencil className="w-3 h-3 opacity-50 group-hover:opacity-100" />
                    </button>
                  )}
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Klik header, kategori, RAB/REVISI, atau JUMLAH untuk edit langsung — gunakan + / × pada lokasi
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 uppercase text-[10px] font-bold">
                        <th
                          rowSpan={3}
                          className="px-2.5 py-2.5 text-center border border-slate-200 dark:border-slate-700 w-10"
                        >
                          {editingHeaderKey === 'no' ? (
                            <input
                              type="text"
                              autoFocus
                              value={headerDraft}
                              onChange={(e) => setHeaderDraft(e.target.value)}
                              onBlur={commitHeaderEdit}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitHeaderEdit();
                                if (e.key === 'Escape') setEditingHeaderKey(null);
                              }}
                              className="w-12 bg-white dark:bg-slate-950 border border-slate-400 dark:border-slate-500 rounded px-1 py-0.5 text-center text-[10px] text-slate-900 dark:text-white focus:outline-none"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => startEditHeader('no', headerNo)}
                              className="inline-flex items-center gap-1 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer"
                              title="Klik untuk edit header NO"
                            >
                              <span>{headerNo}</span>
                            </button>
                          )}
                        </th>
                        <th
                          rowSpan={3}
                          className="px-3 py-2.5 text-left border border-slate-200 dark:border-slate-700 min-w-[240px]"
                        >
                          {editingHeaderKey === 'material' ? (
                            <input
                              type="text"
                              autoFocus
                              value={headerDraft}
                              onChange={(e) => setHeaderDraft(e.target.value)}
                              onBlur={commitHeaderEdit}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitHeaderEdit();
                                if (e.key === 'Escape') setEditingHeaderKey(null);
                              }}
                              className="w-full bg-white dark:bg-slate-950 border border-slate-400 dark:border-slate-500 rounded px-2 py-0.5 text-[10px] text-slate-900 dark:text-white focus:outline-none"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => startEditHeader('material', headerMaterial)}
                              className="group inline-flex items-center gap-1.5 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer"
                              title="Klik untuk edit header MATERIAL"
                            >
                              <span>{headerMaterial}</span>
                              <Pencil className="w-2.5 h-2.5 opacity-40 group-hover:opacity-100" />
                            </button>
                          )}
                        </th>
                        <th
                          rowSpan={3}
                          className="px-2.5 py-2.5 text-center border border-slate-200 dark:border-slate-700 w-14"
                        >
                          {editingHeaderKey === 'sat' ? (
                            <input
                              type="text"
                              autoFocus
                              value={headerDraft}
                              onChange={(e) => setHeaderDraft(e.target.value)}
                              onBlur={commitHeaderEdit}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitHeaderEdit();
                                if (e.key === 'Escape') setEditingHeaderKey(null);
                              }}
                              className="w-12 bg-white dark:bg-slate-950 border border-slate-400 dark:border-slate-500 rounded px-1 py-0.5 text-center text-[10px] text-slate-900 dark:text-white focus:outline-none"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => startEditHeader('sat', headerSat)}
                              className="inline-flex items-center gap-1 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer"
                              title="Klik untuk edit header SAT"
                            >
                              <span>{headerSat}</span>
                            </button>
                          )}
                        </th>
                        {locationGroups.map((grp) => {
                          const grpSpan =
                            grp.sites.reduce((acc, s) => acc + (s.hasRevision ? 2 : 1), 0) + 1;
                          const grpEditKey = `group::${grp.groupId}`;
                          return (
                            <th
                              key={grp.groupId}
                              colSpan={grpSpan}
                              className="px-2.5 py-2 text-center border border-slate-200 dark:border-slate-700 tracking-wider"
                            >
                              <div className="flex items-center justify-center gap-1.5">
                                {editingHeaderKey === grpEditKey ? (
                                  <input
                                    type="text"
                                    autoFocus
                                    value={headerDraft}
                                    onChange={(e) => setHeaderDraft(e.target.value)}
                                    onBlur={commitHeaderEdit}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') commitHeaderEdit();
                                      if (e.key === 'Escape') setEditingHeaderKey(null);
                                    }}
                                    className="bg-white dark:bg-slate-950 border border-slate-400 dark:border-slate-500 rounded px-2 py-0.5 text-center text-[10px] uppercase text-slate-900 dark:text-white focus:outline-none min-w-[140px]"
                                  />
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => startEditHeader(grpEditKey, grp.groupName)}
                                    className="group inline-flex items-center gap-1 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer"
                                    title="Klik untuk edit nama kelompok lokasi"
                                  >
                                    <span>{grp.groupName}</span>
                                    <Pencil className="w-2.5 h-2.5 opacity-40 group-hover:opacity-100" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openSiteModalForGroup(grp.groupName)}
                                  className="inline-flex items-center justify-center w-4 h-4 rounded bg-white dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 cursor-pointer"
                                  title={`Tambah lokasi baru ke ${grp.groupName}`}
                                >
                                  <Plus className="w-2.5 h-2.5" />
                                </button>
                                {locationGroups.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteGroup(grp.groupId)}
                                    className="inline-flex items-center justify-center w-4 h-4 rounded bg-white dark:bg-slate-700 hover:bg-rose-50 dark:hover:bg-rose-950/60 text-slate-500 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 border border-slate-300 dark:border-slate-600 cursor-pointer"
                                    title={`Hapus seluruh kelompok ${grp.groupName}`}
                                  >
                                    <X className="w-2.5 h-2.5" />
                                  </button>
                                )}
                              </div>
                            </th>
                          );
                        })}
                        <th
                          rowSpan={3}
                          className="px-3 py-2.5 text-center border border-slate-200 dark:border-slate-700 bg-slate-200/70 dark:bg-slate-800/90 whitespace-nowrap"
                        >
                          {editingHeaderKey === 'totalAll' ? (
                            <input
                              type="text"
                              autoFocus
                              value={headerDraft}
                              onChange={(e) => setHeaderDraft(e.target.value)}
                              onBlur={commitHeaderEdit}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitHeaderEdit();
                                if (e.key === 'Escape') setEditingHeaderKey(null);
                              }}
                              className="w-24 bg-white dark:bg-slate-950 border border-slate-400 dark:border-slate-500 rounded px-1.5 py-0.5 text-center text-[10px] uppercase text-slate-900 dark:text-white focus:outline-none"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => startEditHeader('totalAll', headerTotalAll)}
                              className="group inline-flex items-center gap-1 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer"
                              title="Klik untuk edit header TOTAL SEMUA"
                            >
                              <span>{headerTotalAll}</span>
                              <Pencil className="w-2.5 h-2.5 opacity-40 group-hover:opacity-100" />
                            </button>
                          )}
                        </th>
                        <th
                          rowSpan={3}
                          className="px-3 py-2.5 text-center border border-slate-200 dark:border-slate-700 bg-slate-200/70 dark:bg-slate-800/90"
                        >
                          AKSI
                        </th>
                      </tr>
                      <tr className="bg-slate-100/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 uppercase text-[10px] font-bold">
                        {locationGroups.map((grp) => {
                          const grpJumlahKey = `groupJumlah::${grp.groupId}`;
                          const grpJumlahLabel = getGroupJumlahLabel(grp.groupId);
                          return (
                            <React.Fragment key={grp.groupId}>
                              {grp.sites.map((site) => {
                                const siteEditKey = `site::${site.id}`;
                                return (
                                  <th
                                    key={site.id}
                                    colSpan={site.hasRevision ? 2 : 1}
                                    className="px-2 py-2 text-center border border-slate-200 dark:border-slate-700 whitespace-nowrap"
                                  >
                                    <div className="flex items-center justify-center gap-1">
                                      {editingHeaderKey === siteEditKey ? (
                                        <input
                                          type="text"
                                          autoFocus
                                          value={headerDraft}
                                          onChange={(e) => setHeaderDraft(e.target.value)}
                                          onBlur={commitHeaderEdit}
                                          onKeyDown={(e) => {
                                            if (e.key === 'Enter') commitHeaderEdit();
                                            if (e.key === 'Escape') setEditingHeaderKey(null);
                                          }}
                                          className="bg-white dark:bg-slate-950 border border-slate-400 dark:border-slate-500 rounded px-1.5 py-0.5 text-center text-[10px] uppercase text-slate-900 dark:text-white focus:outline-none min-w-[80px]"
                                        />
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => startEditHeader(siteEditKey, site.name)}
                                          className="group inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                          title="Klik untuk edit nama lokasi"
                                        >
                                          <span>{site.name}</span>
                                          <Pencil className="w-2.5 h-2.5 opacity-35 group-hover:opacity-100" />
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => handleToggleSiteRevision(site.id)}
                                        className={`px-1 py-0.5 rounded text-[9px] font-bold border cursor-pointer ${
                                          site.hasRevision
                                            ? 'bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900 border-slate-800 dark:border-slate-200'
                                            : 'bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-slate-300 dark:border-slate-600 hover:text-slate-900 dark:hover:text-white'
                                        }`}
                                        title={
                                          site.hasRevision
                                            ? 'Klik untuk matikan kolom REVISI'
                                            : 'Klik untuk aktifkan kolom REVISI'
                                        }
                                      >
                                        REV
                                      </button>
                                      {activeSheet.sites.length > 1 && (
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteSite(site.id)}
                                          className="inline-flex items-center justify-center w-4 h-4 rounded bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/60 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 border border-slate-300 dark:border-slate-600 cursor-pointer"
                                          title={`Hapus lokasi ${site.name}`}
                                        >
                                          <X className="w-2.5 h-2.5" />
                                        </button>
                                      )}
                                    </div>
                                  </th>
                                );
                              })}
                              <th
                                rowSpan={2}
                                className="px-3 py-2 text-center border border-slate-200 dark:border-slate-700 bg-slate-200/70 dark:bg-slate-800/90 text-slate-800 dark:text-slate-100"
                              >
                                {editingHeaderKey === grpJumlahKey ? (
                                  <input
                                    type="text"
                                    autoFocus
                                    value={headerDraft}
                                    onChange={(e) => setHeaderDraft(e.target.value)}
                                    onBlur={commitHeaderEdit}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') commitHeaderEdit();
                                      if (e.key === 'Escape') setEditingHeaderKey(null);
                                    }}
                                    className="w-20 bg-white dark:bg-slate-950 border border-slate-400 dark:border-slate-500 rounded px-1.5 py-0.5 text-center text-[10px] uppercase text-slate-900 dark:text-white focus:outline-none"
                                  />
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => startEditHeader(grpJumlahKey, grpJumlahLabel)}
                                    className="group inline-flex items-center gap-1 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer"
                                    title="Klik untuk edit header JUMLAH"
                                  >
                                    <span>{grpJumlahLabel}</span>
                                    <Pencil className="w-2.5 h-2.5 opacity-35 group-hover:opacity-100" />
                                  </button>
                                )}
                              </th>
                            </React.Fragment>
                          );
                        })}
                      </tr>
                      <tr className="bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 uppercase text-[10px] font-semibold">
                        {locationGroups.map((grp) => (
                          <React.Fragment key={grp.groupId}>
                            {grp.sites.map((site) => {
                              const rabHeaderKey = `rabLabel::${site.id}`;
                              const revHeaderKey = `revisiLabel::${site.id}`;
                              const rabLbl = getSiteRabLabel(site);
                              const revLbl = getSiteRevisiLabel(site);
                              return (
                                <React.Fragment key={site.id}>
                                  <th
                                    className={`px-2 py-1.5 text-center border border-slate-200 dark:border-slate-700 min-w-[76px] ${
                                      site.hasRevision ? 'text-rose-600 dark:text-rose-400' : ''
                                    }`}
                                  >
                                    {editingHeaderKey === rabHeaderKey ? (
                                      <input
                                        type="text"
                                        autoFocus
                                        value={headerDraft}
                                        onChange={(e) => setHeaderDraft(e.target.value)}
                                        onBlur={commitHeaderEdit}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') commitHeaderEdit();
                                          if (e.key === 'Escape') setEditingHeaderKey(null);
                                        }}
                                        className="w-16 bg-white dark:bg-slate-950 border border-slate-400 dark:border-slate-500 rounded px-1 py-0.5 text-center text-[10px] uppercase text-slate-900 dark:text-white focus:outline-none"
                                      />
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => startEditHeader(rabHeaderKey, rabLbl)}
                                        className="hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                        title="Klik untuk edit label kolom RAB"
                                      >
                                        {rabLbl}
                                      </button>
                                    )}
                                  </th>
                                  {site.hasRevision && (
                                    <th className="px-2 py-1.5 text-center border border-slate-200 dark:border-slate-700 min-w-[76px] text-slate-900 dark:text-white font-bold">
                                      {editingHeaderKey === revHeaderKey ? (
                                        <input
                                          type="text"
                                          autoFocus
                                          value={headerDraft}
                                          onChange={(e) => setHeaderDraft(e.target.value)}
                                          onBlur={commitHeaderEdit}
                                          onKeyDown={(e) => {
                                            if (e.key === 'Enter') commitHeaderEdit();
                                            if (e.key === 'Escape') setEditingHeaderKey(null);
                                          }}
                                          className="w-16 bg-white dark:bg-slate-950 border border-slate-400 dark:border-slate-500 rounded px-1 py-0.5 text-center text-[10px] uppercase text-slate-900 dark:text-white focus:outline-none"
                                        />
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => startEditHeader(revHeaderKey, revLbl)}
                                          className="hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer"
                                          title="Klik untuk edit label kolom REVISI"
                                        >
                                          {revLbl}
                                        </button>
                                      )}
                                    </th>
                                  )}
                                </React.Fragment>
                              );
                            })}
                          </React.Fragment>
                        ))}
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {groupedDisplayRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={
                              5 +
                              locationGroups.reduce(
                                (acc, g) =>
                                  acc + g.sites.reduce((a, s) => a + (s.hasRevision ? 2 : 1), 0) + 1,
                                0
                              )
                            }
                            className="text-center py-10 text-slate-500 dark:text-slate-400"
                          >
                            Belum ada data material pada filter ini. Klik{' '}
                            <strong className="text-slate-900 dark:text-white">Tambah Material</strong> untuk mengisi daftar.
                          </td>
                        </tr>
                      ) : (
                        groupedDisplayRows.map((catGrp) => {
                          const totalCols =
                            5 +
                            locationGroups.reduce(
                              (acc, g) =>
                                acc + g.sites.reduce((a, s) => a + (s.hasRevision ? 2 : 1), 0) + 1,
                              0
                            );
                          const catEditKey = `category::${catGrp.category}`;
                          return (
                            <React.Fragment key={catGrp.category}>
                              <tr className="bg-slate-100 dark:bg-slate-800/60">
                                <td
                                  colSpan={totalCols}
                                  className="px-3 py-2 font-bold italic text-slate-800 dark:text-slate-200 uppercase tracking-wider text-xs border-y border-slate-200 dark:border-slate-700"
                                >
                                  {editingHeaderKey === catEditKey ? (
                                    <input
                                      type="text"
                                      autoFocus
                                      value={headerDraft}
                                      onChange={(e) => setHeaderDraft(e.target.value)}
                                      onBlur={commitHeaderEdit}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') commitHeaderEdit();
                                        if (e.key === 'Escape') setEditingHeaderKey(null);
                                      }}
                                      className="bg-white dark:bg-slate-950 border border-slate-400 dark:border-slate-500 rounded px-2 py-0.5 text-xs font-bold uppercase text-slate-900 dark:text-white focus:outline-none min-w-[200px]"
                                    />
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => startEditHeader(catEditKey, catGrp.category)}
                                      className="group inline-flex items-center gap-1.5 hover:text-slate-950 dark:hover:text-white cursor-pointer"
                                      title="Klik untuk edit nama kategori / sub-header"
                                    >
                                      <span>{catGrp.category}</span>
                                      <Pencil className="w-3 h-3 opacity-40 group-hover:opacity-100" />
                                    </button>
                                  )}
                                </td>
                              </tr>
                              {catGrp.rows.map((row, idx) => {
                                const grandKey = `${row.id}::grand`;
                                const grandManual = isGrandTotalManual(row);
                                const grandVal = getRowGrandTotal(row);
                                return (
                                  <tr key={row.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                                    <td className="px-2.5 py-2 text-center font-mono tabular-nums text-slate-500 dark:text-slate-400 border-r border-slate-200 dark:border-slate-800">
                                      {idx + 1}
                                    </td>
                                    <td className="px-3 py-2 border-r border-slate-200 dark:border-slate-800">
                                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                                        {row.materialName}
                                      </div>
                                      {row.notes && (
                                        <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                                          {row.notes}
                                        </div>
                                      )}
                                    </td>
                                    <td className="px-2.5 py-2 text-center font-medium text-slate-600 dark:text-slate-300 border-r border-slate-200 dark:border-slate-800">
                                      {row.unit}
                                    </td>
                                    {locationGroups.map((locGrp) => {
                                      const grpKey = `${row.id}::grp::${locGrp.groupId}`;
                                      const grpManual = isGroupTotalManual(row, locGrp);
                                      const grpVal = getGroupTotal(row, locGrp);
                                      return (
                                        <React.Fragment key={locGrp.groupId}>
                                          {locGrp.sites.map((site) => {
                                            const rabVal = row.rabValues?.[site.id] ?? 0;
                                            const rabKey = `${row.id}::${site.id}::rab`;
                                            const revVal = row.revisiValues?.[site.id] ?? rabVal;
                                            const revKey = `${row.id}::${site.id}::rev`;
                                            return (
                                              <React.Fragment key={site.id}>
                                                <td className="px-1.5 py-1.5 border-r border-slate-200 dark:border-slate-800">
                                                  {editingCellKey === rabKey ? (
                                                    <input
                                                      type="number"
                                                      min={0}
                                                      step="any"
                                                      autoFocus
                                                      value={rabVal}
                                                      onBlur={() => setEditingCellKey(null)}
                                                      onKeyDown={(e) => {
                                                        if (e.key === 'Enter' || e.key === 'Escape') {
                                                          setEditingCellKey(null);
                                                        }
                                                      }}
                                                      onChange={(e) =>
                                                        handleCellChange(
                                                          row.id,
                                                          site.id,
                                                          'rab',
                                                          e.target.value
                                                        )
                                                      }
                                                      className={`w-full min-w-[68px] text-right bg-white dark:bg-slate-950 border border-slate-400 dark:border-slate-500 rounded px-2 py-1 font-mono tabular-nums font-bold focus:outline-none ${
                                                        site.hasRevision ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'
                                                      }`}
                                                    />
                                                  ) : (
                                                    <button
                                                      type="button"
                                                      onClick={() => setEditingCellKey(rabKey)}
                                                      className={`w-full text-right px-2 py-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 font-mono tabular-nums font-semibold cursor-pointer ${
                                                        site.hasRevision
                                                          ? 'text-rose-600 dark:text-rose-400'
                                                          : rabVal === 0
                                                          ? 'text-slate-400 dark:text-slate-600'
                                                          : 'text-slate-800 dark:text-slate-100'
                                                      }`}
                                                      title={`Klik untuk ubah nilai ${getSiteRabLabel(site)}`}
                                                    >
                                                      {formatQty(rabVal)}
                                                    </button>
                                                  )}
                                                </td>
                                                {site.hasRevision && (
                                                  <td className="px-1.5 py-1.5 border-r border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/25">
                                                    {editingCellKey === revKey ? (
                                                      <input
                                                        type="number"
                                                        min={0}
                                                        step="any"
                                                        autoFocus
                                                        value={revVal}
                                                        onBlur={() => setEditingCellKey(null)}
                                                        onKeyDown={(e) => {
                                                          if (e.key === 'Enter' || e.key === 'Escape') {
                                                            setEditingCellKey(null);
                                                          }
                                                        }}
                                                        onChange={(e) =>
                                                          handleCellChange(
                                                            row.id,
                                                            site.id,
                                                            'revisi',
                                                            e.target.value
                                                          )
                                                        }
                                                        className="w-full min-w-[68px] text-right bg-white dark:bg-slate-950 border border-slate-400 dark:border-slate-500 rounded px-2 py-1 font-mono tabular-nums font-bold text-slate-900 dark:text-white focus:outline-none"
                                                      />
                                                    ) : (
                                                      <button
                                                        type="button"
                                                        onClick={() => setEditingCellKey(revKey)}
                                                        className={`w-full text-right px-2 py-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 font-mono tabular-nums font-bold cursor-pointer ${
                                                          revVal === 0 ? 'text-slate-400 dark:text-slate-600' : 'text-slate-900 dark:text-white'
                                                        }`}
                                                        title={`Klik untuk ubah nilai ${getSiteRevisiLabel(site)}`}
                                                      >
                                                        {formatQty(revVal)}
                                                      </button>
                                                    )}
                                                  </td>
                                                )}
                                              </React.Fragment>
                                            );
                                          })}
                                          <td className="px-2 py-1.5 text-right font-mono tabular-nums font-bold bg-slate-50 dark:bg-slate-900/80 border-r border-slate-200 dark:border-slate-700 whitespace-nowrap">
                                            {editingCellKey === grpKey ? (
                                              <div className="flex items-center gap-1 justify-end">
                                                <input
                                                  type="number"
                                                  min={0}
                                                  step="any"
                                                  autoFocus
                                                  value={grpVal}
                                                  onBlur={() => setEditingCellKey(null)}
                                                  onKeyDown={(e) => {
                                                    if (e.key === 'Enter' || e.key === 'Escape') {
                                                      setEditingCellKey(null);
                                                    }
                                                  }}
                                                  onChange={(e) =>
                                                    handleGroupTotalChange(
                                                      row.id,
                                                      locGrp.groupId,
                                                      e.target.value
                                                    )
                                                  }
                                                  className="w-20 text-right bg-white dark:bg-slate-950 border border-slate-400 dark:border-slate-500 rounded px-2 py-1 font-mono tabular-nums font-bold text-slate-900 dark:text-white focus:outline-none"
                                                />
                                                {grpManual && (
                                                  <button
                                                    type="button"
                                                    onMouseDown={(e) => {
                                                      e.preventDefault();
                                                      handleResetGroupTotal(row.id, locGrp.groupId);
                                                      setEditingCellKey(null);
                                                    }}
                                                    className="p-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                                                    title="Kembalikan ke hitung otomatis"
                                                  >
                                                    <RotateCcw className="w-3 h-3" />
                                                  </button>
                                                )}
                                              </div>
                                            ) : (
                                              <div className="inline-flex items-center justify-end gap-1 w-full">
                                                {grpManual && (
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      handleResetGroupTotal(row.id, locGrp.groupId)
                                                    }
                                                    className="p-0.5 rounded text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                                                    title="Edit manual aktif — klik untuk reset ke hitung otomatis"
                                                  >
                                                    <RotateCcw className="w-3 h-3" />
                                                  </button>
                                                )}
                                                <button
                                                  type="button"
                                                  onClick={() => setEditingCellKey(grpKey)}
                                                  className={`px-2 py-1 rounded hover:bg-slate-200/70 dark:hover:bg-slate-800 font-mono tabular-nums font-bold cursor-pointer ${
                                                    grpManual ? 'text-amber-700 dark:text-amber-300 underline decoration-dotted' : 'text-slate-900 dark:text-white'
                                                  }`}
                                                  title="Klik untuk edit JUMLAH wilayah ini secara manual"
                                                >
                                                  {formatQty(grpVal)}
                                                </button>
                                              </div>
                                            )}
                                          </td>
                                        </React.Fragment>
                                      );
                                    })}
                                    <td className="px-2 py-1.5 text-right font-mono tabular-nums font-bold bg-slate-100/70 dark:bg-slate-950/60 border-r border-slate-200 dark:border-slate-800 whitespace-nowrap">
                                      {editingCellKey === grandKey ? (
                                        <div className="flex items-center gap-1 justify-end">
                                          <input
                                            type="number"
                                            min={0}
                                            step="any"
                                            autoFocus
                                            value={grandVal}
                                            onBlur={() => setEditingCellKey(null)}
                                            onKeyDown={(e) => {
                                              if (e.key === 'Enter' || e.key === 'Escape') {
                                                setEditingCellKey(null);
                                              }
                                            }}
                                            onChange={(e) =>
                                              handleGrandTotalChange(row.id, e.target.value)
                                            }
                                            className="w-20 text-right bg-white dark:bg-slate-950 border border-slate-400 dark:border-slate-500 rounded px-2 py-1 font-mono tabular-nums font-bold text-slate-900 dark:text-white focus:outline-none"
                                          />
                                          {grandManual && (
                                            <button
                                              type="button"
                                              onMouseDown={(e) => {
                                                e.preventDefault();
                                                handleResetGrandTotal(row.id);
                                                setEditingCellKey(null);
                                              }}
                                              className="p-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                                              title="Kembalikan ke hitung otomatis"
                                            >
                                              <RotateCcw className="w-3 h-3" />
                                            </button>
                                          )}
                                        </div>
                                      ) : (
                                        <div className="inline-flex items-center justify-end gap-1 w-full">
                                          {grandManual && (
                                            <button
                                              type="button"
                                              onClick={() => handleResetGrandTotal(row.id)}
                                              className="p-0.5 rounded text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                                              title="Edit manual aktif — klik untuk reset ke hitung otomatis"
                                            >
                                              <RotateCcw className="w-3 h-3" />
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            onClick={() => setEditingCellKey(grandKey)}
                                            className={`px-2 py-1 rounded hover:bg-slate-200/70 dark:hover:bg-slate-800 font-mono tabular-nums font-bold cursor-pointer ${
                                              grandManual ? 'text-amber-700 dark:text-amber-300 underline decoration-dotted' : 'text-slate-900 dark:text-white'
                                            }`}
                                            title="Klik untuk edit TOTAL SEMUA secara manual"
                                          >
                                            {formatQty(grandVal)}
                                          </button>
                                        </div>
                                      )}
                                    </td>
                                    <td className="px-2.5 py-2 text-center whitespace-nowrap">
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => openEditRowModal(row)}
                                          className="p-1.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
                                          title="Edit Material"
                                        >
                                          <Pencil className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteRow(row.id)}
                                          className="p-1.5 bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 border border-slate-200 dark:border-slate-700 hover:border-rose-300 dark:hover:border-rose-800 rounded-lg cursor-pointer"
                                          title="Hapus Material"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </React.Fragment>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </>
      )}

      {/* Modal: Create / Edit Sheet */}
      {isSheetModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="bg-slate-50 dark:bg-slate-950 px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Layers className="w-5 h-5 text-slate-600 dark:text-slate-300" />
                <h3 className="font-bold text-slate-900 dark:text-white text-sm sm:text-base">
                  {editingSheetMeta ? 'Edit Info Alokasi Material' : 'Buat Lembar Alokasi Material Baru'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsSheetModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitSheetModal} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Nama Lembar / Wilayah Alokasi *
                </label>
                <input
                  type="text"
                  required
                  value={sheetTitleInput}
                  onChange={(e) => setSheetTitleInput(e.target.value)}
                  placeholder="Contoh: Alokasi Material Kei Besar & Kei Kecil"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:border-slate-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  No. SPBJ Terkoneksi (Opsional · Daftar SPBJ)
                </label>
                <select
                  value={sheetSpbjIdInput}
                  onChange={(e) => setSheetSpbjIdInput(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-3.5 py-2.5 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-slate-500"
                >
                  <option value="">-- Umum / Multi SPBJ --</option>
                  {spbjList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.spbjNumber} — {s.projectName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Catatan
                </label>
                <input
                  type="text"
                  value={sheetNotesInput}
                  onChange={(e) => setSheetNotesInput(e.target.value)}
                  placeholder="Catatan tambahan distribusi material..."
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:border-slate-500"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsSheetModalOpen(false)}
                  className="px-4 py-2 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded-lg font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 font-semibold rounded-lg cursor-pointer"
                >
                  {editingSheetMeta ? 'Simpan Perubahan' : 'Buat Lembar Alokasi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add / Edit Material Row */}
      {isRowModalOpen && activeSheet && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="bg-slate-50 dark:bg-slate-950 px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Package className="w-5 h-5 text-slate-600 dark:text-slate-300" />
                <h3 className="font-bold text-slate-900 dark:text-white text-sm sm:text-base">
                  {editingRow ? 'Edit Material Alokasi' : 'Tambah Material ke Alokasi'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsRowModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitRowModal} className="p-5 space-y-4 overflow-y-auto text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Kategori Material *
                  </label>
                  <select
                    value={rowCategoryInput}
                    onChange={(e) => setRowCategoryInput(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-3 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:border-slate-500"
                  >
                    {Array.from(new Set([...DEFAULT_CATEGORIES, ...categoriesInSheet])).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Nama Material *
                  </label>
                  <input
                    type="text"
                    required
                    value={rowMaterialInput}
                    onChange={(e) => setRowMaterialInput(e.target.value)}
                    placeholder="Contoh: Tiang Besi 12 Mtr 200 dAN"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:border-slate-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Satuan *
                  </label>
                  <select
                    value={rowUnitInput}
                    onChange={(e) => setRowUnitInput(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-3 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:border-slate-500"
                  >
                    {UNIT_OPTIONS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Catatan (Opsional)
                  </label>
                  <input
                    type="text"
                    value={rowNotesInput}
                    onChange={(e) => setRowNotesInput(e.target.value)}
                    placeholder="Keterangan tambahan..."
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:border-slate-500"
                  />
                </div>
              </div>

              <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider text-[11px]">
                  Alokasi Jumlah Per Lokasi
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {activeSheet.sites.map((site) => (
                    <div
                      key={site.id}
                      className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900 dark:text-white">{site.name}</span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">
                          {site.groupName}
                        </span>
                      </div>
                      <div className={`grid gap-2 ${site.hasRevision ? 'grid-cols-2' : 'grid-cols-1'}`}>
                        <div>
                          <label
                            className={`block text-[10px] font-bold mb-1 ${
                              site.hasRevision
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            RAB
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={rowRabValuesInput[site.id] ?? '0'}
                            onChange={(e) =>
                              setRowRabValuesInput((prev) => ({
                                ...prev,
                                [site.id]: e.target.value,
                              }))
                            }
                            className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-right font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-slate-500"
                          />
                        </div>
                        {site.hasRevision && (
                          <div>
                            <label className="block text-[10px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                              REVISI
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={rowRevisiValuesInput[site.id] ?? '0'}
                              onChange={(e) =>
                                setRowRevisiValuesInput((prev) => ({
                                  ...prev,
                                  [site.id]: e.target.value,
                                }))
                              }
                              className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-right font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-slate-500"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider text-[11px]">
                  Edit JUMLAH Wilayah &amp; {headerTotalAll} Manual (Opsional — Kosongkan untuk Hitung Otomatis)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {locationGroups.map((g) => (
                    <div
                      key={g.groupId}
                      className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-[10px] font-bold text-slate-700 dark:text-slate-300 truncate">
                          {getGroupJumlahLabel(g.groupId)} ({g.groupName})
                        </label>
                        {rowManualGroupTotalsInput[g.groupId] !== undefined &&
                          rowManualGroupTotalsInput[g.groupId] !== '' && (
                            <button
                              type="button"
                              onClick={() =>
                                setRowManualGroupTotalsInput((prev) => {
                                  const next = { ...prev };
                                  delete next[g.groupId];
                                  return next;
                                })
                              }
                              className="text-[10px] text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                            >
                              Auto
                            </button>
                          )}
                      </div>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        placeholder="Otomatis"
                        value={rowManualGroupTotalsInput[g.groupId] ?? ''}
                        onChange={(e) =>
                          setRowManualGroupTotalsInput((prev) => ({
                            ...prev,
                            [g.groupId]: e.target.value,
                          }))
                        }
                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-right font-mono tabular-nums text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-slate-500"
                      />
                    </div>
                  ))}
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[10px] font-bold text-slate-700 dark:text-slate-300">
                        {headerTotalAll}
                      </label>
                      {rowManualGrandTotalInput !== '' && (
                        <button
                          type="button"
                          onClick={() => setRowManualGrandTotalInput('')}
                          className="text-[10px] text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                        >
                          Auto
                        </button>
                      )}
                    </div>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      placeholder="Otomatis"
                      value={rowManualGrandTotalInput}
                      onChange={(e) => setRowManualGrandTotalInput(e.target.value)}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-right font-mono tabular-nums text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-slate-500"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsRowModalOpen(false)}
                  className="px-4 py-2 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded-lg font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 font-semibold rounded-lg cursor-pointer"
                >
                  {editingRow ? 'Simpan Perubahan' : 'Tambahkan Material'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Kelola Kolom Lokasi / Wilayah & Header */}
      {isSiteModalOpen && activeSheet && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="bg-slate-50 dark:bg-slate-950 px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <MapPin className="w-5 h-5 text-slate-600 dark:text-slate-300" />
                <h3 className="font-bold text-slate-900 dark:text-white text-sm sm:text-base">
                  Kelola Lokasi, Wilayah &amp; Nama Header
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsSiteModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-5 overflow-y-auto text-xs">
              <form
                onSubmit={handleAddSite}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider text-[11px]">
                  Tambah Kolom Lokasi Baru (Bisa Pilih Wilayah Lama atau Ketik Wilayah Baru)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Kelompok Wilayah *
                    </label>
                    <input
                      type="text"
                      required
                      list="allocation-group-suggestions"
                      value={newSiteGroupName}
                      onChange={(e) => setNewSiteGroupName(e.target.value)}
                      placeholder="Contoh: LOKASI KEI BESAR"
                      className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-slate-500"
                    />
                    <datalist id="allocation-group-suggestions">
                      {locationGroups.map((g) => (
                        <option key={g.groupId} value={g.groupName} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Nama Lokasi / Desa *
                    </label>
                    <input
                      type="text"
                      required
                      value={newSiteName}
                      onChange={(e) => setNewSiteName(e.target.value)}
                      placeholder="Contoh: OHOIWAIT"
                      className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-slate-500"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={newSiteHasRevision}
                      onChange={(e) => setNewSiteHasRevision(e.target.checked)}
                      className="w-4 h-4 accent-slate-800 dark:accent-slate-200 rounded"
                    />
                    <span>Sertakan Kolom REVISI (RAB merah + REVISI)</span>
                  </label>

                  <button
                    type="submit"
                    className="px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 font-semibold rounded-lg cursor-pointer"
                  >
                    + Tambahkan Lokasi
                  </button>
                </div>
              </form>

              <div className="space-y-3">
                <div className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider text-[11px]">
                  Daftar Wilayah &amp; Kolom Lokasi Aktif ({activeSheet.sites.length} Lokasi ·{' '}
                  {locationGroups.length} Wilayah)
                </div>
                {locationGroups.map((grp) => (
                  <div
                    key={grp.groupId}
                    className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-slate-50/70 dark:bg-slate-950/60"
                  >
                    <div className="px-3.5 py-2.5 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-1 min-w-[180px]">
                        <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300 uppercase">
                          Wilayah:
                        </span>
                        <input
                          type="text"
                          defaultValue={grp.groupName}
                          onBlur={(e) => {
                            if (e.target.value.trim() && e.target.value.trim().toUpperCase() !== grp.groupName) {
                              handleRenameGroup(grp.groupId, e.target.value);
                            }
                          }}
                          className="flex-1 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1 font-bold text-slate-900 dark:text-white uppercase focus:outline-none focus:border-slate-500"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setNewSiteGroupName(grp.groupName)}
                          className="px-2.5 py-1 bg-white dark:bg-slate-700 hover:bg-slate-50 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 rounded-lg text-[11px] font-semibold cursor-pointer"
                        >
                          + Lokasi ke Sini
                        </button>
                        {locationGroups.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteGroup(grp.groupId)}
                            className="px-2.5 py-1 bg-white dark:bg-slate-700 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 border border-slate-300 dark:border-slate-600 rounded-lg text-[11px] font-semibold cursor-pointer"
                          >
                            Hapus Wilayah
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="divide-y divide-slate-200 dark:divide-slate-800">
                      {grp.sites.map((site, sIdx) => (
                        <div
                          key={site.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
                        >
                          <div className="flex items-center gap-2 flex-1 min-w-[180px]">
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={sIdx === 0}
                                onClick={() => handleMoveSiteInGroup(grp.groupId, site.id, -1)}
                                className="p-1 rounded bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-30 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 cursor-pointer"
                                title="Geser ke kiri"
                              >
                                <ArrowLeft className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={sIdx === grp.sites.length - 1}
                                onClick={() => handleMoveSiteInGroup(grp.groupId, site.id, 1)}
                                className="p-1 rounded bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-30 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 cursor-pointer"
                                title="Geser ke kanan"
                              >
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            </div>
                            <input
                              type="text"
                              defaultValue={site.name}
                              onBlur={(e) => {
                                if (
                                  e.target.value.trim() &&
                                  e.target.value.trim().toUpperCase() !== site.name
                                ) {
                                  handleRenameSite(site.id, e.target.value);
                                }
                              }}
                              className="flex-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1 font-bold text-slate-900 dark:text-white uppercase focus:outline-none focus:border-slate-500"
                            />
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleSiteRevision(site.id)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                                site.hasRevision
                                  ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                              }`}
                            >
                              {site.hasRevision ? 'RAB + REVISI' : 'RAB Saja'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSite(site.id)}
                              className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg cursor-pointer"
                              title="Hapus Kolom Lokasi"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsSiteModalOpen(false)}
                  className="px-5 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 font-semibold rounded-lg cursor-pointer"
                >
                  Selesai
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirm Delete Sheet */}
      {confirmDeleteSheetId && (
        <div className="fixed inset-0 z-[60] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl max-w-sm w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Hapus Lembar Alokasi Material?
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Seluruh tabel material dan lokasi pada lembar ini akan dihapus permanen.
            </p>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteSheetId(null)}
                className="px-4 py-2 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteAllocation(confirmDeleteSheetId);
                  setConfirmDeleteSheetId(null);
                  notify('Lembar alokasi material dihapus.');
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
        <div className="fixed inset-0 z-[70] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-xl p-5 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    PDF Alokasi Material Siap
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
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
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
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 font-semibold text-xs sm:text-sm rounded-lg text-center"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>Buka & Unduh via Chrome / Browser HP</span>
                </a>
              )}

              {readyPdf.canShareFile && (
                <button
                  type="button"
                  onClick={() => sharePdfFile(readyPdf.file, readyPdf.filename)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 font-semibold text-xs sm:text-sm rounded-lg cursor-pointer"
                >
                  <Share2 className="w-4 h-4 shrink-0" />
                  <span>Bagikan / Simpan ke Files, WhatsApp, Drive</span>
                </button>
              )}

              <div className="grid grid-cols-2 gap-2.5">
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
              <div className="border border-slate-300 dark:border-slate-700 rounded-xl overflow-hidden bg-white">
                <iframe
                  title="Preview PDF Alokasi Material"
                  src={readyPdf.httpInlineUrl || readyPdf.blobUrl}
                  className="w-full h-96"
                />
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowPdfModal(false)}
                className="px-4 py-2 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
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
