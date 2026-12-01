import express from 'express';
import http from 'http';
import crypto from 'crypto';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '10mb' }));

// Temporary in-memory file & PDF download store for Android WebView / APK DownloadManager & Mobile Browser compatibility
interface TempFileEntry {
  buffer: Buffer;
  filename: string;
  contentType: string;
  expiresAt: number;
}

const tempFileStore = new Map<string, TempFileEntry>();
const FILE_TTL_MS = 15 * 60 * 1000;
const FILE_MAX_ENTRIES = 30;

const pruneTempFileStore = () => {
  const now = Date.now();
  for (const [key, entry] of tempFileStore.entries()) {
    if (entry.expiresAt <= now) {
      tempFileStore.delete(key);
    }
  }
  while (tempFileStore.size >= FILE_MAX_ENTRIES) {
    const oldestKey = tempFileStore.keys().next().value;
    if (!oldestKey) break;
    tempFileStore.delete(oldestKey);
  }
};

const sanitizeFilename = (rawName: unknown, fallback = 'laporan_operasional.pdf'): string => {
  const base = String(rawName || fallback)
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return base || fallback;
};

const sanitizePdfFilename = (rawName: unknown): string => {
  const clean = sanitizeFilename(rawName, 'laporan_operasional.pdf');
  return clean.toLowerCase().endsWith('.pdf') ? clean : `${clean}.pdf`;
};

const resolveMimeType = (filename: string, requestedType?: string): string => {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.pptx'))
    return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  if (lower.endsWith('.kml')) return 'application/vnd.google-earth.kml+xml; charset=utf-8';
  if (lower.endsWith('.kmz')) return 'application/vnd.google-earth.kmz';
  if (lower.endsWith('.geojson')) return 'application/geo+json; charset=utf-8';
  if (lower.endsWith('.json')) return 'application/json; charset=utf-8';
  if (lower.endsWith('.txt')) return 'text/plain; charset=utf-8';
  if (lower.endsWith('.csv')) return 'text/csv; charset=utf-8';
  return requestedType || 'application/octet-stream';
};

