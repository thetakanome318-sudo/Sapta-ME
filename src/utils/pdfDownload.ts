import jsPDF from 'jspdf';

export interface PdfExportResult {
  filename: string;
  sizeBytes: number;
  isAndroid: boolean;
  isWebView: boolean;
  isMobileOrAndroid: boolean;
  canShareFile: boolean;
  httpDownloadUrl: string | null;
  httpInlineUrl: string | null;
  blobUrl: string;
  file: File;
  autoTriggeredMethod: 'http' | 'blob';
  needsManualFallback: boolean;
}

export function detectAndroidEnvironment(): {
  isAndroid: boolean;
  isWebView: boolean;
  isMobileOrAndroid: boolean;
} {
  if (typeof navigator === 'undefined') {
    return { isAndroid: false, isWebView: false, isMobileOrAndroid: false };
  }
  const ua = navigator.userAgent || '';
  const isAndroid = /Android/i.test(ua);
  const win = window as any;
  const isWebView =
    /;\s*wv\)/i.test(ua) ||
    /\bWebView\b/i.test(ua) ||
    /Android.*Version\/\d+\.\d+.*Chrome\//i.test(ua) ||
    Boolean(
      win.ReactNativeWebView ||
        win.Android ||
        win.AndroidInterface ||
        win.Capacitor ||
        win.cordova ||
        win.AppInventor ||
        win.median ||
        win.gonative
    );
  const isMobileOrAndroid =
    isAndroid ||
    isWebView ||
    /Mobi|Mobile/i.test(ua) ||
    (navigator.maxTouchPoints > 0 && typeof window !== 'undefined' && window.innerWidth <= 1024);
  return { isAndroid, isWebView, isMobileOrAndroid };
}

export function triggerAnchorDownload(url: string, filename?: string): void {
  const link = document.createElement('a');
  link.href = url;
  if (filename) {
    link.download = filename;
  }
  link.rel = 'noopener noreferrer';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    link.remove();
  }, 4000);
}

export function triggerIframeDownload(url: string): void {
  if (typeof document === 'undefined') return;
  const iframe = document.createElement('iframe');
  iframe.style.display = 'none';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  iframe.src = url;
  document.body.appendChild(iframe);
  setTimeout(() => {
    iframe.remove();
  }, 60000);
}

export function triggerHttpDirectDownload(
  httpDownloadUrl: string,
  options?: { isWebView?: boolean; filename?: string }
): void {
  const win = window as any;
  const isWebView = options?.isWebView ?? detectAndroidEnvironment().isWebView;
  const filename = options?.filename || 'dokumen.pdf';

  if (isWebView) {
    // Support common native Android JS bridges if present in custom APK wrappers
    try {
      if (typeof win.Android?.downloadPdf === 'function') {
        win.Android.downloadPdf(httpDownloadUrl, filename);
        return;
      }
      if (typeof win.Android?.downloadFile === 'function') {
        win.Android.downloadFile(httpDownloadUrl, filename);
        return;
      }
      if (typeof win.AndroidInterface?.downloadFile === 'function') {
        win.AndroidInterface.downloadFile(httpDownloadUrl, filename);
        return;
      }
    } catch {
      // Fall through to standard WebView DownloadListener navigation
    }

    // Top-level navigation triggers Android WebView shouldOverrideUrlLoading & DownloadListener.onDownloadStart
    // reliably even after async image/PDF generation. Express sends Content-Disposition: attachment so
    // WebView stays on the current SPA page while DownloadManager downloads the file.
    if (window.self === window.top) {
      window.location.assign(httpDownloadUrl);
      return;
    }
    triggerIframeDownload(httpDownloadUrl);
    return;
  }

  // Android Chrome / Samsung Internet / PWA:
  // Hidden iframe with Content-Disposition: attachment triggers native Android DownloadManager
  // immediately without user-activation timeout and without navigating away from the app.
  triggerIframeDownload(httpDownloadUrl);
}

export async function sharePdfFile(file: File, title: string): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
      return false;
    }
    if (typeof navigator.canShare === 'function' && !navigator.canShare({ files: [file] })) {
      return false;
    }
    await navigator.share({
      title,
      text: title,
      files: [file],
    });
    return true;
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return true;
    }
    return false;
  }
}

export async function exportBlobCrossPlatform(
  blob: Blob,
  rawFilename: string,
  options?: { doc?: jsPDF }
): Promise<PdfExportResult> {
  const safeFilename = rawFilename.trim() || 'unduhan_smk.pdf';
  const isPdf =
    blob.type === 'application/pdf' || safeFilename.toLowerCase().endsWith('.pdf');
  const effectiveType = blob.type || (isPdf ? 'application/pdf' : 'application/octet-stream');
  const file = new File([blob], safeFilename, { type: effectiveType });
  const blobUrl = URL.createObjectURL(blob);

  const { isAndroid, isWebView, isMobileOrAndroid } = detectAndroidEnvironment();
  const canShareFile =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] });

  let httpDownloadUrl: string | null = null;
  let httpInlineUrl: string | null = null;

  if (isMobileOrAndroid) {
    try {
      const arrayBuffer = await blob.arrayBuffer();
      const endpoint = isPdf
        ? `/api/pdf/temp?filename=${encodeURIComponent(safeFilename)}`
        : `/api/file/temp?filename=${encodeURIComponent(safeFilename)}&type=${encodeURIComponent(effectiveType)}`;
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': isPdf ? 'application/pdf' : effectiveType,
        },
        body: arrayBuffer,
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data?.success && typeof data.downloadUrl === 'string') {
          const origin = window.location.origin;
          httpDownloadUrl = `${origin}${data.downloadUrl}`;
          httpInlineUrl = `${origin}${data.downloadUrl}?inline=1`;
        }
      }
    } catch {
      // Offline or server unreachable: fall back to local blob download
    }
  }

  let autoTriggeredMethod: 'http' | 'blob' = 'blob';
  let needsManualFallback = false;

  if (isMobileOrAndroid && httpDownloadUrl) {
    triggerHttpDirectDownload(httpDownloadUrl, { isWebView, filename: safeFilename });
    autoTriggeredMethod = 'http';
  } else {
    if (options?.doc) {
      options.doc.save(safeFilename);
    } else {
      triggerAnchorDownload(blobUrl, safeFilename);
    }
    autoTriggeredMethod = 'blob';
    // Only show manual fallback modal if inside an Android WebView while offline (no HTTP URL available),
    // because Android WebView DownloadManager cannot process blob: URIs directly.
    needsManualFallback = isWebView;
  }

  return {
    filename: safeFilename,
    sizeBytes: blob.size,
    isAndroid,
    isWebView,
    isMobileOrAndroid,
    canShareFile,
    httpDownloadUrl,
    httpInlineUrl,
    blobUrl,
    file,
    autoTriggeredMethod,
    needsManualFallback,
  };
}

export async function exportPdfCrossPlatform(
  doc: jsPDF,
  rawFilename: string
): Promise<PdfExportResult> {
  const safeFilename = rawFilename.toLowerCase().endsWith('.pdf')
    ? rawFilename
    : `${rawFilename}.pdf`;

  const arrayBuffer = doc.output('arraybuffer');
  const blob = new Blob([arrayBuffer], { type: 'application/pdf' });
  return exportBlobCrossPlatform(blob, safeFilename, { doc });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  void exportBlobCrossPlatform(blob, filename).then((res) => {
    setTimeout(() => {
      try {
        URL.revokeObjectURL(res.blobUrl);
      } catch {
        // ignore
      }
    }, 60000);
  });
}
