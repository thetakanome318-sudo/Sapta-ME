import jsPDF from 'jspdf';

export interface PdfExportResult {
  filename: string;
  sizeBytes: number;
  mimeType: string;
  isPdf: boolean;
  isAndroid: boolean;
  isWebView: boolean;
  isMobileOrAndroid: boolean;
  isStandaloneApp: boolean;
  canShareFile: boolean;
  httpDownloadUrl: string | null;
  httpInlineUrl: string | null;
  chromeIntentUrl: string | null;
  dataUrl: string | null;
  blobUrl: string;
  file: File;
  autoTriggeredMethod: 'native_bridge' | 'capacitor' | 'http' | 'blob';
  needsManualFallback: boolean;
}

export interface ExportBlobOptions {
  doc?: jsPDF;
  suppressGlobalSheet?: boolean;
}

export type PdfDownloadEventListener = (result: PdfExportResult) => void;

const downloadListeners = new Set<PdfDownloadEventListener>();

export function subscribePdfDownloadEvents(listener: PdfDownloadEventListener): () => void {
  downloadListeners.add(listener);
  return () => {
    downloadListeners.delete(listener);
  };
}

function emitPdfDownloadEvent(result: PdfExportResult): void {
  downloadListeners.forEach((listener) => {
    try {
      listener(result);
    } catch (err) {
      console.error('PDF download listener error:', err);
    }
  });
}

const FALLBACK_HOSTED_ORIGINS = [
  'https://ais-pre-hnts4lq5mrjof5w42ngwbg-27739922175.asia-southeast1.run.app',
  'https://ais-dev-hnts4lq5mrjof5w42ngwbg-27739922175.asia-southeast1.run.app',
];

export function detectAndroidEnvironment(): {
  isAndroid: boolean;
  isWebView: boolean;
  isMobileOrAndroid: boolean;
  isStandaloneApp: boolean;
  isLocalAppOrigin: boolean;
} {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') {
    return {
      isAndroid: false,
      isWebView: false,
      isMobileOrAndroid: false,
      isStandaloneApp: false,
      isLocalAppOrigin: false,
    };
  }

  const ua = navigator.userAgent || '';
  const win = window as any;
  const protocol = window.location?.protocol || '';
  const hostname = window.location?.hostname || '';

  const isCapacitorNative = Boolean(
    win.Capacitor?.isNativePlatform?.() ||
      win.Capacitor?.platform === 'android' ||
      win.Capacitor?.getPlatform?.() === 'android' ||
      win.Capacitor
  );

  const hasAndroidBridge = Boolean(
    win.Android ||
      win.AndroidInterface ||
      win.AppBridge ||
      win.ReactNativeWebView ||
      win.cordova ||
      win.AppInventor ||
      win.Kodular ||
      win.median ||
      win.gonative
  );

  const isLocalAppOrigin =
    protocol === 'file:' ||
    protocol === 'capacitor:' ||
    protocol === 'ionic:' ||
    protocol === 'app:' ||
    ((hostname === 'localhost' || hostname === '127.0.0.1') &&
      window.location?.port !== '3000' &&
      window.location?.port !== '5173');

  const isStandaloneApp = Boolean(
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
      (navigator as any).standalone === true ||
      (typeof document !== 'undefined' && document.referrer?.startsWith('android-app://'))
  );

  const isAndroid =
    /Android/i.test(ua) ||
    isCapacitorNative ||
    Boolean(win.Android || win.AndroidInterface) ||
    (typeof document !== 'undefined' && document.referrer?.startsWith('android-app://'));

  const isWebView =
    /;\s*wv\)/i.test(ua) ||
    /\bWebView\b/i.test(ua) ||
    /Android.*Version\/\d+\.\d+.*Chrome\//i.test(ua) ||
    hasAndroidBridge ||
    isCapacitorNative ||
    isLocalAppOrigin;

  const isMobileOrAndroid =
    isAndroid ||
    isWebView ||
    isStandaloneApp ||
    /Mobi|Mobile/i.test(ua) ||
    (navigator.maxTouchPoints > 0 && window.innerWidth <= 1024);

  return {
    isAndroid,
    isWebView,
    isMobileOrAndroid,
    isStandaloneApp,
    isLocalAppOrigin,
  };
}

