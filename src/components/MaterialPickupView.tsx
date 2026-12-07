import React, { useEffect, useMemo, useRef, useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ClipboardCheck,
  Plus,
  Search,
  Download,
  Pencil,
  Trash2,
  X,
  FileText,
  Printer,
  CheckCircle2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Upload,
  Camera,
  Image as ImageIcon,
  Eye,
  Share2,
  Package,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownRight,
  Link2,
} from 'lucide-react';
import {
  MaterialPickupItem,
  MaterialPickupRecord,
  SpbjContract,
  UserAccount,
} from '../types';
import {
  detectAndroidEnvironment,
  exportBlobCrossPlatform,
  exportPdfCrossPlatform,
  PdfExportResult,
  sharePdfFile,
  triggerAnchorDownload,
} from '../utils/pdfDownload';
import { deleteLocalPdf, getLocalPdf, saveLocalPdf } from '../utils/localPdfStore';

interface MaterialPickupViewProps {
  pickups: MaterialPickupRecord[];
  spbjList: SpbjContract[];
  currentUser?: UserAccount | null;
  onUpsertPickup: (record: MaterialPickupRecord) => void;
  onDeletePickup: (id: string) => void;
}

const KODE_LIST = ['KODE 1', 'KODE 2', 'KODE 3', 'KODE 4', 'KODE 5', 'KODE 6', 'KODE 7'];
const TUG_LIST = [
  'TUG 1',
  'TUG 2',
  'TUG 3',
  'TUG 4',
  'TUG 5',
  'TUG 6',
  'TUG 7',
  'TUG 8',
  'TUG 9',
  'TUG 10',
];
const UNIT_OPTIONS = ['btg', 'mtr', 'bh', 'set', 'unit', 'kms', 'roll', 'sak', 'ls', 'lot'];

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

const formatDateId = (isoDate: string): string => {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return isoDate;
};

const formatNum = (val: number | undefined): string => {
  const n = Number(val) || 0;
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3 }).format(n);
};

const formatDiff = (targetQty: number, takenQty: number): {
  diff: number;
  status: 'KURANG' | 'LEBIH' | 'SESUAI';
  label: string;
} => {
  const diff = Number(((Number(takenQty) || 0) - (Number(targetQty) || 0)).toFixed(3));
  if (diff < 0) {
    return { diff, status: 'KURANG', label: `-${formatNum(Math.abs(diff))}` };
  }
  if (diff > 0) {
    return { diff, status: 'LEBIH', label: `+${formatNum(diff)}` };
  }
  return { diff: 0, status: 'SESUAI', label: '0' };
};

async function compressImageFile(file: File, maxDim = 960, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file foto'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format foto tidak valid'));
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

