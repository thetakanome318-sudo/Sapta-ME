import express from 'express';
import http from 'http';
import crypto from 'crypto';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, FunctionDeclaration } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '50mb' }));

// Temporary in-memory file & PDF download store for Android WebView / APK DownloadManager & Mobile Browser compatibility
interface TempFileEntry {
  buffer: Buffer;
  filename: string;
  contentType: string;
  expiresAt: number;
}

const tempFileStore = new Map<string, TempFileEntry>();
const FILE_TTL_MS = 30 * 60 * 1000;
const FILE_MAX_ENTRIES = 100;

const setTempCorsHeaders = (res: express.Response) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, X-Requested-With');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, Content-Length, Accept-Ranges');
};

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
  setTempCorsHeaders(res);
  pruneTempFileStore();
  const token = String(req.params.token || '');
  const entry = tempFileStore.get(token);
  if (!entry) {
    return res.status(404).send('Tautan unduhan file telah kedaluwarsa. Silakan unduh ulang dari aplikasi.');
  }

  const inline = req.query.inline === '1';
  const disposition = inline ? 'inline' : 'attachment';
  const totalLength = entry.buffer.length;

  res.setHeader('Content-Type', entry.contentType);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Disposition', `${disposition}; filename="${entry.filename}"`);
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');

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

app.options('/api/pdf/*', (_req, res) => {
  setTempCorsHeaders(res);
  return res.status(204).end();
});

app.options('/api/file/*', (_req, res) => {
  setTempCorsHeaders(res);
  return res.status(204).end();
});