export function buildAndroidChromeIntentUrl(httpUrl: string | null): string | null {
  if (!httpUrl) return null;
  try {
    const parsed = new URL(httpUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const scheme = parsed.protocol.replace(':', '');
    const withoutScheme = httpUrl.replace(/^https?:\/\//i, '');
    return `intent://${withoutScheme}#Intent;scheme=${scheme};action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end`;
  } catch {
    return null;
  }
}

export function blobToDataUrl(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    try {
      const reader = new FileReader();
      reader.onloadend = () => {
        resolve(typeof reader.result === 'string' ? reader.result : null);
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    } catch {
      resolve(null);
    }
  });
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

async function tryNativeAndroidBridge(params: {
  httpDownloadUrl: string | null;
  dataUrl: string | null;
  filename: string;
  mimeType: string;
}): Promise<'native_bridge' | 'capacitor' | null> {
  if (typeof window === 'undefined') return null;
  const win = window as any;
  const base64Only = params.dataUrl
    ? params.dataUrl.replace(/^data:[^;]+;base64,/, '')
    : null;

  // 1. Capacitor Filesystem + Share (when bundled with Capacitor)
  try {
    const fs = win.Capacitor?.Plugins?.Filesystem;
    const share = win.Capacitor?.Plugins?.Share;
    if (fs && typeof fs.writeFile === 'function' && base64Only) {
      const safeName = params.filename.replace(/[^a-zA-Z0-9._-]+/g, '_');
      let savedUri: string | undefined;
      try {
        const res = await fs.writeFile({
          path: safeName,
          data: base64Only,
          directory: 'DOCUMENTS',
          recursive: true,
        });
        savedUri = res?.uri;
      } catch {
        const res = await fs.writeFile({
          path: safeName,
          data: base64Only,
          directory: 'CACHE',
          recursive: true,
        });
        savedUri = res?.uri;
      }
      if (savedUri && share && typeof share.share === 'function') {
        await share.share({
          title: safeName,
          url: savedUri,
          dialogTitle: `Simpan / Bagikan ${safeName}`,
        });
      }
      if (savedUri) return 'capacitor';
    }
  } catch {
    // Fall through to JS interfaces / HTTP download
  }

  // 2. React Native WebView bridge
  try {
    if (win.ReactNativeWebView && typeof win.ReactNativeWebView.postMessage === 'function') {
      win.ReactNativeWebView.postMessage(
        JSON.stringify({
          type: 'DOWNLOAD_FILE',
          filename: params.filename,
          mimeType: params.mimeType,
          url: params.httpDownloadUrl,
          base64: base64Only,
        })
      );
      // Do not exclusively trust RN WebView without showing fallback options unless it's handled
    }
  } catch {
    // ignore
  }

  // 3. Common native Android WebView JS Interface bridges
  try {
    const bridges = [win.Android, win.AndroidInterface, win.AppBridge].filter(Boolean);
    for (const bridge of bridges) {
      if (base64Only) {
        if (typeof bridge.downloadPdfBase64 === 'function') {
          bridge.downloadPdfBase64(base64Only, params.filename);
          return 'native_bridge';
        }
        if (typeof bridge.savePdfBase64 === 'function') {
          bridge.savePdfBase64(base64Only, params.filename);
          return 'native_bridge';
        }
        if (typeof bridge.saveBase64File === 'function') {
          bridge.saveBase64File(base64Only, params.filename, params.mimeType);
          return 'native_bridge';
        }
        if (typeof bridge.downloadBase64 === 'function') {
          bridge.downloadBase64(base64Only, params.filename, params.mimeType);
          return 'native_bridge';
        }
      }
      if (params.httpDownloadUrl) {
        if (typeof bridge.downloadPdf === 'function') {
          bridge.downloadPdf(params.httpDownloadUrl, params.filename);
          return 'native_bridge';
        }
        if (typeof bridge.downloadFile === 'function') {
          bridge.downloadFile(params.httpDownloadUrl, params.filename);
          return 'native_bridge';
        }
      }
    }
  } catch {
    // Fall through
  }

  return null;
}

export function triggerHttpDirectDownload(
  httpDownloadUrl: string,
  options?: { isWebView?: boolean; filename?: string }
): void {
  const isWebView = options?.isWebView ?? detectAndroidEnvironment().isWebView;
  const filename = options?.filename || 'dokumen.pdf';

  if (isWebView) {
    // Non-destructive anchor click triggers Android WebView.setDownloadListener cleanly
    // without wiping out the active SPA page when DownloadListener is missing or slow.
    triggerAnchorDownload(httpDownloadUrl, filename);
    return;
  }

  // Android Chrome / Samsung Internet / PWA:
  // Hidden iframe with Content-Disposition: attachment triggers native Android DownloadManager
  // immediately without user-activation timeout and without navigating away from the app.
  triggerIframeDownload(httpDownloadUrl);
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 10000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function getCandidateApiOrigins(isLocalAppOrigin: boolean): string[] {
  const origins: string[] = [];
  if (
    typeof window !== 'undefined' &&
    window.location?.origin &&
    window.location.protocol?.startsWith('http') &&
    !isLocalAppOrigin
  ) {
    origins.push(window.location.origin);
  }

  const configuredOrigin = (import.meta as any)?.env?.VITE_PUBLIC_API_URL;
  if (typeof configuredOrigin === 'string' && configuredOrigin.startsWith('http')) {
    const clean = configuredOrigin.replace(/\/+$/, '');
    if (!origins.includes(clean)) origins.push(clean);
  }

  for (const fallback of FALLBACK_HOSTED_ORIGINS) {
    if (!origins.includes(fallback)) {
      origins.push(fallback);
    }
  }

  // If on localhost port 3000 (dev server), still prioritize window.location.origin first
  if (
    typeof window !== 'undefined' &&
    window.location?.origin &&
    window.location.protocol?.startsWith('http') &&
    !origins.includes(window.location.origin)
  ) {
    origins.unshift(window.location.origin);
  }

  return origins;
}

async function uploadTempFileToServer(params: {
  blob: Blob;
  dataUrl: string | null;
  filename: string;
  isPdf: boolean;
  effectiveType: string;
  isLocalAppOrigin: boolean;
}): Promise<{ httpDownloadUrl: string; httpInlineUrl: string } | null> {
  const origins = getCandidateApiOrigins(params.isLocalAppOrigin);
  const arrayBuffer = await params.blob.arrayBuffer();
  const base64Only = params.dataUrl
    ? params.dataUrl.replace(/^data:[^;]+;base64,/, '')
    : null;

  for (const origin of origins) {
    // 1. Try binary upload first (fastest)
    try {
      const endpoint = params.isPdf
        ? `${origin}/api/pdf/temp?filename=${encodeURIComponent(params.filename)}`
        : `${origin}/api/file/temp?filename=${encodeURIComponent(params.filename)}&type=${encodeURIComponent(params.effectiveType)}`;

      const resp = await fetchWithTimeout(
        endpoint,
        {
          method: 'POST',
          headers: {
            'Content-Type': params.isPdf ? 'application/pdf' : params.effectiveType,
          },
          body: arrayBuffer,
        },
        9000
      );

      const contentType = resp.headers.get('content-type') || '';
      if (resp.ok && contentType.includes('application/json')) {
        const data = await resp.json();
        if (data?.success && typeof data.downloadUrl === 'string') {
          return {
            httpDownloadUrl: `${origin}${data.downloadUrl}`,
            httpInlineUrl: `${origin}${data.downloadUrl}?inline=1`,
          };
        }
      }
    } catch {
      // Try base64 JSON fallback on this origin or next origin
    }

    // 2. Try base64 JSON upload fallback (works when WebView strips binary fetch bodies)
    if (base64Only) {
      try {
        const b64Endpoint = params.isPdf
          ? `${origin}/api/pdf/temp-base64`
          : `${origin}/api/file/temp-base64`;
        const resp = await fetchWithTimeout(
          b64Endpoint,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              filename: params.filename,
              type: params.effectiveType,
              base64: base64Only,
            }),
          },
          10000
        );
        const contentType = resp.headers.get('content-type') || '';
        if (resp.ok && contentType.includes('application/json')) {
          const data = await resp.json();
          if (data?.success && typeof data.downloadUrl === 'string') {
            return {
              httpDownloadUrl: `${origin}${data.downloadUrl}`,
              httpInlineUrl: `${origin}${data.downloadUrl}?inline=1`,
            };
          }
        }
      } catch {
        // Try next origin
      }
    }
  }

  return null;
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
  options?: ExportBlobOptions
): Promise<PdfExportResult> {
  const safeFilename = rawFilename.trim() || 'unduhan_smk.pdf';
  const isPdf =
    blob.type === 'application/pdf' || safeFilename.toLowerCase().endsWith('.pdf');
  const effectiveType = blob.type || (isPdf ? 'application/pdf' : 'application/octet-stream');
  const file = new File([blob], safeFilename, { type: effectiveType });
  const blobUrl = URL.createObjectURL(blob);

  const { isAndroid, isWebView, isMobileOrAndroid, isStandaloneApp, isLocalAppOrigin } =
    detectAndroidEnvironment();

  const canShareFile =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    (typeof navigator.canShare !== 'function' || navigator.canShare({ files: [file] }));

  // Generate dataUrl for offline/base64 Android bridges & fallback downloads (cap at 18MB for memory safety)
  const dataUrl =
    isMobileOrAndroid && blob.size <= 18 * 1024 * 1024
      ? await blobToDataUrl(blob)
      : null;

  let httpDownloadUrl: string | null = null;
  let httpInlineUrl: string | null = null;

  if (isMobileOrAndroid) {
    const uploaded = await uploadTempFileToServer({
      blob,
      dataUrl,
      filename: safeFilename,
      isPdf,
      effectiveType,
      isLocalAppOrigin,
    });
    if (uploaded) {
      httpDownloadUrl = uploaded.httpDownloadUrl;
      httpInlineUrl = uploaded.httpInlineUrl;
    }
  }

  const chromeIntentUrl = buildAndroidChromeIntentUrl(httpDownloadUrl);

  let autoTriggeredMethod: PdfExportResult['autoTriggeredMethod'] = 'blob';
  let needsManualFallback = false;

  if (isMobileOrAndroid) {
    const bridgeMethod = await tryNativeAndroidBridge({
      httpDownloadUrl,
      dataUrl,
      filename: safeFilename,
      mimeType: effectiveType,
    });

    if (bridgeMethod) {
      autoTriggeredMethod = bridgeMethod;
      needsManualFallback = false;
    } else if (httpDownloadUrl) {
      triggerHttpDirectDownload(httpDownloadUrl, { isWebView, filename: safeFilename });
      autoTriggeredMethod = 'http';
      // On Android WebView / standalone APK wrappers, many DownloadListener configs ignore
      // programmatic downloads or require opening in Chrome / Share Sheet. Keep fallback modal ready.
      needsManualFallback = isWebView || isStandaloneApp;
    } else {
      if (!isWebView) {
        if (options?.doc) {
          options.doc.save(safeFilename);
        } else {
          triggerAnchorDownload(dataUrl || blobUrl, safeFilename);
        }
      }
      autoTriggeredMethod = 'blob';
      needsManualFallback = true;
    }
  } else {
    if (options?.doc) {
      options.doc.save(safeFilename);
    } else {
      triggerAnchorDownload(blobUrl, safeFilename);
    }
    autoTriggeredMethod = 'blob';
    needsManualFallback = false;
  }

  const result: PdfExportResult = {
    filename: safeFilename,
    sizeBytes: blob.size,
    mimeType: effectiveType,
    isPdf,
    isAndroid,
    isWebView,
    isMobileOrAndroid,
    isStandaloneApp,
    canShareFile,
    httpDownloadUrl,
    httpInlineUrl,
    chromeIntentUrl,
    dataUrl,
    blobUrl,
    file,
    autoTriggeredMethod,
    needsManualFallback,
  };

  if (isMobileOrAndroid && !options?.suppressGlobalSheet) {
    emitPdfDownloadEvent(result);
  }

  return result;
}

export async function exportPdfCrossPlatform(
  doc: jsPDF,
  rawFilename: string,
  options?: Omit<ExportBlobOptions, 'doc'>
): Promise<PdfExportResult> {
  const safeFilename = rawFilename.toLowerCase().endsWith('.pdf')
    ? rawFilename
    : `${rawFilename}.pdf`;

  const arrayBuffer = doc.output('arraybuffer');
  const blob = new Blob([arrayBuffer], { type: 'application/pdf' });
  return exportBlobCrossPlatform(blob, safeFilename, { ...options, doc });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  void exportBlobCrossPlatform(blob, filename).then((res) => {
    setTimeout(() => {
      try {
        URL.revokeObjectURL(res.blobUrl);
      } catch {
        // ignore
      }
    }, 180000);
  });
}