const handleTempFileDownload = (req: express.Request, res: express.Response) => {
  pruneTempFileStore();
  const token = String(req.params.token || '');
  const entry = tempFileStore.get(token);
  if (!entry) {
    return res.status(404).send('Tautan unduhan file telah kedaluwarsa. Silakan unduh ulang dari aplikasi.');
  }

  const inline = req.query.inline === '1';
  const disposition = inline ? 'inline' : 'attachment';
  const encodedFilename = encodeURIComponent(entry.filename);
  const totalLength = entry.buffer.length;

  res.setHeader('Content-Type', entry.contentType);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader(
    'Content-Disposition',
    `${disposition}; filename="${entry.filename}"; filename*=UTF-8''${encodedFilename}`
  );
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, Content-Length, Accept-Ranges');

  if (req.method === 'HEAD') {
    res.setHeader('Content-Length', String(totalLength));
    return res.status(200).end();
  }

  const rangeHeader = req.headers.range;
  if (typeof rangeHeader === 'string' && rangeHeader.startsWith('bytes=')) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (match) {
      const start = match[1] ? parseInt(match[1], 10) : 0;
      const end = match[2] ? Math.min(parseInt(match[2], 10), totalLength - 1) : totalLength - 1;
      if (!Number.isNaN(start) && !Number.isNaN(end) && start <= end && start < totalLength) {
        const chunk = entry.buffer.subarray(start, end + 1);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${totalLength}`);
        res.setHeader('Content-Length', String(chunk.length));
        return res.status(206).send(chunk);
      }
    }
  }

  res.setHeader('Content-Length', String(totalLength));
  return res.status(200).send(entry.buffer);
};

app.post(
  '/api/pdf/temp',
  express.raw({ type: ['application/pdf', 'application/octet-stream'], limit: '35mb' }),
  (req, res) => {
    try {
      const body = req.body;
      if (!Buffer.isBuffer(body) || body.length < 8 || body.subarray(0, 4).toString('ascii') !== '%PDF') {
        return res.status(400).json({ success: false, error: 'Payload PDF tidak valid.' });
      }

      pruneTempFileStore();
      const token = crypto.randomBytes(16).toString('hex');
      const filename = sanitizePdfFilename(req.query.filename);

      tempFileStore.set(token, {
        buffer: body,
        filename,
        contentType: 'application/pdf',
        expiresAt: Date.now() + FILE_TTL_MS,
      });

      const downloadUrl = `/api/pdf/download/${token}/${encodeURIComponent(filename)}`;
      return res.json({ success: true, token, filename, downloadUrl });
    } catch (error: any) {
      console.error('Error caching temp PDF:', error);
      return res.status(500).json({ success: false, error: 'Gagal menyiapkan tautan unduhan PDF.' });
    }
  }
);

app.post(
  '/api/file/temp',
  express.raw({ type: '*/*', limit: '35mb' }),
  (req, res) => {
    try {
      const body = req.body;
      if (!Buffer.isBuffer(body) || body.length === 0) {
        return res.status(400).json({ success: false, error: 'Payload file kosong.' });
      }

      pruneTempFileStore();
      const token = crypto.randomBytes(16).toString('hex');
      const filename = sanitizeFilename(req.query.filename, 'unduhan_smk.bin');
      const contentType = resolveMimeType(filename, typeof req.query.type === 'string' ? req.query.type : undefined);

      tempFileStore.set(token, {
        buffer: body,
        filename,
        contentType,
        expiresAt: Date.now() + FILE_TTL_MS,
      });

      const downloadUrl = `/api/file/download/${token}/${encodeURIComponent(filename)}`;
      return res.json({ success: true, token, filename, downloadUrl });
    } catch (error: any) {
      console.error('Error caching temp file:', error);
      return res.status(500).json({ success: false, error: 'Gagal menyiapkan tautan unduhan file.' });
    }
  }
);

app.get('/api/pdf/download/:token/:filename?', handleTempFileDownload);
app.head('/api/pdf/download/:token/:filename?', handleTempFileDownload);
app.get('/api/file/download/:token/:filename?', handleTempFileDownload);
app.head('/api/file/download/:token/:filename?', handleTempFileDownload);

// Shared Gemini Client
const getAiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not set in environment variables');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
};

// 1. Endpoint JSA & Risk Analysis
app.post('/api/gemini/jsa-analyze', async (req, res) => {
  try {
    const { taskTitle, location, voltageLevel, ppeList } = req.body;
    const ai = getAiClient();

    const prompt = `Analisis Keselamatan Kerja (Job Safety Analysis - JSA) untuk pekerjaan Mekanikal Elektrikal:
- Judul Pekerjaan: ${taskTitle}
- Lokasi Proyek: ${location}
- Tingkat Tegangan / Bahaya: ${voltageLevel}
- APD Terpasang: ${ppeList ? ppeList.join(', ') : 'Belum ditentukan'}

Berikan rekomendasi JSA komprehensif berstandar K3 Kelistrikan (PUIL 2020 / SNI) dalam format JSON terstruktur dengan properti:
- riskLevel: String ("Rendah" | "Sedang" | "Tinggi" | "Kritis")
- summary: String (Penjelasan singkat potensi bahaya utama)
- potentialHazards: Array of String (Daftar bahaya spesifik kelistrikan/mekanikal)
- requiredPpe: Array of String (Daftar APD wajib yang harus dipakai, misal Sepatu VDE 10kV, Helm K3, Sarung Tangan Isolasi)
- safetySteps: Array of String (Langkah pencegahan dan kontrol bahaya sebelum & saat bekerja, misal LOTO, tes megger)
- puilReference: String (Referensi pasal/pasal PUIL 2020 atau norma K3 terkait)`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            riskLevel: { type: Type.STRING },
            summary: { type: Type.STRING },
            potentialHazards: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            requiredPpe: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            safetySteps: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            puilReference: { type: Type.STRING },
          },
        },
      },
    });

    const result = JSON.parse(response.text || '{}');
    return res.json({ success: true, data: result });
  } catch (error: any) {
    console.error('Error in JSA Analyze:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Gagal membuat analisis JSA K3',
    });
  }
});

// 2. Endpoint Executive Daily Site Report Generator
app.post('/api/gemini/site-report', async (req, res) => {
  try {
    const { projectName, projectLocation, date, workersCount, tasksSummary, safetyIncidents, equipmentNotes } = req.body;
    const ai = getAiClient();

    const prompt = `Buatkan Laporan Eksekutif Harian Proyek Divisi Mekanikal Elektrikal PT Sapta Manunggal Karya:
- Nama Proyek: ${projectName}
- Lokasi: ${projectLocation}
- Tanggal: ${date}
- Jumlah Teknisi Hadir: ${workersCount} Orang
- Ringkasan Pekerjaan Selesai: ${tasksSummary}
- Catatan K3 & Insiden: ${safetyIncidents || 'Nihil / Incident Free'}
- Kondisi Peralatan & Pengujian: ${equipmentNotes || 'Semua alat terkalibrasi baik'}

Tulis laporan resmi yang rapi, profesional, terstruktur dengan header PT Sapta Manunggal Karya, pembagian seksi (1. Ringkasan Progres, 2. Kehadiran & SDM, 3. Status K3 Elektrikal, 4. Hasil Pengujian Alat/Megger, 5. Rencana Pekerjaan Besok). Format dengan Markdown yang bersih.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: prompt,
      config: {
        systemInstruction: 'Anda adalah Senior Project Manager & Ahli Utama ME PT Sapta Manunggal Karya yang bertugas menyusun laporan proyek kelistrikan resmi.',
      },
    });

    return res.json({ success: true, report: response.text });
  } catch (error: any) {
    console.error('Error generating site report:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Gagal menyusun laporan harian proyek',
    });
  }
});