app.post(
  '/api/pdf/temp',
  express.raw({ type: '*/*', limit: '50mb' }),
  (req, res) => {
    setTempCorsHeaders(res);
    try {
      let body: Buffer | null = Buffer.isBuffer(req.body) ? req.body : null;

      // Also support JSON base64 payload if sent with application/json
      if (!body && req.body && typeof req.body === 'object' && typeof req.body.base64 === 'string') {
        const rawB64 = req.body.base64.replace(/^data:[^;]+;base64,/, '');
        body = Buffer.from(rawB64, 'base64');
      }

      if (!body || body.length < 8 || body.subarray(0, 4).toString('ascii') !== '%PDF') {
        return res.status(400).json({ success: false, error: 'Payload PDF tidak valid.' });
      }

      pruneTempFileStore();
      const token = crypto.randomBytes(16).toString('hex');
      const filename = sanitizePdfFilename(req.query.filename || req.body?.filename);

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

app.post('/api/pdf/temp-base64', express.json({ limit: '60mb' }), (req, res) => {
  setTempCorsHeaders(res);
  try {
    const rawBase64 = typeof req.body?.base64 === 'string' ? req.body.base64 : '';
    const cleaned = rawBase64.replace(/^data:[^;]+;base64,/, '').trim();
    if (!cleaned) {
      return res.status(400).json({ success: false, error: 'Payload base64 PDF kosong.' });
    }
    const body = Buffer.from(cleaned, 'base64');
    if (body.length < 8 || body.subarray(0, 4).toString('ascii') !== '%PDF') {
      return res.status(400).json({ success: false, error: 'Payload base64 PDF tidak valid.' });
    }

    pruneTempFileStore();
    const token = crypto.randomBytes(16).toString('hex');
    const filename = sanitizePdfFilename(req.body?.filename || req.query.filename);

    tempFileStore.set(token, {
      buffer: body,
      filename,
      contentType: 'application/pdf',
      expiresAt: Date.now() + FILE_TTL_MS,
    });

    const downloadUrl = `/api/pdf/download/${token}/${encodeURIComponent(filename)}`;
    return res.json({ success: true, token, filename, downloadUrl });
  } catch (error: any) {
    console.error('Error caching temp base64 PDF:', error);
    return res.status(500).json({ success: false, error: 'Gagal menyiapkan tautan unduhan PDF.' });
  }
});

app.post(
  '/api/file/temp',
  express.raw({ type: '*/*', limit: '50mb' }),
  (req, res) => {
    setTempCorsHeaders(res);
    try {
      let body: Buffer | null = Buffer.isBuffer(req.body) ? req.body : null;
      if (!body && req.body && typeof req.body === 'object' && typeof req.body.base64 === 'string') {
        const rawB64 = req.body.base64.replace(/^data:[^;]+;base64,/, '');
        body = Buffer.from(rawB64, 'base64');
      }
      if (!body || body.length === 0) {
        return res.status(400).json({ success: false, error: 'Payload file kosong.' });
      }

      pruneTempFileStore();
      const token = crypto.randomBytes(16).toString('hex');
      const filename = sanitizeFilename(req.query.filename || req.body?.filename, 'unduhan_smk.bin');
      const contentType = resolveMimeType(
        filename,
        typeof req.query.type === 'string' ? req.query.type : undefined
      );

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

app.post('/api/file/temp-base64', express.json({ limit: '60mb' }), (req, res) => {
  setTempCorsHeaders(res);
  try {
    const rawBase64 = typeof req.body?.base64 === 'string' ? req.body.base64 : '';
    const cleaned = rawBase64.replace(/^data:[^;]+;base64,/, '').trim();
    if (!cleaned) {
      return res.status(400).json({ success: false, error: 'Payload base64 file kosong.' });
    }
    const body = Buffer.from(cleaned, 'base64');
    if (body.length === 0) {
      return res.status(400).json({ success: false, error: 'Payload file kosong.' });
    }

    pruneTempFileStore();
    const token = crypto.randomBytes(16).toString('hex');
    const filename = sanitizeFilename(req.body?.filename || req.query.filename, 'unduhan_smk.bin');
    const contentType = resolveMimeType(
      filename,
      typeof req.body?.type === 'string' ? req.body.type : undefined
    );

    tempFileStore.set(token, {
      buffer: body,
      filename,
      contentType,
      expiresAt: Date.now() + FILE_TTL_MS,
    });

    const downloadUrl = `/api/file/download/${token}/${encodeURIComponent(filename)}`;
    return res.json({ success: true, token, filename, downloadUrl });
  } catch (error: any) {
    console.error('Error caching temp base64 file:', error);
    return res.status(500).json({ success: false, error: 'Gagal menyiapkan tautan unduhan file.' });
  }
});

app.get('/api/pdf/download/:token/:filename?', handleTempFileDownload);
app.head('/api/pdf/download/:token/:filename?', handleTempFileDownload);
app.get('/api/file/download/:token/:filename?', handleTempFileDownload);
app.head('/api/file/download/:token/:filename?', handleTempFileDownload);

const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';

// Shared Gemini Client
const getAiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi pada panel Settings > Secrets.');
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

// Dedicated v1beta TTS Client for Gemini 3.8 TTS (speechMetadata & speechConfig require v1beta)
let cachedTtsAi: GoogleGenAI | null = null;
const getTtsAiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi pada panel Settings > Secrets.');
  }
  if (!cachedTtsAi) {
    cachedTtsAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedTtsAi;
};

const AI_BOT_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'navigate_to_menu',
    description:
      'Buka atau pindahkan halaman aplikasi ke menu tertentu sesuai permintaan teks atau suara pengguna.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        menuId: {
          type: Type.STRING,
          description:
            'ID menu tujuan: spbj-list (Daftar Pekerjaan), spbj-summary (Rangkuman), persiapan-pekerjaan, boq, perhitungan-manual, alokasi-material, pengambilan-material, file-material, asbuilt-drawing, mandor, monitoring-manpower, bop, bop-angkutan, bop-buruh, wage-advance, bop-operasional, bop-sewa-mobil, operasional-pm-laporan, monitoring-pekerjaan, monitoring-kurva-s, monitoring-realisasi, monitoring-tagging, monitoring-timeline, monitoring-alat, monitoring-apd, monitoring-mdu, monitoring-nonmdu, monitoring-bongkar, map-maker, warehouse-ambon, warehouse-tual, presentation, whatsapp-report, master-data',
        },
      },
      required: ['menuId'],
    },
  },
  {
    name: 'create_spbj_contract',
    description: 'Tambahkan kontrak SPBJ PLN baru ke Daftar SPBJ Kontrak.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        spbjNumber: { type: Type.STRING, description: 'Nomor surat perjanjian/SPBJ' },
        projectName: { type: Type.STRING, description: 'Nama pekerjaan/proyek' },
        up3Name: { type: Type.STRING, description: 'Nama UP3 PLN (misal UP3 Tual, UP3 Ambon)' },
        contractValue: { type: Type.STRING, description: 'Nilai kontrak berformat Rp...' },
        startDate: { type: Type.STRING, description: 'Tanggal mulai (misal 01-Dec-2026)' },
        contractEndDate: { type: Type.STRING, description: 'Tanggal berakhir (misal 31-Dec-2026)' },
        scopeOfWork: { type: Type.STRING, description: 'Lingkup pekerjaan singkat' },
      },
      required: ['spbjNumber', 'projectName', 'up3Name', 'contractValue'],
    },
  },
  {
    name: 'create_boq_item',
    description: 'Tambahkan item pekerjaan atau material baru ke Bill of Quantities (BOQ).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        spbjId: { type: Type.STRING, description: 'ID SPBJ terkait jika ada (misal SPBJ-001)' },
        category: { type: Type.STRING, description: 'Kategori: MDU JTM, MDU JTR, MDU Gardu, Jasa Pasang, atau Sipil' },
        materialName: { type: Type.STRING, description: 'Uraian pekerjaan / nama material' },
        unit: { type: Type.STRING, description: 'Satuan (btg, mtr, set, unit, bh, kms)' },
        rabVolume: { type: Type.NUMBER, description: 'Volume RAB/Kontrak' },
        unitPrice: { type: Type.NUMBER, description: 'Harga satuan dalam Rupiah (angka saja)' },
      },
      required: ['category', 'materialName', 'unit', 'rabVolume', 'unitPrice'],
    },
  },
  {
    name: 'add_operational_pm_entry',
    description:
      'Catat transaksi kas Debet (uang masuk) atau Kredit (pengeluaran) pada menu Laporan Operasional PM milik user yang sedang login.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        type: { type: Type.STRING, description: 'Debet atau Kredit' },
        date: { type: Type.STRING, description: 'Tanggal format YYYY-MM-DD' },
        description: { type: Type.STRING, description: 'Uraian transaksi / pengeluaran' },
        amount: { type: Type.NUMBER, description: 'Nominal dalam Rupiah (angka positif)' },
        pekerjaan: { type: Type.STRING, description: 'Nama pekerjaan / lokasi terkait' },
        keterangan: { type: Type.STRING, description: 'Catatan tambahan seperti Nota / Bukti TF' },
        spbjId: { type: Type.STRING, description: 'ID SPBJ opsional' },
      },
      required: ['type', 'description', 'amount', 'pekerjaan'],
    },
  },
  {
    name: 'create_manual_calculation',
    description:
      'Buat lembar Perhitungan Manual Pekerjaan baru lengkap dengan daftar material terpasang vs kontrak untuk menghitung deviasi/surplus otomatis.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        jobName: { type: Type.STRING, description: 'Nama pekerjaan' },
        location: { type: Type.STRING, description: 'Lokasi pekerjaan' },
        spbjId: { type: Type.STRING, description: 'ID SPBJ opsional' },
        items: {
          type: Type.ARRAY,
          description: 'Daftar item material yang dihitung',
          items: {
            type: Type.OBJECT,
            properties: {
              itemCode: { type: Type.STRING },
              category: { type: Type.STRING },
              materialName: { type: Type.STRING },
              unit: { type: Type.STRING },
              unitPrice: { type: Type.NUMBER },
              contractQty: { type: Type.NUMBER },
              installedQty: { type: Type.NUMBER },
            },
            required: ['materialName', 'unit', 'unitPrice', 'contractQty', 'installedQty'],
          },
        },
      },
      required: ['jobName', 'items'],
    },
  },
  {
    name: 'add_asbuilt_element',
    description:
      'Tambahkan tiang, gardu, jalur kabel, atau teks keterangan ke sheet As-Built Drawing aktif atau buat sheet As-Built Drawing baru.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        targetSheetTitle: {
          type: Type.STRING,
          description: 'Judul sheet baru jika ingin membuat sheet baru, atau kosongkan untuk menambah ke sheet aktif.',
        },
        locationName: { type: Type.STRING, description: 'Nama lokasi untuk etiket jika membuat sheet baru' },
        nodes: {
          type: Type.ARRAY,
          description: 'Daftar tiang/gardu baru yang ditambahkan',
          items: {
            type: Type.OBJECT,
            properties: {
              kind: { type: Type.STRING, description: 'tiang-tm | tiang-tr | gardu-cantol | gardu-portal' },
              workStatus: { type: Type.STRING, description: 'baru | rehab | bongkar | existing' },
              code: { type: Type.STRING, description: 'Kode tiang misal TR3, TM1' },
              poleIndex: { type: Type.STRING },
              poleTotal: { type: Type.STRING },
              x: { type: Type.NUMBER, description: 'Koordinat X antara 80 sampai 920' },
              y: { type: Type.NUMBER, description: 'Koordinat Y antara 80 sampai 680' },
              hasGrounding: { type: Type.BOOLEAN },
            },
            required: ['kind', 'workStatus', 'code', 'x', 'y'],
          },
        },
        annotations: {
          type: Type.ARRAY,
          description: 'Daftar teks keterangan pada gambar',
          items: {
            type: Type.OBJECT,
            properties: {
              text: { type: Type.STRING },
              x: { type: Type.NUMBER },
              y: { type: Type.NUMBER },
            },
            required: ['text', 'x', 'y'],
          },
        },
      },
    },
  },
  {
    name: 'export_document_file',
    description:
      'Buat dan langsung unduh dokumen PDF, CSV, TXT, atau Markdown berisi dokumen, surat, BOQ, jadwal, kode, atau laporan yang diminta pengguna (berfungsi lancar di Web dan Android).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        format: { type: Type.STRING, description: 'pdf | csv | txt | md | json' },
        filename: { type: Type.STRING, description: 'Nama file tanpa atau dengan ekstensi' },
        title: { type: Type.STRING, description: 'Judul utama dokumen' },
        content: { type: Type.STRING, description: 'Isi lengkap dokumen yang akan diekspor' },
      },
      required: ['format', 'filename', 'title', 'content'],
    },
  },
  {
    name: 'add_mandor',
    description:
      'Tambahkan data Mandor baru ke Database Mandor (pilihan SPBJ dan lokasi bersifat opsional, hanya nama mandor yang wajib).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING, description: 'Nama lengkap mandor' },
        phone: { type: Type.STRING, description: 'Nomor telepon / WhatsApp opsional' },
        workLocation: { type: Type.STRING, description: 'Lokasi pekerjaan utama opsional' },
        spbjId: { type: Type.STRING, description: 'ID atau nomor SPBJ opsional' },
        subcontractorTeam: { type: Type.STRING, description: 'Nama tim / subkontraktor opsional' },
        specialization: { type: Type.STRING, description: 'Spesialisasi mandor opsional' },
        notes: { type: Type.STRING, description: 'Catatan opsional' },
      },
      required: ['name'],
    },
  },
  {
    name: 'add_manpower',
    description: 'Tambahkan personil Man Power baru ke Daftar Man Power & KTP.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING, description: 'Nama lengkap pekerja / manpower' },
        role: { type: Type.STRING, description: 'Posisi atau keahlian pekerja (opsional)' },
        ktpNumber: { type: Type.STRING, description: 'Nomor NIK/KTP opsional' },
        mandorName: { type: Type.STRING, description: 'Nama mandor penanggung jawab opsional' },
        phone: { type: Type.STRING, description: 'Nomor HP opsional' },
      },
      required: ['name'],
    },
  },
];

