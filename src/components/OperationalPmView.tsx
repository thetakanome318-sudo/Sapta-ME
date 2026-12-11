import React, { useEffect, useMemo, useRef, useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  FileSpreadsheet,
  Plus,
  Search,
  Download,
  Camera,
  Image as ImageIcon,
  Eye,
  Pencil,
  Trash2,
  X,
  ArrowDownCircle,
  ArrowUpCircle,
  Wallet,
  Upload,
  CheckCircle2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Printer,
  FileText,
  Share2,
  Lock,
  Layers,
  UserCheck,
} from 'lucide-react';
import { OperationalPmItem, SpbjContract, UserAccount } from '../types';
import {
  exportPdfCrossPlatform,
  PdfExportResult,
  sharePdfFile,
  triggerAnchorDownload,
} from '../utils/pdfDownload';

interface OperationalPmViewProps {
  items: OperationalPmItem[];
  spbjList: SpbjContract[];
  currentUser?: UserAccount | null;
  onAddItem: (item: Omit<OperationalPmItem, 'id'>) => void;
  onUpdateItem: (item: OperationalPmItem) => void;
  onDeleteItem: (id: string) => void;
  onBulkDeleteItems?: (ids: string[]) => void;
}

const formatRupiah = (val: number) => {
  const abs = Math.abs(val);
  const formatted = new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 0,
  }).format(abs);
  return val < 0 ? `-Rp ${formatted}` : `Rp ${formatted}`;
};

const formatDateId = (isoDate: string) => {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return isoDate;
};

const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const WEEKDAY_NAMES_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

function toIsoDate(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

const QUICK_KET_CHIPS = [
  'NOTA',
  'Kuitansi',
  'Bukti tf',
  'Foto',
  'Tiket',
  'Nota Minyak dan Bukti tf',
  'Nota Tulis Dari Pondok',
  'Kuitansi dan Bukti TF',
  'Nota Tulis sendiri Karena tidak ada nota dari warung dan Pondok',
];

const QUICK_PEKERJAAN = [
  'Operasional',
  'PLTS Elat',
  'Kampung Nelayan',
  'Lisdes Tamangil hoko',
  'JTR Tual Tersebar',
  'Tunguwatu',
];

async function compressImageFile(file: File, maxDim = 1200, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak valid'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

async function loadResolvedImage(
  url: string
): Promise<{ dataUrl: string; format: 'JPEG' | 'PNG'; width: number; height: number } | null> {
  try {
    let rawDataUrl = url;
    if (!url.startsWith('data:image/')) {
      const resp = await fetch(url, { mode: 'cors' });
      if (!resp.ok) return null;
      const blob = await resp.blob();
      rawDataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () =>
          typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Invalid image'));
        reader.onerror = () => reject(new Error('Read error'));
        reader.readAsDataURL(blob);
      });
    }

    return await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || img.width || 800;
        const h = img.naturalHeight || img.height || 600;
        const isPng = rawDataUrl.startsWith('data:image/png');
        if (isPng || rawDataUrl.startsWith('data:image/jpeg') || rawDataUrl.startsWith('data:image/jpg')) {
          resolve({
            dataUrl: rawDataUrl,
            format: isPng ? 'PNG' : 'JPEG',
            width: w,
            height: h,
          });
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl: rawDataUrl, format: 'JPEG', width: w, height: h });
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve({
          dataUrl: canvas.toDataURL('image/jpeg', 0.88),
          format: 'JPEG',
          width: w,
          height: h,
        });
      };
      img.onerror = () => resolve(null);
      img.src = rawDataUrl;
    });
  } catch {
    return null;
  }
}

function isOperationalItemVisibleToUser(
  item: OperationalPmItem,
  user?: UserAccount | null
): boolean {
  if (!user) return true;
  if (item.ownerUserId) return item.ownerUserId === user.id;
  if (item.ownerUsername) {
    return item.ownerUsername.trim().toLowerCase() === (user.username || '').trim().toLowerCase();
  }
  const createdNorm = (item.createdBy || '').trim().toLowerCase();
  const userNameNorm = (user.name || '').trim().toLowerCase();
  const usernameNorm = (user.username || '').trim().toLowerCase();
  if (!createdNorm) return true;
  if (createdNorm === userNameNorm || createdNorm === usernameNorm) return true;
  if (userNameNorm && createdNorm.startsWith(`${userNameNorm} (`)) return true;
  return true;
}

