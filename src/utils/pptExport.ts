import PptxGenJS from 'pptxgenjs';
import { exportBlobCrossPlatform } from './pdfDownload';
import {
  AttendanceRecord,
  BoqItem,
  BopItem,
  EmergencyWork,
  Equipment,
  LocationTag,
  LogisticsLaborCost,
  Mandor,
  ManpowerRecord,
  MapPoint,
  MapTrack,
  MaterialBongkarItem,
  MaterialSummaryItem,
  SpbjContract,
  TaskAssignment,
  VehicleCompany,
  VehicleLease,
  WageAdvance,
  Worker,
} from '../types';
import { formatDistance } from './geoUtils';

export type PresentationMenuId =
  | 'cover'
  | 'spbj'
  | 'boq'
  | 'mandor'
  | 'bop'
  | 'monitoring'
  | 'material'
  | 'alat_k3'
  | 'emergency'
  | 'kendaraan'
  | 'map_maker';

export type PresentationSlideId = PresentationMenuId | `custom_${string}`;

export type PresentationTheme = 'dark' | 'light';

export type BrandingColorSchemeId =
  | 'pln_navy'
  | 'corporate_sky'
  | 'energy_emerald'
  | 'infra_crimson'
  | 'exec_indigo'
  | 'custom';

export interface BrandingColorConfig {
  schemeId: BrandingColorSchemeId;
  primaryColor: string;
  accentColor: string;
  secondaryColor: string;
}

export interface BrandingColorPreset {
  id: Exclude<BrandingColorSchemeId, 'custom'>;
  name: string;
  description: string;
  primaryColor: string;
  accentColor: string;
  secondaryColor: string;
}

export const BRANDING_COLOR_PRESETS: BrandingColorPreset[] = [
  {
    id: 'pln_navy',
    name: 'PLN Navy & Amber',
    description: 'Biru tua khas utilitas dengan aksen emas/amber',
    primaryColor: '#002060',
    accentColor: '#F59E0B',
    secondaryColor: '#0284C7',
  },
  {
    id: 'corporate_sky',
    name: 'Korporat Biru & Cyan',
    description: 'Biru maritim modern dengan sorotan cyan cerah',
    primaryColor: '#0F294A',
    accentColor: '#0EA5E9',
    secondaryColor: '#22D3EE',
  },
  {
    id: 'energy_emerald',
    name: 'Energi Hijau & Emas',
    description: 'Hijau zamrud infrastruktur berkelanjutan & emas',
    primaryColor: '#064E3B',
    accentColor: '#10B981',
    secondaryColor: '#F59E0B',
  },
  {
    id: 'infra_crimson',
    name: 'Merah Tegas & Emas',
    description: 'Merah marun proyek lapangan dengan aksen emas',
    primaryColor: '#7F1D1D',
    accentColor: '#F59E0B',
    secondaryColor: '#FB7185',
  },
  {
    id: 'exec_indigo',
    name: 'Eksekutif Indigo & Langit',
    description: 'Ungu indigo presentasi manajemen & biru langit',
    primaryColor: '#312E81',
    accentColor: '#818CF8',
    secondaryColor: '#38BDF8',
  },
];

export const DEFAULT_BRANDING_COLORS: BrandingColorConfig = {
  schemeId: 'pln_navy',
  primaryColor: '#002060',
  accentColor: '#F59E0B',
  secondaryColor: '#0284C7',
};

export interface PresentationMenuMeta {
  id: PresentationMenuId;
  label: string;
  slideTitle: string;
  subtitle: string;
}

export interface SlideOverride {
  title?: string;
  subtitle?: string;
  bodyNotes?: string;
  hideDataVisuals?: boolean;
  imageDataUrl?: string;
}

export interface CustomSlideItem {
  id: `custom_${string}`;
  label: string;
  title: string;
  subtitle: string;
  bodyNotes: string;
  imageDataUrl?: string;
}

export const PRESENTATION_MENUS: PresentationMenuMeta[] = [
  {
    id: 'cover',
    label: 'Ringkasan Eksekutif',
    slideTitle: 'Laporan Eksekutif Monitoring Proyek ME',
    subtitle: 'Ringkasan Utama & Key Performance Indicator',
  },
  {
    id: 'spbj',
    label: 'Daftar SPBJ Kontrak',
    slideTitle: 'Status Kontrak SPBJ & UP3 PLN',
    subtitle: 'Rekapitulasi Kontrak, Nilai & Masa Berlaku',
  },
  {
    id: 'boq',
    label: 'Bill of Quantities (BOQ)',
    slideTitle: 'Evaluasi BOQ & Realisasi Anggaran',
    subtitle: 'Perbandingan Nilai Kontrak vs Realisasi Lapangan',
  },
  {
    id: 'mandor',
    label: 'Mandor & Man Power',
    slideTitle: 'Pengawasan Mandor & Tenaga Kerja',
    subtitle: 'Alokasi Subkontraktor, Lokasi & Teknisi On-Site',
  },
  {
    id: 'bop',
    label: 'BOP & Biaya Operasional',
    slideTitle: 'Rekap BOP, Angkutan, Buruh & Panjar',
    subtitle: 'Konsolidasi Pengeluaran Operasional Lapangan',
  },
  {
    id: 'monitoring',
    label: 'Monitoring Pekerjaan',
    slideTitle: 'Realisasi Pekerjaan & Progres Fisik',
    subtitle: 'Capaian Uraian Tugas, Status JSA & Penyelesaian',
  },
  {
    id: 'material',
    label: 'Material MDU / Non-MDU / Bongkar',
    slideTitle: 'Distribusi Material & Material Bongkaran',
    subtitle: 'Inventaris Material JTM/JTR & Pengembalian Gudang',
  },
  {
    id: 'alat_k3',
    label: 'Alat Kerja, APD & Presensi',
    slideTitle: 'Kesiapan Alat Kerja & Kepatuhan K3',
    subtitle: 'Kalibrasi Peralatan, Verifikasi APD & Kehadiran',
  },
  {
    id: 'emergency',
    label: 'Emergency & Gangguan',
    slideTitle: 'Penanganan Emergency, Rehap & Gangguan',
    subtitle: 'Laporan Tiket Gangguan Jaringan & Respon Tim',
  },
  {
    id: 'kendaraan',
    label: 'Kendaraan & Sewa Armada',
    slideTitle: 'Monitoring Armada Perusahaan & Sewa',
    subtitle: 'Status Kendaraan Operasional & Kontrak Sewa',
  },
  {
    id: 'map_maker',
    label: 'Map Maker & Tagging Lokasi',
    slideTitle: 'Pemetaan GPS Lapangan & Jalur Sirkuit',
    subtitle: 'Titik Aset (Tiang/Gardu/Trafo) & Tracklog Terukur',
  },
];

export interface PresentationDeckData {
  scopeLabel: string;
  deckTitle: string;
  deckSubtitle: string;
  brandName: string;
  logoDataUrl?: string;
  footerNote?: string;
  brandingColors?: BrandingColorConfig;
  slideOverrides: Record<string, SlideOverride>;
  customSlides: CustomSlideItem[];
  spbjList: SpbjContract[];
  boqItems: BoqItem[];
  mandors: Mandor[];
  manpowerList: ManpowerRecord[];
  bopItems: BopItem[];
  logisticsLaborCosts: LogisticsLaborCost[];
  wageAdvances: WageAdvance[];
  leaseVehicles: VehicleLease[];
  companyVehicles: VehicleCompany[];
  tasks: TaskAssignment[];
  mduMaterials: MaterialSummaryItem[];
  nonMduMaterials: MaterialSummaryItem[];
  bongkarMaterials: MaterialBongkarItem[];
  equipment: Equipment[];
  workers: Worker[];
  attendanceLog: AttendanceRecord[];
  emergencyWorks: EmergencyWork[];
  mapPoints: MapPoint[];
  mapTracks: MapTrack[];
  locationTags: LocationTag[];
}

interface ThemePalette {
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  headerBg: string;
  headerText: string;
  title: string;
  text: string;
  muted: string;
  accent: string;
  emerald: string;
  blue: string;
  rose: string;
  indigo: string;
  tableHeadBg: string;
  tableHeadText: string;
  tableRowAlt: string;
}