// 1. Endpoint JSA & Risk Analysis
app.post('/api/gemini/jsa-analyze', async (req, res) => {
  try {
    const { taskTitle, location, voltageLevel, ppeList } = req.body || {};
    const ai = getAiClient();

    const prompt = `Analisis Keselamatan Kerja (Job Safety Analysis - JSA) untuk pekerjaan Mekanikal Elektrikal:
- Judul Pekerjaan: ${taskTitle}
- Lokasi Proyek: ${location}
- Tingkat Tegangan / Bahaya: ${voltageLevel}
- APD Terpasang: ${Array.isArray(ppeList) ? ppeList.join(', ') : 'Belum ditentukan'}

Berikan rekomendasi JSA komprehensif berstandar K3 Kelistrikan (PUIL 2020 / SNI) dalam format JSON terstruktur dengan properti:
- riskLevel: String ("Rendah" | "Sedang" | "Tinggi" | "Kritis")
- summary: String (Penjelasan singkat potensi bahaya utama)
- potentialHazards: Array of String (Daftar bahaya spesifik kelistrikan/mekanikal)
- requiredPpe: Array of String (Daftar APD wajib yang harus dipakai, misal Sepatu VDE 10kV, Helm K3, Sarung Tangan Isolasi)
- safetySteps: Array of String (Langkah pencegahan dan kontrol bahaya sebelum & saat bekerja, misal LOTO, tes megger)
- puilReference: String (Referensi pasal/pasal PUIL 2020 atau norma K3 terkait)`;

    const response = await ai.models.generateContent({
      model: DEFAULT_GEMINI_MODEL,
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
    const { projectName, projectLocation, date, workersCount, tasksSummary, safetyIncidents, equipmentNotes } = req.body || {};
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
      model: DEFAULT_GEMINI_MODEL,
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
    const { message, conversationHistory } = req.body || {};
    if (typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ success: false, error: 'Pesan pertanyaan tidak boleh kosong.' });
    }
    const ai = getAiClient();

    const contents: any[] = [];
    if (Array.isArray(conversationHistory)) {
      for (const item of conversationHistory.slice(-20)) {
        if (item && typeof item.text === 'string' && item.text.trim()) {
          contents.push({
            role: item.role === 'user' ? 'user' : 'model',
            parts: [{ text: item.text }],
          });
        }
      }
    }
    contents.push({ role: 'user', parts: [{ text: message }] });

    const response = await ai.models.generateContent({
      model: DEFAULT_GEMINI_MODEL,
      contents,
      config: {
        systemInstruction: `Anda adalah "Asisten AI Teknik ME PT Sapta Manunggal Karya", pakar kelistrikan dan mekanikal lapangan.
Anda menguasai Standar PUIL 2020, SNI Kelistrikan, Prosedur LOTO (Lockout Tagout), Pengujian Tahanan Isolasi (Megger), Grounding (< 1 Ohm), Pemasangan Busduct, Panel MDP/LDP, Trafo 20kV, Genset, dan Regulasi K3 Kemnaker.
Jawablah dengan jelas, sopan, teknis namun mudah dipahami, serta utamakan keselamatan kerja pekerja kelistrikan.`,
      },
    });

    return res.json({ success: true, reply: response.text || '' });
  } catch (error: any) {
    console.error('Error in AI Assistant:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Gagal memproses pertanyaan asisten AI',
    });
  }
});