async function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file PDF'));
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Format file PDF tidak valid'));
      }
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
          typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Invalid'));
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
        resolve({
          dataUrl: rawDataUrl,
          format: isPng ? 'PNG' : 'JPEG',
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

export const MaterialPickupView: React.FC<MaterialPickupViewProps> = ({
  pickups,
  spbjList,
  currentUser,
  onUpsertPickup,
  onDeletePickup,
}) => {
  const [viewMode, setViewMode] = useState<'list' | 'live-paper'>('list');
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'KODE 1-7' | 'TUG 1-10'>('ALL');
  const [codeFilter, setCodeFilter] = useState<string>('ALL');
  const [diffFilter, setDiffFilter] = useState<'ALL' | 'KURANG' | 'LEBIH' | 'SESUAI'>('ALL');
  const [expandedId, setExpandedId] = useState<string>(pickups[0]?.id || '');
  const [editingCellKey, setEditingCellKey] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Add / Edit Record Modal states
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<MaterialPickupRecord | null>(null);
  const [docCategory, setDocCategory] = useState<'KODE 1-7' | 'TUG 1-10'>('TUG 1-10');
  const [docCode, setDocCode] = useState('TUG 9');
  const [documentNumber, setDocumentNumber] = useState('');
  const [pickupDate, setPickupDate] = useState(new Date().toISOString().split('T')[0]);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [calMonth, setCalMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [spbjId, setSpbjId] = useState('');
  const [warehouseName, setWarehouseName] = useState('Gudang PLN UP3 Tual');
  const [locationName, setLocationName] = useState('');
  const [receiverName, setReceiverName] = useState('');
  const [notes, setNotes] = useState('');

  // Uploaded PDF state inside form
  const [pdfFileName, setPdfFileName] = useState('');
  const [pdfDataUrl, setPdfDataUrl] = useState('');
  const [pdfExternalUrl, setPdfExternalUrl] = useState('');
  const [pdfSizeBytes, setPdfSizeBytes] = useState<number | undefined>(undefined);
  const [pdfStorageMode, setPdfStorageMode] = useState<'cloud' | 'local' | 'url' | undefined>(
    undefined
  );
  const [pendingLargePdfDataUrl, setPendingLargePdfDataUrl] = useState<string | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  // Photos state inside form
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [photoUrlInput, setPhotoUrlInput] = useState('');
  const [isProcessingMedia, setIsProcessingMedia] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  // Manual Material Items inside form
  const [formItems, setFormItems] = useState<MaterialPickupItem[]>([]);

  // Viewers & Export Modals
  const [viewingPdfRecord, setViewingPdfRecord] = useState<{
    record: MaterialPickupRecord;
    resolvedUrl: string;
    isHttpUrl: boolean;
  } | null>(null);
  const [previewGallery, setPreviewGallery] = useState<{
    record: MaterialPickupRecord;
    activeIdx: number;
  } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Export report PDF state
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [readyPdf, setReadyPdf] = useState<PdfExportResult | null>(null);
  const [showPdfOptionsModal, setShowPdfOptionsModal] = useState(false);
  const [showInlineExportPreview, setShowInlineExportPreview] = useState(false);

  const notify = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => {
      setStatusNotice((prev) => (prev === msg ? null : prev));
    }, 3400);
  };

  useEffect(() => {
    if (pickups.length > 0 && !pickups.some((p) => p.id === expandedId)) {
      setExpandedId(pickups[0].id);
    }
  }, [pickups, expandedId]);

  const sortedPickups = useMemo(() => {
    return [...pickups].sort((a, b) => (b.pickupDate || '').localeCompare(a.pickupDate || ''));
  }, [pickups]);

  const filteredPickups = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return sortedPickups.filter((rec) => {
      const matchesCategory = categoryFilter === 'ALL' || rec.docCategory === categoryFilter;
      const matchesCode = codeFilter === 'ALL' || rec.docCode === codeFilter;
      const hasKurang = rec.items.some((i) => (Number(i.takenQty) || 0) < (Number(i.targetQty) || 0));
      const hasLebih = rec.items.some((i) => (Number(i.takenQty) || 0) > (Number(i.targetQty) || 0));
      const allSesuai =
        rec.items.length > 0 &&
        rec.items.every((i) => (Number(i.takenQty) || 0) === (Number(i.targetQty) || 0));

      const matchesDiff =
        diffFilter === 'ALL' ||
        (diffFilter === 'KURANG' && hasKurang) ||
        (diffFilter === 'LEBIH' && hasLebih) ||
        (diffFilter === 'SESUAI' && allSesuai);

      const matchesSearch =
        !q ||
        rec.documentNumber.toLowerCase().includes(q) ||
        rec.docCode.toLowerCase().includes(q) ||
        rec.warehouseName.toLowerCase().includes(q) ||
        rec.locationName.toLowerCase().includes(q) ||
        rec.receiverName.toLowerCase().includes(q) ||
        (rec.spbjNumber || '').toLowerCase().includes(q) ||
        (rec.pdfFileName || '').toLowerCase().includes(q) ||
        rec.items.some((i) => i.materialName.toLowerCase().includes(q));

      return matchesCategory && matchesCode && matchesDiff && matchesSearch;
    });
  }, [sortedPickups, categoryFilter, codeFilter, diffFilter, searchTerm]);

  const kpiStats = useMemo(() => {
    let totalDocs = pickups.length;
    let totalPdf = 0;
    let totalKurangItems = 0;
    let totalLebihItems = 0;

    pickups.forEach((rec) => {
      if (rec.pdfFileName || rec.pdfDataUrl || rec.pdfExternalUrl) totalPdf += 1;
      rec.items.forEach((item) => {
        const diff = (Number(item.takenQty) || 0) - (Number(item.targetQty) || 0);
        if (diff < 0) totalKurangItems += 1;
        else if (diff > 0) totalLebihItems += 1;
      });
    });

    return { totalDocs, totalPdf, totalKurangItems, totalLebihItems };
  }, [pickups]);

  const activeCodeOptions = docCategory === 'KODE 1-7' ? KODE_LIST : TUG_LIST;

  // Open Form Modal
  const openCreateModal = () => {
    setEditingRecord(null);
    setDocCategory('TUG 1-10');
    setDocCode('TUG 9');
    setDocumentNumber('');
    const today = new Date().toISOString().split('T')[0];
    setPickupDate(today);
    const now = new Date();
    setCalMonth({ year: now.getFullYear(), month: now.getMonth() });
    setIsCalendarOpen(false);
    setSpbjId('');
    setWarehouseName('Gudang PLN UP3 Tual');
    setLocationName('');
    setReceiverName(currentUser?.name || '');
    setNotes('');
    setPdfFileName('');
    setPdfDataUrl('');
    setPdfExternalUrl('');
    setPdfSizeBytes(undefined);
    setPdfStorageMode(undefined);
    setPendingLargePdfDataUrl(null);
    setPhotoUrls([]);
    setPhotoUrlInput('');
    setFormItems([
      {
        id: `PKI-${Date.now()}-1`,
        materialName: '',
        unit: 'btg',
        targetQty: 0,
        takenQty: 0,
        notes: '',
      },
    ]);
    setIsFormOpen(true);
  };

  const openEditModal = async (rec: MaterialPickupRecord) => {
    setEditingRecord(rec);
    setDocCategory(rec.docCategory);
    setDocCode(rec.docCode);
    setDocumentNumber(rec.documentNumber);
    const d = rec.pickupDate || new Date().toISOString().split('T')[0];
    setPickupDate(d);
    const [y, m] = d.split('-').map(Number);
    if (y && m) setCalMonth({ year: y, month: m - 1 });
    setIsCalendarOpen(false);
    setSpbjId(rec.spbjId || '');
    setWarehouseName(rec.warehouseName);
    setLocationName(rec.locationName);
    setReceiverName(rec.receiverName);
    setNotes(rec.notes || '');
    setPdfFileName(rec.pdfFileName || '');
    setPdfDataUrl(rec.pdfDataUrl || '');
    setPdfExternalUrl(rec.pdfExternalUrl || '');
    setPdfSizeBytes(rec.pdfSizeBytes);
    setPdfStorageMode(rec.pdfStorageMode);
    if (rec.pdfStorageMode === 'local' && !rec.pdfDataUrl) {
      const localData = await getLocalPdf(rec.id);
      setPendingLargePdfDataUrl(localData);
    } else {
      setPendingLargePdfDataUrl(null);
    }
    setPhotoUrls(rec.photoUrls || []);
    setPhotoUrlInput('');
    setFormItems(
      rec.items.length > 0
        ? rec.items.map((item) => ({ ...item }))
        : [
            {
              id: `PKI-${Date.now()}-1`,
              materialName: '',
              unit: 'btg',
              targetQty: 0,
              takenQty: 0,
              notes: '',
            },
          ]
    );
    setIsFormOpen(true);
  };

  // PDF Upload Handler inside Form
  const handlePdfFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      notify('Pilih file dokumen berformat PDF (.pdf).');
      e.target.value = '';
      return;
    }
    setIsProcessingMedia(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setPdfFileName(file.name);
      setPdfSizeBytes(file.size);
      // Firestore document size limit is 1MB; keep inline cloud PDF <= 430KB base64 so photos + items fit safely
      if (dataUrl.length <= 430000) {
        setPdfDataUrl(dataUrl);
        setPendingLargePdfDataUrl(null);
        setPdfStorageMode('cloud');
        notify(`PDF "${file.name}" siap disinkronkan ke Cloud.`);
      } else {
        setPdfDataUrl('');
        setPendingLargePdfDataUrl(dataUrl);
        setPdfStorageMode('local');
        notify(
          `PDF "${file.name}" (${Math.round(file.size / 1024)} KB) disimpan lokal di perangkat (file > 400KB).`
        );
      }
    } catch {
      notify('Gagal membaca file PDF yang dipilih.');
    } finally {
      setIsProcessingMedia(false);
      e.target.value = '';
    }
  };

  // Photo Upload Handler
  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const remainingSlots = Math.max(0, 6 - photoUrls.length);
    if (remainingSlots === 0) {
      notify('Maksimal 6 foto per dokumen pengambilan.');
      e.target.value = '';
      return;
    }
    setIsProcessingMedia(true);
    try {
      const selected = files.slice(0, remainingSlots);
      const compressed = await Promise.all(selected.map((f) => compressImageFile(f)));
      setPhotoUrls((prev) => [...prev, ...compressed].slice(0, 6));
      notify(`${compressed.length} foto bukti ditambahkan.`);
    } catch {
      notify('Sebagian foto gagal diproses.');
    } finally {
      setIsProcessingMedia(false);
      e.target.value = '';
    }
  };

  const handleAddPhotoUrl = () => {
    const url = photoUrlInput.trim();
    if (!url) return;
    if (photoUrls.length >= 6) {
      notify('Maksimal 6 foto per dokumen.');
      return;
    }
    setPhotoUrls((prev) => [...prev, url]);
    setPhotoUrlInput('');
  };

  // Manual Material Items in Form
  const handleAddFormItem = () => {
    setFormItems((prev) => [
      ...prev,
      {
        id: `PKI-${Date.now()}-${Math.floor(10 + Math.random() * 90)}`,
        materialName: '',
        unit: 'btg',
        targetQty: 0,
        takenQty: 0,
        notes: '',
      },
    ]);
  };

  const handleUpdateFormItem = (
    itemId: string,
    field: keyof MaterialPickupItem,
    value: string | number
  ) => {
    setFormItems((prev) =>
      prev.map((item) => (item.id === itemId ? { ...item, [field]: value } : item))
    );
  };

  const handleRemoveFormItem = (itemId: string) => {
    setFormItems((prev) => prev.filter((item) => item.id !== itemId));
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!documentNumber.trim()) {
      notify('Nomor Dokumen KODE / TUG wajib diisi.');
      return;
    }
    const cleanItems = formItems
      .filter((i) => i.materialName.trim() !== '')
      .map((i) => ({
        ...i,
        materialName: i.materialName.trim(),
        unit: i.unit.trim() || 'bh',
        targetQty: Math.max(0, Number(i.targetQty) || 0),
        takenQty: Math.max(0, Number(i.takenQty) || 0),
        notes: (i.notes || '').trim(),
      }));

    if (cleanItems.length === 0) {
      notify('Minimal isi 1 nama material yang diambil.');
      return;
    }

    const linkedSpbj = spbjList.find((s) => s.id === spbjId);
    const id = editingRecord?.id || `PKP-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;

    let finalStorageMode = pdfStorageMode;
    if (!pdfDataUrl && !pendingLargePdfDataUrl && pdfExternalUrl.trim()) {
      finalStorageMode = 'url';
    }
    if (pendingLargePdfDataUrl) {
      await saveLocalPdf(id, pendingLargePdfDataUrl);
      finalStorageMode = 'local';
    } else if (!pdfFileName && !pdfDataUrl) {
      await deleteLocalPdf(id);
    }

    const record: MaterialPickupRecord = {
      id,
      docCategory,
      docCode,
      documentNumber: documentNumber.trim(),
      pickupDate: pickupDate || new Date().toISOString().split('T')[0],
      spbjId: linkedSpbj?.id || undefined,
      spbjNumber: linkedSpbj?.spbjNumber || undefined,
      warehouseName: warehouseName.trim() || 'Gudang PLN',
      locationName: locationName.trim() || '-',
      receiverName: receiverName.trim() || currentUser?.name || '-',
      pdfFileName: pdfFileName.trim() || undefined,
      pdfDataUrl: pdfDataUrl || undefined,
      pdfExternalUrl: pdfExternalUrl.trim() || undefined,
      pdfStorageMode: finalStorageMode,
      pdfSizeBytes: pdfSizeBytes,
      photoUrls,
      notes: notes.trim() || undefined,
      createdBy: editingRecord?.createdBy || currentUser?.name || 'Logistik',
      updatedAt: new Date().toISOString().split('T')[0],
      items: cleanItems,
    };

    onUpsertPickup(record);
    setExpandedId(record.id);
    setIsFormOpen(false);
    notify(
      editingRecord
        ? `Data pengambilan ${record.docCode} diperbarui.`
        : `Pengambilan ${record.docCode} disimpan.`
    );
  };

  // Direct Inline Item Edit on Expanded Card Table
  const handleInlineItemChange = (
    record: MaterialPickupRecord,
    itemId: string,
    field: 'materialName' | 'unit' | 'targetQty' | 'takenQty' | 'notes',
    rawVal: string
  ) => {
    const nextItems = record.items.map((item) => {
      if (item.id !== itemId) return item;
      if (field === 'targetQty' || field === 'takenQty') {
        return { ...item, [field]: Math.max(0, Number(rawVal) || 0) };
      }
      return { ...item, [field]: rawVal };
    });
    onUpsertPickup({
      ...record,
      updatedAt: new Date().toISOString().split('T')[0],
      items: nextItems,
    });
  };

  const handleAddInlineRow = (record: MaterialPickupRecord) => {
    const newItem: MaterialPickupItem = {
      id: `PKI-${Date.now()}-${Math.floor(10 + Math.random() * 90)}`,
      materialName: 'Material Baru',
      unit: 'bh',
      targetQty: 0,
      takenQty: 0,
      notes: '',
    };
    onUpsertPickup({
      ...record,
      updatedAt: new Date().toISOString().split('T')[0],
      items: [...record.items, newItem],
    });
    setEditingCellKey(`${record.id}::${newItem.id}::name`);
  };

  const handleDeleteInlineRow = (record: MaterialPickupRecord, itemId: string) => {
    if (record.items.length <= 1) {
      notify('Minimal harus tersisa 1 baris material.');
      return;
    }
    onUpsertPickup({
      ...record,
      updatedAt: new Date().toISOString().split('T')[0],
      items: record.items.filter((i) => i.id !== itemId),
    });
    notify('Baris material dihapus.');
  };

  // Open Uploaded PDF Attachment Viewer
  const handleOpenAttachedPdf = async (rec: MaterialPickupRecord) => {
    if (rec.pdfDataUrl) {
      try {
        const res = await fetch(rec.pdfDataUrl);
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        setViewingPdfRecord({ record: rec, resolvedUrl: blobUrl, isHttpUrl: false });
        return;
      } catch {
        setViewingPdfRecord({ record: rec, resolvedUrl: rec.pdfDataUrl, isHttpUrl: false });
        return;
      }
    }
    if (rec.pdfStorageMode === 'local') {
      const localData = await getLocalPdf(rec.id);
      if (localData) {
        try {
          const res = await fetch(localData);
          const blob = await res.blob();
          const blobUrl = URL.createObjectURL(blob);
          setViewingPdfRecord({ record: rec, resolvedUrl: blobUrl, isHttpUrl: false });
          return;
        } catch {
          setViewingPdfRecord({ record: rec, resolvedUrl: localData, isHttpUrl: false });
          return;
        }
      }
    }
    if (rec.pdfExternalUrl) {
      setViewingPdfRecord({ record: rec, resolvedUrl: rec.pdfExternalUrl, isHttpUrl: true });
      return;
    }
    notify('File PDF tidak tersedia di perangkat ini (silakan unggah ulang atau masukkan link).');
  };

  // Export PDF Report for 1 record or all filtered records
  const handleExportPickupPdf = async (targetRecords: MaterialPickupRecord[], titleSuffix: string) => {
    if (targetRecords.length === 0) return;
    setIsExportingPdf(true);
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 12;

      targetRecords.forEach((rec, recIdx) => {
        if (recIdx > 0) doc.addPage();

        // Top Banner
        doc.setFillColor(15, 23, 42);
        doc.rect(0, 0, pageWidth, 24, 'F');
        doc.setTextColor(251, 191, 36);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.text('PT SAPTA MANUNGGAL KARYA', margin, 8);
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(13);
        doc.text(`PENGAMBILAN MATERIAL PLN (${rec.docCode})`, margin, 15.5);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.text(`No. Dok: ${rec.documentNumber} | Tgl Ambil: ${formatDateId(rec.pickupDate)}`, margin, 21);

        // Info Summary Grid
        let curY = 30;
        doc.setTextColor(30, 41, 59);
        doc.setFontSize(8.5);
        doc.setFont('helvetica', 'bold');
        doc.text(`Jenis / Kode:`, margin, curY);
        doc.setFont('helvetica', 'normal');
        doc.text(`${rec.docCategory} (${rec.docCode})`, margin + 28, curY);

        doc.setFont('helvetica', 'bold');
        doc.text(`Gudang PLN:`, pageWidth / 2, curY);
        doc.setFont('helvetica', 'normal');
        doc.text(rec.warehouseName || '-', pageWidth / 2 + 24, curY);

        curY += 5.5;
        doc.setFont('helvetica', 'bold');
        doc.text(`Lokasi Tujuan:`, margin, curY);
        doc.setFont('helvetica', 'normal');
        doc.text(rec.locationName || '-', margin + 28, curY);

        doc.setFont('helvetica', 'bold');
        doc.text(`Pengambil:`, pageWidth / 2, curY);
        doc.setFont('helvetica', 'normal');
        doc.text(rec.receiverName || '-', pageWidth / 2 + 24, curY);

        if (rec.spbjNumber || rec.pdfFileName) {
          curY += 5.5;
          doc.setFont('helvetica', 'bold');
          doc.text(`SPBJ / PDF:`, margin, curY);
          doc.setFont('helvetica', 'normal');
          doc.text(
            `${rec.spbjNumber || '-'}${rec.pdfFileName ? ` | Lampiran: ${rec.pdfFileName}` : ''}`,
            margin + 28,
            curY
          );
        }

        const tableBody = rec.items.map((item, idx) => {
          const { status, label } = formatDiff(item.targetQty, item.takenQty);
          return [
            String(idx + 1),
            item.materialName,
            item.unit,
            formatNum(item.targetQty),
            formatNum(item.takenQty),
            label,
            status,
            item.notes || '-',
          ];
        });

        autoTable(doc, {
          startY: curY + 5,
          margin: { left: margin, right: margin },
          head: [
            ['NO', 'NAMA MATERIAL', 'SAT', 'BON / TARGET', 'DIAMBIL', 'SELISIH', 'STATUS', 'KETERANGAN'],
          ],
          body: tableBody,
          theme: 'grid',
          headStyles: {
            fillColor: [22, 78, 99],
            textColor: [255, 255, 255],
            fontStyle: 'bold',
            fontSize: 7.5,
          },
          styles: {
            fontSize: 7.5,
            cellPadding: 2,
            textColor: [15, 23, 42],
          },
          columnStyles: {
            0: { halign: 'center', cellWidth: 9 },
            2: { halign: 'center', cellWidth: 12 },
            3: { halign: 'right', cellWidth: 22 },
            4: { halign: 'right', cellWidth: 20 },
            5: { halign: 'right', cellWidth: 18, fontStyle: 'bold' },
            6: { halign: 'center', cellWidth: 18, fontStyle: 'bold' },
          },
          didParseCell: (hook) => {
            if (hook.section === 'body' && (hook.column.index === 5 || hook.column.index === 6)) {
              const statusVal = String(hook.row.cells[6]?.raw || '');
              if (statusVal === 'KURANG') {
                hook.cell.styles.textColor = [220, 38, 38];
              } else if (statusVal === 'LEBIH') {
                hook.cell.styles.textColor = [2, 132, 199];
              } else {
                hook.cell.styles.textColor = [5, 150, 105];
              }
            }
          },
        });

        let afterTableY = ((doc as any).lastAutoTable?.finalY || curY + 40) + 6;
        if (rec.notes) {
          doc.setFontSize(8);
          doc.setFont('helvetica', 'italic');
          doc.setTextColor(71, 85, 105);
          doc.text(`Catatan: ${rec.notes}`, margin, afterTableY);
        }
      });

      // Photo Evidence Pages
      const photosToPrint: { rec: MaterialPickupRecord; url: string }[] = [];
      targetRecords.forEach((rec) => {
        (rec.photoUrls || []).forEach((url) => photosToPrint.push({ rec, url }));
      });

      if (photosToPrint.length > 0) {
        const resolved = await Promise.all(photosToPrint.map((p) => loadResolvedImage(p.url)));
        const validPhotos = photosToPrint
          .map((p, idx) => ({ ...p, img: resolved[idx] }))
          .filter((p): p is { rec: MaterialPickupRecord; url: string; img: NonNullable<(typeof resolved)[number]> } => Boolean(p.img));

        if (validPhotos.length > 0) {
          const cols = 2;
          const rowsPerPage = 2;
          const perPage = cols * rowsPerPage;
          const gap = 6;
          const cardW = (pageWidth - margin * 2 - gap) / 2;
          const cardH = (pageHeight - 36 - gap) / 2;

          for (let i = 0; i < validPhotos.length; i++) {
            const posInPage = i % perPage;
            if (posInPage === 0) {
              doc.addPage();
              doc.setFillColor(15, 23, 42);
              doc.rect(0, 0, pageWidth, 18, 'F');
              doc.setTextColor(255, 255, 255);
              doc.setFont('helvetica', 'bold');
              doc.setFontSize(11);
              doc.text('LAMPIRAN FOTO BUKTI PENGAMBILAN MATERIAL', margin, 11.5);
            }
            const col = posInPage % cols;
            const row = Math.floor(posInPage / cols);
            const x = margin + col * (cardW + gap);
            const y = 24 + row * (cardH + gap);

            doc.setDrawColor(203, 213, 225);
            doc.roundedRect(x, y, cardW, cardH, 2, 2, 'S');

            const item = validPhotos[i];
            doc.setFontSize(7.5);
            doc.setFont('helvetica', 'bold');
            doc.setTextColor(15, 23, 42);
            doc.text(`${item.rec.docCode} · ${item.rec.documentNumber}`, x + 3, y + 5.5);
            doc.setFont('helvetica', 'normal');
            doc.setTextColor(71, 85, 105);
            doc.text(`Tgl: ${formatDateId(item.rec.pickupDate)} · ${item.rec.locationName}`, x + 3, y + 10);

            const boxW = cardW - 6;
            const boxH = cardH - 16;
            const ratio = Math.min(boxW / item.img.width, boxH / item.img.height);
            const drawW = item.img.width * ratio;
            const drawH = item.img.height * ratio;
            const imgX = x + 3 + (boxW - drawW) / 2;
            const imgY = y + 13 + (boxH - drawH) / 2;
            doc.addImage(item.img.dataUrl, item.img.format, imgX, imgY, drawW, drawH);
          }
        }
      }

      const filename = `pengambilan_material_pln_${titleSuffix}_${
        new Date().toISOString().split('T')[0]
      }.pdf`;
      const result = await exportPdfCrossPlatform(doc, filename, { suppressGlobalSheet: true });
      setReadyPdf((prev) => {
        if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
        return result;
      });
      setShowInlineExportPreview(false);
      if (result.needsManualFallback) {
        setShowPdfOptionsModal(true);
        notify('PDF Pengambilan Material siap diunduh / dibagikan.');
      } else {
        notify('PDF Pengambilan Material berhasil diunduh.');
      }
    } catch (err) {
      console.error('Export PDF Pengambilan Material failed:', err);
      notify('Gagal menyusun file PDF laporan.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  // Calendar grid helper
  const calendarDays = useMemo(() => {
    const firstDay = new Date(calMonth.year, calMonth.month, 1).getDay();
    const totalDays = new Date(calMonth.year, calMonth.month + 1, 0).getDate();
    const cells: (number | null)[] = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= totalDays; d++) cells.push(d);
    return cells;
  }, [calMonth]);

  return (
    <div className="space-y-6 pb-12">
      {/* Toast Notice */}
      {statusNotice && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-3 bg-emerald-600 text-white px-4 py-2.5 rounded-xl shadow-xl text-xs font-bold">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusNotice}</span>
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

      {/* Hero Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl relative overflow-hidden print:hidden">
        <div className="absolute right-0 top-0 bottom-0 opacity-10 pointer-events-none flex items-center pr-6">
          <ClipboardCheck className="w-52 h-52 text-amber-400" />
        </div>
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-amber-400/15 border border-amber-400/30 text-amber-300 text-xs font-bold">
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Gudang PLN · KODE 1-7 &amp; TUG 1-10</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              Pengambilan Material PLN (KODE 1-7 / TUG 1-10)
            </h1>
            <p className="text-slate-400 text-xs sm:text-sm max-w-2xl">
              Upload lampiran PDF dokumen KODE 1-7 atau TUG 1-10, catat tanggal ambil, foto serah terima, dan input manual material diambil lengkap dengan selisih kurang atau lebih.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="flex bg-slate-950 border border-slate-800 p-1 rounded-xl text-xs font-semibold">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`px-3 py-2 rounded-lg transition-colors cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-teal-700 text-white font-bold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Daftar &amp; Input
              </button>
              <button
                type="button"
                onClick={() => setViewMode('live-paper')}
                className={`px-3 py-2 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'live-paper'
                    ? 'bg-amber-400 text-slate-950 font-black'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Live Paper</span>
              </button>
            </div>

            {filteredPickups.length > 0 && (
              <button
                type="button"
                onClick={() => handleExportPickupPdf(filteredPickups, 'rekap')}
                disabled={isExportingPdf}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold rounded-xl text-xs sm:text-sm shadow-lg shadow-blue-600/20 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{isExportingPdf ? 'Menyusun PDF...' : 'Download PDF Rekap'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-amber-400 hover:bg-amber-500 text-slate-950 font-black rounded-xl text-xs sm:text-sm shadow-lg shadow-amber-400/20 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>+ Input Pengambilan</span>
            </button>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 print:hidden">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-400 shrink-0">
            <ClipboardCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-bold text-slate-400 uppercase">Dokumen Pengambilan</div>
            <div className="text-xl font-black text-white font-mono">{kpiStats.totalDocs}</div>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-bold text-slate-400 uppercase">Lampiran PDF</div>
            <div className="text-xl font-black text-blue-300 font-mono">{kpiStats.totalPdf}</div>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
            <ArrowDownRight className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-bold text-slate-400 uppercase">Item Kurang (-)</div>
            <div className="text-xl font-black text-rose-400 font-mono">
              {kpiStats.totalKurangItems}
            </div>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shrink-0">
            <ArrowUpRight className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-bold text-slate-400 uppercase">Item Lebih (+)</div>
            <div className="text-xl font-black text-cyan-300 font-mono">
              {kpiStats.totalLebihItems}
            </div>
          </div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[210px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari no. dokumen, material, lokasi, pengambil..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="flex bg-slate-950 border border-slate-800 p-1 rounded-xl text-[11px] font-semibold">
            {(['ALL', 'KODE 1-7', 'TUG 1-10'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategoryFilter(cat);
                  setCodeFilter('ALL');
                }}
                className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                  categoryFilter === cat
                    ? 'bg-amber-400 text-slate-950 font-black'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {cat === 'ALL' ? 'Semua' : cat}
              </button>
            ))}
          </div>

          <select
            value={codeFilter}
            onChange={(e) => setCodeFilter(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-slate-200 focus:outline-none focus:border-amber-400"
          >
            <option value="ALL">Semua Kode / TUG</option>
            {(categoryFilter === 'KODE 1-7'
              ? KODE_LIST
              : categoryFilter === 'TUG 1-10'
              ? TUG_LIST
              : [...KODE_LIST, ...TUG_LIST]
            ).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={diffFilter}
            onChange={(e) => setDiffFilter(e.target.value as any)}
            className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-slate-200 focus:outline-none focus:border-amber-400"
          >
            <option value="ALL">Semua Status Selisih</option>
            <option value="KURANG">Ada Selisih Kurang (-)</option>
            <option value="LEBIH">Ada Selisih Lebih (+)</option>
            <option value="SESUAI">Sesuai Semua</option>
          </select>
        </div>
      </div>

      {/* LIVE PAPER MODE */}
      {viewMode === 'live-paper' ? (
        <div className="bg-white text-slate-900 rounded-2xl border border-slate-300 p-5 sm:p-8 shadow-2xl space-y-6">
          <div className="border-b-2 border-slate-900 pb-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <span className="text-[10px] font-bold text-slate-500 tracking-widest uppercase block">
                PT SAPTA MANUNGGAL KARYA · DIVISI ME
              </span>
              <h2 className="text-xl font-black text-slate-900 uppercase">
                Laporan Pengambilan Material PLN (KODE 1-7 / TUG 1-10)
              </h2>
              <p className="text-xs text-slate-500">
                Total {filteredPickups.length} Dokumen Pengambilan · Dicetak {formatDateId(new Date().toISOString().split('T')[0])}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 print:hidden">
              <button
                type="button"
                onClick={() => handleExportPickupPdf(filteredPickups, 'rekap')}
                disabled={isExportingPdf}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PDF</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak / Print</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold rounded-xl cursor-pointer"
              >
                Kembali ke Edit
              </button>
            </div>
          </div>

          {filteredPickups.map((rec) => (
            <div key={rec.id} className="space-y-3 border border-slate-300 rounded-xl p-4 break-inside-avoid">
              <div className="flex flex-wrap justify-between items-start gap-2 border-b border-slate-200 pb-2.5">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 bg-slate-900 text-white text-[10px] font-black rounded">
                      {rec.docCode}
                    </span>
                    <span className="font-black text-sm text-slate-900">{rec.documentNumber}</span>
                  </div>
                  <div className="text-xs text-slate-600 mt-1">
                    <strong>Tanggal Ambil:</strong> {formatDateId(rec.pickupDate)} ·{' '}
                    <strong>Gudang:</strong> {rec.warehouseName} ·{' '}
                    <strong>Tujuan:</strong> {rec.locationName} ·{' '}
                    <strong>Pengambil:</strong> {rec.receiverName}
                  </div>
                  {rec.pdfFileName && (
                    <div className="text-[11px] text-blue-700 font-semibold mt-0.5">
                      Lampiran PDF: {rec.pdfFileName}
                    </div>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-slate-100 text-slate-800 font-bold uppercase">
                      <th className="border border-slate-300 px-2 py-1.5 text-center w-9">No</th>
                      <th className="border border-slate-300 px-2.5 py-1.5 text-left">Material</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-center w-12">Sat</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-right w-24">Target Bon</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-right w-24">Diambil</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-right w-20">Selisih</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-center w-20">Status</th>
                      <th className="border border-slate-300 px-2.5 py-1.5 text-left">Catatan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rec.items.map((item, idx) => {
                      const { status, label } = formatDiff(item.targetQty, item.takenQty);
                      return (
                        <tr key={item.id}>
                          <td className="border border-slate-300 px-2 py-1 text-center font-mono">
                            {idx + 1}
                          </td>
                          <td className="border border-slate-300 px-2.5 py-1 font-medium">
                            {item.materialName}
                          </td>
                          <td className="border border-slate-300 px-2 py-1 text-center font-bold">
                            {item.unit}
                          </td>
                          <td className="border border-slate-300 px-2 py-1 text-right font-mono">
                            {formatNum(item.targetQty)}
                          </td>
                          <td className="border border-slate-300 px-2 py-1 text-right font-mono font-bold">
                            {formatNum(item.takenQty)}
                          </td>
                          <td
                            className={`border border-slate-300 px-2 py-1 text-right font-mono font-black ${
                              status === 'KURANG'
                                ? 'text-rose-600'
                                : status === 'LEBIH'
                                ? 'text-sky-600'
                                : 'text-emerald-600'
                            }`}
                          >
                            {label}
                          </td>
                          <td className="border border-slate-300 px-2 py-1 text-center font-bold">
                            {status}
                          </td>
                          <td className="border border-slate-300 px-2.5 py-1 text-slate-600">
                            {item.notes || '-'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {rec.photoUrls && rec.photoUrls.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
                  {rec.photoUrls.map((url, idx) => (
                    <div key={idx} className="border border-slate-200 rounded-lg p-1.5 bg-slate-50">
                      <img
                        src={url}
                        alt={`Bukti ${idx + 1}`}
                        className="w-full h-28 object-contain bg-white rounded"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      ) : filteredPickups.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center space-y-4">
          <Package className="w-12 h-12 text-amber-400 mx-auto" />
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-white">
              Belum Ada Catatan Pengambilan Material
            </h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Klik tombol + Input Pengambilan untuk mengunggah dokumen PDF KODE 1-7 / TUG 1-10, tanggal ambil, foto bukti, dan daftar material diambil.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-amber-400 hover:bg-amber-500 text-slate-950 font-black rounded-xl text-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>+ Input Pengambilan Pertama</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredPickups.map((rec) => {
            const isExpanded = expandedId === rec.id;
            const kurangCount = rec.items.filter(
              (i) => (Number(i.takenQty) || 0) < (Number(i.targetQty) || 0)
            ).length;
            const lebihCount = rec.items.filter(
              (i) => (Number(i.takenQty) || 0) > (Number(i.targetQty) || 0)
            ).length;
            const sesuaiCount = rec.items.filter(
              (i) => (Number(i.takenQty) || 0) === (Number(i.targetQty) || 0)
            ).length;
            const hasPdf = Boolean(rec.pdfFileName || rec.pdfDataUrl || rec.pdfExternalUrl);

            return (
              <div
                key={rec.id}
                className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl"
              >
                {/* Record Card Header */}
                <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-950/60 border-b border-slate-800">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? '' : rec.id)}
                    className="flex-1 text-left space-y-1.5 cursor-pointer"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase border ${
                          rec.docCategory === 'TUG 1-10'
                            ? 'bg-amber-400/15 text-amber-300 border-amber-400/35'
                            : 'bg-teal-500/15 text-teal-300 border-teal-500/35'
                        }`}
                      >
                        {rec.docCode}
                      </span>
                      <span className="text-sm sm:text-base font-black text-white">
                        {rec.documentNumber}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-slate-800 text-slate-200 text-[11px] font-bold">
                        <Calendar className="w-3 h-3 text-amber-400" />
                        <span>Tgl Ambil: {formatDateId(rec.pickupDate)}</span>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                      <span>
                        <strong className="text-slate-300">Gudang:</strong> {rec.warehouseName}
                      </span>
                      <span>
                        <strong className="text-slate-300">Lokasi:</strong> {rec.locationName}
                      </span>
                      <span>
                        <strong className="text-slate-300">Pengambil:</strong> {rec.receiverName}
                      </span>
                      {rec.spbjNumber && (
                        <span>
                          <strong className="text-slate-300">SPBJ:</strong>{' '}
                          <span className="font-mono text-amber-300">{rec.spbjNumber}</span>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 text-[11px] font-semibold">
                        {rec.items.length} Material
                      </span>
                      {kurangCount > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-rose-500/20 border border-rose-500/35 text-rose-300 text-[11px] font-bold">
                          {kurangCount} Kurang (-)
                        </span>
                      )}
                      {lebihCount > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-cyan-500/20 border border-cyan-500/35 text-cyan-300 text-[11px] font-bold">
                          {lebihCount} Lebih (+)
                        </span>
                      )}
                      {sesuaiCount > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold">
                          {sesuaiCount} Sesuai
                        </span>
                      )}
                    </div>
                  </button>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {hasPdf ? (
                      <button
                        type="button"
                        onClick={() => handleOpenAttachedPdf(rec)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 bg-blue-600/20 hover:bg-blue-600/35 text-blue-300 border border-blue-500/35 rounded-xl text-xs font-bold cursor-pointer"
                        title={rec.pdfFileName || 'Lihat Lampiran PDF'}
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span className="max-w-[130px] truncate">
                          {rec.pdfFileName || 'Lihat PDF'}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openEditModal(rec)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5 text-blue-400" />
                        <span>+ Upload PDF</span>
                      </button>
                    )}

                    {rec.photoUrls && rec.photoUrls.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setPreviewGallery({ record: rec, activeIdx: 0 })}
                        className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-400/15 hover:bg-amber-400/25 text-amber-300 border border-amber-400/30 rounded-xl text-xs font-bold cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{rec.photoUrls.length} Foto</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleExportPickupPdf([rec], rec.docCode.toLowerCase().replace(/\s+/g, '_'))}
                      className="p-2 bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 rounded-xl cursor-pointer"
                      title="Download PDF Laporan Dokumen Ini"
                    >
                      <Download className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditModal(rec)}
                      className="p-2 bg-amber-500/15 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 rounded-xl cursor-pointer"
                      title="Edit Dokumen, PDF, Foto & Material"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(rec.id)}
                      className="p-2 bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 rounded-xl cursor-pointer"
                      title="Hapus Dokumen"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Expanded Interactive Material Table */}
                {isExpanded && (
                  <div className="p-4 sm:p-5 space-y-4">
                    {rec.notes && (
                      <div className="px-3.5 py-2 rounded-xl bg-slate-950/70 border border-slate-800 text-xs text-slate-300">
                        <strong className="text-amber-300">Catatan:</strong> {rec.notes}
                      </div>
                    )}

                    <div className="overflow-x-auto border border-slate-800 rounded-xl">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#134e4a] text-white uppercase text-[10px] font-bold">
                            <th className="px-2.5 py-2.5 text-center border-r border-slate-700 w-10">
                              NO
                            </th>
                            <th className="px-3 py-2.5 border-r border-slate-700 min-w-[210px]">
                              MATERIAL YANG DIAMBIL
                            </th>
                            <th className="px-2.5 py-2.5 text-center border-r border-slate-700 w-16">
                              SAT
                            </th>
                            <th className="px-3 py-2.5 text-right border-r border-slate-700 whitespace-nowrap">
                              SEHARUSNYA (BON)
                            </th>
                            <th className="px-3 py-2.5 text-right border-r border-slate-700 whitespace-nowrap">
                              DIAMBIL AKTUAL
                            </th>
                            <th className="px-3 py-2.5 text-right border-r border-slate-700 whitespace-nowrap">
                              SELISIH (- / +)
                            </th>
                            <th className="px-3 py-2.5 text-center border-r border-slate-700">
                              STATUS
                            </th>
                            <th className="px-3 py-2.5 border-r border-slate-700 min-w-[160px]">
                              CATATAN
                            </th>
                            <th className="px-2.5 py-2.5 text-center w-14">AKSI</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800">
                          {rec.items.map((item, idx) => {
                            const { status, label } = formatDiff(item.targetQty, item.takenQty);
                            const nameKey = `${rec.id}::${item.id}::name`;
                            const targetKey = `${rec.id}::${item.id}::target`;
                            const takenKey = `${rec.id}::${item.id}::taken`;
                            const noteKey = `${rec.id}::${item.id}::note`;

                            return (
                              <tr key={item.id} className="hover:bg-slate-800/40">
                                <td className="px-2.5 py-2 text-center font-mono text-slate-400 border-r border-slate-800">
                                  {idx + 1}
                                </td>
                                <td className="px-3 py-2 border-r border-slate-800">
                                  {editingCellKey === nameKey ? (
                                    <input
                                      type="text"
                                      autoFocus
                                      value={item.materialName}
                                      onBlur={() => setEditingCellKey(null)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === 'Escape') {
                                          setEditingCellKey(null);
                                        }
                                      }}
                                      onChange={(e) =>
                                        handleInlineItemChange(
                                          rec,
                                          item.id,
                                          'materialName',
                                          e.target.value
                                        )
                                      }
                                      className="w-full bg-slate-950 border border-teal-400 rounded px-2 py-1 text-white font-semibold focus:outline-none"
                                    />
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setEditingCellKey(nameKey)}
                                      className="text-left w-full font-semibold text-white hover:text-amber-300 cursor-pointer"
                                      title="Klik untuk edit nama material"
                                    >
                                      {item.materialName}
                                    </button>
                                  )}
                                </td>
                                <td className="px-2 py-2 text-center border-r border-slate-800">
                                  <select
                                    value={item.unit}
                                    onChange={(e) =>
                                      handleInlineItemChange(rec, item.id, 'unit', e.target.value)
                                    }
                                    className="bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-xs font-bold text-slate-200 focus:outline-none focus:border-amber-400"
                                  >
                                    {Array.from(new Set([...UNIT_OPTIONS, item.unit])).map((u) => (
                                      <option key={u} value={u}>
                                        {u}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                                <td className="px-2 py-1.5 border-r border-slate-800">
                                  {editingCellKey === targetKey ? (
                                    <input
                                      type="number"
                                      min={0}
                                      step="any"
                                      autoFocus
                                      value={item.targetQty}
                                      onBlur={() => setEditingCellKey(null)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === 'Escape') {
                                          setEditingCellKey(null);
                                        }
                                      }}
                                      onChange={(e) =>
                                        handleInlineItemChange(
                                          rec,
                                          item.id,
                                          'targetQty',
                                          e.target.value
                                        )
                                      }
                                      className="w-full min-w-[70px] text-right bg-slate-950 border border-teal-400 rounded px-2 py-1 font-mono font-bold text-white focus:outline-none"
                                    />
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setEditingCellKey(targetKey)}
                                      className="w-full text-right px-2 py-1 rounded hover:bg-slate-800 font-mono font-bold text-slate-200 cursor-pointer"
                                      title="Klik untuk edit jumlah seharusnya"
                                    >
                                      {formatNum(item.targetQty)}
                                    </button>
                                  )}
                                </td>
                                <td className="px-2 py-1.5 border-r border-slate-800 bg-amber-500/[0.03]">
                                  {editingCellKey === takenKey ? (
                                    <input
                                      type="number"
                                      min={0}
                                      step="any"
                                      autoFocus
                                      value={item.takenQty}
                                      onBlur={() => setEditingCellKey(null)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === 'Escape') {
                                          setEditingCellKey(null);
                                        }
                                      }}
                                      onChange={(e) =>
                                        handleInlineItemChange(
                                          rec,
                                          item.id,
                                          'takenQty',
                                          e.target.value
                                        )
                                      }
                                      className="w-full min-w-[70px] text-right bg-slate-950 border border-amber-400 rounded px-2 py-1 font-mono font-bold text-amber-300 focus:outline-none"
                                    />
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setEditingCellKey(takenKey)}
                                      className="w-full text-right px-2 py-1 rounded hover:bg-slate-800 font-mono font-bold text-amber-300 cursor-pointer"
                                      title="Klik untuk edit jumlah aktual diambil"
                                    >
                                      {formatNum(item.takenQty)}
                                    </button>
                                  )}
                                </td>
                                <td
                                  className={`px-3 py-2 text-right font-mono font-black border-r border-slate-800 ${
                                    status === 'KURANG'
                                      ? 'text-rose-400'
                                      : status === 'LEBIH'
                                      ? 'text-cyan-300'
                                      : 'text-emerald-400'
                                  }`}
                                >
                                  {label}
                                </td>
                                <td className="px-3 py-2 text-center border-r border-slate-800">
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                                      status === 'KURANG'
                                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/35'
                                        : status === 'LEBIH'
                                        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/35'
                                        : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
                                    }`}
                                  >
                                    {status}
                                  </span>
                                </td>
                                <td className="px-3 py-2 border-r border-slate-800">
                                  {editingCellKey === noteKey ? (
                                    <input
                                      type="text"
                                      autoFocus
                                      value={item.notes || ''}
                                      onBlur={() => setEditingCellKey(null)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === 'Escape') {
                                          setEditingCellKey(null);
                                        }
                                      }}
                                      onChange={(e) =>
                                        handleInlineItemChange(rec, item.id, 'notes', e.target.value)
                                      }
                                      className="w-full bg-slate-950 border border-teal-400 rounded px-2 py-1 text-slate-200 focus:outline-none"
                                    />
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setEditingCellKey(noteKey)}
                                      className="text-left w-full text-slate-400 hover:text-white cursor-pointer"
                                      title="Klik untuk edit catatan item"
                                    >
                                      {item.notes || '-'}
                                    </button>
                                  )}
                                </td>
                                <td className="px-2 py-2 text-center">
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteInlineRow(rec, item.id)}
                                    className="p-1.5 text-rose-400 hover:bg-rose-500/20 rounded-lg cursor-pointer"
                                    title="Hapus baris material"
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

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-400">
                        Klik kolom nama, jumlah bon, atau jumlah diambil untuk edit langsung di tabel — selisih Kurang/Lebih otomatis terhitung.
                      </span>
                      <button
                        type="button"
                        onClick={() => handleAddInlineRow(rec)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/35 rounded-xl text-xs font-bold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>+ Tambah Baris Material</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Input / Edit Pengambilan Material */}
      {isFormOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-xs">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[93vh] flex flex-col overflow-hidden">
            <div className="bg-slate-950 px-6 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ClipboardCheck className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-white text-sm sm:text-base">
                  {editingRecord
                    ? 'Edit Pengambilan Material PLN'
                    : 'Input Pengambilan Material PLN (KODE 1-7 / TUG 1-10)'}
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

            <form onSubmit={handleSubmitForm} className="p-5 sm:p-6 space-y-5 overflow-y-auto text-xs">
              {/* Jenis Dokumen & Kode */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1.5">
                    Jenis Formulir PLN *
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['KODE 1-7', 'TUG 1-10'] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          setDocCategory(cat);
                          setDocCode(cat === 'KODE 1-7' ? 'KODE 1' : 'TUG 9');
                        }}
                        className={`py-2.5 rounded-xl font-black border cursor-pointer transition-colors ${
                          docCategory === cat
                            ? 'bg-amber-400 text-slate-950 border-amber-300'
                            : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="relative">
                  <label className="block font-semibold text-slate-300 mb-1.5">
                    Tanggal Ambil Material *
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsCalendarOpen((prev) => !prev)}
                    className="w-full flex items-center justify-between bg-slate-950 border border-slate-700 hover:border-amber-400 rounded-xl px-3.5 py-2.5 text-white font-mono font-bold cursor-pointer"
                  >
                    <span>{formatDateId(pickupDate)}</span>
                    <Calendar className="w-4 h-4 text-amber-400" />
                  </button>

                  {isCalendarOpen && (
                    <div className="absolute left-0 top-full mt-2 z-50 w-72 bg-slate-950 border border-slate-700 rounded-2xl p-3.5 shadow-2xl space-y-3">
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() =>
                            setCalMonth((prev) =>
                              prev.month === 0
                                ? { year: prev.year - 1, month: 11 }
                                : { year: prev.year, month: prev.month - 1 }
                            )
                          }
                          className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="font-bold text-white text-xs">
                          {MONTH_NAMES_ID[calMonth.month]} {calMonth.year}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setCalMonth((prev) =>
                              prev.month === 11
                                ? { year: prev.year + 1, month: 0 }
                                : { year: prev.year, month: prev.month + 1 }
                            )
                          }
                          className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 cursor-pointer"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-400">
                        {WEEKDAY_NAMES_ID.map((w) => (
                          <div key={w}>{w}</div>
                        ))}
                      </div>

                      <div className="grid grid-cols-7 gap-1">
                        {calendarDays.map((day, idx) => {
                          if (!day) return <div key={`empty-${idx}`} />;
                          const iso = toIsoDate(calMonth.year, calMonth.month, day);
                          const isSelected = iso === pickupDate;
                          return (
                            <button
                              key={iso}
                              type="button"
                              onClick={() => {
                                setPickupDate(iso);
                                setIsCalendarOpen(false);
                              }}
                              className={`py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                                isSelected
                                  ? 'bg-amber-400 text-slate-950 font-black'
                                  : 'text-slate-200 hover:bg-slate-800'
                              }`}
                            >
                              {day}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex justify-between pt-2 border-t border-slate-800">
                        <button
                          type="button"
                          onClick={() => {
                            const now = new Date();
                            setPickupDate(now.toISOString().split('T')[0]);
                            setCalMonth({ year: now.getFullYear(), month: now.getMonth() });
                            setIsCalendarOpen(false);
                          }}
                          className="text-[11px] font-bold text-amber-300 hover:underline cursor-pointer"
                        >
                          Hari Ini
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsCalendarOpen(false)}
                          className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
                        >
                          Tutup
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Pilih Kode Spesifik */}
              <div>
                <label className="block font-semibold text-slate-300 mb-1.5">
                  Pilih Kode ({docCategory}) *
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {activeCodeOptions.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setDocCode(c)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        docCode === c
                          ? 'bg-teal-600 text-white border-teal-400'
                          : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              {/* Nomor Dokumen, SPBJ, Gudang, Lokasi, Pengambil */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Nomor Dokumen {docCode} *
                  </label>
                  <input
                    type="text"
                    required
                    value={documentNumber}
                    onChange={(e) => setDocumentNumber(e.target.value)}
                    placeholder="Contoh: 014/TUG-9/UP3-TUAL/2026"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-amber-300 mb-1">
                    No. SPBJ Terkoneksi (Opsional)
                  </label>
                  <select
                    value={spbjId}
                    onChange={(e) => setSpbjId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-white font-mono focus:outline-none focus:border-amber-400"
                  >
                    <option value="">-- Tanpa SPBJ / Umum --</option>
                    {spbjList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.spbjNumber} — {s.projectName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Gudang Pengambilan *
                  </label>
                  <input
                    type="text"
                    required
                    value={warehouseName}
                    onChange={(e) => setWarehouseName(e.target.value)}
                    placeholder="Contoh: Gudang PLN UP3 Tual"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Lokasi Tujuan Pekerjaan *
                  </label>
                  <input
                    type="text"
                    required
                    value={locationName}
                    onChange={(e) => setLocationName(e.target.value)}
                    placeholder="Contoh: Desa Tamangil & Hoko"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Nama Pengambil / Mandor *
                  </label>
                  <input
                    type="text"
                    required
                    value={receiverName}
                    onChange={(e) => setReceiverName(e.target.value)}
                    placeholder="Contoh: Bapak Karmin Suhartono"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Catatan Umum (Opsional)
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Keterangan tambahan pengambilan material..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              {/* Input PDF Section */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-blue-300 flex items-center gap-1.5">
                      <FileText className="w-4 h-4" />
                      <span>Input File PDF ({docCode})</span>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Unggah scan PDF TUG 1-10 / Kode 1-7 langsung dari HP/laptop atau tempel link PDF Google Drive.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      ref={pdfInputRef}
                      type="file"
                      accept="application/pdf,.pdf"
                      onChange={handlePdfFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => pdfInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload PDF</span>
                    </button>
                  </div>
                </div>

                {pdfFileName && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-blue-500/10 border border-blue-500/30">
                    <div className="flex items-center gap-2 text-blue-200 font-semibold">
                      <FileText className="w-4 h-4 shrink-0" />
                      <span className="truncate max-w-xs">{pdfFileName}</span>
                      {pdfSizeBytes && (
                        <span className="text-[10px] text-slate-400 font-mono">
                          ({Math.max(1, Math.round(pdfSizeBytes / 1024))} KB ·{' '}
                          {pdfStorageMode === 'cloud' ? 'Sync Cloud' : 'Lokal Perangkat'})
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPdfFileName('');
                        setPdfDataUrl('');
                        setPendingLargePdfDataUrl(null);
                        setPdfSizeBytes(undefined);
                        setPdfStorageMode(undefined);
                      }}
                      className="text-rose-400 hover:text-rose-300 font-bold cursor-pointer"
                    >
                      Hapus PDF
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-slate-500 shrink-0" />
                  <input
                    type="url"
                    value={pdfExternalUrl}
                    onChange={(e) => setPdfExternalUrl(e.target.value)}
                    placeholder="Atau tempel URL / link Google Drive PDF (opsional)"
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-white placeholder-slate-500 focus:outline-none focus:border-blue-400"
                  />
                </div>
              </div>

              {/* Manual Material Items Section */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-teal-300 flex items-center gap-1.5">
                      <Package className="w-4 h-4" />
                      <span>Daftar Material Yang Diambil (Isi Manual &amp; Hitung Selisih)</span>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Isi jumlah sesuai bon/target dan jumlah aktual diambil — selisih Kurang (-) atau Lebih (+) terhitung otomatis.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddFormItem}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Tambah Material</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  {formItems.map((item, idx) => {
                    const { status, label } = formatDiff(item.targetQty, item.takenQty);
                    return (
                      <div
                        key={item.id}
                        className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-400">
                            Item #{idx + 1}
                          </span>
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-black ${
                                status === 'KURANG'
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : status === 'LEBIH'
                                  ? 'bg-cyan-500/20 text-cyan-300'
                                  : 'bg-emerald-500/20 text-emerald-300'
                              }`}
                            >
                              Selisih: {label} ({status})
                            </span>
                            {formItems.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveFormItem(item.id)}
                                className="p-1 text-rose-400 hover:bg-rose-500/20 rounded cursor-pointer"
                                title="Hapus Baris"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                          <div className="sm:col-span-5">
                            <label className="block text-[10px] text-slate-400 mb-1">
                              Nama Material *
                            </label>
                            <input
                              type="text"
                              required
                              value={item.materialName}
                              onChange={(e) =>
                                handleUpdateFormItem(item.id, 'materialName', e.target.value)
                              }
                              placeholder="Contoh: Tiang Besi 12 Mtr 200 daN"
                              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-white focus:outline-none focus:border-amber-400"
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[10px] text-slate-400 mb-1">Satuan</label>
                            <select
                              value={item.unit}
                              onChange={(e) =>
                                handleUpdateFormItem(item.id, 'unit', e.target.value)
                              }
                              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-white focus:outline-none focus:border-amber-400"
                            >
                              {UNIT_OPTIONS.map((u) => (
                                <option key={u} value={u}>
                                  {u}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[10px] text-slate-400 mb-1">
                              Seharusnya (Bon)
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={item.targetQty}
                              onChange={(e) =>
                                handleUpdateFormItem(
                                  item.id,
                                  'targetQty',
                                  Math.max(0, Number(e.target.value) || 0)
                                )
                              }
                              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-right font-mono text-white focus:outline-none focus:border-teal-400"
                            />
                          </div>

                          <div className="sm:col-span-3">
                            <label className="block text-[10px] text-amber-300 font-bold mb-1">
                              Diambil Aktual
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={item.takenQty}
                              onChange={(e) =>
                                handleUpdateFormItem(
                                  item.id,
                                  'takenQty',
                                  Math.max(0, Number(e.target.value) || 0)
                                )
                              }
                              className="w-full bg-slate-950 border border-amber-500/40 rounded-lg px-2.5 py-1.5 text-right font-mono font-bold text-amber-300 focus:outline-none focus:border-amber-400"
                            />
                          </div>
                        </div>

                        <div>
                          <input
                            type="text"
                            value={item.notes || ''}
                            onChange={(e) => handleUpdateFormItem(item.id, 'notes', e.target.value)}
                            placeholder="Catatan selisih item (contoh: Kurang 2 btg diambil susulan)"
                            className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-300 placeholder-slate-500 focus:outline-none focus:border-teal-400"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Photo Evidence Section */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-amber-300 flex items-center gap-1.5">
                      <Camera className="w-4 h-4" />
                      <span>Foto Bukti Pengambilan Material ({photoUrls.length}/6)</span>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Unggah foto material, muat truk, atau tanda terima gudang (ikut tercetak di PDF).
                    </p>
                  </div>
                  <div>
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      disabled={isProcessingMedia || photoUrls.length >= 6}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-400 hover:bg-amber-500 disabled:opacity-50 text-slate-950 font-black rounded-xl cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>Upload Foto</span>
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={photoUrlInput}
                    onChange={(e) => setPhotoUrlInput(e.target.value)}
                    placeholder="Atau tempel URL foto bukti (https://...)"
                    className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    onClick={handleAddPhotoUrl}
                    className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-lg cursor-pointer"
                  >
                    + URL
                  </button>
                </div>

                {photoUrls.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
                    {photoUrls.map((url, idx) => (
                      <div
                        key={idx}
                        className="relative group border border-slate-800 rounded-xl overflow-hidden bg-slate-900 p-1.5"
                      >
                        <img
                          src={url}
                          alt={`Foto ${idx + 1}`}
                          className="w-full h-28 object-contain rounded-lg bg-slate-950"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setPhotoUrls((prev) => prev.filter((_, pIdx) => pIdx !== idx))
                          }
                          className="absolute top-2.5 right-2.5 p-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg shadow cursor-pointer"
                          title="Hapus Foto"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isProcessingMedia}
                  className="px-5 py-2.5 bg-amber-400 hover:bg-amber-500 text-slate-950 font-black rounded-xl cursor-pointer"
                >
                  {editingRecord ? 'Simpan Perubahan' : 'Simpan Pengambilan Material'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Preview Attached PDF */}
      {viewingPdfRecord && (
        <div className="fixed inset-0 z-[70] bg-slate-950/90 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="bg-slate-950 px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileText className="w-5 h-5 text-blue-400 shrink-0" />
                <div className="min-w-0">
                  <div className="font-bold text-white text-sm truncate">
                    {viewingPdfRecord.record.pdfFileName || viewingPdfRecord.record.documentNumber}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {viewingPdfRecord.record.docCode} · Tgl Ambil:{' '}
                    {formatDateId(viewingPdfRecord.record.pickupDate)}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const targetName =
                      viewingPdfRecord.record.pdfFileName || `${viewingPdfRecord.record.docCode}.pdf`;
                    const { isMobileOrAndroid } = detectAndroidEnvironment();
                    if (!viewingPdfRecord.isHttpUrl && isMobileOrAndroid) {
                      try {
                        const resp = await fetch(viewingPdfRecord.resolvedUrl);
                        const blob = await resp.blob();
                        const res = await exportBlobCrossPlatform(blob, targetName);
                        setReadyPdf((prev) => {
                          if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
                          return res;
                        });
                        if (res.needsManualFallback) {
                          setShowPdfOptionsModal(true);
                        } else {
                          notify('Lampiran PDF berhasil diunduh.');
                        }
                        return;
                      } catch {
                        // fall back to anchor
                      }
                    }
                    triggerAnchorDownload(viewingPdfRecord.resolvedUrl, targetName);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!viewingPdfRecord.isHttpUrl && viewingPdfRecord.resolvedUrl.startsWith('blob:')) {
                      URL.revokeObjectURL(viewingPdfRecord.resolvedUrl);
                    }
                    setViewingPdfRecord(null);
                  }}
                  className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-white min-h-[70vh]">
              <iframe
                title="Lampiran PDF Pengambilan Material"
                src={viewingPdfRecord.resolvedUrl}
                className="w-full h-[75vh]"
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal: Photo Gallery Lightbox */}
      {previewGallery && (
        <div className="fixed inset-0 z-[70] bg-slate-950/90 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-3xl overflow-hidden shadow-2xl">
            <div className="bg-slate-950 px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
              <div>
                <div className="font-bold text-white text-sm">
                  Foto Bukti — {previewGallery.record.docCode} ({previewGallery.record.documentNumber})
                </div>
                <div className="text-[11px] text-slate-400">
                  Foto {previewGallery.activeIdx + 1} dari {previewGallery.record.photoUrls.length} ·{' '}
                  {formatDateId(previewGallery.record.pickupDate)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewGallery(null)}
                className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 bg-slate-950 flex items-center justify-center min-h-[340px] max-h-[70vh]">
              <img
                src={previewGallery.record.photoUrls[previewGallery.activeIdx]}
                alt="Bukti Pengambilan"
                className="max-w-full max-h-[64vh] object-contain rounded-xl"
              />
            </div>
            {previewGallery.record.photoUrls.length > 1 && (
              <div className="p-3 bg-slate-900 border-t border-slate-800 flex items-center justify-center gap-2 overflow-x-auto">
                {previewGallery.record.photoUrls.map((url, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setPreviewGallery({ ...previewGallery, activeIdx: idx })}
                    className={`w-14 h-14 rounded-lg overflow-hidden border-2 cursor-pointer shrink-0 ${
                      previewGallery.activeIdx === idx ? 'border-amber-400' : 'border-slate-700'
                    }`}
                  >
                    <img src={url} alt={`Thumb ${idx + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: Confirm Delete Record */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-[65] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 rounded-2xl max-w-sm w-full p-6 border border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center gap-2.5 text-rose-400">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="text-base font-bold text-white">Hapus Dokumen Pengambilan?</h3>
            </div>
            <p className="text-xs text-slate-400">
              Seluruh daftar material, lampiran PDF, dan foto bukti pada dokumen ini akan dihapus.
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
                onClick={async () => {
                  await deleteLocalPdf(confirmDeleteId);
                  onDeletePickup(confirmDeleteId);
                  setConfirmDeleteId(null);
                  notify('Dokumen pengambilan material dihapus.');
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Android / Mobile Download & Share PDF Report */}
      {showPdfOptionsModal && readyPdf && (
        <div className="fixed inset-0 z-[70] bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-xl p-5 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-400/30 flex items-center justify-center text-amber-400 shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-white">
                    PDF Pengambilan Material Siap
                  </h3>
                  <p className="text-[11px] text-slate-400 font-mono break-all">
                    {readyPdf.filename} · {Math.max(1, Math.round(readyPdf.sizeBytes / 1024))} KB
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPdfOptionsModal(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              {readyPdf.httpDownloadUrl && (
                <a
                  href={readyPdf.httpDownloadUrl}
                  download={readyPdf.filename}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm rounded-xl text-center"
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
                  onClick={() => sharePdfFile(readyPdf.file, readyPdf.filename)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm rounded-xl cursor-pointer"
                >
                  <Share2 className="w-4 h-4 shrink-0" />
                  <span>Bagikan / Simpan ke Files, WhatsApp, Drive</span>
                </button>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowInlineExportPreview((prev) => !prev)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 font-bold text-xs rounded-xl cursor-pointer"
                >
                  <Eye className="w-4 h-4 shrink-0" />
                  <span>{showInlineExportPreview ? 'Tutup Preview' : 'Lihat Preview PDF'}</span>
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

            {showInlineExportPreview && (
              <div className="border border-slate-700 rounded-xl overflow-hidden bg-white">
                <iframe
                  title="Preview PDF Laporan Pengambilan"
                  src={readyPdf.httpInlineUrl || readyPdf.blobUrl}
                  className="w-full h-96"
                />
              </div>
            )}

            <div className="flex justify-end pt-1 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowPdfOptionsModal(false)}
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