function cleanHex(hex: string | undefined, fallback: string): string {
  const raw = (hex || '').replace('#', '').trim();
  return /^[0-9a-fA-F]{6}$/.test(raw) ? raw.toUpperCase() : fallback;
}

function getContrastHex(hex6: string): string {
  const r = parseInt(hex6.slice(0, 2), 16);
  const g = parseInt(hex6.slice(2, 4), 16);
  const b = parseInt(hex6.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62 ? '0F172A' : 'FFFFFF';
}

function getPalette(theme: PresentationTheme, branding?: BrandingColorConfig): ThemePalette {
  const primary = cleanHex(branding?.primaryColor, theme === 'light' ? '002060' : '0B1633');
  const accent = cleanHex(branding?.accentColor, theme === 'light' ? 'D97706' : 'F59E0B');
  const secondary = cleanHex(branding?.secondaryColor, theme === 'light' ? '0284C7' : '38BDF8');
  const headerContrast = getContrastHex(primary);

  if (theme === 'light') {
    return {
      bg: 'F8FAFC',
      surface: 'FFFFFF',
      surfaceAlt: 'F1F5F9',
      border: 'CBD5E1',
      headerBg: primary,
      headerText: headerContrast,
      title: '0F172A',
      text: '1E293B',
      muted: '64748B',
      accent,
      emerald: '059669',
      blue: secondary,
      rose: 'DC2626',
      indigo: '4F46E5',
      tableHeadBg: primary,
      tableHeadText: headerContrast,
      tableRowAlt: 'F8FAFC',
    };
  }
  return {
    bg: '070E1F',
    surface: '0F172A',
    surfaceAlt: '1E293B',
    border: '334155',
    headerBg: primary,
    headerText: headerContrast,
    title: 'F8FAFC',
    text: 'E2E8F0',
    muted: '94A3B8',
    accent,
    emerald: '10B981',
    blue: secondary,
    rose: 'F43F5E',
    indigo: '818CF8',
    tableHeadBg: primary,
    tableHeadText: headerContrast === 'FFFFFF' ? accent : '0F172A',
    tableRowAlt: '0B1325',
  };
}

function fmtRp(val: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(val);
}

function fmtShortRp(val: number): string {
  if (Math.abs(val) >= 1_000_000_000) return `Rp ${(val / 1_000_000_000).toFixed(2)} M`;
  if (Math.abs(val) >= 1_000_000) return `Rp ${(val / 1_000_000).toFixed(1)} Jt`;
  return fmtRp(val);
}

function trunc(text: string | undefined | null, max = 46): string {
  const s = (text || '-').trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function isValidImageDataUrl(url?: string): url is string {
  return typeof url === 'string' && url.startsWith('data:image/');
}

function addChrome(
  pptx: PptxGenJS,
  slide: PptxGenJS.Slide,
  p: ThemePalette,
  slideIdx: number,
  totalSlides: number,
  title: string,
  subtitle: string,
  data: PresentationDeckData
) {
  slide.background = { color: p.bg };

  // Top Header Strip
  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: 13.333,
    h: 0.92,
    fill: { color: p.headerBg },
    line: { color: p.headerBg },
  });

  // Amber Accent Bottom Line on Header
  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0.92,
    w: 13.333,
    h: 0.04,
    fill: { color: p.accent },
    line: { color: p.accent },
  });

  const hasLogo = isValidImageDataUrl(data.logoDataUrl);
  const titleX = hasLogo ? 1.25 : 0.5;
  const titleW = hasLogo ? 7.8 : 8.55;

  if (hasLogo) {
    slide.addImage({
      data: data.logoDataUrl,
      x: 0.45,
      y: 0.14,
      w: 0.65,
      h: 0.65,
      sizing: { type: 'contain', w: 0.65, h: 0.65 },
    });
  }

  slide.addText(title, {
    x: titleX,
    y: 0.14,
    w: titleW,
    h: 0.36,
    fontFace: 'Segoe UI',
    fontSize: 17.5,
    bold: true,
    color: p.headerText,
  });

  slide.addText(subtitle, {
    x: titleX,
    y: 0.5,
    w: titleW,
    h: 0.28,
    fontFace: 'Segoe UI',
    fontSize: 10,
    color: p.accent,
  });

  slide.addText(`${trunc(data.brandName, 40)}\n${trunc(data.scopeLabel, 44)}`, {
    x: 9.15,
    y: 0.16,
    w: 3.7,
    h: 0.6,
    align: 'right',
    fontFace: 'Segoe UI',
    fontSize: 9.5,
    color: 'CBD5E1',
  });

  // Footer Bar
  slide.addShape(pptx.ShapeType.line, {
    x: 0.5,
    y: 7.05,
    w: 12.333,
    h: 0,
    line: { color: p.border, width: 0.75 },
  });

  const footerText =
    data.footerNote?.trim() ||
    `Laporan Monitoring Proyek Kelistrikan · Dicetak ${new Date().toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })}`;

  slide.addText(footerText, {
    x: 0.5,
    y: 7.12,
    w: 9.2,
    h: 0.28,
    fontFace: 'Segoe UI',
    fontSize: 9,
    color: p.muted,
  });

  slide.addText(`Slide ${slideIdx} / ${totalSlides}`, {
    x: 10.5,
    y: 7.12,
    w: 2.33,
    h: 0.28,
    align: 'right',
    fontFace: 'Segoe UI',
    fontSize: 9.5,
    bold: true,
    color: p.accent,
  });
}

function addNotesStrip(
  pptx: PptxGenJS,
  slide: PptxGenJS.Slide,
  p: ThemePalette,
  notes: string,
  imageDataUrl?: string,
  y = 6.32,
  h = 0.65
) {
  const clean = notes.trim();
  const hasImg = isValidImageDataUrl(imageDataUrl);
  if (!clean && !hasImg) return;

  const boxW = hasImg ? 10.95 : 12.33;
  slide.addShape(pptx.ShapeType.roundRect, {
    x: 0.5,
    y,
    w: boxW,
    h,
    rectRadius: 0.06,
    fill: { color: p.surfaceAlt },
    line: { color: p.border, width: 0.75 },
  });
  slide.addText(
    clean ? `Catatan: ${clean.replace(/\n+/g, '  ·  ')}` : 'Lampiran foto lapangan tersemat di samping.',
    {
      x: 0.68,
      y: y + 0.06,
      w: boxW - 0.36,
      h: h - 0.12,
      fontFace: 'Segoe UI',
      fontSize: 9.5,
      color: clean ? p.text : p.muted,
      valign: 'middle',
    }
  );
  if (hasImg) {
    slide.addImage({
      data: imageDataUrl,
      x: 11.6,
      y: y - 0.02,
      w: 1.23,
      h: h + 0.04,
      sizing: { type: 'contain', w: 1.23, h: h + 0.04 },
    });
  }
}

function addNarrativeOnlyBody(
  pptx: PptxGenJS,
  slide: PptxGenJS.Slide,
  p: ThemePalette,
  bodyNotes: string,
  imageDataUrl?: string
) {
  const hasImg = isValidImageDataUrl(imageDataUrl);
  const textW = hasImg ? 6.9 : 12.33;

  slide.addShape(pptx.ShapeType.roundRect, {
    x: 0.5,
    y: 1.2,
    w: textW,
    h: 5.6,
    rectRadius: 0.08,
    fill: { color: p.surface },
    line: { color: p.border, width: 1 },
  });

  const lines = bodyNotes
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    slide.addText('Belum ada catatan atau uraian isi slide.', {
      x: 0.8,
      y: 1.5,
      w: textW - 0.6,
      h: 0.5,
      fontFace: 'Segoe UI',
      fontSize: 13,
      color: p.muted,
    });
  } else {
    const formatted = lines.map((line) => ({
      text: line.replace(/^[-•*]\s*/, ''),
      options: {
        bullet: { indent: 14 },
        fontSize: 13,
        color: p.text,
        breakLine: true,
        paraSpaceAfter: 8,
      },
    }));
    slide.addText(formatted, {
      x: 0.8,
      y: 1.48,
      w: textW - 0.6,
      h: 5.05,
      fontFace: 'Segoe UI',
      valign: 'top',
    });
  }

  if (hasImg) {
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 7.65,
      y: 1.2,
      w: 5.18,
      h: 5.6,
      rectRadius: 0.08,
      fill: { color: p.surface },
      line: { color: p.border, width: 1 },
    });
    slide.addImage({
      data: imageDataUrl,
      x: 7.82,
      y: 1.38,
      w: 4.84,
      h: 5.24,
      sizing: { type: 'contain', w: 4.84, h: 5.24 },
    });
  }
}