// 4. Universal AI Bot Endpoint (Multimodal + Search Grounding + App Automation Function Calling)
app.post('/api/gemini/bot', async (req, res) => {
  try {
    const {
      message,
      history,
      attachments,
      appContext,
      useWebSearch,
      enableAppTools,
      pendingToolTurn,
    } = req.body || {};

    const ai = getAiClient();

    const systemInstruction = `Anda adalah "ETOCK", asisten AI maskot kucing hitam yang cerdas, sigap, dan ramah di aplikasi Monitoring Proyek ME PT Sapta Manunggal Karya.
Anda dapat menerima perintah TEKS maupun PERINTAH SUARA (speech-to-text Bahasa Indonesia) dan dapat melakukan APA SAJA sesuai permintaan pengguna, antara lain:
1. Menjawab pertanyaan apa pun secara umum maupun teknis (kelistrikan PUIL 2020, JTM/JTR 20kV, Gardu Distribusi, perhitungan RAB/BOQ, manajemen proyek, penulisan surat resmi/BAST/SPK/WhatsApp, pemrograman, analisis data, terjemahan, matematika, dan lainnya).
2. Menganalisis file atau foto yang dilampirkan pengguna (gambar lapangan, foto nota/TUG, PDF kontrak/BOQ, CSV, JSON, atau teks).
3. Mengoperasikan aplikasi secara langsung melalui tool/function calling bila diminta pengguna: membuka menu (Daftar Pekerjaan/spbj-list, Rangkuman/spbj-summary, Monitoring Kurva S/monitoring-kurva-s, File Material/file-material, Pengambilan Material/pengambilan-material, Mandor/mandor, BOQ/boq, Map Maker/map-maker, dll.), menambah SPBJ, menambah item BOQ, menambah Mandor atau Man Power, mencatat Debet/Kredit Operasional PM, membuat Perhitungan Manual, menambah elemen As-Built Drawing, serta mengekspor & mengunduh file PDF/CSV/TXT/Markdown.
4. Mencari informasi terkini dari web apabila fitur Pencarian Web aktif.

Aturan respons:
- Perkenalkan diri sebagai ETOCK bila disapa.
- Gunakan Bahasa Indonesia yang jelas, ringkas, ramah, dan langsung pada solusi (atau gunakan bahasa sesuai prompt pengguna).
- Untuk perintah suara yang mungkin mengandung sedikit kesalahan eja fonetik (misal "es pe be je", "kurpa es", "bek o kyu", "buka menu mandor"), pahami maksud pengguna dan langsung eksekusi tool yang sesuai secara akurat.
- Untuk angka keuangan/teknis gunakan format rapi.
- Konteks data aplikasi saat ini (real-time):
${appContext ? JSON.stringify(appContext).slice(0, 14000) : 'Tidak ada konteks tambahan.'}`;

    const tools: any[] = [];
    if (useWebSearch) {
      tools.push({ googleSearch: {} });
    }
    if (enableAppTools !== false) {
      tools.push({ functionDeclarations: AI_BOT_FUNCTION_DECLARATIONS });
    }

    const config: any = {
      systemInstruction,
    };
    if (tools.length > 0) {
      config.tools = tools;
      if (useWebSearch && enableAppTools !== false) {
        config.toolConfig = { includeServerSideToolInvocations: true };
      }
    }

    const contents: any[] = [];
    if (Array.isArray(history)) {
      for (const item of history.slice(-24)) {
        if (item && typeof item.text === 'string' && item.text.trim()) {
          contents.push({
            role: item.role === 'user' ? 'user' : 'model',
            parts: [{ text: item.text }],
          });
        }
      }
    }

    if (pendingToolTurn?.modelContent && Array.isArray(pendingToolTurn?.toolResults)) {
      const userParts: any[] = [];
      if (typeof message === 'string' && message.trim()) {
        userParts.push({ text: message });
      }
      if (Array.isArray(attachments)) {
        for (const att of attachments.slice(0, 4)) {
          if (att?.base64Data && att?.mimeType) {
            userParts.push({
              inlineData: {
                mimeType: att.mimeType,
                data: att.base64Data,
              },
            });
          } else if (att?.textContent) {
            userParts.push({
              text: `\n[Lampiran ${att.name || 'file'}]:\n${String(att.textContent).slice(0, 20000)}`,
            });
          }
        }
      }
      if (userParts.length > 0) {
        contents.push({ role: 'user', parts: userParts });
      }
      contents.push(pendingToolTurn.modelContent);
      contents.push({
        role: 'user',
        parts: pendingToolTurn.toolResults.map((tr: any) => ({
          functionResponse: {
            ...(tr.id ? { id: tr.id } : {}),
            name: tr.name,
            response: tr.response,
          },
        })),
      });
    } else {
      const hasAttachment = Array.isArray(attachments) && attachments.length > 0;
      if ((typeof message !== 'string' || !message.trim()) && !hasAttachment) {
        return res.status(400).json({
          success: false,
          error: 'Silakan masukkan prompt atau lampirkan file terlebih dahulu.',
        });
      }

      const currentParts: any[] = [];
      if (typeof message === 'string' && message.trim()) {
        currentParts.push({ text: message.trim() });
      } else {
        currentParts.push({ text: 'Tolong analisis file terlampir ini dan jelaskan isinya.' });
      }

      if (hasAttachment) {
        for (const att of attachments.slice(0, 4)) {
          if (att?.base64Data && att?.mimeType) {
            currentParts.push({
              inlineData: {
                mimeType: att.mimeType,
                data: att.base64Data,
              },
            });
          } else if (att?.textContent) {
            currentParts.push({
              text: `\n[Lampiran ${att.name || 'file'}]:\n${String(att.textContent).slice(0, 20000)}`,
            });
          }
        }
      }

      contents.push({ role: 'user', parts: currentParts });
    }

    const response = await ai.models.generateContent({
      model: DEFAULT_GEMINI_MODEL,
      contents,
      config,
    });

    const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const groundingSources = groundingChunks
      .filter((c: any) => c?.web?.uri)
      .map((c: any) => ({
        title: c.web.title || c.web.uri,
        uri: c.web.uri,
      }));

    return res.json({
      success: true,
      reply: response.text || '',
      functionCalls: response.functionCalls || [],
      modelContent: response.candidates?.[0]?.content || null,
      groundingSources,
    });
  } catch (error: any) {
    console.error('Error in AI Bot:', error);
    const msg = error?.message || 'Gagal memproses permintaan AI Bot.';
    const status =
      msg.includes('GEMINI_API_KEY') || msg.includes('API_KEY')
        ? 400
        : msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')
        ? 429
        : 500;
    return res.status(status).json({
      success: false,
      error: msg,
    });
  }
});

