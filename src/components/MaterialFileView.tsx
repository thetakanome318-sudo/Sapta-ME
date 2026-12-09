import React, { useMemo, useRef, useState } from 'react';
import {
  FileText,
  Image as ImageIcon,
  Upload,
  Search,
  Download,
  Eye,
  Trash2,
  FolderOpen,
  Plus,
  X,
  CheckCircle2,
  AlertCircle,
  Share2,
  Link2,
  Pencil,
  FileCheck2,
  Cloud,
  HardDrive,
} from 'lucide-react';
import {
  MaterialFileCategory,
  MaterialFileRecord,
  SpbjContract,
  UserAccount,
} from '../types';
import {
  detectAndroidEnvironment,
  exportBlobCrossPlatform,
  PdfExportResult,
  sharePdfFile,
  triggerHttpDirectDownload,
} from '../utils/pdfDownload';
import { deleteLocalPdf, getLocalPdf, saveLocalPdf } from '../utils/localPdfStore';

interface MaterialFileViewProps {
  files: MaterialFileRecord[];
  spbjList: SpbjContract[];
  currentUser?: UserAccount | null;
  onUpsertFile: (record: MaterialFileRecord) => void;
  onDeleteFile: (id: string) => void;
}

const FILE_CATEGORIES: MaterialFileCategory[] = [
  'Surat Jalan / Pengantar',
  'Bon Material (KODE / TUG)',
  'Daftar Material / BOQ',
  'Foto Material Lapangan',
  'Berita Acara / BAST',
  'Lainnya',
];

const formatDateId = (isoDate: string): string => {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return isoDate;
};

const formatBytes = (bytes?: number): string => {
  const n = Number(bytes) || 0;
  if (n <= 0) return '-';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
};

async function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file'));
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Format file tidak valid'));
      }
    };
    reader.readAsDataURL(file);
  });
}

async function compressImageToJpgDataUrl(
  file: File,
  maxDim = 1600,
  quality = 0.8
): Promise<{ dataUrl: string; sizeBytes: number }> {
  const raw = await readFileAsDataUrl(file);
  return new Promise((resolve) => {
    const img = new Image();
    img.onerror = () => resolve({ dataUrl: raw, sizeBytes: file.size });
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
        resolve({ dataUrl: raw, sizeBytes: file.size });
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      let out = canvas.toDataURL('image/jpeg', quality);
      if (out.length > 620000) {
        out = canvas.toDataURL('image/jpeg', 0.62);
      }
      if (out.length > 620000) {
        const smallCanvas = document.createElement('canvas');
        const scale = 0.72;
        smallCanvas.width = Math.round(width * scale);
        smallCanvas.height = Math.round(height * scale);
        const sctx = smallCanvas.getContext('2d');
        if (sctx) {
          sctx.fillStyle = '#ffffff';
          sctx.fillRect(0, 0, smallCanvas.width, smallCanvas.height);
          sctx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
          out = smallCanvas.toDataURL('image/jpeg', 0.6);
        }
      }

      const estimatedBytes = Math.round((out.length * 3) / 4);
      resolve({ dataUrl: out, sizeBytes: estimatedBytes });
    };
    img.src = raw;
  });
}

async function dataUrlToBlob(dataUrl: string, fallbackMime: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  if (blob.type) return blob;
  return new Blob([blob], { type: fallbackMime });
}

interface PendingImportDraft {
  tempId: string;
  title: string;
  fileName: string;
  fileType: 'pdf' | 'jpg';
  mimeType: string;
  fileSizeBytes: number;
  dataUrl: string;
  storageMode: 'cloud' | 'local';
}

