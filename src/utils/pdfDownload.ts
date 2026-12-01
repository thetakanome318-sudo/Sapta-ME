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
    Boolean(win.ReactNativeWebView || win.Android || win.Capacitor || win.cordova);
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
  }, 1500);
}

export function triggerHttpDirectDownload(httpDownloadUrl: string): void {
  // Real HTTP(S) GET with server Content-Disposition: attachment triggers
  // Android WebView DownloadListener & Android DownloadManager without leaving the page.
  triggerAnchorDownload(httpDownloadUrl);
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

export async function exportPdfCrossPlatform(
  doc: jsPDF,
  rawFilename: string
): Promise<PdfExportResult> {
  const safeFilename = rawFilename.toLowerCase().endsWith('.pdf')
    ? rawFilename
    : `${rawFilename}.pdf`;

  const arrayBuffer = doc.output('arraybuffer');
  const blob = new Blob([arrayBuffer], { type: 'application/pdf' });
  const file = new File([blob], safeFilename, { type: 'application/pdf' });
  const blobUrl = URL.createObjectURL(blob);

  const { isAndroid, isWebView, isMobileOrAndroid } = detectAndroidEnvironment();
  const canShareFile =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] });

  let httpDownloadUrl: string | null = null;
  let httpInlineUrl: string | null = null;

  try {
    const resp = await fetch(`/api/pdf/temp?filename=${encodeURIComponent(safeFilename)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/pdf',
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

  let autoTriggeredMethod: 'http' | 'blob' = 'blob';

  if (isMobileOrAndroid && httpDownloadUrl) {
    // Android WebView / APK wrappers reject blob: downloads via DownloadManager.
    // Triggering the genuine HTTP attachment URL ensures DownloadListener / DownloadManager handles it cleanly.
    triggerHttpDirectDownload(httpDownloadUrl);
    autoTriggeredMethod = 'http';
  } else {
    doc.save(safeFilename);
    autoTriggeredMethod = 'blob';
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
  };
}