// 5. ETOCK Voice Audio Transcription Endpoint (gemini-3.5-transcribe)
app.post('/api/gemini/transcribe', async (req, res) => {
  try {
    const { audioBase64, mimeType } = req.body || {};
    if (!audioBase64 || typeof audioBase64 !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Rekaman suara kosong.',
      });
    }

    const ai = getAiClient();
    const cleanedBase64 = audioBase64.replace(/^data:[^;]+;base64,/, '').trim();
    const safeMime =
      typeof mimeType === 'string' && mimeType.startsWith('audio/')
        ? mimeType.split(';')[0]
        : 'audio/webm';

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: safeMime,
              data: cleanedBase64,
            },
          },
          {
            text: 'Transkripsikan rekaman suara perintah kerja ini secara akurat dalam Bahasa Indonesia (atau bahasa yang diucapkan). Istilah umum yang mungkin muncul: ETOCK, SPBJ, BOQ, UP3 Tual, Ambon, Mandor, Manpower, Kurva S, Realisasi, Map Maker, Operasional PM, File Material, PDF, BAST. Keluarkan teks transkripsi bersih tanpa catatan tambahan.',
          },
        ],
      },
    });

    const text = (response.text || '').trim();
    return res.json({ success: true, text });
  } catch (error: any) {
    console.error('Error in ETOCK Audio Transcribe:', error);
    const msg = error?.message || 'Gagal mengenali suara.';
    return res.status(500).json({ success: false, error: msg });
  }
});