export const MaterialFileView: React.FC<MaterialFileViewProps> = ({
  files,
  spbjList,
  currentUser,
  onUpsertFile,
  onDeleteFile,
}) => {
  const [selectedSpbjId, setSelectedSpbjId] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'pdf' | 'jpg'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusNotice, setStatusNotice] = useState<{
    message: string;
    tone: 'success' | 'error';
  } | null>(null);

  // Import / Edit modal state
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<MaterialFileRecord | null>(null);
  const [formSpbjId, setFormSpbjId] = useState<string>('');
  const [formCategory, setFormCategory] = useState<MaterialFileCategory>('Surat Jalan / Pengantar');
  const [formDate, setFormDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [formNotes, setFormNotes] = useState<string>('');
  const [formExternalUrl, setFormExternalUrl] = useState<string>('');
  const [formExternalTitle, setFormExternalTitle] = useState<string>('');
  const [formExternalType, setFormExternalType] = useState<'pdf' | 'jpg'>('pdf');
  const [pendingDrafts, setPendingDrafts] = useState<PendingImportDraft[]>([]);
  const [isProcessingFiles, setIsProcessingFiles] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Preview & Download state
  const [previewState, setPreviewState] = useState<{
    record: MaterialFileRecord;
    resolvedUrl: string;
    isHttpUrl: boolean;
  } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [readyDownload, setReadyDownload] = useState<PdfExportResult | null>(null);
  const [showDownloadFallbackModal, setShowDownloadFallbackModal] = useState(false);
  const [isDownloadingId, setIsDownloadingId] = useState<string | null>(null);

  const notify = (message: string, tone: 'success' | 'error' = 'success') => {
    setStatusNotice({ message, tone });
    setTimeout(() => {
      setStatusNotice((prev) => (prev?.message === message ? null : prev));
    }, 3600);
  };

  const sortedSpbjList = useMemo(() => {
    return [...spbjList].sort((a, b) =>
      (a.spbjNumber || '').localeCompare(b.spbjNumber || '')
    );
  }, [spbjList]);

  const spbjMap = useMemo(() => {
    const map = new Map<string, SpbjContract>();
    spbjList.forEach((s) => map.set(s.id, s));
    return map;
  }, [spbjList]);

  const countsBySpbj = useMemo(() => {
    const counts = new Map<string, { total: number; pdf: number; jpg: number }>();
    files.forEach((f) => {
      const key = f.spbjId || 'UNASSIGNED';
      const cur = counts.get(key) || { total: 0, pdf: 0, jpg: 0 };
      cur.total += 1;
      if (f.fileType === 'pdf') cur.pdf += 1;
      else cur.jpg += 1;
      counts.set(key, cur);
    });
    return counts;
  }, [files]);

  const filteredFiles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return [...files]
      .filter((f) => {
        if (selectedSpbjId !== 'ALL' && f.spbjId !== selectedSpbjId) return false;
        if (typeFilter !== 'ALL' && f.fileType !== typeFilter) return false;
        if (categoryFilter !== 'ALL' && f.category !== categoryFilter) return false;
        if (!q) return true;
        return (
          f.title.toLowerCase().includes(q) ||
          f.fileName.toLowerCase().includes(q) ||
          (f.spbjNumber || '').toLowerCase().includes(q) ||
          (f.projectName || '').toLowerCase().includes(q) ||
          (f.up3Name || '').toLowerCase().includes(q) ||
          (f.notes || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const dCmp = (b.uploadedDate || '').localeCompare(a.uploadedDate || '');
        if (dCmp !== 0) return dCmp;
        return (b.updatedAt || '').localeCompare(a.updatedAt || '');
      });
  }, [files, selectedSpbjId, typeFilter, categoryFilter, searchTerm]);

  const groupedBySpbj = useMemo(() => {
    const groups = new Map<
      string,
      {
        spbjId: string;
        spbjNumber: string;
        projectName: string;
        up3Name: string;
        items: MaterialFileRecord[];
      }
    >();

    filteredFiles.forEach((f) => {
      const spbj = spbjMap.get(f.spbjId);
      const key = f.spbjId || 'UNASSIGNED';
      if (!groups.has(key)) {
        groups.set(key, {
          spbjId: key,
          spbjNumber: spbj?.spbjNumber || f.spbjNumber || 'Tanpa Nomor SPBJ',
          projectName: spbj?.projectName || f.projectName || 'Dokumen Umum Material',
          up3Name: spbj?.up3Name || f.up3Name || '-',
          items: [],
        });
      }
      groups.get(key)!.items.push(f);
    });

    return Array.from(groups.values());
  }, [filteredFiles, spbjMap]);

  const kpiStats = useMemo(() => {
    const pdfCount = files.filter((f) => f.fileType === 'pdf').length;
    const jpgCount = files.filter((f) => f.fileType === 'jpg').length;
    const spbjWithFiles = new Set(files.map((f) => f.spbjId).filter(Boolean)).size;
    return {
      total: files.length,
      pdfCount,
      jpgCount,
      spbjWithFiles,
    };
  }, [files]);

  const openImportModal = (presetSpbjId?: string) => {
    setEditingRecord(null);
    const initialSpbj =
      presetSpbjId && presetSpbjId !== 'ALL'
        ? presetSpbjId
        : selectedSpbjId !== 'ALL'
        ? selectedSpbjId
        : sortedSpbjList[0]?.id || 'UNASSIGNED';
    setFormSpbjId(initialSpbj);
    setFormCategory('Surat Jalan / Pengantar');
    setFormDate(new Date().toISOString().split('T')[0]);
    setFormNotes('');
    setFormExternalUrl('');
    setFormExternalTitle('');
    setFormExternalType('pdf');
    setPendingDrafts([]);
    setIsImportOpen(true);
  };

  const openEditModal = (record: MaterialFileRecord) => {
    setEditingRecord(record);
    setFormSpbjId(record.spbjId || sortedSpbjList[0]?.id || 'UNASSIGNED');
    setFormCategory(record.category || 'Lainnya');
    setFormDate(record.uploadedDate || new Date().toISOString().split('T')[0]);
    setFormNotes(record.notes || '');
    setFormExternalUrl(record.externalUrl || '');
    setFormExternalTitle(record.title || '');
    setFormExternalType(record.fileType);
    setPendingDrafts([]);
    setIsImportOpen(true);
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    if (selected.length === 0) return;

    setIsProcessingFiles(true);
    const addedDrafts: PendingImportDraft[] = [];
    let skippedCount = 0;

    try {
      for (const file of selected) {
        const lowerName = file.name.toLowerCase();
        const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
        const isImage =
          file.type === 'image/jpeg' ||
          file.type === 'image/jpg' ||
          file.type === 'image/png' ||
          lowerName.endsWith('.jpg') ||
          lowerName.endsWith('.jpeg') ||
          lowerName.endsWith('.png');

        if (!isPdf && !isImage) {
          skippedCount += 1;
          continue;
        }

        const baseTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();

        if (isPdf) {
          const dataUrl = await readFileAsDataUrl(file);
          const fitsCloud = dataUrl.length <= 680000;
          addedDrafts.push({
            tempId: `DFT-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            title: baseTitle || file.name,
            fileName: file.name,
            fileType: 'pdf',
            mimeType: 'application/pdf',
            fileSizeBytes: file.size,
            dataUrl,
            storageMode: fitsCloud ? 'cloud' : 'local',
          });
        } else {
          const compressed = await compressImageToJpgDataUrl(file);
          const normalizedName = lowerName.endsWith('.png')
            ? file.name.replace(/\.png$/i, '.jpg')
            : file.name;
          const fitsCloud = compressed.dataUrl.length <= 680000;
          addedDrafts.push({
            tempId: `DFT-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            title: baseTitle || normalizedName,
            fileName: normalizedName,
            fileType: 'jpg',
            mimeType: 'image/jpeg',
            fileSizeBytes: compressed.sizeBytes,
            dataUrl: compressed.dataUrl,
            storageMode: fitsCloud ? 'cloud' : 'local',
          });
        }
      }

      if (addedDrafts.length > 0) {
        setPendingDrafts((prev) => [...prev, ...addedDrafts]);
        notify(
          `${addedDrafts.length} file siap disimpan${
            skippedCount > 0 ? ` (${skippedCount} file selain PDF/JPG dilewati)` : ''
          }.`
        );
      } else if (skippedCount > 0) {
        notify('Hanya file berformat PDF (.pdf) atau JPG (.jpg/.jpeg/.png) yang didukung.', 'error');
      }
    } catch {
      notify('Gagal memproses file yang dipilih.', 'error');
    } finally {
      setIsProcessingFiles(false);
      e.target.value = '';
    }
  };

  const handleSaveImport = async (e: React.FormEvent) => {
    e.preventDefault();
    const spbj = spbjMap.get(formSpbjId);
    const nowDate = new Date().toISOString().split('T')[0];

    if (editingRecord) {
      if (!formExternalTitle.trim()) {
        notify('Judul file tidak boleh kosong.', 'error');
        return;
      }
      setIsSaving(true);
      try {
        const updated: MaterialFileRecord = {
          ...editingRecord,
          spbjId: spbj?.id || formSpbjId || 'UNASSIGNED',
          spbjNumber: spbj?.spbjNumber || editingRecord.spbjNumber,
          projectName: spbj?.projectName || editingRecord.projectName,
          up3Name: spbj?.up3Name || editingRecord.up3Name,
          title: formExternalTitle.trim(),
          category: formCategory,
          uploadedDate: formDate || editingRecord.uploadedDate,
          notes: formNotes.trim() || undefined,
          externalUrl: formExternalUrl.trim() || undefined,
          updatedAt: nowDate,
        };
        onUpsertFile(updated);
        setIsImportOpen(false);
        notify(`File "${updated.title}" diperbarui.`);
      } finally {
        setIsSaving(false);
      }
      return;
    }

    const trimmedUrl = formExternalUrl.trim();
    if (pendingDrafts.length === 0 && !trimmedUrl) {
      notify('Pilih minimal 1 file PDF atau JPG (atau isi URL link file).', 'error');
      return;
    }

    setIsSaving(true);
    try {
      let savedCount = 0;

      for (const draft of pendingDrafts) {
        const id = `MF-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
        if (draft.storageMode === 'local') {
          await saveLocalPdf(id, draft.dataUrl);
        }
        const rec: MaterialFileRecord = {
          id,
          spbjId: spbj?.id || formSpbjId || 'UNASSIGNED',
          spbjNumber: spbj?.spbjNumber,
          projectName: spbj?.projectName,
          up3Name: spbj?.up3Name,
          title: (draft.title || draft.fileName).trim(),
          category: formCategory,
          fileName: draft.fileName,
          fileType: draft.fileType,
          mimeType: draft.mimeType,
          fileSizeBytes: draft.fileSizeBytes,
          fileDataUrl: draft.storageMode === 'cloud' ? draft.dataUrl : undefined,
          storageMode: draft.storageMode,
          uploadedDate: formDate || nowDate,
          uploadedBy: currentUser?.name || 'Admin',
          notes: formNotes.trim() || undefined,
          updatedAt: nowDate,
        };
        onUpsertFile(rec);
        savedCount += 1;
      }

      if (trimmedUrl) {
        const id = `MF-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
        const urlTitle =
          formExternalTitle.trim() ||
          `Lampiran ${formExternalType.toUpperCase()} (${spbj?.spbjNumber || 'Material'})`;
        const rec: MaterialFileRecord = {
          id,
          spbjId: spbj?.id || formSpbjId || 'UNASSIGNED',
          spbjNumber: spbj?.spbjNumber,
          projectName: spbj?.projectName,
          up3Name: spbj?.up3Name,
          title: urlTitle,
          category: formCategory,
          fileName: `${urlTitle.replace(/[^a-zA-Z0-9._-]+/g, '_')}.${formExternalType}`,
          fileType: formExternalType,
          mimeType: formExternalType === 'jpg' ? 'image/jpeg' : 'application/pdf',
          externalUrl: trimmedUrl,
          storageMode: 'url',
          uploadedDate: formDate || nowDate,
          uploadedBy: currentUser?.name || 'Admin',
          notes: formNotes.trim() || undefined,
          updatedAt: nowDate,
        };
        onUpsertFile(rec);
        savedCount += 1;
      }

      if (spbj?.id) {
        setSelectedSpbjId(spbj.id);
      }
      setIsImportOpen(false);
      notify(`${savedCount} file material berhasil diimport ke SPBJ.`);
    } finally {
      setIsSaving(false);
    }
  };

  const resolveFileData = async (
    record: MaterialFileRecord
  ): Promise<{ dataUrl?: string; httpUrl?: string } | null> => {
    if (record.fileDataUrl) {
      return { dataUrl: record.fileDataUrl };
    }
    if (record.storageMode === 'local') {
      const local = await getLocalPdf(record.id);
      if (local) return { dataUrl: local };
    }
    if (record.externalUrl) {
      return { httpUrl: record.externalUrl };
    }
    return null;
  };

  const handleOpenPreview = async (record: MaterialFileRecord) => {
    const resolved = await resolveFileData(record);
    if (!resolved) {
      notify('File tersimpan lokal di perangkat pengunggah sebelumnya atau tidak ditemukan.', 'error');
      return;
    }

    if (resolved.dataUrl) {
      try {
        const blob = await dataUrlToBlob(resolved.dataUrl, record.mimeType);
        const blobUrl = URL.createObjectURL(blob);
        setPreviewState({ record, resolvedUrl: blobUrl, isHttpUrl: false });
        return;
      } catch {
        setPreviewState({ record, resolvedUrl: resolved.dataUrl, isHttpUrl: false });
        return;
      }
    }

    if (resolved.httpUrl) {
      setPreviewState({ record, resolvedUrl: resolved.httpUrl, isHttpUrl: true });
    }
  };

  const handleDownloadFile = async (record: MaterialFileRecord) => {
    setIsDownloadingId(record.id);
    try {
      const resolved = await resolveFileData(record);
      if (!resolved) {
        notify('File tidak tersedia untuk diunduh di perangkat ini.', 'error');
        return;
      }

      if (resolved.httpUrl && !resolved.dataUrl) {
        const { isWebView } = detectAndroidEnvironment();
        triggerHttpDirectDownload(resolved.httpUrl, {
          isWebView,
          filename: record.fileName,
        });
        notify(`Mengunduh ${record.fileName}...`);
        return;
      }

      if (resolved.dataUrl) {
        const blob = await dataUrlToBlob(resolved.dataUrl, record.mimeType);
        const result = await exportBlobCrossPlatform(blob, record.fileName, {
          suppressGlobalSheet: true,
        });
        setReadyDownload((prev) => {
          if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
          return result;
        });
        if (result.needsManualFallback) {
          setShowDownloadFallbackModal(true);
          notify(`${record.fileName} siap diunduh / dibagikan.`);
        } else {
          notify(`${record.fileName} berhasil diunduh.`);
        }
      }
    } catch (err) {
      console.error('Download Material File failed:', err);
      notify('Gagal mengunduh file.', 'error');
    } finally {
      setIsDownloadingId(null);
    }
  };

  const handleConfirmDelete = async (record: MaterialFileRecord) => {
    if (record.storageMode === 'local') {
      await deleteLocalPdf(record.id);
    }
    onDeleteFile(record.id);
    setConfirmDeleteId(null);
    notify(`File "${record.title}" dihapus.`);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Toast Notification */}
      {statusNotice && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-3 px-4 py-2.5 rounded-xl shadow-xl text-xs font-bold text-white ${
            statusNotice.tone === 'error' ? 'bg-rose-600' : 'bg-emerald-600'
          }`}
        >
          {statusNotice.tone === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{statusNotice.message}</span>
        </div>
      )}

      {/* Workspace Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Alokasi Material · Arsip Dokumen Per SPBJ
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              FILE MATERIAL (Import PDF &amp; JPG per SPBJ)
            </h1>
            <p className="text-slate-600 dark:text-slate-400 text-xs sm:text-sm max-w-2xl">
              Kelola dan import dokumen material berformat PDF maupun foto/scan JPG untuk masing-masing kontrak SPBJ, lengkap dengan pratinjau dan unduhan langsung.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => openImportModal()}
              className="app-accent-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-sm cursor-pointer whitespace-nowrap shrink-0"
            >
              <Upload className="w-4 h-4 shrink-0" />
              <span>Import PDF / JPG</span>
            </button>
          </div>
        </div>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0">
            <FolderOpen className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total File Material</div>
            <div className="text-xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
              {kpiStats.total}
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-rose-500/10 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Dokumen PDF</div>
            <div className="text-xl font-bold text-rose-600 dark:text-rose-400 font-mono tabular-nums">
              {kpiStats.pdfCount}
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-sky-500/10 flex items-center justify-center text-sky-600 dark:text-sky-400 shrink-0">
            <ImageIcon className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Gambar / Scan JPG</div>
            <div className="text-xl font-bold text-sky-600 dark:text-sky-400 font-mono tabular-nums">
              {kpiStats.jpgCount}
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
            <FileCheck2 className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">SPBJ Terlampir</div>
            <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
              {kpiStats.spbjWithFiles} / {spbjList.length}
            </div>
          </div>
        </div>
      </div>

      {/* SPBJ Selector Strip + Search & Filters */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari judul file, nama file PDF/JPG, nomor SPBJ, atau UP3..."
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedSpbjId}
              onChange={(e) => setSelectedSpbjId(e.target.value)}
              className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 max-w-xs truncate focus:outline-none focus:border-amber-500"
            >
              <option value="ALL">Semua SPBJ ({files.length} file)</option>
              {sortedSpbjList.map((spbj) => {
                const count = countsBySpbj.get(spbj.id)?.total || 0;
                return (
                  <option key={spbj.id} value={spbj.id}>
                    {spbj.spbjNumber} — {spbj.projectName.slice(0, 40)} ({count})
                  </option>
                );
              })}
            </select>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold">
              {(['ALL', 'pdf', 'jpg'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    typeFilter === t
                      ? 'bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950 font-bold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {t === 'ALL' ? 'Semua Format' : t.toUpperCase()}
                </button>
              ))}
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-amber-500"
            >
              <option value="ALL">Semua Kategori</option>
              {FILE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Quick SPBJ Chips / Switcher */}
        {sortedSpbjList.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedSpbjId('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedSpbjId === 'ALL'
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-amber-400 dark:text-slate-950 dark:border-amber-400'
                  : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Semua SPBJ · {files.length}
            </button>
            {sortedSpbjList.map((spbj) => {
              const stat = countsBySpbj.get(spbj.id);
              const isSelected = selectedSpbjId === spbj.id;
              return (
                <button
                  key={spbj.id}
                  type="button"
                  onClick={() => setSelectedSpbjId(spbj.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-amber-400 dark:text-slate-950 dark:border-amber-400'
                      : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="font-mono">{spbj.spbjNumber.split('/')[0]}</span>
                  <span className="mx-1 opacity-60">·</span>
                  <span>{stat?.total || 0} file</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Grouped File List per SPBJ */}
      {groupedBySpbj.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
            <FolderOpen className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Belum Ada File Material pada Filter Ini
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Import dokumen PDF (Surat Jalan, Bon TUG/Kode, Daftar Material) atau foto/scan JPG untuk menyimpannya per SPBJ.
            </p>
          </div>
          <div>
            <button
              type="button"
              onClick={() => openImportModal(selectedSpbjId)}
              className="app-accent-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Import PDF / JPG Sekarang</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {groupedBySpbj.map((group) => {
            const pdfTotal = group.items.filter((i) => i.fileType === 'pdf').length;
            const jpgTotal = group.items.filter((i) => i.fileType === 'jpg').length;
            return (
              <section
                key={group.spbjId}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden"
              >
                {/* SPBJ Group Header */}
                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-bold text-slate-800 dark:text-amber-300">
                        {group.spbjNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{group.up3Name}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {pdfTotal} PDF / {jpgTotal} JPG
                      </span>
                    </div>
                    <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                      {group.projectName}
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={() => openImportModal(group.spbjId)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-amber-400 dark:hover:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Import ke SPBJ Ini</span>
                  </button>
                </div>

                {/* Files Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-slate-50/40 dark:bg-slate-950/30">
                        <th className="py-3 px-4 font-semibold w-10 text-center">No</th>
                        <th className="py-3 px-4 font-semibold">Judul &amp; Nama File</th>
                        <th className="py-3 px-4 font-semibold">Kategori</th>
                        <th className="py-3 px-4 font-semibold text-center">Format</th>
                        <th className="py-3 px-4 font-semibold text-right">Ukuran</th>
                        <th className="py-3 px-4 font-semibold text-center">Tanggal</th>
                        <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {group.items.map((item, idx) => (
                        <tr
                          key={item.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-3 px-4 text-center font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {idx + 1}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-start gap-3">
                              {item.fileType === 'jpg' && item.fileDataUrl ? (
                                <button
                                  type="button"
                                  onClick={() => handleOpenPreview(item)}
                                  className="w-11 h-11 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0 cursor-pointer bg-slate-100 dark:bg-slate-800"
                                  title="Pratinjau Gambar"
                                >
                                  <img
                                    src={item.fileDataUrl}
                                    alt={item.title}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleOpenPreview(item)}
                                  className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 border cursor-pointer ${
                                    item.fileType === 'pdf'
                                      ? 'bg-rose-500/10 border-rose-500/20 text-rose-600 dark:text-rose-400'
                                      : 'bg-sky-500/10 border-sky-500/20 text-sky-600 dark:text-sky-400'
                                  }`}
                                  title="Pratinjau File"
                                >
                                  {item.fileType === 'pdf' ? (
                                    <FileText className="w-5 h-5" />
                                  ) : (
                                    <ImageIcon className="w-5 h-5" />
                                  )}
                                </button>
                              )}

                              <div className="min-w-0 space-y-0.5">
                                <button
                                  type="button"
                                  onClick={() => handleOpenPreview(item)}
                                  className="font-bold text-slate-900 dark:text-white hover:underline text-left block truncate max-w-xs sm:max-w-md cursor-pointer"
                                >
                                  {item.title}
                                </button>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                                  <span className="font-mono truncate max-w-[220px]">
                                    {item.fileName}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="inline-flex items-center gap-1">
                                    {item.storageMode === 'cloud' ? (
                                      <>
                                        <Cloud className="w-3 h-3 text-emerald-500" />
                                        <span>Cloud</span>
                                      </>
                                    ) : item.storageMode === 'local' ? (
                                      <>
                                        <HardDrive className="w-3 h-3 text-amber-500" />
                                        <span>Lokal</span>
                                      </>
                                    ) : (
                                      <>
                                        <Link2 className="w-3 h-3 text-sky-500" />
                                        <span>Link</span>
                                      </>
                                    )}
                                  </span>
                                  {item.uploadedBy && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>{item.uploadedBy}</span>
                                    </>
                                  )}
                                </div>
                                {item.notes && (
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400 italic truncate max-w-md">
                                    {item.notes}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {item.category}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span
                              className={`font-mono font-bold text-[11px] ${
                                item.fileType === 'pdf'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-sky-600 dark:text-sky-400'
                              }`}
                            >
                              {item.fileType.toUpperCase()}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            {formatBytes(item.fileSizeBytes)}
                          </td>
                          <td className="py-3 px-4 text-center font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            {formatDateId(item.uploadedDate)}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenPreview(item)}
                                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                title="Lihat / Preview"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadFile(item)}
                                disabled={isDownloadingId === item.id}
                                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 disabled:opacity-50 cursor-pointer"
                                title="Download File"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                title="Edit Info File"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>

                              {confirmDeleteId === item.id ? (
                                <div className="flex items-center gap-1 ml-1">
                                  <button
                                    type="button"
                                    onClick={() => handleConfirmDelete(item)}
                                    className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                                  >
                                    Hapus
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 text-[11px] font-semibold cursor-pointer"
                                  >
                                    Batal
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(item.id)}
                                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                  title="Hapus File"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Import / Edit File Material Modal */}
      {isImportOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {editingRecord ? 'Edit Informasi File Material' : 'Import File Material (PDF / JPG) per SPBJ'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Pilih SPBJ tujuan lalu unggah satu atau beberapa file PDF atau JPG.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsImportOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveImport} className="p-5 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Pilih SPBJ Pekerjaan
                  </label>
                  <select
                    value={formSpbjId}
                    onChange={(e) => setFormSpbjId(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                  >
                    {sortedSpbjList.length === 0 && (
                      <option value="UNASSIGNED">Dokumen Umum Material (Belum Ada SPBJ)</option>
                    )}
                    {sortedSpbjList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.spbjNumber} — {s.projectName} ({s.up3Name})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Kategori File Material
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as MaterialFileCategory)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                  >
                    {FILE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Tanggal Dokumen / Upload
                  </label>
                  <input
                    type="date"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2.5 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              {editingRecord ? (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Judul Dokumen
                    </label>
                    <input
                      type="text"
                      value={formExternalTitle}
                      onChange={(e) => setFormExternalTitle(e.target.value)}
                      required
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  {editingRecord.storageMode === 'url' && (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                        URL File (PDF / JPG)
                      </label>
                      <input
                        type="url"
                        value={formExternalUrl}
                        onChange={(e) => setFormExternalUrl(e.target.value)}
                        placeholder="https://..."
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {/* File Drop / Picker */}
                  <div className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-5 text-center space-y-3 bg-slate-50/70 dark:bg-slate-950/60">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                      multiple
                      onChange={handleFilesSelected}
                      className="hidden"
                    />
                    <div className="flex items-center justify-center gap-2 text-slate-700 dark:text-slate-200">
                      <FileText className="w-5 h-5 text-rose-500" />
                      <ImageIcon className="w-5 h-5 text-sky-500" />
                    </div>
                    <div className="space-y-1">
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        Import File PDF atau Gambar JPG (Bisa Pilih Banyak File Sekaligus)
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Gambar JPG dikompresi otomatis agar tersinkron Cloud. PDF hingga 500 KB tersinkron Cloud, file lebih besar tersimpan lokal di perangkat.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isProcessingFiles}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-amber-400 dark:hover:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{isProcessingFiles ? 'Memproses File...' : 'Pilih File PDF / JPG'}</span>
                    </button>
                  </div>

                  {/* Staged Files List */}
                  {pendingDrafts.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        File Siap Diimport ({pendingDrafts.length})
                      </div>
                      <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                        {pendingDrafts.map((dft) => (
                          <div
                            key={dft.tempId}
                            className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                          >
                            <span
                              className={`font-mono font-bold text-[10px] px-2 py-1 rounded-md shrink-0 ${
                                dft.fileType === 'pdf'
                                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                  : 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                              }`}
                            >
                              {dft.fileType.toUpperCase()}
                            </span>
                            <input
                              type="text"
                              value={dft.title}
                              onChange={(ev) =>
                                setPendingDrafts((prev) =>
                                  prev.map((item) =>
                                    item.tempId === dft.tempId
                                      ? { ...item, title: ev.target.value }
                                      : item
                                  )
                                )
                              }
                              placeholder="Judul dokumen..."
                              className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                            />
                            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                              {formatBytes(dft.fileSizeBytes)}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setPendingDrafts((prev) =>
                                  prev.filter((item) => item.tempId !== dft.tempId)
                                )
                              }
                              className="p-1.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                              title="Hapus dari daftar"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Optional External URL */}
                  <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2">
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Atau Tambah Link File Eksternal (Opsional)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="url"
                        value={formExternalUrl}
                        onChange={(e) => setFormExternalUrl(e.target.value)}
                        placeholder="https://drive.google.com/..."
                        className="sm:col-span-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                      />
                      <select
                        value={formExternalType}
                        onChange={(e) => setFormExternalType(e.target.value as 'pdf' | 'jpg')}
                        className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
                      >
                        <option value="pdf">Format PDF</option>
                        <option value="jpg">Format JPG</option>
                      </select>
                    </div>
                    {formExternalUrl.trim() && (
                      <input
                        type="text"
                        value={formExternalTitle}
                        onChange={(e) => setFormExternalTitle(e.target.value)}
                        placeholder="Judul file link eksternal..."
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                      />
                    )}
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Catatan / Keterangan (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Contoh: Surat jalan pengiriman tahap 1 tiang besi & konduktor..."
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsImportOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSaving || isProcessingFiles}
                  className="app-accent-btn px-5 py-2 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {isSaving
                    ? 'Menyimpan...'
                    : editingRecord
                    ? 'Simpan Perubahan'
                    : 'Simpan ke SPBJ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Preview Modal (PDF & JPG) */}
      {previewState && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-4xl h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {previewState.record.title}
                </h3>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {previewState.record.fileName} · {previewState.record.spbjNumber || 'Umum'} ·{' '}
                  {formatDateId(previewState.record.uploadedDate)}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownloadFile(previewState.record)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!previewState.isHttpUrl && previewState.resolvedUrl.startsWith('blob:')) {
                      URL.revokeObjectURL(previewState.resolvedUrl);
                    }
                    setPreviewState(null);
                  }}
                  className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-100 dark:bg-slate-950 flex items-center justify-center overflow-auto p-3">
              {previewState.record.fileType === 'jpg' ? (
                <img
                  src={previewState.resolvedUrl}
                  alt={previewState.record.title}
                  referrerPolicy="no-referrer"
                  className="max-w-full max-h-full object-contain rounded-lg shadow-md"
                />
              ) : (
                <iframe
                  src={previewState.resolvedUrl}
                  title={previewState.record.title}
                  className="w-full h-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mobile / Android WebView Download Fallback Modal */}
      {showDownloadFallbackModal && readyDownload && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Unduh / Simpan File Material
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-[300px]">
                  {readyDownload.filename} ({formatBytes(readyDownload.sizeBytes)})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowDownloadFallbackModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              {readyDownload.httpDownloadUrl && (
                <button
                  type="button"
                  onClick={() =>
                    triggerHttpDirectDownload(readyDownload.httpDownloadUrl!, {
                      isWebView: readyDownload.isWebView,
                      filename: readyDownload.filename,
                    })
                  }
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Langsung (Server HTTP)</span>
                </button>
              )}

              {readyDownload.canShareFile && (
                <button
                  type="button"
                  onClick={() => sharePdfFile(readyDownload.file, readyDownload.filename)}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950 text-white text-xs font-bold cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Simpan / Bagikan ke Aplikasi Lain</span>
                </button>
              )}

              {readyDownload.chromeIntentUrl && (
                <a
                  href={readyDownload.chromeIntentUrl}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold"
                >
                  <span>Buka di Browser Chrome</span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