export const OperationalPmView: React.FC<OperationalPmViewProps> = ({
  items,
  spbjList,
  currentUser,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
  onBulkDeleteItems,
}) => {
  const userKey = currentUser?.id || 'guest';
  const reportsStorageKey = `sm_opm_reports_${userKey}_v1`;

  const [reports, setReports] = useState<Array<{ id: string; title: string }>>(() => {
    try {
      const cached = localStorage.getItem(reportsStorageKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return [{ id: `rep-default-${userKey}`, title: 'Laporan 1' }];
  });
  const [activeReportId, setActiveReportId] = useState<string>(() => reports[0]?.id || `rep-default-${userKey}`);

  useEffect(() => {
    const uKey = currentUser?.id || 'guest';
    const sKey = `sm_opm_reports_${uKey}_v1`;
    try {
      const cached = localStorage.getItem(sKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setReports(parsed);
          setActiveReportId(parsed[0].id);
          setReportTitle(parsed[0].title.toUpperCase());
          return;
        }
      }
    } catch {}
    const defaultRep = [{ id: `rep-default-${uKey}`, title: 'Laporan 1' }];
    setReports(defaultRep);
    setActiveReportId(defaultRep[0].id);
    setReportTitle('LAPORAN OPERASIONAL');
  }, [currentUser?.id]);

  useEffect(() => {
    try {
      localStorage.setItem(reportsStorageKey, JSON.stringify(reports));
    } catch {}
  }, [reports, reportsStorageKey]);

  const [reportTitle, setReportTitle] = useState('LAPORAN OPERASIONAL');
  const [viewMode, setViewMode] = useState<'table' | 'live-paper'>('table');
  const [groupByPekerjaan, setGroupByPekerjaan] = useState<boolean>(true);
  const [showPaperPhotos, setShowPaperPhotos] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [pekerjaanFilter, setPekerjaanFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'Debet' | 'Kredit'>('ALL');
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [readyPdf, setReadyPdf] = useState<PdfExportResult | null>(null);
  const [showPdfOptionsModal, setShowPdfOptionsModal] = useState(false);
  const [showInlinePdfPreview, setShowInlinePdfPreview] = useState(false);
  const [customPekerjaanList, setCustomPekerjaanList] = useState<string[]>([]);
  const [isNewPekerjaanOpen, setIsNewPekerjaanOpen] = useState(false);
  const [newPekerjaanName, setNewPekerjaanName] = useState('');

  // Modal & Selection states
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<OperationalPmItem | null>(null);
  const [previewGallery, setPreviewGallery] = useState<{
    item: OperationalPmItem;
    activeIdx: number;
  } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  // Form states
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [calMonth, setCalMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [txType, setTxType] = useState<'Debet' | 'Kredit'>('Kredit');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState<string>('50000');
  const [pekerjaan, setPekerjaan] = useState('Operasional');
  const [keterangan, setKeterangan] = useState('NOTA');
  const [spbjId, setSpbjId] = useState('');
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [photoUrlInput, setPhotoUrlInput] = useState('');
  const [isProcessingPhotos, setIsProcessingPhotos] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Reset UI filters/selections when switching user account
  useEffect(() => {
    setSelectedIds([]);
    setPekerjaanFilter('ALL');
    setSearchTerm('');
    setTypeFilter('ALL');
    setEditingItem(null);
    setIsFormOpen(false);
    setPreviewGallery(null);
    setConfirmDeleteId(null);
    setConfirmBulkDelete(false);
  }, [currentUser?.id]);

  useEffect(() => {
    try {
      localStorage.setItem('sm_opm_reports_v1', JSON.stringify(reports));
    } catch {}
  }, [reports]);

  const handleCreateNewReport = () => {
    const nextNum = reports.length + 1;
    const newId = `rep-${Date.now()}`;
    const newTitle = `Laporan ${nextNum}`;
    setReports(prev => [...prev, { id: newId, title: newTitle }]);
    setActiveReportId(newId);
    setReportTitle(newTitle.toUpperCase());
    notify(`Berhasil membuat ${newTitle} baru (data masih kosong).`);
  };

  const handleDeleteReport = (repId: string, title: string) => {
    if (reports.length <= 1) {
      notify('Minimal harus ada 1 laporan.');
      return;
    }
    if (window.confirm(`Hapus "${title}"? Semua transaksi di laporan ini akan dihapus dari pandangan.`)) {
      const remaining = reports.filter(r => r.id !== repId);
      setReports(remaining);
      if (activeReportId === repId) {
        setActiveReportId(remaining[0].id);
        setReportTitle(remaining[0].title.toUpperCase());
      }
      notify(`Laporan ${title} dihapus.`);
    }
  };

  // Strict per-user & per-report visibility with robust legacy report mapping
  const userScopedItems = useMemo(
    () =>
      items.filter((item) => {
        const isVisibleUser = isOperationalItemVisibleToUser(item, currentUser);
        const defaultRepId = reports[0]?.id || 'rep-default';
        const itemRepId = (!item.reportId || item.reportId === 'rep-default' || item.reportId.startsWith('rep-default-'))
          ? defaultRepId
          : item.reportId;
        const currentActiveNorm = (!activeReportId || activeReportId === 'rep-default' || activeReportId.startsWith('rep-default-'))
          ? defaultRepId
          : activeReportId;
        return isVisibleUser && itemRepId === currentActiveNorm;
      }),
    [items, currentUser, activeReportId, reports]
  );

  const pekerjaanOptions = useMemo(() => {
    const set = new Set<string>(QUICK_PEKERJAAN);
    customPekerjaanList.forEach((p) => {
      if (p.trim()) set.add(p.trim());
    });
    userScopedItems.forEach((i) => {
      if (i.pekerjaan?.trim()) set.add(i.pekerjaan.trim());
    });
    spbjList.forEach((s) => {
      if (s.up3Name) set.add(`${s.up3Name} - ${s.projectName}`);
    });
    return Array.from(set);
  }, [userScopedItems, spbjList, customPekerjaanList]);

  // Per-pekerjaan summary across the current user's items (with search & type filter applied, or all user items for cards)
  const userPekerjaanSummaries = useMemo(() => {
    const map = new Map<
      string,
      { pekerjaan: string; debet: number; kredit: number; saldo: number; count: number }
    >();
    customPekerjaanList.forEach((name) => {
      const clean = name.trim();
      if (clean && !map.has(clean)) {
        map.set(clean, { pekerjaan: clean, debet: 0, kredit: 0, saldo: 0, count: 0 });
      }
    });
    userScopedItems.forEach((item) => {
      const key = (item.pekerjaan || 'Umum').trim();
      const prev = map.get(key) || {
        pekerjaan: key,
        debet: 0,
        kredit: 0,
        saldo: 0,
        count: 0,
      };
      const amt = Number(item.amount) || 0;
      if (item.type === 'Debet') prev.debet += amt;
      else prev.kredit += amt;
      prev.saldo = prev.debet - prev.kredit;
      prev.count += 1;
      map.set(key, prev);
    });
    return Array.from(map.values()).sort((a, b) => a.pekerjaan.localeCompare(b.pekerjaan, 'id'));
  }, [userScopedItems, customPekerjaanList]);

  const sortedAndFiltered = useMemo(() => {
    const sorted = [...userScopedItems].sort((a, b) => a.date.localeCompare(b.date));
    return sorted.filter((item) => {
      const q = searchTerm.toLowerCase();
      const matchesSearch =
        !q ||
        item.description.toLowerCase().includes(q) ||
        item.pekerjaan.toLowerCase().includes(q) ||
        (item.keterangan || '').toLowerCase().includes(q);
      const matchesPekerjaan =
        pekerjaanFilter === 'ALL' || item.pekerjaan.trim() === pekerjaanFilter;
      const matchesType = typeFilter === 'ALL' || item.type === typeFilter;
      return matchesSearch && matchesPekerjaan && matchesType;
    });
  }, [userScopedItems, searchTerm, pekerjaanFilter, typeFilter]);

  // Grouped visible transactions per pekerjaan
  const visiblePekerjaanGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        pekerjaan: string;
        items: OperationalPmItem[];
        debet: number;
        kredit: number;
        saldo: number;
      }
    >();
    sortedAndFiltered.forEach((item) => {
      const key = (item.pekerjaan || 'Umum').trim();
      const group = map.get(key) || {
        pekerjaan: key,
        items: [],
        debet: 0,
        kredit: 0,
        saldo: 0,
      };
      group.items.push(item);
      const amt = Number(item.amount) || 0;
      if (item.type === 'Debet') group.debet += amt;
      else group.kredit += amt;
      group.saldo = group.debet - group.kredit;
      map.set(key, group);
    });
    return Array.from(map.values()).sort((a, b) => a.pekerjaan.localeCompare(b.pekerjaan, 'id'));
  }, [sortedAndFiltered]);

  const totals = useMemo(() => {
    const debet = sortedAndFiltered
      .filter((i) => i.type === 'Debet')
      .reduce((acc, i) => acc + (Number(i.amount) || 0), 0);
    const kredit = sortedAndFiltered
      .filter((i) => i.type === 'Kredit')
      .reduce((acc, i) => acc + (Number(i.amount) || 0), 0);
    return {
      debet,
      kredit,
      saldo: debet - kredit,
    };
  }, [sortedAndFiltered]);

  const notify = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 3000);
  };

  const syncCalendarToIso = (iso: string) => {
    const parts = iso.split('-').map(Number);
    if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1])) {
      setCalMonth({ year: parts[0], month: parts[1] - 1 });
    }
  };

  const openAddModal = (
    defaultType: 'Debet' | 'Kredit' = 'Kredit',
    overridePekerjaan?: string
  ) => {
    const todayIso = new Date().toISOString().split('T')[0];
    setEditingItem(null);
    setDate(todayIso);
    syncCalendarToIso(todayIso);
    setIsCalendarOpen(false);
    setTxType(defaultType);
    setDescription('');
    setAmount(defaultType === 'Debet' ? '3000000' : '50000');
    const initialPekerjaan =
      overridePekerjaan ||
      (pekerjaanFilter !== 'ALL' ? pekerjaanFilter : 'Operasional');
    setPekerjaan(initialPekerjaan);
    setKeterangan(defaultType === 'Debet' ? 'Bukti TF' : 'NOTA');
    setSpbjId('');
    setPhotoUrls([]);
    setPhotoUrlInput('');
    setIsFormOpen(true);
  };

  const openEditModal = (item: OperationalPmItem) => {
    setEditingItem(item);
    setDate(item.date);
    syncCalendarToIso(item.date);
    setIsCalendarOpen(false);
    setTxType(item.type);
    setDescription(item.description);
    setAmount(String(item.amount));
    setPekerjaan(item.pekerjaan);
    setKeterangan(item.keterangan || '');
    setSpbjId(item.spbjId || '');
    setPhotoUrls(item.photoUrls ? [...item.photoUrls] : []);
    setPhotoUrlInput('');
    setIsFormOpen(true);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const remainingSlots = 8 - photoUrls.length;
    if (remainingSlots <= 0) {
      notify('Maksimal 8 foto bukti per baris.');
      return;
    }
    setIsProcessingPhotos(true);
    try {
      const selected = files.slice(0, remainingSlots);
      const compressed = await Promise.all(selected.map((f) => compressImageFile(f)));
      setPhotoUrls((prev) => [...prev, ...compressed]);
    } catch (err) {
      console.error('Upload error:', err);
      notify('Sebagian foto gagal diproses.');
    } finally {
      setIsProcessingPhotos(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddPhotoUrl = () => {
    const trimmed = photoUrlInput.trim();
    if (!trimmed) return;
    if (photoUrls.length >= 8) {
      notify('Maksimal 8 foto bukti per baris.');
      return;
    }
    if (!photoUrls.includes(trimmed)) {
      setPhotoUrls((prev) => [...prev, trimmed]);
    }
    setPhotoUrlInput('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!description.trim() || !pekerjaan.trim() || isNaN(numericAmount) || numericAmount < 0) {
      return;
    }

    const trimmedPekerjaan = pekerjaan.trim().slice(0, 200);
    const payload: Omit<OperationalPmItem, 'id'> = {
      reportId: activeReportId,
      date,
      description: description.trim().slice(0, 500),
      type: txType,
      amount: numericAmount,
      pekerjaan: trimmedPekerjaan,
      keterangan: keterangan.trim().slice(0, 500),
      photoUrls: photoUrls.slice(0, 8),
      ...(spbjId ? { spbjId } : {}),
      createdBy: (editingItem?.createdBy || currentUser?.name || 'User').slice(0, 128),
      ...(editingItem?.ownerUserId || currentUser?.id
        ? { ownerUserId: (editingItem?.ownerUserId || currentUser?.id || '').slice(0, 128) }
        : {}),
      ...(editingItem?.ownerUsername || currentUser?.username
        ? {
            ownerUsername: (
              editingItem?.ownerUsername ||
              currentUser?.username ||
              ''
            ).slice(0, 128),
          }
        : {}),
    };

    if (editingItem) {
      onUpdateItem({ ...payload, id: editingItem.id });
      notify('Data Operasional berhasil diperbarui.');
      setIsFormOpen(false);
    } else {
      onAddItem(payload);
      notify('Transaksi Operasional berhasil ditambahkan.');
      setIsFormOpen(false);
    }
  };

  const handleCreateNewPekerjaan = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newPekerjaanName.trim().slice(0, 200);
    if (!clean) return;
    setCustomPekerjaanList((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    setPekerjaanFilter(clean);
    setIsNewPekerjaanOpen(false);
    setNewPekerjaanName('');
    openAddModal('Debet', clean);
  };

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const allVisibleSelected =
    sortedAndFiltered.length > 0 && sortedAndFiltered.every((i) => selectedIds.includes(i.id));

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(sortedAndFiltered.map((i) => i.id));
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...sortedAndFiltered.map((i) => i.id)]);
      setSelectedIds(Array.from(merged));
    }
  };

  const handleDownloadPdf = async (overridePekerjaan?: string) => {
    setIsExportingPdf(true);
    try {
      const targetPekerjaan =
        overridePekerjaan || (pekerjaanFilter !== 'ALL' ? pekerjaanFilter : null);
      const exportItems = targetPekerjaan
        ? sortedAndFiltered.filter((i) => i.pekerjaan.trim() === targetPekerjaan)
        : sortedAndFiltered;

      const exportDebet = exportItems
        .filter((i) => i.type === 'Debet')
        .reduce((acc, i) => acc + (Number(i.amount) || 0), 0);
      const exportKredit = exportItems
        .filter((i) => i.type === 'Kredit')
        .reduce((acc, i) => acc + (Number(i.amount) || 0), 0);
      const exportSaldo = exportDebet - exportKredit;

      const baseTitle = (reportTitle.trim() || 'LAPORAN OPERASIONAL').toUpperCase();
      const effectiveTitle = targetPekerjaan
        ? `${baseTitle} — ${targetPekerjaan.toUpperCase()}`
        : baseTitle;

      const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4',
      });

      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 10;

      // Header Banner (Navy blue matching spreadsheet)
      doc.setFillColor(30, 58, 138); // #1e3a8a
      doc.rect(margin, 10, pageWidth - margin * 2, 14, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text(effectiveTitle, pageWidth / 2, 16.5, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text(
        `PT SAPTA MANUNGGAL KARYA  |  Akun User: ${currentUser?.name || '-'} (${currentUser?.role || '-'})  |  Dicetak: ${new Date().toLocaleDateString('id-ID', {
          day: '2-digit',
          month: 'long',
          year: 'numeric',
        })}`,
        pageWidth / 2,
        21.5,
        { align: 'center' }
      );

      // Summary Rows (Total Debet, Total Kredit, Total Saldo)
      const summaryRows = [
        { label: 'Total Debet', value: formatRupiah(exportDebet), bg: [219, 234, 254] as [number, number, number] },
        { label: 'Total Kredit', value: formatRupiah(exportKredit), bg: [254, 226, 226] as [number, number, number] },
        { label: 'Total Saldo', value: formatRupiah(exportSaldo), bg: [220, 252, 231] as [number, number, number] },
      ];

      let curY = 25.5;
      summaryRows.forEach((row) => {
        doc.setFillColor(...row.bg);
        doc.rect(margin, curY, pageWidth - margin * 2, 6, 'F');
        doc.setDrawColor(203, 213, 225);
        doc.rect(margin, curY, pageWidth - margin * 2, 6, 'S');
        doc.setTextColor(15, 23, 42);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.text(row.label, margin + 2.5, curY + 4.2);
        doc.text(row.value, margin + 45, curY + 4.2);
        curY += 6;
      });

      const isGroupedExport = !targetPekerjaan && groupByPekerjaan && visiblePekerjaanGroups.length > 0;

      if (isGroupedExport) {
        // 1. Ringkasan Saldo Per Pekerjaan table
        const recapBody = visiblePekerjaanGroups.map((g, idx) => [
          String(idx + 1),
          g.pekerjaan,
          `${g.items.length} Transaksi`,
          formatRupiah(g.debet),
          formatRupiah(g.kredit),
          formatRupiah(g.saldo),
        ]);

        autoTable(doc, {
          startY: curY + 3,
          margin: { left: margin, right: margin },
          head: [['NO', 'NAMA PEKERJAAN', 'TRANSAKSI', 'TOTAL DEBET', 'TOTAL KREDIT', 'SALDO']],
          body: recapBody,
          theme: 'grid',
          styles: {
            fontSize: 7.5,
            cellPadding: 2,
            textColor: [15, 23, 42],
            lineColor: [148, 163, 184],
            lineWidth: 0.2,
          },
          headStyles: {
            fillColor: [15, 23, 42],
            textColor: [251, 191, 36],
            fontStyle: 'bold',
            halign: 'center',
            fontSize: 8,
          },
          columnStyles: {
            0: { halign: 'center', cellWidth: 12 },
            1: { halign: 'left', cellWidth: 115 },
            2: { halign: 'center', cellWidth: 30 },
            3: { halign: 'right', cellWidth: 40 },
            4: { halign: 'right', cellWidth: 40 },
            5: { halign: 'right', cellWidth: 40 },
          },
          alternateRowStyles: { fillColor: [248, 250, 252] },
        });

        // 2. Separate ledger table per Pekerjaan
        visiblePekerjaanGroups.forEach((group) => {
          const lastY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? curY + 20;
          let sectionY = lastY + 7;
          if (sectionY > pageHeight - 36) {
            doc.addPage();
            sectionY = 14;
          }

          doc.setFillColor(30, 58, 138);
          doc.rect(margin, sectionY, pageWidth - margin * 2, 7.5, 'F');
          doc.setTextColor(255, 255, 255);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9);
          doc.text(`PEKERJAAN: ${group.pekerjaan.toUpperCase()}`, margin + 3, sectionY + 5);
          doc.setFontSize(8);
          doc.text(
            `Debet: ${formatRupiah(group.debet)}   |   Kredit: ${formatRupiah(group.kredit)}   |   Saldo: ${formatRupiah(group.saldo)}`,
            pageWidth - margin - 3,
            sectionY + 5,
            { align: 'right' }
          );

          const groupBody = group.items.map((item, idx) => [
            String(idx + 1),
            formatDateId(item.date),
            item.description,
            item.type === 'Debet' ? formatRupiah(item.amount) : '-',
            item.type === 'Kredit' ? formatRupiah(item.amount) : '-',
            item.pekerjaan,
            item.keterangan || '-',
            item.photoUrls && item.photoUrls.length > 0 ? `${item.photoUrls.length} Foto` : '-',
          ]);

          autoTable(doc, {
            startY: sectionY + 8.5,
            margin: { left: margin, right: margin },
            head: [['NO', 'TANGGAL', 'URAIAN', 'DEBET', 'KREDIT', 'PEKERJAAN', 'KET', 'FOTO']],
            body: groupBody,
            theme: 'grid',
            styles: {
              fontSize: 7.5,
              cellPadding: 2,
              textColor: [15, 23, 42],
              lineColor: [148, 163, 184],
              lineWidth: 0.2,
              valign: 'middle',
            },
            headStyles: {
              fillColor: [30, 58, 138],
              textColor: [255, 255, 255],
              fontStyle: 'bold',
              halign: 'center',
              fontSize: 8,
            },
            columnStyles: {
              0: { halign: 'center', cellWidth: 10 },
              1: { halign: 'center', cellWidth: 22 },
              2: { halign: 'left', cellWidth: 92 },
              3: { halign: 'right', cellWidth: 26 },
              4: { halign: 'right', cellWidth: 26 },
              5: { halign: 'center', cellWidth: 36 },
              6: { halign: 'left', cellWidth: 49 },
              7: { halign: 'center', cellWidth: 16 },
            },
            alternateRowStyles: {
              fillColor: [248, 250, 252],
            },
          });
        });
      } else {
        // Single Pekerjaan or Combined Table
        const tableBody = exportItems.map((item, idx) => [
          String(idx + 1),
          formatDateId(item.date),
          item.description,
          item.type === 'Debet' ? formatRupiah(item.amount) : '-',
          item.type === 'Kredit' ? formatRupiah(item.amount) : '-',
          item.pekerjaan,
          item.keterangan || '-',
          item.photoUrls && item.photoUrls.length > 0 ? `${item.photoUrls.length} Foto` : '-',
        ]);

        autoTable(doc, {
          startY: curY + 2,
          margin: { left: margin, right: margin },
          head: [['NO', 'TANGGAL', 'URAIAN', 'DEBET', 'KREDIT', 'PEKERJAAN', 'KET', 'FOTO']],
          body: tableBody,
          theme: 'grid',
          styles: {
            fontSize: 7.5,
            cellPadding: 2,
            textColor: [15, 23, 42],
            lineColor: [148, 163, 184],
            lineWidth: 0.2,
            valign: 'middle',
          },
          headStyles: {
            fillColor: [30, 58, 138],
            textColor: [255, 255, 255],
            fontStyle: 'bold',
            halign: 'center',
            fontSize: 8,
          },
          columnStyles: {
            0: { halign: 'center', cellWidth: 10 },
            1: { halign: 'center', cellWidth: 22 },
            2: { halign: 'left', cellWidth: 92 },
            3: { halign: 'right', cellWidth: 26 },
            4: { halign: 'right', cellWidth: 26 },
            5: { halign: 'center', cellWidth: 36 },
            6: { halign: 'left', cellWidth: 49 },
            7: { halign: 'center', cellWidth: 16 },
          },
          alternateRowStyles: {
            fillColor: [248, 250, 252],
          },
        });
      }

      // Photo Attachments Page (if any entries have photos)
      const itemsWithPhotos = exportItems
        .map((item, index) => ({ item, no: index + 1 }))
        .filter(({ item }) => item.photoUrls && item.photoUrls.length > 0);

      if (itemsWithPhotos.length > 0) {
        const resolvedGallery: Array<{
          no: number;
          date: string;
          pekerjaan: string;
          description: string;
          amount: string;
          type: 'Debet' | 'Kredit';
          keterangan: string;
          dataUrl: string;
          format: 'JPEG' | 'PNG';
          width: number;
          height: number;
          photoIndex: number;
        }> = [];

        for (const entry of itemsWithPhotos) {
          const urls = entry.item.photoUrls || [];
          for (let pIdx = 0; pIdx < urls.length; pIdx++) {
            const imgMeta = await loadResolvedImage(urls[pIdx]);
            if (imgMeta) {
              resolvedGallery.push({
                no: entry.no,
                date: formatDateId(entry.item.date),
                pekerjaan: entry.item.pekerjaan,
                description: entry.item.description,
                amount: formatRupiah(entry.item.amount),
                type: entry.item.type,
                keterangan: entry.item.keterangan || '-',
                dataUrl: imgMeta.dataUrl,
                format: imgMeta.format,
                width: imgMeta.width,
                height: imgMeta.height,
                photoIndex: pIdx + 1,
              });
            }
          }
        }

        if (resolvedGallery.length > 0) {
          doc.addPage();
          doc.setFillColor(30, 58, 138);
          doc.rect(margin, 10, pageWidth - margin * 2, 10, 'F');
          doc.setTextColor(255, 255, 255);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(11);
          doc.text(`LAMPIRAN FOTO BUKTI - ${effectiveTitle}`, pageWidth / 2, 16.5, {
            align: 'center',
          });

          const cardW = (pageWidth - margin * 2 - 8) / 2;
          const cardH = 82;
          let gx = margin;
          let gy = 24;

          resolvedGallery.forEach((photo, idx) => {
            if (gy + cardH > pageHeight - 8) {
              doc.addPage();
              gy = 14;
              gx = margin;
            }

            doc.setDrawColor(203, 213, 225);
            doc.setFillColor(248, 250, 252);
            doc.roundedRect(gx, gy, cardW, cardH, 2, 2, 'FD');

            doc.setTextColor(15, 23, 42);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.5);
            const titleLine = `No. ${photo.no} (${photo.date}) · ${photo.pekerjaan} · ${photo.type}: ${photo.amount}`;
            doc.text(titleLine, gx + 3, gy + 5.5);

            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.5);
            doc.setTextColor(71, 85, 105);
            const descLines = doc.splitTextToSize(`${photo.description} [${photo.keterangan}]`, cardW - 6);
            doc.text(descLines.slice(0, 2), gx + 3, gy + 10);

            const boxX = gx + 4;
            const boxY = gy + 16.5;
            const boxW = cardW - 8;
            const boxH = cardH - 20;

            doc.setFillColor(255, 255, 255);
            doc.setDrawColor(226, 232, 240);
            doc.rect(boxX, boxY, boxW, boxH, 'FD');

            try {
              const natW = photo.width || 800;
              const natH = photo.height || 600;
              const scale = Math.min((boxW - 2) / natW, (boxH - 2) / natH);
              const drawW = natW * scale;
              const drawH = natH * scale;
              const drawX = boxX + (boxW - drawW) / 2;
              const drawY = boxY + (boxH - drawH) / 2;
              doc.addImage(photo.dataUrl, photo.format, drawX, drawY, drawW, drawH, undefined, 'FAST');
            } catch {
              // ignore unrenderable image format
            }

            if (idx % 2 === 0) {
              gx = margin + cardW + 8;
            } else {
              gx = margin;
              gy += cardH + 5;
            }
          });
        }
      }

      const safeFileName = (
        targetPekerjaan ? `${reportTitle}_${targetPekerjaan}` : reportTitle
      )
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '');
      const finalFileName = `${safeFileName || 'laporan_operasional'}_${new Date().toISOString().split('T')[0]}.pdf`;
      const result = await exportPdfCrossPlatform(doc, finalFileName, { suppressGlobalSheet: true });
      setReadyPdf((prev) => {
        if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
        return result;
      });
      setShowInlinePdfPreview(false);
      if (result.needsManualFallback) {
        setShowPdfOptionsModal(true);
        notify('PDF siap diunduh atau dibagikan.');
      } else {
        notify('File PDF Laporan Operasional berhasil diunduh.');
      }
    } catch (err) {
      console.error('PDF export failed:', err);
      notify('Gagal membuat file PDF.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const closePdfModal = () => {
    setShowPdfOptionsModal(false);
    setShowInlinePdfPreview(false);
  };

  return (
    <div className="space-y-6">
      {/* Toast Notice */}
      {statusMessage && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-3 bg-emerald-600 text-white px-4 py-2.5 rounded-xl shadow-xl text-xs font-bold">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
          {readyPdf && (
            <button
              type="button"
              onClick={() => setShowPdfOptionsModal(true)}
              className="px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-white text-[11px] font-bold cursor-pointer"
            >
              Opsi HP / Bagikan
            </button>
          )}
        </div>
      )}

      {/* Top Banner Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 opacity-10 pointer-events-none flex items-center pr-6">
          <FileSpreadsheet className="w-56 h-56 text-amber-400" />
        </div>
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-semibold">
                <Wallet className="w-3.5 h-3.5" />
                <span>Buku Kas &amp; Pengeluaran Operasional PM</span>
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
                <Lock className="w-3.5 h-3.5 text-emerald-400" />
                <span>
                  Privat Akun: <strong className="text-white">{currentUser?.name || 'User'}</strong> ({currentUser?.role || '-'})
                </span>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <input
                type="text"
                value={reportTitle}
                onChange={(e) => setReportTitle(e.target.value)}
                aria-label="Judul Laporan Operasional"
                className="text-xl sm:text-2xl font-black text-white bg-slate-950/60 border border-slate-700/80 rounded-xl px-3.5 py-1.5 tracking-tight focus:outline-none focus:border-amber-400 w-full max-w-lg"
                placeholder="Judul Laporan (contoh: LAPORAN OPERASIONAL)"
              />
            </div>
            <p className="text-slate-400 text-xs sm:text-sm max-w-2xl">
              Pencatatan Debet/Kredit dikelompokkan <strong className="text-slate-200">per pekerjaan</strong> dan bersifat <strong className="text-emerald-300">privat per user</strong> (hanya dapat dilihat oleh akun {currentUser?.name || 'Anda'}), lengkap dengan lampiran multi-foto &amp; ekspor PDF.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0 print:hidden">
            <div className="flex bg-slate-950 border border-slate-800 p-1 rounded-xl text-xs font-semibold">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-3 py-2 rounded-lg transition-colors cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-blue-900 text-white font-bold shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Tabel Standar
              </button>
              <button
                type="button"
                onClick={() => setViewMode('live-paper')}
                className={`px-3 py-2 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'live-paper'
                    ? 'bg-amber-400 text-slate-950 font-black shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Live Paper Kertas Kerja</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleDownloadPdf()}
              disabled={isExportingPdf}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold rounded-xl text-xs sm:text-sm shadow-lg shadow-blue-600/20 transition-all cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{isExportingPdf ? 'Menyusun PDF...' : 'Download PDF'}</span>
            </button>
            <button
              type="button"
              onClick={() => openAddModal('Debet')}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs sm:text-sm transition-all cursor-pointer"
            >
              <ArrowDownCircle className="w-4 h-4" />
              <span>+ Input Debet</span>
            </button>
            <button
              type="button"
              onClick={() => openAddModal('Kredit')}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-amber-400 hover:bg-amber-500 text-slate-950 font-black rounded-xl text-xs sm:text-sm transition-all shadow-lg shadow-amber-400/20 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>+ Input Pengeluaran</span>
            </button>
          </div>
        </div>
      </div>

      {/* Report Tabs Bar (Laporan 1, Laporan 2, dll. dengan data kosong) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 shrink-0">Daftar Laporan:</span>
          {reports.map((rep) => {
            const isActive = rep.id === activeReportId;
            const repItemCount = items.filter(
              (i) =>
                isOperationalItemVisibleToUser(i, currentUser) &&
                (i.reportId || 'rep-default') === rep.id
            ).length;
            return (
              <div key={rep.id} className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setActiveReportId(rep.id);
                    setReportTitle(rep.title.toUpperCase());
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                    isActive
                      ? 'bg-amber-400 text-slate-950 shadow-md ring-2 ring-amber-400/50'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <span>{rep.title}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                      isActive
                        ? 'bg-slate-950 text-white'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {repItemCount} tx
                  </span>
                </button>
                {reports.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleDeleteReport(rep.id, rep.title)}
                    className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg transition-colors cursor-pointer"
                    title={`Hapus ${rep.title}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleCreateNewReport}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 bg-slate-950 hover:bg-slate-900 text-cyan-400 border border-cyan-500/40 font-bold rounded-xl text-xs shadow-md transition-all cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>+ Buat Laporan Baru (Data Kosong)</span>
        </button>
      </div>

      {viewMode === 'live-paper' ? (
        <div className="bg-white text-slate-900 rounded-2xl border border-slate-300 p-6 sm:p-8 shadow-2xl space-y-6">
          {/* Formal Letterhead */}
          <div className="border-b-2 border-[#1e3a8a] pb-5 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
            <div>
              <span className="text-[10px] font-bold text-[#1e3a8a] tracking-widest uppercase block mb-1">
                PT SAPTA MANUNGGAL KARYA
              </span>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 uppercase tracking-tight">
                Live Working Paper — {reportTitle || 'LAPORAN OPERASIONAL'}
                {pekerjaanFilter !== 'ALL' ? ` (${pekerjaanFilter})` : ''}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Pemilik Akun: <strong className="text-slate-700">{currentUser?.name || '-'}</strong> ({currentUser?.role || '-'}) · Cakupan:{' '}
                <strong className="text-slate-700">{pekerjaanFilter === 'ALL' ? 'Semua Pekerjaan' : pekerjaanFilter}</strong> · Dicetak:{' '}
                {new Date().toLocaleDateString('id-ID', {
                  day: '2-digit',
                  month: 'long',
                  year: 'numeric',
                })}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <button
                type="button"
                onClick={() => handleDownloadPdf()}
                disabled={isExportingPdf}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold rounded-xl shadow-sm flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isExportingPdf ? 'Menyusun PDF...' : 'Download PDF'}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 bg-[#1e3a8a] hover:bg-blue-900 text-white text-xs font-bold rounded-xl shadow-sm flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak / Print Live Paper</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold rounded-xl cursor-pointer"
              >
                Kembali ke Tabel
              </button>
            </div>
          </div>

          {/* Filter Bar in Live Paper */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 print:hidden">
            <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
              <div className="flex items-center gap-2">
                <span className="text-slate-600">Pekerjaan:</span>
                <select
                  value={pekerjaanFilter}
                  onChange={(e) => setPekerjaanFilter(e.target.value)}
                  className="bg-white border border-slate-300 text-slate-900 text-xs font-bold rounded-lg px-3 py-1.5"
                >
                  <option value="ALL">Semua Pekerjaan</option>
                  {pekerjaanOptions.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-slate-600">Transaksi:</span>
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as 'ALL' | 'Debet' | 'Kredit')}
                  className="bg-white border border-slate-300 text-slate-900 text-xs font-bold rounded-lg px-3 py-1.5"
                >
                  <option value="ALL">Semua (Debet &amp; Kredit)</option>
                  <option value="Debet">Debet</option>
                  <option value="Kredit">Kredit</option>
                </select>
              </div>
              {pekerjaanFilter === 'ALL' && (
                <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={groupByPekerjaan}
                    onChange={(e) => setGroupByPekerjaan(e.target.checked)}
                    className="w-3.5 h-3.5 accent-[#1e3a8a] rounded"
                  />
                  <span>Pisah Per Pekerjaan</span>
                </label>
              )}
              <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showPaperPhotos}
                  onChange={(e) => setShowPaperPhotos(e.target.checked)}
                  className="w-3.5 h-3.5 accent-[#1e3a8a] rounded"
                />
                <span>Tampilkan Lampiran Foto</span>
              </label>
            </div>

            <span className="text-xs font-mono text-emerald-700 font-bold">
              Status: Live Calculation Active ({sortedAndFiltered.length} Transaksi)
            </span>
          </div>

          {pekerjaanFilter === 'ALL' && groupByPekerjaan && visiblePekerjaanGroups.length > 0 ? (
            <div className="space-y-6">
              {/* Rekapitulasi Per Pekerjaan Sheet */}
              <div className="border border-slate-400 rounded-lg overflow-hidden">
                <div className="bg-[#1e3a8a] text-white text-center py-3 px-4 border-b border-blue-950">
                  <div className="text-base sm:text-lg font-black uppercase tracking-wide">
                    REKAPITULASI SALDO PER PEKERJAAN — {reportTitle || 'LAPORAN OPERASIONAL'}
                  </div>
                  <div className="text-[11px] text-blue-100 mt-0.5">
                    Akun Privat: {currentUser?.name || '-'} ({currentUser?.role || '-'}) · {visiblePekerjaanGroups.length} Pekerjaan
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse text-slate-900">
                    <thead className="bg-slate-800 text-amber-300 uppercase text-[11px] font-bold">
                      <tr>
                        <th className="py-2.5 px-3 text-center border-r border-slate-700 w-12">NO</th>
                        <th className="py-2.5 px-3 border-r border-slate-700">NAMA PEKERJAAN</th>
                        <th className="py-2.5 px-3 text-center border-r border-slate-700 w-28">TRANSAKSI</th>
                        <th className="py-2.5 px-3 text-right border-r border-slate-700 w-36">TOTAL DEBET</th>
                        <th className="py-2.5 px-3 text-right border-r border-slate-700 w-36">TOTAL KREDIT</th>
                        <th className="py-2.5 px-3 text-right w-36">SALDO</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-300">
                      {visiblePekerjaanGroups.map((grp, idx) => (
                        <tr key={grp.pekerjaan} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                          <td className="py-2 px-3 text-center font-mono border-r border-slate-300">{idx + 1}</td>
                          <td className="py-2 px-3 font-bold border-r border-slate-300">{grp.pekerjaan}</td>
                          <td className="py-2 px-3 text-center font-mono border-r border-slate-300">{grp.items.length}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-blue-800 border-r border-slate-300">
                            {formatRupiah(grp.debet)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-rose-700 border-r border-slate-300">
                            {formatRupiah(grp.kredit)}
                          </td>
                          <td className={`py-2 px-3 text-right font-mono font-black ${grp.saldo >= 0 ? 'text-emerald-800' : 'text-rose-700'}`}>
                            {formatRupiah(grp.saldo)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-slate-100 border-t-2 border-slate-400 font-black">
                      <tr>
                        <td colSpan={2} className="py-2.5 px-3 text-right border-r border-slate-300 uppercase">
                          Grand Total Semua Pekerjaan
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono border-r border-slate-300">
                          {sortedAndFiltered.length}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-blue-900 border-r border-slate-300">
                          {formatRupiah(totals.debet)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-rose-800 border-r border-slate-300">
                          {formatRupiah(totals.kredit)}
                        </td>
                        <td className={`py-2.5 px-3 text-right font-mono ${totals.saldo >= 0 ? 'text-emerald-900' : 'text-rose-800'}`}>
                          {formatRupiah(totals.saldo)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* Separate Spreadsheet Sheet Per Pekerjaan */}
              {visiblePekerjaanGroups.map((group) => (
                <div key={group.pekerjaan} className="border border-slate-400 rounded-lg overflow-hidden break-inside-avoid">
                  <div className="bg-[#1e3a8a] text-white py-2.5 px-4 border-b border-blue-950 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm sm:text-base font-black uppercase tracking-wide">
                      PEKERJAAN: {group.pekerjaan}
                    </div>
                    <div className="text-[11px] font-mono text-blue-100">
                      {group.items.length} Transaksi · Saldo: {formatRupiah(group.saldo)}
                    </div>
                  </div>
                  <div className="divide-y divide-slate-300 border-b border-slate-400 text-xs font-bold">
                    <div className="grid grid-cols-12 bg-blue-100 text-slate-900">
                      <div className="col-span-4 sm:col-span-3 px-3 py-1.5 border-r border-slate-300">Total Debet</div>
                      <div className="col-span-8 sm:col-span-9 px-3 py-1.5 font-mono">{formatRupiah(group.debet)}</div>
                    </div>
                    <div className="grid grid-cols-12 bg-rose-100 text-slate-900">
                      <div className="col-span-4 sm:col-span-3 px-3 py-1.5 border-r border-slate-300">Total Kredit</div>
                      <div className="col-span-8 sm:col-span-9 px-3 py-1.5 font-mono">{formatRupiah(group.kredit)}</div>
                    </div>
                    <div className="grid grid-cols-12 bg-emerald-100 text-slate-900">
                      <div className="col-span-4 sm:col-span-3 px-3 py-1.5 border-r border-slate-300">Total Saldo</div>
                      <div className={`col-span-8 sm:col-span-9 px-3 py-1.5 font-mono ${group.saldo < 0 ? 'text-rose-700' : 'text-emerald-900'}`}>
                        {formatRupiah(group.saldo)}
                      </div>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse text-slate-900">
                      <thead className="bg-[#1e3a8a] text-white uppercase text-[11px] font-bold">
                        <tr>
                          <th className="py-2 px-2.5 text-center border-r border-blue-800 w-10">NO</th>
                          <th className="py-2 px-3 text-center border-r border-blue-800 w-24">TANGGAL</th>
                          <th className="py-2 px-3 border-r border-blue-800 min-w-[220px]">URAIAN</th>
                          <th className="py-2 px-3 text-right border-r border-blue-800 w-28">DEBET</th>
                          <th className="py-2 px-3 text-right border-r border-blue-800 w-28">KREDIT</th>
                          <th className="py-2 px-3 text-center border-r border-blue-800 min-w-[130px]">PEKERJAAN</th>
                          <th className="py-2 px-3 border-r border-blue-800 min-w-[160px]">KET</th>
                          <th className="py-2 px-3 text-center w-20">FOTO</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-300">
                        {group.items.map((item, idx) => {
                          const photos = item.photoUrls || [];
                          return (
                            <tr
                              key={item.id}
                              className={idx % 2 === 0 ? 'bg-white hover:bg-blue-50/40' : 'bg-slate-50 hover:bg-blue-50/40'}
                            >
                              <td className="py-2 px-2.5 text-center font-mono border-r border-slate-300">{idx + 1}</td>
                              <td className="py-2 px-3 text-center font-mono whitespace-nowrap border-r border-slate-300">
                                {formatDateId(item.date)}
                              </td>
                              <td className="py-2 px-3 font-medium border-r border-slate-300">{item.description}</td>
                              <td className="py-2 px-3 text-right font-mono font-bold text-blue-800 whitespace-nowrap border-r border-slate-300">
                                {item.type === 'Debet' ? formatRupiah(item.amount) : '-'}
                              </td>
                              <td className="py-2 px-3 text-right font-mono font-bold text-rose-700 whitespace-nowrap border-r border-slate-300">
                                {item.type === 'Kredit' ? formatRupiah(item.amount) : '-'}
                              </td>
                              <td className="py-2 px-3 text-center font-semibold border-r border-slate-300">
                                {item.pekerjaan}
                              </td>
                              <td className="py-2 px-3 text-slate-700 border-r border-slate-300">
                                {item.keterangan || '-'}
                              </td>
                              <td className="py-2 px-3 text-center">
                                {photos.length > 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => setPreviewGallery({ item, activeIdx: 0 })}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 hover:bg-blue-100 text-[#1e3a8a] border border-blue-200 text-[11px] font-bold cursor-pointer"
                                  >
                                    <Eye className="w-3 h-3 print:hidden" />
                                    <span>{photos.length} Foto</span>
                                  </button>
                                ) : (
                                  <span className="text-slate-400">-</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            /* Single Pekerjaan or Combined Spreadsheet Paper Sheet */
            <div className="border border-slate-400 rounded-lg overflow-hidden">
              <div className="bg-[#1e3a8a] text-white text-center py-3 px-4 border-b border-blue-950">
                <div className="text-base sm:text-lg font-black uppercase tracking-wide">
                  {reportTitle || 'LAPORAN OPERASIONAL'}
                  {pekerjaanFilter !== 'ALL' ? ` — ${pekerjaanFilter.toUpperCase()}` : ''}
                </div>
                <div className="text-[11px] text-blue-100 mt-0.5">
                  PT SAPTA MANUNGGAL KARYA · Akun: {currentUser?.name || '-'} · Dicetak:{' '}
                  {new Date().toLocaleDateString('id-ID', {
                    day: '2-digit',
                    month: 'long',
                    year: 'numeric',
                  })}
                </div>
              </div>

              <div className="divide-y divide-slate-300 border-b border-slate-400 text-xs font-bold">
                <div className="grid grid-cols-12 bg-blue-100 text-slate-900">
                  <div className="col-span-4 sm:col-span-3 px-3 py-2 border-r border-slate-300">Total Debet</div>
                  <div className="col-span-8 sm:col-span-9 px-3 py-2 font-mono">{formatRupiah(totals.debet)}</div>
                </div>
                <div className="grid grid-cols-12 bg-rose-100 text-slate-900">
                  <div className="col-span-4 sm:col-span-3 px-3 py-2 border-r border-slate-300">Total Kredit</div>
                  <div className="col-span-8 sm:col-span-9 px-3 py-2 font-mono">{formatRupiah(totals.kredit)}</div>
                </div>
                <div className="grid grid-cols-12 bg-emerald-100 text-slate-900">
                  <div className="col-span-4 sm:col-span-3 px-3 py-2 border-r border-slate-300">Total Saldo</div>
                  <div className={`col-span-8 sm:col-span-9 px-3 py-2 font-mono ${totals.saldo < 0 ? 'text-rose-700' : 'text-emerald-900'}`}>
                    {formatRupiah(totals.saldo)}
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse text-slate-900">
                  <thead className="bg-[#1e3a8a] text-white uppercase text-[11px] font-bold">
                    <tr>
                      <th className="py-2.5 px-2.5 text-center border-r border-blue-800 w-10">NO</th>
                      <th className="py-2.5 px-3 text-center border-r border-blue-800 w-24">TANGGAL</th>
                      <th className="py-2.5 px-3 border-r border-blue-800 min-w-[220px]">URAIAN</th>
                      <th className="py-2.5 px-3 text-right border-r border-blue-800 w-28">DEBET</th>
                      <th className="py-2.5 px-3 text-right border-r border-blue-800 w-28">KREDIT</th>
                      <th className="py-2.5 px-3 text-center border-r border-blue-800 min-w-[130px]">PEKERJAAN</th>
                      <th className="py-2.5 px-3 border-r border-blue-800 min-w-[160px]">KET</th>
                      <th className="py-2.5 px-3 text-center w-20">FOTO</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-300">
                    {sortedAndFiltered.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="text-center py-10 text-slate-500">
                          Belum ada data transaksi milik akun Anda untuk ditampilkan pada Live Paper.
                        </td>
                      </tr>
                    ) : (
                      sortedAndFiltered.map((item, idx) => {
                        const photos = item.photoUrls || [];
                        return (
                          <tr
                            key={item.id}
                            className={idx % 2 === 0 ? 'bg-white hover:bg-blue-50/40' : 'bg-slate-50 hover:bg-blue-50/40'}
                          >
                            <td className="py-2 px-2.5 text-center font-mono border-r border-slate-300">{idx + 1}</td>
                            <td className="py-2 px-3 text-center font-mono whitespace-nowrap border-r border-slate-300">
                              {formatDateId(item.date)}
                            </td>
                            <td className="py-2 px-3 font-medium border-r border-slate-300">{item.description}</td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-blue-800 whitespace-nowrap border-r border-slate-300">
                              {item.type === 'Debet' ? formatRupiah(item.amount) : '-'}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-rose-700 whitespace-nowrap border-r border-slate-300">
                              {item.type === 'Kredit' ? formatRupiah(item.amount) : '-'}
                            </td>
                            <td className="py-2 px-3 text-center font-semibold border-r border-slate-300">
                              {item.pekerjaan}
                            </td>
                            <td className="py-2 px-3 text-slate-700 border-r border-slate-300">
                              {item.keterangan || '-'}
                            </td>
                            <td className="py-2 px-3 text-center">
                              {photos.length > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => setPreviewGallery({ item, activeIdx: 0 })}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 hover:bg-blue-100 text-[#1e3a8a] border border-blue-200 text-[11px] font-bold cursor-pointer"
                                >
                                  <Eye className="w-3 h-3 print:hidden" />
                                  <span>{photos.length} Foto</span>
                                </button>
                              ) : (
                                <span className="text-slate-400">-</span>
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
          )}

          {/* Photo Attachments Block on Live Paper */}
          {showPaperPhotos &&
            sortedAndFiltered.some((item) => (item.photoUrls?.length || 0) > 0) && (
              <div className="space-y-3 pt-2">
                <div className="bg-[#1e3a8a] text-white px-4 py-2 rounded-lg text-xs font-black uppercase tracking-wide text-center">
                  LAMPIRAN FOTO BUKTI — {(reportTitle || 'LAPORAN OPERASIONAL').toUpperCase()}
                  {pekerjaanFilter !== 'ALL' ? ` (${pekerjaanFilter.toUpperCase()})` : ''}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {sortedAndFiltered
                    .map((item, idx) => ({ item, no: idx + 1 }))
                    .filter(({ item }) => (item.photoUrls?.length || 0) > 0)
                    .flatMap(({ item, no }) =>
                      (item.photoUrls || []).map((url, pIdx) => (
                        <div
                          key={`${item.id}-${pIdx}`}
                          className="border border-slate-300 bg-slate-50 rounded-xl p-3 space-y-2 break-inside-avoid"
                        >
                          <div className="flex items-center justify-between text-[11px] font-bold text-slate-900">
                            <span>
                              No. {no} ({formatDateId(item.date)}) · {item.pekerjaan} · {item.type}: {formatRupiah(item.amount)}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px]">
                              Foto #{pIdx + 1}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 line-clamp-2">
                            {item.description} [{item.keterangan || '-'}]
                          </p>
                          <button
                            type="button"
                            onClick={() => setPreviewGallery({ item, activeIdx: pIdx })}
                            className="w-full min-h-[14rem] bg-white border border-slate-200 rounded-lg p-2 overflow-hidden flex items-center justify-center cursor-pointer"
                          >
                            <img
                              src={url}
                              alt={`Lampiran No. ${no} Foto ${pIdx + 1}`}
                              className="max-w-full max-h-[26rem] w-auto h-auto object-contain rounded"
                            />
                          </button>
                        </div>
                      ))
                    )}
                </div>
              </div>
            )}

          {/* Signature & Verification Block */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-8 border-t border-slate-300 text-center text-xs">
            <div className="space-y-14">
              <p className="font-semibold text-slate-600">Disusun Oleh,</p>
              <div className="border-b border-slate-400 w-3/4 mx-auto" />
              <p className="font-bold text-slate-900">{currentUser?.name || 'Admin / Pelaksana Lapangan'}</p>
            </div>
            <div className="space-y-14">
              <p className="font-semibold text-slate-600">Diperiksa Oleh,</p>
              <div className="border-b border-slate-400 w-3/4 mx-auto" />
              <p className="font-bold text-slate-900">Project Manager</p>
            </div>
            <div className="space-y-14">
              <p className="font-semibold text-slate-600">Disetujui Oleh,</p>
              <div className="border-b border-slate-400 w-3/4 mx-auto" />
              <p className="font-bold text-slate-900">Pimpinan PT Sapta Manunggal Karya</p>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Per-Pekerjaan Switcher & Privacy Header */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-lg">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs sm:text-sm font-black text-white uppercase tracking-wide flex items-center gap-2">
                    <span>Buku Kas Per Pekerjaan</span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-semibold text-emerald-300 normal-case">
                      <UserCheck className="w-3 h-3" />
                      <span>Khusus Akun: {currentUser?.name || '-'}</span>
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Klik kartu pekerjaan di bawah untuk melihat &amp; menginput laporan khusus pekerjaan tersebut.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {pekerjaanFilter === 'ALL' && (
                  <div className="flex bg-slate-950 border border-slate-800 p-0.5 rounded-xl text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setGroupByPekerjaan(true)}
                      className={`px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                        groupByPekerjaan
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Pisah Per Pekerjaan
                    </button>
                    <button
                      type="button"
                      onClick={() => setGroupByPekerjaan(false)}
                      className={`px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                        !groupByPekerjaan
                          ? 'bg-blue-800 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Gabung Semua
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setNewPekerjaanName('');
                    setIsNewPekerjaanOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Pekerjaan Baru</span>
                </button>
              </div>
            </div>

            {/* Pekerjaan Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {(() => {
                const allDebet = userScopedItems
                  .filter((i) => i.type === 'Debet')
                  .reduce((acc, i) => acc + (Number(i.amount) || 0), 0);
                const allKredit = userScopedItems
                  .filter((i) => i.type === 'Kredit')
                  .reduce((acc, i) => acc + (Number(i.amount) || 0), 0);
                const allSaldo = allDebet - allKredit;
                const isAllActive = pekerjaanFilter === 'ALL';
                return (
                  <button
                    type="button"
                    onClick={() => setPekerjaanFilter('ALL')}
                    className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                      isAllActive
                        ? 'bg-blue-950/60 border-amber-400 ring-1 ring-amber-400/40'
                        : 'bg-slate-950/80 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-white truncate">Semua Pekerjaan</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 shrink-0">
                        {userScopedItems.length} tx
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono">
                      <span className="text-blue-400">D: {formatRupiah(allDebet)}</span>
                      <span className="text-rose-400">K: {formatRupiah(allKredit)}</span>
                    </div>
                    <div
                      className={`mt-0.5 text-xs font-mono font-black ${
                        allSaldo >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      Saldo: {formatRupiah(allSaldo)}
                    </div>
                  </button>
                );
              })()}

              {userPekerjaanSummaries.map((p) => {
                const isSelected = pekerjaanFilter === p.pekerjaan;
                return (
                  <button
                    key={p.pekerjaan}
                    type="button"
                    onClick={() =>
                      setPekerjaanFilter((prev) => (prev === p.pekerjaan ? 'ALL' : p.pekerjaan))
                    }
                    className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-blue-950/60 border-amber-400 ring-1 ring-amber-400/40'
                        : 'bg-slate-950/80 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-amber-300 truncate">{p.pekerjaan}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 shrink-0">
                        {p.count} tx
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono">
                      <span className="text-blue-400">D: {formatRupiah(p.debet)}</span>
                      <span className="text-rose-400">K: {formatRupiah(p.kredit)}</span>
                    </div>
                    <div
                      className={`mt-0.5 text-xs font-mono font-black ${
                        p.saldo >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      Saldo: {formatRupiah(p.saldo)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Summary Ledger Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex items-center gap-4 shadow-md">
              <div className="p-3 bg-blue-500/15 text-blue-400 rounded-xl border border-blue-500/25">
                <ArrowDownCircle className="w-6 h-6" />
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  Total Debet {pekerjaanFilter !== 'ALL' ? `(${pekerjaanFilter})` : ''}
                </div>
                <div className="text-2xl font-black text-blue-400 font-mono mt-0.5">
                  {formatRupiah(totals.debet)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Dana Masuk / Kas Operasional</div>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex items-center gap-4 shadow-md">
              <div className="p-3 bg-rose-500/15 text-rose-400 rounded-xl border border-rose-500/25">
                <ArrowUpCircle className="w-6 h-6" />
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  Total Kredit {pekerjaanFilter !== 'ALL' ? `(${pekerjaanFilter})` : ''}
                </div>
                <div className="text-2xl font-black text-rose-400 font-mono mt-0.5">
                  {formatRupiah(totals.kredit)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Total Pengeluaran ({sortedAndFiltered.filter((i) => i.type === 'Kredit').length} Transaksi)
                </div>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex items-center gap-4 shadow-md">
              <div
                className={`p-3 rounded-xl border ${
                  totals.saldo >= 0
                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25'
                    : 'bg-amber-500/15 text-amber-400 border-amber-500/25'
                }`}
              >
                <Wallet className="w-6 h-6" />
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  Total Saldo {pekerjaanFilter !== 'ALL' ? `(${pekerjaanFilter})` : ''}
                </div>
                <div
                  className={`text-2xl font-black font-mono mt-0.5 ${
                    totals.saldo >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {formatRupiah(totals.saldo)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Total Debet - Total Kredit</div>
              </div>
            </div>
          </div>

          {/* Filter & Search Bar */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row gap-3 justify-between items-center">
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Cari uraian, pekerjaan, keterangan..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs sm:text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setConfirmBulkDelete(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs shadow-lg shadow-rose-600/20 transition-all cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus Terpilih ({selectedIds.length})</span>
                </button>
              )}

              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'ALL' | 'Debet' | 'Kredit')}
                className="bg-slate-950 border border-slate-800 text-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-amber-400"
              >
                <option value="ALL">Semua Transaksi (Debet &amp; Kredit)</option>
                <option value="Debet">Debet (Dana Masuk)</option>
                <option value="Kredit">Kredit (Pengeluaran)</option>
              </select>

              <select
                value={pekerjaanFilter}
                onChange={(e) => setPekerjaanFilter(e.target.value)}
                className="bg-slate-950 border border-slate-800 text-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-amber-400"
              >
                <option value="ALL">Semua Pekerjaan</option>
                {pekerjaanOptions.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Per-Pekerjaan Separate Tables OR Single Filtered/Combined Table */}
          {pekerjaanFilter === 'ALL' && groupByPekerjaan && visiblePekerjaanGroups.length > 0 ? (
            <div className="space-y-5">
              {visiblePekerjaanGroups.map((group) => {
                const groupAllSelected =
                  group.items.length > 0 && group.items.every((i) => selectedIds.includes(i.id));
                const toggleGroupSelection = () => {
                  const groupIds = group.items.map((i) => i.id);
                  if (groupAllSelected) {
                    const gSet = new Set(groupIds);
                    setSelectedIds((prev) => prev.filter((id) => !gSet.has(id)));
                  } else {
                    setSelectedIds((prev) => Array.from(new Set([...prev, ...groupIds])));
                  }
                };
                return (
                  <div
                    key={group.pekerjaan}
                    className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl"
                  >
                    <div className="bg-blue-900 px-4 sm:px-5 py-3 border-b border-blue-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-black text-[10px] uppercase shrink-0">
                          Pekerjaan
                        </span>
                        <h3 className="text-sm sm:text-base font-black text-white uppercase tracking-wide truncate">
                          {group.pekerjaan}
                        </h3>
                        <span className="text-[11px] font-mono text-blue-200 shrink-0">
                          ({group.items.length} baris)
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDownloadPdf(group.pekerjaan)}
                          disabled={isExportingPdf}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-[11px] font-bold cursor-pointer transition-colors"
                          title={`Download PDF khusus ${group.pekerjaan}`}
                        >
                          <Download className="w-3 h-3" />
                          <span>PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openAddModal('Debet', group.pekerjaan)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold cursor-pointer transition-colors"
                        >
                          <ArrowDownCircle className="w-3 h-3" />
                          <span>+ Debet</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openAddModal('Kredit', group.pekerjaan)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-lg text-[11px] font-black cursor-pointer transition-colors"
                        >
                          <Plus className="w-3 h-3" />
                          <span>+ Pengeluaran</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-slate-800 text-xs font-bold">
                      <div className="px-4 py-2 bg-blue-950/50 text-blue-200 flex items-center justify-between border-b sm:border-b-0 sm:border-r border-slate-800">
                        <span>Total Debet</span>
                        <span className="font-mono text-blue-300">{formatRupiah(group.debet)}</span>
                      </div>
                      <div className="px-4 py-2 bg-rose-950/40 text-rose-200 flex items-center justify-between border-b sm:border-b-0 sm:border-r border-slate-800">
                        <span>Total Kredit</span>
                        <span className="font-mono text-rose-300">{formatRupiah(group.kredit)}</span>
                      </div>
                      <div className="px-4 py-2 bg-emerald-950/40 text-emerald-200 flex items-center justify-between">
                        <span>Total Saldo</span>
                        <span className={`font-mono ${group.saldo >= 0 ? 'text-emerald-300' : 'text-rose-400'}`}>
                          {formatRupiah(group.saldo)}
                        </span>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs text-slate-200 border-collapse">
                        <thead className="bg-blue-950 text-white uppercase text-[11px] border-b border-slate-700">
                          <tr>
                            <th className="px-2.5 py-3 text-center border-r border-slate-800 w-10">
                              <input
                                type="checkbox"
                                checked={groupAllSelected}
                                onChange={toggleGroupSelection}
                                aria-label={`Pilih semua baris ${group.pekerjaan}`}
                                className="w-3.5 h-3.5 accent-amber-400 cursor-pointer rounded"
                              />
                            </th>
                            <th className="px-3 py-3 text-center border-r border-slate-800 w-12">NO</th>
                            <th className="px-3 py-3 text-center border-r border-slate-800 w-28">TANGGAL</th>
                            <th className="px-4 py-3 border-r border-slate-800 min-w-[240px]">URAIAN</th>
                            <th className="px-3 py-3 text-right border-r border-slate-800 w-32">DEBET</th>
                            <th className="px-3 py-3 text-right border-r border-slate-800 w-32">KREDIT</th>
                            <th className="px-3 py-3 text-center border-r border-slate-800 min-w-[140px]">PEKERJAAN</th>
                            <th className="px-3 py-3 border-r border-slate-800 min-w-[180px]">KET</th>
                            <th className="px-3 py-3 text-center border-r border-slate-800 w-28">FOTO</th>
                            <th className="px-3 py-3 text-center w-36">AKSI</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800">
                          {group.items.map((item, idx) => {
                            const photos = item.photoUrls || [];
                            const isChecked = selectedIds.includes(item.id);
                            return (
                              <tr
                                key={item.id}
                                className={`hover:bg-slate-800/50 transition-colors ${isChecked ? 'bg-amber-500/5' : ''}`}
                              >
                                <td className="px-2.5 py-3 text-center border-r border-slate-800/70">
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={() => toggleSelectRow(item.id)}
                                    aria-label={`Pilih baris ${idx + 1}`}
                                    className="w-3.5 h-3.5 accent-amber-400 cursor-pointer rounded"
                                  />
                                </td>
                                <td className="px-3 py-3 text-center font-mono text-slate-400 border-r border-slate-800/70">
                                  {idx + 1}
                                </td>
                                <td className="px-3 py-3 text-center font-mono text-slate-200 border-r border-slate-800/70 whitespace-nowrap">
                                  {formatDateId(item.date)}
                                </td>
                                <td className="px-4 py-3 text-white font-medium border-r border-slate-800/70">
                                  {item.description}
                                </td>
                                <td className="px-3 py-3 text-right font-mono font-bold text-blue-400 border-r border-slate-800/70 whitespace-nowrap">
                                  {item.type === 'Debet' ? formatRupiah(item.amount) : '-'}
                                </td>
                                <td className="px-3 py-3 text-right font-mono font-bold text-rose-400 border-r border-slate-800/70 whitespace-nowrap">
                                  {item.type === 'Kredit' ? formatRupiah(item.amount) : '-'}
                                </td>
                                <td className="px-3 py-3 text-center border-r border-slate-800/70">
                                  <span className="inline-block px-2.5 py-1 rounded-lg bg-slate-800 text-amber-300 font-semibold border border-slate-700 text-[11px]">
                                    {item.pekerjaan}
                                  </span>
                                </td>
                                <td className="px-3 py-3 text-slate-300 border-r border-slate-800/70">
                                  {item.keterangan || '-'}
                                </td>
                                <td className="px-3 py-3 text-center border-r border-slate-800/70">
                                  {photos.length > 0 ? (
                                    <button
                                      type="button"
                                      onClick={() => setPreviewGallery({ item, activeIdx: 0 })}
                                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-400 border border-slate-700 font-semibold text-[11px] cursor-pointer transition-colors"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>{photos.length} Foto</span>
                                    </button>
                                  ) : (
                                    <span className="text-slate-600 text-[11px]">-</span>
                                  )}
                                </td>
                                <td className="px-3 py-3 text-center whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => openEditModal(item)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-amber-500/15 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 rounded-lg text-[11px] font-bold transition-colors cursor-pointer"
                                      title="Edit Transaksi"
                                    >
                                      <Pencil className="w-3 h-3" />
                                      <span>Edit</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(item.id)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 rounded-lg text-[11px] font-bold transition-colors cursor-pointer"
                                      title="Hapus Transaksi"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                      <span>Hapus</span>
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Single Pekerjaan or Combined Spreadsheet-Style Ledger Table */
            <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
              <div className="bg-blue-900 px-5 py-3 text-center border-b border-blue-800">
                <h3 className="text-sm sm:text-base font-black text-white uppercase tracking-wide">
                  {reportTitle || 'LAPORAN OPERASIONAL'}
                  {pekerjaanFilter !== 'ALL' ? ` — ${pekerjaanFilter.toUpperCase()}` : ''}
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-slate-800 text-xs font-bold">
                <div className="px-4 py-2 bg-blue-950/50 text-blue-200 flex items-center justify-between border-b sm:border-b-0 sm:border-r border-slate-800">
                  <span>Total Debet</span>
                  <span className="font-mono text-blue-300">{formatRupiah(totals.debet)}</span>
                </div>
                <div className="px-4 py-2 bg-rose-950/40 text-rose-200 flex items-center justify-between border-b sm:border-b-0 sm:border-r border-slate-800">
                  <span>Total Kredit</span>
                  <span className="font-mono text-rose-300">{formatRupiah(totals.kredit)}</span>
                </div>
                <div className="px-4 py-2 bg-emerald-950/40 text-emerald-200 flex items-center justify-between">
                  <span>Total Saldo</span>
                  <span className={`font-mono ${totals.saldo >= 0 ? 'text-emerald-300' : 'text-rose-400'}`}>
                    {formatRupiah(totals.saldo)}
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-200 border-collapse">
                  <thead className="bg-blue-950 text-white uppercase text-[11px] border-b border-slate-700">
                    <tr>
                      <th className="px-2.5 py-3 text-center border-r border-slate-800 w-10">
                        <input
                          type="checkbox"
                          checked={allVisibleSelected}
                          onChange={toggleSelectAllVisible}
                          aria-label="Pilih semua baris"
                          className="w-3.5 h-3.5 accent-amber-400 cursor-pointer rounded"
                        />
                      </th>
                      <th className="px-3 py-3 text-center border-r border-slate-800 w-12">NO</th>
                      <th className="px-3 py-3 text-center border-r border-slate-800 w-28">TANGGAL</th>
                      <th className="px-4 py-3 border-r border-slate-800 min-w-[240px]">URAIAN</th>
                      <th className="px-3 py-3 text-right border-r border-slate-800 w-32">DEBET</th>
                      <th className="px-3 py-3 text-right border-r border-slate-800 w-32">KREDIT</th>
                      <th className="px-3 py-3 text-center border-r border-slate-800 min-w-[140px]">PEKERJAAN</th>
                      <th className="px-3 py-3 border-r border-slate-800 min-w-[180px]">KET</th>
                      <th className="px-3 py-3 text-center border-r border-slate-800 w-28">FOTO</th>
                      <th className="px-3 py-3 text-center w-36">AKSI</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {sortedAndFiltered.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="text-center py-12 text-slate-400">
                          Belum ada data Operasional milik akun <strong className="text-white">{currentUser?.name}</strong>
                          {pekerjaanFilter !== 'ALL' ? ` untuk pekerjaan "${pekerjaanFilter}"` : ''}. Klik tombol{' '}
                          <strong className="text-amber-400">+ Input Pengeluaran</strong> atau{' '}
                          <strong className="text-emerald-400">+ Input Debet</strong> untuk menambahkan transaksi.
                        </td>
                      </tr>
                    ) : (
                      sortedAndFiltered.map((item, idx) => {
                        const photos = item.photoUrls || [];
                        const isChecked = selectedIds.includes(item.id);
                        return (
                          <tr
                            key={item.id}
                            className={`hover:bg-slate-800/50 transition-colors ${isChecked ? 'bg-amber-500/5' : ''}`}
                          >
                            <td className="px-2.5 py-3 text-center border-r border-slate-800/70">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleSelectRow(item.id)}
                                aria-label={`Pilih baris ${idx + 1}`}
                                className="w-3.5 h-3.5 accent-amber-400 cursor-pointer rounded"
                              />
                            </td>
                            <td className="px-3 py-3 text-center font-mono text-slate-400 border-r border-slate-800/70">
                              {idx + 1}
                            </td>
                            <td className="px-3 py-3 text-center font-mono text-slate-200 border-r border-slate-800/70 whitespace-nowrap">
                              {formatDateId(item.date)}
                            </td>
                            <td className="px-4 py-3 text-white font-medium border-r border-slate-800/70">
                              {item.description}
                            </td>
                            <td className="px-3 py-3 text-right font-mono font-bold text-blue-400 border-r border-slate-800/70 whitespace-nowrap">
                              {item.type === 'Debet' ? formatRupiah(item.amount) : '-'}
                            </td>
                            <td className="px-3 py-3 text-right font-mono font-bold text-rose-400 border-r border-slate-800/70 whitespace-nowrap">
                              {item.type === 'Kredit' ? formatRupiah(item.amount) : '-'}
                            </td>
                            <td className="px-3 py-3 text-center border-r border-slate-800/70">
                              <span className="inline-block px-2.5 py-1 rounded-lg bg-slate-800 text-amber-300 font-semibold border border-slate-700 text-[11px]">
                                {item.pekerjaan}
                              </span>
                            </td>
                            <td className="px-3 py-3 text-slate-300 border-r border-slate-800/70">
                              {item.keterangan || '-'}
                            </td>
                            <td className="px-3 py-3 text-center border-r border-slate-800/70">
                              {photos.length > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => setPreviewGallery({ item, activeIdx: 0 })}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-400 border border-slate-700 font-semibold text-[11px] cursor-pointer transition-colors"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>{photos.length} Foto</span>
                                </button>
                              ) : (
                                <span className="text-slate-600 text-[11px]">-</span>
                              )}
                            </td>
                            <td className="px-3 py-3 text-center whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditModal(item)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-amber-500/15 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 rounded-lg text-[11px] font-bold transition-colors cursor-pointer"
                                  title="Edit Transaksi"
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(item.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 rounded-lg text-[11px] font-bold transition-colors cursor-pointer"
                                  title="Hapus Transaksi"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Hapus</span>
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
          )}
        </>
      )}

      {/* Modal: Pekerjaan Baru */}
      {isNewPekerjaanOpen && (
        <div className="fixed inset-0 z-[65] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="bg-slate-950 px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-amber-400" />
                <h3 className="font-bold text-white text-sm">Buat Pekerjaan Baru</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsNewPekerjaanOpen(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateNewPekerjaan} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-300 mb-1.5">
                  Nama Pekerjaan / Lokasi *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newPekerjaanName}
                  onChange={(e) => setNewPekerjaanName(e.target.value)}
                  placeholder="Contoh: PLTS Elat, Lisdes Hoko, Gardu Tual..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-amber-400"
                />
                <p className="text-[11px] text-slate-400 mt-1.5">
                  Setelah dibuat, pekerjaan ini hanya terlihat di akun Anda ({currentUser?.name}).
                </p>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsNewPekerjaanOpen(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-400 hover:bg-amber-500 text-slate-950 font-black rounded-xl cursor-pointer"
                >
                  Buat &amp; Input Transaksi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Input / Edit Operational PM */}
      {isFormOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="bg-slate-950 px-6 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <FileSpreadsheet className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-white text-sm sm:text-base">
                  {editingItem ? 'Edit Data Transaksi Operasional' : 'Input Data Operasional'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="relative">
                  <label className="block font-semibold text-slate-300 mb-1.5">Tanggal *</label>
                  <button
                    type="button"
                    onClick={() => {
                      syncCalendarToIso(date);
                      setIsCalendarOpen((prev) => !prev);
                    }}
                    className={`w-full bg-slate-950 border rounded-xl px-3.5 py-2.5 text-white flex items-center justify-between transition-colors cursor-pointer ${
                      isCalendarOpen ? 'border-amber-400 ring-1 ring-amber-400/30' : 'border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <span className="font-mono font-semibold text-xs sm:text-sm">
                      {formatDateId(date)}
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-amber-400/15 text-amber-400 border border-amber-400/30 text-[11px] font-bold">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Pilih Tanggal</span>
                    </span>
                  </button>

                  {isCalendarOpen && (() => {
                    const { year, month } = calMonth;
                    const firstWeekday = new Date(year, month, 1).getDay();
                    const daysInMonth = new Date(year, month + 1, 0).getDate();
                    const todayIso = new Date().toISOString().split('T')[0];
                    const cells: Array<number | null> = [
                      ...Array(firstWeekday).fill(null),
                      ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
                    ];

                    const goPrevMonth = () => {
                      setCalMonth((prev) =>
                        prev.month === 0
                          ? { year: prev.year - 1, month: 11 }
                          : { year: prev.year, month: prev.month - 1 }
                      );
                    };

                    const goNextMonth = () => {
                      setCalMonth((prev) =>
                        prev.month === 11
                          ? { year: prev.year + 1, month: 0 }
                          : { year: prev.year, month: prev.month + 1 }
                      );
                    };

                    return (
                      <div className="absolute left-0 top-full mt-2 z-[70] w-72 bg-slate-950 border border-slate-700 rounded-2xl shadow-2xl p-3.5 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={goPrevMonth}
                            className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 cursor-pointer"
                            title="Bulan Sebelumnya"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>

                          <div className="flex items-center gap-1.5">
                            <select
                              value={month}
                              onChange={(e) =>
                                setCalMonth((prev) => ({ ...prev, month: Number(e.target.value) }))
                              }
                              className="bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-xs font-bold text-white focus:outline-none focus:border-amber-400 cursor-pointer"
                            >
                              {MONTH_NAMES_ID.map((mName, idx) => (
                                <option key={mName} value={idx}>
                                  {mName}
                                </option>
                              ))}
                            </select>
                            <select
                              value={year}
                              onChange={(e) =>
                                setCalMonth((prev) => ({ ...prev, year: Number(e.target.value) }))
                              }
                              className="bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-xs font-bold text-white font-mono focus:outline-none focus:border-amber-400 cursor-pointer"
                            >
                              {Array.from({ length: 11 }, (_, i) => new Date().getFullYear() - 5 + i).map((yr) => (
                                <option key={yr} value={yr}>
                                  {yr}
                                </option>
                              ))}
                            </select>
                          </div>

                          <button
                            type="button"
                            onClick={goNextMonth}
                            className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 cursor-pointer"
                            title="Bulan Berikutnya"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="grid grid-cols-7 gap-1 text-center">
                          {WEEKDAY_NAMES_ID.map((d) => (
                            <div key={d} className="text-[10px] font-bold text-slate-400 py-1">
                              {d}
                            </div>
                          ))}
                          {cells.map((day, idx) => {
                            if (day === null) {
                              return <div key={`empty-${idx}`} />;
                            }
                            const cellIso = toIsoDate(year, month, day);
                            const isSelected = cellIso === date;
                            const isToday = cellIso === todayIso;
                            return (
                              <button
                                key={cellIso}
                                type="button"
                                onClick={() => {
                                  setDate(cellIso);
                                  setIsCalendarOpen(false);
                                }}
                                className={`h-8 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                  isSelected
                                    ? 'bg-amber-400 text-slate-950 font-black shadow-md shadow-amber-400/25'
                                    : isToday
                                    ? 'bg-blue-600/25 text-blue-300 border border-blue-500/40 hover:bg-blue-600/40'
                                    : 'text-slate-200 hover:bg-slate-800'
                                }`}
                              >
                                {day}
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                          <button
                            type="button"
                            onClick={() => {
                              setDate(todayIso);
                              syncCalendarToIso(todayIso);
                              setIsCalendarOpen(false);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 text-blue-300 border border-blue-500/30 text-[11px] font-bold cursor-pointer"
                          >
                            Hari Ini
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsCalendarOpen(false)}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold cursor-pointer"
                          >
                            Tutup
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1.5">Jenis Transaksi *</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setTxType('Kredit')}
                      className={`py-2.5 px-3 rounded-xl font-bold border transition-all cursor-pointer ${
                        txType === 'Kredit'
                          ? 'bg-rose-500/20 border-rose-500 text-rose-300'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      Kredit (Keluar)
                    </button>
                    <button
                      type="button"
                      onClick={() => setTxType('Debet')}
                      className={`py-2.5 px-3 rounded-xl font-bold border transition-all cursor-pointer ${
                        txType === 'Debet'
                          ? 'bg-blue-500/20 border-blue-500 text-blue-300'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      Debet (Masuk)
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1.5">Uraian Transaksi *</label>
                <textarea
                  rows={2}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Contoh: Pertamax Untuk Motor, Makan Siang Buruh Elat 10 Orang, dll..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-amber-400 resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1.5">
                    Nominal {txType} (Rp) *
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    step={1}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white font-mono focus:outline-none focus:border-amber-400"
                  />
                  <div className="text-[11px] text-amber-400 font-mono mt-1">
                    {formatRupiah(Number(amount) || 0)}
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1.5">Pekerjaan / Lokasi *</label>
                  <input
                    type="text"
                    required
                    list="operasional-pm-pekerjaan-list"
                    value={pekerjaan}
                    onChange={(e) => setPekerjaan(e.target.value)}
                    placeholder="Contoh: Operasional, PLTS Elat, Kampung Nelayan..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-amber-400"
                  />
                  <datalist id="operasional-pm-pekerjaan-list">
                    {pekerjaanOptions.map((opt) => (
                      <option key={opt} value={opt} />
                    ))}
                  </datalist>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {QUICK_PEKERJAAN.slice(0, 4).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPekerjaan(p)}
                        className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] cursor-pointer"
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1.5">Keterangan (Ket)</label>
                <input
                  type="text"
                  value={keterangan}
                  onChange={(e) => setKeterangan(e.target.value)}
                  placeholder="Contoh: NOTA, Kuitansi, Bukti tf, Nota Tulis Dari Pondok..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-amber-400"
                />
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {QUICK_KET_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setKeterangan(chip)}
                      className={`px-2 py-0.5 rounded text-[10px] border transition-colors cursor-pointer ${
                        keterangan === chip
                          ? 'bg-amber-400 text-slate-950 border-amber-400 font-bold'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                      }`}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>

              {/* Multi-Photo Upload Section */}
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-white flex items-center gap-1.5">
                      <Camera className="w-4 h-4 text-amber-400" />
                      <span>Tambahkan Foto Nota / Bukti ({photoUrls.length}/8)</span>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Unggah foto langsung dari HP/komputer (bisa pilih lebih dari 1 foto) atau tempel URL gambar. Foto otomatis ikut tercetak di PDF.
                    </p>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isProcessingPhotos || photoUrls.length >= 8}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-400 hover:bg-amber-500 disabled:opacity-50 text-slate-950 font-bold rounded-xl text-xs shrink-0 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{isProcessingPhotos ? 'Memproses...' : 'Upload Foto'}</span>
                  </button>
                </div>

                {/* Optional URL input */}
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={photoUrlInput}
                    onChange={(e) => setPhotoUrlInput(e.target.value)}
                    placeholder="Atau tempel URL foto bukti (https://...)"
                    className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    onClick={handleAddPhotoUrl}
                    className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-amber-400 font-bold rounded-lg text-xs cursor-pointer"
                  >
                    + URL
                  </button>
                </div>

                {/* Photo Thumbnail Preview Grid */}
                {photoUrls.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 pt-1">
                    {photoUrls.map((url, idx) => (
                      <div
                        key={idx}
                        className="relative group aspect-square rounded-xl overflow-hidden border border-slate-700 bg-slate-950 flex items-center justify-center p-1"
                      >
                        <img
                          src={url}
                          alt={`Bukti ${idx + 1}`}
                          className="max-w-full max-h-full object-contain rounded"
                        />
                        <button
                          type="button"
                          onClick={() => setPhotoUrls((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-1.5 right-1.5 p-1 bg-rose-600 text-white rounded-full shadow-md hover:bg-rose-700 cursor-pointer"
                          title="Hapus Foto"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-amber-400 hover:bg-amber-500 text-slate-950 font-black rounded-xl shadow-lg shadow-amber-400/20 cursor-pointer"
                >
                  {editingItem ? 'Simpan Perubahan' : 'Simpan Data Operasional'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Photo Gallery Preview */}
      {previewGallery && (
        <div className="fixed inset-0 z-[60] bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 rounded-2xl max-w-2xl w-full p-6 border border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                  <ImageIcon className="w-5 h-5 text-amber-400" />
                  <span>
                    Foto Bukti ({previewGallery.activeIdx + 1} / {previewGallery.item.photoUrls?.length || 0})
                  </span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {formatDateId(previewGallery.item.date)} · {previewGallery.item.description} ({formatRupiah(previewGallery.item.amount)})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewGallery(null)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-950 rounded-xl flex items-center justify-center p-3 border border-slate-800 min-h-[260px]">
              <img
                src={previewGallery.item.photoUrls?.[previewGallery.activeIdx]}
                alt="Bukti Operasional"
                className="max-h-80 object-contain rounded-lg"
              />
            </div>

            {previewGallery.item.photoUrls && previewGallery.item.photoUrls.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {previewGallery.item.photoUrls.map((url, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setPreviewGallery({ ...previewGallery, activeIdx: idx })}
                    className={`w-16 h-16 rounded-lg border overflow-hidden shrink-0 cursor-pointer ${
                      previewGallery.activeIdx === idx
                        ? 'border-amber-400 ring-2 ring-amber-400/50'
                        : 'border-slate-800 opacity-60 hover:opacity-100'
                    }`}
                  >
                    <img src={url} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setPreviewGallery(null)}
                className="px-5 py-2 bg-amber-400 hover:bg-amber-500 text-slate-950 font-bold text-xs rounded-xl cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirm Delete Single */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-[60] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 rounded-2xl max-w-sm w-full p-6 border border-slate-800 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-white">Hapus Transaksi Operasional?</h3>
            <p className="text-xs text-slate-400">
              Data transaksi beserta lampiran fotonya akan dihapus permanen dari laporan.
            </p>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetId = confirmDeleteId;
                  onDeleteItem(targetId);
                  setSelectedIds((prev) => prev.filter((id) => id !== targetId));
                  setConfirmDeleteId(null);
                  notify('Transaksi berhasil dihapus.');
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirm Bulk Delete */}
      {confirmBulkDelete && (
        <div className="fixed inset-0 z-[60] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 rounded-2xl max-w-sm w-full p-6 border border-slate-800 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-white">
              Hapus {selectedIds.length} Transaksi Terpilih?
            </h3>
            <p className="text-xs text-slate-400">
              Semua transaksi yang dicentang beserta lampiran fotonya akan dihapus permanen dari laporan.
            </p>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmBulkDelete(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onBulkDeleteItems) {
                    onBulkDeleteItems(selectedIds);
                  } else {
                    selectedIds.forEach((id) => onDeleteItem(id));
                  }
                  setSelectedIds([]);
                  setConfirmBulkDelete(false);
                  notify('Transaksi terpilih berhasil dihapus.');
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                Ya, Hapus Semua Terpilih
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Download / Share PDF untuk Android & HP */}
      {showPdfOptionsModal && readyPdf && (
        <div className="fixed inset-0 z-[70] bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-xl p-5 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-white">
                    PDF Laporan Operasional Siap
                  </h3>
                  <p className="text-[11px] text-slate-400 font-mono break-all">
                    {readyPdf.filename} ·{' '}
                    {readyPdf.sizeBytes >= 1024 * 1024
                      ? `${(readyPdf.sizeBytes / (1024 * 1024)).toFixed(2)} MB`
                      : `${Math.max(1, Math.round(readyPdf.sizeBytes / 1024))} KB`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closePdfModal}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
                aria-label="Tutup modal PDF"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Jika unduhan otomatis belum berjalan di aplikasi Android, pilih salah satu tombol di bawah ini untuk mengunduh langsung atau menyimpan/membagikan file PDF ke HP.
            </p>

            <div className="grid grid-cols-1 gap-2.5">
              {readyPdf.httpDownloadUrl && (
                <a
                  href={readyPdf.httpDownloadUrl}
                  download={readyPdf.filename}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm rounded-xl shadow-lg shadow-blue-600/20 transition-colors text-center"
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
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs sm:text-sm rounded-xl text-center"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>Buka & Unduh via Chrome / Browser HP</span>
                </a>
              )}

              {readyPdf.canShareFile && (
                <button
                  type="button"
                  onClick={async () => {
                    const shared = await sharePdfFile(readyPdf.file, readyPdf.filename);
                    if (shared) {
                      notify('Menu Bagikan / Simpan Android dibuka.');
                    } else {
                      notify('Fitur bagikan tidak tersedia di perangkat ini.');
                    }
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm rounded-xl shadow-lg shadow-emerald-600/20 transition-colors cursor-pointer"
                >
                  <Share2 className="w-4 h-4 shrink-0" />
                  <span>Bagikan / Simpan ke Files, WhatsApp, Drive</span>
                </button>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowInlinePdfPreview((prev) => !prev)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 font-bold text-xs rounded-xl cursor-pointer"
                >
                  <Eye className="w-4 h-4 shrink-0" />
                  <span>{showInlinePdfPreview ? 'Tutup Preview' : 'Lihat Preview PDF'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => triggerAnchorDownload(readyPdf.dataUrl || readyPdf.blobUrl, readyPdf.filename)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-semibold text-xs rounded-xl cursor-pointer"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>Unduh Offline</span>
                </button>
              </div>
            </div>

            {showInlinePdfPreview && (
              <div className="border border-slate-700 rounded-xl overflow-hidden bg-white">
                <iframe
                  title="Preview PDF Laporan Operasional"
                  src={readyPdf.httpInlineUrl || readyPdf.blobUrl}
                  className="w-full h-96"
                />
              </div>
            )}

            <div className="flex justify-end pt-1 border-t border-slate-800">
              <button
                type="button"
                onClick={closePdfModal}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl cursor-pointer"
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