// 3. Endpoint Assistant K3 & Teknik ME
app.post('/api/gemini/assistant', async (req, res) => {
  try {
    const { message, conversationHistory } = req.body;
    const ai = getAiClient();

    const contents = [];
    if (Array.isArray(conversationHistory)) {
      for (const item of conversationHistory) {
        contents.push({ role: item.role === 'user' ? 'user' : 'model', parts: [{ text: item.text }] });
      }
    }
    contents.push({ role: 'user', parts: [{ text: message }] });

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: message,
      config: {
        systemInstruction: `Anda adalah "Asisten AI Teknik ME PT Sapta Manunggal Karya", pakar kelistrikan dan mekanikal lapangan.
Anda menguasai Standar PUIL 2020, SNI Kelistrikan, Prosedur LOTO (Lockout Tagout), Pengujian Tahanan Isolasi (Megger), Grounding (< 1 Ohm), Pemasangan Busduct, Panel MDP/LDP, Trafo 20kV, Genset, dan Regulasi K3 Kemnaker.
Jawablah dengan jelas, sopan, teknis namun mudah dipahami, serta utamakan keselamatan kerja pekerja kelistrikan.`,
      },
    });

    return res.json({ success: true, reply: response.text });
  } catch (error: any) {
    console.error('Error in AI Assistant:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Gagal memproses pertanyaan asisten AI',
    });
  }
});

// Setup Vite middleware for development or serve dist in production
async function startServer() {
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    if (process.env.DISABLE_HMR === 'true') {
      app.get('/@vite-plugin-pwa/pwa-entry-point-loaded', (_req, res) => {
        res
          .status(200)
          .set({
            'Content-Type': 'application/javascript; charset=utf-8',
            'Cache-Control': 'no-store',
          })
          .send('export default function registerDevSW() {}\n');
      });

      app.get('/dev-sw.js', (_req, res) => {
        res
          .status(200)
          .set({
            'Content-Type': 'application/javascript; charset=utf-8',
            'Cache-Control': 'no-store',
          })
          .send(`
self.addEventListener('install', () => {
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map((key) => caches.delete(key)));
    await self.registration.unregister();
    const clients = await self.clients.matchAll({ type: 'window' });
    for (const client of clients) {
      client.navigate(client.url);
    }
  })());
});
`);
      });
    }

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.use('*', async (req, res, next) => {
      const url = req.originalUrl;
      try {
        let template = await import('fs').then((fs) =>
          fs.readFileSync(path.resolve(__dirname, 'index.html'), 'utf-8')
        );
        template = await vite.transformIndexHtml(url, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e: any) {
        vite.ssrFixStacktrace(e);
        next(e);
      }
    });
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  httpServer.listen(PORT, () => {
    console.log(`Server PT Sapta Manunggal Karya ME Monitoring running on http://localhost:${PORT}`);
  });
}

startServer();
