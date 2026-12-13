import React, { useEffect, useMemo, useRef, useState } from 'react';
import jsPDF from 'jspdf';
import {
  Send,
  Paperclip,
  X,
  Globe,
  Wrench,
  Trash2,
  Copy,
  Check,
  FileDown,
  ArrowUpRight,
  CheckCircle2,
  AlertCircle,
  Loader2,
  FileText,
  Image as ImageIcon,
  Mic,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AsbuiltNode,
  BoqItem,
  Mandor,
  ManpowerRecord,
  ManualJobCalculation,
  OperationalPmItem,
  SpbjContract,
  UserAccount,
} from '../types';
import {
  AiBotAttachmentPayload,
  AiBotFunctionCall,
  AiBotGroundingSource,
  sendAiBotPromptApi,
  synthesizeSpeechApi,
  transcribeAudioApi,
} from '../services/api';
import { exportBlobCrossPlatform, exportPdfCrossPlatform } from '../utils/pdfDownload';
import { EtockAvatar } from './EtockAvatar';

interface ExecutedToolAction {
  name: string;
  ok: boolean;
  summary: string;
  targetMenuId?: string;
}

interface ChatAttachmentPreview {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  base64Data?: string;
  textContent?: string;
  previewUrl?: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
  viaVoice?: boolean;
  attachmentNames?: string[];
  toolActions?: ExecutedToolAction[];
  groundingSources?: AiBotGroundingSource[];
  isError?: boolean;
}

export interface AddAsbuiltElementsPayload {
  targetSheetTitle?: string;
  locationName?: string;
  nodes?: Array<{
    kind: AsbuiltNode['kind'];
    workStatus: AsbuiltNode['workStatus'];
    code: string;
    poleIndex?: string;
    poleTotal?: string;
    x: number;
    y: number;
    hasGrounding?: boolean;
  }>;
  annotations?: Array<{
    text: string;
    x: number;
    y: number;
  }>;
}

interface AiBotViewProps {
  currentUser: UserAccount;
  appContext: Record<string, any>;
  spbjList: SpbjContract[];
  mandors?: Mandor[];
  autoStartVoice?: boolean;
  onConsumedAutoStartVoice?: () => void;
  onNavigateTab: (menuId: string) => void;
  onCreateSpbj: (spbj: SpbjContract) => void;
  onCreateBoqItem: (item: BoqItem) => void;
  onAddOperationalPmItem: (item: Omit<OperationalPmItem, 'id'>) => void;
  onUpsertManualCalculation: (calc: ManualJobCalculation) => void;
  onAddMandor?: (mandor: Mandor) => void;
  onAddManpower?: (manpower: Omit<ManpowerRecord, 'id'>) => void;
  onAddAsbuiltElements: (payload: AddAsbuiltElementsPayload) => {
    sheetTitle: string;
    addedNodes: number;
    addedAnnotations: number;
  };
}

const PROMPT_SUGGESTIONS = [
  {
    title: 'Ringkas Semua Data Proyek',
    prompt:
      'Ringkas kondisi seluruh kontrak SPBJ, BOQ, Perhitungan Manual (surplus/deviasi), serta saldo Operasional PM saya saat ini.',
  },
  {
    title: 'Buka Menu Lewat Suara / Teks',
    prompt: 'Buka menu Monitoring Kurva S untuk melihat progres mingguan proyek.',
  },
  {
    title: 'Catat Kas Operasional PM',
    prompt:
      'Catatkan pengeluaran Operasional PM hari ini sebesar Rp 150.000 untuk pembelian BBM tim lapangan proyek Lisdes Tamangil (Nota BBM).',
  },
  {
    title: 'Ekspor Rangkuman ke PDF',
    prompt:
      'Buatkan dokumen rangkuman progres kontrak SPBJ dan status material proyek lalu langsung export sebagai file PDF.',
  },
  {
    title: 'Tambah Data Mandor Cepat',
    prompt: 'Tambahkan mandor baru bernama Pak Budi dengan lokasi kerja Desa Hoko.',
  },
  {
    title: 'Konsultasi PUIL 2020 & 20kV',
    prompt:
      'Jelaskan standar tahanan pentanahan (grounding) dan jarak aman tiang SUTM 20kV sesuai PUIL 2020 beserta langkah LOTO sebelum pemeliharaan trafo.',
  },
];

const MENU_ALIAS_MAP: Record<string, string> = {
  'daftar pekerjaan': 'spbj-list',
  'daftar spbj': 'spbj-list',
  spbj: 'spbj-list',
  rangkuman: 'spbj-summary',
  'rangkuman 360': 'spbj-summary',
  summary: 'spbj-summary',
  'persiapan pekerjaan': 'persiapan-pekerjaan',
  persiapan: 'persiapan-pekerjaan',
  boq: 'boq',
  'perhitungan manual': 'perhitungan-manual',
  'alokasi material': 'alokasi-material',
  'pengambilan material': 'pengambilan-material',
  'file material': 'file-material',
  'asbuilt': 'asbuilt-drawing',
  'as-built': 'asbuilt-drawing',
  'asbuilt drawing': 'asbuilt-drawing',
  mandor: 'mandor',
  'database mandor': 'mandor',
  manpower: 'monitoring-manpower',
  'daftar manpower': 'monitoring-manpower',
  'monitoring manpower': 'monitoring-manpower',
  bop: 'bop',
  'bop angkutan': 'bop-angkutan',
  'bop buruh': 'bop-buruh',
  'panjar mandor': 'wage-advance',
  'bop operasional': 'bop-operasional',
  'sewa mobil': 'bop-sewa-mobil',
  'operasional pm': 'operasional-pm-laporan',
  'laporan operasional pm': 'operasional-pm-laporan',
  'monitoring pekerjaan': 'monitoring-pekerjaan',
  'kurva s': 'monitoring-kurva-s',
  'monitoring kurva s': 'monitoring-kurva-s',
  realisasi: 'monitoring-realisasi',
  'monitoring realisasi': 'monitoring-realisasi',
  'map maker': 'map-maker',
  'tagging lokasi': 'map-maker',
  'gudang ambon': 'warehouse-ambon',
  'gudang tual': 'warehouse-tual',
  presentasi: 'presentation',
  whatsapp: 'whatsapp-report',
  'master data': 'master-data',
};

