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

// Temporary in-memory PDF download store for Android WebView / APK DownloadManager compatibility
interface TempPdfEntry {
  buffer: Buffer;
  filename: string;
  expiresAt: number;
}

const tempPdfStore = new Map<string, TempPdfEntry>();
const PDF_TTL_MS = 15 * 60 * 1000;
const PDF_MAX_ENTRIES = 20;

const pruneTempPdfStore = () => {
  const now = Date.now();
  for (const [key, entry] of tempPdfStore.entries()) {
    if (entry.expiresAt <= now) {
      tempPdfStore.delete(key);
    }
  }
  while (tempPdfStore.size >= PDF_MAX_ENTRIES) {
    const oldestKey = tempPdfStore.keys().next().value;
    if (!oldestKey) break;
    tempPdfStore.delete(oldestKey);
  }
};

const sanitizePdfFilename = (rawName: unknown): string => {
  const base = String(rawName || 'laporan_operasional.pdf')
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const clean = base || 'laporan_operasional';
  return clean.toLowerCase().endsWith('.pdf') ? clean : `${clean}.pdf`;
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

      pruneTempPdfStore();
      const token = crypto.randomBytes(16).toString('hex');
      const filename = sanitizePdfFilename(req.query.filename);

      tempPdfStore.set(token, {
        buffer: body,
        filename,
        expiresAt: Date.now() + PDF_TTL_MS,
      });

      const downloadUrl = `/api/pdf/download/${token}/${encodeURIComponent(filename)}`;
      return res.json({ success: true, token, filename, downloadUrl });
    } catch (error: any) {
      console.error('Error caching temp PDF:', error);
      return res.status(500).json({ success: false, error: 'Gagal menyiapkan tautan unduhan PDF.' });
    }
  }
);

app.get('/api/pdf/download/:token/:filename?', (req, res) => {
  pruneTempPdfStore();
  const token = String(req.params.token || '');
  const entry = tempPdfStore.get(token);
  if (!entry) {
    return res.status(404).send('Tautan unduhan PDF telah kedaluwarsa. Silakan buat ulang PDF dari aplikasi.');
  }

  const inline = req.query.inline === '1';
  const disposition = inline ? 'inline' : 'attachment';
  const encodedFilename = encodeURIComponent(entry.filename);

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Length', String(entry.buffer.length));
  res.setHeader(
    'Content-Disposition',
    `${disposition}; filename="${entry.filename}"; filename*=UTF-8''${encodedFilename}`
  );
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  return res.status(200).send(entry.buffer);
});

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
