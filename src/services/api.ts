import { JsaResult } from '../types';

export async function analyzeJsaApi(
  taskTitle: string,
  location: string,
  voltageLevel: string,
  ppeList: string[]
): Promise<JsaResult> {
  const response = await fetch('/api/gemini/jsa-analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ taskTitle, location, voltageLevel, ppeList }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || 'Gagal terhubung ke server JSA AI');
  }

  const result = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Respon JSA tidak valid');
  }

  return result.data as JsaResult;
}

export async function generateSiteReportApi(params: {
  projectName: string;
  projectLocation: string;
  date: string;
  workersCount: number;
  tasksSummary: string;
  safetyIncidents?: string;
  equipmentNotes?: string;
}): Promise<string> {
  const response = await fetch('/api/gemini/site-report', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || 'Gagal menyusun laporan harian proyek');
  }

  const result = await response.json();
  return result.report || 'Tidak ada isi laporan yang dihasilkan.';
}

export async function askAiAssistantApi(
  message: string,
  history: Array<{ role: 'user' | 'model'; text: string }> = []
): Promise<string> {
  const response = await fetch('/api/gemini/assistant', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, conversationHistory: history }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || 'Gagal memproses pertanyaan asisten AI');
  }

  const result = await response.json();
  return result.reply || 'Maaf, terjadi kesalahan saat memproses jawaban.';
}

export interface AiBotAttachmentPayload {
  name: string;
  mimeType: string;
  base64Data?: string;
  textContent?: string;
}

export interface AiBotFunctionCall {
  id?: string;
  name: string;
  args: Record<string, any>;
}

export interface AiBotGroundingSource {
  title: string;
  uri: string;
}

export interface AiBotApiResponse {
  success: boolean;
  reply: string;
  functionCalls: AiBotFunctionCall[];
  modelContent: any;
  groundingSources: AiBotGroundingSource[];
}

export async function sendAiBotPromptApi(params: {
  message: string;
  history: Array<{ role: 'user' | 'model'; text: string }>;
  attachments?: AiBotAttachmentPayload[];
  appContext?: Record<string, any>;
  useWebSearch?: boolean;
  enableAppTools?: boolean;
  pendingToolTurn?: {
    modelContent: any;
    toolResults: Array<{ id?: string; name: string; response: any }>;
  };
}): Promise<AiBotApiResponse> {
  const response = await fetch('/api/gemini/bot', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.success) {
    throw new Error(result.error || 'Gagal memproses permintaan ETOCK.');
  }

  return {
    success: true,
    reply: result.reply || '',
    functionCalls: Array.isArray(result.functionCalls) ? result.functionCalls : [],
    modelContent: result.modelContent || null,
    groundingSources: Array.isArray(result.groundingSources) ? result.groundingSources : [],
  };
}

export async function transcribeAudioApi(audioBase64: string, mimeType: string): Promise<string> {
  const response = await fetch('/api/gemini/transcribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ audioBase64, mimeType }),
  });

  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.success) {
    throw new Error(result.error || 'Gagal mentranskripsi suara Anda.');
  }

  return String(result.text || '').trim();
}

export async function synthesizeSpeechApi(text: string): Promise<string | null> {
  const response = await fetch('/api/gemini/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });

  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.success || !result.audioBase64) {
    return null;
  }

  return String(result.audioBase64);
}