// 6. ETOCK Voice Reply TTS Endpoint (gemini-3.8-flash-lite-tts via v1beta)
app.post('/api/gemini/tts', async (req, res) => {
  try {
    const { text } = req.body || {};
    if (!text || typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ success: false, error: 'Teks suara kosong.' });
    }

    const ttsAi = getTtsAiClient();
    const cleanSpeechText = text
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[*_#`~>]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 600);

    if (!cleanSpeechText) {
      return res.status(400).json({ success: false, error: 'Teks suara kosong.' });
    }

    const response = await ttsAi.models.generateContent({
      model: 'gemini-3.8-flash-lite-tts',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: cleanSpeechText,
              speechMetadata: {
                style: 'Friendly, clear, helpful assistant speaking Indonesian naturally',
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Kore' },
          },
        },
      },
    });

    const audioBase64 =
      response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data || '';
    if (!audioBase64) {
      return res.status(500).json({ success: false, error: 'Audio balasan tidak tersedia.' });
    }

    return res.json({
      success: true,
      audioBase64,
      mimeType: 'audio/wav',
    });
  } catch (error: any) {
    console.error('Error in ETOCK TTS:', error);
    return res.status(500).json({
      success: false,
      error: error?.message || 'Gagal menghasilkan suara balasan.',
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