function addKpiCard(
  pptx: PptxGenJS,
  slide: PptxGenJS.Slide,
  p: ThemePalette,
  opts: {
    x: number;
    y: number;
    w: number;
    h: number;
    label: string;
    value: string;
    sub: string;
    accentColor: string;
  }
) {
  slide.addShape(pptx.ShapeType.roundRect, {
    x: opts.x,
    y: opts.y,
    w: opts.w,
    h: opts.h,
    rectRadius: 0.08,
    fill: { color: p.surface },
    line: { color: p.border, width: 1 },
  });

  slide.addShape(pptx.ShapeType.rect, {
    x: opts.x + 0.14,
    y: opts.y + 0.14,
    w: 0.48,
    h: 0.06,
    fill: { color: opts.accentColor },
    line: { color: opts.accentColor },
  });

  slide.addText(opts.label, {
    x: opts.x + 0.14,
    y: opts.y + 0.28,
    w: opts.w - 0.28,
    h: 0.24,
    fontFace: 'Segoe UI',
    fontSize: 9.5,
    bold: true,
    color: p.muted,
  });

  slide.addText(opts.value, {
    x: opts.x + 0.14,
    y: opts.y + 0.54,
    w: opts.w - 0.28,
    h: 0.42,
    fontFace: 'Segoe UI',
    fontSize: 18,
    bold: true,
    color: p.title,
  });

  slide.addText(opts.sub, {
    x: opts.x + 0.14,
    y: opts.y + 0.98,
    w: opts.w - 0.28,
    h: 0.24,
    fontFace: 'Segoe UI',
    fontSize: 9,
    color: p.muted,
  });
}

function styleTableHeader(
  p: ThemePalette,
  text: string,
  align: 'left' | 'right' | 'center' = 'left'
): PptxGenJS.TableCell {
  return {
    text,
    options: {
      bold: true,
      fontSize: 9.5,
      color: p.tableHeadText,
      fill: { color: p.tableHeadBg },
      align,
      valign: 'middle',
      margin: [4, 6, 4, 6],
    },
  };
}

function styleTableCell(
  p: ThemePalette,
  text: string,
  rowIdx: number,
  align: 'left' | 'right' | 'center' = 'left',
  colorOverride?: string,
  bold = false
): PptxGenJS.TableCell {
  return {
    text,
    options: {
      fontSize: 9,
      bold,
      color: colorOverride || p.text,
      fill: { color: rowIdx % 2 === 1 ? p.tableRowAlt : p.surface },
      align,
      valign: 'middle',
      margin: [4, 6, 4, 6],
    },
  };
}