const VALID_MENU_IDS = new Set([
  'spbj-list',
  'spbj-summary',
  'persiapan-pekerjaan',
  'boq',
  'perhitungan-manual',
  'alokasi-material',
  'pengambilan-material',
  'file-material',
  'asbuilt-drawing',
  'mandor',
  'monitoring-manpower',
  'bop',
  'bop-angkutan',
  'bop-buruh',
  'wage-advance',
  'bop-operasional',
  'bop-sewa-mobil',
  'operasional-pm-laporan',
  'monitoring-pekerjaan',
  'monitoring-kurva-s',
  'monitoring-realisasi',
  'monitoring-tagging',
  'monitoring-timeline',
  'monitoring-alat',
  'monitoring-apd',
  'monitoring-mdu',
  'monitoring-nonmdu',
  'monitoring-bongkar',
  'map-maker',
  'warehouse-ambon',
  'warehouse-tual',
  'presentation',
  'whatsapp-report',
  'master-data',
]);

const resolveMenuId = (raw: string): string => {
  const cleaned = raw.trim().toLowerCase();
  if (VALID_MENU_IDS.has(cleaned)) return cleaned;
  if (MENU_ALIAS_MAP[cleaned]) return MENU_ALIAS_MAP[cleaned];
  for (const [alias, target] of Object.entries(MENU_ALIAS_MAP)) {
    if (cleaned.includes(alias)) return target;
  }
  return raw.trim();
};

const formatBytes = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const todayIsoDate = () => new Date().toISOString().slice(0, 10);

const normalizeSpbjId = (inputSpbjId: string | undefined, spbjList: SpbjContract[]) => {
  if (!inputSpbjId) return spbjList[0]?.id || 'SPBJ-001';
  const found = spbjList.find(
    (s) =>
      s.id.toLowerCase() === inputSpbjId.toLowerCase() ||
      s.spbjNumber.toLowerCase().includes(inputSpbjId.toLowerCase()) ||
      s.projectName.toLowerCase().includes(inputSpbjId.toLowerCase())
  );
  return found ? found.id : inputSpbjId;
};

