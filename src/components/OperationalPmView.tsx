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
  Upload,
  CheckCircle2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Printer,
  FileText,
  Share2,
  Layers,
  Check,
  Minus,
  ArrowUpDown,
  RotateCcw,
  BarChart3,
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
  titlePrefix?: string;
  defaultCategory?: string;
  isMandorPayment?: boolean;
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

const parseIsoLocal = (isoDate: string): Date | null => {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
};

const formatDateLongId = (isoDate: string) => {
  const dt = parseIsoLocal(isoDate);
  if (!dt) return isoDate || '-';
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(dt);
};

const formatDateShortId = (isoDate: string) => {
  const dt = parseIsoLocal(isoDate);
  if (!dt) return isoDate || '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(dt);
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

const SHORT_MONTH_NAMES_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const formatCompactRupiah = (val: number) => {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000).toFixed(1).replace(/\.0$/, '').replace('.', ',')} M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp ${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '').replace('.', ',')} jt`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp ${Math.round(abs / 1_000)} rb`;
  }
  return `${sign}Rp ${Math.round(abs)}`;
};

function toIsoDate(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

function getTodayIso(): string {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

function shiftDaysIso(days: number): string {
  const now = new Date();
  now.setDate(now.getDate() + days);
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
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

interface CheckboxControlProps {
  checked: boolean;
  indeterminate?: boolean;
  onChange: () => void;
  label: string;
}

const MinimalCheckbox: React.FC<CheckboxControlProps> = ({
  checked,
  indeterminate = false,
  onChange,
  label,
}) => (
  <button
    type="button"
    role="checkbox"
    aria-checked={indeterminate ? 'mixed' : checked}
    aria-label={label}
    onClick={onChange}
    className={`w-4 h-4 rounded flex items-center justify-center border transition-colors shrink-0 cursor-pointer ${
      checked || indeterminate
        ? 'bg-slate-900 border-slate-900 text-white dark:bg-slate-100 dark:border-slate-100 dark:text-slate-900'
        : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 hover:border-slate-500 dark:hover:border-slate-500'
    }`}
  >
    {indeterminate ? (
      <Minus className="w-3 h-3 stroke-[2.5]" />
    ) : checked ? (
      <Check className="w-3 h-3 stroke-[2.5]" />
    ) : null}
  </button>
);

export const OperationalPmView: React.FC<OperationalPmViewProps> = ({
  items,
  spbjList,
  currentUser,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
  onBulkDeleteItems,
  titlePrefix,
  defaultCategory = 'Operasional',
  isMandorPayment = false,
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
  const [activeReportId, setActiveReportId] = useState<string>(
    () => reports[0]?.id || `rep-default-${userKey}`
  );
  const [reportTitle, setReportTitle] = useState('LAPORAN OPERASIONAL');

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

  const [viewMode, setViewMode] = useState<'table' | 'live-paper'>('table');
  const [dateSortOrder, setDateSortOrder] = useState<'desc' | 'asc'>('desc');
  const [datePreset, setDatePreset] = useState<'ALL' | 'TODAY' | '7D' | 'MONTH' | 'CUSTOM'>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [collapsedDates, setCollapsedDates] = useState<Record<string, boolean>>({});
  const [chartMode, setChartMode] = useState<'monthly' | 'reports' | 'pekerjaan'>('monthly');
  const [monthlyChartScope, setMonthlyChartScope] = useState<'year' | 'filled'>('year');
  const [chartYear, setChartYear] = useState<number>(() => new Date().getFullYear());
  const [isChartExpanded, setIsChartExpanded] = useState<boolean>(true);
  const [hoveredChartKey, setHoveredChartKey] = useState<string | null>(null);
  const [showPaperPhotos, setShowPaperPhotos] = useState(true);
  const [paperSelectedOnly, setPaperSelectedOnly] = useState(true);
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
  const [confirmDeleteReport, setConfirmDeleteReport] = useState<{ id: string; title: string } | null>(
    null
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  // Form states
  const [date, setDate] = useState(getTodayIso());
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [calMonth, setCalMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [txType, setTxType] = useState<'Debet' | 'Kredit'>('Kredit');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState<string>('50000');
  const [pekerjaan, setPekerjaan] = useState(defaultCategory);
  const [keterangan, setKeterangan] = useState('NOTA');
  const [spbjId, setSpbjId] = useState('');
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [photoUrlInput, setPhotoUrlInput] = useState('');
  const [isProcessingPhotos, setIsProcessingPhotos] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSelectedIds([]);
    setPekerjaanFilter('ALL');
    setSearchTerm('');
    setTypeFilter('ALL');
    setDatePreset('ALL');
    setDateFrom('');
    setDateTo('');
    setCollapsedDates({});
    setEditingItem(null);
    setIsFormOpen(false);
    setPreviewGallery(null);
    setConfirmDeleteId(null);
    setConfirmBulkDelete(false);
    setConfirmDeleteReport(null);
  }, [currentUser?.id]);

  const notify = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 3200);
  };

  const handleCreateNewReport = () => {
    const nextNum = reports.length + 1;
    const newId = `rep-${Date.now()}`;
    const newTitle = `Laporan ${nextNum}`;
    setReports((prev) => [...prev, { id: newId, title: newTitle }]);
    setActiveReportId(newId);
    setReportTitle(newTitle.toUpperCase());
    setSelectedIds([]);
    notify(`Berhasil membuat ${newTitle} baru.`);
  };

  const handleConfirmDeleteReport = () => {
    if (!confirmDeleteReport) return;
    if (reports.length <= 1) {
      notify('Minimal harus ada 1 laporan.');
      setConfirmDeleteReport(null);
      return;
    }
    const { id: repId, title } = confirmDeleteReport;
    const remaining = reports.filter((r) => r.id !== repId);
    setReports(remaining);
    if (activeReportId === repId) {
      setActiveReportId(remaining[0].id);
      setReportTitle(remaining[0].title.toUpperCase());
    }
    setConfirmDeleteReport(null);
    notify(`Laporan ${title} dihapus.`);
  };

  const userScopedItems = useMemo(
    () =>
      items.filter((item) => {
        const isVisibleUser = isOperationalItemVisibleToUser(item, currentUser);
        const defaultRepId = reports[0]?.id || 'rep-default';
        const itemRepId =
          !item.reportId || item.reportId === 'rep-default' || item.reportId.startsWith('rep-default-')
            ? defaultRepId
            : item.reportId;
        const currentActiveNorm =
          !activeReportId || activeReportId === 'rep-default' || activeReportId.startsWith('rep-default-')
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

  const sortedAndFiltered = useMemo(() => {
    const today = getTodayIso();
    const sevenDaysAgo = shiftDaysIso(-6);
    const currentMonthPrefix = today.slice(0, 7);

    const filtered = userScopedItems.filter((item) => {
      const q = searchTerm.toLowerCase();
      const matchesSearch =
        !q ||
        item.description.toLowerCase().includes(q) ||
        item.pekerjaan.toLowerCase().includes(q) ||
        (item.keterangan || '').toLowerCase().includes(q) ||
        formatDateId(item.date).toLowerCase().includes(q);
      const matchesPekerjaan =
        pekerjaanFilter === 'ALL' || item.pekerjaan.trim() === pekerjaanFilter;
      const matchesType = typeFilter === 'ALL' || item.type === typeFilter;

      let matchesDate = true;
      if (datePreset === 'TODAY') matchesDate = item.date === today;
      else if (datePreset === '7D') matchesDate = item.date >= sevenDaysAgo && item.date <= today;
      else if (datePreset === 'MONTH') matchesDate = item.date.startsWith(currentMonthPrefix);
      else if (datePreset === 'CUSTOM') {
        if (dateFrom && item.date < dateFrom) matchesDate = false;
        if (dateTo && item.date > dateTo) matchesDate = false;
      }

      return matchesSearch && matchesPekerjaan && matchesType && matchesDate;
    });

    return [...filtered].sort((a, b) =>
      dateSortOrder === 'desc' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)
    );
  }, [
    userScopedItems,
    searchTerm,
    pekerjaanFilter,
    typeFilter,
    datePreset,
    dateFrom,
    dateTo,
    dateSortOrder,
  ]);

  // Primary grouping by DATE
  const visibleDateGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        date: string;
        items: OperationalPmItem[];
        debet: number;
        kredit: number;
        saldo: number;
        pekerjaanList: string[];
      }
    >();

    sortedAndFiltered.forEach((item) => {
      const key = item.date || 'Tanpa Tanggal';
      const existing = map.get(key) || {
        date: key,
        items: [],
        debet: 0,
        kredit: 0,
        saldo: 0,
        pekerjaanList: [],
      };
      existing.items.push(item);
      const amt = Number(item.amount) || 0;
      if (item.type === 'Debet') existing.debet += amt;
      else existing.kredit += amt;
      existing.saldo = existing.debet - existing.kredit;
      const pek = (item.pekerjaan || 'Umum').trim();
      if (!existing.pekerjaanList.includes(pek)) existing.pekerjaanList.push(pek);
      map.set(key, existing);
    });

    const groups = Array.from(map.values());
    groups.sort((a, b) =>
      dateSortOrder === 'desc' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)
    );
    return groups;
  }, [sortedAndFiltered, dateSortOrder]);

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

  const selectedVisibleItems = useMemo(
    () => sortedAndFiltered.filter((item) => selectedIds.includes(item.id)),
    [sortedAndFiltered, selectedIds]
  );

  const selectedStats = useMemo(() => {
    const uniqueDates = new Set(selectedVisibleItems.map((i) => i.date));
    const debet = selectedVisibleItems
      .filter((i) => i.type === 'Debet')
      .reduce((acc, i) => acc + (Number(i.amount) || 0), 0);
    const kredit = selectedVisibleItems
      .filter((i) => i.type === 'Kredit')
      .reduce((acc, i) => acc + (Number(i.amount) || 0), 0);
    return {
      itemCount: selectedVisibleItems.length,
      dateCount: uniqueDates.size,
      debet,
      kredit,
      saldo: debet - kredit,
    };
  }, [selectedVisibleItems]);

  // Available years for monthly chart selector
  const availableChartYears = useMemo(() => {
    const years = new Set<number>([new Date().getFullYear()]);
    userScopedItems.forEach((item) => {
      const y = Number((item.date || '').slice(0, 4));
      if (!Number.isNaN(y) && y >= 2000) years.add(y);
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [userScopedItems]);

  // Keep chartYear synced if user's latest data is in another year
  useEffect(() => {
    if (userScopedItems.length > 0 && !availableChartYears.includes(chartYear)) {
      setChartYear(availableChartYears[0]);
    }
  }, [availableChartYears, chartYear, userScopedItems.length]);

  interface ChartBarEntry {
    key: string;
    label: string;
    fullLabel: string;
    debet: number;
    kredit: number;
    saldo: number;
    count: number;
  }

  // Monthly chart entries (respects search, pekerjaan, and type filters inside active report)
  const monthlyChartEntries = useMemo<ChartBarEntry[]>(() => {
    const q = searchTerm.toLowerCase();
    const baseItems = userScopedItems.filter((item) => {
      const matchesSearch =
        !q ||
        item.description.toLowerCase().includes(q) ||
        item.pekerjaan.toLowerCase().includes(q) ||
        (item.keterangan || '').toLowerCase().includes(q) ||
        formatDateId(item.date).toLowerCase().includes(q);
      const matchesPekerjaan =
        pekerjaanFilter === 'ALL' || item.pekerjaan.trim() === pekerjaanFilter;
      const matchesType = typeFilter === 'ALL' || item.type === typeFilter;
      return matchesSearch && matchesPekerjaan && matchesType;
    });

    const map = new Map<string, { debet: number; kredit: number; count: number }>();
    baseItems.forEach((item) => {
      const ym = (item.date || '').slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(ym)) return;
      const prev = map.get(ym) || { debet: 0, kredit: 0, count: 0 };
      const amt = Number(item.amount) || 0;
      if (item.type === 'Debet') prev.debet += amt;
      else prev.kredit += amt;
      prev.count += 1;
      map.set(ym, prev);
    });

    if (monthlyChartScope === 'year') {
      return SHORT_MONTH_NAMES_ID.map((mShort, idx) => {
        const mm = String(idx + 1).padStart(2, '0');
        const key = `${chartYear}-${mm}`;
        const stat = map.get(key) || { debet: 0, kredit: 0, count: 0 };
        return {
          key,
          label: mShort,
          fullLabel: `${MONTH_NAMES_ID[idx]} ${chartYear}`,
          debet: stat.debet,
          kredit: stat.kredit,
          saldo: stat.debet - stat.kredit,
          count: stat.count,
        };
      });
    }

    const keys = Array.from(map.keys()).sort((a, b) => a.localeCompare(b));
    return keys.map((key) => {
      const [yStr, mStr] = key.split('-');
      const mIdx = Math.max(0, Math.min(11, Number(mStr) - 1));
      const stat = map.get(key) || { debet: 0, kredit: 0, count: 0 };
      return {
        key,
        label: `${SHORT_MONTH_NAMES_ID[mIdx]} '${yStr.slice(2)}`,
        fullLabel: `${MONTH_NAMES_ID[mIdx]} ${yStr}`,
        debet: stat.debet,
        kredit: stat.kredit,
        saldo: stat.debet - stat.kredit,
        count: stat.count,
      };
    });
  }, [
    userScopedItems,
    searchTerm,
    pekerjaanFilter,
    typeFilter,
    monthlyChartScope,
    chartYear,
  ]);

  // Per-report chart entries across all user reports (Laporan 1, Laporan 2, ...)
  const reportChartEntries = useMemo<ChartBarEntry[]>(() => {
    const defaultRepId = reports[0]?.id || 'rep-default';
    const userItems = items.filter((item) => isOperationalItemVisibleToUser(item, currentUser));

    return reports.map((rep) => {
      const repItems = userItems.filter((item) => {
        const itemRepId =
          !item.reportId || item.reportId === 'rep-default' || item.reportId.startsWith('rep-default-')
            ? defaultRepId
            : item.reportId;
        return itemRepId === rep.id;
      });
      const debet = repItems
        .filter((i) => i.type === 'Debet')
        .reduce((acc, i) => acc + (Number(i.amount) || 0), 0);
      const kredit = repItems
        .filter((i) => i.type === 'Kredit')
        .reduce((acc, i) => acc + (Number(i.amount) || 0), 0);
      return {
        key: rep.id,
        label: rep.title,
        fullLabel: rep.title,
        debet,
        kredit,
        saldo: debet - kredit,
        count: repItems.length,
      };
    });
  }, [reports, items, currentUser]);

  // Per-pekerjaan chart entries inside active filtered view
  const pekerjaanChartEntries = useMemo<ChartBarEntry[]>(() => {
    const map = new Map<string, { debet: number; kredit: number; count: number }>();
    sortedAndFiltered.forEach((item) => {
      const key = (item.pekerjaan || 'Umum').trim();
      const prev = map.get(key) || { debet: 0, kredit: 0, count: 0 };
      const amt = Number(item.amount) || 0;
      if (item.type === 'Debet') prev.debet += amt;
      else prev.kredit += amt;
      prev.count += 1;
      map.set(key, prev);
    });
    return Array.from(map.entries())
      .map(([key, stat]) => ({
        key,
        label: key,
        fullLabel: key,
        debet: stat.debet,
        kredit: stat.kredit,
        saldo: stat.debet - stat.kredit,
        count: stat.count,
      }))
      .sort((a, b) => Math.max(b.debet, b.kredit) - Math.max(a.debet, a.kredit));
  }, [sortedAndFiltered]);

  const activeChartEntries = useMemo(() => {
    if (chartMode === 'reports') return reportChartEntries;
    if (chartMode === 'pekerjaan') return pekerjaanChartEntries;
    return monthlyChartEntries;
  }, [chartMode, reportChartEntries, pekerjaanChartEntries, monthlyChartEntries]);

  const chartMaxVal = useMemo(() => {
    const rawMax = activeChartEntries.reduce(
      (max, entry) => Math.max(max, entry.debet, entry.kredit),
      0
    );
    return rawMax > 0 ? rawMax * 1.12 : 1_000_000;
  }, [activeChartEntries]);

  const activeMonthFilterKey = useMemo(() => {
    if (
      datePreset === 'CUSTOM' &&
      dateFrom.length === 10 &&
      dateTo.length === 10 &&
      dateFrom.slice(0, 7) === dateTo.slice(0, 7) &&
      dateFrom.endsWith('-01')
    ) {
      return dateFrom.slice(0, 7);
    }
    return null;
  }, [datePreset, dateFrom, dateTo]);

  const handleChartEntryClick = (entry: ChartBarEntry) => {
    if (chartMode === 'monthly') {
      const [yStr, mStr] = entry.key.split('-');
      const yNum = Number(yStr);
      const mNum = Number(mStr);
      if (Number.isNaN(yNum) || Number.isNaN(mNum)) return;
      const lastDay = new Date(yNum, mNum, 0).getDate();
      const startIso = `${entry.key}-01`;
      const endIso = `${entry.key}-${String(lastDay).padStart(2, '0')}`;
      if (datePreset === 'CUSTOM' && dateFrom === startIso && dateTo === endIso) {
        setDatePreset('ALL');
        setDateFrom('');
        setDateTo('');
      } else {
        setDatePreset('CUSTOM');
        setDateFrom(startIso);
        setDateTo(endIso);
      }
    } else if (chartMode === 'reports') {
      setActiveReportId(entry.key);
      setReportTitle(entry.label.toUpperCase());
      setSelectedIds([]);
    } else if (chartMode === 'pekerjaan') {
      setPekerjaanFilter((prev) => (prev === entry.key ? 'ALL' : entry.key));
    }
  };

  const inspectedChartEntry = useMemo(() => {
    if (hoveredChartKey) {
      const match = activeChartEntries.find((e) => e.key === hoveredChartKey);
      if (match) return match;
    }
    if (chartMode === 'monthly' && activeMonthFilterKey) {
      const match = activeChartEntries.find((e) => e.key === activeMonthFilterKey);
      if (match) return match;
    }
    if (chartMode === 'reports') {
      const match = activeChartEntries.find((e) => e.key === activeReportId);
      if (match) return match;
    }
    if (chartMode === 'pekerjaan' && pekerjaanFilter !== 'ALL') {
      const match = activeChartEntries.find((e) => e.key === pekerjaanFilter);
      if (match) return match;
    }
    const populated = activeChartEntries.filter((e) => e.count > 0);
    return populated[populated.length - 1] || activeChartEntries[0] || null;
  }, [
    hoveredChartKey,
    activeChartEntries,
    chartMode,
    activeMonthFilterKey,
    activeReportId,
    pekerjaanFilter,
  ]);

  // Items displayed inside Live Paper (respects checked dates/items when toggled)
  const paperItems = useMemo(() => {
    const source =
      paperSelectedOnly && selectedVisibleItems.length > 0 ? selectedVisibleItems : sortedAndFiltered;
    return [...source].sort((a, b) => a.date.localeCompare(b.date));
  }, [paperSelectedOnly, selectedVisibleItems, sortedAndFiltered]);

  const paperDateGroups = useMemo(() => {
    const map = new Map<
      string,
      { date: string; items: OperationalPmItem[]; debet: number; kredit: number; saldo: number }
    >();
    paperItems.forEach((item) => {
      const key = item.date || 'Tanpa Tanggal';
      const g = map.get(key) || { date: key, items: [], debet: 0, kredit: 0, saldo: 0 };
      g.items.push(item);
      const amt = Number(item.amount) || 0;
      if (item.type === 'Debet') g.debet += amt;
      else g.kredit += amt;
      g.saldo = g.debet - g.kredit;
      map.set(key, g);
    });
    return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [paperItems]);

  const paperTotals = useMemo(() => {
    const debet = paperItems
      .filter((i) => i.type === 'Debet')
      .reduce((acc, i) => acc + (Number(i.amount) || 0), 0);
    const kredit = paperItems
      .filter((i) => i.type === 'Kredit')
      .reduce((acc, i) => acc + (Number(i.amount) || 0), 0);
    return { debet, kredit, saldo: debet - kredit };
  }, [paperItems]);

  const syncCalendarToIso = (iso: string) => {
    const parts = iso.split('-').map(Number);
    if (parts.length === 3 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
      setCalMonth({ year: parts[0], month: parts[1] - 1 });
    }
  };

  const openAddModal = (
    defaultType: 'Debet' | 'Kredit' = 'Kredit',
    overridePekerjaan?: string,
    overrideDate?: string
  ) => {
    const targetIso = overrideDate || getTodayIso();
    setEditingItem(null);
    setDate(targetIso);
    syncCalendarToIso(targetIso);
    setIsCalendarOpen(false);
    setTxType(defaultType);
    setDescription('');
    setAmount(defaultType === 'Debet' ? '3000000' : '50000');
    const initialPekerjaan =
      overridePekerjaan || (pekerjaanFilter !== 'ALL' ? pekerjaanFilter : 'Operasional');
    setPekerjaan(initialPekerjaan);
    setKeterangan(defaultType === 'Debet' ? 'Bukti tf' : 'NOTA');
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
    if (!description.trim() || !pekerjaan.trim() || Number.isNaN(numericAmount) || numericAmount < 0) {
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

  const toggleDateSelection = (dateItems: OperationalPmItem[]) => {
    const ids = dateItems.map((i) => i.id);
    if (ids.length === 0) return;
    const allChecked = ids.every((id) => selectedIds.includes(id));
    if (allChecked) {
      const idSet = new Set(ids);
      setSelectedIds((prev) => prev.filter((id) => !idSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...ids])));
    }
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

  const toggleCollapseDate = (dateKey: string) => {
    setCollapsedDates((prev) => ({ ...prev, [dateKey]: !prev[dateKey] }));
  };

  const allDatesCollapsed =
    visibleDateGroups.length > 0 && visibleDateGroups.every((g) => Boolean(collapsedDates[g.date]));

  const toggleExpandCollapseAllDates = () => {
    if (allDatesCollapsed) {
      setCollapsedDates({});
    } else {
      const next: Record<string, boolean> = {};
      visibleDateGroups.forEach((g) => {
        next[g.date] = true;
      });
      setCollapsedDates(next);
    }
  };

  const handleResetFilters = () => {
    setSearchTerm('');
    setPekerjaanFilter('ALL');
    setTypeFilter('ALL');
    setDatePreset('ALL');
    setDateFrom('');
    setDateTo('');
  };

  const handleDownloadPdf = async (overrideDate?: string) => {
    setIsExportingPdf(true);
    try {
      let rawExportItems: OperationalPmItem[];
      if (overrideDate) {
        rawExportItems = sortedAndFiltered.filter((i) => i.date === overrideDate);
      } else if (selectedVisibleItems.length > 0) {
        rawExportItems = selectedVisibleItems;
      } else {
        rawExportItems = sortedAndFiltered;
      }

      if (rawExportItems.length === 0) {
        notify('Tidak ada data transaksi untuk diunduh ke PDF.');
        setIsExportingPdf(false);
        return;
      }

      // Chronological ascending order for clean printed operational report
      const exportItems = [...rawExportItems].sort((a, b) => a.date.localeCompare(b.date));

      const exportDebet = exportItems
        .filter((i) => i.type === 'Debet')
        .reduce((acc, i) => acc + (Number(i.amount) || 0), 0);
      const exportKredit = exportItems
        .filter((i) => i.type === 'Kredit')
        .reduce((acc, i) => acc + (Number(i.amount) || 0), 0);
      const exportSaldo = exportDebet - exportKredit;

      // Group chronologically by date for PDF layout
      const pdfDateMap = new Map<
        string,
        { date: string; items: OperationalPmItem[]; debet: number; kredit: number; saldo: number }
      >();
      exportItems.forEach((item) => {
        const key = item.date || 'Tanpa Tanggal';
        const g = pdfDateMap.get(key) || { date: key, items: [], debet: 0, kredit: 0, saldo: 0 };
        g.items.push(item);
        const amt = Number(item.amount) || 0;
        if (item.type === 'Debet') g.debet += amt;
        else g.kredit += amt;
        g.saldo = g.debet - g.kredit;
        pdfDateMap.set(key, g);
      });
      const pdfDateGroups = Array.from(pdfDateMap.values()).sort((a, b) =>
        a.date.localeCompare(b.date)
      );

      const baseTitle = (reportTitle.trim() || 'LAPORAN OPERASIONAL').toUpperCase();
      const scopeSuffix = overrideDate
        ? ` — ${formatDateId(overrideDate)}`
        : pekerjaanFilter !== 'ALL'
        ? ` — ${pekerjaanFilter.toUpperCase()}`
        : '';
      const effectiveTitle = `${baseTitle}${scopeSuffix}`;

      const dateRangeLabel =
        pdfDateGroups.length === 1
          ? formatDateLongId(pdfDateGroups[0].date)
          : `${formatDateId(pdfDateGroups[0].date)} s/d ${formatDateId(
              pdfDateGroups[pdfDateGroups.length - 1].date
            )} (${pdfDateGroups.length} Tanggal)`;

      const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4',
      });

      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 10;

      // Minimalist Slate Header Banner
      doc.setFillColor(30, 41, 59); // slate-800
      doc.rect(margin, 10, pageWidth - margin * 2, 15, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12.5);
      doc.text(effectiveTitle, margin + 4, 16.5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(203, 213, 225);
      doc.text(
        `PT SAPTA MANUNGGAL KARYA  |  Periode: ${dateRangeLabel}  |  Akun: ${currentUser?.name || '-'}`,
        margin + 4,
        22
      );
      doc.text(
        `Dicetak: ${new Date().toLocaleDateString('id-ID', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })}`,
        pageWidth - margin - 4,
        22,
        { align: 'right' }
      );

      // Minimalist Neutral Summary Bar (3 columns)
      const colW = (pageWidth - margin * 2) / 3;
      const summaryCards = [
        { label: 'TOTAL DEBET', value: formatRupiah(exportDebet), textRgb: [3, 105, 161] as [number, number, number] },
        { label: 'TOTAL KREDIT', value: formatRupiah(exportKredit), textRgb: [190, 18, 60] as [number, number, number] },
        {
          label: 'SALDO AKHIR',
          value: formatRupiah(exportSaldo),
          textRgb: (exportSaldo >= 0 ? [4, 120, 87] : [190, 18, 60]) as [number, number, number],
        },
      ];

      let curY = 27.5;
      summaryCards.forEach((card, idx) => {
        const x = margin + idx * colW;
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(203, 213, 225);
        doc.rect(x, curY, colW, 11, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7);
        doc.setTextColor(100, 116, 139);
        doc.text(card.label, x + 3, curY + 4.2);
        doc.setFontSize(9.5);
        doc.setTextColor(...card.textRgb);
        doc.text(card.value, x + 3, curY + 9);
      });
      curY += 14;

      // Daily Recap Table if multiple dates selected
      if (pdfDateGroups.length > 1) {
        const recapBody = pdfDateGroups.map((g, idx) => [
          String(idx + 1),
          formatDateId(g.date),
          formatDateLongId(g.date).split(',')[0] || '-',
          `${g.items.length} Transaksi`,
          formatRupiah(g.debet),
          formatRupiah(g.kredit),
          formatRupiah(g.saldo),
        ]);

        autoTable(doc, {
          startY: curY,
          margin: { left: margin, right: margin },
          head: [['NO', 'TANGGAL', 'HARI', 'JUMLAH', 'DEBET HARIAN', 'KREDIT HARIAN', 'SALDO HARIAN']],
          body: recapBody,
          theme: 'grid',
          styles: {
            fontSize: 7.5,
            cellPadding: 2,
            textColor: [30, 41, 59],
            lineColor: [203, 213, 225],
            lineWidth: 0.2,
          },
          headStyles: {
            fillColor: [51, 65, 85],
            textColor: [255, 255, 255],
            fontStyle: 'bold',
            halign: 'center',
            fontSize: 7.5,
          },
          columnStyles: {
            0: { halign: 'center', cellWidth: 12 },
            1: { halign: 'center', cellWidth: 28 },
            2: { halign: 'left', cellWidth: 55 },
            3: { halign: 'center', cellWidth: 32 },
            4: { halign: 'right', cellWidth: 50 },
            5: { halign: 'right', cellWidth: 50 },
            6: { halign: 'right', cellWidth: 50 },
          },
          alternateRowStyles: { fillColor: [248, 250, 252] },
        });
      }

      // Per-date detail tables
      pdfDateGroups.forEach((group, gIdx) => {
        const lastY =
          (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? curY;
        let sectionY = gIdx === 0 && pdfDateGroups.length === 1 ? curY : lastY + 6;
        if (sectionY > pageHeight - 36) {
          doc.addPage();
          sectionY = 14;
        }

        doc.setFillColor(241, 245, 249);
        doc.setDrawColor(203, 213, 225);
        doc.rect(margin, sectionY, pageWidth - margin * 2, 7.5, 'FD');
        doc.setTextColor(15, 23, 42);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.text(`${formatDateLongId(group.date)} (${formatDateId(group.date)})`, margin + 3, sectionY + 5);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(71, 85, 105);
        doc.text(
          `${group.items.length} Baris  |  Debet: ${formatRupiah(group.debet)}  |  Kredit: ${formatRupiah(
            group.kredit
          )}  |  Saldo: ${formatRupiah(group.saldo)}`,
          pageWidth - margin - 3,
          sectionY + 5,
          { align: 'right' }
        );

        const groupBody = group.items.map((item, idx) => [
          String(idx + 1),
          item.description,
          item.pekerjaan,
          item.keterangan || '-',
          item.type === 'Debet' ? formatRupiah(item.amount) : '-',
          item.type === 'Kredit' ? formatRupiah(item.amount) : '-',
          item.photoUrls && item.photoUrls.length > 0 ? `${item.photoUrls.length} Foto` : '-',
        ]);

        autoTable(doc, {
          startY: sectionY + 8,
          margin: { left: margin, right: margin },
          head: [['NO', 'URAIAN TRANSAKSI', 'PEKERJAAN', 'KETERANGAN', 'DEBET', 'KREDIT', 'FOTO']],
          body: groupBody,
          theme: 'grid',
          styles: {
            fontSize: 7.5,
            cellPadding: 2,
            textColor: [30, 41, 59],
            lineColor: [203, 213, 225],
            lineWidth: 0.2,
            valign: 'middle',
          },
          headStyles: {
            fillColor: [30, 41, 59],
            textColor: [255, 255, 255],
            fontStyle: 'bold',
            halign: 'center',
            fontSize: 7.5,
          },
          columnStyles: {
            0: { halign: 'center', cellWidth: 11 },
            1: { halign: 'left', cellWidth: 96 },
            2: { halign: 'left', cellWidth: 42 },
            3: { halign: 'left', cellWidth: 54 },
            4: { halign: 'right', cellWidth: 29 },
            5: { halign: 'right', cellWidth: 29 },
            6: { halign: 'center', cellWidth: 16 },
          },
          alternateRowStyles: { fillColor: [248, 250, 252] },
        });
      });

      // Photo Attachments Page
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
              });
            }
          }
        }

        if (resolvedGallery.length > 0) {
          doc.addPage();
          doc.setFillColor(30, 41, 59);
          doc.rect(margin, 10, pageWidth - margin * 2, 10, 'F');
          doc.setTextColor(255, 255, 255);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(10.5);
          doc.text(`LAMPIRAN FOTO BUKTI — ${effectiveTitle}`, pageWidth / 2, 16.5, {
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
            doc.text(
              `No. ${photo.no} (${photo.date}) · ${photo.pekerjaan} · ${photo.type}: ${photo.amount}`,
              gx + 3,
              gy + 5.5
            );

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

      const safeFileName = (overrideDate ? `${reportTitle}_${overrideDate}` : reportTitle)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '');
      const finalFileName = `${safeFileName || 'laporan_operasional'}_${getTodayIso()}.pdf`;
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
        notify(
          overrideDate
            ? `PDF tanggal ${formatDateId(overrideDate)} berhasil diunduh.`
            : selectedVisibleItems.length > 0
            ? `PDF ${selectedStats.dateCount} tanggal terpilih (${selectedStats.itemCount} transaksi) berhasil diunduh.`
            : 'PDF Laporan Operasional berhasil diunduh.'
        );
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

  const hasActiveFilters =
    searchTerm.trim() !== '' ||
    pekerjaanFilter !== 'ALL' ||
    typeFilter !== 'ALL' ||
    datePreset !== 'ALL';

  return (
    <div className="space-y-5">
      {/* Toast Notice */}
      {statusMessage && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-3 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-4 py-2.5 rounded-xl shadow-lg border border-slate-700 dark:border-slate-300 text-xs font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
          <span>{statusMessage}</span>
          {readyPdf && (
            <button
              type="button"
              onClick={() => setShowPdfOptionsModal(true)}
              className="px-2.5 py-1 rounded-lg bg-white/15 dark:bg-slate-900/10 hover:bg-white/25 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Opsi HP
            </button>
          )}
        </div>
      )}

      {/* Minimalist Top Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1.5 flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{titlePrefix || 'Buku Kas Operasional PM'}</span>
              <span aria-hidden="true">·</span>
              <span>
                Akun <strong className="font-semibold text-slate-700 dark:text-slate-200">{currentUser?.name || 'User'}</strong> ({currentUser?.role || '-'})
              </span>
              <span aria-hidden="true">·</span>
              <span>Tersusun kronologis per tanggal</span>
            </div>

            <div className="flex items-center gap-2 max-w-xl">
              <input
                type="text"
                value={reportTitle}
                onChange={(e) => setReportTitle(e.target.value)}
                aria-label="Judul Laporan Operasional"
                className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 bg-transparent border-b border-transparent hover:border-slate-300 dark:hover:border-slate-700 focus:border-slate-900 dark:focus:border-slate-100 py-0.5 tracking-tight focus:outline-none w-full transition-colors"
                placeholder="Judul Laporan (contoh: LAPORAN OPERASIONAL)"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
            {/* Segmented View Toggle */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl text-xs font-medium">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Daftar Tanggal
              </button>
              <button
                type="button"
                onClick={() => setViewMode('live-paper')}
                className={`px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                  viewMode === 'live-paper'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Live Paper</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => openAddModal('Debet')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-medium rounded-xl text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowDownCircle className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              <span>Input Debet</span>
            </button>

            <button
              type="button"
              onClick={() => openAddModal('Kredit')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-medium rounded-xl text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
              <span>Input Keluar</span>
            </button>

            <button
              type="button"
              onClick={() => handleDownloadPdf()}
              disabled={isExportingPdf || sortedAndFiltered.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white disabled:opacity-50 text-white dark:text-slate-900 font-semibold rounded-xl text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {isExportingPdf
                  ? 'Menyusun PDF...'
                  : selectedStats.itemCount > 0
                  ? `Download PDF (${selectedStats.dateCount} Tgl · ${selectedStats.itemCount})`
                  : 'Download Semua PDF'}
              </span>
            </button>
          </div>
        </div>

        {/* Report Switcher Row */}
        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 print:hidden">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            <span className="text-xs text-slate-500 dark:text-slate-400 mr-1 shrink-0">Lembar:</span>
            {reports.map((rep) => {
              const isActive = rep.id === activeReportId;
              const repItemCount = items.filter(
                (i) =>
                  isOperationalItemVisibleToUser(i, currentUser) &&
                  (i.reportId || 'rep-default') === rep.id
              ).length;
              return (
                <div key={rep.id} className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveReportId(rep.id);
                      setReportTitle(rep.title.toUpperCase());
                      setSelectedIds([]);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap ${
                      isActive
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-semibold'
                        : 'bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>{rep.title}</span>
                    <span
                      className={`font-mono tabular-nums text-[11px] ${
                        isActive ? 'text-slate-300 dark:text-slate-600' : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {repItemCount}
                    </span>
                  </button>
                  {reports.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteReport(rep)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg transition-colors cursor-pointer"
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
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100/80 dark:bg-slate-800/70 hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Buat Laporan Baru</span>
          </button>
        </div>
      </div>

      {viewMode === 'live-paper' ? (
        /* Minimalist Live Paper View (Chronological by Date) */
        <div className="bg-white text-slate-900 rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6">
          <div className="border-b border-slate-200 pb-5 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 tracking-wider uppercase mb-1">
                PT Sapta Manunggal Karya
              </p>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                {reportTitle || 'LAPORAN OPERASIONAL'}
                {pekerjaanFilter !== 'ALL' ? ` — ${pekerjaanFilter}` : ''}
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                Akun: <strong className="text-slate-700">{currentUser?.name || '-'}</strong> ·{' '}
                {paperDateGroups.length} Tanggal · {paperItems.length} Transaksi · Dicetak{' '}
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
                disabled={isExportingPdf || paperItems.length === 0}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isExportingPdf ? 'Menyusun PDF...' : 'Download PDF'}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-xl cursor-pointer whitespace-nowrap"
              >
                Kembali ke Daftar
              </button>
            </div>
          </div>

          {/* Paper Toolbar */}
          <div className="bg-slate-50 px-4 py-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 print:hidden">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              {selectedVisibleItems.length > 0 && (
                <label className="inline-flex items-center gap-2 text-slate-700 font-medium cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={paperSelectedOnly}
                    onChange={(e) => setPaperSelectedOnly(e.target.checked)}
                    className="w-3.5 h-3.5 accent-slate-900 rounded"
                  />
                  <span>Hanya tanggal tercentang ({selectedStats.dateCount} Tgl · {selectedStats.itemCount} Baris)</span>
                </label>
              )}
              <label className="inline-flex items-center gap-2 text-slate-700 font-medium cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showPaperPhotos}
                  onChange={(e) => setShowPaperPhotos(e.target.checked)}
                  className="w-3.5 h-3.5 accent-slate-900 rounded"
                />
                <span>Tampilkan Lampiran Foto</span>
              </label>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-600">
              {paperItems.length} transaksi siap cetak
            </span>
          </div>

          {/* Summary Strip on Paper */}
          <div className="grid grid-cols-1 sm:grid-cols-3 border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 bg-slate-50/70">
            <div className="px-4 py-3">
              <div className="text-[11px] font-medium text-slate-500">Total Debet</div>
              <div className="text-base font-bold font-mono tabular-nums text-sky-700 mt-0.5">
                {formatRupiah(paperTotals.debet)}
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[11px] font-medium text-slate-500">Total Kredit</div>
              <div className="text-base font-bold font-mono tabular-nums text-rose-600 mt-0.5">
                {formatRupiah(paperTotals.kredit)}
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[11px] font-medium text-slate-500">Saldo Akhir</div>
              <div
                className={`text-base font-bold font-mono tabular-nums mt-0.5 ${
                  paperTotals.saldo >= 0 ? 'text-emerald-700' : 'text-rose-600'
                }`}
              >
                {formatRupiah(paperTotals.saldo)}
              </div>
            </div>
          </div>

          {/* Chronological Date Groups on Paper */}
          {paperDateGroups.length === 0 ? (
            <div className="text-center py-12 text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
              Belum ada transaksi untuk ditampilkan pada Live Paper.
            </div>
          ) : (
            <div className="space-y-5">
              {paperDateGroups.map((group) => (
                <div
                  key={group.date}
                  className="border border-slate-200 rounded-xl overflow-hidden break-inside-avoid"
                >
                  <div className="bg-slate-100/80 px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-slate-900">
                      {formatDateLongId(group.date)}{' '}
                      <span className="font-mono font-normal text-slate-500 ml-1">
                        ({formatDateId(group.date)})
                      </span>
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-600 flex items-center gap-3">
                      <span>Debet: {formatRupiah(group.debet)}</span>
                      <span>·</span>
                      <span>Kredit: {formatRupiah(group.kredit)}</span>
                      <span>·</span>
                      <strong className={group.saldo >= 0 ? 'text-emerald-700' : 'text-rose-600'}>
                        Saldo: {formatRupiah(group.saldo)}
                      </strong>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse text-slate-800">
                      <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 text-[11px]">
                        <tr>
                          <th className="py-2 px-3 text-center w-12 font-semibold">No</th>
                          <th className="py-2 px-3 font-semibold min-w-[200px]">Uraian</th>
                          <th className="py-2 px-3 font-semibold min-w-[130px]">Pekerjaan</th>
                          <th className="py-2 px-3 font-semibold min-w-[140px]">Keterangan</th>
                          <th className="py-2 px-3 text-right font-semibold w-28">Debet</th>
                          <th className="py-2 px-3 text-right font-semibold w-28">Kredit</th>
                          <th className="py-2 px-3 text-center font-semibold w-20">Foto</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {group.items.map((item, idx) => {
                          const photos = item.photoUrls || [];
                          return (
                            <tr key={item.id} className="hover:bg-slate-50/70">
                              <td className="py-2 px-3 text-center font-mono tabular-nums text-slate-400">
                                {idx + 1}
                              </td>
                              <td className="py-2 px-3 font-medium text-slate-900">{item.description}</td>
                              <td className="py-2 px-3 text-slate-600">{item.pekerjaan}</td>
                              <td className="py-2 px-3 text-slate-500">{item.keterangan || '-'}</td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-sky-700 whitespace-nowrap">
                                {item.type === 'Debet' ? formatRupiah(item.amount) : '-'}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-rose-600 whitespace-nowrap">
                                {item.type === 'Kredit' ? formatRupiah(item.amount) : '-'}
                              </td>
                              <td className="py-2 px-3 text-center">
                                {photos.length > 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => setPreviewGallery({ item, activeIdx: 0 })}
                                    className="inline-flex items-center gap-1 text-slate-700 hover:text-slate-950 font-medium text-[11px] cursor-pointer underline underline-offset-2"
                                  >
                                    <Eye className="w-3 h-3 print:hidden" />
                                    <span>{photos.length} Foto</span>
                                  </button>
                                ) : (
                                  <span className="text-slate-300">-</span>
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
          )}

          {/* Photo Attachments Block on Live Paper */}
          {showPaperPhotos && paperItems.some((item) => (item.photoUrls?.length || 0) > 0) && (
            <div className="space-y-3 pt-2">
              <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider border-b border-slate-200 pb-2">
                Lampiran Foto Bukti ({reportTitle || 'LAPORAN OPERASIONAL'})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {paperItems
                  .map((item, idx) => ({ item, no: idx + 1 }))
                  .filter(({ item }) => (item.photoUrls?.length || 0) > 0)
                  .flatMap(({ item, no }) =>
                    (item.photoUrls || []).map((url, pIdx) => (
                      <div
                        key={`${item.id}-${pIdx}`}
                        className="border border-slate-200 bg-slate-50/70 rounded-xl p-3 space-y-2 break-inside-avoid"
                      >
                        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-800">
                          <span>
                            No. {no} · {formatDateId(item.date)} · {item.pekerjaan}
                          </span>
                          <span className="font-mono tabular-nums text-slate-600">
                            {formatRupiah(item.amount)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 line-clamp-2">
                          {item.description} · {item.keterangan || '-'}
                        </p>
                        <button
                          type="button"
                          onClick={() => setPreviewGallery({ item, activeIdx: pIdx })}
                          className="w-full min-h-[12rem] bg-white border border-slate-200 rounded-lg p-2 overflow-hidden flex items-center justify-center cursor-pointer"
                        >
                          <img
                            src={url}
                            alt={`Lampiran No. ${no} Foto ${pIdx + 1}`}
                            className="max-w-full max-h-[24rem] w-auto h-auto object-contain rounded"
                          />
                        </button>
                      </div>
                    ))
                  )}
              </div>
            </div>
          )}

          {/* Signature Block */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-8 border-t border-slate-200 text-center text-xs">
            <div className="space-y-14">
              <p className="font-medium text-slate-500">Disusun Oleh,</p>
              <div className="border-b border-slate-300 w-3/4 mx-auto" />
              <p className="font-semibold text-slate-900">{currentUser?.name || 'Admin / Pelaksana'}</p>
            </div>
            <div className="space-y-14">
              <p className="font-medium text-slate-500">Diperiksa Oleh,</p>
              <div className="border-b border-slate-300 w-3/4 mx-auto" />
              <p className="font-semibold text-slate-900">Project Manager</p>
            </div>
            <div className="space-y-14">
              <p className="font-medium text-slate-500">Disetujui Oleh,</p>
              <div className="border-b border-slate-300 w-3/4 mx-auto" />
              <p className="font-semibold text-slate-900">Pimpinan PT Sapta Manunggal Karya</p>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Minimalist Unified 4-Metric Ledger Bar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800">
            <div className="p-4 sm:p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total Debet
              </div>
              <div className="text-xl font-bold font-mono tabular-nums text-sky-700 dark:text-sky-400 mt-1">
                {formatRupiah(totals.debet)}
              </div>
              <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                {sortedAndFiltered.filter((i) => i.type === 'Debet').length} transaksi masuk
              </div>
            </div>

            <div className="p-4 sm:p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total Kredit
              </div>
              <div className="text-xl font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400 mt-1">
                {formatRupiah(totals.kredit)}
              </div>
              <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                {sortedAndFiltered.filter((i) => i.type === 'Kredit').length} transaksi keluar
              </div>
            </div>

            <div className="p-4 sm:p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Saldo Bersih
              </div>
              <div
                className={`text-xl font-bold font-mono tabular-nums mt-1 ${
                  totals.saldo >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatRupiah(totals.saldo)}
              </div>
              <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                {visibleDateGroups.length} tanggal tercatat
              </div>
            </div>

            <div className="p-4 sm:p-5 bg-slate-50/70 dark:bg-slate-800/30 rounded-b-2xl lg:rounded-b-none lg:rounded-r-2xl">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Terpilih untuk PDF
              </div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                {selectedStats.itemCount > 0
                  ? `${selectedStats.dateCount} Tgl · ${selectedStats.itemCount} Baris`
                  : 'Semua Tanggal'}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {selectedStats.itemCount > 0
                  ? `Saldo terpilih: ${formatRupiah(selectedStats.saldo)}`
                  : 'Centang tanggal di bawah untuk pilih'}
              </div>
            </div>
          </div>

          {/* Interactive Minimalist Operational Chart (Per Bulan / Per Laporan / Per Pekerjaan) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden print:hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                  <h2 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Grafik Operasional
                  </h2>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-sky-600/85 dark:bg-sky-500/85 inline-block" />
                    <span>Debet</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-rose-500/80 dark:bg-rose-400/80 inline-block" />
                    <span>Kredit</span>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {/* Chart Dimension Switcher */}
                <div className="flex items-center bg-slate-100 dark:bg-slate-800/80 p-0.5 rounded-xl text-[11px] font-medium">
                  {(
                    [
                      { id: 'monthly', label: 'Per Bulan' },
                      { id: 'reports', label: `Per Laporan (${reports.length})` },
                      { id: 'pekerjaan', label: 'Per Pekerjaan' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setChartMode(tab.id);
                        setHoveredChartKey(null);
                      }}
                      className={`px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                        chartMode === tab.id
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs font-semibold'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Monthly Scope & Year Controls */}
                {chartMode === 'monthly' && (
                  <>
                    <div className="flex items-center bg-slate-100 dark:bg-slate-800/80 p-0.5 rounded-xl text-[11px] font-medium">
                      <button
                        type="button"
                        onClick={() => setMonthlyChartScope('year')}
                        className={`px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                          monthlyChartScope === 'year'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs font-semibold'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        12 Bulan
                      </button>
                      <button
                        type="button"
                        onClick={() => setMonthlyChartScope('filled')}
                        className={`px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                          monthlyChartScope === 'filled'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs font-semibold'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        Bulan Terisi
                      </button>
                    </div>

                    {monthlyChartScope === 'year' && (
                      <select
                        value={chartYear}
                        onChange={(e) => setChartYear(Number(e.target.value))}
                        aria-label="Pilih Tahun Grafik"
                        className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 rounded-xl px-2.5 py-1.5 text-[11px] font-mono font-medium focus:outline-none"
                      >
                        {availableChartYears.map((yr) => (
                          <option key={yr} value={yr}>
                            {yr}
                          </option>
                        ))}
                      </select>
                    )}
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setIsChartExpanded((prev) => !prev)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                  title={isChartExpanded ? 'Sembunyikan grafik' : 'Tampilkan grafik'}
                  aria-label={isChartExpanded ? 'Sembunyikan grafik' : 'Tampilkan grafik'}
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
              <div className="p-4 sm:p-5 space-y-3">
                {/* Interactive Hover / Active Readout Bar */}
                {inspectedChartEntry && (
                  <div className="bg-slate-50/80 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {inspectedChartEntry.fullLabel}
                      </span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                        ·
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {inspectedChartEntry.count} transaksi
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums">
                      <span className="text-sky-700 dark:text-sky-400">
                        Debet: {formatRupiah(inspectedChartEntry.debet)}
                      </span>
                      <span className="text-rose-600 dark:text-rose-400">
                        Kredit: {formatRupiah(inspectedChartEntry.kredit)}
                      </span>
                      <span
                        className={`font-semibold ${
                          inspectedChartEntry.saldo >= 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        Saldo: {formatRupiah(inspectedChartEntry.saldo)}
                      </span>
                    </div>
                  </div>
                )}

                {activeChartEntries.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                    Belum ada transaksi untuk ditampilkan pada grafik ini.
                  </div>
                ) : (
                  <div className="overflow-x-auto pb-1">
                    <div
                      className="flex gap-3 items-stretch min-w-[560px]"
                      style={{
                        minWidth:
                          activeChartEntries.length > 10
                            ? `${Math.max(560, activeChartEntries.length * 58)}px`
                            : undefined,
                      }}
                    >
                      {/* Y-Axis Labels */}
                      <div className="flex flex-col justify-between text-right pr-2 pb-11 pt-2 text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0 w-16 select-none">
                        <span>{formatCompactRupiah(chartMaxVal)}</span>
                        <span>{formatCompactRupiah((chartMaxVal * 2) / 3)}</span>
                        <span>{formatCompactRupiah(chartMaxVal / 3)}</span>
                        <span>Rp 0</span>
                      </div>

                      {/* Plot Columns */}
                      <div className="flex-1 relative">
                        {/* Subtle Horizontal Gridlines */}
                        <div className="absolute inset-x-0 top-2 bottom-11 pointer-events-none flex flex-col justify-between">
                          <div className="border-t border-dashed border-slate-200/80 dark:border-slate-800" />
                          <div className="border-t border-dashed border-slate-200/80 dark:border-slate-800" />
                          <div className="border-t border-dashed border-slate-200/80 dark:border-slate-800" />
                          <div className="border-t border-slate-200 dark:border-slate-700" />
                        </div>

                        <div
                          className="relative z-10 grid gap-1.5 items-end"
                          style={{
                            gridTemplateColumns: `repeat(${activeChartEntries.length}, minmax(0, 1fr))`,
                          }}
                        >
                          {activeChartEntries.map((entry) => {
                            const debetPct =
                              entry.debet > 0
                                ? Math.max(4, Math.min(100, (entry.debet / chartMaxVal) * 100))
                                : 0;
                            const kreditPct =
                              entry.kredit > 0
                                ? Math.max(4, Math.min(100, (entry.kredit / chartMaxVal) * 100))
                                : 0;
                            const isSelected =
                              (chartMode === 'monthly' && activeMonthFilterKey === entry.key) ||
                              (chartMode === 'reports' && activeReportId === entry.key) ||
                              (chartMode === 'pekerjaan' && pekerjaanFilter === entry.key);
                            const isHovered = hoveredChartKey === entry.key;

                            return (
                              <button
                                key={entry.key}
                                type="button"
                                onMouseEnter={() => setHoveredChartKey(entry.key)}
                                onMouseLeave={() => setHoveredChartKey(null)}
                                onFocus={() => setHoveredChartKey(entry.key)}
                                onClick={() => handleChartEntryClick(entry)}
                                title={`${entry.fullLabel} — Debet: ${formatRupiah(
                                  entry.debet
                                )} · Kredit: ${formatRupiah(entry.kredit)} · Saldo: ${formatRupiah(
                                  entry.saldo
                                )}`}
                                className={`group flex flex-col items-center rounded-xl px-1 pt-2 pb-1.5 transition-colors cursor-pointer ${
                                  isSelected
                                    ? 'bg-slate-100/90 dark:bg-slate-800/80 ring-1 ring-slate-300 dark:ring-slate-600'
                                    : isHovered
                                    ? 'bg-slate-50 dark:bg-slate-800/40'
                                    : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/30'
                                }`}
                              >
                                {/* Bar Area (Fixed 144px plot height) */}
                                <div className="w-full h-36 flex items-end justify-center gap-1 px-1">
                                  <div className="w-3 sm:w-3.5 h-full flex items-end">
                                    <div
                                      className={`w-full rounded-t-sm transition-all duration-200 ${
                                        entry.debet > 0
                                          ? 'bg-sky-600/85 dark:bg-sky-500/85 group-hover:bg-sky-600 dark:group-hover:bg-sky-400'
                                          : 'bg-slate-200/40 dark:bg-slate-800/40 h-[2px]'
                                      }`}
                                      style={entry.debet > 0 ? { height: `${debetPct}%` } : undefined}
                                    />
                                  </div>
                                  <div className="w-3 sm:w-3.5 h-full flex items-end">
                                    <div
                                      className={`w-full rounded-t-sm transition-all duration-200 ${
                                        entry.kredit > 0
                                          ? 'bg-rose-500/80 dark:bg-rose-400/80 group-hover:bg-rose-500 dark:group-hover:bg-rose-400'
                                          : 'bg-slate-200/40 dark:bg-slate-800/40 h-[2px]'
                                      }`}
                                      style={entry.kredit > 0 ? { height: `${kreditPct}%` } : undefined}
                                    />
                                  </div>
                                </div>

                                {/* X-Axis Label + Compact Net Indicator */}
                                <div className="mt-1.5 w-full text-center space-y-0.5">
                                  <div
                                    className={`h-4 leading-4 text-[11px] truncate px-0.5 ${
                                      isSelected || entry.count > 0
                                        ? 'font-semibold text-slate-800 dark:text-slate-100'
                                        : 'font-normal text-slate-400 dark:text-slate-500'
                                    }`}
                                  >
                                    {entry.label}
                                  </div>
                                  <div className="text-[10px] leading-[14px] font-mono tabular-nums truncate h-3.5">
                                    {entry.count > 0 ? (
                                      <span
                                        className={
                                          entry.saldo >= 0
                                            ? 'text-emerald-700 dark:text-emerald-400'
                                            : 'text-rose-600 dark:text-rose-400'
                                        }
                                      >
                                        {formatCompactRupiah(entry.saldo)}
                                      </span>
                                    ) : (
                                      <span className="text-slate-300 dark:text-slate-700">-</span>
                                    )}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 dark:text-slate-500 pt-1">
                  <span>
                    {chartMode === 'monthly'
                      ? 'Klik kolom bulan untuk menyaring daftar transaksi pada bulan tersebut.'
                      : chartMode === 'reports'
                      ? 'Klik kolom laporan untuk berpindah lembar laporan.'
                      : 'Klik kolom pekerjaan untuk menyaring daftar transaksi pekerjaan tersebut.'}
                  </span>
                  {chartMode === 'monthly' && activeMonthFilterKey && (
                    <button
                      type="button"
                      onClick={() => {
                        setDatePreset('ALL');
                        setDateFrom('');
                        setDateTo('');
                      }}
                      className="text-slate-600 dark:text-slate-300 hover:underline font-medium cursor-pointer"
                    >
                      Tampilkan semua bulan
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Interactive Search, Filter & Date Checklist Panel */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
            {/* Row 1: Search & Filters */}
            <div className="flex flex-col lg:flex-row gap-3 justify-between lg:items-center">
              <div className="relative w-full lg:w-72">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Cari uraian, pekerjaan, tanggal..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:border-slate-400 dark:focus:border-slate-600"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Date Preset Segmented Filter */}
                <div className="flex items-center bg-slate-100 dark:bg-slate-800/80 p-0.5 rounded-xl text-[11px] font-medium">
                  {(
                    [
                      { id: 'ALL', label: 'Semua' },
                      { id: 'TODAY', label: 'Hari Ini' },
                      { id: '7D', label: '7 Hari' },
                      { id: 'MONTH', label: 'Bulan Ini' },
                      { id: 'CUSTOM', label: 'Rentang' },
                    ] as const
                  ).map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setDatePreset(preset.id)}
                      className={`px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                        datePreset === preset.id
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs font-semibold'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                {datePreset === 'CUSTOM' && (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="date"
                      value={dateFrom}
                      onChange={(e) => setDateFrom(e.target.value)}
                      aria-label="Tanggal Mulai"
                      className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-700 dark:text-slate-200"
                    />
                    <span className="text-xs text-slate-400">–</span>
                    <input
                      type="date"
                      value={dateTo}
                      onChange={(e) => setDateTo(e.target.value)}
                      aria-label="Tanggal Akhir"
                      className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-700 dark:text-slate-200"
                    />
                  </div>
                )}

                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as 'ALL' | 'Debet' | 'Kredit')}
                  aria-label="Filter Jenis Transaksi"
                  className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none"
                >
                  <option value="ALL">Semua Jenis</option>
                  <option value="Debet">Debet (Masuk)</option>
                  <option value="Kredit">Kredit (Keluar)</option>
                </select>

                <select
                  value={pekerjaanFilter}
                  onChange={(e) => setPekerjaanFilter(e.target.value)}
                  aria-label="Filter Pekerjaan"
                  className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none max-w-[180px]"
                >
                  <option value="ALL">Semua Pekerjaan</option>
                  {pekerjaanOptions.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => {
                    setNewPekerjaanName('');
                    setIsNewPekerjaanOpen(true);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-2 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-medium cursor-pointer whitespace-nowrap"
                  title="Tambah kategori pekerjaan baru"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Pekerjaan</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDateSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-medium cursor-pointer whitespace-nowrap"
                  title="Ubah urutan tanggal"
                >
                  <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                  <span>{dateSortOrder === 'desc' ? 'Terbaru' : 'Terlama'}</span>
                </button>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset</span>
                  </button>
                )}
              </div>
            </div>

            {/* Row 2: Interactive Date Checklist for Download PDF */}
            {visibleDateGroups.length > 0 && (
              <div className="pt-3.5 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      Centang Tanggal untuk Laporan PDF
                    </span>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                    <span className="text-slate-500 dark:text-slate-400">
                      Klik tanggal untuk memilih atau membatalkan seluruh transaksi di tanggal tersebut
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={toggleSelectAllVisible}
                      className="px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {allVisibleSelected ? 'Batal Centang Semua' : 'Centang Semua Tanggal'}
                    </button>

                    {selectedVisibleItems.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedIds([])}
                        className="px-2.5 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer whitespace-nowrap"
                      >
                        Kosongkan ({selectedVisibleItems.length})
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={toggleExpandCollapseAllDates}
                      className="px-2.5 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      {allDatesCollapsed ? 'Buka Semua Tanggal' : 'Ringkas Semua'}
                    </button>

                    {selectedVisibleItems.length > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleDownloadPdf()}
                          disabled={isExportingPdf}
                          className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Download className="w-3 h-3" />
                          <span>
                            Download PDF ({selectedStats.dateCount} Tgl)
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmBulkDelete(true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Hapus ({selectedVisibleItems.length})</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Clickable Date Checklist Buttons */}
                <div className="flex flex-wrap gap-1.5">
                  {visibleDateGroups.map((group) => {
                    const checkedCount = group.items.filter((i) => selectedIds.includes(i.id)).length;
                    const isAll = checkedCount === group.items.length && group.items.length > 0;
                    const isPartial = checkedCount > 0 && checkedCount < group.items.length;

                    return (
                      <button
                        key={group.date}
                        type="button"
                        onClick={() => toggleDateSelection(group.items)}
                        className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer whitespace-nowrap ${
                          isAll
                            ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100 font-semibold'
                            : isPartial
                            ? 'bg-slate-100 text-slate-900 border-slate-400 dark:bg-slate-800 dark:text-slate-100 dark:border-slate-500 font-medium'
                            : 'bg-slate-50/80 dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600'
                        }`}
                      >
                        <span
                          className={`w-3.5 h-3.5 rounded flex items-center justify-center border ${
                            isAll
                              ? 'border-white/40 bg-white/15 dark:border-slate-900/30 dark:bg-slate-900/10'
                              : isPartial
                              ? 'border-slate-500 bg-slate-300/40 dark:border-slate-400'
                              : 'border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          {isPartial ? (
                            <Minus className="w-2.5 h-2.5" />
                          ) : isAll ? (
                            <Check className="w-2.5 h-2.5" />
                          ) : null}
                        </span>
                        <span className="font-mono tabular-nums">{formatDateShortId(group.date)}</span>
                        <span
                          className={`text-[11px] font-mono tabular-nums ${
                            isAll
                              ? 'text-slate-300 dark:text-slate-600'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          ({group.items.length})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Date-Grouped Chronological Ledger Sections */}
          {visibleDateGroups.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-10 text-center space-y-3">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                Belum ada transaksi Operasional untuk kriteria ini.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Tambahkan transaksi baru atau ubah filter pencarian untuk melihat daftar laporan berdasarkan tanggal.
              </p>
              <div className="flex items-center justify-center gap-2 pt-1">
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="px-4 py-2 text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl cursor-pointer"
                  >
                    Reset Filter
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openAddModal('Kredit')}
                  className="px-4 py-2 text-xs font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-xl cursor-pointer"
                >
                  + Input Transaksi Pertama
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {visibleDateGroups.map((group) => {
                const checkedCount = group.items.filter((i) => selectedIds.includes(i.id)).length;
                const isAllChecked = checkedCount === group.items.length && group.items.length > 0;
                const isPartialChecked = checkedCount > 0 && checkedCount < group.items.length;
                const isCollapsed = Boolean(collapsedDates[group.date]);

                return (
                  <div
                    key={group.date}
                    className={`bg-white dark:bg-slate-900 border rounded-2xl overflow-hidden transition-colors ${
                      isAllChecked || isPartialChecked
                        ? 'border-slate-400 dark:border-slate-600'
                        : 'border-slate-200/80 dark:border-slate-800'
                    }`}
                  >
                    {/* Date Section Header */}
                    <div className="px-4 sm:px-5 py-3.5 bg-slate-50/70 dark:bg-slate-800/35 border-b border-slate-100 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="flex items-start sm:items-center gap-3 min-w-0">
                        <div className="pt-0.5 sm:pt-0">
                          <MinimalCheckbox
                            checked={isAllChecked}
                            indeterminate={isPartialChecked}
                            onChange={() => toggleDateSelection(group.items)}
                            label={`Pilih seluruh transaksi tanggal ${formatDateId(group.date)}`}
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleCollapseDate(group.date)}
                          className="flex items-center gap-2 text-left min-w-0 cursor-pointer group"
                        >
                          <span className="text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-colors shrink-0">
                            {isCollapsed ? (
                              <ChevronRight className="w-4 h-4" />
                            ) : (
                              <ChevronDown className="w-4 h-4" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {formatDateLongId(group.date)}
                              </h3>
                              <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500">
                                {formatDateId(group.date)}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 mt-0.5">
                              <span className="font-mono tabular-nums">{group.items.length} transaksi</span>
                              <span aria-hidden="true">·</span>
                              <span className="truncate max-w-xs sm:max-w-md">
                                {group.pekerjaanList.join(', ')}
                              </span>
                              {checkedCount > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-medium text-slate-800 dark:text-slate-200">
                                    {checkedCount} dicentang
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 pl-7 lg:pl-0">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums">
                          {group.debet > 0 && (
                            <span className="text-sky-700 dark:text-sky-400">
                              +{formatRupiah(group.debet)}
                            </span>
                          )}
                          {group.kredit > 0 && (
                            <span className="text-rose-600 dark:text-rose-400">
                              -{formatRupiah(group.kredit)}
                            </span>
                          )}
                          <span
                            className={`font-semibold ${
                              group.saldo >= 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            Saldo {formatRupiah(group.saldo)}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openAddModal('Kredit', undefined, group.date)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap"
                            title={`Tambah transaksi pada ${formatDateId(group.date)}`}
                          >
                            <Plus className="w-3 h-3" />
                            <span>Tambah</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadPdf(group.date)}
                            disabled={isExportingPdf}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap"
                            title={`Download PDF khusus tanggal ${formatDateId(group.date)}`}
                          >
                            <Download className="w-3 h-3" />
                            <span>PDF</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Date Group Table */}
                    {!isCollapsed && (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300 border-collapse">
                          <thead className="bg-slate-50/40 dark:bg-slate-900/50 text-slate-500 dark:text-slate-400 text-[11px] border-b border-slate-100 dark:border-slate-800">
                            <tr>
                              <th className="pl-4 sm:pl-5 pr-2 py-2.5 w-10"></th>
                              <th className="px-2 py-2.5 text-center w-10 font-medium">No</th>
                              <th className="px-3 py-2.5 font-medium min-w-[220px]">Uraian</th>
                              <th className="px-3 py-2.5 font-medium min-w-[140px]">Pekerjaan</th>
                              <th className="px-3 py-2.5 font-medium min-w-[150px]">Keterangan</th>
                              <th className="px-3 py-2.5 text-right font-medium w-28">Debet</th>
                              <th className="px-3 py-2.5 text-right font-medium w-28">Kredit</th>
                              <th className="px-3 py-2.5 text-center font-medium w-24">Foto</th>
                              <th className="pl-3 pr-4 sm:pr-5 py-2.5 text-right font-medium w-24">Aksi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                            {group.items.map((item, idx) => {
                              const photos = item.photoUrls || [];
                              const isChecked = selectedIds.includes(item.id);
                              return (
                                <tr
                                  key={item.id}
                                  className={`transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40 ${
                                    isChecked ? 'bg-slate-50 dark:bg-slate-800/60' : ''
                                  }`}
                                >
                                  <td className="pl-4 sm:pl-5 pr-2 py-2.5">
                                    <MinimalCheckbox
                                      checked={isChecked}
                                      onChange={() => toggleSelectRow(item.id)}
                                      label={`Pilih transaksi ${item.description}`}
                                    />
                                  </td>
                                  <td className="px-2 py-2.5 text-center font-mono tabular-nums text-slate-400 dark:text-slate-500">
                                    {idx + 1}
                                  </td>
                                  <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                                    {item.description}
                                  </td>
                                  <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">
                                    {item.pekerjaan}
                                  </td>
                                  <td className="px-3 py-2.5 text-slate-500 dark:text-slate-400">
                                    {item.keterangan || '-'}
                                  </td>
                                  <td className="px-3 py-2.5 text-right font-mono tabular-nums font-medium text-sky-700 dark:text-sky-400 whitespace-nowrap">
                                    {item.type === 'Debet' ? formatRupiah(item.amount) : '-'}
                                  </td>
                                  <td className="px-3 py-2.5 text-right font-mono tabular-nums font-medium text-rose-600 dark:text-rose-400 whitespace-nowrap">
                                    {item.type === 'Kredit' ? formatRupiah(item.amount) : '-'}
                                  </td>
                                  <td className="px-3 py-2.5 text-center">
                                    {photos.length > 0 ? (
                                      <button
                                        type="button"
                                        onClick={() => setPreviewGallery({ item, activeIdx: 0 })}
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap"
                                      >
                                        <Eye className="w-3 h-3" />
                                        <span>{photos.length}</span>
                                      </button>
                                    ) : (
                                      <span className="text-slate-300 dark:text-slate-700">-</span>
                                    )}
                                  </td>
                                  <td className="pl-3 pr-4 sm:pr-5 py-2.5 text-right whitespace-nowrap">
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => openEditModal(item)}
                                        className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                                        title="Edit Transaksi"
                                      >
                                        <Pencil className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteId(item.id)}
                                        className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
                                        title="Hapus Transaksi"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Modal: Pekerjaan Baru */}
      {isNewPekerjaanOpen && (
        <div className="fixed inset-0 z-[65] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-slate-500" />
                <h3 className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
                  Buat Pekerjaan Baru
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsNewPekerjaanOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateNewPekerjaan} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Nama Pekerjaan / Lokasi *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newPekerjaanName}
                  onChange={(e) => setNewPekerjaanName(e.target.value)}
                  placeholder="Contoh: PLTS Elat, Lisdes Hoko, Gardu Tual..."
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-slate-400"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsNewPekerjaanOpen(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-medium cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 font-semibold rounded-xl cursor-pointer"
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
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <FileSpreadsheet className="w-4 h-4 text-slate-500" />
                <h3 className="font-semibold text-slate-900 dark:text-slate-100 text-sm sm:text-base">
                  {editingItem ? 'Edit Transaksi Operasional' : 'Input Transaksi Operasional'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="relative">
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Tanggal *
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      syncCalendarToIso(date);
                      setIsCalendarOpen((prev) => !prev);
                    }}
                    className={`w-full bg-slate-50 dark:bg-slate-950 border rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-slate-100 flex items-center justify-between transition-colors cursor-pointer ${
                      isCalendarOpen
                        ? 'border-slate-500 dark:border-slate-400'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <span className="font-mono tabular-nums font-semibold text-xs sm:text-sm">
                      {formatDateId(date)}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400 text-[11px] font-medium">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Pilih</span>
                    </span>
                  </button>

                  {isCalendarOpen &&
                    (() => {
                      const { year, month } = calMonth;
                      const firstWeekday = new Date(year, month, 1).getDay();
                      const daysInMonth = new Date(year, month + 1, 0).getDate();
                      const todayIso = getTodayIso();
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
                        <div className="absolute left-0 top-full mt-2 z-[70] w-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl p-3.5 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={goPrevMonth}
                              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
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
                                className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-semibold text-slate-900 dark:text-slate-100 cursor-pointer"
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
                                className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-semibold text-slate-900 dark:text-slate-100 font-mono cursor-pointer"
                              >
                                {Array.from({ length: 11 }, (_, i) => new Date().getFullYear() - 5 + i).map(
                                  (yr) => (
                                    <option key={yr} value={yr}>
                                      {yr}
                                    </option>
                                  )
                                )}
                              </select>
                            </div>

                            <button
                              type="button"
                              onClick={goNextMonth}
                              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                              title="Bulan Berikutnya"
                            >
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="grid grid-cols-7 gap-1 text-center">
                            {WEEKDAY_NAMES_ID.map((d) => (
                              <div key={d} className="text-[10px] font-semibold text-slate-400 py-1">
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
                                  className={`h-8 rounded-lg text-xs font-medium font-mono tabular-nums transition-colors cursor-pointer ${
                                    isSelected
                                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-bold'
                                      : isToday
                                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-600'
                                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                  }`}
                                >
                                  {day}
                                </button>
                              );
                            })}
                          </div>

                          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                            <button
                              type="button"
                              onClick={() => {
                                setDate(todayIso);
                                syncCalendarToIso(todayIso);
                                setIsCalendarOpen(false);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold cursor-pointer"
                            >
                              Hari Ini
                            </button>
                            <button
                              type="button"
                              onClick={() => setIsCalendarOpen(false)}
                              className="px-2.5 py-1 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 text-[11px] font-medium cursor-pointer"
                            >
                              Tutup
                            </button>
                          </div>
                        </div>
                      );
                    })()}
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Jenis Transaksi *
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setTxType('Kredit')}
                      className={`py-2.5 px-3 rounded-xl font-semibold border transition-colors cursor-pointer ${
                        txType === 'Kredit'
                          ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                          : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      Kredit (Keluar)
                    </button>
                    <button
                      type="button"
                      onClick={() => setTxType('Debet')}
                      className={`py-2.5 px-3 rounded-xl font-semibold border transition-colors cursor-pointer ${
                        txType === 'Debet'
                          ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-300 dark:border-sky-800 text-sky-700 dark:text-sky-300'
                          : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      Debet (Masuk)
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Uraian Transaksi *
                </label>
                <textarea
                  rows={2}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Contoh: Pertamax Untuk Motor, Makan Siang Buruh Elat 10 Orang..."
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-slate-400 resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Nominal {txType} (Rp) *
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    step={1}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-slate-100 font-mono tabular-nums focus:outline-none focus:border-slate-400"
                  />
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-1">
                    {formatRupiah(Number(amount) || 0)}
                  </div>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Pekerjaan / Lokasi *
                  </label>
                  <input
                    type="text"
                    required
                    list="operasional-pm-pekerjaan-list"
                    value={pekerjaan}
                    onChange={(e) => setPekerjaan(e.target.value)}
                    placeholder="Contoh: Operasional, PLTS Elat..."
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-slate-400"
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
                        className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-[10px] cursor-pointer"
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Keterangan
                </label>
                <input
                  type="text"
                  value={keterangan}
                  onChange={(e) => setKeterangan(e.target.value)}
                  placeholder="Contoh: NOTA, Kuitansi, Bukti tf..."
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-slate-400"
                />
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {QUICK_KET_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setKeterangan(chip)}
                      className={`px-2 py-0.5 rounded text-[10px] border transition-colors cursor-pointer ${
                        keterangan === chip
                          ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100 font-semibold'
                          : 'bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>

              {/* Multi-Photo Upload Section */}
              <div className="bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <Camera className="w-4 h-4 text-slate-500" />
                      <span>Foto Nota / Bukti ({photoUrls.length}/8)</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Unggah foto dari perangkat atau tempel URL gambar untuk dilampirkan di PDF.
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
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white disabled:opacity-50 text-white dark:text-slate-900 font-semibold rounded-xl text-xs shrink-0 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{isProcessingPhotos ? 'Memproses...' : 'Upload Foto'}</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={photoUrlInput}
                    onChange={(e) => setPhotoUrlInput(e.target.value)}
                    placeholder="Atau tempel URL foto bukti (https://...)"
                    className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100 text-xs focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddPhotoUrl}
                    className="px-3 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold rounded-lg text-xs cursor-pointer"
                  >
                    + URL
                  </button>
                </div>

                {photoUrls.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 pt-1">
                    {photoUrls.map((url, idx) => (
                      <div
                        key={idx}
                        className="relative group aspect-square rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center p-1"
                      >
                        <img
                          src={url}
                          alt={`Bukti ${idx + 1}`}
                          className="max-w-full max-h-full object-contain rounded"
                        />
                        <button
                          type="button"
                          onClick={() => setPhotoUrls((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-1.5 right-1.5 p-1 bg-slate-900/80 text-white rounded-full hover:bg-rose-600 cursor-pointer"
                          title="Hapus Foto"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-medium cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 font-semibold rounded-xl cursor-pointer"
                >
                  {editingItem ? 'Simpan Perubahan' : 'Simpan Transaksi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Photo Gallery Preview */}
      {previewGallery && (
        <div className="fixed inset-0 z-[60] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full p-6 border border-slate-200 dark:border-slate-800 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-slate-500" />
                  <span>
                    Foto Bukti ({previewGallery.activeIdx + 1} / {previewGallery.item.photoUrls?.length || 0})
                  </span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {formatDateId(previewGallery.item.date)} · {previewGallery.item.description} (
                  {formatRupiah(previewGallery.item.amount)})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewGallery(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-50 dark:bg-slate-950 rounded-xl flex items-center justify-center p-3 border border-slate-200 dark:border-slate-800 min-h-[260px]">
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
                        ? 'border-slate-900 dark:border-slate-100 ring-2 ring-slate-900/20'
                        : 'border-slate-200 dark:border-slate-800 opacity-60 hover:opacity-100'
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
                className="px-5 py-2 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold text-xs rounded-xl cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirm Delete Single */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-[60] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-6 border border-slate-200 dark:border-slate-800 shadow-xl space-y-4">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Hapus Transaksi Operasional?
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Data transaksi beserta lampiran fotonya akan dihapus permanen dari laporan.
            </p>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium rounded-xl cursor-pointer"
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
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-xl cursor-pointer"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirm Delete Report Tab */}
      {confirmDeleteReport && (
        <div className="fixed inset-0 z-[60] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-6 border border-slate-200 dark:border-slate-800 shadow-xl space-y-4">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Hapus {confirmDeleteReport.title}?
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Lembar laporan ini akan dihapus dari daftar tab laporan Anda.
            </p>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteReport(null)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteReport}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-xl cursor-pointer"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirm Bulk Delete */}
      {confirmBulkDelete && (
        <div className="fixed inset-0 z-[60] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-6 border border-slate-200 dark:border-slate-800 shadow-xl space-y-4">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Hapus {selectedVisibleItems.length} Transaksi Terpilih?
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Semua transaksi yang dicentang beserta lampiran fotonya akan dihapus permanen dari laporan.
            </p>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmBulkDelete(false)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetIds = selectedVisibleItems.map((i) => i.id);
                  if (onBulkDeleteItems) {
                    onBulkDeleteItems(targetIds);
                  } else {
                    targetIds.forEach((id) => onDeleteItem(id));
                  }
                  const targetSet = new Set(targetIds);
                  setSelectedIds((prev) => prev.filter((id) => !targetSet.has(id)));
                  setConfirmBulkDelete(false);
                  notify('Transaksi terpilih berhasil dihapus.');
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-xl cursor-pointer"
              >
                Ya, Hapus Terpilih
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Download / Share PDF untuk Android & HP */}
      {showPdfOptionsModal && readyPdf && (
        <div className="fixed inset-0 z-[70] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl p-5 sm:p-6 shadow-xl space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
                    PDF Laporan Operasional Siap
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono break-all">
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
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg cursor-pointer"
                aria-label="Tutup modal PDF"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Jika unduhan otomatis belum berjalan di aplikasi Android, pilih salah satu tombol di bawah ini untuk mengunduh langsung atau membagikan file PDF.
            </p>

            <div className="grid grid-cols-1 gap-2.5">
              {readyPdf.httpDownloadUrl && (
                <a
                  href={readyPdf.httpDownloadUrl}
                  download={readyPdf.filename}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 font-semibold text-xs sm:text-sm rounded-xl transition-colors text-center"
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
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-semibold text-xs sm:text-sm rounded-xl text-center"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>Buka &amp; Unduh via Browser HP</span>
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
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs sm:text-sm rounded-xl transition-colors cursor-pointer"
                >
                  <Share2 className="w-4 h-4 shrink-0" />
                  <span>Bagikan / Simpan ke Files, WhatsApp, Drive</span>
                </button>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowInlinePdfPreview((prev) => !prev)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium text-xs rounded-xl cursor-pointer"
                >
                  <Eye className="w-4 h-4 shrink-0" />
                  <span>{showInlinePdfPreview ? 'Tutup Preview' : 'Lihat Preview PDF'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => triggerAnchorDownload(readyPdf.dataUrl || readyPdf.blobUrl, readyPdf.filename)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium text-xs rounded-xl cursor-pointer"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>Unduh Offline</span>
                </button>
              </div>
            </div>

            {showInlinePdfPreview && (
              <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden bg-white">
                <iframe
                  title="Preview PDF Laporan Operasional"
                  src={readyPdf.httpInlineUrl || readyPdf.blobUrl}
                  className="w-full h-96"
                />
              </div>
            )}

            <div className="flex justify-end pt-1 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={closePdfModal}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium rounded-xl cursor-pointer"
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