export function buildPresentationPptx(
  data: PresentationDeckData,
  selectedSlides: PresentationSlideId[],
  theme: PresentationTheme
): PptxGenJS {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE'; // 13.333 x 7.5 in
  pptx.author = data.brandName || 'PT Sapta Manunggal Karya - Divisi ME';
  pptx.company = data.brandName || 'PT Sapta Manunggal Karya';
  pptx.title = data.deckTitle;
  pptx.subject = `Presentasi Monitoring Proyek ME (${data.scopeLabel})`;

  const p = getPalette(theme, data.brandingColors);
  const slidesOrder = selectedSlides.length > 0 ? selectedSlides : (['cover'] as PresentationSlideId[]);
  const totalSlides = slidesOrder.length;

  const completedTasks = data.tasks.filter((t) => t.status === 'Selesai').length;
  const taskProgressPct = data.tasks.length > 0 ? (completedTasks / data.tasks.length) * 100 : 0;
  const totalContractVal = data.boqItems.reduce((acc, i) => acc + i.totalPrice, 0);
  const totalRealizedVal = data.boqItems.reduce((acc, i) => acc + i.realizedPrice, 0);
  const boqProgressPct = totalContractVal > 0 ? (totalRealizedVal / totalContractVal) * 100 : 0;

  const getSlideLabel = (id: PresentationSlideId) => {
    const custom = data.customSlides.find((c) => c.id === id);
    if (custom) return custom.label || custom.title;
    return PRESENTATION_MENUS.find((m) => m.id === id)?.label || id;
  };

  slidesOrder.forEach((slideId, idx) => {
    const slideNum = idx + 1;
    const override = data.slideOverrides[slideId] || {};
    const customSlide = data.customSlides.find((c) => c.id === slideId);
    const meta = PRESENTATION_MENUS.find((m) => m.id === slideId);
    const slide = pptx.addSlide();

    // Custom Slide
    if (customSlide) {
      const sTitle = override.title?.trim() || customSlide.title;
      const sSub = override.subtitle?.trim() || customSlide.subtitle || 'Slide Tambahan';
      const sBody = override.bodyNotes !== undefined ? override.bodyNotes : customSlide.bodyNotes;
      const sImg = override.imageDataUrl || customSlide.imageDataUrl;
      addChrome(pptx, slide, p, slideNum, totalSlides, sTitle, sSub, data);
      addNarrativeOnlyBody(pptx, slide, p, sBody, sImg);
      return;
    }

    if (slideId === 'cover') {
      slide.background = { color: p.bg };

      slide.addShape(pptx.ShapeType.rect, {
        x: 0,
        y: 0,
        w: 0.22,
        h: 7.5,
        fill: { color: p.accent },
        line: { color: p.accent },
      });

      const hasLogo = isValidImageDataUrl(data.logoDataUrl);
      if (hasLogo) {
        slide.addImage({
          data: data.logoDataUrl,
          x: 0.75,
          y: 0.42,
          w: 1.05,
          h: 0.85,
          sizing: { type: 'contain', w: 1.05, h: 0.85 },
        });
      }

      const titleText = override.title?.trim() || data.deckTitle;
      const subText = override.subtitle?.trim() || `${data.deckSubtitle} · Cakupan: ${data.scopeLabel}`;

      slide.addText(data.brandName || 'DIVISI ME · PT SAPTA MANUNGGAL KARYA', {
        x: hasLogo ? 1.95 : 0.75,
        y: 0.55,
        w: hasLogo ? 10.6 : 11.8,
        h: 0.3,
        fontFace: 'Segoe UI',
        fontSize: 11,
        bold: true,
        color: p.accent,
      });

      slide.addText(titleText, {
        x: 0.75,
        y: hasLogo ? 1.35 : 0.95,
        w: 11.8,
        h: 0.8,
        fontFace: 'Segoe UI',
        fontSize: 28,
        bold: true,
        color: p.title,
      });

      slide.addText(subText, {
        x: 0.75,
        y: hasLogo ? 2.15 : 1.82,
        w: 11.5,
        h: 0.42,
        fontFace: 'Segoe UI',
        fontSize: 13,
        color: p.muted,
      });

      if (override.hideDataVisuals) {
        const coverBody =
          override.bodyNotes?.trim() ||
          slidesOrder.map((id, i) => `${i + 1}. ${getSlideLabel(id)}`).join('\n');
        addNarrativeOnlyBody(pptx, slide, p, coverBody, override.imageDataUrl);
        return;
      }

      // 4 KPI Cards
      const cardW = 2.85;
      const gap = 0.25;
      const startX = 0.75;
      const kpiY = 2.75;

      addKpiCard(pptx, slide, p, {
        x: startX,
        y: kpiY,
        w: cardW,
        h: 1.38,
        label: 'KONTRAK SPBJ',
        value: `${data.spbjList.length} Kontrak`,
        sub: `${data.spbjList.filter((s) => s.status === 'Aktif').length} Kontrak Aktif`,
        accentColor: p.accent,
      });

      addKpiCard(pptx, slide, p, {
        x: startX + (cardW + gap),
        y: kpiY,
        w: cardW,
        h: 1.38,
        label: 'PROGRES PEKERJAAN',
        value: `${taskProgressPct.toFixed(1)}%`,
        sub: `${completedTasks} dari ${data.tasks.length} Tugas Selesai`,
        accentColor: p.emerald,
      });

      addKpiCard(pptx, slide, p, {
        x: startX + (cardW + gap) * 2,
        y: kpiY,
        w: cardW,
        h: 1.38,
        label: 'NILAI KONTRAK BOQ',
        value: fmtShortRp(totalContractVal),
        sub: `Realisasi: ${fmtShortRp(totalRealizedVal)} (${boqProgressPct.toFixed(1)}%)`,
        accentColor: p.blue,
      });

      addKpiCard(pptx, slide, p, {
        x: startX + (cardW + gap) * 3,
        y: kpiY,
        w: cardW,
        h: 1.38,
        label: 'PETA GPS & MANDOR',
        value: `${data.mapPoints.length} Titik · ${data.mandors.length} Tim`,
        sub: `${data.manpowerList.length} Man Power Terdaftar`,
        accentColor: p.indigo,
      });

      // Bottom Executive Agenda OR Custom Cover Notes + optional Cover Image
      const hasCoverImg = isValidImageDataUrl(override.imageDataUrl);
      const boxW = hasCoverImg ? 8.3 : 12.15;

      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.75,
        y: 4.4,
        w: boxW,
        h: 2.3,
        rectRadius: 0.08,
        fill: { color: p.surface },
        line: { color: p.border, width: 1 },
      });

      const hasNotes = Boolean(override.bodyNotes?.trim());
      slide.addText(
        hasNotes ? 'RINGKASAN & POIN PRESENTASI' : 'DAFTAR MENU DALAM DECK PRESENTASI',
        {
          x: 1.0,
          y: 4.56,
          w: boxW - 0.5,
          h: 0.3,
          fontFace: 'Segoe UI',
          fontSize: 10.5,
          bold: true,
          color: p.accent,
        }
      );

      const agendaText = hasNotes
        ? override.bodyNotes!.trim()
        : slidesOrder.map((m, i) => `${i + 1}. ${getSlideLabel(m)}`).join('    |    ');

      slide.addText(agendaText, {
        x: 1.0,
        y: 4.95,
        w: boxW - 0.5,
        h: 1.55,
        fontFace: 'Segoe UI',
        fontSize: 11.5,
        color: p.text,
        valign: 'top',
      });

      if (hasCoverImg) {
        slide.addImage({
          data: override.imageDataUrl,
          x: 9.25,
          y: 4.4,
          w: 3.65,
          h: 2.3,
          sizing: { type: 'contain', w: 3.65, h: 2.3 },
        });
      }

      const footerNote =
        data.footerNote?.trim() ||
        `Tanggal Presentasi: ${new Date().toLocaleDateString('id-ID', {
          day: '2-digit',
          month: 'long',
          year: 'numeric',
        })}`;

      slide.addText(`${footerNote}  ·  Slide ${slideNum} / ${totalSlides}`, {
        x: 0.75,
        y: 6.95,
        w: 12.15,
        h: 0.3,
        align: 'right',
        fontFace: 'Segoe UI',
        fontSize: 9.5,
        color: p.muted,
      });
      return;
    }

    // Content Slide Chrome
    const slideTitle = override.title?.trim() || meta?.slideTitle || 'Slide Presentasi';
    const slideSub = override.subtitle?.trim() || meta?.subtitle || '';
    addChrome(pptx, slide, p, slideNum, totalSlides, slideTitle, slideSub, data);

    // If user hid auto visuals, render full custom narrative + optional image
    if (override.hideDataVisuals) {
      addNarrativeOnlyBody(
        pptx,
        slide,
        p,
        override.bodyNotes || '',
        override.imageDataUrl
      );
      return;
    }

    const customNotes = override.bodyNotes?.trim() || '';
    const hasNotes = customNotes.length > 0 || isValidImageDataUrl(override.imageDataUrl);
    const chartH = hasNotes ? 3.55 : 4.25;

    if (slideId === 'spbj') {
      const aktif = data.spbjList.filter((s) => s.status === 'Aktif').length;
      const warning = data.spbjList.filter((s) => s.status === 'Mendekati Expired').length;
      const expired = data.spbjList.filter((s) => s.status === 'Expired / Addendum').length;

      addKpiCard(pptx, slide, p, {
        x: 0.5,
        y: 1.15,
        w: 2.8,
        h: 1.25,
        label: 'TOTAL SPBJ',
        value: `${data.spbjList.length} Kontrak`,
        sub: `${aktif} Aktif · ${warning} Warning`,
        accentColor: p.accent,
      });
      addKpiCard(pptx, slide, p, {
        x: 3.45,
        y: 1.15,
        w: 2.8,
        h: 1.25,
        label: 'EXPIRED / ADDENDUM',
        value: `${expired} Kontrak`,
        sub: 'Perlu tindak lanjut administrasi',
        accentColor: p.rose,
      });

      if (data.spbjList.length > 0) {
        slide.addChart(
          pptx.ChartType.doughnut,
          [
            {
              name: 'Status SPBJ',
              labels: ['Aktif', 'Mendekati Expired', 'Expired / Addendum'],
              values: [aktif, warning, expired],
            },
          ],
          {
            x: 0.5,
            y: 2.55,
            w: 5.75,
            h: hasNotes ? 3.65 : 4.25,
            showTitle: true,
            title: 'Distribusi Status Kontrak SPBJ',
            titleColor: p.title,
            titleFontSize: 11,
            showLegend: true,
            legendPos: 'b',
            legendColor: p.text,
            showPercent: true,
            showValue: true,
            chartColors: [p.emerald, p.accent, p.rose],
            chartArea: { fill: { color: p.surface }, border: { color: p.border, pt: 1 } },
          }
        );
      }

      const rows: PptxGenJS.TableRow[] = [
        [
          styleTableHeader(p, 'No. SPBJ'),
          styleTableHeader(p, 'Nama Pekerjaan'),
          styleTableHeader(p, 'UP3 PLN'),
          styleTableHeader(p, 'Nilai Kontrak', 'right'),
          styleTableHeader(p, 'Status', 'center'),
        ],
        ...data.spbjList.slice(0, hasNotes ? 7 : 9).map((s, i) => [
          styleTableCell(p, trunc(s.spbjNumber, 22), i, 'left', p.accent, true),
          styleTableCell(p, trunc(s.projectName, 36), i),
          styleTableCell(p, trunc(s.up3Name, 14), i),
          styleTableCell(p, trunc(s.contractValue, 18), i, 'right', p.title, true),
          styleTableCell(
            p,
            s.status,
            i,
            'center',
            s.status === 'Aktif' ? p.emerald : s.status === 'Mendekati Expired' ? p.accent : p.rose,
            true
          ),
        ]),
      ];

      slide.addTable(rows, {
        x: 6.45,
        y: 1.15,
        w: 6.38,
        colW: [1.35, 2.15, 0.95, 1.15, 0.78],
        border: { color: p.border, pt: 0.5 },
        autoPage: false,
      });

      if (hasNotes) addNotesStrip(pptx, slide, p, customNotes, override.imageDataUrl);
      return;
    }

    if (slideId === 'boq') {
      const sisa = Math.max(0, totalContractVal - totalRealizedVal);
      addKpiCard(pptx, slide, p, {
        x: 0.5,
        y: 1.15,
        w: 3.9,
        h: 1.25,
        label: 'TOTAL ANGGARAN BOQ',
        value: fmtRp(totalContractVal),
        sub: `${data.boqItems.length} Uraian Pekerjaan`,
        accentColor: p.blue,
      });
      addKpiCard(pptx, slide, p, {
        x: 4.71,
        y: 1.15,
        w: 3.9,
        h: 1.25,
        label: 'REALISASI BIAYA LAPANGAN',
        value: fmtRp(totalRealizedVal),
        sub: `${boqProgressPct.toFixed(1)}% Terealisasi`,
        accentColor: p.emerald,
      });
      addKpiCard(pptx, slide, p, {
        x: 8.92,
        y: 1.15,
        w: 3.9,
        h: 1.25,
        label: 'SISA ALOKASI KONTRAK',
        value: fmtRp(sisa),
        sub: `${(100 - boqProgressPct).toFixed(1)}% Sisa Anggaran`,
        accentColor: p.accent,
      });

      const topItems = data.boqItems.slice(0, 6);
      if (topItems.length > 0) {
        slide.addChart(
          pptx.ChartType.bar,
          [
            {
              name: 'Kontrak (Jt Rp)',
              labels: topItems.map((b) => trunc(b.itemCode || b.materialOrWork, 14)),
              values: topItems.map((b) => Math.round((b.totalPrice / 1_000_000) * 10) / 10),
            },
            {
              name: 'Realisasi (Jt Rp)',
              labels: topItems.map((b) => trunc(b.itemCode || b.materialOrWork, 14)),
              values: topItems.map((b) => Math.round((b.realizedPrice / 1_000_000) * 10) / 10),
            },
          ],
          {
            x: 0.5,
            y: 2.58,
            w: 5.55,
            h: chartH,
            barDir: 'col',
            showTitle: true,
            title: 'Kontrak vs Realisasi BOQ (Juta Rp)',
            titleColor: p.title,
            titleFontSize: 11,
            showLegend: true,
            legendPos: 'b',
            legendColor: p.text,
            catAxisLabelColor: p.muted,
            valAxisLabelColor: p.muted,
            chartColors: [p.blue, p.emerald],
            chartArea: { fill: { color: p.surface }, border: { color: p.border, pt: 1 } },
          }
        );
      }

      const rows: PptxGenJS.TableRow[] = [
        [
          styleTableHeader(p, 'Kode'),
          styleTableHeader(p, 'Uraian Pekerjaan / Material'),
          styleTableHeader(p, 'Vol', 'right'),
          styleTableHeader(p, 'Real', 'right'),
          styleTableHeader(p, 'Nilai Realisasi', 'right'),
        ],
        ...data.boqItems.slice(0, hasNotes ? 6 : 8).map((b, i) => [
          styleTableCell(p, trunc(b.itemCode, 10), i, 'left', p.accent, true),
          styleTableCell(p, trunc(b.materialOrWork, 34), i),
          styleTableCell(p, `${b.contractVolume} ${b.unit}`, i, 'right'),
          styleTableCell(p, `${b.realizedVolume} ${b.unit}`, i, 'right', p.emerald),
          styleTableCell(p, fmtShortRp(b.realizedPrice), i, 'right', p.title, true),
        ]),
      ];

      slide.addTable(rows, {
        x: 6.25,
        y: 2.58,
        w: 6.58,
        colW: [0.85, 2.75, 0.9, 0.9, 1.18],
        border: { color: p.border, pt: 0.5 },
        autoPage: false,
      });

      if (hasNotes) addNotesStrip(pptx, slide, p, customNotes, override.imageDataUrl);
      return;
    }

    if (slideId === 'mandor') {
      const activeMandors = data.mandors.filter((m) => m.status === 'Aktif On-Site').length;
      const totalCrew = data.mandors.reduce((acc, m) => acc + (m.workerCount || 0), 0);
      const activeManpower = data.manpowerList.filter((m) => m.status === 'Aktif On-Site').length;

      addKpiCard(pptx, slide, p, {
        x: 0.5,
        y: 1.15,
        w: 3.9,
        h: 1.25,
        label: 'TOTAL TIM MANDOR',
        value: `${data.mandors.length} Mandor`,
        sub: `${activeMandors} Tim Aktif On-Site`,
        accentColor: p.accent,
      });
      addKpiCard(pptx, slide, p, {
        x: 4.71,
        y: 1.15,
        w: 3.9,
        h: 1.25,
        label: 'TEKNISI DI BAWAH MANDOR',
        value: `${totalCrew} Personel`,
        sub: 'Alokasi kru multi-site',
        accentColor: p.blue,
      });
      addKpiCard(pptx, slide, p, {
        x: 8.92,
        y: 1.15,
        w: 3.9,
        h: 1.25,
        label: 'DAFTAR MAN POWER',
        value: `${data.manpowerList.length} Orang`,
        sub: `${activeManpower} Aktif On-Site`,
        accentColor: p.emerald,
      });

      if (data.mandors.length > 0) {
        const topMandors = data.mandors.slice(0, 6);
        slide.addChart(
          pptx.ChartType.bar,
          [
            {
              name: 'Jumlah Teknisi',
              labels: topMandors.map((m) => trunc(m.name, 16)),
              values: topMandors.map((m) => m.workerCount || 0),
            },
          ],
          {
            x: 0.5,
            y: 2.58,
            w: 5.3,
            h: chartH,
            barDir: 'bar',
            showTitle: true,
            title: 'Kapasitas Teknisi per Mandor',
            titleColor: p.title,
            titleFontSize: 11,
            showValue: true,
            catAxisLabelColor: p.text,
            valAxisLabelColor: p.muted,
            chartColors: [p.accent],
            chartArea: { fill: { color: p.surface }, border: { color: p.border, pt: 1 } },
          }
        );
      }

      const rows: PptxGenJS.TableRow[] = [
        [
          styleTableHeader(p, 'Nama Mandor'),
          styleTableHeader(p, 'Tim / Vendor'),
          styleTableHeader(p, 'Lokasi Kerja'),
          styleTableHeader(p, 'Kru', 'right'),
          styleTableHeader(p, 'Status', 'center'),
        ],
        ...data.mandors.slice(0, hasNotes ? 6 : 8).map((m, i) => [
          styleTableCell(p, trunc(m.name, 20), i, 'left', p.title, true),
          styleTableCell(p, trunc(m.subcontractorTeam, 22), i),
          styleTableCell(p, trunc(m.workLocation, 24), i),
          styleTableCell(p, `${m.workerCount}`, i, 'right', p.accent, true),
          styleTableCell(p, trunc(m.status, 14), i, 'center', m.status === 'Aktif On-Site' ? p.emerald : p.muted),
        ]),
      ];

      slide.addTable(rows, {
        x: 6.0,
        y: 2.58,
        w: 6.83,
        colW: [1.45, 1.55, 2.05, 0.65, 1.13],
        border: { color: p.border, pt: 0.5 },
        autoPage: false,
      });

      if (hasNotes) addNotesStrip(pptx, slide, p, customNotes, override.imageDataUrl);
      return;
    }

    if (slideId === 'bop') {
      const bopSum = data.bopItems.reduce((a, b) => a + b.amount, 0);
      const angkutanSum = data.logisticsLaborCosts
        .filter((c) => c.type === 'Angkutan')
        .reduce((a, c) => a + c.amount, 0);
      const buruhSum = data.logisticsLaborCosts
        .filter((c) => c.type === 'Buruh')
        .reduce((a, c) => a + c.amount, 0);
      const panjarSum = data.wageAdvances.reduce((a, w) => a + w.amount, 0);
      const sewaSum = data.leaseVehicles.reduce((a, l) => a + l.monthlyRate, 0);
      const grandTotal = bopSum + angkutanSum + buruhSum + panjarSum + sewaSum;

      addKpiCard(pptx, slide, p, {
        x: 0.5,
        y: 1.15,
        w: 3.9,
        h: 1.25,
        label: 'TOTAL BIAYA OPERASIONAL',
        value: fmtRp(grandTotal),
        sub: 'Akumulasi BOP, Angkutan, Buruh, Panjar & Sewa',
        accentColor: p.accent,
      });
      addKpiCard(pptx, slide, p, {
        x: 4.71,
        y: 1.15,
        w: 3.9,
        h: 1.25,
        label: 'ANGKUTAN & BURUH',
        value: fmtRp(angkutanSum + buruhSum),
        sub: `${data.logisticsLaborCosts.length} Transaksi Logistik/Tenaga`,
        accentColor: p.blue,
      });
      addKpiCard(pptx, slide, p, {
        x: 8.92,
        y: 1.15,
        w: 3.9,
        h: 1.25,
        label: 'PANJAR MANDOR & SEWA MOBIL',
        value: fmtRp(panjarSum + sewaSum),
        sub: `${data.wageAdvances.length} Panjar · ${data.leaseVehicles.length} Unit Sewa`,
        accentColor: p.emerald,
      });

      const pieValues = [bopSum, angkutanSum, buruhSum, panjarSum, sewaSum];
      if (pieValues.some((v) => v > 0)) {
        slide.addChart(
          pptx.ChartType.doughnut,
          [
            {
              name: 'Komposisi BOP',
              labels: ['BOP Operasional', 'Angkutan', 'Buruh', 'Panjar Mandor', 'Sewa Mobil'],
              values: pieValues,
            },
          ],
          {
            x: 0.5,
            y: 2.58,
            w: 5.5,
            h: chartH,
            showTitle: true,
            title: 'Proporsi Pengeluaran Operasional',
            titleColor: p.title,
            titleFontSize: 11,
            showLegend: true,
            legendPos: 'b',
            legendColor: p.text,
            showPercent: true,
            chartColors: [p.accent, p.blue, p.emerald, p.indigo, p.rose],
            chartArea: { fill: { color: p.surface }, border: { color: p.border, pt: 1 } },
          }
        );
      }

      const costRows: PptxGenJS.TableRow[] = [
        [
          styleTableHeader(p, 'Pos Biaya'),
          styleTableHeader(p, 'Jumlah Item', 'right'),
          styleTableHeader(p, 'Total Nominal', 'right'),
          styleTableHeader(p, 'Porsi', 'right'),
        ],
        ...[
          { name: 'BOP Operasional & Site', count: data.bopItems.length, amt: bopSum },
          {
            name: 'Biaya Angkutan Material',
            count: data.logisticsLaborCosts.filter((c) => c.type === 'Angkutan').length,
            amt: angkutanSum,
          },
          {
            name: 'Upah Buruh Lapangan',
            count: data.logisticsLaborCosts.filter((c) => c.type === 'Buruh').length,
            amt: buruhSum,
          },
          { name: 'Panjar Mandor', count: data.wageAdvances.length, amt: panjarSum },
          { name: 'Sewa Kendaraan / Bulan', count: data.leaseVehicles.length, amt: sewaSum },
        ].map((r, i) => [
          styleTableCell(p, r.name, i, 'left', p.title, true),
          styleTableCell(p, `${r.count}`, i, 'right'),
          styleTableCell(p, fmtRp(r.amt), i, 'right', p.accent, true),
          styleTableCell(
            p,
            grandTotal > 0 ? `${((r.amt / grandTotal) * 100).toFixed(1)}%` : '0.0%',
            i,
            'right',
            p.emerald
          ),
        ]),
      ];

      slide.addTable(costRows, {
        x: 6.2,
        y: 2.58,
        w: 6.63,
        colW: [2.65, 1.1, 1.98, 0.9],
        border: { color: p.border, pt: 0.5 },
        autoPage: false,
      });

      if (hasNotes) addNotesStrip(pptx, slide, p, customNotes, override.imageDataUrl);
      return;
    }

    if (slideId === 'monitoring') {
      const inProgress = data.tasks.filter((t) => t.status === 'Dalam Proses').length;
      const waitingK3 = data.tasks.filter((t) => t.status === 'Menunggu Inspeksi K3').length;
      const notStarted = data.tasks.filter((t) => t.status === 'Belum Mulai').length;

      addKpiCard(pptx, slide, p, {
        x: 0.5,
        y: 1.15,
        w: 3.9,
        h: 1.25,
        label: 'CAPAIAN PROGRES FISIK',
        value: `${taskProgressPct.toFixed(1)}%`,
        sub: `${completedTasks} dari ${data.tasks.length} Tugas Selesai`,
        accentColor: p.emerald,
      });
      addKpiCard(pptx, slide, p, {
        x: 4.71,
        y: 1.15,
        w: 3.9,
        h: 1.25,
        label: 'SEDANG DIKERJAKAN',
        value: `${inProgress} Tugas`,
        sub: `${notStarted} Tugas Belum Mulai`,
        accentColor: p.blue,
      });
      addKpiCard(pptx, slide, p, {
        x: 8.92,
        y: 1.15,
        w: 3.9,
        h: 1.25,
        label: 'INSPEKSI K3 / JSA',
        value: `${waitingK3} Tugas`,
        sub: `${data.tasks.filter((t) => t.jsaStatus === 'Disetujui K3').length} JSA Disetujui`,
        accentColor: p.accent,
      });

      if (data.tasks.length > 0) {
        slide.addChart(
          pptx.ChartType.bar,
          [
            {
              name: 'Jumlah Tugas',
              labels: ['Selesai', 'Dalam Proses', 'Inspeksi K3', 'Belum Mulai'],
              values: [completedTasks, inProgress, waitingK3, notStarted],
            },
          ],
          {
            x: 0.5,
            y: 2.58,
            w: 5.1,
            h: chartH,
            barDir: 'col',
            showTitle: true,
            title: 'Status Pekerjaan Lapangan',
            titleColor: p.title,
            titleFontSize: 11,
            showValue: true,
            catAxisLabelColor: p.text,
            valAxisLabelColor: p.muted,
            chartColors: [p.emerald, p.blue, p.accent, p.muted],
            chartArea: { fill: { color: p.surface }, border: { color: p.border, pt: 1 } },
          }
        );
      }

      const rows: PptxGenJS.TableRow[] = [
        [
          styleTableHeader(p, 'Uraian Pekerjaan'),
          styleTableHeader(p, 'Tegangan'),
          styleTableHeader(p, 'JSA K3'),
          styleTableHeader(p, 'Status', 'center'),
        ],
        ...data.tasks.slice(0, hasNotes ? 6 : 8).map((t, i) => [
          styleTableCell(p, trunc(t.taskTitle, 38), i, 'left', p.title, true),
          styleTableCell(p, trunc(t.voltageLevel, 14), i),
          styleTableCell(p, trunc(t.jsaStatus, 16), i),
          styleTableCell(
            p,
            trunc(t.status, 18),
            i,
            'center',
            t.status === 'Selesai' ? p.emerald : t.status === 'Dalam Proses' ? p.blue : p.accent,
            true
          ),
        ]),
      ];

      slide.addTable(rows, {
        x: 5.8,
        y: 2.58,
        w: 7.03,
        colW: [2.9, 1.25, 1.38, 1.5],
        border: { color: p.border, pt: 0.5 },
        autoPage: false,
      });

      if (hasNotes) addNotesStrip(pptx, slide, p, customNotes, override.imageDataUrl);
      return;
    }

    if (slideId === 'material') {
      const layak = data.bongkarMaterials.filter((b) => b.condition === 'Baik / Layak Pakai').length;
      addKpiCard(pptx, slide, p, {
        x: 0.5,
        y: 1.15,
        w: 3.9,
        h: 1.25,
        label: 'MATERIAL MDU',
        value: `${data.mduMaterials.length} Item`,
        sub: 'Tiang, Konduktor, Trafo & Kubikel',
        accentColor: p.accent,
      });
      addKpiCard(pptx, slide, p, {
        x: 4.71,
        y: 1.15,
        w: 3.9,
        h: 1.25,
        label: 'MATERIAL NON-MDU',
        value: `${data.nonMduMaterials.length} Item`,
        sub: 'Aksesoris Konstruksi TM & TR',
        accentColor: p.blue,
      });
      addKpiCard(pptx, slide, p, {
        x: 8.92,
        y: 1.15,
        w: 3.9,
        h: 1.25,
        label: 'MATERIAL BONGKARAN',
        value: `${data.bongkarMaterials.length} Item`,
        sub: `${layak} Layak Pakai di Gudang`,
        accentColor: p.rose,
      });

      slide.addChart(
        pptx.ChartType.bar,
        [
          {
            name: 'Jumlah Item Material',
            labels: ['Material MDU', 'Material NON-MDU', 'Material Bongkaran'],
            values: [data.mduMaterials.length, data.nonMduMaterials.length, data.bongkarMaterials.length],
          },
        ],
        {
          x: 0.5,
          y: 2.58,
          w: 5.1,
          h: chartH,
          barDir: 'col',
          showTitle: true,
          title: 'Perbandingan Inventaris Material',
          titleColor: p.title,
          titleFontSize: 11,
          showValue: true,
          catAxisLabelColor: p.text,
          valAxisLabelColor: p.muted,
          chartColors: [p.accent, p.blue, p.rose],
          chartArea: { fill: { color: p.surface }, border: { color: p.border, pt: 1 } },
        }
      );

      const combinedRows = [
        ...data.mduMaterials.slice(0, 4).map((m) => ({
          group: 'MDU',
          name: m.material,
          qty: `${m.quantity} ${m.unit}`,
          info: m.category,
        })),
        ...data.nonMduMaterials.slice(0, 2).map((m) => ({
          group: 'NON-MDU',
          name: m.material,
          qty: `${m.quantity} ${m.unit}`,
          info: m.category,
        })),
        ...data.bongkarMaterials.slice(0, 2).map((b) => ({
          group: 'BONGKAR',
          name: b.materialName,
          qty: `${b.volumeBongkar} ${b.unit}`,
          info: b.warehouseLocation,
        })),
      ].slice(0, hasNotes ? 6 : 8);

      const rows: PptxGenJS.TableRow[] = [
        [
          styleTableHeader(p, 'Tipe'),
          styleTableHeader(p, 'Nama Material'),
          styleTableHeader(p, 'Volume', 'right'),
          styleTableHeader(p, 'Kategori / Lokasi'),
        ],
        ...combinedRows.map((r, i) => [
          styleTableCell(
            p,
            r.group,
            i,
            'left',
            r.group === 'MDU' ? p.accent : r.group === 'NON-MDU' ? p.blue : p.rose,
            true
          ),
          styleTableCell(p, trunc(r.name, 34), i, 'left', p.title),
          styleTableCell(p, r.qty, i, 'right', p.emerald, true),
          styleTableCell(p, trunc(r.info, 22), i),
        ]),
      ];

      slide.addTable(rows, {
        x: 5.8,
        y: 2.58,
        w: 7.03,
        colW: [1.05, 2.9, 1.35, 1.73],
        border: { color: p.border, pt: 0.5 },
        autoPage: false,
      });

      if (hasNotes) addNotesStrip(pptx, slide, p, customNotes, override.imageDataUrl);
      return;
    }

    if (slideId === 'alat_k3') {
      const readyEq = data.equipment.filter((e) => e.status === 'Siap Pakai' || e.status === 'Sedang Digunakan').length;
      const ppeOk = data.workers.filter((w) => w.ppeVerified).length;
      const hadirCount = data.attendanceLog.length;

      addKpiCard(pptx, slide, p, {
        x: 0.5,
        y: 1.15,
        w: 3.9,
        h: 1.25,
        label: 'ALAT KERJA TERKALIBRASI',
        value: `${readyEq} / ${data.equipment.length} Unit`,
        sub: `${data.equipment.filter((e) => e.status === 'Jadwal Kalibrasi').length} Perlu Kalibrasi`,
        accentColor: p.blue,
      });
      addKpiCard(pptx, slide, p, {
        x: 4.71,
        y: 1.15,
        w: 3.9,
        h: 1.25,
        label: 'VERIFIKASI APD K3',
        value: `${ppeOk} / ${data.workers.length} Teknisi`,
        sub: data.workers.length > 0 ? `${((ppeOk / data.workers.length) * 100).toFixed(0)}% Kepatuhan APD` : '0%',
        accentColor: p.emerald,
      });
      addKpiCard(pptx, slide, p, {
        x: 8.92,
        y: 1.15,
        w: 3.9,
        h: 1.25,
        label: 'LOG PRESENSI LAPANGAN',
        value: `${hadirCount} Presensi`,
        sub: 'Rekaman check-in + verifikasi GPS',
        accentColor: p.accent,
      });

      const eqRows: PptxGenJS.TableRow[] = [
        [
          styleTableHeader(p, 'Kode'),
          styleTableHeader(p, 'Nama Alat Kerja & Ukur'),
          styleTableHeader(p, 'Kalibrasi Berikutnya'),
          styleTableHeader(p, 'Status', 'center'),
        ],
        ...data.equipment.slice(0, hasNotes ? 6 : 8).map((eq, i) => [
          styleTableCell(p, trunc(eq.code, 12), i, 'left', p.accent, true),
          styleTableCell(p, trunc(eq.name, 42), i, 'left', p.title),
          styleTableCell(p, trunc(eq.nextCalibration, 16), i),
          styleTableCell(
            p,
            trunc(eq.status, 18),
            i,
            'center',
            eq.status === 'Siap Pakai' || eq.status === 'Sedang Digunakan' ? p.emerald : p.accent,
            true
          ),
        ]),
      ];

      slide.addTable(eqRows, {
        x: 0.5,
        y: 2.58,
        w: 12.33,
        colW: [1.5, 6.2, 2.2, 2.43],
        border: { color: p.border, pt: 0.5 },
        autoPage: false,
      });

      if (hasNotes) addNotesStrip(pptx, slide, p, customNotes, override.imageDataUrl);
      return;
    }

    if (slideId === 'emergency') {
      const doneEmg = data.emergencyWorks.filter((e) => e.status === 'Selesai / Normal').length;
      const onSiteEmg = data.emergencyWorks.filter((e) => e.status === 'Dalam Penanganan (On-Site)').length;
      const emgByType = {
        Emergency: data.emergencyWorks.filter((e) => e.workType === 'Emergency' || !e.workType).length,
        Rehap: data.emergencyWorks.filter((e) => e.workType === 'Rehap').length,
        'Pohon Tumbang': data.emergencyWorks.filter((e) => e.workType === 'Pohon Tumbang').length,
        'Lain-lain': data.emergencyWorks.filter((e) => e.workType === 'Lain-lain').length,
      };

      addKpiCard(pptx, slide, p, {
        x: 0.5,
        y: 1.15,
        w: 3.9,
        h: 1.25,
        label: 'TOTAL TIKET GANGGUAN',
        value: `${data.emergencyWorks.length} Tiket`,
        sub: 'Emergency, Rehap & Pohon Tumbang',
        accentColor: p.rose,
      });
      addKpiCard(pptx, slide, p, {
        x: 4.71,
        y: 1.15,
        w: 3.9,
        h: 1.25,
        label: 'PENANGANAN ON-SITE',
        value: `${onSiteEmg} Tiket`,
        sub: 'Tim siaga di lapangan',
        accentColor: p.accent,
      });
      addKpiCard(pptx, slide, p, {
        x: 8.92,
        y: 1.15,
        w: 3.9,
        h: 1.25,
        label: 'SELESAI / NORMAL',
        value: `${doneEmg} Tiket`,
        sub: 'Jaringan kembali beroperasi',
        accentColor: p.emerald,
      });

      if (data.emergencyWorks.length > 0) {
        slide.addChart(
          pptx.ChartType.bar,
          [
            {
              name: 'Jumlah Tiket',
              labels: Object.keys(emgByType),
              values: Object.values(emgByType),
            },
          ],
          {
            x: 0.5,
            y: 2.58,
            w: 5.0,
            h: chartH,
            barDir: 'col',
            showTitle: true,
            title: 'Distribusi Jenis Gangguan',
            titleColor: p.title,
            titleFontSize: 11,
            showValue: true,
            catAxisLabelColor: p.text,
            valAxisLabelColor: p.muted,
            chartColors: [p.rose],
            chartArea: { fill: { color: p.surface }, border: { color: p.border, pt: 1 } },
          }
        );
      }

      const rows: PptxGenJS.TableRow[] = [
        [
          styleTableHeader(p, 'Tiket'),
          styleTableHeader(p, 'Lokasi & Gangguan'),
          styleTableHeader(p, 'Jenis'),
          styleTableHeader(p, 'Status', 'center'),
        ],
        ...data.emergencyWorks.slice(0, hasNotes ? 6 : 8).map((em, i) => [
          styleTableCell(p, trunc(em.ticketNumber, 12), i, 'left', p.accent, true),
          styleTableCell(p, trunc(`${em.locationName} — ${em.description}`, 42), i, 'left', p.title),
          styleTableCell(p, trunc(em.workType || 'Emergency', 14), i),
          styleTableCell(
            p,
            trunc(em.status, 20),
            i,
            'center',
            em.status === 'Selesai / Normal' ? p.emerald : p.rose,
            true
          ),
        ]),
      ];

      slide.addTable(rows, {
        x: 5.7,
        y: 2.58,
        w: 7.13,
        colW: [1.15, 3.25, 1.15, 1.58],
        border: { color: p.border, pt: 0.5 },
        autoPage: false,
      });

      if (hasNotes) addNotesStrip(pptx, slide, p, customNotes, override.imageDataUrl);
      return;
    }

    if (slideId === 'kendaraan') {
      const compActive = data.companyVehicles.filter((v) => v.status === 'Aktif Operasional').length;
      const leaseActive = data.leaseVehicles.filter((l) => l.status === 'Aktif').length;
      const leaseCost = data.leaseVehicles.reduce((a, l) => a + l.monthlyRate, 0);

      addKpiCard(pptx, slide, p, {
        x: 0.5,
        y: 1.15,
        w: 3.9,
        h: 1.25,
        label: 'KENDARAAN PERUSAHAAN',
        value: `${data.companyVehicles.length} Unit`,
        sub: `${compActive} Unit Aktif Operasional`,
        accentColor: p.blue,
      });
      addKpiCard(pptx, slide, p, {
        x: 4.71,
        y: 1.15,
        w: 3.9,
        h: 1.25,
        label: 'ARMADA SEWA MOBIL',
        value: `${data.leaseVehicles.length} Unit`,
        sub: `${leaseActive} Kontrak Sewa Aktif`,
        accentColor: p.accent,
      });
      addKpiCard(pptx, slide, p, {
        x: 8.92,
        y: 1.15,
        w: 3.9,
        h: 1.25,
        label: 'BIAYA SEWA BULANAN',
        value: fmtRp(leaseCost),
        sub: 'Akumulasi kontrak sewa aktif',
        accentColor: p.emerald,
      });

      const fleetRows = [
        ...data.companyVehicles.slice(0, 4).map((v) => ({
          kind: 'Perusahaan',
          unit: `${v.vehicleName} (${v.plateNumber})`,
          pic: v.driverName,
          info: v.type,
          status: v.status,
        })),
        ...data.leaseVehicles.slice(0, 4).map((l) => ({
          kind: 'Sewa',
          unit: `${l.vehicleType} (${l.plateNumber})`,
          pic: l.vendorName,
          info: fmtShortRp(l.monthlyRate) + '/bln',
          status: l.status,
        })),
      ].slice(0, hasNotes ? 6 : 8);

      const rows: PptxGenJS.TableRow[] = [
        [
          styleTableHeader(p, 'Kepemilikan'),
          styleTableHeader(p, 'Unit & Plat Nomor'),
          styleTableHeader(p, 'Driver / Vendor'),
          styleTableHeader(p, 'Tipe / Tarif'),
          styleTableHeader(p, 'Status', 'center'),
        ],
        ...fleetRows.map((r, i) => [
          styleTableCell(p, r.kind, i, 'left', r.kind === 'Perusahaan' ? p.blue : p.accent, true),
          styleTableCell(p, trunc(r.unit, 34), i, 'left', p.title),
          styleTableCell(p, trunc(r.pic, 24), i),
          styleTableCell(p, trunc(r.info, 20), i),
          styleTableCell(
            p,
            trunc(r.status, 18),
            i,
            'center',
            r.status.includes('Aktif') ? p.emerald : p.accent,
            true
          ),
        ]),
      ];

      slide.addTable(rows, {
        x: 0.5,
        y: 2.58,
        w: 12.33,
        colW: [1.45, 3.85, 2.7, 2.15, 2.18],
        border: { color: p.border, pt: 0.5 },
        autoPage: false,
      });

      if (hasNotes) addNotesStrip(pptx, slide, p, customNotes, override.imageDataUrl);
      return;
    }

    if (slideId === 'map_maker') {
      const totalTrackDist = data.mapTracks.reduce((a, t) => a + (t.distanceMeters || 0), 0);
      const cats = {
        Tiang: data.mapPoints.filter((pt) => pt.category === 'Tiang').length,
        Gardu: data.mapPoints.filter((pt) => pt.category === 'Gardu').length,
        Trafo: data.mapPoints.filter((pt) => pt.category === 'Trafo').length,
        Kendala: data.mapPoints.filter((pt) => pt.category === 'Kendala').length,
        Waypoint: data.mapPoints.filter((pt) => !pt.category || pt.category === 'Waypoint').length,
      };

      addKpiCard(pptx, slide, p, {
        x: 0.5,
        y: 1.15,
        w: 3.9,
        h: 1.25,
        label: 'TOTAL TITIK GPS (WAYPOINT)',
        value: `${data.mapPoints.length} Titik`,
        sub: `${cats.Tiang} Tiang · ${cats.Gardu} Gardu · ${cats.Trafo} Trafo`,
        accentColor: p.accent,
      });
      addKpiCard(pptx, slide, p, {
        x: 4.71,
        y: 1.15,
        w: 3.9,
        h: 1.25,
        label: 'JALUR TRACKLOG & UKUR',
        value: `${data.mapTracks.length} Jalur`,
        sub: `Total Panjang: ${formatDistance(totalTrackDist)}`,
        accentColor: p.blue,
      });
      addKpiCard(pptx, slide, p, {
        x: 8.92,
        y: 1.15,
        w: 3.9,
        h: 1.25,
        label: 'TAGGING LOKASI & KENDALA',
        value: `${data.locationTags.length} Tag · ${cats.Kendala} Kendala`,
        sub: 'Sinkronisasi Peta Online & Offline',
        accentColor: p.emerald,
      });

      if (data.mapPoints.length > 0) {
        slide.addChart(
          pptx.ChartType.bar,
          [
            {
              name: 'Jumlah Titik GPS',
              labels: Object.keys(cats),
              values: Object.values(cats),
            },
          ],
          {
            x: 0.5,
            y: 2.58,
            w: 5.0,
            h: chartH,
            barDir: 'col',
            showTitle: true,
            title: 'Sebaran Kategori Titik Map Maker',
            titleColor: p.title,
            titleFontSize: 11,
            showValue: true,
            catAxisLabelColor: p.text,
            valAxisLabelColor: p.muted,
            chartColors: [p.blue],
            chartArea: { fill: { color: p.surface }, border: { color: p.border, pt: 1 } },
          }
        );
      }

      const ptRows: PptxGenJS.TableRow[] = [
        [
          styleTableHeader(p, 'Kategori'),
          styleTableHeader(p, 'Nama Titik / Jalur'),
          styleTableHeader(p, 'Koordinat / Panjang', 'right'),
        ],
        ...data.mapPoints.slice(0, hasNotes ? 4 : 5).map((pt, i) => [
          styleTableCell(p, pt.category || 'Waypoint', i, 'left', p.accent, true),
          styleTableCell(p, trunc(pt.name, 34), i, 'left', p.title),
          styleTableCell(p, `${pt.lat.toFixed(5)}, ${pt.lng.toFixed(5)}`, i, 'right', p.blue),
        ]),
        ...data.mapTracks.slice(0, hasNotes ? 2 : 3).map((tr, i) => [
          styleTableCell(p, tr.type, i + 5, 'left', p.emerald, true),
          styleTableCell(p, trunc(tr.name, 34), i + 5, 'left', p.title),
          styleTableCell(p, formatDistance(tr.distanceMeters), i + 5, 'right', p.emerald, true),
        ]),
      ];

      slide.addTable(ptRows, {
        x: 5.7,
        y: 2.58,
        w: 7.13,
        colW: [1.35, 3.45, 2.33],
        border: { color: p.border, pt: 0.5 },
        autoPage: false,
      });

      if (hasNotes) addNotesStrip(pptx, slide, p, customNotes, override.imageDataUrl);
    }
  });

  return pptx;
}

export async function exportPresentationToPptx(
  data: PresentationDeckData,
  selectedSlides: PresentationSlideId[],
  theme: PresentationTheme
): Promise<string> {
  const pptx = buildPresentationPptx(data, selectedSlides, theme);
  const slug = data.scopeLabel
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  const fileName = `Presentasi_ME_SMK_${slug || 'Konsolidasi'}_${new Date().toISOString().slice(0, 10)}.pptx`;
  const pptxBlob = (await pptx.write({ outputType: 'blob', compression: true })) as Blob;
  await exportBlobCrossPlatform(pptxBlob, fileName);
  return fileName;
}