export const AiBotView: React.FC<AiBotViewProps> = ({
  currentUser,
  appContext,
  spbjList,
  mandors = [],
  autoStartVoice = false,
  onConsumedAutoStartVoice,
  onNavigateTab,
  onCreateSpbj,
  onCreateBoqItem,
  onAddOperationalPmItem,
  onUpsertManualCalculation,
  onAddMandor,
  onAddManpower,
  onAddAsbuiltElements,
}) => {
  const storageKey = `sm_aibot_messages_v1_${currentUser.id}`;

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore read errors
    }
    return [];
  });

  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<ChatAttachmentPreview[]>([]);
  const [useWebSearch, setUseWebSearch] = useState(false);
  const [enableAppTools, setEnableAppTools] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingStage, setLoadingStage] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  // Voice Command & Speech Reply States
  const [voiceState, setVoiceState] = useState<'idle' | 'speech-api' | 'recording' | 'transcribing'>('idle');
  const [voiceSeconds, setVoiceSeconds] = useState(0);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [autoSendVoice, setAutoSendVoice] = useState(true);
  const [speakReplyEnabled, setSpeakReplyEnabled] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const voiceTranscriptRef = useRef<string>('');
  const manualStopRef = useRef<boolean>(false);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const autoSendVoiceRef = useRef<boolean>(autoSendVoice);
  autoSendVoiceRef.current = autoSendVoice;

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(messages.slice(-40)));
    } catch {
      // ignore quota error
    }
  }, [messages, storageKey]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  useEffect(() => {
    if (voiceState !== 'speech-api' && voiceState !== 'recording') {
      setVoiceSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setVoiceSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [voiceState]);

  const stopSpeaking = () => {
    try {
      if (activeAudioRef.current) {
        activeAudioRef.current.pause();
        activeAudioRef.current = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore
    }
    setIsSpeaking(false);
  };

  const cleanupVoiceResources = () => {
    try {
      if (recognitionRef.current) {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
        recognitionRef.current = null;
      }
    } catch {
      // ignore
    }
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      mediaRecorderRef.current = null;
    } catch {
      // ignore
    }
    try {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    return () => {
      cleanupVoiceResources();
      stopSpeaking();
    };
  }, []);

  const activeSpbjCount = useMemo(() => spbjList.length, [spbjList]);

  const speakResponseText = async (replyText: string) => {
    if (!speakReplyEnabled || !replyText.trim()) return;
    stopSpeaking();
    setIsSpeaking(true);

    const shortText = replyText
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[*_#`~>]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 480);

    if (!shortText) {
      setIsSpeaking(false);
      return;
    }

    try {
      const audioBase64 = await synthesizeSpeechApi(shortText);
      if (audioBase64) {
        const audio = new Audio(`data:audio/wav;base64,${audioBase64}`);
        activeAudioRef.current = audio;
        audio.onended = () => {
          setIsSpeaking(false);
          activeAudioRef.current = null;
        };
        audio.onerror = () => {
          setIsSpeaking(false);
          activeAudioRef.current = null;
        };
        await audio.play();
        return;
      }
    } catch {
      // Fallback to browser Web Speech Synthesis below
    }

    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const utter = new SpeechSynthesisUtterance(shortText);
        utter.lang = 'id-ID';
        utter.rate = 1.04;
        utter.onend = () => setIsSpeaking(false);
        utter.onerror = () => setIsSpeaking(false);
        window.speechSynthesis.speak(utter);
        return;
      }
    } catch {
      // ignore
    }
    setIsSpeaking(false);
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError(null);
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const remainingSlots = Math.max(0, 4 - attachments.length);
    const picked = files.slice(0, remainingSlots);
    if (files.length > remainingSlots) {
      setFileError('Maksimal 4 lampiran file per pesan.');
    }

    const nextItems: ChatAttachmentPreview[] = [];
    for (const file of picked) {
      if (file.size > 12 * 1024 * 1024) {
        setFileError(`File "${file.name}" melebihi batas 12 MB.`);
        continue;
      }

      const lowerName = file.name.toLowerCase();
      const isTextLike =
        file.type.startsWith('text/') ||
        lowerName.endsWith('.csv') ||
        lowerName.endsWith('.json') ||
        lowerName.endsWith('.txt') ||
        lowerName.endsWith('.md') ||
        lowerName.endsWith('.kml') ||
        lowerName.endsWith('.geojson');

      if (isTextLike) {
        const textContent = await file.text();
        nextItems.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          mimeType: file.type || 'text/plain',
          sizeBytes: file.size,
          textContent: textContent.slice(0, 25000),
        });
      } else {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Gagal membaca file.'));
          reader.readAsDataURL(file);
        });
        const base64Data = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
        nextItems.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          mimeType:
            file.type ||
            (lowerName.endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream'),
          sizeBytes: file.size,
          base64Data,
          previewUrl: file.type.startsWith('image/') ? dataUrl : undefined,
        });
      }
    }

    if (nextItems.length > 0) {
      setAttachments((prev) => [...prev, ...nextItems]);
    }
    e.target.value = '';
  };

  const removeAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  };

  const generateReplyPdf = async (title: string, bodyText: string, rawFilename?: string) => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 16;
    const maxWidth = pageWidth - margin * 2;

    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, pageWidth, 24, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('PT SAPTA MANUNGGAL KARYA - DIVISI ME', margin, 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(`Dokumen Asisten ETOCK  |  User: ${currentUser.name}  |  ${todayIsoDate()}`, margin, 18);

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    const titleLines = doc.splitTextToSize(title || 'Dokumen Asisten ETOCK', maxWidth);
    let y = 34;
    for (const line of titleLines) {
      doc.text(line, margin, y);
      y += 6;
    }

    doc.setDrawColor(203, 213, 225);
    doc.line(margin, y, pageWidth - margin, y);
    y += 7;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(30, 41, 59);

    const paragraphs = bodyText.replace(/\r\n/g, '\n').split('\n');
    for (const para of paragraphs) {
      const cleanLine = para.replace(/^#{1,4}\s*/, '').replace(/\*\*(.*?)\*\*/g, '$1');
      if (!cleanLine.trim()) {
        y += 3.5;
        continue;
      }
      const wrapped = doc.splitTextToSize(cleanLine, maxWidth);
      for (const wLine of wrapped) {
        if (y > pageHeight - 16) {
          doc.addPage();
          y = 18;
        }
        doc.text(wLine, margin, y);
        y += 5.2;
      }
    }

    const filename = rawFilename || `ETOCK_${todayIsoDate()}.pdf`;
    await exportPdfCrossPlatform(doc, filename);
  };

  const executeFunctionCalls = async (
    calls: AiBotFunctionCall[]
  ): Promise<{
    actions: ExecutedToolAction[];
    toolResults: Array<{ id?: string; name: string; response: any }>;
  }> => {
    const actions: ExecutedToolAction[] = [];
    const toolResults: Array<{ id?: string; name: string; response: any }> = [];

    for (const call of calls) {
      const args = call.args || {};
      try {
        if (call.name === 'navigate_to_menu') {
          const rawMenu = String(args.menuId || '').trim();
          const menuId = resolveMenuId(rawMenu);
          if (!menuId) throw new Error('menuId kosong.');
          onNavigateTab(menuId);
          const summary = `Membuka menu "${menuId}"`;
          actions.push({ name: call.name, ok: true, summary, targetMenuId: menuId });
          toolResults.push({
            id: call.id,
            name: call.name,
            response: { ok: true, navigatedTo: menuId },
          });
        } else if (call.name === 'create_spbj_contract') {
          const spbjNumber = String(args.spbjNumber || '').trim();
          const projectName = String(args.projectName || '').trim();
          const up3Name = String(args.up3Name || 'UP3 Tual').trim();
          const contractValue = String(args.contractValue || 'Rp 0').trim();
          if (!spbjNumber || !projectName) {
            throw new Error('Nomor SPBJ dan Nama Pekerjaan wajib diisi.');
          }
          const newSpbj: SpbjContract = {
            id: `SPBJ-${Date.now().toString().slice(-5)}`,
            spbjNumber,
            projectName,
            up3Name,
            contractValue,
            startDate: String(args.startDate || todayIsoDate()),
            contractEndDate: String(args.contractEndDate || '31-Dec-2026'),
            vendorCompany: 'PT Sapta Manunggal Karya',
            status: 'Aktif',
            scopeOfWork: String(args.scopeOfWork || projectName),
          };
          onCreateSpbj(newSpbj);
          const summary = `Menambah kontrak SPBJ ${spbjNumber} (${projectName})`;
          actions.push({ name: call.name, ok: true, summary, targetMenuId: 'spbj-list' });
          toolResults.push({
            id: call.id,
            name: call.name,
            response: { ok: true, id: newSpbj.id, spbjNumber, projectName },
          });
        } else if (call.name === 'create_boq_item') {
          const category = String(args.category || 'MDU JTM').trim();
          const materialName = String(args.materialName || '').trim();
          const unit = String(args.unit || 'bh').trim();
          const contractVolume = Number(args.rabVolume || 0);
          const unitPrice = Number(args.unitPrice || 0);
          if (!materialName) throw new Error('Nama material/pekerjaan BOQ wajib diisi.');

          const spbjId = normalizeSpbjId(args.spbjId, spbjList);
          const totalPrice = contractVolume * unitPrice;
          const newItem: BoqItem = {
            id: `BOQ-${Date.now().toString().slice(-5)}`,
            itemCode: `ETOCK-${Math.floor(100 + Math.random() * 900)}`,
            spbjId,
            category,
            materialOrWork: materialName,
            unit,
            contractVolume,
            realizedVolume: 0,
            unitPrice,
            totalPrice,
            realizedPrice: 0,
          };
          onCreateBoqItem(newItem);
          const summary = `Menambah item BOQ "${materialName}" (${contractVolume} ${unit})`;
          actions.push({ name: call.name, ok: true, summary, targetMenuId: 'boq' });
          toolResults.push({
            id: call.id,
            name: call.name,
            response: { ok: true, id: newItem.id, materialOrWork: materialName, totalPrice },
          });
        } else if (call.name === 'add_operational_pm_entry') {
          const rawType = String(args.type || 'Kredit').toLowerCase();
          const entryType: 'Debet' | 'Kredit' = rawType.includes('debet') ? 'Debet' : 'Kredit';
          const amount = Math.abs(Number(args.amount || 0));
          const description = String(args.description || '').trim();
          const pekerjaan = String(args.pekerjaan || 'Operasional').trim();
          const date = String(args.date || todayIsoDate());
          const keterangan = String(args.keterangan || 'Input via ETOCK').trim();
          if (!description || amount <= 0) {
            throw new Error('Uraian dan nominal transaksi harus valid.');
          }

          onAddOperationalPmItem({
            date,
            description,
            type: entryType,
            amount,
            pekerjaan,
            keterangan,
            spbjId: args.spbjId ? normalizeSpbjId(args.spbjId, spbjList) : undefined,
            createdBy: currentUser.name,
            ownerUserId: currentUser.id,
            ownerUsername: currentUser.username,
          });
          const summary = `Mencatat ${entryType} Operasional PM Rp ${amount.toLocaleString('id-ID')} (${description})`;
          actions.push({
            name: call.name,
            ok: true,
            summary,
            targetMenuId: 'operasional-pm-laporan',
          });
          toolResults.push({
            id: call.id,
            name: call.name,
            response: { ok: true, type: entryType, amount, description, pekerjaan, date },
          });
        } else if (call.name === 'create_manual_calculation') {
          const jobName = String(args.jobName || '').trim();
          const itemsInput = Array.isArray(args.items) ? args.items : [];
          if (!jobName || itemsInput.length === 0) {
            throw new Error('Nama pekerjaan dan minimal 1 item perhitungan diperlukan.');
          }
          const resolvedSpbjId = args.spbjId ? normalizeSpbjId(args.spbjId, spbjList) : undefined;
          const matchedSpbj = spbjList.find((s) => s.id === resolvedSpbjId);

          const calc: ManualJobCalculation = {
            id: `MC-${Date.now().toString().slice(-6)}`,
            jobName,
            location: String(args.location || 'Lapangan'),
            spbjId: resolvedSpbjId,
            spbjNumber: matchedSpbj?.spbjNumber,
            contractMode: 'auto_items',
            manualContractValue: 0,
            updatedAt: todayIsoDate(),
            createdBy: currentUser.name,
            notes: 'Dibuat melalui Asisten ETOCK',
            items: itemsInput.map((it: any, idx: number) => ({
              id: `MCI-${Date.now()}-${idx}`,
              itemCode: String(it.itemCode || `ITEM-${idx + 1}`),
              category: String(it.category || 'Material'),
              materialName: String(it.materialName || `Material ${idx + 1}`),
              unit: String(it.unit || 'bh'),
              unitPrice: Number(it.unitPrice || 0),
              contractQty: Number(it.contractQty || 0),
              installedQty: Number(it.installedQty || 0),
            })),
          };
          onUpsertManualCalculation(calc);
          const summary = `Membuat Perhitungan Manual "${jobName}" (${calc.items.length} item)`;
          actions.push({
            name: call.name,
            ok: true,
            summary,
            targetMenuId: 'perhitungan-manual',
          });
          toolResults.push({
            id: call.id,
            name: call.name,
            response: { ok: true, id: calc.id, jobName, itemCount: calc.items.length },
          });
        } else if (call.name === 'add_asbuilt_element') {
          const result = onAddAsbuiltElements({
            targetSheetTitle: args.targetSheetTitle ? String(args.targetSheetTitle) : undefined,
            locationName: args.locationName ? String(args.locationName) : undefined,
            nodes: Array.isArray(args.nodes) ? args.nodes : [],
            annotations: Array.isArray(args.annotations) ? args.annotations : [],
          });
          const summary = `Menambah ${result.addedNodes} node & ${result.addedAnnotations} catatan ke As-Built "${result.sheetTitle}"`;
          actions.push({
            name: call.name,
            ok: true,
            summary,
            targetMenuId: 'asbuilt-drawing',
          });
          toolResults.push({
            id: call.id,
            name: call.name,
            response: { ok: true, ...result },
          });
        } else if (call.name === 'add_mandor') {
          if (!onAddMandor) throw new Error('Fitur tambah mandor belum terhubung.');
          const mandorName = String(args.name || '').trim();
          if (!mandorName) throw new Error('Nama mandor wajib diisi.');
          const matchedSpbj = args.spbjId
            ? spbjList.find(
                (s) =>
                  s.id.toLowerCase() === String(args.spbjId).toLowerCase() ||
                  s.spbjNumber.toLowerCase().includes(String(args.spbjId).toLowerCase()) ||
                  s.projectName.toLowerCase().includes(String(args.spbjId).toLowerCase())
              )
            : undefined;
          const workLocation = String(args.workLocation || '').trim() || '-';
          const newMandor: Mandor = {
            id: `MND-${Date.now().toString().slice(-4)}`,
            name: mandorName,
            phone: String(args.phone || '').trim() || '-',
            projectId: matchedSpbj?.id || '',
            projectName: matchedSpbj?.projectName || '-',
            workLocation,
            subcontractorTeam: String(args.subcontractorTeam || '').trim() || 'Tim Subkontraktor SMK ME',
            workerCount: 0,
            status: 'Aktif On-Site',
            specialization: String(args.specialization || '').trim() || 'Teknisi Mekanikal Elektrikal',
            notes: String(args.notes || '').trim() || '-',
            ktpPhotoUrl:
              'https://images.unsplash.com/photo-1544717305-2782549b5136?w=400&auto=format&fit=crop&q=80',
            locations:
              workLocation !== '-'
                ? [
                    {
                      id: `LOC-PRM-${Date.now()}`,
                      locationName: workLocation,
                      projectName: matchedSpbj?.projectName || '-',
                      status: 'Aktif',
                      date: todayIsoDate(),
                    },
                  ]
                : undefined,
          };
          onAddMandor(newMandor);
          const summary = `Menambah data Mandor "${mandorName}"`;
          actions.push({ name: call.name, ok: true, summary, targetMenuId: 'mandor' });
          toolResults.push({
            id: call.id,
            name: call.name,
            response: { ok: true, id: newMandor.id, name: mandorName, workLocation },
          });
        } else if (call.name === 'add_manpower') {
          if (!onAddManpower) throw new Error('Fitur tambah manpower belum terhubung.');
          const workerName = String(args.name || '').trim();
          if (!workerName) throw new Error('Nama pekerja wajib diisi.');
          const matchedMandor = args.mandorName
            ? mandors.find((m) =>
                m.name.toLowerCase().includes(String(args.mandorName).toLowerCase())
              )
            : undefined;
          onAddManpower({
            name: workerName,
            role: String(args.role || 'Lineman / Teknisi Penarikan Kabel').trim(),
            ktpNumber: args.ktpNumber ? String(args.ktpNumber).trim() : undefined,
            mandorId: matchedMandor?.id,
            mandorName: matchedMandor?.name || (args.mandorName ? String(args.mandorName) : undefined),
            phone: args.phone ? String(args.phone).trim() : undefined,
            status: 'Aktif On-Site',
            joinDate: todayIsoDate(),
          });
          const summary = `Menambah personil Man Power "${workerName}"`;
          actions.push({ name: call.name, ok: true, summary, targetMenuId: 'monitoring-manpower' });
          toolResults.push({
            id: call.id,
            name: call.name,
            response: { ok: true, name: workerName },
          });
        } else if (call.name === 'export_document_file') {
          const format = String(args.format || 'pdf').toLowerCase().trim();
          const title = String(args.title || 'Dokumen Asisten ETOCK').trim();
          const content = String(args.content || '').trim();
          let filename = String(args.filename || `dokumen_etock_${todayIsoDate()}`).trim();

          if (format === 'pdf') {
            if (!filename.toLowerCase().endsWith('.pdf')) filename = `${filename}.pdf`;
            await generateReplyPdf(title, content, filename);
          } else {
            const ext = ['csv', 'txt', 'md', 'json'].includes(format) ? format : 'txt';
            if (!filename.toLowerCase().endsWith(`.${ext}`)) {
              filename = `${filename}.${ext}`;
            }
            const mimeMap: Record<string, string> = {
              csv: 'text/csv;charset=utf-8',
              txt: 'text/plain;charset=utf-8',
              md: 'text/markdown;charset=utf-8',
              json: 'application/json;charset=utf-8',
            };
            const body =
              ext === 'csv' || ext === 'json'
                ? content
                : `${title}\n${'='.repeat(title.length)}\n\n${content}`;
            const blob = new Blob([body], { type: mimeMap[ext] || 'text/plain;charset=utf-8' });
            await exportBlobCrossPlatform(blob, filename);
          }

          const summary = `Mengunduh file ${filename}`;
          actions.push({ name: call.name, ok: true, summary });
          toolResults.push({
            id: call.id,
            name: call.name,
            response: { ok: true, filename, format },
          });
        } else {
          const summary = `Tool "${call.name}" tidak dikenali`;
          actions.push({ name: call.name, ok: false, summary });
          toolResults.push({
            id: call.id,
            name: call.name,
            response: { ok: false, error: 'Unknown function name' },
          });
        }
      } catch (err: any) {
        const msg = err?.message || 'Gagal menjalankan aksi';
        actions.push({ name: call.name, ok: false, summary: `${call.name}: ${msg}` });
        toolResults.push({
          id: call.id,
          name: call.name,
          response: { ok: false, error: msg },
        });
      }
    }

    return { actions, toolResults };
  };

  const handleSend = async (overridePrompt?: string, options?: { fromVoice?: boolean }) => {
    const promptText = (overridePrompt ?? input).trim();
    if ((!promptText && attachments.length === 0) || isLoading) return;

    const currentAttachments = [...attachments];
    const attachmentPayloads: AiBotAttachmentPayload[] = currentAttachments.map((att) => ({
      name: att.name,
      mimeType: att.mimeType,
      base64Data: att.base64Data,
      textContent: att.textContent,
    }));

    const userMessage: ChatMessage = {
      id: `USR-${Date.now()}`,
      role: 'user',
      text: promptText || `Analisis ${currentAttachments.length} file terlampir.`,
      timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
      viaVoice: options?.fromVoice,
      attachmentNames: currentAttachments.map((a) => a.name),
    };

    const historyPayload = messages
      .filter((m) => !m.isError && m.text.trim())
      .slice(-20)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setAttachments([]);
    setFileError(null);
    setIsLoading(true);
    setLoadingStage('ETOCK sedang memproses perintah...');

    try {
      const firstResponse = await sendAiBotPromptApi({
        message: promptText || 'Tolong analisis file terlampir ini secara lengkap.',
        history: historyPayload,
        attachments: attachmentPayloads.length > 0 ? attachmentPayloads : undefined,
        appContext,
        useWebSearch,
        enableAppTools,
      });

      let finalReply = firstResponse.reply;
      let allActions: ExecutedToolAction[] = [];
      let groundingSources = firstResponse.groundingSources || [];

      if (firstResponse.functionCalls && firstResponse.functionCalls.length > 0) {
        setLoadingStage('ETOCK menjalankan aksi di aplikasi...');
        const { actions, toolResults } = await executeFunctionCalls(firstResponse.functionCalls);
        allActions = actions;

        if (firstResponse.modelContent) {
          setLoadingStage('ETOCK menyusun ringkasan hasil...');
          try {
            const followUp = await sendAiBotPromptApi({
              message: promptText || 'Tolong analisis file terlampir ini secara lengkap.',
              history: historyPayload,
              attachments: attachmentPayloads.length > 0 ? attachmentPayloads : undefined,
              appContext,
              useWebSearch,
              enableAppTools,
              pendingToolTurn: {
                modelContent: firstResponse.modelContent,
                toolResults,
              },
            });
            if (followUp.reply?.trim()) {
              finalReply = followUp.reply;
            }
            if (followUp.groundingSources?.length) {
              groundingSources = followUp.groundingSources;
            }
          } catch {
            // Fall back cleanly to action summary below if follow-up call fails
          }
        }
      }

      if (!finalReply?.trim() && allActions.length > 0) {
        finalReply = allActions
          .map((a) => `${a.ok ? 'Selesai' : 'Gagal'}: ${a.summary}`)
          .join('\n');
      }

      const replyText = finalReply || 'Permintaan telah diproses oleh ETOCK.';
      const botMessage: ChatMessage = {
        id: `BOT-${Date.now()}`,
        role: 'model',
        text: replyText,
        timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
        toolActions: allActions.length > 0 ? allActions : undefined,
        groundingSources: groundingSources.length > 0 ? groundingSources : undefined,
      };

      setMessages((prev) => [...prev, botMessage]);

      if (options?.fromVoice && speakReplyEnabled) {
        void speakResponseText(replyText);
      }
    } catch (err: any) {
      const errorMessage: ChatMessage = {
        id: `ERR-${Date.now()}`,
        role: 'model',
        text:
          err?.message ||
          'ETOCK mengalami kendala koneksi AI. Pastikan server berjalan dan GEMINI_API_KEY telah dikonfigurasi di Settings > Secrets.',
        timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
        isError: true,
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
      setLoadingStage('');
    }
  };

  // Fallback / Universal Audio Recording -> Gemini Transcription (works in Android WebView & all browsers)
  const startMediaRecorder = async () => {
    setVoiceNotice(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setVoiceNotice('Browser/perangkat ini tidak mendukung akses mikrofon.');
      setVoiceState('idle');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const chosenMime =
        preferredTypes.find((type) => MediaRecorder.isTypeSupported?.(type)) || '';
      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        try {
          stream.getTracks().forEach((t) => t.stop());
        } catch {
          // ignore
        }
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;

        const chunks = audioChunksRef.current;
        audioChunksRef.current = [];
        if (chunks.length === 0) {
          setVoiceState('idle');
          return;
        }

        setVoiceState('transcribing');
        try {
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const res = String(reader.result || '');
              resolve(res.includes(',') ? res.split(',')[1] : res);
            };
            reader.onerror = () => reject(new Error('Gagal memproses rekaman audio.'));
            reader.readAsDataURL(blob);
          });

          const transcribed = await transcribeAudioApi(base64, blob.type || 'audio/webm');
          if (!transcribed) {
            setVoiceNotice('Suara tidak terdengar jelas. Coba ucapkan perintah sekali lagi.');
            setVoiceState('idle');
            return;
          }

          setVoiceState('idle');
          if (autoSendVoiceRef.current) {
            void handleSend(transcribed, { fromVoice: true });
          } else {
            setInput((prev) => (prev ? `${prev} ${transcribed}` : transcribed));
            textareaRef.current?.focus();
          }
        } catch (err: any) {
          setVoiceNotice(err?.message || 'Gagal mengenali suara.');
          setVoiceState('idle');
        }
      };

      recorder.start(250);
      setVoiceState('recording');
    } catch (err: any) {
      const msg = String(err?.name || err?.message || '').toLowerCase();
      if (msg.includes('notallowed') || msg.includes('permission')) {
        setVoiceNotice(
          'Izin mikrofon ditolak. Izinkan akses mikrofon pada browser/aplikasi Android lalu coba lagi.'
        );
      } else {
        setVoiceNotice('Mikrofon tidak tersedia atau sedang digunakan aplikasi lain.');
      }
      setVoiceState('idle');
    }
  };

  const startVoiceInput = async () => {
    if (isLoading || voiceState !== 'idle') return;
    stopSpeaking();
    setVoiceNotice(null);
    voiceTranscriptRef.current = '';
    manualStopRef.current = false;

    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRec) {
      await startMediaRecorder();
      return;
    }

    try {
      const recognition = new SpeechRec();
      recognitionRef.current = recognition;
      recognition.lang = 'id-ID';
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;

      const basePrefix = input.trim();
      let fellBackToRecorder = false;

      recognition.onresult = (event: any) => {
        let interim = '';
        let finalText = '';
        for (let i = 0; i < event.results.length; i += 1) {
          const phrase = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalText += `${phrase} `;
          } else {
            interim += phrase;
          }
        }
        const combined = `${finalText}${interim}`.trim();
        voiceTranscriptRef.current = combined;
        setInput(basePrefix ? `${basePrefix} ${combined}` : combined);
      };

      recognition.onerror = (event: any) => {
        const errCode = String(event?.error || '').toLowerCase();
        if (errCode === 'aborted' && manualStopRef.current) return;

        // If Web Speech service is unavailable (e.g. Android WebView / offline Speech service), fall back seamlessly to MediaRecorder + Gemini Transcribe
        if (
          errCode === 'service-not-allowed' ||
          errCode === 'network' ||
          errCode === 'language-not-supported'
        ) {
          fellBackToRecorder = true;
          try {
            recognition.abort();
          } catch {
            // ignore
          }
          recognitionRef.current = null;
          setInput(basePrefix);
          void startMediaRecorder();
          return;
        }

        if (errCode === 'not-allowed') {
          setVoiceNotice(
            'Izin mikrofon ditolak. Aktifkan izin mikrofon di pengaturan browser atau aplikasi Android.'
          );
        } else if (errCode === 'no-speech') {
          setVoiceNotice('Tidak ada suara terdeteksi. Ketuk ikon mikrofon lalu bicara dengan jelas.');
        } else if (errCode === 'audio-capture') {
          setVoiceNotice('Mikrofon tidak ditemukan pada perangkat ini.');
        } else {
          setVoiceNotice('Gagal menangkap suara. Coba ucapkan kembali.');
        }
        setVoiceState('idle');
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        if (fellBackToRecorder) return;

        const spoken = voiceTranscriptRef.current.trim();
        voiceTranscriptRef.current = '';
        setVoiceState('idle');

        if (spoken && autoSendVoiceRef.current) {
          const fullCommand = basePrefix ? `${basePrefix} ${spoken}` : spoken;
          void handleSend(fullCommand, { fromVoice: true });
        }
      };

      setVoiceState('speech-api');
      recognition.start();
    } catch {
      await startMediaRecorder();
    }
  };

  const stopVoiceInput = () => {
    manualStopRef.current = true;
    if (voiceState === 'speech-api' && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        setVoiceState('idle');
      }
    } else if (voiceState === 'recording' && mediaRecorderRef.current) {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        setVoiceState('idle');
      }
    }
  };

  const toggleVoiceInput = () => {
    if (voiceState === 'idle') {
      void startVoiceInput();
    } else if (voiceState === 'speech-api' || voiceState === 'recording') {
      stopVoiceInput();
    }
  };

  // Trigger voice listening automatically when launched from the floating Voice Mic shortcut
  useEffect(() => {
    if (autoStartVoice) {
      onConsumedAutoStartVoice?.();
      const timer = window.setTimeout(() => {
        void startVoiceInput();
      }, 220);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [autoStartVoice]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleClearChat = () => {
    stopSpeaking();
    setMessages([]);
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // ignore
    }
  };

  const isListeningOrRecording = voiceState === 'speech-api' || voiceState === 'recording';

  return (
    <div className="flex flex-col h-[calc(100vh-7.5rem)] min-h-[540px] max-w-6xl mx-auto gap-3">
      {/* Top Control Bar */}
      <div className="bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-4 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <EtockAvatar sizeClass="w-11 h-11" />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                ETOCK — Asisten AI &amp; Perintah Suara
              </h2>
              <span className="text-[11px] font-mono font-semibold text-slate-500 dark:text-slate-400">
                Gemini 4 · {activeSpbjCount} SPBJ Terhubung
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Ketik atau tekan mikrofon untuk memberi perintah suara ke ETOCK secara langsung.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => {
              if (isSpeaking) stopSpeaking();
              setSpeakReplyEnabled((prev) => !prev);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              speakReplyEnabled
                ? 'bg-sky-500/12 border-sky-500/35 text-sky-700 dark:text-sky-300'
                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
            title="Putar suara balasan ETOCK saat menerima perintah suara"
          >
            {speakReplyEnabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
            <span>{isSpeaking ? 'Berbicara...' : speakReplyEnabled ? 'Suara ETOCK: Aktif' : 'Suara ETOCK: Mati'}</span>
          </button>

          <button
            type="button"
            onClick={() => setEnableAppTools((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              enableAppTools
                ? 'app-accent-soft'
                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
            title="Izinkan ETOCK menjalankan aksi langsung seperti input data, buka menu, dan export PDF"
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>Aksi Aplikasi: {enableAppTools ? 'Aktif' : 'Nonaktif'}</span>
          </button>

          <button
            type="button"
            onClick={() => setUseWebSearch((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              useWebSearch
                ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
            title="Aktifkan pencarian web Google untuk informasi terbaru"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Pencarian Web: {useWebSearch ? 'Aktif' : 'Mati'}</span>
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleClearChat}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-rose-200 dark:border-rose-900/60 bg-rose-50/80 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/40 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Reset Chat</span>
            </button>
          )}
        </div>
      </div>

      {/* Chat Viewport */}
      <div className="flex-1 bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-y-auto p-4 sm:p-6 space-y-4 shadow-xs">
        {messages.length === 0 ? (
          <div className="max-w-3xl mx-auto py-4 sm:py-8 space-y-6">
            <div className="text-center space-y-2.5">
              <div className="flex justify-center">
                <EtockAvatar sizeClass="w-16 h-16" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Halo, {currentUser.name}. Saya ETOCK!
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-xl mx-auto">
                Ketik atau tekan tombol <strong>Mikrofon</strong> di bawah untuk memberi perintah suara ke ETOCK — buka menu, catat kas, tambah mandor, analisis foto/PDF, hingga ekspor laporan PDF.
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  disabled={isLoading || voiceState === 'transcribing'}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-sm ${
                    isListeningOrRecording
                      ? 'bg-rose-600 text-white animate-pulse'
                      : 'app-accent-btn'
                  }`}
                >
                  {isListeningOrRecording ? (
                    <>
                      <Square className="w-3.5 h-3.5" />
                      <span>Berhenti &amp; Kirim ({voiceSeconds}s)</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-4 h-4" />
                      <span>Bicara Perintah ke ETOCK</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {PROMPT_SUGGESTIONS.map((item) => (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => void handleSend(item.prompt)}
                  className="app-interactive-card text-left p-3.5 rounded-xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 hover:border-slate-300 dark:hover:border-slate-600 cursor-pointer space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {item.title}
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                    {item.prompt}
                  </p>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4 max-w-4xl mx-auto">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  {!isUser &&
                    (msg.isError ? (
                      <div className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-0.5 bg-rose-600 text-white shadow-xs">
                        <AlertCircle className="w-4 h-4" />
                      </div>
                    ) : (
                      <EtockAvatar sizeClass="w-8 h-8" className="mt-0.5" />
                    ))}

                  <div
                    className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 space-y-2.5 ${
                      isUser
                        ? 'app-accent-btn shadow-sm'
                        : msg.isError
                        ? 'bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-900 dark:text-rose-200'
                        : 'bg-slate-50 dark:bg-slate-800/85 border border-slate-200 dark:border-slate-700/80 text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {msg.attachmentNames && msg.attachmentNames.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pb-1 border-b border-white/20">
                        {msg.attachmentNames.map((name, idx) => (
                          <span
                            key={`${msg.id}-att-${idx}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/15 text-[11px] font-medium"
                          >
                            <Paperclip className="w-3 h-3 shrink-0" />
                            <span className="truncate max-w-[180px]">{name}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="text-xs sm:text-sm whitespace-pre-wrap leading-relaxed break-words">
                      {msg.text}
                    </div>

                    {/* Executed Tool Actions */}
                    {msg.toolActions && msg.toolActions.length > 0 && (
                      <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1.5">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Aksi Aplikasi Dijalankan
                        </div>
                        {msg.toolActions.map((act, idx) => (
                          <div
                            key={`${msg.id}-act-${idx}`}
                            className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs ${
                              act.ok
                                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-800 dark:text-emerald-300'
                                : 'bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              {act.ok ? (
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              ) : (
                                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span className="truncate font-medium">{act.summary}</span>
                            </div>
                            {act.ok && act.targetMenuId && (
                              <button
                                type="button"
                                onClick={() => onNavigateTab(act.targetMenuId!)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-800 dark:text-slate-100 hover:opacity-85 shrink-0 cursor-pointer whitespace-nowrap"
                              >
                                <span>Buka Menu</span>
                                <ArrowUpRight className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Web Grounding Sources */}
                    {msg.groundingSources && msg.groundingSources.length > 0 && (
                      <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1.5">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Sumber Web
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {msg.groundingSources.slice(0, 6).map((src, idx) => (
                            <a
                              key={`${msg.id}-src-${idx}`}
                              href={src.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-sky-700 dark:text-sky-300 hover:underline max-w-[260px]"
                            >
                              <Globe className="w-3 h-3 shrink-0" />
                              <span className="truncate">{src.title}</span>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Message Footer Actions */}
                    <div
                      className={`flex items-center justify-between gap-3 pt-1 text-[10px] ${
                        isUser ? 'opacity-80' : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        {msg.viaVoice && <Mic className="w-2.5 h-2.5" />}
                        <span>{msg.timestamp}</span>
                      </span>
                      {!isUser && !msg.isError && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void speakResponseText(msg.text)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md hover:bg-slate-200/70 dark:hover:bg-slate-700/70 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer whitespace-nowrap"
                            title="Bacakan balasan ETOCK"
                          >
                            <Volume2 className="w-3 h-3" />
                            <span>Dengar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopy(msg.id, msg.text)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md hover:bg-slate-200/70 dark:hover:bg-slate-700/70 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer whitespace-nowrap"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-500" />
                                <span>Disalin</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Salin</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              generateReplyPdf('Hasil Asisten ETOCK', msg.text, `ETOCK_${todayIsoDate()}.pdf`)
                            }
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md hover:bg-slate-200/70 dark:hover:bg-slate-700/70 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer whitespace-nowrap"
                          >
                            <FileDown className="w-3 h-3" />
                            <span>Unduh PDF</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {isLoading && (
              <div className="flex items-center gap-3">
                <EtockAvatar sizeClass="w-8 h-8" />
                <div className="px-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{loadingStage || 'ETOCK sedang berpikir...'}</span>
                </div>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>
        )}
      </div>

      {/* Prompt Composer + Voice Input */}
      <div className="bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 shadow-xs space-y-2.5 shrink-0">
        {(isListeningOrRecording || voiceState === 'transcribing') && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
              <span className="font-bold">
                {voiceState === 'transcribing'
                  ? 'Mengenali rekaman suara Anda...'
                  : voiceState === 'recording'
                  ? `Merekam perintah suara (${voiceSeconds} dtk) — tekan Stop untuk kirim`
                  : `ETOCK mendengarkan suara Anda (${voiceSeconds} dtk)...`}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSendVoice}
                  onChange={(e) => setAutoSendVoice(e.target.checked)}
                  className="rounded"
                />
                <span>Kirim otomatis</span>
              </label>
              {isListeningOrRecording && (
                <button
                  type="button"
                  onClick={stopVoiceInput}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-[11px] cursor-pointer"
                >
                  Stop &amp; Proses
                </button>
              )}
            </div>
          </div>
        )}

        {(fileError || voiceNotice) && (
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
            <span>{voiceNotice || fileError}</span>
            <button
              type="button"
              onClick={() => {
                setFileError(null);
                setVoiceNotice(null);
              }}
              className="p-0.5 hover:opacity-75 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              >
                {att.previewUrl ? (
                  <img
                    src={att.previewUrl}
                    alt={att.name}
                    className="w-6 h-6 rounded object-cover shrink-0"
                  />
                ) : att.mimeType.startsWith('image/') ? (
                  <ImageIcon className="w-4 h-4 text-slate-500 shrink-0" />
                ) : (
                  <FileText className="w-4 h-4 text-slate-500 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="font-semibold text-slate-800 dark:text-slate-100 truncate max-w-[150px]">
                    {att.name}
                  </div>
                  <div className="text-[10px] text-slate-500 tabular-nums">
                    {formatBytes(att.sizeBytes)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeAttachment(att.id)}
                  className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                  aria-label="Hapus lampiran"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-end gap-2">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,.pdf,.txt,.csv,.json,.md,.kml,.geojson"
            onChange={handleFileSelect}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isLoading || attachments.length >= 4}
            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors cursor-pointer shrink-0"
            title="Lampirkan Foto, PDF, CSV, JSON, atau Teks (maks 4 file)"
          >
            <Paperclip className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={toggleVoiceInput}
            disabled={isLoading || voiceState === 'transcribing'}
            className={`p-2.5 rounded-xl border transition-all cursor-pointer shrink-0 ${
              isListeningOrRecording
                ? 'bg-rose-600 border-rose-500 text-white shadow-md shadow-rose-500/30 animate-pulse'
                : voiceState === 'transcribing'
                ? 'bg-amber-500/15 border-amber-400 text-amber-600 dark:text-amber-300'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-sky-500/10 hover:border-sky-400 hover:text-sky-600 dark:hover:text-sky-300'
            }`}
            title={
              isListeningOrRecording
                ? 'Hentikan rekaman & kirim ke ETOCK'
                : 'Masukan perintah suara untuk ETOCK'
            }
            aria-label="Perintah Suara ETOCK"
          >
            {voiceState === 'transcribing' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : isListeningOrRecording ? (
              <Square className="w-4 h-4" />
            ) : (
              <Mic className="w-4 h-4" />
            )}
          </button>

          <textarea
            ref={textareaRef}
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            placeholder="Ketik atau tekan mikrofon untuk bicara perintah ke ETOCK..."
            className="flex-1 resize-none bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
          />

          <button
            type="button"
            onClick={() => void handleSend()}
            disabled={isLoading || (!input.trim() && attachments.length === 0)}
            className="app-accent-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold disabled:opacity-50 transition-all cursor-pointer shrink-0 whitespace-nowrap"
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span>Kirim</span>
          </button>
        </div>
      </div>
    </div>
  );
};
