import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Share2,
  Smartphone,
  X,
} from 'lucide-react';
import {
  PdfExportResult,
  sharePdfFile,
  subscribePdfDownloadEvents,
  triggerAnchorDownload,
} from '../utils/pdfDownload';

export const GlobalAndroidDownloadSheet: React.FC = () => {
  const [activeFile, setActiveFile] = useState<PdfExportResult | null>(null);
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  useEffect(() => {
    let collapseTimer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = subscribePdfDownloadEvents((result) => {
      setActiveFile((prev) => {
        if (prev?.blobUrl && prev.blobUrl !== result.blobUrl) {
          setTimeout(() => {
            try {
              URL.revokeObjectURL(prev.blobUrl);
            } catch {
              // ignore
            }
          }, 30000);
        }
        return result;
      });
      setFeedbackMsg(null);
      setIsExpanded(result.needsManualFallback);

      if (collapseTimer) clearTimeout(collapseTimer);
      if (!result.needsManualFallback) {
        collapseTimer = setTimeout(() => {
          setActiveFile((current) => (current?.blobUrl === result.blobUrl ? null : current));
        }, 16000);
      }
    });

    return () => {
      unsubscribe();
      if (collapseTimer) clearTimeout(collapseTimer);
    };
  }, []);

  if (!activeFile) return null;

  const sizeKb = Math.max(1, Math.round(activeFile.sizeBytes / 1024));

  const handleClose = () => {
    const urlToRevoke = activeFile.blobUrl;
    setActiveFile(null);
    setIsExpanded(false);
    setFeedbackMsg(null);
    setTimeout(() => {
      try {
        URL.revokeObjectURL(urlToRevoke);
      } catch {
        // ignore
      }
    }, 10000);
  };

  const handleShare = async () => {
    const ok = await sharePdfFile(activeFile.file, activeFile.filename);
    if (ok) {
      setFeedbackMsg('Menu Simpan / Bagikan perangkat dibuka.');
    } else {
      setFeedbackMsg(
        'Fitur Bagikan tidak didukung WebView ini. Gunakan tombol "Buka di Chrome / Browser" di atas.'
      );
    }
  };

  const handleCopyUrl = async () => {
    if (!activeFile.httpDownloadUrl) return;
    try {
      await navigator.clipboard.writeText(activeFile.httpDownloadUrl);
      setFeedbackMsg('Tautan unduhan disalin. Tempel di Chrome jika diperlukan.');
    } catch {
      setFeedbackMsg('Tidak dapat menyalin otomatis. Gunakan tombol Buka di Browser.');
    }
  };

  if (!isExpanded) {
    return (
      <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-md z-[85] bg-slate-900 border border-slate-700 text-white rounded-2xl p-3.5 shadow-2xl flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-white truncate">{activeFile.filename}</p>
            <p className="text-[11px] text-slate-300">
              {sizeKb} KB • Gagal terunduh otomatis?
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsExpanded(true)}
            className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
          >
            Opsi Android
          </button>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Tutup"
            className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[90] bg-slate-950/85 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-t-2xl sm:rounded-2xl w-full max-w-lg p-5 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto text-white">
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
              {activeFile.isPdf ? (
                <FileText className="w-5 h-5" />
              ) : (
                <Smartphone className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-white">
                {activeFile.isPdf ? 'Unduh File PDF (Android)' : 'Unduh File (Android)'}
              </h3>
              <p className="text-[11px] text-slate-300 font-mono break-all">
                {activeFile.filename} · {sizeKb} KB
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Tutup"
            className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">
          Pilih salah satu metode unduhan di bawah ini agar file tersimpan ke folder{' '}
          <span className="font-semibold text-white">Download</span> HP Android Anda:
        </p>

        <div className="space-y-2.5">
          {activeFile.httpDownloadUrl && (
            <a
              href={activeFile.httpDownloadUrl}
              download={activeFile.filename}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm rounded-xl shadow-lg shadow-blue-600/25 text-center"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Unduh Langsung ke HP Android</span>
            </a>
          )}

          {(activeFile.chromeIntentUrl || activeFile.httpDownloadUrl) && (
            <a
              href={activeFile.chromeIntentUrl || activeFile.httpDownloadUrl || '#'}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs sm:text-sm rounded-xl text-center"
            >
              <ExternalLink className="w-4 h-4 shrink-0" />
              <span>Buka & Unduh via Chrome / Browser HP</span>
            </a>
          )}

          {activeFile.canShareFile && (
            <button
              type="button"
              onClick={handleShare}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm rounded-xl cursor-pointer"
            >
              <Share2 className="w-4 h-4 shrink-0" />
              <span>Simpan / Bagikan ke Files, Drive, WhatsApp</span>
            </button>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {activeFile.httpInlineUrl && (
              <a
                href={activeFile.httpInlineUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 font-semibold text-xs rounded-xl text-center"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                <span>Buka Tautan Standar</span>
              </a>
            )}

            <button
              type="button"
              onClick={() =>
                triggerAnchorDownload(
                  activeFile.dataUrl || activeFile.blobUrl,
                  activeFile.filename
                )
              }
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 font-semibold text-xs rounded-xl cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Unduh Mode Offline (Data)</span>
            </button>

            {activeFile.httpDownloadUrl && (
              <button
                type="button"
                onClick={handleCopyUrl}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-semibold text-xs rounded-xl cursor-pointer sm:col-span-2"
              >
                <Copy className="w-3.5 h-3.5 shrink-0" />
                <span>Salin Link Unduhan (Tempel di Chrome)</span>
              </button>
            )}
          </div>
        </div>

        {feedbackMsg && (
          <div className="rounded-xl bg-slate-800/90 border border-slate-700 px-3 py-2 text-xs text-emerald-300 font-medium">
            {feedbackMsg}
          </div>
        )}

        <div className="flex justify-end pt-1 border-t border-slate-800">
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
