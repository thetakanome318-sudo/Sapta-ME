import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import {
  Plus,
  Trash2,
  Download,
  Compass,
  MousePointer2,
  Move,
  GitCommitHorizontal,
  Type,
  Copy,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Grid3X3,
  Undo2,
  Check,
  X,
  FileText,
  ListChecks,
  Building2,
  CircleDot,
  Sparkles,
  Loader2,
  Eraser,
  Upload,
  Route,
  Circle,
  Map as MapIcon,
  Eye,
  EyeOff,
  LocateFixed,
  Search,
  Navigation,
  SlidersHorizontal,
  Magnet,
  Ruler,
  ChevronDown,
  FolderKanban,
  PenTool,
  MapPin,
  Scissors,
  AlertTriangle,
  Maximize2,
  Hand,
} from 'lucide-react';
import jsPDF from 'jspdf';
import {
  AsbuiltDrawingSheet,
  AsbuiltNode,
  AsbuiltLine,
  AsbuiltStay,
  AsbuiltAnnotation,
  AsbuiltLegendItem,
  AsbuiltRoadPath,
  AsbuiltRoadPoint,
  AsbuiltMapGeoAnchor,
  AsbuiltCalloutStyle,
  AsbuiltWorkStatus,
  AsbuiltNodeKind,
  AsbuiltLineKind,
  AsbuiltStayKind,
  AsbuiltLegendSymbol,
  LocationTag,
  SpbjContract,
  UserAccount,
} from '../types';
import { exportPdfCrossPlatform } from '../utils/pdfDownload';
import {
  parseAsbuiltKmlOrKmzFile,
  convertKmlPreviewToAsbuilt,
  ParsedKmlPreview,
} from '../utils/asbuiltKmlImporter';
import {
  latLngToWorldPixel,
  worldPixelToLatLng,
  calcDistanceMeters,
  snapSvgPointToRoads,
  buildSmoothSvgPath,
  sampleSmoothPolyline,
  sortNodesByNearestNeighbor,
  metersPerPixel,
  LatLngPoint,
} from '../utils/geoUtils';
import {
  AsbuiltMapCanvasBridge,
  HAS_ASBUILT_GOOGLE_MAPS_KEY,
  MapBridgeHandle,
  MapSearchResult,
} from './AsbuiltMapCanvasBridge';
import { AsbuiltJobsDirectory } from './AsbuiltJobsDirectory';
import { upsertLocationTag, deleteLocationTag } from '../services/firestoreSync';
import companyLogoPng from '../assets/images/logo_pt_sapta_manunggal_karya.png';

interface AsbuiltDrawingViewProps {
  drawings: AsbuiltDrawingSheet[];
  spbjList: SpbjContract[];
  locationTags?: LocationTag[];
  currentUser?: UserAccount | null;
  onUpsertDrawing: (sheet: AsbuiltDrawingSheet) => void;
  onDeleteDrawing: (id: string) => void;
  onUpsertLocationTag?: (tag: LocationTag) => void;
  onDeleteLocationTag?: (tagId: string) => void;
}

type ToolMode =
  | 'select'
  | 'pan-map'
  | 'add-tiang-tm'
  | 'add-tiang-tr'
  | 'add-gardu-cantol'
  | 'add-gardu-portal'
  | 'add-bangunan'
  | 'add-power-house'
  | 'add-cubicle-incoming'
  | 'add-cubicle-outgoing'
  | 'add-pmcb'
  | 'add-lbs'
  | 'add-fco'
  | 'add-arrester'
  | 'add-recloser'
  | 'add-ds'
  | 'add-sutm'
  | 'add-sutr'
  | 'add-topang-tarik'
  | 'add-topang-tekan'
  | 'add-kontramast'
  | 'add-road'
  | 'add-annotation'
  | 'delete-item';

type InspectorTab = 'selected' | 'nodes' | 'lines' | 'roads' | 'stays-text' | 'etiket' | 'legend';

type SelectedEntity =
  | { type: 'node'; id: string }
  | { type: 'line'; id: string }
  | { type: 'road'; id: string }
  | { type: 'stay'; id: string }
  | { type: 'annotation'; id: string }
  | null;

const WORK_STATUS_COLORS: Record<AsbuiltWorkStatus, string> = {
  baru: '#0284C7',
  rehab: '#FACC15',
  bongkar: '#EF4444',
  existing: '#000000',
};

const WORK_STATUS_LABELS: Record<AsbuiltWorkStatus, string> = {
  baru: 'Baru (Biru)',
  rehab: 'Rehab (Kuning)',
  bongkar: 'Bongkar (Merah)',
  existing: 'Existing (Hitam)',
};

const NODE_KIND_LABELS: Record<AsbuiltNodeKind, string> = {
  'tiang-tm': 'Tiang TM',
  'tiang-tr': 'Tiang TR',
  'gardu-cantol': 'Gardu Distribusi Cantol',
  'gardu-portal': 'Gardu Distribusi Portal',
  bangunan: 'Bangunan',
  'power-house': 'Power House',
  'cubicle-incoming': 'Cubicle Incoming',
  'cubicle-outgoing': 'Cubicle Outgoing',
  pmcb: 'PMCB',
  lbs: 'LBS',
  fco: 'FCO',
  arrester: 'Arrester (LA)',
  recloser: 'Recloser',
  ds: 'DS (Disconnecting Switch)',
};

const STAY_KIND_LABELS: Record<AsbuiltStayKind, string> = {
  'topang-tarik': 'Topang Tarik',
  'topang-tekan': 'Topang Tekan',
  kontramast: 'Kontramast',
};

const LEGEND_SYMBOL_LABELS: Record<AsbuiltLegendSymbol, string> = {
  'color-box': 'Kotak Warna Pekerjaan',
  'tiang-tm': 'Tiang TM (Bulat Penuh)',
  'tiang-tr': 'Tiang TR (Setengah Penuh)',
  'kabel-sutm': 'Kabel SUTM (Garis Putus-Titik)',
  'kabel-sutr': 'Kabel SUTR (Garis Penuh)',
  'gardu-cantol': 'Gardu Distribusi Cantol',
  'gardu-portal': 'Gardu Distribusi Portal',
  bangunan: 'Bangunan',
  'power-house': 'Power House',
  'cubicle-incoming': 'Cubicle Incoming',
  'cubicle-outgoing': 'Cubicle Outgoing',
  pmcb: 'PMCB',
  lbs: 'LBS',
  fco: 'FCO',
  arrester: 'Arrester (LA)',
  recloser: 'Recloser',
  ds: 'DS (Disconnecting Switch)',
  'topang-tarik': 'Topang Tarik',
  'topang-tekan': 'Topang Tekan',
  kontramast: 'Kontramast',
  grounding: 'Grounding / Arde',
};

const NODE_DEFAULT_CODES: Record<AsbuiltNodeKind, string> = {
  'tiang-tm': 'TM1',
  'tiang-tr': 'TR1',
  'gardu-cantol': 'TM1',
  'gardu-portal': 'TM1',
  bangunan: 'BGN',
  'power-house': 'PH',
  'cubicle-incoming': 'INC',
  'cubicle-outgoing': 'OUT',
  pmcb: 'PMCB',
  lbs: 'LBS',
  fco: 'FCO',
  arrester: 'LA',
  recloser: 'REC',
  ds: 'DS',
};

const POLE_ACCESSORY_OPTIONS: string[] = [
  'FCO',
  'Arrester',
  'Isolator Tumpu',
  'Isolator Tarik',
  'Travers / Cross Arm',
  'LBS',
  'Recloser',
  'PMCB',
  'DS',
  'PHB-TR',
  'Box APP',
  'Kabel Opstik',
  'Grounding Rod',
  'Klem / Clamp',
];

function mergeMissingLegendSymbol(
  items: AsbuiltLegendItem[],
  symbolType: AsbuiltLegendSymbol
): AsbuiltLegendItem[] {
  if (items.some((item) => item.symbolType === symbolType)) return items;
  const maxOrder = items.reduce((m, item) => Math.max(m, item.order || 0), 0);
  const label =
    symbolType === 'ds'
      ? 'Disconnecting Switch (DS)'
      : symbolType === 'pmcb'
        ? 'PMCB (Pole Mounted CB)'
        : symbolType === 'lbs'
          ? 'LBS (Load Break Switch)'
          : symbolType === 'fco'
            ? 'FCO (Fuse Cut Out)'
            : symbolType === 'arrester'
              ? 'Lightning Arrester (LA)'
              : LEGEND_SYMBOL_LABELS[symbolType] || symbolType;
  return [
    ...items,
    {
      id: `LEG-${Date.now().toString().slice(-5)}-${maxOrder + 1}`,
      symbolType,
      label,
      color: '#000000',
      order: maxOrder + 1,
    },
  ];
}

const DEFAULT_LEGEND_ITEMS: AsbuiltLegendItem[] = [
  { id: 'LEG-01', symbolType: 'color-box', label: 'Kode Pekerjaan Baru', color: '#0284C7', order: 1 },
  { id: 'LEG-02', symbolType: 'color-box', label: 'Kode Pekerjaan Rehab', color: '#FACC15', order: 2 },
  { id: 'LEG-03', symbolType: 'color-box', label: 'Kode Pekerjaan Bongkar', color: '#EF4444', order: 3 },
  { id: 'LEG-04', symbolType: 'color-box', label: 'Kode Existing', color: '#000000', order: 4 },
  { id: 'LEG-05', symbolType: 'tiang-tm', label: 'Tiang TM', color: '#000000', order: 5 },
  { id: 'LEG-06', symbolType: 'tiang-tr', label: 'Tiang TR', color: '#000000', order: 6 },
  { id: 'LEG-07', symbolType: 'kabel-sutm', label: 'Kabel SUTM', color: '#000000', order: 7 },
  { id: 'LEG-08', symbolType: 'kabel-sutr', label: 'Kabel SUTR', color: '#000000', order: 8 },
  { id: 'LEG-09', symbolType: 'gardu-cantol', label: 'Gardu Distribusi Cantol', color: '#000000', order: 9 },
  { id: 'LEG-10', symbolType: 'gardu-portal', label: 'Gardu Distribusi Portal', color: '#000000', order: 10 },
  { id: 'LEG-11', symbolType: 'topang-tarik', label: 'Topang Tarik', color: '#000000', order: 11 },
  { id: 'LEG-12', symbolType: 'topang-tekan', label: 'Topang Tekan', color: '#000000', order: 12 },
];

function hexToRgb(hex: string): [number, number, number] {
  const clean = (hex || '#000000').replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16) || 0;
    const g = parseInt(clean[1] + clean[1], 16) || 0;
    const b = parseInt(clean[2] + clean[2], 16) || 0;
    return [r, g, b];
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return [
      Number.isFinite(r) ? r : 0,
      Number.isFinite(g) ? g : 0,
      Number.isFinite(b) ? b : 0,
    ];
  }
  return [0, 0, 0];
}

async function loadImageDataUrl(src: string): Promise<string | null> {
  try {
    return await new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || 300;
          canvas.height = img.naturalHeight || 220;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.drawImage(img, 0, 0);
          resolve(canvas.toDataURL('image/png'));
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });
  } catch {
    return null;
  }
}

function latLngToSvg(
  lat: number,
  lng: number,
  anchor: { centerLat: number; centerLng: number; zoom: number },
  boxW: number,
  boxH: number,
  canvasW: number,
  canvasH: number
): { x: number; y: number } {
  const wc = latLngToWorldPixel(anchor.centerLat, anchor.centerLng, anchor.zoom);
  const wp = latLngToWorldPixel(lat, lng, anchor.zoom);
  const scaleX = canvasW / Math.max(1, boxW);
  const scaleY = canvasH / Math.max(1, boxH);
  return {
    x: Math.round(canvasW / 2 + (wp.x - wc.x) * scaleX),
    y: Math.round(canvasH / 2 + (wp.y - wc.y) * scaleY),
  };
}

function svgToLatLng(
  svgX: number,
  svgY: number,
  anchor: { centerLat: number; centerLng: number; zoom: number },
  boxW: number,
  boxH: number,
  canvasW: number,
  canvasH: number
): LatLngPoint {
  const wc = latLngToWorldPixel(anchor.centerLat, anchor.centerLng, anchor.zoom);
  const dxCss = (svgX - canvasW / 2) * (Math.max(1, boxW) / Math.max(1, canvasW));
  const dyCss = (svgY - canvasH / 2) * (Math.max(1, boxH) / Math.max(1, canvasH));
  return worldPixelToLatLng(wc.x + dxCss, wc.y + dyCss, anchor.zoom);
}

function reprojectSheetFromAnchor(
  sheet: AsbuiltDrawingSheet,
  anchor: { centerLat: number; centerLng: number; zoom: number },
  boxW: number,
  boxH: number
): AsbuiltDrawingSheet {
  const cw = sheet.canvasWidth || 1000;
  const ch = sheet.canvasHeight || 760;

  const nodePosMap = new Map<string, { x: number; y: number }>();
  const nextNodes = sheet.nodes.map((node) => {
    if (node.lat !== undefined && node.lng !== undefined) {
      const projected = latLngToSvg(node.lat, node.lng, anchor, boxW, boxH, cw, ch);
      nodePosMap.set(node.id, projected);
      return { ...node, x: projected.x, y: projected.y };
    }
    nodePosMap.set(node.id, { x: node.x, y: node.y });
    return node;
  });

  const nextLines = sheet.lines.map((line) => {
    const p1 = line.fromNodeId ? nodePosMap.get(line.fromNodeId) : undefined;
    const p2 = line.toNodeId ? nodePosMap.get(line.toNodeId) : undefined;
    return {
      ...line,
      x1: p1 ? p1.x : line.x1,
      y1: p1 ? p1.y : line.y1,
      x2: p2 ? p2.x : line.x2,
      y2: p2 ? p2.y : line.y2,
    };
  });

  const nextStays = sheet.stays.map((stay) => {
    const attached = stay.nodeId ? nodePosMap.get(stay.nodeId) : undefined;
    return attached ? { ...stay, x: attached.x, y: attached.y } : stay;
  });

  const nextRoads = (sheet.roads || []).map((road) => ({
    ...road,
    points: road.points.map((pt) => {
      if (pt.lat !== undefined && pt.lng !== undefined) {
        const projected = latLngToSvg(pt.lat, pt.lng, anchor, boxW, boxH, cw, ch);
        return { ...pt, x: projected.x, y: projected.y };
      }
      return pt;
    }),
  }));

  return {
    ...sheet,
    nodes: nextNodes,
    lines: nextLines,
    stays: nextStays,
    roads: nextRoads,
  };
}

function isValidAsbuiltGeo(lat?: number, lng?: number): boolean {
  if (lat === undefined || lng === undefined) return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -85.05 || lat > 85.05 || lng < -180 || lng > 180) return false;
  if (Math.abs(lat) < 1e-4 && Math.abs(lng) < 1e-4) return false;
  return true;
}

function inferInitialCoords(
  sheet: AsbuiltDrawingSheet,
  locationTags: LocationTag[]
): { lat: number; lng: number; zoom: number } {
  const geoNodes = sheet.nodes.filter((n) => isValidAsbuiltGeo(n.lat, n.lng));
  if (geoNodes.length > 0) {
    const lats = geoNodes.map((n) => n.lat!);
    const lngs = geoNodes.map((n) => n.lng!);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    let fitZoom = 17;
    if (geoNodes.length >= 2) {
      const nw0 = latLngToWorldPixel(maxLat, minLng, 0);
      const se0 = latLngToWorldPixel(minLat, maxLng, 0);
      const spanX0 = Math.max(1e-7, Math.abs(se0.x - nw0.x));
      const spanY0 = Math.max(1e-7, Math.abs(se0.y - nw0.y));
      const rawFit = Math.min(Math.log2(680 / spanX0), Math.log2(500 / spanY0));
      if (Number.isFinite(rawFit)) {
        fitZoom = Math.max(12, Math.min(19, Number((Math.floor(rawFit * 4) / 4).toFixed(2))));
      }
    }
    return { lat: (minLat + maxLat) / 2, lng: (minLng + maxLng) / 2, zoom: fitZoom };
  }

  for (const r of sheet.roads || []) {
    const pt = r.points.find((p) => isValidAsbuiltGeo(p.lat, p.lng));
    if (pt && pt.lat !== undefined && pt.lng !== undefined) {
      return { lat: pt.lat, lng: pt.lng, zoom: 17 };
    }
  }

  if (sheet.spbjId) {
    const tag = locationTags.find((t) => t.spbjId === sheet.spbjId);
    if (tag && isValidAsbuiltGeo(tag.lat, tag.lng)) {
      return { lat: tag.lat, lng: tag.lng, zoom: 17 };
    }
  }

  const hay = `${sheet.sheetTitle} ${sheet.drawingTitle} ${sheet.locationName}`.toUpperCase();
  if (hay.includes('SELARU')) return { lat: -8.1742, lng: 130.9855, zoom: 16 };
  if (hay.includes('SAUMLAKI') || hay.includes('TANIMBAR')) return { lat: -7.9815, lng: 131.3046, zoom: 16 };
  if (hay.includes('TUAL') || hay.includes('LANGGUR') || hay.includes('KEI')) return { lat: -5.6435, lng: 132.7485, zoom: 16 };
  if (hay.includes('NAMLEA') || hay.includes('BURU') || hay.includes('YONIF')) return { lat: -3.2747, lng: 127.0942, zoom: 16 };
  if (hay.includes('DOBO') || hay.includes('ARU')) return { lat: -5.7591, lng: 134.2286, zoom: 16 };
  if (hay.includes('MASOHI') || hay.includes('SERAM')) return { lat: -3.3065, lng: 128.9602, zoom: 16 };
  if (hay.includes('BANDA')) return { lat: -4.5245, lng: 129.8998, zoom: 16 };
  return { lat: -3.6954, lng: 128.1814, zoom: 16 };
}

const STANDARD_CAD_SCALES = [
  100, 200, 250, 500, 750, 1000, 1250, 1500, 2000, 2500, 3000, 4000, 5000, 7500, 10000, 15000,
  20000, 25000, 50000,
];
const NICE_SCALE_BAR_METERS = [
  5, 10, 20, 25, 40, 50, 100, 150, 200, 250, 400, 500, 1000, 2000, 5000,
];

interface SheetScaleInfo {
  label: string;
  ratio: number;
  mPerSvgUnit: number;
  barMeters: number;
  barSvgPx: number;
  isAuto: boolean;
  isNts: boolean;
  hasRealScale: boolean;
}

function computeSheetScaleInfo(
  sheet: AsbuiltDrawingSheet,
  anchor: { centerLat: number; centerLng: number; zoom: number } | null | undefined,
  boxSize: { w: number; h: number }
): SheetScaleInfo {
  const cw = Math.max(1, sheet.canvasWidth || 1000);
  const paperDrawWidthMm = 223;
  let mPerSvgUnit = 0;
  let hasRealScale = false;

  if (anchor && Number.isFinite(anchor.centerLat) && Number.isFinite(anchor.zoom)) {
    const mPerCssPx = metersPerPixel(anchor.centerLat, anchor.zoom);
    mPerSvgUnit = (mPerCssPx * Math.max(100, boxSize.w || 920)) / cw;
    if (Number.isFinite(mPerSvgUnit) && mPerSvgUnit > 0.001) {
      hasRealScale = true;
    }
  }

  if (!hasRealScale) {
    const samples: number[] = [];
    for (const line of sheet.lines || []) {
      if (line.lengthMeters && line.lengthMeters > 0) {
        const svgLen = Math.hypot(line.x2 - line.x1, line.y2 - line.y1);
        if (svgLen >= 8) {
          samples.push(line.lengthMeters / svgLen);
        }
      }
    }
    if (samples.length > 0) {
      samples.sort((a, b) => a - b);
      mPerSvgUnit = samples[Math.floor(samples.length / 2)];
      hasRealScale = true;
    }
  }

  if (!hasRealScale) {
    mPerSvgUnit = (1000 * paperDrawWidthMm) / (1000 * cw);
  }

  const rawRatio = (mPerSvgUnit * 1000 * cw) / paperDrawWidthMm;
  let snappedRatio = STANDARD_CAD_SCALES[0];
  let bestDiff = Infinity;
  for (const s of STANDARD_CAD_SCALES) {
    const diff = Math.abs(Math.log(Math.max(1, rawRatio) / s));
    if (diff < bestDiff) {
      bestDiff = diff;
      snappedRatio = s;
    }
  }

  const rawOverride = (sheet.drawingScale || '').trim();
  const isAuto = !rawOverride || rawOverride.toLowerCase() === 'auto';
  const isNts = rawOverride.toUpperCase() === 'NTS';

  let label = `1 : ${snappedRatio}`;
  let effectiveRatio = snappedRatio;

  if (!isAuto) {
    label = rawOverride;
    const match = /1\s*:\s*([\d.,]+)/.exec(rawOverride);
    if (match) {
      const parsed = Number(match[1].replace(/\./g, '').replace(/,/g, ''));
      if (Number.isFinite(parsed) && parsed > 0) {
        effectiveRatio = parsed;
        if (!hasRealScale) {
          mPerSvgUnit = (parsed * paperDrawWidthMm) / (1000 * cw);
        }
      }
    }
  }

  const targetBarSvgPx = 105;
  let bestBarMeters = 50;
  let bestBarScore = Infinity;
  for (const mVal of NICE_SCALE_BAR_METERS) {
    const px = mVal / Math.max(0.001, mPerSvgUnit);
    if (px >= 48 && px <= 180) {
      const score = Math.abs(px - targetBarSvgPx);
      if (score < bestBarScore) {
        bestBarScore = score;
        bestBarMeters = mVal;
      }
    }
  }
  if (!Number.isFinite(bestBarScore) || bestBarScore === Infinity) {
    const approxM = targetBarSvgPx * mPerSvgUnit;
    bestBarMeters = Math.max(5, Math.round(approxM / 10) * 10 || 50);
  }
  const barSvgPx = Math.max(48, Math.min(180, bestBarMeters / Math.max(0.001, mPerSvgUnit)));

  return {
    label,
    ratio: effectiveRatio,
    mPerSvgUnit,
    barMeters: bestBarMeters,
    barSvgPx,
    isAuto,
    isNts,
    hasRealScale,
  };
}

function orderNodesAlongCorridor(nodes: AsbuiltNode[], lines: AsbuiltLine[]): AsbuiltNode[] {
  if (nodes.length <= 2) return [...nodes];
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const adj = new Map<string, string[]>();
  nodes.forEach((n) => adj.set(n.id, []));
  let edgeCount = 0;

  for (const line of lines) {
    if (
      line.fromNodeId &&
      line.toNodeId &&
      line.fromNodeId !== line.toNodeId &&
      nodeMap.has(line.fromNodeId) &&
      nodeMap.has(line.toNodeId)
    ) {
      adj.get(line.fromNodeId)!.push(line.toNodeId);
      adj.get(line.toNodeId)!.push(line.fromNodeId);
      edgeCount++;
    }
  }

  if (edgeCount >= Math.max(1, Math.floor(nodes.length * 0.45))) {
    const visited = new Set<string>();
    const ordered: AsbuiltNode[] = [];
    const numericIdx = (n: AsbuiltNode) => {
      const num = parseInt(String(n.poleIndex || '').replace(/\D+/g, ''), 10);
      return Number.isFinite(num) ? num : Number.MAX_SAFE_INTEGER;
    };

    const pickStart = (candidates: AsbuiltNode[]): AsbuiltNode => {
      const endpoints = candidates.filter((n) => (adj.get(n.id)?.length || 0) === 1);
      const pool = endpoints.length > 0 ? endpoints : candidates;
      return [...pool].sort((a, b) => {
        const na = numericIdx(a);
        const nb = numericIdx(b);
        if (na !== nb) return na - nb;
        return a.x - b.x;
      })[0];
    };

    while (visited.size < nodes.length) {
      const remaining = nodes.filter((n) => !visited.has(n.id));
      let current: AsbuiltNode | undefined;
      if (ordered.length > 0) {
        const tail = ordered[ordered.length - 1];
        current = [...remaining].sort(
          (a, b) => Math.hypot(a.x - tail.x, a.y - tail.y) - Math.hypot(b.x - tail.x, b.y - tail.y)
        )[0];
        const connectedRemaining = remaining.filter((n) => (adj.get(n.id)?.length || 0) > 0);
        if (connectedRemaining.length > 0 && (adj.get(current.id)?.length || 0) === 0) {
          current = pickStart(connectedRemaining);
        }
      } else {
        current = pickStart(remaining);
      }

      while (current && !visited.has(current.id)) {
        visited.add(current.id);
        ordered.push(current);
        const curNode: AsbuiltNode = current;
        const nextNeighbors: AsbuiltNode[] = (adj.get(curNode.id) || [])
          .filter((nid) => !visited.has(nid))
          .map((nid) => nodeMap.get(nid))
          .filter((n): n is AsbuiltNode => Boolean(n))
          .sort(
            (a, b) =>
              Math.hypot(a.x - curNode.x, a.y - curNode.y) -
              Math.hypot(b.x - curNode.x, b.y - curNode.y)
          );
        current = nextNeighbors[0];
      }
    }
    return ordered;
  }

  return sortNodesByNearestNeighbor(nodes);
}

function getEffectiveCalloutPos(
  node: AsbuiltNode,
  defaultStyle: AsbuiltCalloutStyle
): { style: AsbuiltCalloutStyle; cx: number; cy: number } {
  const style: AsbuiltCalloutStyle = node.calloutStyle || defaultStyle || 'kotak';
  return {
    style,
    cx: node.x + (node.calloutDx ?? (style === 'balon' ? 0 : 28)),
    cy: node.y + (node.calloutDy ?? (style === 'balon' ? -34 : 0)),
  };
}

function spreadOverlappingBalloons(
  nodes: AsbuiltNode[],
  defaultStyle: AsbuiltCalloutStyle,
  defaultSide: 'top' | 'bottom',
  calloutScale: number,
  canvasW: number,
  canvasH: number
): AsbuiltNode[] {
  if (nodes.length === 0) return nodes;
  const s = Math.max(0.55, Math.min(1.2, calloutScale || 1));
  const stepS = Math.max(0.76, s);
  const padMargin = Math.round(22 * s + 6);
  const poleMinDist = 18 * s + 9;
  const balonMinDist = 36 * s;
  const kotakMinDist = 42 * s;

  const topFirst = defaultSide !== 'bottom';
  const rawOffsets: Array<[number, number]> = [
    ...(topFirst ? ([[0, -34], [0, 34]] as Array<[number, number]>) : ([[0, 34], [0, -34]] as Array<[number, number]>)),
    ...(topFirst
      ? ([
          [-22, -32],
          [22, -32],
          [-22, 32],
          [22, 32],
        ] as Array<[number, number]>)
      : ([
          [-22, 32],
          [22, 32],
          [-22, -32],
          [22, -32],
        ] as Array<[number, number]>)),
    ...(topFirst
      ? ([
          [0, -56],
          [0, 56],
          [-34, -50],
          [34, -50],
          [-34, 50],
          [34, 50],
        ] as Array<[number, number]>)
      : ([
          [0, 56],
          [0, -56],
          [-34, 50],
          [34, 50],
          [-34, -50],
          [34, -50],
        ] as Array<[number, number]>)),
    [-46, -16],
    [46, -16],
    [-46, 16],
    [46, 16],
    [0, -78],
    [0, 78],
    [-54, -46],
    [54, -46],
    [-54, 46],
    [54, 46],
    [-38, -72],
    [38, -72],
    [-38, 72],
    [38, 72],
    [-70, -28],
    [70, -28],
    [-70, 28],
    [70, 28],
    [-68, -62],
    [68, -62],
    [-68, 62],
    [68, 62],
    [0, -102],
    [0, 102],
    [-86, 0],
    [86, 0],
  ];
  const candidates = rawOffsets.map(([dx, dy]) => [Math.round(dx * stepS), Math.round(dy * stepS)] as const);

  const placed: Array<{ cx: number; cy: number; style: AsbuiltCalloutStyle }> = [];
  const order = sortNodesByNearestNeighbor(nodes);
  const resultMap = new Map<string, AsbuiltNode>();

  for (const node of order) {
    const isBuilding = node.kind === 'bangunan' || node.kind === 'power-house';
    const hasCallout = isBuilding
      ? Boolean(node.poleIndex || node.poleTotal || node.balloonBottomText)
      : Boolean(node.code || node.poleIndex || node.poleTotal);
    const effStyle: AsbuiltCalloutStyle = node.calloutStyle || defaultStyle || 'kotak';

    if (!hasCallout) {
      resultMap.set(node.id, node);
      continue;
    }

    let bestDx = candidates[0][0];
    let bestDy = candidates[0][1];
    let bestScore = -Infinity;

    for (let idx = 0; idx < candidates.length; idx++) {
      const [cdx, cdy] = candidates[idx];
      const cx = node.x + cdx;
      const cy = node.y + cdy;
      if (cx < padMargin || cx > canvasW - padMargin || cy < padMargin || cy > canvasH - padMargin) {
        continue;
      }

      let minPlacedClearance = Infinity;
      for (const p of placed) {
        const reqDist = effStyle === 'balon' && p.style === 'balon' ? balonMinDist : kotakMinDist;
        const gap = Math.hypot(cx - p.cx, cy - p.cy) - reqDist;
        if (gap < minPlacedClearance) minPlacedClearance = gap;
      }

      let minPoleClearance = Infinity;
      for (const other of nodes) {
        if (other.id === node.id) continue;
        const gap = Math.hypot(cx - other.x, cy - other.y) - poleMinDist;
        if (gap < minPoleClearance) minPoleClearance = gap;
      }

      const worstGap = Math.min(minPlacedClearance, minPoleClearance);
      if (worstGap >= 0) {
        bestDx = cdx;
        bestDy = cdy;
        bestScore = worstGap;
        break;
      }
      // Penalty prefers closer tier slightly if forced to overlap minimally
      const penalized = worstGap - idx * 0.25;
      if (penalized > bestScore) {
        bestScore = penalized;
        bestDx = cdx;
        bestDy = cdy;
      }
    }

    placed.push({ cx: node.x + bestDx, cy: node.y + bestDy, style: effStyle });
    resultMap.set(node.id, {
      ...node,
      calloutStyle: effStyle,
      poleTotal: effStyle === 'balon' && !node.poleTotal ? '12' : node.poleTotal,
      balloonColor: effStyle === 'balon' ? node.balloonColor || '#B91C1C' : node.balloonColor,
      calloutDx: bestDx,
      calloutDy: bestDy,
    });
  }

  return nodes.map((n) => resultMap.get(n.id) || n);
}

function stripPartSuffix(text: string): string {
  return text
    .replace(/\s*\(Bagian\s*\d+\/\d+\)\s*$/i, '')
    .replace(/\s*-\s*BAGIAN\s*\d+\s*$/i, '')
    .trim();
}

export const AsbuiltDrawingView: React.FC<AsbuiltDrawingViewProps> = ({
  drawings,
  spbjList,
  locationTags = [],
  currentUser,
  onUpsertDrawing,
  onDeleteDrawing,
  onUpsertLocationTag,
  onDeleteLocationTag,
}) => {
  const [workspaceMode, setWorkspaceMode] = useState<'canvas' | 'directory'>('canvas');
  const [selectedSheetId, setSelectedSheetId] = useState<string>(() => drawings[0]?.id || '');
  const activeSheet = useMemo(() => {
    return drawings.find((d) => d.id === selectedSheetId) || drawings[0] || null;
  }, [drawings, selectedSheetId]);

  const [toolMode, setToolMode] = useState<ToolMode>('select');
  const [activeWorkStatus, setActiveWorkStatus] = useState<AsbuiltWorkStatus>('baru');
  const [selectedEntity, setSelectedEntity] = useState<SelectedEntity>(null);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('nodes');
  const inspectorPanelRef = useRef<HTMLDivElement | null>(null);
  const [zoomPercent, setZoomPercent] = useState<number>(100);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [showCoordsOnCanvas, setShowCoordsOnCanvas] = useState<boolean>(false);
  const [pendingLineStart, setPendingLineStart] = useState<{
    x: number;
    y: number;
    nodeId?: string;
    label?: string;
  } | null>(null);
  const [pendingRoadPoints, setPendingRoadPoints] = useState<AsbuiltRoadPoint[]>([]);
  const [undoStack, setUndoStack] = useState<AsbuiltDrawingSheet[]>([]);
  const [confirmDeleteSheetId, setConfirmDeleteSheetId] = useState<string | null>(null);
  const [confirmClearCanvas, setConfirmClearCanvas] = useState<boolean>(false);
  const [showNewSheetModal, setShowNewSheetModal] = useState<boolean>(false);
  const [newSheetTitle, setNewSheetTitle] = useState<string>('');
  const [newSheetLocation, setNewSheetLocation] = useState<string>('');
  const [newSheetSpbjId, setNewSheetSpbjId] = useState<string>('');
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Google Maps <-> Canvas Connection State
  const canvasBoxRef = useRef<HTMLDivElement | null>(null);
  const [canvasBoxSize, setCanvasBoxSize] = useState<{ w: number; h: number }>({ w: 920, h: 700 });
  const mapBridgeRef = useRef<MapBridgeHandle | null>(null);
  const [cameraJumpToken, setCameraJumpToken] = useState<number>(0);
  const [isSpacePanning, setIsSpacePanning] = useState<boolean>(false);
  const [liveCamera, setLiveCamera] = useState<{
    centerLat: number;
    centerLng: number;
    zoom: number;
  } | null>(null);
  const liveCameraSheetIdRef = useRef<string>(activeSheet?.id || '');
  const saveCameraTimerRef = useRef<number | null>(null);
  const [showMapDrawer, setShowMapDrawer] = useState<boolean>(false);
  const [roadOnlyStyle, setRoadOnlyStyle] = useState<boolean>(false);
  const [mapSearchQuery, setMapSearchQuery] = useState<string>('');
  const [mapSearchResults, setMapSearchResults] = useState<MapSearchResult[]>([]);
  const [isSearchingMap, setIsSearchingMap] = useState<boolean>(false);
  const [mapCoordInput, setMapCoordInput] = useState<string>('');
  const [isComputingRoadRoute, setIsComputingRoadRoute] = useState<boolean>(false);
  const pendingAutoRoadSheetIdRef = useRef<string | null>(null);

  // Auto-Snapping & Flexible Gray Road Editing State
  const [autoSnapToRoad, setAutoSnapToRoad] = useState<boolean>(true);
  const [snapOffsetPx, setSnapOffsetPx] = useState<number>(0);
  const [snapPreviewPt, setSnapPreviewPt] = useState<{ x: number; y: number } | null>(null);
  const [draggingRoadDraft, setDraggingRoadDraft] = useState<{
    roadId: string;
    points: AsbuiltRoadPoint[];
  } | null>(null);
  const draggingRoadDraftRef = useRef<{
    roadId: string;
    points: AsbuiltRoadPoint[];
  } | null>(null);

  // KML / KMZ Import Modal State
  const kmlInputRef = useRef<HTMLInputElement | null>(null);
  const [kmlTargetSpbjId, setKmlTargetSpbjId] = useState<string>('');
  const [isParsingKml, setIsParsingKml] = useState<boolean>(false);
  const [kmlImportError, setKmlImportError] = useState<string | null>(null);
  const [kmlPreview, setKmlPreview] = useState<ParsedKmlPreview | null>(null);
  const [kmlImportTargetMode, setKmlImportTargetMode] = useState<'new-sheet' | 'append' | 'replace'>('new-sheet');
  const [kmlNewSheetTitle, setKmlNewSheetTitle] = useState<string>('');
  const [kmlCalloutStyle, setKmlCalloutStyle] = useState<AsbuiltCalloutStyle>('balon');
  const [kmlBalloonColor, setKmlBalloonColor] = useState<string>('#B91C1C');
  const [kmlNodeKind, setKmlNodeKind] = useState<AsbuiltNodeKind>('tiang-tm');
  const [kmlLineKind, setKmlLineKind] = useState<AsbuiltLineKind>('sutm');
  const [kmlWorkStatus, setKmlWorkStatus] = useState<AsbuiltWorkStatus>('baru');
  const [kmlDefaultHeight, setKmlDefaultHeight] = useState<string>('12');
  const [kmlAutoRoad, setKmlAutoRoad] = useState<boolean>(true);
  const [kmlAutoSpan, setKmlAutoSpan] = useState<boolean>(true);
  const [kmlSnapToRoad, setKmlSnapToRoad] = useState<boolean>(true);
  const [kmlSnapOffset, setKmlSnapOffset] = useState<number>(0);
  const [kmlPolesFromLines, setKmlPolesFromLines] = useState<boolean>(true);
  const [kmlConnectSeq, setKmlConnectSeq] = useState<boolean>(true);
  const [kmlShowMap, setKmlShowMap] = useState<boolean>(true);

  // Balloon vertical alignment & quick pole-stay preferences
  const [defaultBalloonSide, setDefaultBalloonSide] = useState<'top' | 'bottom'>('top');
  const [defaultPoleStay, setDefaultPoleStay] = useState<'none' | AsbuiltStayKind>('none');
  const [defaultPoleStayAngle, setDefaultPoleStayAngle] = useState<number>(-90);

  // Dragging state on SVG canvas
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef<{
    type: 'node' | 'annotation' | 'stay' | 'stay-tip' | 'callout' | 'road-vertex' | 'road-body';
    id: string;
    vertexIndex?: number;
    offsetX: number;
    offsetY: number;
    startX?: number;
    startY?: number;
    basePoints?: AsbuiltRoadPoint[];
    moved?: boolean;
    hasSnapshot: boolean;
  } | null>(null);

  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    entity: Exclude<SelectedEntity, null>;
    roadVertexIndex?: number;
  } | null>(null);
  const [confirmClearCategory, setConfirmClearCategory] = useState<
    'nodes' | 'lines' | 'roads' | 'stays-text' | null
  >(null);

  const flashNotice = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => {
      setStatusMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  // Measure rendered SVG / Map box pixel dimensions cleanly via ResizeObserver
  useEffect(() => {
    const el = canvasBoxRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 40 && rect.height > 40) {
        setCanvasBoxSize({ w: rect.width, h: rect.height });
      }
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const obs = new ResizeObserver(measure);
      obs.observe(el);
      return () => obs.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [activeSheet?.id, zoomPercent]);

  // Sync liveCamera when switching sheets or updating persisted mapAnchor
  useEffect(() => {
    if (saveCameraTimerRef.current) {
      window.clearTimeout(saveCameraTimerRef.current);
      saveCameraTimerRef.current = null;
    }
    liveCameraSheetIdRef.current = activeSheet?.id || '';
    if (activeSheet?.mapAnchor?.enabled) {
      setLiveCamera({
        centerLat: activeSheet.mapAnchor.centerLat,
        centerLng: activeSheet.mapAnchor.centerLng,
        zoom: activeSheet.mapAnchor.zoom,
      });
      setCameraJumpToken((t) => t + 1);
    } else {
      setLiveCamera(null);
      setToolMode((prev) => (prev === 'pan-map' ? 'select' : prev));
    }
  }, [
    activeSheet?.id,
    activeSheet?.mapAnchor?.enabled,
    activeSheet?.mapAnchor?.centerLat,
    activeSheet?.mapAnchor?.centerLng,
    activeSheet?.mapAnchor?.zoom,
  ]);

  useEffect(() => {
    return () => {
      if (saveCameraTimerRef.current) {
        window.clearTimeout(saveCameraTimerRef.current);
      }
    };
  }, []);

  const effectiveAnchor = useMemo(() => {
    if (!activeSheet?.mapAnchor?.enabled) return null;
    if (liveCamera && liveCameraSheetIdRef.current === activeSheet.id) {
      return {
        ...activeSheet.mapAnchor,
        centerLat: liveCamera.centerLat,
        centerLng: liveCamera.centerLng,
        zoom: liveCamera.zoom,
      };
    }
    return activeSheet.mapAnchor;
  }, [activeSheet?.id, activeSheet?.mapAnchor, liveCamera]);

  // Live re-projected sheet for smooth 60fps map panning & zooming without Firestore churn
  const displaySheet = useMemo(() => {
    if (!activeSheet) return null;
    if (!effectiveAnchor || !effectiveAnchor.showMap) return activeSheet;
    return reprojectSheetFromAnchor(activeSheet, effectiveAnchor, canvasBoxSize.w, canvasBoxSize.h);
  }, [activeSheet, effectiveAnchor, canvasBoxSize.w, canvasBoxSize.h]);

  const commitSheet = (updated: AsbuiltDrawingSheet, pushUndo = true) => {
    if (pushUndo && activeSheet) {
      setUndoStack((prev) => [...prev.slice(-24), activeSheet]);
    }
    const stamped: AsbuiltDrawingSheet = {
      ...updated,
      updatedAt: new Date().toISOString().split('T')[0],
    };
    onUpsertDrawing(stamped);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    onUpsertDrawing(previous);
    flashNotice('Perubahan terakhir dibatalkan (Undo)');
  };

  // Map <-> Canvas Connection Actions
  const handleCameraChange = useCallback(
    (center: LatLngPoint, zoom: number) => {
      if (!activeSheet?.id) return;
      liveCameraSheetIdRef.current = activeSheet.id;
      setLiveCamera({ centerLat: center.lat, centerLng: center.lng, zoom });
    },
    [activeSheet?.id]
  );

  const persistCameraToSheet = useCallback(
    (cam: { centerLat: number; centerLng: number; zoom: number }, sheetIdSnapshot: string) => {
      if (!activeSheet?.mapAnchor?.enabled) return;
      if (activeSheet.id !== sheetIdSnapshot || liveCameraSheetIdRef.current !== sheetIdSnapshot) {
        return;
      }
      const prev = activeSheet.mapAnchor;
      const moved =
        Math.abs(prev.centerLat - cam.centerLat) > 1e-6 ||
        Math.abs(prev.centerLng - cam.centerLng) > 1e-6 ||
        Math.abs(prev.zoom - cam.zoom) > 1e-3;
      if (!moved) return;

      const nextAnchor: AsbuiltMapGeoAnchor = {
        ...prev,
        centerLat: cam.centerLat,
        centerLng: cam.centerLng,
        zoom: Number(cam.zoom.toFixed(2)),
      };
      const projected = reprojectSheetFromAnchor(
        { ...activeSheet, mapAnchor: nextAnchor },
        nextAnchor,
        canvasBoxSize.w,
        canvasBoxSize.h
      );
      commitSheet(projected, false);
    },
    [activeSheet, canvasBoxSize.w, canvasBoxSize.h]
  );

  const handleCameraIdle = useCallback(() => {
    if (!liveCamera || !activeSheet?.mapAnchor?.enabled) return;
    if (liveCameraSheetIdRef.current !== activeSheet.id) return;
    if (saveCameraTimerRef.current) {
      window.clearTimeout(saveCameraTimerRef.current);
    }
    const camSnapshot = { ...liveCamera };
    const sheetIdSnapshot = activeSheet.id;
    saveCameraTimerRef.current = window.setTimeout(() => {
      persistCameraToSheet(camSnapshot, sheetIdSnapshot);
    }, 900);
  }, [liveCamera, activeSheet?.id, activeSheet?.mapAnchor?.enabled, persistCameraToSheet]);

  const computeLineSpanMeters = useCallback(
    (
      p1: { x: number; y: number },
      p2: { x: number; y: number },
      fromNode?: AsbuiltNode,
      toNode?: AsbuiltNode,
      anchor?: { centerLat: number; centerLng: number; zoom: number } | null,
      cw = 1000,
      ch = 760
    ): number | undefined => {
      if (
        fromNode?.lat !== undefined &&
        fromNode?.lng !== undefined &&
        toNode?.lat !== undefined &&
        toNode?.lng !== undefined
      ) {
        return Math.max(
          1,
          Math.round(
            calcDistanceMeters(
              { lat: fromNode.lat, lng: fromNode.lng },
              { lat: toNode.lat, lng: toNode.lng }
            )
          )
        );
      }
      if (anchor) {
        const g1 =
          fromNode?.lat !== undefined && fromNode?.lng !== undefined
            ? { lat: fromNode.lat, lng: fromNode.lng }
            : svgToLatLng(p1.x, p1.y, anchor, canvasBoxSize.w, canvasBoxSize.h, cw, ch);
        const g2 =
          toNode?.lat !== undefined && toNode?.lng !== undefined
            ? { lat: toNode.lat, lng: toNode.lng }
            : svgToLatLng(p2.x, p2.y, anchor, canvasBoxSize.w, canvasBoxSize.h, cw, ch);
        return Math.max(1, Math.round(calcDistanceMeters(g1, g2)));
      }
      return undefined;
    },
    [canvasBoxSize.w, canvasBoxSize.h]
  );

  const handleConnectMap = () => {
    if (!activeSheet) return;
    if (saveCameraTimerRef.current) {
      window.clearTimeout(saveCameraTimerRef.current);
      saveCameraTimerRef.current = null;
    }
    const init = inferInitialCoords(activeSheet, locationTags);
    const nextAnchor: AsbuiltMapGeoAnchor = activeSheet.mapAnchor?.enabled
      ? { ...activeSheet.mapAnchor, showMap: true }
      : {
          enabled: true,
          showMap: true,
          centerLat: init.lat,
          centerLng: init.lng,
          zoom: init.zoom,
          mapTypeId: 'satellite',
          mapOpacity: 0.85,
        };
    liveCameraSheetIdRef.current = activeSheet.id;
    setLiveCamera({
      centerLat: nextAnchor.centerLat,
      centerLng: nextAnchor.centerLng,
      zoom: nextAnchor.zoom,
    });
    setCameraJumpToken((t) => t + 1);
    const projected = reprojectSheetFromAnchor(
      { ...activeSheet, mapAnchor: nextAnchor },
      nextAnchor,
      canvasBoxSize.w,
      canvasBoxSize.h
    );
    commitSheet(projected);
    setShowMapDrawer(true);
    setToolMode('select');
    if ((activeSheet.roads || []).length === 0 && activeSheet.nodes.length >= 2) {
      pendingAutoRoadSheetIdRef.current = activeSheet.id;
    }
    flashNotice(
      'Kanvas terhubung ke Google Maps. Gunakan tombol Paskan Peta atau Space+Seret untuk menggeser peta dengan mudah.'
    );
  };

  const handleToggleShowMap = (show: boolean) => {
    if (!activeSheet) return;
    if (!activeSheet.mapAnchor?.enabled) {
      if (show) handleConnectMap();
      return;
    }
    if (saveCameraTimerRef.current) {
      window.clearTimeout(saveCameraTimerRef.current);
      saveCameraTimerRef.current = null;
    }
    const anchorToSave: AsbuiltMapGeoAnchor = {
      ...activeSheet.mapAnchor,
      centerLat: liveCamera?.centerLat ?? activeSheet.mapAnchor.centerLat,
      centerLng: liveCamera?.centerLng ?? activeSheet.mapAnchor.centerLng,
      zoom: Number((liveCamera?.zoom ?? activeSheet.mapAnchor.zoom).toFixed(2)),
      showMap: show,
    };
    const projected = reprojectSheetFromAnchor(
      { ...activeSheet, mapAnchor: anchorToSave },
      anchorToSave,
      canvasBoxSize.w,
      canvasBoxSize.h
    );
    commitSheet(projected, false);
    if (!show) {
      setShowGrid(false);
      setToolMode((prev) => (prev === 'pan-map' ? 'select' : prev));
      flashNotice('Peta dihilangkan — tersisa bentangan garis jalan & jaringan As-Built');
    } else {
      setCameraJumpToken((t) => t + 1);
      flashNotice('Peta Google Maps ditampilkan kembali di bawah kanvas');
    }
  };

  const handleUpdateMapProps = (patch: Partial<AsbuiltMapGeoAnchor>) => {
    if (!activeSheet?.mapAnchor?.enabled) return;
    if (saveCameraTimerRef.current) {
      window.clearTimeout(saveCameraTimerRef.current);
      saveCameraTimerRef.current = null;
    }
    const nextAnchor: AsbuiltMapGeoAnchor = {
      ...activeSheet.mapAnchor,
      centerLat: liveCamera?.centerLat ?? activeSheet.mapAnchor.centerLat,
      centerLng: liveCamera?.centerLng ?? activeSheet.mapAnchor.centerLng,
      zoom: Number((liveCamera?.zoom ?? activeSheet.mapAnchor.zoom).toFixed(2)),
      ...patch,
    };
    const cameraMoved =
      patch.centerLat !== undefined || patch.centerLng !== undefined || patch.zoom !== undefined;
    const projected = cameraMoved
      ? reprojectSheetFromAnchor(
          { ...activeSheet, mapAnchor: nextAnchor },
          nextAnchor,
          canvasBoxSize.w,
          canvasBoxSize.h
        )
      : { ...activeSheet, mapAnchor: nextAnchor };
    if (cameraMoved) {
      liveCameraSheetIdRef.current = activeSheet.id;
      setLiveCamera({
        centerLat: nextAnchor.centerLat,
        centerLng: nextAnchor.centerLng,
        zoom: nextAnchor.zoom,
      });
      setCameraJumpToken((t) => t + 1);
    }
    commitSheet(projected, false);
  };

  const handleFitMapToContent = useCallback(
    (silent = false) => {
      if (!activeSheet) return;
      if (saveCameraTimerRef.current) {
        window.clearTimeout(saveCameraTimerRef.current);
        saveCameraTimerRef.current = null;
      }

      const nodeCoords = activeSheet.nodes
        .filter((n) => isValidAsbuiltGeo(n.lat, n.lng))
        .map((n) => ({ lat: n.lat!, lng: n.lng! }));
      const roadCoords = (activeSheet.roads || []).flatMap((r) =>
        r.points
          .filter((p) => isValidAsbuiltGeo(p.lat, p.lng))
          .map((p) => ({ lat: p.lat!, lng: p.lng! }))
      );

      let framingPts = nodeCoords.length > 0 ? nodeCoords : roadCoords;
      // Include road points only when they belong near the pole cluster
      if (nodeCoords.length >= 2 && roadCoords.length > 0) {
        const sortedLat = [...nodeCoords].map((c) => c.lat).sort((a, b) => a - b);
        const sortedLng = [...nodeCoords].map((c) => c.lng).sort((a, b) => a - b);
        const med = {
          lat: sortedLat[Math.floor(sortedLat.length / 2)],
          lng: sortedLng[Math.floor(sortedLng.length / 2)],
        };
        const maxPoleDist = Math.max(
          800,
          ...nodeCoords.map((c) => calcDistanceMeters(med, c))
        );
        const nearRoads = roadCoords.filter(
          (rc) => calcDistanceMeters(med, rc) <= maxPoleDist * 2.2
        );
        if (nearRoads.length > 0) {
          framingPts = [...nodeCoords, ...nearRoads];
        }
      }

      // Apply spatial outlier guard if stray point exists > 15km from median cluster
      if (framingPts.length >= 4) {
        const sortedLat = [...framingPts].map((c) => c.lat).sort((a, b) => a - b);
        const sortedLng = [...framingPts].map((c) => c.lng).sort((a, b) => a - b);
        const med = {
          lat: sortedLat[Math.floor(sortedLat.length / 2)],
          lng: sortedLng[Math.floor(sortedLng.length / 2)],
        };
        const dists = framingPts.map((c) => calcDistanceMeters(med, c));
        const sortedDists = [...dists].sort((a, b) => a - b);
        const q75 = sortedDists[Math.floor(sortedDists.length * 0.75)];
        const radius = Math.max(15000, q75 * 6);
        const clustered = framingPts.filter((_, i) => dists[i] <= radius);
        if (clustered.length >= Math.max(2, Math.ceil(framingPts.length * 0.6))) {
          framingPts = clustered;
        }
      }

      let targetLat: number;
      let targetLng: number;
      let targetZoom: number;

      if (framingPts.length >= 2) {
        const minLat = Math.min(...framingPts.map((p) => p.lat));
        const maxLat = Math.max(...framingPts.map((p) => p.lat));
        const minLng = Math.min(...framingPts.map((p) => p.lng));
        const maxLng = Math.max(...framingPts.map((p) => p.lng));
        targetLat = (minLat + maxLat) / 2;
        targetLng = (minLng + maxLng) / 2;
        const nw0 = latLngToWorldPixel(maxLat, minLng, 0);
        const se0 = latLngToWorldPixel(minLat, maxLng, 0);
        const spanX0 = Math.max(1e-7, Math.abs(se0.x - nw0.x));
        const spanY0 = Math.max(1e-7, Math.abs(se0.y - nw0.y));
        const zoomX = Math.log2((Math.max(240, canvasBoxSize.w) * 0.74) / spanX0);
        const zoomY = Math.log2((Math.max(180, canvasBoxSize.h) * 0.72) / spanY0);
        const rawFit = Math.min(zoomX, zoomY);
        targetZoom = Number.isFinite(rawFit)
          ? Math.max(5, Math.min(19.5, Number((Math.floor(rawFit * 4) / 4).toFixed(2))))
          : 17;
      } else if (framingPts.length === 1) {
        targetLat = framingPts[0].lat;
        targetLng = framingPts[0].lng;
        targetZoom = 18;
      } else {
        const init = inferInitialCoords(activeSheet, locationTags);
        targetLat = init.lat;
        targetLng = init.lng;
        targetZoom = init.zoom;
      }

      const nextAnchor: AsbuiltMapGeoAnchor = {
        enabled: true,
        showMap: true,
        centerLat: targetLat,
        centerLng: targetLng,
        zoom: targetZoom,
        mapTypeId: activeSheet.mapAnchor?.mapTypeId || 'satellite',
        mapOpacity: activeSheet.mapAnchor?.mapOpacity ?? 0.85,
      };
      liveCameraSheetIdRef.current = activeSheet.id;
      setLiveCamera({
        centerLat: nextAnchor.centerLat,
        centerLng: nextAnchor.centerLng,
        zoom: nextAnchor.zoom,
      });
      setCameraJumpToken((t) => t + 1);
      const projected = reprojectSheetFromAnchor(
        { ...activeSheet, mapAnchor: nextAnchor },
        nextAnchor,
        canvasBoxSize.w,
        canvasBoxSize.h
      );
      commitSheet(projected, false);
      if (!silent) {
        flashNotice(
          `Peta dipaskan ke jalur (${targetLat.toFixed(5)}, ${targetLng.toFixed(5)} · Zoom ${targetZoom.toFixed(1)}).`
        );
      }
    },
    [activeSheet, canvasBoxSize.w, canvasBoxSize.h, locationTags]
  );

  const handleZoomMapStep = useCallback(
    (delta: number) => {
      if (!activeSheet?.mapAnchor?.enabled) return;
      const curZ = liveCamera?.zoom ?? activeSheet.mapAnchor.zoom;
      const nextZoom = Math.max(5, Math.min(20, Number((curZ + delta).toFixed(2))));
      handleUpdateMapProps({ zoom: nextZoom, showMap: true });
    },
    [activeSheet, liveCamera?.zoom]
  );

  const handleAnchorCanvasToMap = () => {
    if (!activeSheet || !effectiveAnchor) return;
    const cw = activeSheet.canvasWidth || 1000;
    const ch = activeSheet.canvasHeight || 760;

    const nextNodes = activeSheet.nodes.map((node) => {
      const geo = svgToLatLng(node.x, node.y, effectiveAnchor, canvasBoxSize.w, canvasBoxSize.h, cw, ch);
      return {
        ...node,
        lat: Number(geo.lat.toFixed(6)),
        lng: Number(geo.lng.toFixed(6)),
      };
    });
    const nodeMap = new Map(nextNodes.map((n) => [n.id, n]));

    const nextLines = activeSheet.lines.map((line) => {
      const fn = line.fromNodeId ? nodeMap.get(line.fromNodeId) : undefined;
      const tn = line.toNodeId ? nodeMap.get(line.toNodeId) : undefined;
      const autoM = computeLineSpanMeters(
        { x: fn ? fn.x : line.x1, y: fn ? fn.y : line.y1 },
        { x: tn ? tn.x : line.x2, y: tn ? tn.y : line.y2 },
        fn,
        tn,
        effectiveAnchor,
        cw,
        ch
      );
      return {
        ...line,
        lengthMeters: autoM ?? line.lengthMeters,
      };
    });

    const nextRoads = (activeSheet.roads || []).map((road) => ({
      ...road,
      points: road.points.map((pt) => {
        const geo = svgToLatLng(pt.x, pt.y, effectiveAnchor, canvasBoxSize.w, canvasBoxSize.h, cw, ch);
        return {
          ...pt,
          lat: Number(geo.lat.toFixed(6)),
          lng: Number(geo.lng.toFixed(6)),
        };
      }),
    }));

    commitSheet({
      ...activeSheet,
      mapAnchor: {
        ...effectiveAnchor,
        zoom: Number(effectiveAnchor.zoom.toFixed(2)),
      },
      nodes: nextNodes,
      lines: nextLines,
      roads: nextRoads,
    });
    flashNotice('Seluruh tiang, jarak bentangan & garis jalan ditancapkan ke koordinat peta saat ini.');
  };

  const handleComputeRoadFromPolesRoute = useCallback(
    async (targetRoadId?: string, silent = false) => {
      if (!activeSheet || !effectiveAnchor) return;
      const cw = activeSheet.canvasWidth || 1000;
      const ch = activeSheet.canvasHeight || 760;
      const currentView = displaySheet || activeSheet;

      let waypoints: LatLngPoint[] = [];
      let targetRoad: AsbuiltRoadPath | undefined;

      if (targetRoadId) {
        targetRoad = (currentView.roads || []).find((r) => r.id === targetRoadId);
        if (!targetRoad || targetRoad.points.length < 2) {
          if (!silent) flashNotice('Garis jalan terpilih butuh minimal 2 titik untuk mengikuti jalan peta.');
          return;
        }
        waypoints = targetRoad.points.map((pt) =>
          pt.lat !== undefined && pt.lng !== undefined
            ? { lat: pt.lat, lng: pt.lng }
            : svgToLatLng(pt.x, pt.y, effectiveAnchor, canvasBoxSize.w, canvasBoxSize.h, cw, ch)
        );
      } else {
        if (currentView.nodes.length < 2) {
          if (!silent) flashNotice('Minimal butuh 2 tiang di kanvas untuk menarik garis abu-abu mengikuti jalan peta.');
          return;
        }
        const orderedNodes = sortNodesByNearestNeighbor(currentView.nodes);
        waypoints = orderedNodes.map((n) =>
          n.lat !== undefined && n.lng !== undefined
            ? { lat: n.lat, lng: n.lng }
            : svgToLatLng(n.x, n.y, effectiveAnchor, canvasBoxSize.w, canvasBoxSize.h, cw, ch)
        );
      }

      if (!mapBridgeRef.current) {
        if (!silent) flashNotice('Peta masih dimuat. Tunggu sebentar lalu coba lagi.');
        return;
      }

      setIsComputingRoadRoute(true);
      try {
        let routeCoords: LatLngPoint[];
        let usedFallback = false;
        try {
          routeCoords = await mapBridgeRef.current.computeRoadPathAlongCoords(waypoints);
        } catch {
          // Off-road / remote islands without driving roads: gracefully build smooth flexible gray path along poles
          routeCoords = waypoints;
          usedFallback = true;
        }

        const projectedAll = routeCoords.map((pt) => {
          const svgPt = latLngToSvg(
            pt.lat,
            pt.lng,
            effectiveAnchor,
            canvasBoxSize.w,
            canvasBoxSize.h,
            cw,
            ch
          );
          return {
            x: svgPt.x,
            y: svgPt.y,
            lat: Number(pt.lat.toFixed(6)),
            lng: Number(pt.lng.toFixed(6)),
          };
        });

        // Downsample evenly for crisp flexible vector editing & Firestore compactness
        const compactPts: AsbuiltRoadPoint[] = [];
        for (let i = 0; i < projectedAll.length; i++) {
          const prev = compactPts[compactPts.length - 1];
          const cur = projectedAll[i];
          if (
            i === 0 ||
            i === projectedAll.length - 1 ||
            !prev ||
            Math.hypot(cur.x - prev.x, cur.y - prev.y) >= 8
          ) {
            compactPts.push(cur);
          }
        }

        const existingRoads = activeSheet.roads || [];
        if (targetRoadId && targetRoad) {
          commitSheet({
            ...activeSheet,
            roads: existingRoads.map((r) =>
              r.id === targetRoadId
                ? {
                    ...r,
                    points: compactPts.slice(0, 140),
                    smoothCurve: true,
                    color: r.color || '#CBD5E1',
                    borderColor: r.borderColor || '#64748B',
                  }
                : r
            ),
          });
          setSelectedEntity({ type: 'road', id: targetRoadId });
          if (!silent) {
            flashNotice(
              usedFallback
                ? 'Rute jalan mobil tidak ditemukan — garis abu-abu diselaraskan halus antar titik.'
                : `Garis abu-abu berhasil diselaraskan ke jalur jalan Google Maps (${compactPts.length} titik).`
            );
          }
        } else {
          const newRoad: AsbuiltRoadPath = {
            id: `RD-MAP-${Date.now().toString().slice(-5)}`,
            name: `Jalan Peta ${existingRoads.length + 1}`,
            points: compactPts.slice(0, 140),
            width: 24,
            showCenterline: false,
            color: '#CBD5E1',
            borderColor: '#94A3B8',
            smoothCurve: true,
            opacity: 0.9,
          };
          commitSheet({
            ...activeSheet,
            roads: [...existingRoads, newRoad],
          });
          setSelectedEntity({ type: 'road', id: newRoad.id });
          if (!silent) {
            flashNotice(
              usedFallback
                ? 'Garis abu-abu fleksibel dibuat mengikuti jalur tiang (area non-jalan raya).'
                : `Garis abu-abu fleksibel mengikuti jalan Google Maps berhasil dibuat (${newRoad.points.length} titik).`
            );
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal mengambil jalur jalan dari peta.';
        if (!silent) flashNotice(msg);
      } finally {
        setIsComputingRoadRoute(false);
      }
    },
    [activeSheet, displaySheet, effectiveAnchor, canvasBoxSize.w, canvasBoxSize.h]
  );

  // Trigger automatic flexible gray road extraction once Google Maps bridge finishes mounting
  useEffect(() => {
    if (!activeSheet || pendingAutoRoadSheetIdRef.current !== activeSheet.id) return;
    if (!effectiveAnchor?.enabled || !effectiveAnchor?.showMap) return;
    const timer = window.setTimeout(() => {
      if (
        pendingAutoRoadSheetIdRef.current === activeSheet.id &&
        mapBridgeRef.current &&
        (activeSheet.roads || []).length === 0 &&
        activeSheet.nodes.length >= 2
      ) {
        pendingAutoRoadSheetIdRef.current = null;
        void handleComputeRoadFromPolesRoute(undefined, false);
      }
    }, 850);
    return () => window.clearTimeout(timer);
  }, [activeSheet, effectiveAnchor, handleComputeRoadFromPolesRoute]);

  const handleSnapAllPolesToRoads = () => {
    if (!activeSheet) return;
    const currentView = displaySheet || activeSheet;
    const activeRoads = currentView.roads || [];
    if (activeRoads.length === 0) {
      flashNotice('Belum ada garis jalan di kanvas. Impor KML, gambar jalan, atau ambil dari peta terlebih dahulu.');
      return;
    }
    if (currentView.nodes.length === 0) {
      flashNotice('Belum ada tiang di kanvas untuk diselaraskan.');
      return;
    }

    const cw = activeSheet.canvasWidth || 1000;
    const ch = activeSheet.canvasHeight || 760;
    let snappedCount = 0;

    const nextNodes = currentView.nodes.map((node) => {
      const snapped = snapSvgPointToRoads({ x: node.x, y: node.y }, activeRoads, Infinity, snapOffsetPx);
      if (!snapped) return node;
      snappedCount++;
      const clampedX = Math.max(20, Math.min(cw - 20, snapped.x));
      const clampedY = Math.max(20, Math.min(ch - 20, snapped.y));
      let nextLat = node.lat;
      let nextLng = node.lng;
      if (snapped.lat !== undefined && snapped.lng !== undefined) {
        nextLat = snapped.lat;
        nextLng = snapped.lng;
      } else if (effectiveAnchor?.enabled) {
        const g = svgToLatLng(clampedX, clampedY, effectiveAnchor, canvasBoxSize.w, canvasBoxSize.h, cw, ch);
        nextLat = Number(g.lat.toFixed(6));
        nextLng = Number(g.lng.toFixed(6));
      }
      return {
        ...node,
        x: clampedX,
        y: clampedY,
        ...(nextLat !== undefined && nextLng !== undefined ? { lat: nextLat, lng: nextLng } : {}),
      };
    });

    const nodeMap = new Map(nextNodes.map((n) => [n.id, n]));
    const nextLines = currentView.lines.map((line) => {
      const fn = line.fromNodeId ? nodeMap.get(line.fromNodeId) : undefined;
      const tn = line.toNodeId ? nodeMap.get(line.toNodeId) : undefined;
      const x1 = fn ? fn.x : line.x1;
      const y1 = fn ? fn.y : line.y1;
      const x2 = tn ? tn.x : line.x2;
      const y2 = tn ? tn.y : line.y2;
      const autoM = computeLineSpanMeters({ x: x1, y: y1 }, { x: x2, y: y2 }, fn, tn, effectiveAnchor, cw, ch);
      return {
        ...line,
        x1,
        y1,
        x2,
        y2,
        lengthMeters: autoM ?? line.lengthMeters,
      };
    });

    const nextStays = currentView.stays.map((stay) => {
      const attached = stay.nodeId ? nodeMap.get(stay.nodeId) : undefined;
      return attached ? { ...stay, x: attached.x, y: attached.y } : stay;
    });

    commitSheet({
      ...activeSheet,
      nodes: nextNodes,
      lines: nextLines,
      stays: nextStays,
    });
    const totalM = nextLines.reduce((acc, l) => acc + (l.lengthMeters || 0), 0);
    flashNotice(
      `Penyelarasan selesai: ${snappedCount} tiang diselaraskan ke garis jalan${
        totalM > 0 ? ` · Total bentangan ${totalM} m` : ''
      }.`
    );
  };

  const handleRecalculateAllLineSpans = () => {
    if (!activeSheet) return;
    if (activeSheet.lines.length === 0) {
      flashNotice('Belum ada jalur kabel untuk dihitung jaraknya.');
      return;
    }
    const cw = activeSheet.canvasWidth || 1000;
    const ch = activeSheet.canvasHeight || 760;
    const currentView = displaySheet || activeSheet;
    const nodeMap = new Map(currentView.nodes.map((n) => [n.id, n]));

    let updatedCount = 0;
    const nextLines = currentView.lines.map((line) => {
      const fn = line.fromNodeId ? nodeMap.get(line.fromNodeId) : undefined;
      const tn = line.toNodeId ? nodeMap.get(line.toNodeId) : undefined;
      const meters = computeLineSpanMeters(
        { x: fn ? fn.x : line.x1, y: fn ? fn.y : line.y1 },
        { x: tn ? tn.x : line.x2, y: tn ? tn.y : line.y2 },
        fn,
        tn,
        effectiveAnchor,
        cw,
        ch
      );
      if (meters !== undefined) {
        updatedCount++;
        return { ...line, lengthMeters: meters };
      }
      return line;
    });

    if (updatedCount === 0) {
      flashNotice('Hubungkan kanvas ke peta atau impor koordinat KML agar jarak meter otomatis dapat dihitung.');
      return;
    }

    commitSheet({
      ...activeSheet,
      lines: nextLines,
    });
    const totalM = nextLines.reduce((acc, l) => acc + (l.lengthMeters || 0), 0);
    flashNotice(`Jarak ${updatedCount} bentangan tiang dihitung otomatis (Total ${totalM} m).`);
  };

  const handleMapSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = mapSearchQuery.trim();
    if (!q) return;
    // Also support direct lat,lng input like "-7.9815, 131.3046"
    const coordMatch = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(q);
    if (coordMatch) {
      const lat = Number(coordMatch[1]);
      const lng = Number(coordMatch[2]);
      if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        handleUpdateMapProps({ centerLat: lat, centerLng: lng, showMap: true });
        setMapSearchResults([]);
        flashNotice(`Peta melompat ke koordinat ${lat.toFixed(5)}, ${lng.toFixed(5)}`);
        return;
      }
    }

    if (!mapBridgeRef.current) {
      flashNotice('Layanan pencarian lokasi masih dimuat.');
      return;
    }
    setIsSearchingMap(true);
    try {
      const results = await mapBridgeRef.current.searchPlace(q);
      setMapSearchResults(results);
      if (results.length === 1) {
        handleUpdateMapProps({
          centerLat: results[0].lat,
          centerLng: results[0].lng,
          zoom: Math.max(activeSheet?.mapAnchor?.zoom || 16, 17),
          showMap: true,
        });
        setMapSearchResults([]);
        flashNotice(`Peta diarahkan ke ${results[0].name}`);
      } else if (results.length === 0) {
        flashNotice('Lokasi tidak ditemukan. Coba tambah nama kabupaten/kecamatan.');
      }
    } catch (err) {
      flashNotice(err instanceof Error ? err.message : 'Gagal mencari lokasi.');
    } finally {
      setIsSearchingMap(false);
    }
  };

  const handleJumpCoordInput = () => {
    const match = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(mapCoordInput);
    if (!match) {
      flashNotice('Format koordinat harus: lat, lng (contoh: -7.9815, 131.3046)');
      return;
    }
    const lat = Number(match[1]);
    const lng = Number(match[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      flashNotice('Nilai latitude/longitude di luar batas valid.');
      return;
    }
    handleUpdateMapProps({ centerLat: lat, centerLng: lng, showMap: true });
    flashNotice(`Peta diarahkan ke ${lat.toFixed(5)}, ${lng.toFixed(5)}`);
  };

  const handleUseMyGps = () => {
    if (!navigator.geolocation) {
      flashNotice('Perangkat tidak mendukung GPS browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        handleUpdateMapProps({
          centerLat: pos.coords.latitude,
          centerLng: pos.coords.longitude,
          zoom: 18,
          showMap: true,
        });
        flashNotice('Peta diarahkan ke posisi GPS Anda.');
      },
      () => {
        flashNotice('Izin GPS ditolak atau sinyal belum tersedia.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleDisconnectMap = () => {
    if (!activeSheet) return;
    commitSheet({
      ...activeSheet,
      mapAnchor: undefined,
    });
    setLiveCamera(null);
    setToolMode('select');
    flashNotice('Koneksi peta dilepas dari sheet ini.');
  };

  // Convert pointer event to SVG coordinates (0..canvasWidth, 0..canvasHeight)
  const getSvgCoords = (e: React.PointerEvent<SVGSVGElement>): { x: number; y: number } => {
    const svg = svgRef.current;
    if (!svg || !activeSheet) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * activeSheet.canvasWidth;
    const y = ((e.clientY - rect.top) / rect.height) * activeSheet.canvasHeight;
    return {
      x: Math.round(Math.max(20, Math.min(activeSheet.canvasWidth - 20, x))),
      y: Math.round(Math.max(20, Math.min(activeSheet.canvasHeight - 20, y))),
    };
  };

  // Find closest node within radius (uses live visual view coordinates when map is active)
  const findClosestNode = (x: number, y: number, maxDist = 24): AsbuiltNode | undefined => {
    const sheetSource = displaySheet || activeSheet;
    if (!sheetSource) return undefined;
    let best: AsbuiltNode | undefined;
    let bestDist = maxDist;
    for (const node of sheetSource.nodes) {
      const d = Math.hypot(node.x - x, node.y - y);
      if (d <= bestDist) {
        bestDist = d;
        best = node;
      }
    }
    return best;
  };

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!activeSheet) return;
    if (toolMode === 'select' || toolMode === 'pan-map') return;

    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    let x = Math.round(
      Math.max(24, Math.min(activeSheet.canvasWidth - 24, ((e.clientX - rect.left) / rect.width) * activeSheet.canvasWidth))
    );
    let y = Math.round(
      Math.max(24, Math.min(activeSheet.canvasHeight - 24, ((e.clientY - rect.top) / rect.height) * activeSheet.canvasHeight))
    );

    const currentView = displaySheet || activeSheet;
    const snapEligibleNodeTools: ToolMode[] = [
      'add-tiang-tm',
      'add-tiang-tr',
      'add-gardu-cantol',
      'add-gardu-portal',
      'add-cubicle-incoming',
      'add-cubicle-outgoing',
      'add-pmcb',
      'add-lbs',
      'add-fco',
      'add-arrester',
      'add-recloser',
      'add-ds',
    ];
    let snappedToRoad = false;
    if (
      autoSnapToRoad &&
      (currentView.roads || []).length > 0 &&
      snapEligibleNodeTools.includes(toolMode)
    ) {
      const snapRes = snapSvgPointToRoads({ x, y }, currentView.roads || [], 34, snapOffsetPx);
      if (snapRes) {
        x = Math.max(20, Math.min(activeSheet.canvasWidth - 20, snapRes.x));
        y = Math.max(20, Math.min(activeSheet.canvasHeight - 20, snapRes.y));
        snappedToRoad = true;
      }
    }

    const geoAtClick =
      effectiveAnchor && effectiveAnchor.enabled
        ? svgToLatLng(
            x,
            y,
            effectiveAnchor,
            canvasBoxSize.w,
            canvasBoxSize.h,
            activeSheet.canvasWidth,
            activeSheet.canvasHeight
          )
        : null;

    const addNodeKindMap: Partial<Record<ToolMode, AsbuiltNodeKind>> = {
      'add-tiang-tm': 'tiang-tm',
      'add-tiang-tr': 'tiang-tr',
      'add-gardu-cantol': 'gardu-cantol',
      'add-gardu-portal': 'gardu-portal',
      'add-bangunan': 'bangunan',
      'add-power-house': 'power-house',
      'add-cubicle-incoming': 'cubicle-incoming',
      'add-cubicle-outgoing': 'cubicle-outgoing',
      'add-pmcb': 'pmcb',
      'add-lbs': 'lbs',
      'add-fco': 'fco',
      'add-arrester': 'arrester',
      'add-recloser': 'recloser',
      'add-ds': 'ds',
    };
    const matchedNodeKind = addNodeKindMap[toolMode];

    if (matchedNodeKind) {
      const kind = matchedNodeKind;
      const isStructure = kind === 'bangunan' || kind === 'power-house';
      const nextIndex = String(activeSheet.nodes.length + 1);
      const defaultCode = NODE_DEFAULT_CODES[kind] || 'TM1';
      const defaultCallout = activeSheet.defaultCalloutStyle || 'kotak';
      const balloonOffsetY = defaultBalloonSide === 'bottom' ? 34 : -34;
      const newNode: AsbuiltNode = {
        id: `N-${Date.now().toString().slice(-5)}`,
        kind,
        workStatus: activeWorkStatus,
        x,
        y,
        ...(isStructure
          ? {
              width: kind === 'power-house' ? 62 : 56,
              height: kind === 'power-house' ? 40 : 36,
              rotationDeg: 0,
            }
          : { rotationDeg: 0 }),
        code: defaultCode,
        poleIndex: isStructure ? '' : nextIndex,
        poleTotal: isStructure ? '' : defaultCallout === 'balon' ? '12' : nextIndex,
        hasGrounding: false,
        groundingDir: 'bottom',
        calloutDx: defaultCallout === 'balon' ? 0 : 28,
        calloutDy: defaultCallout === 'balon' ? balloonOffsetY : -10,
        calloutStyle: defaultCallout,
        balloonColor: '#B91C1C',
        ...(geoAtClick
          ? {
              lat: Number(geoAtClick.lat.toFixed(6)),
              lng: Number(geoAtClick.lng.toFixed(6)),
            }
          : {}),
      };
      const isPoleKind = kind === 'tiang-tm' || kind === 'tiang-tr';
      const attachedStay: AsbuiltStay | null =
        isPoleKind && defaultPoleStay !== 'none'
          ? {
              id: `S-${Date.now().toString().slice(-5)}`,
              kind: defaultPoleStay,
              workStatus: activeWorkStatus,
              nodeId: newNode.id,
              x: newNode.x,
              y: newNode.y,
              angleDeg: defaultPoleStayAngle,
              length: defaultPoleStay === 'kontramast' ? 40 : 36,
            }
          : null;
      let nextLegend = mergeMissingLegendSymbol(activeSheet.legendItems, kind);
      if (attachedStay) {
        nextLegend = mergeMissingLegendSymbol(nextLegend, attachedStay.kind);
      }
      commitSheet({
        ...activeSheet,
        nodes: [...activeSheet.nodes, newNode],
        stays: attachedStay ? [...activeSheet.stays, attachedStay] : activeSheet.stays,
        legendItems: nextLegend,
      });
      setSelectedEntity({ type: 'node', id: newNode.id });
      setInspectorTab('selected');
      flashNotice(
        `${NODE_KIND_LABELS[kind]}${attachedStay ? ` + ${STAY_KIND_LABELS[attachedStay.kind]}` : ''} ditambahkan${
          snappedToRoad ? ' & diselaraskan ke garis jalan' : ''
        }${geoAtClick ? ' (terikat koordinat peta)' : ''}`
      );
      return;
    }

    if (toolMode === 'add-sutm' || toolMode === 'add-sutr') {
      const snappedNode = findClosestNode(x, y, 24);
      const pt = snappedNode
        ? { x: snappedNode.x, y: snappedNode.y, nodeId: snappedNode.id, label: snappedNode.code }
        : { x, y };

      if (!pendingLineStart) {
        setPendingLineStart(pt);
        flashNotice('Pilih tiang/titik tujuan berikutnya untuk menyambung kabel');
      } else {
        const lineKind: AsbuiltLineKind = toolMode === 'add-sutm' ? 'sutm' : 'sutr';
        const fn = pendingLineStart.nodeId
          ? currentView.nodes.find((n) => n.id === pendingLineStart.nodeId)
          : undefined;
        const tn = pt.nodeId ? currentView.nodes.find((n) => n.id === pt.nodeId) : undefined;
        const autoMeters = computeLineSpanMeters(
          pendingLineStart,
          pt,
          fn,
          tn,
          effectiveAnchor,
          activeSheet.canvasWidth,
          activeSheet.canvasHeight
        );
        const newLine: AsbuiltLine = {
          id: `L-${Date.now().toString().slice(-5)}`,
          kind: lineKind,
          workStatus: activeWorkStatus,
          fromNodeId: pendingLineStart.nodeId,
          toNodeId: pt.nodeId,
          x1: pendingLineStart.x,
          y1: pendingLineStart.y,
          x2: pt.x,
          y2: pt.y,
          label: '',
          ...(autoMeters ? { lengthMeters: autoMeters } : {}),
        };
        commitSheet({
          ...activeSheet,
          lines: [...activeSheet.lines, newLine],
        });
        setPendingLineStart(null);
        setSelectedEntity({ type: 'line', id: newLine.id });
        setInspectorTab('selected');
        flashNotice(
          `${lineKind === 'sutm' ? 'Kabel SUTM' : 'Kabel SUTR'} ditambahkan${
            autoMeters ? ` (${autoMeters} m)` : ''
          }`
        );
      }
      return;
    }

    if (toolMode === 'add-road') {
      const nextPt: AsbuiltRoadPoint = {
        x,
        y,
        ...(geoAtClick
          ? {
              lat: Number(geoAtClick.lat.toFixed(6)),
              lng: Number(geoAtClick.lng.toFixed(6)),
            }
          : {}),
      };
      setPendingRoadPoints((prev) => [...prev, nextPt]);
      flashNotice(`Titik jalan ke-${pendingRoadPoints.length + 1} ditambahkan. Klik titik lanjut atau tekan "Selesai Garis Jalan".`);
      return;
    }

    if (
      toolMode === 'add-topang-tarik' ||
      toolMode === 'add-topang-tekan' ||
      toolMode === 'add-kontramast'
    ) {
      const snappedNode = findClosestNode(x, y, 26);
      const stayKind: AsbuiltStayKind =
        toolMode === 'add-topang-tarik'
          ? 'topang-tarik'
          : toolMode === 'add-topang-tekan'
            ? 'topang-tekan'
            : 'kontramast';
      const newStay: AsbuiltStay = {
        id: `S-${Date.now().toString().slice(-5)}`,
        kind: stayKind,
        workStatus: activeWorkStatus,
        nodeId: snappedNode?.id,
        x: snappedNode ? snappedNode.x : x,
        y: snappedNode ? snappedNode.y : y,
        angleDeg: snappedNode ? defaultPoleStayAngle : 0,
        length: stayKind === 'kontramast' ? 40 : 36,
      };
      commitSheet({
        ...activeSheet,
        stays: [...activeSheet.stays, newStay],
        legendItems: mergeMissingLegendSymbol(activeSheet.legendItems, stayKind),
      });
      setSelectedEntity({ type: 'stay', id: newStay.id });
      setInspectorTab('selected');
      flashNotice(`${STAY_KIND_LABELS[stayKind]} ditambahkan`);
      return;
    }

    if (toolMode === 'add-annotation') {
      const newAnn: AsbuiltAnnotation = {
        id: `A-${Date.now().toString().slice(-5)}`,
        x,
        y,
        text: 'KETERANGAN BARU',
        fontSize: 15,
        color: '#0F172A',
        bold: true,
      };
      commitSheet({
        ...activeSheet,
        annotations: [...activeSheet.annotations, newAnn],
      });
      setSelectedEntity({ type: 'annotation', id: newAnn.id });
      setInspectorTab('selected');
      setToolMode('select');
      flashNotice('Teks keterangan ditambahkan');
    }
  };

  const handleFinishRoadPath = () => {
    if (!activeSheet) return;
    if (pendingRoadPoints.length < 2) {
      setPendingRoadPoints([]);
      setToolMode('select');
      flashNotice('Garis jalan membutuhkan minimal 2 titik.');
      return;
    }
    const existingRoads = activeSheet.roads || [];
    const newRoad: AsbuiltRoadPath = {
      id: `RD-${Date.now().toString().slice(-5)}`,
      name: `Jalan ${existingRoads.length + 1}`,
      points: pendingRoadPoints,
      width: 24,
      showCenterline: false,
      color: '#CBD5E1',
      borderColor: '#94A3B8',
      smoothCurve: true,
      opacity: 0.9,
    };
    commitSheet({
      ...activeSheet,
      roads: [...existingRoads, newRoad],
    });
    setPendingRoadPoints([]);
    setToolMode('select');
    setSelectedEntity({ type: 'road', id: newRoad.id });
    setInspectorTab('selected');
    flashNotice('Garis abu-abu jalan fleksibel ditambahkan');
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingRef.current || !activeSheet) return;
    const { x, y } = getSvgCoords(e);
    const drag = draggingRef.current;
    const currentView = displaySheet || activeSheet;

    if (drag.type === 'road-vertex' && drag.vertexIndex !== undefined) {
      const vx = Math.round(Math.max(12, Math.min(activeSheet.canvasWidth - 12, x - drag.offsetX)));
      const vy = Math.round(Math.max(12, Math.min(activeSheet.canvasHeight - 12, y - drag.offsetY)));
      const basePts =
        draggingRoadDraftRef.current?.roadId === drag.id
          ? draggingRoadDraftRef.current.points
          : (currentView.roads || []).find((r) => r.id === drag.id)?.points || [];
      if (drag.vertexIndex >= 0 && drag.vertexIndex < basePts.length) {
        const updatedGeo =
          effectiveAnchor && effectiveAnchor.enabled
            ? svgToLatLng(
                vx,
                vy,
                effectiveAnchor,
                canvasBoxSize.w,
                canvasBoxSize.h,
                activeSheet.canvasWidth,
                activeSheet.canvasHeight
              )
            : null;
        const nextPts = basePts.map((pt, idx) =>
          idx === drag.vertexIndex
            ? {
                ...pt,
                x: vx,
                y: vy,
                ...(updatedGeo
                  ? {
                      lat: Number(updatedGeo.lat.toFixed(6)),
                      lng: Number(updatedGeo.lng.toFixed(6)),
                    }
                  : {}),
              }
            : pt
        );
        const draft = { roadId: drag.id, points: nextPts };
        draggingRoadDraftRef.current = draft;
        setDraggingRoadDraft(draft);
      }
      return;
    }

    if (drag.type === 'road-body' && drag.basePoints) {
      const dx = Math.round(x - (drag.startX ?? x));
      const dy = Math.round(y - (drag.startY ?? y));
      if (!drag.moved && Math.hypot(dx, dy) < 3) return;
      drag.moved = true;
      const cw = activeSheet.canvasWidth || 1000;
      const ch = activeSheet.canvasHeight || 760;
      const nextPts = drag.basePoints.map((pt) => {
        const nx = Math.round(Math.max(12, Math.min(cw - 12, pt.x + dx)));
        const ny = Math.round(Math.max(12, Math.min(ch - 12, pt.y + dy)));
        const updatedGeo =
          effectiveAnchor && effectiveAnchor.enabled
            ? svgToLatLng(nx, ny, effectiveAnchor, canvasBoxSize.w, canvasBoxSize.h, cw, ch)
            : null;
        return {
          ...pt,
          x: nx,
          y: ny,
          ...(updatedGeo
            ? {
                lat: Number(updatedGeo.lat.toFixed(6)),
                lng: Number(updatedGeo.lng.toFixed(6)),
              }
            : {}),
        };
      });
      const draft = { roadId: drag.id, points: nextPts };
      draggingRoadDraftRef.current = draft;
      setDraggingRoadDraft(draft);
      return;
    }

    const shouldPushUndo = !drag.hasSnapshot;
    if (shouldPushUndo) {
      drag.hasSnapshot = true;
    }

    if (drag.type === 'callout') {
      const targetNode = currentView.nodes.find((n) => n.id === drag.id);
      if (!targetNode) return;
      const dx = Math.round(Math.max(-140, Math.min(140, x - drag.offsetX - targetNode.x)));
      const dy = Math.round(Math.max(-140, Math.min(140, y - drag.offsetY - targetNode.y)));
      commitSheet(
        {
          ...activeSheet,
          nodes: activeSheet.nodes.map((n) =>
            n.id === drag.id ? { ...n, calloutDx: dx, calloutDy: dy } : n
          ),
        },
        shouldPushUndo
      );
      return;
    }

    let nx = Math.round(Math.max(20, Math.min(activeSheet.canvasWidth - 20, x - drag.offsetX)));
    let ny = Math.round(Math.max(20, Math.min(activeSheet.canvasHeight - 20, y - drag.offsetY)));

    if (drag.type === 'node') {
      if (autoSnapToRoad && (currentView.roads || []).length > 0) {
        const snapRes = snapSvgPointToRoads({ x: nx, y: ny }, currentView.roads || [], 26, snapOffsetPx);
        if (snapRes) {
          nx = Math.max(20, Math.min(activeSheet.canvasWidth - 20, snapRes.x));
          ny = Math.max(20, Math.min(activeSheet.canvasHeight - 20, snapRes.y));
          setSnapPreviewPt({ x: nx, y: ny });
        } else {
          setSnapPreviewPt(null);
        }
      } else {
        setSnapPreviewPt(null);
      }

      const updatedGeo =
        effectiveAnchor && effectiveAnchor.enabled
          ? svgToLatLng(
              nx,
              ny,
              effectiveAnchor,
              canvasBoxSize.w,
              canvasBoxSize.h,
              activeSheet.canvasWidth,
              activeSheet.canvasHeight
            )
          : null;
      const nextNodes = activeSheet.nodes.map((n) =>
        n.id === drag.id
          ? {
              ...n,
              x: nx,
              y: ny,
              ...(updatedGeo
                ? {
                    lat: Number(updatedGeo.lat.toFixed(6)),
                    lng: Number(updatedGeo.lng.toFixed(6)),
                  }
                : {}),
            }
          : n
      );
      const nodeMap = new Map(nextNodes.map((n) => [n.id, n]));
      const nextLines = activeSheet.lines.map((l) => {
        if (l.fromNodeId !== drag.id && l.toNodeId !== drag.id) return l;
        const x1 = l.fromNodeId === drag.id ? nx : l.x1;
        const y1 = l.fromNodeId === drag.id ? ny : l.y1;
        const x2 = l.toNodeId === drag.id ? nx : l.x2;
        const y2 = l.toNodeId === drag.id ? ny : l.y2;
        const fn = l.fromNodeId ? nodeMap.get(l.fromNodeId) : undefined;
        const tn = l.toNodeId ? nodeMap.get(l.toNodeId) : undefined;
        const autoM = computeLineSpanMeters(
          { x: x1, y: y1 },
          { x: x2, y: y2 },
          fn,
          tn,
          effectiveAnchor,
          activeSheet.canvasWidth,
          activeSheet.canvasHeight
        );
        return {
          ...l,
          x1,
          y1,
          x2,
          y2,
          ...(autoM !== undefined ? { lengthMeters: autoM } : {}),
        };
      });
      const nextStays = activeSheet.stays.map((s) =>
        s.nodeId === drag.id ? { ...s, x: nx, y: ny } : s
      );
      commitSheet(
        {
          ...activeSheet,
          nodes: nextNodes,
          lines: nextLines,
          stays: nextStays,
        },
        shouldPushUndo
      );
    } else if (drag.type === 'annotation') {
      commitSheet(
        {
          ...activeSheet,
          annotations: activeSheet.annotations.map((a) =>
            a.id === drag.id ? { ...a, x: nx, y: ny } : a
          ),
        },
        shouldPushUndo
      );
    } else if (drag.type === 'stay') {
      commitSheet(
        {
          ...activeSheet,
          stays: activeSheet.stays.map((s) =>
            s.id === drag.id ? { ...s, x: nx, y: ny, nodeId: undefined } : s
          ),
        },
        shouldPushUndo
      );
    } else if (drag.type === 'stay-tip') {
      const targetStay = currentView.stays.find((s) => s.id === drag.id);
      if (!targetStay) return;
      const dx = x - targetStay.x;
      const dy = y - targetStay.y;
      const nextAngle = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);
      const nextLength = Math.round(Math.max(22, Math.min(95, Math.hypot(dx, dy))));
      commitSheet(
        {
          ...activeSheet,
          stays: activeSheet.stays.map((s) =>
            s.id === drag.id ? { ...s, angleDeg: nextAngle, length: nextLength } : s
          ),
        },
        shouldPushUndo
      );
    }
  };

  const handleSvgPointerUp = () => {
    if (draggingRoadDraftRef.current && activeSheet) {
      const draft = draggingRoadDraftRef.current;
      draggingRoadDraftRef.current = null;
      setDraggingRoadDraft(null);
      updateRoad(draft.roadId, { points: draft.points });
    }
    draggingRef.current = null;
    setSnapPreviewPt(null);
  };

  // Sheet CRUD
  const handleCreateNewSheet = (e: React.FormEvent) => {
    e.preventDefault();
    const linkedSpbj = spbjList.find((s) => s.id === newSheetSpbjId);
    const id = `ABD-${Date.now()}`;
    const newSheet: AsbuiltDrawingSheet = {
      id,
      sheetTitle: newSheetTitle.trim() || 'As-Built Drawing Baru',
      spbjId: linkedSpbj?.id,
      spbjNumber: linkedSpbj?.spbjNumber,
      companyName: activeSheet?.companyName || 'PT. SAPTA MANUNGGAL KARYA',
      companyAddress: activeSheet?.companyAddress || 'Jl.Passo Indah Blok C1/15',
      companyCity: activeSheet?.companyCity || 'AMBON',
      showLogo: true,
      drawingTitle: newSheetTitle.trim().toUpperCase() || 'AS-BUILT DRAWING JARINGAN DISTRIBUSI',
      locationName: (newSheetLocation.trim() || linkedSpbj?.up3Name || 'LOKASI BARU').toUpperCase(),
      drawnBy: (currentUser?.name || 'TEKNISI LAPANGAN').toUpperCase(),
      checkedBy: '',
      approvedBy: '',
      drawingDate: new Date().toISOString().split('T')[0],
      northAngle: 0,
      northLabel: 'U',
      canvasWidth: 1000,
      canvasHeight: 760,
      nodes: [],
      lines: [],
      stays: [],
      annotations: [],
      legendItems: DEFAULT_LEGEND_ITEMS.map((item) => ({ ...item })),
      updatedAt: new Date().toISOString().split('T')[0],
      createdBy: currentUser?.name || 'User',
      notes: '',
    };
    onUpsertDrawing(newSheet);
    setSelectedSheetId(id);
    setSelectedEntity(null);
    setShowNewSheetModal(false);
    setWorkspaceMode('canvas');
    setNewSheetTitle('');
    setNewSheetLocation('');
    setNewSheetSpbjId('');
    flashNotice(`Sheet "${newSheet.sheetTitle}" dibuat`);
  };

  const handleDuplicateSheet = () => {
    if (!activeSheet) return;
    const id = `ABD-${Date.now()}`;
    const copy: AsbuiltDrawingSheet = {
      ...activeSheet,
      id,
      sheetTitle: `${activeSheet.sheetTitle} (Salinan)`,
      updatedAt: new Date().toISOString().split('T')[0],
    };
    onUpsertDrawing(copy);
    setSelectedSheetId(id);
    flashNotice('Sheet berhasil diduplikat');
  };

  const handleDeleteCurrentSheet = (id: string) => {
    onDeleteDrawing(id);
    setConfirmDeleteSheetId(null);
    setSelectedEntity(null);
    const remaining = drawings.filter((d) => d.id !== id);
    if (remaining.length > 0) {
      setSelectedSheetId(remaining[0].id);
    }
    flashNotice('Sheet gambar dihapus');
  };

  // Element Updates & Deletes
  const updateNode = (id: string, patch: Partial<AsbuiltNode>) => {
    if (!activeSheet) return;
    const nextNodes = activeSheet.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n));
    const updatedTarget = nextNodes.find((n) => n.id === id);
    const nextLines =
      updatedTarget && (patch.x !== undefined || patch.y !== undefined)
        ? activeSheet.lines.map((l) => ({
            ...l,
            x1: l.fromNodeId === id ? updatedTarget.x : l.x1,
            y1: l.fromNodeId === id ? updatedTarget.y : l.y1,
            x2: l.toNodeId === id ? updatedTarget.x : l.x2,
            y2: l.toNodeId === id ? updatedTarget.y : l.y2,
          }))
        : activeSheet.lines;
    const nextStays = activeSheet.stays.map((s) => {
      if (s.nodeId !== id) return s;
      return {
        ...s,
        ...(updatedTarget && (patch.x !== undefined || patch.y !== undefined)
          ? { x: updatedTarget.x, y: updatedTarget.y }
          : {}),
        ...(patch.workStatus !== undefined ? { workStatus: patch.workStatus } : {}),
      };
    });
    let nextLegend = activeSheet.legendItems;
    if (patch.kind) {
      nextLegend = mergeMissingLegendSymbol(nextLegend, patch.kind);
    }
    if (patch.hasGrounding) {
      nextLegend = mergeMissingLegendSymbol(nextLegend, 'grounding');
    }
    commitSheet({
      ...activeSheet,
      nodes: nextNodes,
      lines: nextLines,
      stays: nextStays,
      legendItems: nextLegend,
    });
  };

  const deleteNode = (id: string) => {
    if (!activeSheet) return;
    commitSheet({
      ...activeSheet,
      nodes: activeSheet.nodes.filter((n) => n.id !== id),
      lines: activeSheet.lines.filter((l) => l.fromNodeId !== id && l.toNodeId !== id),
      stays: activeSheet.stays.filter((s) => s.nodeId !== id),
    });
    if (selectedEntity?.type === 'node' && selectedEntity.id === id) {
      setSelectedEntity(null);
    }
    flashNotice('Tiang/Gardu dan sambungan terkait dihapus');
  };

  const updateLine = (id: string, patch: Partial<AsbuiltLine>) => {
    if (!activeSheet) return;
    commitSheet({
      ...activeSheet,
      lines: activeSheet.lines.map((l) => {
        if (l.id !== id) return l;
        const merged = { ...l, ...patch };
        if (patch.fromNodeId !== undefined) {
          const fn = activeSheet.nodes.find((n) => n.id === patch.fromNodeId);
          if (fn) {
            merged.x1 = fn.x;
            merged.y1 = fn.y;
          }
        }
        if (patch.toNodeId !== undefined) {
          const tn = activeSheet.nodes.find((n) => n.id === patch.toNodeId);
          if (tn) {
            merged.x2 = tn.x;
            merged.y2 = tn.y;
          }
        }
        return merged;
      }),
    });
  };

  const deleteLine = (id: string) => {
    if (!activeSheet) return;
    commitSheet({
      ...activeSheet,
      lines: activeSheet.lines.filter((l) => l.id !== id),
    });
    if (selectedEntity?.type === 'line' && selectedEntity.id === id) {
      setSelectedEntity(null);
    }
    flashNotice('Kabel / Jaringan dihapus');
  };

  const updateStay = (id: string, patch: Partial<AsbuiltStay>) => {
    if (!activeSheet) return;
    commitSheet({
      ...activeSheet,
      stays: activeSheet.stays.map((s) => {
        if (s.id !== id) return s;
        const merged = { ...s, ...patch };
        if (patch.nodeId) {
          const n = activeSheet.nodes.find((nd) => nd.id === patch.nodeId);
          if (n) {
            merged.x = n.x;
            merged.y = n.y;
          }
        }
        return merged;
      }),
    });
  };

  const deleteStay = (id: string) => {
    if (!activeSheet) return;
    commitSheet({
      ...activeSheet,
      stays: activeSheet.stays.filter((s) => s.id !== id),
    });
    if (selectedEntity?.type === 'stay' && selectedEntity.id === id) {
      setSelectedEntity(null);
    }
    flashNotice('Topang dihapus');
  };

  const updateAnnotation = (id: string, patch: Partial<AsbuiltAnnotation>) => {
    if (!activeSheet) return;
    commitSheet({
      ...activeSheet,
      annotations: activeSheet.annotations.map((a) => (a.id === id ? { ...a, ...patch } : a)),
    });
  };

  const deleteAnnotation = (id: string) => {
    if (!activeSheet) return;
    commitSheet({
      ...activeSheet,
      annotations: activeSheet.annotations.filter((a) => a.id !== id),
    });
    if (selectedEntity?.type === 'annotation' && selectedEntity.id === id) {
      setSelectedEntity(null);
    }
    flashNotice('Teks keterangan dihapus');
  };

  const updateLegendItem = (id: string, patch: Partial<AsbuiltLegendItem>) => {
    if (!activeSheet) return;
    commitSheet({
      ...activeSheet,
      legendItems: activeSheet.legendItems.map((leg) => (leg.id === id ? { ...leg, ...patch } : leg)),
    });
  };

  const addLegendItem = () => {
    if (!activeSheet) return;
    const newLeg: AsbuiltLegendItem = {
      id: `LEG-${Date.now().toString().slice(-5)}`,
      symbolType: 'color-box',
      label: 'Keterangan Baru',
      color: '#0284C7',
      order: activeSheet.legendItems.length + 1,
    };
    commitSheet({
      ...activeSheet,
      legendItems: [...activeSheet.legendItems, newLeg],
    });
  };

  const syncLegendFromDrawing = () => {
    if (!activeSheet) return;
    let updated = [...activeSheet.legendItems];
    activeSheet.nodes.forEach((n) => {
      updated = mergeMissingLegendSymbol(updated, n.kind);
      if (n.hasGrounding) {
        updated = mergeMissingLegendSymbol(updated, 'grounding');
      }
    });
    activeSheet.lines.forEach((l) => {
      updated = mergeMissingLegendSymbol(updated, l.kind === 'sutm' ? 'kabel-sutm' : 'kabel-sutr');
    });
    activeSheet.stays.forEach((s) => {
      updated = mergeMissingLegendSymbol(updated, s.kind);
    });
    const addedCount = updated.length - activeSheet.legendItems.length;
    if (addedCount > 0) {
      commitSheet({ ...activeSheet, legendItems: updated });
      flashNotice(`${addedCount} simbol gambar ditambahkan ke Keterangan Gambar`);
    } else {
      flashNotice('Semua simbol di kanvas sudah tercantum di Keterangan Gambar');
    }
  };

  const deleteLegendItem = (id: string) => {
    if (!activeSheet) return;
    commitSheet({
      ...activeSheet,
      legendItems: activeSheet.legendItems.filter((leg) => leg.id !== id),
    });
  };

  const updateRoad = (id: string, patch: Partial<AsbuiltRoadPath>) => {
    if (!activeSheet) return;
    commitSheet({
      ...activeSheet,
      roads: (activeSheet.roads || []).map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  };

  const deleteRoad = (id: string) => {
    if (!activeSheet) return;
    commitSheet({
      ...activeSheet,
      roads: (activeSheet.roads || []).filter((r) => r.id !== id),
    });
    if (selectedEntity?.type === 'road' && selectedEntity.id === id) {
      setSelectedEntity(null);
    }
    flashNotice('Bentangan garis jalan dihapus');
  };

  const handleGenerateRoadFromNodes = () => {
    if (!activeSheet || activeSheet.nodes.length < 2) {
      flashNotice('Butuh minimal 2 tiang untuk membuat bentangan garis jalan otomatis.');
      return;
    }
    const currentView = displaySheet || activeSheet;
    const ordered = sortNodesByNearestNeighbor(currentView.nodes);
    const existingRoads = activeSheet.roads || [];
    const newRoad: AsbuiltRoadPath = {
      id: `RD-${Date.now().toString().slice(-5)}`,
      name: `Jalan Abu-Abu ${existingRoads.length + 1}`,
      points: ordered.map((n) => ({
        x: n.x,
        y: n.y,
        ...(n.lat !== undefined && n.lng !== undefined ? { lat: n.lat, lng: n.lng } : {}),
      })),
      width: 24,
      showCenterline: false,
      color: '#CBD5E1',
      borderColor: '#94A3B8',
      smoothCurve: true,
      opacity: 0.9,
    };
    commitSheet({
      ...activeSheet,
      roads: [...existingRoads, newRoad],
    });
    setSelectedEntity({ type: 'road', id: newRoad.id });
    setInspectorTab('selected');
    flashNotice('Garis abu-abu fleksibel dibuat mengikuti urutan jalur tiang');
  };

  const appendRoadEndPoint = (roadId: string) => {
    if (!activeSheet) return;
    const road = (activeSheet.roads || []).find((r) => r.id === roadId);
    if (!road || road.points.length < 2) return;
    const last = road.points[road.points.length - 1];
    const prev = road.points[road.points.length - 2];
    const dx = last.x - prev.x;
    const dy = last.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const step = 48;
    const cw = activeSheet.canvasWidth || 1000;
    const ch = activeSheet.canvasHeight || 760;
    const nx = Math.round(Math.max(20, Math.min(cw - 20, last.x + (dx / len) * step)));
    const ny = Math.round(Math.max(20, Math.min(ch - 20, last.y + (dy / len) * step)));
    const geo =
      effectiveAnchor && effectiveAnchor.enabled
        ? svgToLatLng(nx, ny, effectiveAnchor, canvasBoxSize.w, canvasBoxSize.h, cw, ch)
        : null;
    updateRoad(roadId, {
      points: [
        ...road.points,
        {
          x: nx,
          y: ny,
          ...(geo
            ? {
                lat: Number(geo.lat.toFixed(6)),
                lng: Number(geo.lng.toFixed(6)),
              }
            : {}),
        },
      ],
    });
    flashNotice('Titik ujung jalan baru ditambahkan — seret titik oranye di kanvas untuk mengarahkan');
  };

  const insertRoadPointAfter = (roadId: string, afterIdx: number) => {
    if (!activeSheet) return;
    const road = (activeSheet.roads || []).find((r) => r.id === roadId);
    if (!road || afterIdx < 0 || afterIdx >= road.points.length - 1) return;
    const a = road.points[afterIdx];
    const b = road.points[afterIdx + 1];
    const midX = Math.round((a.x + b.x) / 2);
    const midY = Math.round((a.y + b.y) / 2);
    const hasGeo =
      a.lat !== undefined && a.lng !== undefined && b.lat !== undefined && b.lng !== undefined;
    const midPt: AsbuiltRoadPoint = {
      x: midX,
      y: midY,
      ...(hasGeo
        ? {
            lat: Number(((a.lat! + b.lat!) / 2).toFixed(6)),
            lng: Number(((a.lng! + b.lng!) / 2).toFixed(6)),
          }
        : {}),
    };
    const nextPts = [
      ...road.points.slice(0, afterIdx + 1),
      midPt,
      ...road.points.slice(afterIdx + 1),
    ];
    updateRoad(roadId, { points: nextPts, smoothCurve: true });
    flashNotice('Titik belok baru ditambahkan — seret titik di kanvas untuk melengkungkan jalan');
  };

  const deleteRoadPointAt = (roadId: string, pointIdx: number) => {
    if (!activeSheet) return;
    const road = (activeSheet.roads || []).find((r) => r.id === roadId);
    if (!road || road.points.length <= 2) {
      flashNotice('Garis jalan minimal memiliki 2 titik.');
      return;
    }
    updateRoad(roadId, {
      points: road.points.filter((_, idx) => idx !== pointIdx),
    });
    flashNotice(`Titik jalan #${pointIdx + 1} dihapus`);
  };

  const handleDeleteEntity = (entity: Exclude<SelectedEntity, null>) => {
    setContextMenu(null);
    if (entity.type === 'node') deleteNode(entity.id);
    else if (entity.type === 'line') deleteLine(entity.id);
    else if (entity.type === 'road') deleteRoad(entity.id);
    else if (entity.type === 'stay') deleteStay(entity.id);
    else if (entity.type === 'annotation') deleteAnnotation(entity.id);
  };

  const handleDuplicateEntity = (entity: Exclude<SelectedEntity, null>) => {
    if (!activeSheet) return;
    setContextMenu(null);
    const cw = activeSheet.canvasWidth || 1000;
    const ch = activeSheet.canvasHeight || 760;
    const stamp = Date.now().toString().slice(-5);
    if (entity.type === 'node') {
      const src = activeSheet.nodes.find((n) => n.id === entity.id);
      if (!src) return;
      const nx = Math.min(cw - 24, src.x + 26);
      const ny = Math.min(ch - 24, src.y + 26);
      const geo =
        effectiveAnchor && effectiveAnchor.enabled
          ? svgToLatLng(nx, ny, effectiveAnchor, canvasBoxSize.w, canvasBoxSize.h, cw, ch)
          : null;
      const copy: AsbuiltNode = {
        ...src,
        id: `N-${stamp}`,
        x: nx,
        y: ny,
        poleIndex: String(activeSheet.nodes.length + 1),
        ...(geo ? { lat: Number(geo.lat.toFixed(6)), lng: Number(geo.lng.toFixed(6)) } : {}),
      };
      commitSheet({ ...activeSheet, nodes: [...activeSheet.nodes, copy] });
      setSelectedEntity({ type: 'node', id: copy.id });
      flashNotice(`${NODE_KIND_LABELS[src.kind]} diduplikat`);
    } else if (entity.type === 'road') {
      const src = (activeSheet.roads || []).find((r) => r.id === entity.id);
      if (!src) return;
      const copy: AsbuiltRoadPath = {
        ...src,
        id: `RD-${stamp}`,
        name: src.name ? `${src.name} (Salinan)` : 'Jalan (Salinan)',
        points: src.points.map((p) => {
          const nx = Math.min(cw - 20, p.x + 24);
          const ny = Math.min(ch - 20, p.y + 24);
          const geo =
            effectiveAnchor && effectiveAnchor.enabled
              ? svgToLatLng(nx, ny, effectiveAnchor, canvasBoxSize.w, canvasBoxSize.h, cw, ch)
              : null;
          return {
            ...p,
            x: nx,
            y: ny,
            ...(geo ? { lat: Number(geo.lat.toFixed(6)), lng: Number(geo.lng.toFixed(6)) } : {}),
          };
        }),
      };
      commitSheet({ ...activeSheet, roads: [...(activeSheet.roads || []), copy] });
      setSelectedEntity({ type: 'road', id: copy.id });
      flashNotice('Garis jalan diduplikat');
    } else if (entity.type === 'stay') {
      const src = activeSheet.stays.find((s) => s.id === entity.id);
      if (!src) return;
      const copy: AsbuiltStay = {
        ...src,
        id: `S-${stamp}`,
        nodeId: undefined,
        x: Math.min(cw - 24, src.x + 24),
        y: Math.min(ch - 24, src.y + 24),
      };
      commitSheet({ ...activeSheet, stays: [...activeSheet.stays, copy] });
      setSelectedEntity({ type: 'stay', id: copy.id });
      flashNotice('Topang diduplikat');
    } else if (entity.type === 'annotation') {
      const src = activeSheet.annotations.find((a) => a.id === entity.id);
      if (!src) return;
      const copy: AsbuiltAnnotation = {
        ...src,
        id: `A-${stamp}`,
        x: Math.min(cw - 40, src.x + 24),
        y: Math.min(ch - 24, src.y + 24),
      };
      commitSheet({ ...activeSheet, annotations: [...activeSheet.annotations, copy] });
      setSelectedEntity({ type: 'annotation', id: copy.id });
      flashNotice('Teks keterangan diduplikat');
    }
  };

  useEffect(() => {
    if (workspaceMode !== 'canvas') {
      setIsSpacePanning(false);
      return;
    }
    const mapIsVisible = Boolean(activeSheet?.mapAnchor?.enabled && activeSheet?.mapAnchor?.showMap);
    const mapIsConnected = Boolean(activeSheet?.mapAnchor?.enabled);

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if (e.code === 'Space' && mapIsVisible) {
        e.preventDefault();
        setIsSpacePanning(true);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
        return;
      }
      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        const lower = e.key.toLowerCase();
        if (lower === 'v') {
          setToolMode('select');
          return;
        }
        if (lower === 'h' && mapIsVisible) {
          setToolMode('pan-map');
          return;
        }
        if (lower === 'f' && mapIsConnected) {
          e.preventDefault();
          handleFitMapToContent(false);
          return;
        }
      }
      if (e.key === 'Escape') {
        setContextMenu(null);
        setPendingLineStart(null);
        setPendingRoadPoints([]);
        setIsSpacePanning(false);
        if (toolMode !== 'select') {
          setToolMode('select');
        } else {
          setSelectedEntity(null);
        }
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedEntity) {
        e.preventDefault();
        handleDeleteEntity(selectedEntity);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsSpacePanning(false);
      }
    };

    const onWindowBlur = () => setIsSpacePanning(false);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
    };
  });

  useEffect(() => {
    const mapIsVisible = Boolean(activeSheet?.mapAnchor?.enabled && activeSheet?.mapAnchor?.showMap);
    const el = canvasBoxRef.current;
    if (workspaceMode !== 'canvas' || !mapIsVisible || !el) return;

    const onWheel = (e: WheelEvent) => {
      if (toolMode === 'pan-map' || isSpacePanning || e.ctrlKey || e.metaKey) {
        e.preventDefault();
        if (Math.abs(e.deltaY) < 1) return;
        handleZoomMapStep(e.deltaY < 0 ? 0.5 : -0.5);
      }
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [
    workspaceMode,
    activeSheet?.mapAnchor?.enabled,
    activeSheet?.mapAnchor?.showMap,
    toolMode,
    isSpacePanning,
    handleZoomMapStep,
  ]);

  const applyCalloutStyleToAllNodes = (
    style: AsbuiltCalloutStyle,
    forcedSide?: 'top' | 'bottom'
  ) => {
    if (!activeSheet) return;
    const effectiveSide = forcedSide || defaultBalloonSide;
    if (forcedSide) setDefaultBalloonSide(forcedSide);
    const nextNodes = activeSheet.nodes.map((n) => {
      if (style === 'balon') {
        const nextDy = forcedSide
          ? forcedSide === 'bottom'
            ? 34
            : -34
          : Math.abs(n.calloutDy || 0) >= 22
            ? n.calloutDy! > 0
              ? 34
              : -34
            : effectiveSide === 'bottom'
              ? 34
              : -34;
        return {
          ...n,
          calloutStyle: style,
          poleTotal: !n.poleTotal ? '12' : n.poleTotal,
          balloonColor: n.balloonColor || '#B91C1C',
          calloutDx: 0,
          calloutDy: nextDy,
        };
      }
      return {
        ...n,
        calloutStyle: style,
        calloutDx: n.calloutDx === 0 ? 28 : n.calloutDx ?? 28,
        calloutDy: Math.abs(n.calloutDy || 0) >= 28 ? 0 : n.calloutDy ?? 0,
      };
    });
    commitSheet({
      ...activeSheet,
      defaultCalloutStyle: style,
      nodes: nextNodes,
    });
    flashNotice(
      style === 'balon'
        ? `Seluruh label tiang disusun Balon Bulat (${effectiveSide === 'bottom' ? 'Bawah' : 'Atas'})`
        : 'Seluruh label tiang diubah menjadi Kotak Pil'
    );
  };

  const handleSpreadBalloons = (targetScale?: number) => {
    if (!activeSheet) return;
    const currentView = displaySheet || activeSheet;
    const nextScale = targetScale ?? activeSheet.calloutScale ?? 1;
    const cw = activeSheet.canvasWidth || 1000;
    const ch = activeSheet.canvasHeight || 760;
    const spreaded = spreadOverlappingBalloons(
      currentView.nodes,
      activeSheet.defaultCalloutStyle || 'balon',
      defaultBalloonSide,
      nextScale,
      cw,
      ch
    );
    commitSheet({
      ...activeSheet,
      calloutScale: nextScale,
      nodes: spreaded,
    });
    flashNotice(
      `Posisi ${spreaded.length} label/balon dirapikan otomatis${
        nextScale < 1 ? ` (ukuran ${Math.round(nextScale * 100)}%)` : ''
      } agar tidak bertumpuk.`
    );
  };

  const handleSetCalloutScale = (nextScale: number) => {
    if (!activeSheet) return;
    commitSheet({
      ...activeSheet,
      calloutScale: nextScale,
    });
    flashNotice(`Ukuran balon/label diatur ke ${Math.round(nextScale * 100)}%.`);
  };

  const handleSplitSheetIntoTwoParts = () => {
    if (!activeSheet) return;
    const currentView = displaySheet || activeSheet;
    if (currentView.nodes.length < 4) {
      flashNotice('Minimal dibutuhkan 4 tiang/item di kanvas untuk membagi gambar menjadi 2 bagian.');
      return;
    }

    const cw = activeSheet.canvasWidth || 1000;
    const ch = activeSheet.canvasHeight || 760;

    // Preserve/compute line lengths before splitting
    const nodeViewMap = new Map(currentView.nodes.map((n) => [n.id, n]));
    const linesWithMeters = currentView.lines.map((line) => {
      if (line.lengthMeters && line.lengthMeters > 0) return line;
      const fn = line.fromNodeId ? nodeViewMap.get(line.fromNodeId) : undefined;
      const tn = line.toNodeId ? nodeViewMap.get(line.toNodeId) : undefined;
      const m = computeLineSpanMeters(
        { x: fn ? fn.x : line.x1, y: fn ? fn.y : line.y1 },
        { x: tn ? tn.x : line.x2, y: tn ? tn.y : line.y2 },
        fn,
        tn,
        effectiveAnchor,
        cw,
        ch
      );
      return m ? { ...line, lengthMeters: m } : line;
    });

    const ordered = orderNodesAlongCorridor(currentView.nodes, linesWithMeters);
    const mid = Math.ceil(ordered.length / 2);
    const tieNode = ordered[mid - 1];
    // Include tieNode at end of Part 1 and start of Part 2 so span continuity is unbroken
    const part1RawNodes = ordered.slice(0, mid);
    const part2RawNodes = ordered.slice(mid - 1);

    const p1Ids = new Set(part1RawNodes.map((n) => n.id));
    const p2Ids = new Set(part2RawNodes.map((n) => n.id));

    const centroidOf = (list: AsbuiltNode[]) => {
      if (list.length === 0) return { x: cw / 2, y: ch / 2 };
      return {
        x: list.reduce((s, n) => s + n.x, 0) / list.length,
        y: list.reduce((s, n) => s + n.y, 0) / list.length,
      };
    };
    const c1 = centroidOf(part1RawNodes);
    const c2 = centroidOf(part2RawNodes);

    const part1Lines: AsbuiltLine[] = [];
    const part2Lines: AsbuiltLine[] = [];
    for (const line of linesWithMeters) {
      const f1 = line.fromNodeId ? p1Ids.has(line.fromNodeId) : false;
      const t1 = line.toNodeId ? p1Ids.has(line.toNodeId) : false;
      const f2 = line.fromNodeId ? p2Ids.has(line.fromNodeId) : false;
      const t2 = line.toNodeId ? p2Ids.has(line.toNodeId) : false;

      if (f1 && t1) {
        part1Lines.push(line);
      } else if (f2 && t2) {
        part2Lines.push(line);
      } else {
        const mx = (line.x1 + line.x2) / 2;
        const my = (line.y1 + line.y2) / 2;
        const d1 = Math.hypot(mx - c1.x, my - c1.y);
        const d2 = Math.hypot(mx - c2.x, my - c2.y);
        if (d1 <= d2) part1Lines.push(line);
        else part2Lines.push(line);
      }
    }

    const part1Stays: AsbuiltStay[] = [];
    const part2Stays: AsbuiltStay[] = [];
    for (const stay of currentView.stays) {
      if (stay.nodeId) {
        if (p1Ids.has(stay.nodeId)) part1Stays.push(stay);
        if (p2Ids.has(stay.nodeId)) part2Stays.push(stay);
      } else {
        const d1 = Math.hypot(stay.x - c1.x, stay.y - c1.y);
        const d2 = Math.hypot(stay.x - c2.x, stay.y - c2.y);
        if (d1 <= d2) part1Stays.push(stay);
        else part2Stays.push(stay);
      }
    }

    const part1Anns: AsbuiltAnnotation[] = [];
    const part2Anns: AsbuiltAnnotation[] = [];
    for (const ann of currentView.annotations) {
      if (
        ann.text.includes('SAMBUNGAN KE BAGIAN') ||
        ann.text.includes('LANJUTAN DARI BAGIAN')
      ) {
        continue;
      }
      const d1 = Math.hypot(ann.x - c1.x, ann.y - c1.y);
      const d2 = Math.hypot(ann.x - c2.x, ann.y - c2.y);
      if (d1 <= d2) part1Anns.push(ann);
      else part2Anns.push(ann);
    }

    const filterRoadForHalf = (
      road: AsbuiltRoadPath,
      halfNodes: AsbuiltNode[],
      otherNodes: AsbuiltNode[]
    ): AsbuiltRoadPath | null => {
      if (!road.points || road.points.length < 2) return null;
      const keepFlags = road.points.map((pt) => {
        if (isValidAsbuiltGeo(pt.lat, pt.lng)) {
          const halfGeoNodes = halfNodes.filter((n) => isValidAsbuiltGeo(n.lat, n.lng));
          const otherGeoNodes = otherNodes.filter((n) => isValidAsbuiltGeo(n.lat, n.lng));
          if (halfGeoNodes.length > 0) {
            const ptGeo = { lat: pt.lat!, lng: pt.lng! };
            const dGeoHalf = halfGeoNodes.reduce(
              (best, n) => Math.min(best, calcDistanceMeters(ptGeo, { lat: n.lat!, lng: n.lng! })),
              Infinity
            );
            const dGeoOther = otherGeoNodes.reduce(
              (best, n) => Math.min(best, calcDistanceMeters(ptGeo, { lat: n.lat!, lng: n.lng! })),
              Infinity
            );
            const dGeoTie = isValidAsbuiltGeo(tieNode.lat, tieNode.lng)
              ? calcDistanceMeters(ptGeo, { lat: tieNode.lat!, lng: tieNode.lng! })
              : Infinity;
            return dGeoHalf <= 220 && (dGeoHalf <= dGeoOther + 60 || dGeoTie <= 120);
          }
        }
        const dHalf = halfNodes.reduce(
          (best, n) => Math.min(best, Math.hypot(pt.x - n.x, pt.y - n.y)),
          Infinity
        );
        const dOther = otherNodes.reduce(
          (best, n) => Math.min(best, Math.hypot(pt.x - n.x, pt.y - n.y)),
          Infinity
        );
        const dTie = Math.hypot(pt.x - tieNode.x, pt.y - tieNode.y);
        return dHalf <= 135 && (dHalf <= dOther + 30 || dTie <= 85);
      });
      // Pad by 1 point at segment boundaries so the road covers the tie pole cleanly
      const padded = [...keepFlags];
      for (let i = 0; i < keepFlags.length; i++) {
        if (keepFlags[i]) {
          if (i > 0) padded[i - 1] = true;
          if (i < keepFlags.length - 1) padded[i + 1] = true;
        }
      }
      // Take longest contiguous run of kept points to prevent cross-gap bridging
      let bestStart = -1;
      let bestEnd = -1;
      let curStart = -1;
      for (let i = 0; i <= padded.length; i++) {
        if (i < padded.length && padded[i]) {
          if (curStart === -1) curStart = i;
        } else if (curStart !== -1) {
          const curEnd = i - 1;
          if (curEnd - curStart > bestEnd - bestStart) {
            bestStart = curStart;
            bestEnd = curEnd;
          }
          curStart = -1;
        }
      }
      if (bestStart === -1 || bestEnd - bestStart + 1 < 2) return null;
      return {
        ...road,
        points: road.points.slice(bestStart, bestEnd + 1),
      };
    };

    const part1Roads = (currentView.roads || [])
      .map((r) => filterRoadForHalf(r, part1RawNodes, part2RawNodes))
      .filter((r): r is AsbuiltRoadPath => Boolean(r));
    const part2Roads = (currentView.roads || [])
      .map((r) => filterRoadForHalf(r, part2RawNodes, part1RawNodes))
      .filter((r): r is AsbuiltRoadPath => Boolean(r));

    const fitHalfViewport = (
      baseHalf: AsbuiltDrawingSheet,
      matchLabelText: string
    ): AsbuiltDrawingSheet => {
      const geoNodes = baseHalf.nodes.filter((n) => isValidAsbuiltGeo(n.lat, n.lng));
      const hasGeo = Boolean(effectiveAnchor?.enabled) || geoNodes.length >= 2;
      const desiredCalloutScale =
        baseHalf.calloutScale ?? (baseHalf.nodes.length >= 16 ? 0.8 : 0.9);

      if (hasGeo) {
        const nodePts: LatLngPoint[] = geoNodes.map((n) => ({ lat: n.lat!, lng: n.lng! }));
        const roadPts: LatLngPoint[] = (baseHalf.roads || []).flatMap((r) =>
          r.points
            .filter((p) => isValidAsbuiltGeo(p.lat, p.lng))
            .map((p) => ({ lat: p.lat!, lng: p.lng! }))
        );
        let allGeoPts: LatLngPoint[] = nodePts.length > 0 ? nodePts : roadPts;
        if (nodePts.length >= 2 && roadPts.length > 0) {
          const sLat = [...nodePts].map((p) => p.lat).sort((a, b) => a - b);
          const sLng = [...nodePts].map((p) => p.lng).sort((a, b) => a - b);
          const med = {
            lat: sLat[Math.floor(sLat.length / 2)],
            lng: sLng[Math.floor(sLng.length / 2)],
          };
          const maxPoleDist = Math.max(600, ...nodePts.map((p) => calcDistanceMeters(med, p)));
          const nearRoads = roadPts.filter((rp) => calcDistanceMeters(med, rp) <= maxPoleDist * 2.2);
          if (nearRoads.length > 0) {
            allGeoPts = [...nodePts, ...nearRoads];
          }
        }

        const fallbackPts =
          allGeoPts.length >= 2
            ? allGeoPts
            : effectiveAnchor
              ? baseHalf.nodes.map((n) =>
                  svgToLatLng(n.x, n.y, effectiveAnchor, canvasBoxSize.w, canvasBoxSize.h, cw, ch)
                )
              : [];

        if (fallbackPts.length >= 2) {
          const minLat = Math.min(...fallbackPts.map((p) => p.lat));
          const maxLat = Math.max(...fallbackPts.map((p) => p.lat));
          const minLng = Math.min(...fallbackPts.map((p) => p.lng));
          const maxLng = Math.max(...fallbackPts.map((p) => p.lng));
          const centerLat = (minLat + maxLat) / 2;
          const centerLng = (minLng + maxLng) / 2;

          const pMin = latLngToWorldPixel(maxLat, minLng, 0);
          const pMax = latLngToWorldPixel(minLat, maxLng, 0);
          const spanX0 = Math.max(1e-7, Math.abs(pMax.x - pMin.x));
          const spanY0 = Math.max(1e-7, Math.abs(pMax.y - pMin.y));
          const targetBoxW = Math.max(240, canvasBoxSize.w * 0.72);
          const targetBoxH = Math.max(200, canvasBoxSize.h * 0.68);
          const zoomX = Math.log2(targetBoxW / spanX0);
          const zoomY = Math.log2(targetBoxH / spanY0);
          const rawZoom = Math.min(zoomX, zoomY);
          const optimalZoom = Number.isFinite(rawZoom)
            ? Number(Math.max(12, Math.min(19.5, Math.floor(rawZoom * 4) / 4)).toFixed(2))
            : 17;

          const halfAnchor: AsbuiltMapGeoAnchor = {
            enabled: true,
            showMap: activeSheet.mapAnchor?.showMap ?? true,
            centerLat,
            centerLng,
            zoom: optimalZoom,
            mapTypeId: activeSheet.mapAnchor?.mapTypeId || 'satellite',
            mapOpacity: activeSheet.mapAnchor?.mapOpacity ?? 0.85,
          };

          // Ensure every node carries valid lat/lng before reprojecting
          const geoReadyNodes = baseHalf.nodes.map((n) => {
            if (isValidAsbuiltGeo(n.lat, n.lng)) return n;
            if (!effectiveAnchor) return n;
            const g = svgToLatLng(n.x, n.y, effectiveAnchor, canvasBoxSize.w, canvasBoxSize.h, cw, ch);
            return {
              ...n,
              lat: Number(g.lat.toFixed(6)),
              lng: Number(g.lng.toFixed(6)),
            };
          });

          const reprojected = reprojectSheetFromAnchor(
            { ...baseHalf, mapAnchor: halfAnchor, nodes: geoReadyNodes },
            halfAnchor,
            canvasBoxSize.w,
            canvasBoxSize.h
          );

          const tieProjected =
            reprojected.nodes.find((n) => n.id === tieNode.id) || reprojected.nodes[0];
          const spreadNodes = spreadOverlappingBalloons(
            reprojected.nodes,
            reprojected.defaultCalloutStyle || 'balon',
            defaultBalloonSide,
            desiredCalloutScale,
            cw,
            ch
          );
          const matchAnn: AsbuiltAnnotation = {
            id: `A-SPLIT-${Date.now().toString().slice(-4)}-${Math.floor(Math.random() * 90 + 10)}`,
            x: Math.max(30, Math.min(cw - 190, tieProjected.x - 65)),
            y:
              tieProjected.y > ch - 95
                ? Math.max(40, tieProjected.y - 54)
                : Math.min(ch - 48, tieProjected.y + 56),
            text: `${matchLabelText} (${tieProjected.code || ''}${tieProjected.poleIndex ? ' #' + tieProjected.poleIndex : ''})`.trim(),
            fontSize: 10.5,
            color: '#B91C1C',
            bold: true,
          };

          return {
            ...reprojected,
            drawingScale: 'Auto',
            calloutScale: desiredCalloutScale,
            nodes: spreadNodes,
            annotations: [...reprojected.annotations, matchAnn],
          };
        }
      }

      // Pure SVG coordinate fit & zoom when not geo-anchored
      const xs = [
        ...baseHalf.nodes.map((n) => n.x),
        ...(baseHalf.roads || []).flatMap((r) => r.points.map((p) => p.x)),
      ];
      const ys = [
        ...baseHalf.nodes.map((n) => n.y),
        ...(baseHalf.roads || []).flatMap((r) => r.points.map((p) => p.y)),
      ];
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      const spanW = Math.max(40, maxX - minX);
      const spanH = Math.max(40, maxY - minY);
      const scale = Math.min(2.3, (cw - 170) / spanW, (ch - 170) / spanH);
      const cx0 = (minX + maxX) / 2;
      const cy0 = (minY + maxY) / 2;
      const tx = (px: number) => Math.round(cw / 2 + (px - cx0) * scale);
      const ty = (py: number) => Math.round(ch / 2 + (py - cy0) * scale);

      const scaledNodes = baseHalf.nodes.map((n) => ({
        ...n,
        x: tx(n.x),
        y: ty(n.y),
      }));
      const scaledNodeMap = new Map(scaledNodes.map((n) => [n.id, n]));
      const scaledLines = baseHalf.lines.map((l) => {
        const fn = l.fromNodeId ? scaledNodeMap.get(l.fromNodeId) : undefined;
        const tn = l.toNodeId ? scaledNodeMap.get(l.toNodeId) : undefined;
        return {
          ...l,
          x1: fn ? fn.x : tx(l.x1),
          y1: fn ? fn.y : ty(l.y1),
          x2: tn ? tn.x : tx(l.x2),
          y2: tn ? tn.y : ty(l.y2),
        };
      });
      const scaledStays = baseHalf.stays.map((st) => {
        const host = st.nodeId ? scaledNodeMap.get(st.nodeId) : undefined;
        return {
          ...st,
          x: host ? host.x : tx(st.x),
          y: host ? host.y : ty(st.y),
        };
      });
      const scaledRoads = (baseHalf.roads || []).map((r) => ({
        ...r,
        points: r.points.map((p) => ({ ...p, x: tx(p.x), y: ty(p.y) })),
      }));
      const scaledAnns = baseHalf.annotations.map((a) => ({
        ...a,
        x: Math.max(20, Math.min(cw - 160, tx(a.x))),
        y: Math.max(25, Math.min(ch - 30, ty(a.y))),
      }));

      const tieScaled = scaledNodes.find((n) => n.id === tieNode.id) || scaledNodes[0];
      const spreadNodes = spreadOverlappingBalloons(
        scaledNodes,
        baseHalf.defaultCalloutStyle || 'kotak',
        defaultBalloonSide,
        desiredCalloutScale,
        cw,
        ch
      );
      const matchAnn: AsbuiltAnnotation = {
        id: `A-SPLIT-${Date.now().toString().slice(-4)}-${Math.floor(Math.random() * 90 + 10)}`,
        x: Math.max(30, Math.min(cw - 190, tieScaled.x - 65)),
        y:
          tieScaled.y > ch - 95
            ? Math.max(40, tieScaled.y - 54)
            : Math.min(ch - 48, tieScaled.y + 56),
        text: `${matchLabelText} (${tieScaled.code || ''}${tieScaled.poleIndex ? ' #' + tieScaled.poleIndex : ''})`.trim(),
        fontSize: 10.5,
        color: '#B91C1C',
        bold: true,
      };

      return {
        ...baseHalf,
        drawingScale: baseHalf.drawingScale || 'Auto',
        calloutScale: desiredCalloutScale,
        nodes: spreadNodes,
        lines: scaledLines,
        stays: scaledStays,
        roads: scaledRoads,
        annotations: [...scaledAnns, matchAnn],
      };
    };

    const baseSheetTitle = stripPartSuffix(activeSheet.sheetTitle || 'As-Built Drawing');
    const baseDrawTitle = stripPartSuffix(activeSheet.drawingTitle || 'AS-BUILT DRAWING');
    const todayStr = new Date().toISOString().split('T')[0];
    const part2Id = `ABD-${Date.now() + 1}`;

    const part1Raw: AsbuiltDrawingSheet = {
      ...activeSheet,
      sheetTitle: `${baseSheetTitle} (Bagian 1/2)`,
      drawingTitle: `${baseDrawTitle} - BAGIAN 1`,
      nodes: part1RawNodes,
      lines: part1Lines,
      stays: part1Stays,
      roads: part1Roads,
      annotations: part1Anns,
    };
    const part2Raw: AsbuiltDrawingSheet = {
      ...activeSheet,
      id: part2Id,
      sheetTitle: `${baseSheetTitle} (Bagian 2/2)`,
      drawingTitle: `${baseDrawTitle} - BAGIAN 2`,
      nodes: part2RawNodes,
      lines: part2Lines,
      stays: part2Stays,
      roads: part2Roads,
      annotations: part2Anns,
      updatedAt: todayStr,
    };

    const fittedPart1 = fitHalfViewport(part1Raw, 'SAMBUNGAN KE BAGIAN 2');
    const fittedPart2 = fitHalfViewport(part2Raw, 'LANJUTAN DARI BAGIAN 1');

    if (saveCameraTimerRef.current) {
      window.clearTimeout(saveCameraTimerRef.current);
      saveCameraTimerRef.current = null;
    }
    commitSheet(fittedPart1);
    onUpsertDrawing(fittedPart2);
    setSelectedEntity(null);
    if (fittedPart1.mapAnchor?.enabled) {
      liveCameraSheetIdRef.current = fittedPart1.id;
      setLiveCamera({
        centerLat: fittedPart1.mapAnchor.centerLat,
        centerLng: fittedPart1.mapAnchor.centerLng,
        zoom: fittedPart1.mapAnchor.zoom,
      });
      setCameraJumpToken((t) => t + 1);
    }
    flashNotice(
      `Gambar berhasil dibagi 2: Bagian 1/2 (${fittedPart1.nodes.length} titik) & Bagian 2/2 (${fittedPart2.nodes.length} titik). Pilih sheet di dropdown atas untuk berpindah bagian.`
    );
  };

  const getSmartStayAngle = (node: AsbuiltNode, existingStaysOnNode: AsbuiltStay[]): number => {
    const effectiveStyle: AsbuiltCalloutStyle =
      node.calloutStyle || activeSheet?.defaultCalloutStyle || 'kotak';
    const dx = node.calloutDx ?? (effectiveStyle === 'balon' ? 0 : 28);
    const dy = node.calloutDy ?? (effectiveStyle === 'balon' ? -34 : 0);

    let baseAngle = defaultPoleStayAngle;
    // Avoid hiding the stay behind a vertical balloon directly above or below the pole
    if (Math.abs(dx) <= 18 && dy < -10 && Math.sin((baseAngle * Math.PI) / 180) < -0.5) {
      baseAngle = 90;
    } else if (Math.abs(dx) <= 18 && dy > 10 && Math.sin((baseAngle * Math.PI) / 180) > 0.5) {
      baseAngle = -90;
    } else if (dx > 14 && Math.abs(dy) <= 14 && Math.cos((baseAngle * Math.PI) / 180) > 0.5) {
      baseAngle = 180;
    }

    if (existingStaysOnNode.length === 0) return baseAngle;
    const offsets = [45, -45, 90, -90, 135, -135, 180];
    for (const off of offsets) {
      const candidate = ((baseAngle + off) % 360 + 360) % 360;
      const used = existingStaysOnNode.some((s) => {
        const norm = ((s.angleDeg % 360) + 360) % 360;
        return Math.abs(norm - candidate) < 20;
      });
      if (!used) return candidate > 180 ? candidate - 360 : candidate;
    }
    return baseAngle + existingStaysOnNode.length * 45;
  };

  const attachStayToNode = (node: AsbuiltNode, stayKind: AsbuiltStayKind) => {
    if (!activeSheet) return;
    const existingForNode = activeSheet.stays.filter((s) => s.nodeId === node.id);
    const newStay: AsbuiltStay = {
      id: `S-${Date.now().toString().slice(-5)}`,
      kind: stayKind,
      workStatus: node.workStatus || activeWorkStatus,
      nodeId: node.id,
      x: node.x,
      y: node.y,
      angleDeg: getSmartStayAngle(node, existingForNode),
      length: stayKind === 'kontramast' ? 42 : 40,
    };
    commitSheet({
      ...activeSheet,
      stays: [...activeSheet.stays, newStay],
      legendItems: mergeMissingLegendSymbol(activeSheet.legendItems, stayKind),
    });
    flashNotice(`${STAY_KIND_LABELS[stayKind]} dipasang pada ${node.code || node.id} #${node.poleIndex || ''}`);
  };

  const toggleNodeStay = (node: AsbuiltNode, stayKind: AsbuiltStayKind) => {
    if (!activeSheet) return;
    const existingForNode = activeSheet.stays.filter((s) => s.nodeId === node.id);
    const sameKind = existingForNode.filter((s) => s.kind === stayKind);
    if (sameKind.length > 0) {
      const sameIds = new Set(sameKind.map((s) => s.id));
      commitSheet({
        ...activeSheet,
        stays: activeSheet.stays.filter((s) => !sameIds.has(s.id)),
      });
      if (selectedEntity?.type === 'stay' && sameIds.has(selectedEntity.id)) {
        setSelectedEntity(null);
      }
      flashNotice(`${STAY_KIND_LABELS[stayKind]} dilepas dari ${node.code || node.id}`);
      return;
    }
    if (existingForNode.length > 0) {
      // Replace the pole's existing stay type immediately so the drawing switches cleanly
      const targetStay = existingForNode[0];
      const smartAngle = getSmartStayAngle(node, []);
      const collidesWithBalloon =
        Math.abs(targetStay.angleDeg - smartAngle) >= 150 &&
        Math.abs(node.calloutDx ?? 0) <= 18 &&
        Math.abs(node.calloutDy ?? -34) > 10;
      const nextStays = activeSheet.stays.map((s) =>
        s.id === targetStay.id
          ? {
              ...s,
              kind: stayKind,
              workStatus: node.workStatus || s.workStatus,
              x: node.x,
              y: node.y,
              angleDeg: collidesWithBalloon ? smartAngle : s.angleDeg,
              length: stayKind === 'kontramast' ? 42 : 40,
            }
          : s
      );
      commitSheet({
        ...activeSheet,
        stays: nextStays,
        legendItems: mergeMissingLegendSymbol(activeSheet.legendItems, stayKind),
      });
      flashNotice(`Topang pada ${node.code || node.id} #${node.poleIndex || ''} diganti ke ${STAY_KIND_LABELS[stayKind]}`);
      return;
    }
    attachStayToNode(node, stayKind);
  };

  const toggleNodeAccessory = (node: AsbuiltNode, item: string) => {
    if (!activeSheet) return;
    const current = node.accessories || [];
    const exists = current.includes(item);
    const next = exists ? current.filter((x) => x !== item) : [...current, item];

    const accessoryLegendMap: Record<string, AsbuiltLegendSymbol> = {
      FCO: 'fco',
      Arrester: 'arrester',
      LBS: 'lbs',
      Recloser: 'recloser',
      PMCB: 'pmcb',
      DS: 'ds',
      'Grounding Rod': 'grounding',
    };
    const legendSym = !exists ? accessoryLegendMap[item] : undefined;
    const nextLegend = legendSym
      ? mergeMissingLegendSymbol(activeSheet.legendItems, legendSym)
      : activeSheet.legendItems;

    commitSheet({
      ...activeSheet,
      nodes: activeSheet.nodes.map((n) => (n.id === node.id ? { ...n, accessories: next } : n)),
      legendItems: nextLegend,
    });
    flashNotice(
      exists
        ? `${item} dilepas dari ${node.code || node.id}`
        : `${item} dipasang pada ${node.code || node.id}`
    );
  };

  const updateNodeCoordinates = (node: AsbuiltNode, nextLat?: number, nextLng?: number) => {
    if (!activeSheet) return;
    const validLat =
      nextLat !== undefined && Number.isFinite(nextLat) && nextLat >= -90 && nextLat <= 90
        ? Number(nextLat.toFixed(6))
        : undefined;
    const validLng =
      nextLng !== undefined && Number.isFinite(nextLng) && nextLng >= -180 && nextLng <= 180
        ? Number(nextLng.toFixed(6))
        : undefined;

    const patch: Partial<AsbuiltNode> = {
      lat: nextLat === undefined ? undefined : validLat ?? node.lat,
      lng: nextLng === undefined ? undefined : validLng ?? node.lng,
    };

    const resolvedLat = nextLat === undefined ? undefined : validLat;
    const resolvedLng = nextLng === undefined ? undefined : validLng;

    if (
      resolvedLat !== undefined &&
      resolvedLng !== undefined &&
      effectiveAnchor &&
      effectiveAnchor.enabled
    ) {
      const projected = latLngToSvg(
        resolvedLat,
        resolvedLng,
        effectiveAnchor,
        canvasBoxSize.w,
        canvasBoxSize.h,
        activeSheet.canvasWidth,
        activeSheet.canvasHeight
      );
      patch.x = projected.x;
      patch.y = projected.y;
    }
    updateNode(node.id, patch);
  };

  const syncAllNodeCoordinatesFromMap = () => {
    if (!activeSheet) return;
    const cw = activeSheet.canvasWidth || 1000;
    const ch = activeSheet.canvasHeight || 760;
    const fallbackInit = inferInitialCoords(activeSheet, locationTags);
    const anchorToUse =
      effectiveAnchor && effectiveAnchor.enabled
        ? effectiveAnchor
        : {
            centerLat: fallbackInit.lat,
            centerLng: fallbackInit.lng,
            zoom: fallbackInit.zoom,
          };

    const nextNodes = activeSheet.nodes.map((n) => {
      const geo = svgToLatLng(n.x, n.y, anchorToUse, canvasBoxSize.w, canvasBoxSize.h, cw, ch);
      return {
        ...n,
        lat: Number(geo.lat.toFixed(6)),
        lng: Number(geo.lng.toFixed(6)),
      };
    });
    commitSheet({ ...activeSheet, nodes: nextNodes });
    flashNotice(
      effectiveAnchor && effectiveAnchor.enabled
        ? `Koordinat Lat/Lng untuk ${nextNodes.length} titik berhasil disinkronkan dari peta.`
        : `Koordinat Lat/Lng untuk ${nextNodes.length} titik dihitung dari referensi area ${activeSheet.locationName || 'sheet'}.`
    );
  };

  const handlePickKmlFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsParsingKml(true);
    setKmlImportError(null);
    try {
      const preview = await parseAsbuiltKmlOrKmzFile(file);
      setKmlPreview(preview);
      const baseTitle = file.name.replace(/\.(kml|kmz|xml)$/i, '').replace(/[_-]+/g, ' ').trim();
      setKmlNewSheetTitle(baseTitle || 'Asbuilt Import KML');
      setKmlImportTargetMode(activeSheet ? 'new-sheet' : 'new-sheet');
      setKmlCalloutStyle('balon');
      setKmlPolesFromLines(preview.points.length === 0 && preview.networkLineCount > 0);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membaca file KML/KMZ';
      setKmlImportError(msg);
      flashNotice(msg);
    } finally {
      setIsParsingKml(false);
    }
  };

  const handleConfirmKmlImport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!kmlPreview) return;

    if (saveCameraTimerRef.current) {
      window.clearTimeout(saveCameraTimerRef.current);
      saveCameraTimerRef.current = null;
    }

    const canvasW = activeSheet?.canvasWidth || 1000;
    const canvasH = activeSheet?.canvasHeight || 760;

    const converted = convertKmlPreviewToAsbuilt(kmlPreview, {
      canvasWidth: canvasW,
      canvasHeight: canvasH,
      boxWidth: canvasBoxSize.w,
      boxHeight: canvasBoxSize.h,
      workStatus: kmlWorkStatus,
      defaultNodeKind: kmlNodeKind,
      defaultLineKind: kmlLineKind,
      calloutStyle: kmlCalloutStyle,
      defaultPoleHeight: kmlDefaultHeight.trim() || '12',
      balloonColor: kmlBalloonColor,
      autoGenerateRoad: kmlAutoRoad,
      createPolesFromLineVertices: kmlPolesFromLines,
      connectPolesSequentially: kmlConnectSeq,
      autoSpanMeters: kmlAutoSpan,
      snapPolesToRoad: kmlSnapToRoad,
      snapOffsetPx: kmlSnapOffset,
      showMapAfterImport: kmlShowMap,
    });

    const desiredCalloutScale =
      converted.nodes.length >= 22 ? 0.72 : converted.nodes.length >= 14 ? 0.8 : 0.9;

    const hasStackedBalloons = converted.nodes.some((n, idx) => {
      const cxA = n.x + (n.calloutDx ?? (kmlCalloutStyle === 'balon' ? 0 : 28));
      const cyA = n.y + (n.calloutDy ?? (kmlCalloutStyle === 'balon' ? -34 : 0));
      return converted.nodes.slice(idx + 1).some((m) => {
        const cxB = m.x + (m.calloutDx ?? (kmlCalloutStyle === 'balon' ? 0 : 28));
        const cyB = m.y + (m.calloutDy ?? (kmlCalloutStyle === 'balon' ? -34 : 0));
        return Math.hypot(cxA - cxB, cyA - cyB) < 30;
      });
    });

    const importedNodes = hasStackedBalloons
      ? spreadOverlappingBalloons(
          converted.nodes,
          kmlCalloutStyle,
          defaultBalloonSide,
          desiredCalloutScale,
          canvasW,
          canvasH
        )
      : converted.nodes;

    const todayStr = new Date().toISOString().split('T')[0];

    if (kmlImportTargetMode === 'new-sheet' || !activeSheet) {
      const id = `ABD-${Date.now()}`;
      const title = kmlNewSheetTitle.trim() || 'As-Built Drawing KML';
      const targetSpbj = kmlTargetSpbjId ? spbjList.find((s) => s.id === kmlTargetSpbjId) : undefined;
      const newSheet: AsbuiltDrawingSheet = {
        id,
        sheetTitle: title,
        spbjId: targetSpbj?.id || activeSheet?.spbjId || spbjList[0]?.id,
        spbjNumber: targetSpbj?.spbjNumber || activeSheet?.spbjNumber || spbjList[0]?.spbjNumber,
        companyName: activeSheet?.companyName || 'PT. SAPTA MANUNGGAL KARYA',
        companyAddress: activeSheet?.companyAddress || 'Jl.Passo Indah Blok C1/15',
        companyCity: activeSheet?.companyCity || 'AMBON',
        showLogo: true,
        drawingTitle: title.toUpperCase(),
        locationName: (targetSpbj?.up3Name || activeSheet?.locationName || title).toUpperCase(),
        drawnBy: (currentUser?.name || 'TEKNISI LAPANGAN').toUpperCase(),
        checkedBy: '',
        approvedBy: '',
        drawingDate: todayStr,
        northAngle: 0,
        northLabel: 'U',
        canvasWidth: canvasW,
        canvasHeight: canvasH,
        defaultCalloutStyle: kmlCalloutStyle,
        calloutScale: desiredCalloutScale,
        mapAnchor: converted.mapAnchor,
        roads: converted.roads,
        nodes: importedNodes,
        lines: converted.lines,
        stays: [],
        annotations: [],
        legendItems: DEFAULT_LEGEND_ITEMS.map((item) => ({ ...item })),
        updatedAt: todayStr,
        createdBy: currentUser?.name || 'User',
        notes: `Diimpor dari ${kmlPreview.fileName}`,
      };
      if (converted.mapAnchor?.enabled) {
        liveCameraSheetIdRef.current = id;
        setLiveCamera({
          centerLat: converted.mapAnchor.centerLat,
          centerLng: converted.mapAnchor.centerLng,
          zoom: converted.mapAnchor.zoom,
        });
        setCameraJumpToken((t) => t + 1);
      }
      onUpsertDrawing(newSheet);
      setSelectedSheetId(id);
      setSelectedEntity(null);
      setToolMode('select');
      setKmlPreview(null);
      setKmlTargetSpbjId('');
      setWorkspaceMode('canvas');
      if (converted.mapAnchor?.showMap) {
        setShowMapDrawer(false);
      }
      flashNotice(
        `Berhasil impor ${importedNodes.length} tiang, ${converted.lines.length} bentangan (${converted.totalMeters} m), dan ${converted.roads.length} garis jalan`
      );
      return;
    }

    if (kmlImportTargetMode === 'replace') {
      const nextAnchor = converted.mapAnchor || activeSheet.mapAnchor;
      commitSheet({
        ...activeSheet,
        defaultCalloutStyle: kmlCalloutStyle,
        calloutScale: desiredCalloutScale,
        mapAnchor: nextAnchor,
        roads: converted.roads,
        nodes: importedNodes,
        lines: converted.lines,
        stays: [],
      });
      if (nextAnchor?.enabled) {
        liveCameraSheetIdRef.current = activeSheet.id;
        setLiveCamera({
          centerLat: nextAnchor.centerLat,
          centerLng: nextAnchor.centerLng,
          zoom: nextAnchor.zoom,
        });
        setCameraJumpToken((t) => t + 1);
      }
    } else {
      const mergedAnchor = activeSheet.mapAnchor?.enabled ? activeSheet.mapAnchor : converted.mapAnchor;
      const mergedSheet: AsbuiltDrawingSheet = {
        ...activeSheet,
        defaultCalloutStyle: kmlCalloutStyle,
        mapAnchor: mergedAnchor,
        roads: [...(activeSheet.roads || []), ...converted.roads],
        nodes: [...activeSheet.nodes, ...importedNodes],
        lines: [...activeSheet.lines, ...converted.lines],
      };
      const finalMerged =
        mergedAnchor?.enabled && activeSheet.mapAnchor?.enabled
          ? reprojectSheetFromAnchor(mergedSheet, mergedAnchor, canvasBoxSize.w, canvasBoxSize.h)
          : mergedSheet;
      commitSheet(finalMerged);
      if (mergedAnchor?.enabled && !activeSheet.mapAnchor?.enabled) {
        liveCameraSheetIdRef.current = activeSheet.id;
        setLiveCamera({
          centerLat: mergedAnchor.centerLat,
          centerLng: mergedAnchor.centerLng,
          zoom: mergedAnchor.zoom,
        });
        setCameraJumpToken((t) => t + 1);
      }
    }
    setSelectedEntity(null);
    setToolMode('select');
    setKmlPreview(null);
    setKmlTargetSpbjId('');
    setWorkspaceMode('canvas');
    if (converted.mapAnchor?.showMap) {
      setShowMapDrawer(false);
    }
    flashNotice(
      `Berhasil impor ${importedNodes.length} tiang, ${converted.lines.length} bentangan, dan ${converted.roads.length} garis jalan`
    );
  };

  // Export High-Fidelity CAD Landscape PDF
  const handleDownloadPdf = async (sheetOverride?: AsbuiltDrawingSheet) => {
    const targetSheet = sheetOverride || activeSheet;
    if (!targetSheet) return;
    setIsExportingPdf(true);
    try {
      const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4',
      });

      const pageW = 297;
      const pageH = 210;
      const m = 6; // outer margin
      const frameW = pageW - m * 2; // 285
      const frameH = pageH - m * 2; // 198
      const etiketW = 54;
      const canvasBoxW = frameW - etiketW; // 231
      const etiketX = m + canvasBoxW;

      // White page background
      doc.setFillColor(255, 255, 255);
      doc.rect(0, 0, pageW, pageH, 'F');

      // Outer Heavy Black Frame
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.75);
      doc.rect(m, m, frameW, frameH, 'S');
      doc.setLineWidth(0.35);
      doc.line(etiketX, m, etiketX, m + frameH);

      // Map SVG coordinates to Canvas Box with padding
      const pad = 4;
      const drawX0 = m + pad;
      const drawY0 = m + pad;
      const drawW = canvasBoxW - pad * 2;
      const drawH = frameH - pad * 2;
      const scaleX = drawW / targetSheet.canvasWidth;
      const scaleY = drawH / targetSheet.canvasHeight;
      const uniformScale = Math.min(scaleX, scaleY);
      const offsetX = drawX0 + (drawW - targetSheet.canvasWidth * uniformScale) / 2;
      const offsetY = drawY0 + (drawH - targetSheet.canvasHeight * uniformScale) / 2;

      const mapX = (sx: number) => offsetX + sx * uniformScale;
      const mapY = (sy: number) => offsetY + sy * uniformScale;
      const mapLen = (sl: number) => sl * uniformScale;

      // Helper for filled semicircle (Tiang TR)
      const drawHalfFilledCirclePdf = (
        cx: number,
        cy: number,
        r: number,
        rgb: [number, number, number]
      ) => {
        // White base
        doc.setFillColor(255, 255, 255);
        doc.circle(cx, cy, r, 'F');

        // Left half filled polygon
        const steps = 14;
        const deltas: number[][] = [];
        let prevX = cx;
        let prevY = cy - r;
        for (let i = 1; i <= steps; i++) {
          const theta = -Math.PI / 2 - (Math.PI * i) / steps;
          const nx = cx + r * Math.cos(theta);
          const ny = cy + r * Math.sin(theta);
          deltas.push([nx - prevX, ny - prevY]);
          prevX = nx;
          prevY = ny;
        }
        deltas.push([0, -2 * r]);
        doc.setFillColor(rgb[0], rgb[1], rgb[2]);
        doc.lines(deltas, cx, cy - r, [1, 1], 'F', true);

        // Outer stroke + center vertical line
        doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
        doc.setLineWidth(0.28);
        doc.circle(cx, cy, r, 'S');
        doc.line(cx, cy - r, cx, cy + r);
      };

      // 1. North Compass in top-right of drawing canvas
      const compX = etiketX - 11;
      const compY = m + 13;
      const northRad = ((targetSheet.northAngle || 0) * Math.PI) / 180;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(0, 0, 0);
      doc.text(targetSheet.northLabel || 'U', compX, compY - 5.5, { align: 'center' });
      const rotPt = (dx: number, dy: number): [number, number] => [
        compX + dx * Math.cos(northRad) - dy * Math.sin(northRad),
        compY + dx * Math.sin(northRad) + dy * Math.cos(northRad),
      ];
      const [ntx, nty] = rotPt(0, -4.2);
      const [nbx, nby] = rotPt(0, 4.2);
      const [nlx, nly] = rotPt(-3.2, 0);
      const [nrx, nry] = rotPt(3.2, 0);
      const [c1x, c1y] = rotPt(-0.9, -0.9);
      const [c2x, c2y] = rotPt(0.9, -0.9);
      const [c3x, c3y] = rotPt(0.9, 0.9);
      const [c4x, c4y] = rotPt(-0.9, 0.9);
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.25);
      doc.setFillColor(0, 0, 0);
      doc.triangle(ntx, nty, c1x, c1y, compX, compY, 'F');
      doc.triangle(compX, compY, c3x, c3y, nbx, nby, 'F');
      doc.lines(
        [
          [c2x - ntx, c2y - nty],
          [nrx - c2x, nry - c2y],
          [c3x - nrx, c3y - nry],
          [nbx - c3x, nby - c3y],
          [c4x - nbx, c4y - nby],
          [nlx - c4x, nly - c4y],
          [c1x - nlx, c1y - nly],
        ],
        ntx,
        nty,
        [1, 1],
        'S',
        true
      );

      // 1b. Clean Solid Gray Road Corridors (Bentangan Garis Jalan)
      for (const road of targetSheet.roads || []) {
        if (!road.points || road.points.length < 2) continue;
        const ptsToDraw =
          road.smoothCurve !== false && road.points.length >= 3
            ? sampleSmoothPolyline(road.points, 8)
            : road.points;
        const rWidthMm = Math.max(2.2, mapLen(road.width || 24));
        const hasBorder = road.borderColor !== 'none';
        const edgeRgb = hexToRgb(road.borderColor || '#94A3B8');
        const fillRgb = hexToRgb(road.color || '#CBD5E1');

        doc.setLineCap('round');
        doc.setLineJoin('round');

        // Subtle outer road edge stroke
        if (hasBorder) {
          doc.setDrawColor(edgeRgb[0], edgeRgb[1], edgeRgb[2]);
          doc.setLineWidth(rWidthMm + 0.35);
          for (let i = 1; i < ptsToDraw.length; i++) {
            doc.line(
              mapX(ptsToDraw[i - 1].x),
              mapY(ptsToDraw[i - 1].y),
              mapX(ptsToDraw[i].x),
              mapY(ptsToDraw[i].y)
            );
          }
        }

        // Clean inner gray road fill stroke (no dashed centerline)
        doc.setDrawColor(fillRgb[0], fillRgb[1], fillRgb[2]);
        doc.setLineWidth(rWidthMm);
        for (let i = 1; i < ptsToDraw.length; i++) {
          doc.line(
            mapX(ptsToDraw[i - 1].x),
            mapY(ptsToDraw[i - 1].y),
            mapX(ptsToDraw[i].x),
            mapY(ptsToDraw[i].y)
          );
        }
        doc.setLineCap('butt');
      }

      // 2. Lines (Cables SUTM & SUTR)
      for (const line of targetSheet.lines) {
        const rgb = hexToRgb(WORK_STATUS_COLORS[line.workStatus]);
        const x1 = mapX(line.x1);
        const y1 = mapY(line.y1);
        const x2 = mapX(line.x2);
        const y2 = mapY(line.y2);
        doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
        doc.setLineWidth(0.35);

        if (line.kind === 'sutm') {
          // Dash-dot pattern drawn cleanly
          const dx = x2 - x1;
          const dy = y2 - y1;
          const total = Math.hypot(dx, dy);
          if (total > 0.1) {
            const ux = dx / total;
            const uy = dy / total;
            let pos = 0;
            const pattern = [2.6, 1.0, 0.45, 1.0];
            let pIdx = 0;
            while (pos < total) {
              const seg = Math.min(pattern[pIdx], total - pos);
              if (pIdx % 2 === 0) {
                doc.line(x1 + ux * pos, y1 + uy * pos, x1 + ux * (pos + seg), y1 + uy * (pos + seg));
              }
              pos += seg;
              pIdx = (pIdx + 1) % pattern.length;
            }
          }
        } else {
          doc.line(x1, y1, x2, y2);
        }

        if (line.label || line.lengthMeters) {
          const dx = x2 - x1;
          const dy = y2 - y1;
          const dist = Math.hypot(dx, dy) || 1;
          const nx = -dy / dist;
          const ny = dx / dist;
          const midX = (x1 + x2) / 2 + nx * 2.2;
          const midY = (y1 + y2) / 2 + ny * 2.2;
          const txt = [line.label, line.lengthMeters ? `${line.lengthMeters} m` : '']
            .filter(Boolean)
            .join(' ');
          if (txt) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(5.8);
            doc.setTextColor(rgb[0], rgb[1], rgb[2]);
            doc.text(txt, midX, midY, { align: 'center' });
          }
        }
      }

      // 3. Stays (Topang Tarik, Topang Tekan & Kontramast)
      for (const stay of targetSheet.stays) {
        const rgb = hexToRgb(WORK_STATUS_COLORS[stay.workStatus]);
        const sx = mapX(stay.x);
        const sy = mapY(stay.y);
        const rad = (stay.angleDeg * Math.PI) / 180;
        const len = mapLen(stay.length || 32);
        const ex = sx + Math.cos(rad) * len;
        const ey = sy + Math.sin(rad) * len;

        doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
        doc.setFillColor(rgb[0], rgb[1], rgb[2]);
        doc.setLineWidth(0.28);

        if (stay.kind === 'kontramast') {
          const px = -Math.sin(rad);
          const py = Math.cos(rad);
          const endLen = Math.max(0.5, len - 1.4);
          const lineEx = sx + Math.cos(rad) * endLen;
          const lineEy = sy + Math.sin(rad) * endLen;
          doc.line(sx, sy, lineEx, lineEy);
          // Cross tick at midpoint
          const mx = (sx + lineEx) / 2;
          const my = (sy + lineEy) / 2;
          doc.line(mx - px * 0.9, my - py * 0.9, mx + px * 0.9, my + py * 0.9);
          // Auxiliary stub mast circle + perpendicular anchor bar
          doc.setFillColor(255, 255, 255);
          doc.circle(ex, ey, 1.15, 'FD');
          doc.setFillColor(rgb[0], rgb[1], rgb[2]);
          doc.circle(ex, ey, 0.35, 'F');
          const barX = ex + Math.cos(rad) * 1.45;
          const barY = ey + Math.sin(rad) * 1.45;
          doc.setLineWidth(0.32);
          doc.line(barX - px * 1.8, barY - py * 1.8, barX + px * 1.8, barY + py * 1.8);
        } else if (stay.kind === 'topang-tekan') {
          const tipOffset = stay.nodeId ? 2.2 : 1.45;
          const tx = sx + Math.cos(rad) * tipOffset;
          const ty = sy + Math.sin(rad) * tipOffset;
          const lsx = sx + Math.cos(rad) * (tipOffset + 1.4);
          const lsy = sy + Math.sin(rad) * (tipOffset + 1.4);
          if (!stay.nodeId) {
            doc.setFillColor(255, 255, 255);
            doc.circle(sx, sy, 1.15, 'FD');
          }
          doc.setFillColor(rgb[0], rgb[1], rgb[2]);
          doc.line(lsx, lsy, ex, ey);
          const headLen = 2.0;
          const revRad = rad + Math.PI;
          const a1 = revRad + Math.PI * 0.82;
          const a2 = revRad - Math.PI * 0.82;
          doc.triangle(
            tx,
            ty,
            tx + Math.cos(a1) * headLen,
            ty + Math.sin(a1) * headLen,
            tx + Math.cos(a2) * headLen,
            ty + Math.sin(a2) * headLen,
            'F'
          );
        } else {
          const baseOffset = stay.nodeId ? 1.85 : 1.15;
          const lsx = sx + Math.cos(rad) * baseOffset;
          const lsy = sy + Math.sin(rad) * baseOffset;
          if (!stay.nodeId) {
            doc.setFillColor(255, 255, 255);
            doc.circle(sx, sy, 1.15, 'FD');
          }
          doc.setFillColor(rgb[0], rgb[1], rgb[2]);
          doc.line(lsx, lsy, ex, ey);
          // Arrowhead at outer end pointing away from pole/circle
          const headLen = 2.0;
          const a1 = rad + Math.PI * 0.82;
          const a2 = rad - Math.PI * 0.82;
          doc.triangle(
            ex,
            ey,
            ex + Math.cos(a1) * headLen,
            ey + Math.sin(a1) * headLen,
            ex + Math.cos(a2) * headLen,
            ey + Math.sin(a2) * headLen,
            'F'
          );
        }
      }

      // 4. Nodes (Poles, Gardu, Bangunan, Cubicle, Proteksi, Grounding, Callouts)
      for (const node of targetSheet.nodes) {
        const rgb = hexToRgb(WORK_STATUS_COLORS[node.workStatus]);
        const cx = mapX(node.x);
        const cy = mapY(node.y);
        const r = 1.9;
        const rotRad = ((node.rotationDeg || 0) * Math.PI) / 180;
        const cosR = Math.cos(rotRad);
        const sinR = Math.sin(rotRad);
        const rotPt = (dx: number, dy: number): [number, number] => [
          cx + dx * cosR - dy * sinR,
          cy + dx * sinR + dy * cosR,
        ];
        const drawRotLine = (x1: number, y1: number, x2: number, y2: number) => {
          const [ax, ay] = rotPt(x1, y1);
          const [bx, by] = rotPt(x2, y2);
          doc.line(ax, ay, bx, by);
        };
        const drawRotPolygon = (pts: Array<[number, number]>, style: 'S' | 'F' | 'FD') => {
          if (pts.length < 3) return;
          const tPts = pts.map(([px0, py0]) => rotPt(px0, py0));
          for (let i = 0; i < tPts.length; i++) {
            const pA = tPts[i];
            const pB = tPts[(i + 1) % tPts.length];
            if (style === 'S') {
              doc.line(pA[0], pA[1], pB[0], pB[1]);
            }
          }
          if (style === 'F' || style === 'FD') {
            if (tPts.length === 4) {
              doc.triangle(tPts[0][0], tPts[0][1], tPts[1][0], tPts[1][1], tPts[2][0], tPts[2][1], 'F');
              doc.triangle(tPts[0][0], tPts[0][1], tPts[2][0], tPts[2][1], tPts[3][0], tPts[3][1], 'F');
              if (style === 'FD') {
                for (let i = 0; i < 4; i++) {
                  const pA = tPts[i];
                  const pB = tPts[(i + 1) % 4];
                  doc.line(pA[0], pA[1], pB[0], pB[1]);
                }
              }
            } else if (tPts.length === 3) {
              doc.triangle(tPts[0][0], tPts[0][1], tPts[1][0], tPts[1][1], tPts[2][0], tPts[2][1], style);
            }
          }
        };

        // Grounding symbol if enabled
        if (node.hasGrounding) {
          const dir = node.groundingDir || 'bottom';
          let gx = cx;
          let gy = cy;
          let ux = 0;
          let uy = 1;
          if (dir === 'left') {
            ux = -1;
            uy = 0;
          } else if (dir === 'right') {
            ux = 1;
            uy = 0;
          } else if (dir === 'top') {
            ux = 0;
            uy = -1;
          }
          const px = -uy;
          const py = ux;
          gx = cx + ux * 2.1;
          gy = cy + uy * 2.1;
          const endX = cx + ux * 5.0;
          const endY = cy + uy * 5.0;
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setLineWidth(0.22);
          doc.line(gx, gy, endX, endY);
          const bars = [1.6, 1.1, 0.6];
          bars.forEach((bw, idx) => {
            const bx = endX + ux * (idx * 0.75);
            const by = endY + uy * (idx * 0.75);
            doc.line(bx - px * bw, by - py * bw, bx + px * bw, by + py * bw);
          });
        }

        // Pole/Gardu/Equipment Symbol
        if (node.kind === 'tiang-tm') {
          doc.setFillColor(rgb[0], rgb[1], rgb[2]);
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.circle(cx, cy, r, 'FD');
        } else if (node.kind === 'tiang-tr') {
          drawHalfFilledCirclePdf(cx, cy, r, rgb);
        } else if (node.kind === 'gardu-cantol') {
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setFillColor(255, 255, 255);
          doc.setLineWidth(0.28);
          doc.triangle(cx, cy - 2.6, cx - 1.6, cy - 0.5, cx + 1.6, cy - 0.5, 'FD');
          doc.line(cx - 1.4, cy - 0.5, cx - 1.4, cy + 2.3);
          doc.line(cx + 1.4, cy - 0.5, cx + 1.4, cy + 2.3);
          doc.circle(cx, cy + 0.9, 1.2, 'FD');
        } else if (node.kind === 'gardu-portal') {
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setFillColor(255, 255, 255);
          doc.setLineWidth(0.28);
          doc.line(cx - 3.4, cy - 1.8, cx - 3.4, cy + 1.8);
          doc.circle(cx - 2.45, cy, 0.75, 'FD');
          doc.rect(cx - 1.4, cy - 1.4, 2.8, 2.8, 'FD');
          doc.circle(cx + 2.45, cy, 0.75, 'FD');
          doc.line(cx + 3.4, cy - 1.8, cx + 3.4, cy + 1.8);
        } else if (node.kind === 'bangunan') {
          const bw = mapLen(node.width || 56);
          const bh = mapLen(node.height || 36);
          const hw = bw / 2;
          const hh = bh / 2;
          doc.setFillColor(248, 250, 252);
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setLineWidth(0.32);
          drawRotPolygon(
            [
              [-hw, -hh],
              [hw, -hh],
              [hw, hh],
              [-hw, hh],
            ],
            'FD'
          );
          doc.setLineWidth(0.14);
          doc.setDrawColor(148, 163, 184);
          drawRotLine(-hw, -hh + bh * 0.35, -hw + bw * 0.25, -hh);
          drawRotLine(hw - bw * 0.25, hh, hw, hh - bh * 0.35);
          if (node.code) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(5.4);
            doc.setTextColor(rgb[0], rgb[1], rgb[2]);
            doc.text(node.code.slice(0, 14), cx, cy + 0.7, { align: 'center' });
          }
        } else if (node.kind === 'power-house') {
          const bw = mapLen(node.width || 62);
          const bh = mapLen(node.height || 40);
          const hw = bw / 2;
          const hh = bh / 2;
          doc.setFillColor(241, 245, 249);
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setLineWidth(0.36);
          drawRotPolygon(
            [
              [-hw, -hh],
              [hw, -hh],
              [hw, hh],
              [-hw, hh],
            ],
            'FD'
          );
          doc.setLineWidth(0.18);
          drawRotPolygon(
            [
              [-hw + 0.75, -hh + 0.75],
              [hw - 0.75, -hh + 0.75],
              [hw - 0.75, hh - 0.75],
              [-hw + 0.75, hh - 0.75],
            ],
            'S'
          );
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(5.8);
          doc.setTextColor(rgb[0], rgb[1], rgb[2]);
          doc.text((node.code || 'PH').slice(0, 12), cx, cy + 0.8, { align: 'center' });
        } else if (node.kind === 'cubicle-incoming' || node.kind === 'cubicle-outgoing') {
          const isIncoming = node.kind === 'cubicle-incoming';
          doc.setFillColor(255, 255, 255);
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setLineWidth(0.28);
          drawRotPolygon(
            [
              [-2.2, -2.2],
              [2.2, -2.2],
              [2.2, 2.2],
              [-2.2, 2.2],
            ],
            'FD'
          );
          drawRotLine(-3.4, 0, -1.1, 0);
          drawRotLine(1.1, 0, 3.4, 0);
          drawRotLine(-1.1, 0, 1.0, -1.1);
          doc.setFillColor(rgb[0], rgb[1], rgb[2]);
          if (isIncoming) {
            drawRotPolygon(
              [
                [-1.3, 0],
                [-2.5, -0.7],
                [-2.5, 0.7],
              ],
              'F'
            );
          } else {
            drawRotPolygon(
              [
                [3.4, 0],
                [2.2, -0.7],
                [2.2, 0.7],
              ],
              'F'
            );
          }
        } else if (node.kind === 'pmcb') {
          doc.setFillColor(255, 255, 255);
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setLineWidth(0.28);
          drawRotPolygon(
            [
              [-2.3, -2.3],
              [2.3, -2.3],
              [2.3, 2.3],
              [-2.3, 2.3],
            ],
            'FD'
          );
          doc.setFillColor(rgb[0], rgb[1], rgb[2]);
          drawRotPolygon(
            [
              [-1.1, -1.1],
              [1.1, -1.1],
              [1.1, 1.1],
              [-1.1, 1.1],
            ],
            'F'
          );
          drawRotLine(-3.5, 0, -2.3, 0);
          drawRotLine(2.3, 0, 3.5, 0);
        } else if (node.kind === 'lbs') {
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setLineWidth(0.28);
          drawRotLine(-3.5, 0, -1.5, 0);
          drawRotLine(1.5, 0, 3.5, 0);
          drawRotLine(-1.3, 0, 1.3, -1.4);
          const [c1x, c1y] = rotPt(-1.4, 0);
          const [c2x, c2y] = rotPt(1.4, 0);
          doc.setFillColor(rgb[0], rgb[1], rgb[2]);
          doc.circle(c2x, c2y, 0.6, 'F');
          doc.setFillColor(255, 255, 255);
          doc.circle(c1x, c1y, 0.5, 'FD');
        } else if (node.kind === 'fco') {
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setLineWidth(0.28);
          drawRotLine(-3.5, 0, -1.4, 0);
          drawRotLine(1.4, 0, 3.5, 0);
          drawRotLine(-1.4, 0.5, 1.4, -1.2);
          doc.setFillColor(255, 255, 255);
          drawRotPolygon(
            [
              [-0.8, -0.75],
              [0.8, -0.75],
              [0.8, 0.15],
              [-0.8, 0.15],
            ],
            'FD'
          );
          const [t1x, t1y] = rotPt(-1.4, 0);
          const [t2x, t2y] = rotPt(1.4, 0);
          doc.circle(t1x, t1y, 0.42, 'FD');
          doc.circle(t2x, t2y, 0.42, 'FD');
        } else if (node.kind === 'arrester') {
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setLineWidth(0.28);
          drawRotLine(0, -3.5, 0, -1.6);
          drawRotPolygon(
            [
              [-1.1, -1.6],
              [1.1, -1.6],
              [1.1, 1.3],
              [-1.1, 1.3],
            ],
            'S'
          );
          drawRotLine(-0.5, -1.0, 0.5, -0.4);
          drawRotLine(0.5, -0.4, -0.5, 0.2);
          drawRotLine(-0.5, 0.2, 0.5, 0.8);
          drawRotLine(0, 1.3, 0, 2.5);
          drawRotLine(-1.1, 2.5, 1.1, 2.5);
          drawRotLine(-0.7, 3.0, 0.7, 3.0);
        } else if (node.kind === 'recloser') {
          doc.setFillColor(255, 255, 255);
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setLineWidth(0.28);
          drawRotPolygon(
            [
              [-2.3, -2.3],
              [2.3, -2.3],
              [2.3, 2.3],
              [-2.3, 2.3],
            ],
            'FD'
          );
          doc.circle(cx, cy, 1.5, 'FD');
          drawRotLine(-3.5, 0, -2.3, 0);
          drawRotLine(2.3, 0, 3.5, 0);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(4.5);
          doc.setTextColor(rgb[0], rgb[1], rgb[2]);
          doc.text('R', cx, cy + 0.65, { align: 'center' });
        } else if (node.kind === 'ds') {
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setLineWidth(0.28);
          drawRotLine(-3.5, 0, -1.4, 0);
          drawRotLine(1.4, 0, 3.5, 0);
          drawRotLine(1.4, -0.9, 1.4, 0.9);
          drawRotLine(-1.4, 0, 1.3, -1.6);
          const [d1x, d1y] = rotPt(-1.4, 0);
          doc.setFillColor(255, 255, 255);
          doc.circle(d1x, d1y, 0.45, 'FD');
        }

        // Callout (Circular Balon OR Rectangular Pill)
        const isStructNode = node.kind === 'bangunan' || node.kind === 'power-house';
        const hasCalloutContent = isStructNode
          ? Boolean(node.poleIndex || node.poleTotal || node.balloonBottomText)
          : Boolean(node.code || node.poleIndex || node.poleTotal || node.balloonBottomText);
        if (hasCalloutContent) {
          const effectiveStyle = node.calloutStyle || targetSheet.defaultCalloutStyle || 'kotak';
          const cScale = Math.max(0.55, Math.min(1.2, targetSheet.calloutScale || 1));
          const boxCx = mapX(node.x + (node.calloutDx ?? (effectiveStyle === 'balon' ? 0 : 28)));
          const boxCy = mapY(node.y + (node.calloutDy ?? (effectiveStyle === 'balon' ? -35 : 0)));

          if (effectiveStyle === 'balon') {
            const br = 4.0 * cScale;
            const bRgb = hexToRgb(node.balloonColor || '#B91C1C');
            // Subtle leader line
            doc.setDrawColor(bRgb[0], bRgb[1], bRgb[2]);
            doc.setLineWidth(0.2);
            doc.line(cx, cy, boxCx, boxCy);

            // Balloon Circle
            doc.setFillColor(255, 255, 255);
            doc.setDrawColor(bRgb[0], bRgb[1], bRgb[2]);
            doc.setLineWidth(0.32 * cScale);
            doc.circle(boxCx, boxCy, br, 'FD');

            // Horizontal middle divider & Top vertical divider
            doc.setLineWidth(0.25 * cScale);
            doc.line(boxCx - br, boxCy, boxCx + br, boxCy);
            doc.line(boxCx, boxCy - br, boxCx, boxCy);

            doc.setFont('helvetica', 'bold');
            doc.setFontSize(Math.max(3.6, 5.4 * cScale));
            doc.setTextColor(15, 23, 42);
            const leftVal = (node.poleIndex || node.code || '').slice(0, 4);
            const rightVal = (node.poleTotal || '12').slice(0, 4);
            doc.text(leftVal, boxCx - br * 0.45, boxCy - 0.9 * cScale, { align: 'center' });
            doc.setFont('helvetica', 'normal');
            doc.text(rightVal, boxCx + br * 0.45, boxCy - 0.9 * cScale, { align: 'center' });

            if (node.balloonBottomText) {
              doc.setFontSize(Math.max(3.2, 4.4 * cScale));
              doc.text(node.balloonBottomText.slice(0, 8), boxCx, boxCy + 2.4 * cScale, {
                align: 'center',
              });
            }
          } else {
            const hasParts = Boolean(node.poleIndex || node.poleTotal);
            const pillW = (hasParts ? 11.4 : 6.6) * cScale;
            const pillH = 4.0 * cScale;
            const rx = boxCx - pillW / 2;
            const ry = boxCy - pillH / 2;

            doc.setFillColor(255, 255, 255);
            doc.setDrawColor(0, 0, 0);
            doc.setLineWidth(0.22);
            doc.roundedRect(rx, ry, pillW, pillH, 1.3 * cScale, 1.3 * cScale, 'FD');

            doc.setFont('helvetica', 'normal');
            doc.setFontSize(Math.max(3.5, 5.2 * cScale));
            doc.setTextColor(0, 0, 0);

            if (hasParts) {
              const c1 = rx + 5.2 * cScale;
              const c2 = rx + 8.1 * cScale;
              doc.line(c1, ry, c1, ry + pillH);
              doc.line(c2, ry, c2, ry + pillH);
              doc.text((node.code || '').slice(0, 6), rx + 2.6 * cScale, boxCy + 0.7 * cScale, {
                align: 'center',
              });
              doc.text((node.poleIndex || '').slice(0, 3), rx + 6.65 * cScale, boxCy + 0.7 * cScale, {
                align: 'center',
              });
              doc.text((node.poleTotal || '').slice(0, 3), rx + 9.75 * cScale, boxCy + 0.7 * cScale, {
                align: 'center',
              });
            } else {
              doc.text((node.code || '').slice(0, 8), boxCx, boxCy + 0.7 * cScale, {
                align: 'center',
              });
            }
          }
        }

        // Attached Pole Accessories (FCO, Arrester, etc.) & Material Tag in PDF
        const nodeAccessories = node.accessories || [];
        const hasFcoAcc = nodeAccessories.includes('FCO') && node.kind !== 'fco';
        const hasLaAcc = nodeAccessories.includes('Arrester') && node.kind !== 'arrester';
        if (hasFcoAcc) {
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setFillColor(255, 255, 255);
          doc.setLineWidth(0.22);
          doc.line(cx + 1.8, cy - 1.2, cx + 3.8, cy - 1.2);
          doc.line(cx + 2.2, cy - 1.0, cx + 3.8, cy - 2.3);
          doc.rect(cx + 2.4, cy - 2.0, 1.1, 0.65, 'FD');
        }
        if (hasLaAcc) {
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setFillColor(255, 255, 255);
          doc.setLineWidth(0.22);
          doc.line(cx - 2.9, cy - 2.3, cx - 2.9, cy - 1.5);
          doc.rect(cx - 3.6, cy - 1.5, 1.4, 1.7, 'FD');
          doc.line(cx - 2.9, cy + 0.2, cx - 2.9, cy + 1.0);
          doc.line(cx - 3.6, cy + 1.0, cx - 2.2, cy + 1.0);
        }

        const accSummary = [
          ...nodeAccessories.map((a) =>
            a === 'Arrester'
              ? 'LA'
              : a === 'Isolator Tumpu'
                ? 'Iso.Tumpu'
                : a === 'Isolator Tarik'
                  ? 'Iso.Tarik'
                  : a === 'Travers / Cross Arm'
                    ? 'Travers'
                    : a
          ),
          ...(node.materialNotes?.trim() ? [node.materialNotes.trim()] : []),
        ]
          .join(' • ')
          .slice(0, 32);

        const effStyleForTag = node.calloutStyle || targetSheet.defaultCalloutStyle || 'kotak';
        const cDyForTag = node.calloutDy ?? (effStyleForTag === 'balon' ? -35 : 0);
        const tagOffsetY = cDyForTag >= 0 ? -5.2 : 5.4;

        if (accSummary) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(4.2);
          const tagW = Math.max(8, Math.min(26, accSummary.length * 1.1 + 2.5));
          doc.setFillColor(236, 253, 245);
          doc.setDrawColor(16, 185, 129);
          doc.setLineWidth(0.18);
          doc.roundedRect(cx - tagW / 2, cy + tagOffsetY - 1.6, tagW, 2.5, 0.7, 0.7, 'FD');
          doc.setTextColor(6, 95, 70);
          doc.text(accSummary, cx, cy + tagOffsetY + 0.15, { align: 'center' });
        }

        if (showCoordsOnCanvas && node.lat !== undefined && node.lng !== undefined) {
          const coordTxt = `${node.lat.toFixed(5)}, ${node.lng.toFixed(5)}`;
          const coordY = accSummary ? cy + tagOffsetY + 2.8 : cy + tagOffsetY + 0.4;
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(3.8);
          doc.setTextColor(30, 41, 59);
          doc.text(coordTxt, cx, coordY, { align: 'center' });
        }
      }

      // 5. Text Annotations
      for (const ann of targetSheet.annotations) {
        const rgb = hexToRgb(ann.color || '#0F172A');
        doc.setFont('helvetica', ann.bold !== false ? 'bold' : 'normal');
        doc.setFontSize(Math.max(5.5, (ann.fontSize || 14) * 0.45));
        doc.setTextColor(rgb[0], rgb[1], rgb[2]);
        const lines = (ann.text || '').split('\n');
        const ax = mapX(ann.x);
        const ay = mapY(ann.y);
        lines.forEach((line, idx) => {
          doc.text(line, ax, ay + idx * 3.6);
        });
      }

      // 5b. Graphic Scale Bar in Bottom-Left of PDF Drawing Canvas
      const pdfScaleInfo = computeSheetScaleInfo(
        targetSheet,
        targetSheet.mapAnchor?.enabled ? targetSheet.mapAnchor : null,
        canvasBoxSize
      );
      const sbX = m + 5;
      const sbY = m + frameH - 8.5;
      const sbW = Math.max(14, Math.min(44, mapLen(pdfScaleInfo.barSvgPx)));
      const sbSegW = sbW / 4;

      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.2);
      doc.roundedRect(sbX - 2, sbY - 5.2, Math.max(25, sbW + 8), 9.6, 0.8, 0.8, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.6);
      doc.setTextColor(15, 23, 42);
      doc.text(`SKALA ${pdfScaleInfo.label}`, sbX, sbY - 2.1);

      for (let sIdx = 0; sIdx < 4; sIdx++) {
        if (sIdx % 2 === 0) doc.setFillColor(15, 23, 42);
        else doc.setFillColor(255, 255, 255);
        doc.setDrawColor(15, 23, 42);
        doc.setLineWidth(0.2);
        doc.rect(sbX + sIdx * sbSegW, sbY - 1.0, sbSegW, 1.8, 'FD');
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(4.6);
      doc.setTextColor(51, 65, 85);
      doc.text('0', sbX, sbY + 3.1, { align: 'center' });
      doc.text(`${Math.round(pdfScaleInfo.barMeters / 2)}m`, sbX + sbW / 2, sbY + 3.1, {
        align: 'center',
      });
      doc.text(`${pdfScaleInfo.barMeters} m`, sbX + sbW, sbY + 3.1, { align: 'center' });

      // 6. Right Side Etiket / Title Block
      let ey = m;
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.32);

      // Company Header Box (33mm tall)
      const compBoxH = 33;
      doc.rect(etiketX, ey, etiketW, compBoxH, 'S');
      if (targetSheet.showLogo !== false) {
        const logoDataUrl = await loadImageDataUrl(companyLogoPng);
        if (logoDataUrl) {
          doc.addImage(logoDataUrl, 'PNG', etiketX + (etiketW - 22) / 2, ey + 2.2, 22, 15.5);
        }
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(0, 0, 0);
      doc.text(targetSheet.companyName || 'PT. SAPTA MANUNGGAL KARYA', etiketX + etiketW / 2, ey + 23.8, {
        align: 'center',
        maxWidth: etiketW - 4,
      });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.2);
      doc.text(targetSheet.companyAddress || '', etiketX + etiketW / 2, ey + 27.6, {
        align: 'center',
        maxWidth: etiketW - 4,
      });
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.text(targetSheet.companyCity || '', etiketX + etiketW / 2, ey + 31.2, {
        align: 'center',
      });
      ey += compBoxH;

      // Etiket Rows (JUDUL GAMBAR, LOKASI, DIGAMBAR OLEH, DIPERIKSA OLEH, DISETUJUI OLEH, TANGGAL, SKALA)
      const fields: Array<{ label: string; value: string; h: number }> = [
        { label: 'JUDUL GAMBAR', value: targetSheet.drawingTitle || '', h: 14.5 },
        { label: 'LOKASI', value: targetSheet.locationName || '', h: 14.5 },
        { label: 'DIGAMBAR OLEH', value: targetSheet.drawnBy || '', h: 14.5 },
        { label: 'DIPERIKSA OLEH', value: targetSheet.checkedBy || '', h: 14.5 },
        { label: 'DISETUJUI OLEH', value: targetSheet.approvedBy || '', h: 14.5 },
        { label: 'TANGGAL', value: targetSheet.drawingDate || '', h: 10.5 },
        { label: 'SKALA', value: pdfScaleInfo.label, h: 9.5 },
      ];

      for (const f of fields) {
        doc.rect(etiketX, ey, etiketW, f.h, 'S');
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(5.4);
        doc.setTextColor(40, 40, 40);
        doc.text(f.label, etiketX + 1.5, ey + 3.0);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.8);
        doc.setTextColor(0, 0, 0);
        if (f.value) {
          doc.text(f.value, etiketX + etiketW / 2, ey + f.h - 2.6, {
            align: 'center',
            maxWidth: etiketW - 4,
          });
        }
        ey += f.h;
      }

      // Legend Header & Body (remaining height)
      const remH = m + frameH - ey;
      doc.rect(etiketX, ey, etiketW, remH, 'S');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(0, 0, 0);
      doc.text('KETERANGAN GAMBAR', etiketX + etiketW / 2, ey + 4.5, { align: 'center' });
      doc.line(etiketX + 8, ey + 5.3, etiketX + etiketW - 8, ey + 5.3);

      const sortedLegend = [...targetSheet.legendItems].sort((a, b) => a.order - b.order);
      const legTop = ey + 7.5;
      const legAvailH = Math.max(20, remH - 9);
      const rowStep = Math.min(5.2, legAvailH / Math.max(1, sortedLegend.length));
      const legFontSize = rowStep < 4.1 ? 4.8 : rowStep < 4.7 ? 5.3 : 5.8;

      sortedLegend.forEach((leg, idx) => {
        const ry = legTop + idx * rowStep + 2.2;
        const iconCx = etiketX + 5.5;
        const rgb = hexToRgb(leg.color || '#000000');

        if (leg.symbolType === 'color-box') {
          doc.setFillColor(rgb[0], rgb[1], rgb[2]);
          doc.setDrawColor(0, 0, 0);
          doc.setLineWidth(0.15);
          doc.rect(iconCx - 1.8, ry - 1.8, 3.6, 3.2, 'FD');
        } else if (leg.symbolType === 'tiang-tm') {
          doc.setFillColor(rgb[0], rgb[1], rgb[2]);
          doc.circle(iconCx, ry - 0.3, 1.5, 'F');
        } else if (leg.symbolType === 'tiang-tr') {
          drawHalfFilledCirclePdf(iconCx, ry - 0.3, 1.5, rgb);
        } else if (leg.symbolType === 'kabel-sutm') {
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setLineWidth(0.3);
          doc.line(iconCx - 3, ry - 0.3, iconCx - 1.1, ry - 0.3);
          doc.line(iconCx - 0.4, ry - 0.3, iconCx + 0.1, ry - 0.3);
          doc.line(iconCx + 0.8, ry - 0.3, iconCx + 3, ry - 0.3);
        } else if (leg.symbolType === 'kabel-sutr') {
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setLineWidth(0.35);
          doc.line(iconCx - 3, ry - 0.3, iconCx + 3, ry - 0.3);
        } else if (leg.symbolType === 'gardu-cantol') {
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setLineWidth(0.24);
          doc.triangle(iconCx, ry - 2.0, iconCx - 1.15, ry - 0.4, iconCx + 1.15, ry - 0.4, 'S');
          doc.line(iconCx - 1.0, ry - 0.4, iconCx - 1.0, ry + 1.6);
          doc.line(iconCx + 1.0, ry - 0.4, iconCx + 1.0, ry + 1.6);
          doc.circle(iconCx, ry + 0.6, 0.85, 'S');
        } else if (leg.symbolType === 'gardu-portal') {
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setLineWidth(0.24);
          doc.line(iconCx - 2.9, ry - 1.5, iconCx - 2.9, ry + 0.9);
          doc.circle(iconCx - 2.1, ry - 0.3, 0.62, 'S');
          doc.rect(iconCx - 1.2, ry - 1.4, 2.4, 2.2, 'S');
          doc.circle(iconCx + 2.1, ry - 0.3, 0.62, 'S');
          doc.line(iconCx + 2.9, ry - 1.5, iconCx + 2.9, ry + 0.9);
        } else if (leg.symbolType === 'bangunan') {
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setFillColor(248, 250, 252);
          doc.setLineWidth(0.24);
          doc.rect(iconCx - 2.6, ry - 1.6, 5.2, 2.6, 'FD');
          doc.setLineWidth(0.14);
          doc.line(iconCx - 2.6, ry - 0.5, iconCx - 1.2, ry - 1.6);
          doc.line(iconCx + 1.2, ry + 1.0, iconCx + 2.6, ry - 0.1);
        } else if (leg.symbolType === 'power-house') {
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setFillColor(241, 245, 249);
          doc.setLineWidth(0.26);
          doc.rect(iconCx - 2.6, ry - 1.6, 5.2, 2.6, 'FD');
          doc.setLineWidth(0.14);
          doc.rect(iconCx - 2.0, ry - 1.1, 4.0, 1.6, 'S');
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(3.6);
          doc.setTextColor(rgb[0], rgb[1], rgb[2]);
          doc.text('PH', iconCx, ry + 0.1, { align: 'center' });
        } else if (leg.symbolType === 'cubicle-incoming') {
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setFillColor(rgb[0], rgb[1], rgb[2]);
          doc.setLineWidth(0.22);
          doc.rect(iconCx - 1.6, ry - 1.7, 3.2, 2.8, 'S');
          doc.line(iconCx - 2.9, ry - 0.3, iconCx - 1.6, ry - 0.3);
          doc.line(iconCx + 1.6, ry - 0.3, iconCx + 2.9, ry - 0.3);
          doc.triangle(iconCx - 0.7, ry - 0.3, iconCx - 1.9, ry - 0.9, iconCx - 1.9, ry + 0.3, 'F');
        } else if (leg.symbolType === 'cubicle-outgoing') {
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setFillColor(rgb[0], rgb[1], rgb[2]);
          doc.setLineWidth(0.22);
          doc.rect(iconCx - 1.6, ry - 1.7, 3.2, 2.8, 'S');
          doc.line(iconCx - 2.9, ry - 0.3, iconCx - 1.6, ry - 0.3);
          doc.line(iconCx + 1.6, ry - 0.3, iconCx + 2.9, ry - 0.3);
          doc.triangle(iconCx + 3.0, ry - 0.3, iconCx + 1.8, ry - 0.9, iconCx + 1.8, ry + 0.3, 'F');
        } else if (leg.symbolType === 'pmcb') {
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setFillColor(rgb[0], rgb[1], rgb[2]);
          doc.setLineWidth(0.22);
          doc.rect(iconCx - 1.6, ry - 1.7, 3.2, 2.8, 'S');
          doc.rect(iconCx - 0.8, ry - 1.0, 1.6, 1.4, 'F');
          doc.line(iconCx - 2.9, ry - 0.3, iconCx - 1.6, ry - 0.3);
          doc.line(iconCx + 1.6, ry - 0.3, iconCx + 2.9, ry - 0.3);
        } else if (leg.symbolType === 'lbs') {
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setFillColor(rgb[0], rgb[1], rgb[2]);
          doc.setLineWidth(0.24);
          doc.line(iconCx - 2.9, ry - 0.2, iconCx - 1.2, ry - 0.2);
          doc.line(iconCx + 1.2, ry - 0.2, iconCx + 2.9, ry - 0.2);
          doc.line(iconCx - 1.1, ry - 0.2, iconCx + 1.1, ry - 1.3);
          doc.circle(iconCx + 1.1, ry - 0.2, 0.55, 'F');
        } else if (leg.symbolType === 'fco') {
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setFillColor(255, 255, 255);
          doc.setLineWidth(0.24);
          doc.line(iconCx - 2.9, ry - 0.2, iconCx - 1.2, ry - 0.2);
          doc.line(iconCx + 1.2, ry - 0.2, iconCx + 2.9, ry - 0.2);
          doc.line(iconCx - 1.2, ry + 0.3, iconCx + 1.2, ry - 1.2);
          doc.rect(iconCx - 0.7, ry - 0.85, 1.4, 0.8, 'FD');
        } else if (leg.symbolType === 'arrester') {
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setLineWidth(0.24);
          doc.line(iconCx, ry - 1.9, iconCx, ry - 1.1);
          doc.rect(iconCx - 0.85, ry - 1.1, 1.7, 1.8, 'S');
          doc.line(iconCx, ry + 0.7, iconCx, ry + 1.4);
          doc.line(iconCx - 0.85, ry + 1.4, iconCx + 0.85, ry + 1.4);
        } else if (leg.symbolType === 'recloser') {
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setFillColor(255, 255, 255);
          doc.setLineWidth(0.22);
          doc.rect(iconCx - 1.6, ry - 1.7, 3.2, 2.8, 'FD');
          doc.circle(iconCx, ry - 0.3, 1.05, 'FD');
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(3.8);
          doc.setTextColor(rgb[0], rgb[1], rgb[2]);
          doc.text('R', iconCx, ry + 0.15, { align: 'center' });
        } else if (leg.symbolType === 'ds') {
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setLineWidth(0.24);
          doc.line(iconCx - 2.9, ry - 0.2, iconCx - 1.2, ry - 0.2);
          doc.line(iconCx + 1.2, ry - 0.2, iconCx + 2.9, ry - 0.2);
          doc.line(iconCx + 1.2, ry - 1.0, iconCx + 1.2, ry + 0.6);
          doc.line(iconCx - 1.2, ry - 0.2, iconCx + 1.0, ry - 1.5);
        } else if (leg.symbolType === 'topang-tarik') {
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setFillColor(rgb[0], rgb[1], rgb[2]);
          doc.setLineWidth(0.25);
          doc.circle(iconCx - 2.1, ry - 0.3, 0.9, 'S');
          doc.line(iconCx - 1.2, ry - 0.3, iconCx + 2.4, ry - 0.3);
          doc.triangle(iconCx + 3.0, ry - 0.3, iconCx + 1.7, ry - 1.0, iconCx + 1.7, ry + 0.4, 'F');
        } else if (leg.symbolType === 'topang-tekan') {
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setFillColor(rgb[0], rgb[1], rgb[2]);
          doc.setLineWidth(0.25);
          doc.line(iconCx - 3.0, ry - 0.3, iconCx - 0.1, ry - 0.3);
          doc.triangle(iconCx + 1.2, ry - 0.3, iconCx - 0.2, ry - 1.0, iconCx - 0.2, ry + 0.4, 'F');
          doc.circle(iconCx + 2.1, ry - 0.3, 0.9, 'S');
        } else if (leg.symbolType === 'kontramast') {
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setFillColor(255, 255, 255);
          doc.setLineWidth(0.24);
          doc.line(iconCx - 2.9, ry - 0.3, iconCx + 1.0, ry - 0.3);
          doc.line(iconCx - 1.0, ry - 0.95, iconCx - 1.0, ry + 0.35);
          doc.circle(iconCx + 1.7, ry - 0.3, 0.85, 'FD');
          doc.line(iconCx + 2.9, ry - 1.4, iconCx + 2.9, ry + 0.8);
        } else {
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setLineWidth(0.25);
          doc.line(iconCx, ry - 1.5, iconCx, ry + 0.2);
          doc.line(iconCx - 1.5, ry + 0.2, iconCx + 1.5, ry + 0.2);
          doc.line(iconCx - 1.0, ry + 0.8, iconCx + 1.0, ry + 0.8);
        }

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(legFontSize);
        doc.setTextColor(0, 0, 0);
        doc.text(leg.label, etiketX + 10.5, ry + 0.4, { maxWidth: etiketW - 12 });
      });

      const cleanSlug = (targetSheet.sheetTitle || 'asbuilt_drawing')
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '');
      await exportPdfCrossPlatform(doc, `${cleanSlug}.pdf`);
      flashNotice('PDF As-Built Drawing berhasil diunduh');
    } catch (err) {
      console.error('Export Asbuilt PDF error:', err);
      flashNotice('Gagal mengekspor PDF. Silakan coba lagi.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  // Selected entity data helpers
  const selectedNode =
    selectedEntity?.type === 'node'
      ? activeSheet?.nodes.find((n) => n.id === selectedEntity.id)
      : undefined;
  const selectedLine =
    selectedEntity?.type === 'line'
      ? activeSheet?.lines.find((l) => l.id === selectedEntity.id)
      : undefined;
  const selectedStay =
    selectedEntity?.type === 'stay'
      ? activeSheet?.stays.find((s) => s.id === selectedEntity.id)
      : undefined;
  const selectedAnn =
    selectedEntity?.type === 'annotation'
      ? activeSheet?.annotations.find((a) => a.id === selectedEntity.id)
      : undefined;
  const selectedRoad =
    selectedEntity?.type === 'road'
      ? (activeSheet?.roads || []).find((r) => r.id === selectedEntity.id)
      : undefined;

  const kmlFileInput = (
    <input
      ref={kmlInputRef}
      type="file"
      accept=".kml,.kmz,.xml"
      onChange={handlePickKmlFile}
      className="hidden"
    />
  );

  const kmlImportModal = kmlPreview && (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
      <form
        onSubmit={handleConfirmKmlImport}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full p-5 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h4 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Upload className="w-4 h-4 text-sky-600" />
              Impor File KML / KMZ ke As-Built Drawing
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-md">
              File: <strong className="text-slate-700 dark:text-slate-200">{kmlPreview.fileName}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setKmlPreview(null)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Parsed Summary Badges */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/60 text-center">
            <div className="text-base font-bold text-sky-700 dark:text-sky-300 tabular-nums">
              {kmlPreview.points.length}
            </div>
            <div className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">
              Titik / Tiang KML
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-center">
            <div className="text-base font-bold text-amber-700 dark:text-amber-300 tabular-nums">
              {kmlPreview.networkLineCount}
            </div>
            <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
              Jalur Jaringan
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center">
            <div className="text-base font-bold text-slate-800 dark:text-slate-200 tabular-nums">
              {kmlPreview.roadCount}
            </div>
            <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
              Jalur Jalan KML
            </div>
          </div>
        </div>

        <div className="px-3 py-2 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="font-semibold text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            Pusat Peta KML: {kmlPreview.centerLat.toFixed(5)}, {kmlPreview.centerLng.toFixed(5)} · Zoom{' '}
            {kmlPreview.suggestedZoom.toFixed(1)}
          </span>
          <span className="text-emerald-700 dark:text-emerald-400 tabular-nums">
            Panjang Jalur: {Math.round(kmlPreview.totalTrackMeters)} m
          </span>
        </div>

        {(kmlPreview.ignoredZeroCount > 0 || kmlPreview.outlierCount > 0) && (
          <div className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-[11px] text-amber-800 dark:text-amber-300 flex items-start gap-2">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
            <span>
              Filter koordinat otomatis:{' '}
              {kmlPreview.ignoredZeroCount > 0 &&
                `${kmlPreview.ignoredZeroCount} koordinat kosong (0,0) diabaikan. `}
              {kmlPreview.outlierCount > 0 &&
                `${kmlPreview.outlierCount} titik jauh di luar klaster utama dikecualikan dari zoom otomatis agar peta tidak terlempar ke laut.`}
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Target Impor
            </label>
            <select
              value={activeSheet ? kmlImportTargetMode : 'new-sheet'}
              onChange={(e) =>
                setKmlImportTargetMode(e.target.value as 'new-sheet' | 'append' | 'replace')
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
            >
              <option value="new-sheet">Buat Sheet Drawing Baru</option>
              {activeSheet && <option value="replace">Ganti Isi Sheet Aktif</option>}
              {activeSheet && <option value="append">Gabung ke Sheet Aktif</option>}
            </select>
          </div>

          {(kmlImportTargetMode === 'new-sheet' || !activeSheet) && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Nama Sheet Baru
              </label>
              <input
                type="text"
                required
                value={kmlNewSheetTitle}
                onChange={(e) => setKmlNewSheetTitle(e.target.value)}
                placeholder="Nama gambar As-Built"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
              />
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Model Label Tiang
            </label>
            <select
              value={kmlCalloutStyle}
              onChange={(e) => setKmlCalloutStyle(e.target.value as AsbuiltCalloutStyle)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
            >
              <option value="balon">Balon Bulat Tiang (No / Tinggi)</option>
              <option value="kotak">Kotak Pil Standar (TR/TM)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Tinggi / Kode Default (Sisi Kanan Balon)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={kmlDefaultHeight}
                onChange={(e) => setKmlDefaultHeight(e.target.value)}
                placeholder="12"
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono tabular-nums"
              />
              <input
                type="color"
                value={kmlBalloonColor}
                onChange={(e) => setKmlBalloonColor(e.target.value)}
                title="Warna Garis Balon"
                className="h-9 w-11 rounded-lg border border-slate-200 cursor-pointer shrink-0"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Jenis Tiang Default
            </label>
            <select
              value={kmlNodeKind}
              onChange={(e) => setKmlNodeKind(e.target.value as AsbuiltNodeKind)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
            >
              {Object.entries(NODE_KIND_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Jenis Kabel &amp; Status Warna
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <select
                value={kmlLineKind}
                onChange={(e) => setKmlLineKind(e.target.value as AsbuiltLineKind)}
                className="px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
              >
                <option value="sutm">SUTM</option>
                <option value="sutr">SUTR</option>
              </select>
              <select
                value={kmlWorkStatus}
                onChange={(e) => setKmlWorkStatus(e.target.value as AsbuiltWorkStatus)}
                className="px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
              >
                <option value="baru">Baru</option>
                <option value="rehab">Rehab</option>
                <option value="bongkar">Bongkar</option>
                <option value="existing">Existing</option>
              </select>
            </div>
          </div>
        </div>

        {/* Auto Options */}
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
          {kmlPreview.totalTrackMeters > 0 && (
            <div className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 font-semibold">
              Estimasi total panjang rute KML/KMZ terdeteksi: {kmlPreview.totalTrackMeters.toLocaleString('id-ID')} meter
            </div>
          )}
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={kmlAutoRoad}
              onChange={(e) => setKmlAutoRoad(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              Buat bentangan garis jalan abu-abu fleksibel otomatis mengikuti rute KML
            </span>
          </label>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={kmlSnapToRoad}
                onChange={(e) => setKmlSnapToRoad(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Selaraskan otomatis koordinat tiang ke garis jalan (Auto-Snap)
              </span>
            </label>
            {kmlSnapToRoad && (
              <select
                value={kmlSnapOffset}
                onChange={(e) => setKmlSnapOffset(Number(e.target.value))}
                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold"
              >
                <option value={0}>Tepat Garis Jalan</option>
                <option value={-10}>Bahu Kiri Jalan</option>
                <option value={10}>Bahu Kanan Jalan</option>
              </select>
            )}
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={kmlAutoSpan}
              onChange={(e) => setKmlAutoSpan(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              Hitung otomatis jarak bentangan antar tiang (meter)
            </span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={kmlPolesFromLines}
              onChange={(e) => setKmlPolesFromLines(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              Ekstrak tiang dari titik belokan garis jika Placemark Point tidak tersedia
            </span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={kmlConnectSeq}
              onChange={(e) => setKmlConnectSeq(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              Sambungkan kabel berurutan antar tiang &amp; hitung jaraknya bila jalur kabel belum ada
            </span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={kmlShowMap}
              onChange={(e) => setKmlShowMap(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span className="font-semibold text-sky-700 dark:text-sky-300">
              Tampilkan peta Google Maps di bawah kanvas (bisa dihilangkan kapan saja)
            </span>
          </label>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => setKmlPreview(null)}
            className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            className="app-accent-btn px-5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            Impor ke Kanvas
          </button>
        </div>
      </form>
    </div>
  );

  // Render SVG symbol for Legend items
  const renderLegendSymbolSvg = (leg: AsbuiltLegendItem) => {
    const color = leg.color || '#000000';
    switch (leg.symbolType) {
      case 'color-box':
        return (
          <svg width="26" height="16" viewBox="0 0 26 16" className="shrink-0">
            <rect x="4" y="2" width="16" height="12" fill={color} stroke="#111827" strokeWidth="0.6" />
          </svg>
        );
      case 'tiang-tm':
        return (
          <svg width="26" height="16" viewBox="0 0 26 16" className="shrink-0">
            <circle cx="13" cy="8" r="5" fill={color} stroke={color} strokeWidth="1" />
          </svg>
        );
      case 'tiang-tr':
        return (
          <svg width="26" height="16" viewBox="0 0 26 16" className="shrink-0">
            <circle cx="13" cy="8" r="5" fill="#FFFFFF" stroke={color} strokeWidth="1.2" />
            <path d="M 13 3 A 5 5 0 0 0 13 13 Z" fill={color} />
            <line x1="13" y1="3" x2="13" y2="13" stroke={color} strokeWidth="1" />
          </svg>
        );
      case 'kabel-sutm':
        return (
          <svg width="26" height="16" viewBox="0 0 26 16" className="shrink-0">
            <line
              x1="2"
              y1="8"
              x2="24"
              y2="8"
              stroke={color}
              strokeWidth="1.5"
              strokeDasharray="6,2.5,1.5,2.5"
            />
          </svg>
        );
      case 'kabel-sutr':
        return (
          <svg width="26" height="16" viewBox="0 0 26 16" className="shrink-0">
            <line x1="2" y1="8" x2="24" y2="8" stroke={color} strokeWidth="1.5" />
          </svg>
        );
      case 'gardu-cantol':
        return (
          <svg width="26" height="16" viewBox="0 0 26 16" className="shrink-0">
            <polygon points="13,1.5 8.5,7.2 17.5,7.2" fill="none" stroke={color} strokeWidth="1.1" />
            <line x1="9.2" y1="7.2" x2="9.2" y2="15" stroke={color} strokeWidth="1.1" />
            <line x1="16.8" y1="7.2" x2="16.8" y2="15" stroke={color} strokeWidth="1.1" />
            <circle cx="13" cy="11.2" r="3.2" fill="none" stroke={color} strokeWidth="1.1" />
          </svg>
        );
      case 'gardu-portal':
        return (
          <svg width="26" height="16" viewBox="0 0 26 16" className="shrink-0">
            <line x1="2.2" y1="3.5" x2="2.2" y2="12.5" stroke={color} strokeWidth="1.1" />
            <circle cx="5.2" cy="8" r="2.2" fill="none" stroke={color} strokeWidth="1.1" />
            <rect x="8.8" y="4.2" width="8.4" height="7.6" fill="none" stroke={color} strokeWidth="1.1" />
            <circle cx="20.8" cy="8" r="2.2" fill="none" stroke={color} strokeWidth="1.1" />
            <line x1="23.8" y1="3.5" x2="23.8" y2="12.5" stroke={color} strokeWidth="1.1" />
          </svg>
        );
      case 'bangunan':
        return (
          <svg width="26" height="16" viewBox="0 0 26 16" className="shrink-0">
            <rect x="3" y="2.5" width="20" height="11" fill="#F8FAFC" stroke={color} strokeWidth="1.2" />
            <line x1="3" y1="7" x2="7.5" y2="2.5" stroke="#94A3B8" strokeWidth="0.9" />
            <line x1="18.5" y1="13.5" x2="23" y2="9" stroke="#94A3B8" strokeWidth="0.9" />
          </svg>
        );
      case 'power-house':
        return (
          <svg width="26" height="16" viewBox="0 0 26 16" className="shrink-0">
            <rect x="2.5" y="2" width="21" height="12" fill="#F1F5F9" stroke={color} strokeWidth="1.3" />
            <rect x="4.5" y="4" width="17" height="8" fill="none" stroke={color} strokeWidth="0.7" />
            <text x="13" y="10.2" textAnchor="middle" fontSize="6.5" fontWeight="700" fill={color}>
              PH
            </text>
          </svg>
        );
      case 'cubicle-incoming':
        return (
          <svg width="26" height="16" viewBox="0 0 26 16" className="shrink-0">
            <rect x="7" y="2.5" width="12" height="11" fill="none" stroke={color} strokeWidth="1.1" />
            <line x1="1" y1="8" x2="7" y2="8" stroke={color} strokeWidth="1.1" />
            <polygon points="11,8 6,5.5 6,10.5" fill={color} />
            <line x1="19" y1="8" x2="25" y2="8" stroke={color} strokeWidth="1.1" />
          </svg>
        );
      case 'cubicle-outgoing':
        return (
          <svg width="26" height="16" viewBox="0 0 26 16" className="shrink-0">
            <rect x="7" y="2.5" width="12" height="11" fill="none" stroke={color} strokeWidth="1.1" />
            <line x1="1" y1="8" x2="7" y2="8" stroke={color} strokeWidth="1.1" />
            <line x1="19" y1="8" x2="24" y2="8" stroke={color} strokeWidth="1.1" />
            <polygon points="25.5,8 20.5,5.5 20.5,10.5" fill={color} />
          </svg>
        );
      case 'pmcb':
        return (
          <svg width="26" height="16" viewBox="0 0 26 16" className="shrink-0">
            <line x1="1.5" y1="8" x2="7" y2="8" stroke={color} strokeWidth="1.1" />
            <rect x="7" y="2.5" width="12" height="11" fill="none" stroke={color} strokeWidth="1.1" />
            <rect x="10" y="5" width="6" height="6" fill={color} />
            <line x1="19" y1="8" x2="24.5" y2="8" stroke={color} strokeWidth="1.1" />
          </svg>
        );
      case 'lbs':
        return (
          <svg width="26" height="16" viewBox="0 0 26 16" className="shrink-0">
            <line x1="2" y1="9" x2="8.5" y2="9" stroke={color} strokeWidth="1.2" />
            <circle cx="8.5" cy="9" r="1.6" fill="#FFFFFF" stroke={color} strokeWidth="1" />
            <line x1="9.5" y1="8.2" x2="17" y2="3.5" stroke={color} strokeWidth="1.2" />
            <circle cx="17.5" cy="9" r="2.2" fill={color} />
            <line x1="19.7" y1="9" x2="24" y2="9" stroke={color} strokeWidth="1.2" />
          </svg>
        );
      case 'fco':
        return (
          <svg width="26" height="16" viewBox="0 0 26 16" className="shrink-0">
            <line x1="2" y1="9" x2="8" y2="9" stroke={color} strokeWidth="1.2" />
            <line x1="18" y1="9" x2="24" y2="9" stroke={color} strokeWidth="1.2" />
            <line x1="8" y1="10.5" x2="18" y2="4.5" stroke={color} strokeWidth="1.2" />
            <rect x="10.2" y="5.6" width="5.6" height="3.2" fill="#FFFFFF" stroke={color} strokeWidth="1" />
            <circle cx="8" cy="9" r="1.4" fill="#FFFFFF" stroke={color} strokeWidth="1" />
            <circle cx="18" cy="9" r="1.4" fill="#FFFFFF" stroke={color} strokeWidth="1" />
          </svg>
        );
      case 'arrester':
        return (
          <svg width="26" height="16" viewBox="0 0 26 16" className="shrink-0">
            <line x1="13" y1="1.2" x2="13" y2="3.8" stroke={color} strokeWidth="1.2" />
            <rect x="8.5" y="3.8" width="9" height="7" fill="#FFFFFF" stroke={color} strokeWidth="1.1" />
            <polyline points="11,5.2 15,6.6 11,8 15,9.5" fill="none" stroke={color} strokeWidth="1" />
            <line x1="13" y1="10.8" x2="13" y2="13" stroke={color} strokeWidth="1.2" />
            <line x1="9.5" y1="13" x2="16.5" y2="13" stroke={color} strokeWidth="1.2" />
            <line x1="11" y1="14.6" x2="15" y2="14.6" stroke={color} strokeWidth="1.1" />
          </svg>
        );
      case 'recloser':
        return (
          <svg width="26" height="16" viewBox="0 0 26 16" className="shrink-0">
            <line x1="1.5" y1="8" x2="7" y2="8" stroke={color} strokeWidth="1.1" />
            <rect x="7" y="2.2" width="12" height="11.6" fill="#FFFFFF" stroke={color} strokeWidth="1.1" />
            <circle cx="13" cy="8" r="4.1" fill="none" stroke={color} strokeWidth="1" />
            <text x="13" y="10.3" textAnchor="middle" fontSize="6.5" fontWeight="700" fill={color}>
              R
            </text>
            <line x1="19" y1="8" x2="24.5" y2="8" stroke={color} strokeWidth="1.1" />
          </svg>
        );
      case 'ds':
        return (
          <svg width="26" height="16" viewBox="0 0 26 16" className="shrink-0">
            <line x1="2" y1="9.5" x2="8.5" y2="9.5" stroke={color} strokeWidth="1.2" />
            <line x1="8.5" y1="9.5" x2="16.5" y2="3.5" stroke={color} strokeWidth="1.2" />
            <circle cx="8.5" cy="9.5" r="1.4" fill="#FFFFFF" stroke={color} strokeWidth="1" />
            <line x1="17.5" y1="6" x2="17.5" y2="13" stroke={color} strokeWidth="1.2" />
            <line x1="17.5" y1="9.5" x2="24" y2="9.5" stroke={color} strokeWidth="1.2" />
          </svg>
        );
      case 'topang-tarik':
        return (
          <svg width="26" height="16" viewBox="0 0 26 16" className="shrink-0">
            <circle cx="5" cy="8" r="2.8" fill="none" stroke={color} strokeWidth="1.1" />
            <line x1="7.8" y1="8" x2="18.5" y2="8" stroke={color} strokeWidth="1.2" />
            <polygon points="24,8 17.5,4.6 17.5,11.4" fill={color} />
          </svg>
        );
      case 'topang-tekan':
        return (
          <svg width="26" height="16" viewBox="0 0 26 16" className="shrink-0">
            <line x1="2" y1="8" x2="12.5" y2="8" stroke={color} strokeWidth="1.2" />
            <polygon points="18.2,8 11.7,4.6 11.7,11.4" fill={color} />
            <circle cx="21" cy="8" r="2.8" fill="none" stroke={color} strokeWidth="1.1" />
          </svg>
        );
      case 'kontramast':
        return (
          <svg width="26" height="16" viewBox="0 0 26 16" className="shrink-0">
            <line x1="2" y1="8" x2="16" y2="8" stroke={color} strokeWidth="1.2" />
            <line x1="9" y1="5" x2="9" y2="11" stroke={color} strokeWidth="1.1" />
            <circle cx="18.5" cy="8" r="2.6" fill="#FFFFFF" stroke={color} strokeWidth="1.1" />
            <line x1="23" y1="3.5" x2="23" y2="12.5" stroke={color} strokeWidth="1.4" />
          </svg>
        );
      default:
        return (
          <svg width="26" height="16" viewBox="0 0 26 16" className="shrink-0">
            <line x1="13" y1="2" x2="13" y2="8" stroke={color} strokeWidth="1.2" />
            <line x1="7" y1="8" x2="19" y2="8" stroke={color} strokeWidth="1.2" />
            <line x1="9" y1="11" x2="17" y2="11" stroke={color} strokeWidth="1.2" />
            <line x1="11" y1="14" x2="15" y2="14" stroke={color} strokeWidth="1.2" />
          </svg>
        );
    }
  };

  const handleOpenDrawingFromDirectory = (
    sheetId: string,
    focusCoord?: { lat: number; lng: number; label?: string }
  ) => {
    setSelectedSheetId(sheetId);
    setSelectedEntity(null);
    setPendingLineStart(null);
    setPendingRoadPoints([]);
    setWorkspaceMode('canvas');
    if (focusCoord) {
      const target = drawings.find((d) => d.id === sheetId);
      if (target) {
        const baseAnchor: AsbuiltMapGeoAnchor = target.mapAnchor?.enabled
          ? {
              ...target.mapAnchor,
              centerLat: focusCoord.lat,
              centerLng: focusCoord.lng,
              zoom: Math.max(target.mapAnchor.zoom || 17, 17),
              showMap: true,
            }
          : {
              enabled: true,
              showMap: true,
              centerLat: focusCoord.lat,
              centerLng: focusCoord.lng,
              zoom: 17,
              mapTypeId: 'satellite',
              mapOpacity: 0.85,
            };
        onUpsertDrawing({
          ...target,
          mapAnchor: baseAnchor,
          updatedAt: new Date().toISOString().split('T')[0],
        });
        flashNotice(`Peta diarahkan ke titik tagging ${focusCoord.label || ''}`);
      }
    }
  };

  const handleCreateForSpbj = (spbj?: SpbjContract) => {
    if (spbj) {
      setNewSheetSpbjId(spbj.id);
      setNewSheetTitle(spbj.projectName || '');
      setNewSheetLocation(spbj.up3Name || '');
    } else {
      setNewSheetSpbjId('');
      setNewSheetTitle('');
      setNewSheetLocation('');
    }
    setShowNewSheetModal(true);
  };

  const handleImportKmlForSpbj = (spbj?: SpbjContract) => {
    setKmlTargetSpbjId(spbj?.id || '');
    kmlInputRef.current?.click();
  };

  const handleLinkDrawingToSpbj = (sheetId: string, spbjId: string) => {
    const targetSheet = drawings.find((d) => d.id === sheetId);
    const spbj = spbjList.find((s) => s.id === spbjId);
    if (!targetSheet || !spbj) return;
    onUpsertDrawing({
      ...targetSheet,
      spbjId: spbj.id,
      spbjNumber: spbj.spbjNumber,
      updatedAt: new Date().toISOString().split('T')[0],
    });
    flashNotice(`Sheet "${targetSheet.sheetTitle}" ditautkan ke SPBJ ${spbj.spbjNumber}`);
  };

  const handleUpsertTagSafe = (tag: LocationTag) => {
    if (onUpsertLocationTag) {
      onUpsertLocationTag(tag);
    } else {
      void upsertLocationTag(tag);
    }
    flashNotice(`Titik tagging "${tag.name}" disimpan`);
  };

  const handleDeleteTagSafe = (tagId: string) => {
    if (onDeleteLocationTag) {
      onDeleteLocationTag(tagId);
    } else {
      void deleteLocationTag(tagId);
    }
    flashNotice('Titik tagging dihapus');
  };

  const renderToolStencilSvg = (toolId: ToolMode) => {
    const stColor = WORK_STATUS_COLORS[activeWorkStatus] || '#0284C7';
    switch (toolId) {
      case 'select':
        return <MousePointer2 className="w-4 h-4 text-slate-700 dark:text-slate-200" />;
      case 'delete-item':
        return <Trash2 className="w-4 h-4 text-rose-600 dark:text-rose-400" />;
      case 'pan-map':
        return <Navigation className="w-4 h-4 text-sky-600 dark:text-sky-400" />;
      case 'add-tiang-tm':
        return (
          <svg width="26" height="20" viewBox="0 0 26 20">
            <circle cx="13" cy="10" r="6" fill={stColor} stroke={stColor} strokeWidth="1.5" />
          </svg>
        );
      case 'add-tiang-tr':
        return (
          <svg width="26" height="20" viewBox="0 0 26 20">
            <circle cx="13" cy="10" r="6" fill="#FFFFFF" stroke={stColor} strokeWidth="1.5" />
            <path d="M 13 4 A 6 6 0 0 0 13 16 Z" fill={stColor} />
            <line x1="13" y1="4" x2="13" y2="16" stroke={stColor} strokeWidth="1.2" />
          </svg>
        );
      case 'add-gardu-cantol':
        return (
          <svg width="28" height="20" viewBox="0 0 28 20">
            <polygon points="14,2 9,8.5 19,8.5" fill="#FFFFFF" stroke={stColor} strokeWidth="1.4" />
            <line x1="9.6" y1="8.5" x2="9.6" y2="18.2" stroke={stColor} strokeWidth="1.4" />
            <line x1="18.4" y1="8.5" x2="18.4" y2="18.2" stroke={stColor} strokeWidth="1.4" />
            <circle cx="14" cy="13.4" r="3.6" fill="#FFFFFF" stroke={stColor} strokeWidth="1.4" />
          </svg>
        );
      case 'add-gardu-portal':
        return (
          <svg width="28" height="20" viewBox="0 0 28 20">
            <line x1="2.2" y1="4.5" x2="2.2" y2="15.5" stroke={stColor} strokeWidth="1.3" />
            <circle cx="5.3" cy="10" r="2.4" fill="#FFFFFF" stroke={stColor} strokeWidth="1.3" />
            <rect x="9.2" y="5.5" width="9.6" height="9" fill="#FFFFFF" stroke={stColor} strokeWidth="1.3" />
            <circle cx="22.7" cy="10" r="2.4" fill="#FFFFFF" stroke={stColor} strokeWidth="1.3" />
            <line x1="25.8" y1="4.5" x2="25.8" y2="15.5" stroke={stColor} strokeWidth="1.3" />
          </svg>
        );
      case 'add-bangunan':
        return (
          <svg width="28" height="20" viewBox="0 0 28 20">
            <rect x="3" y="3.5" width="22" height="13" fill="#F8FAFC" stroke={stColor} strokeWidth="1.4" />
            <line x1="3" y1="8.5" x2="8" y2="3.5" stroke="#94A3B8" strokeWidth="1" />
            <line x1="20" y1="16.5" x2="25" y2="11.5" stroke="#94A3B8" strokeWidth="1" />
          </svg>
        );
      case 'add-power-house':
        return (
          <svg width="28" height="20" viewBox="0 0 28 20">
            <rect x="2.5" y="3" width="23" height="14" fill="#F1F5F9" stroke={stColor} strokeWidth="1.5" />
            <rect x="4.8" y="5.2" width="18.4" height="9.6" fill="none" stroke={stColor} strokeWidth="0.8" />
            <text x="14" y="12.5" textAnchor="middle" fontSize="7" fontWeight="800" fill={stColor}>
              PH
            </text>
          </svg>
        );
      case 'add-cubicle-incoming':
        return (
          <svg width="28" height="20" viewBox="0 0 28 20">
            <rect x="8" y="3.5" width="12" height="13" fill="#FFFFFF" stroke={stColor} strokeWidth="1.3" />
            <line x1="1.5" y1="10" x2="8" y2="10" stroke={stColor} strokeWidth="1.4" />
            <polygon points="12.5,10 7,6.8 7,13.2" fill={stColor} />
            <line x1="20" y1="10" x2="26.5" y2="10" stroke={stColor} strokeWidth="1.4" />
          </svg>
        );
      case 'add-cubicle-outgoing':
        return (
          <svg width="28" height="20" viewBox="0 0 28 20">
            <rect x="8" y="3.5" width="12" height="13" fill="#FFFFFF" stroke={stColor} strokeWidth="1.3" />
            <line x1="1.5" y1="10" x2="8" y2="10" stroke={stColor} strokeWidth="1.4" />
            <line x1="20" y1="10" x2="25" y2="10" stroke={stColor} strokeWidth="1.4" />
            <polygon points="27,10 21.5,6.8 21.5,13.2" fill={stColor} />
          </svg>
        );
      case 'add-pmcb':
        return (
          <svg width="28" height="20" viewBox="0 0 28 20">
            <line x1="1.5" y1="10" x2="7.5" y2="10" stroke={stColor} strokeWidth="1.4" />
            <rect x="7.5" y="3.5" width="13" height="13" fill="#FFFFFF" stroke={stColor} strokeWidth="1.3" />
            <rect x="11" y="7" width="6" height="6" fill={stColor} />
            <line x1="20.5" y1="10" x2="26.5" y2="10" stroke={stColor} strokeWidth="1.4" />
          </svg>
        );
      case 'add-lbs':
        return (
          <svg width="28" height="20" viewBox="0 0 28 20">
            <line x1="2" y1="11.5" x2="9" y2="11.5" stroke={stColor} strokeWidth="1.4" />
            <circle cx="9" cy="11.5" r="1.8" fill="#FFFFFF" stroke={stColor} strokeWidth="1.2" />
            <line x1="10.2" y1="10.5" x2="18.2" y2="4.5" stroke={stColor} strokeWidth="1.4" />
            <circle cx="19" cy="11.5" r="2.5" fill={stColor} />
            <line x1="21.5" y1="11.5" x2="26" y2="11.5" stroke={stColor} strokeWidth="1.4" />
          </svg>
        );
      case 'add-fco':
        return (
          <svg width="28" height="20" viewBox="0 0 28 20">
            <line x1="2" y1="11.5" x2="8.5" y2="11.5" stroke={stColor} strokeWidth="1.4" />
            <line x1="19.5" y1="11.5" x2="26" y2="11.5" stroke={stColor} strokeWidth="1.4" />
            <line x1="8.5" y1="13" x2="19.5" y2="5.5" stroke={stColor} strokeWidth="1.4" />
            <rect x="11" y="7" width="6" height="3.8" fill="#FFFFFF" stroke={stColor} strokeWidth="1.2" />
            <circle cx="8.5" cy="11.5" r="1.6" fill="#FFFFFF" stroke={stColor} strokeWidth="1.1" />
            <circle cx="19.5" cy="11.5" r="1.6" fill="#FFFFFF" stroke={stColor} strokeWidth="1.1" />
          </svg>
        );
      case 'add-arrester':
        return (
          <svg width="28" height="20" viewBox="0 0 28 20">
            <line x1="14" y1="1.5" x2="14" y2="4.5" stroke={stColor} strokeWidth="1.4" />
            <rect x="9" y="4.5" width="10" height="8.5" fill="#FFFFFF" stroke={stColor} strokeWidth="1.3" />
            <polyline points="11.8,6.2 16.2,7.8 11.8,9.5 16.2,11.2" fill="none" stroke={stColor} strokeWidth="1.2" />
            <line x1="14" y1="13" x2="14" y2="15.8" stroke={stColor} strokeWidth="1.4" />
            <line x1="9.5" y1="15.8" x2="18.5" y2="15.8" stroke={stColor} strokeWidth="1.3" />
            <line x1="11.5" y1="17.8" x2="16.5" y2="17.8" stroke={stColor} strokeWidth="1.2" />
          </svg>
        );
      case 'add-recloser':
        return (
          <svg width="28" height="20" viewBox="0 0 28 20">
            <line x1="1.5" y1="10" x2="7.5" y2="10" stroke={stColor} strokeWidth="1.4" />
            <rect x="7.5" y="3" width="13" height="14" fill="#FFFFFF" stroke={stColor} strokeWidth="1.3" />
            <circle cx="14" cy="10" r="4.6" fill="none" stroke={stColor} strokeWidth="1.2" />
            <text x="14" y="12.5" textAnchor="middle" fontSize="7" fontWeight="800" fill={stColor}>
              R
            </text>
            <line x1="20.5" y1="10" x2="26.5" y2="10" stroke={stColor} strokeWidth="1.4" />
          </svg>
        );
      case 'add-ds':
        return (
          <svg width="28" height="20" viewBox="0 0 28 20">
            <line x1="2" y1="12" x2="9" y2="12" stroke={stColor} strokeWidth="1.4" />
            <line x1="9" y1="12" x2="17.5" y2="4.5" stroke={stColor} strokeWidth="1.4" />
            <circle cx="9" cy="12" r="1.6" fill="#FFFFFF" stroke={stColor} strokeWidth="1.1" />
            <line x1="19" y1="7.5" x2="19" y2="16" stroke={stColor} strokeWidth="1.4" />
            <line x1="19" y1="12" x2="26" y2="12" stroke={stColor} strokeWidth="1.4" />
          </svg>
        );
      case 'add-sutm':
        return (
          <svg width="28" height="20" viewBox="0 0 28 20">
            <line
              x1="2"
              y1="10"
              x2="26"
              y2="10"
              stroke={stColor}
              strokeWidth="2.2"
              strokeDasharray="7,3,2,3"
            />
          </svg>
        );
      case 'add-sutr':
        return (
          <svg width="28" height="20" viewBox="0 0 28 20">
            <line x1="2" y1="10" x2="26" y2="10" stroke={stColor} strokeWidth="2.2" />
          </svg>
        );
      case 'add-topang-tarik':
        return (
          <svg width="28" height="20" viewBox="0 0 28 20">
            <circle cx="5" cy="10" r="3" fill="none" stroke={stColor} strokeWidth="1.4" />
            <line x1="8" y1="10" x2="20" y2="10" stroke={stColor} strokeWidth="1.5" />
            <polygon points="26,10 19,6.2 19,13.8" fill={stColor} />
          </svg>
        );
      case 'add-topang-tekan':
        return (
          <svg width="28" height="20" viewBox="0 0 28 20">
            <line x1="2" y1="10" x2="13.5" y2="10" stroke={stColor} strokeWidth="1.5" />
            <polygon points="20,10 13,6.2 13,13.8" fill={stColor} />
            <circle cx="23" cy="10" r="3" fill="none" stroke={stColor} strokeWidth="1.4" />
          </svg>
        );
      case 'add-kontramast':
        return (
          <svg width="28" height="20" viewBox="0 0 28 20">
            <line x1="2" y1="10" x2="16.5" y2="10" stroke={stColor} strokeWidth="1.5" />
            <line x1="9.5" y1="6.5" x2="9.5" y2="13.5" stroke={stColor} strokeWidth="1.2" />
            <circle cx="19.5" cy="10" r="3" fill="#FFFFFF" stroke={stColor} strokeWidth="1.4" />
            <line x1="24.5" y1="4.5" x2="24.5" y2="15.5" stroke={stColor} strokeWidth="1.8" />
          </svg>
        );
      case 'add-road':
        return (
          <svg width="28" height="20" viewBox="0 0 28 20">
            <path d="M 3 15 Q 14 4 25 13" fill="none" stroke="#94A3B8" strokeWidth="8.5" strokeLinecap="round" />
            <path d="M 3 15 Q 14 4 25 13" fill="none" stroke="#E2E8F0" strokeWidth="7" strokeLinecap="round" />
          </svg>
        );
      case 'add-annotation':
        return (
          <span className="inline-flex items-center justify-center w-6 h-5 rounded border border-slate-300 dark:border-slate-600 text-[11px] font-bold text-slate-700 dark:text-slate-200">
            T
          </span>
        );
    }
  };

  const newSheetModal = showNewSheetModal && (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <form
        onSubmit={handleCreateNewSheet}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-5 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-bold text-slate-900 dark:text-white">
            Buat Sheet As-Built Drawing Baru
          </h4>
          <button
            type="button"
            onClick={() => setShowNewSheetModal(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Nama Sheet / Judul Gambar
            </label>
            <input
              type="text"
              required
              value={newSheetTitle}
              onChange={(e) => setNewSheetTitle(e.target.value)}
              placeholder="Contoh: Asbuilt Drawing Yonif TP Namlea"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Lokasi Pekerjaan
            </label>
            <input
              type="text"
              value={newSheetLocation}
              onChange={(e) => setNewSheetLocation(e.target.value)}
              placeholder="Contoh: YONIF TP"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Hubungkan SPBJ (Opsional)
            </label>
            <select
              value={newSheetSpbjId}
              onChange={(e) => setNewSheetSpbjId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
            >
              <option value="">-- Tidak terhubung SPBJ --</option>
              {spbjList.map((spbj) => (
                <option key={spbj.id} value={spbj.id}>
                  {spbj.spbjNumber} — {spbj.up3Name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => setShowNewSheetModal(false)}
            className="px-4 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            className="app-accent-btn px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
          >
            Buat Sheet
          </button>
        </div>
      </form>
    </div>
  );

  const sortedLegend = activeSheet
    ? [...activeSheet.legendItems].sort((a, b) => a.order - b.order)
    : [];
  const sheetView = displaySheet || activeSheet;
  const isMapConnected = Boolean(activeSheet?.mapAnchor?.enabled);
  const isMapVisible = Boolean(activeSheet?.mapAnchor?.enabled && activeSheet?.mapAnchor?.showMap);
  const activeCalloutScale = activeSheet?.calloutScale || 1;

  const scaleInfo = useMemo(() => {
    if (!sheetView) return null;
    return computeSheetScaleInfo(sheetView, effectiveAnchor, canvasBoxSize);
  }, [sheetView, effectiveAnchor, canvasBoxSize]);

  const crowdedMetrics = useMemo(() => {
    if (!sheetView || sheetView.nodes.length < 4) {
      return { overlappingBalloons: 0, tightPoles: 0, needsAttention: false };
    }
    const s = sheetView.calloutScale || 1;
    const defStyle = sheetView.defaultCalloutStyle || 'kotak';
    const positions = sheetView.nodes.map((n) => ({
      n,
      pos: getEffectiveCalloutPos(n, defStyle),
    }));
    let overlappingBalloons = 0;
    let tightPoles = 0;
    const reqDist = 33 * s;
    for (let i = 0; i < positions.length; i++) {
      for (let j = i + 1; j < positions.length; j++) {
        const a = positions[i];
        const b = positions[j];
        if (Math.hypot(a.pos.cx - b.pos.cx, a.pos.cy - b.pos.cy) < reqDist) {
          overlappingBalloons++;
        }
        if (Math.hypot(a.n.x - b.n.x, a.n.y - b.n.y) < 28) {
          tightPoles++;
        }
      }
    }
    const needsAttention =
      overlappingBalloons >= 2 || (sheetView.nodes.length >= 20 && tightPoles >= 3) || sheetView.nodes.length >= 28;
    return { overlappingBalloons, tightPoles, needsAttention };
  }, [sheetView]);

  const stencilGroups: Array<{
    title: string;
    items: Array<{ id: ToolMode; label: string; hint: string }>;
  }> = [
    {
      title: 'Navigasi & Hapus',
      items: [
        { id: 'select', label: 'Pilih / Edit', hint: 'Klik, seret, atau klik-kanan tiang, kabel, jalan, topang & label untuk edit/hapus.' },
        { id: 'delete-item', label: 'Hapus Item', hint: 'Klik tiang, kabel, garis jalan, topang, atau label di kanvas untuk langsung menghapusnya.' },
        ...(isMapVisible
          ? [{ id: 'pan-map' as ToolMode, label: 'Geser Peta', hint: 'Seret atau zoom peta dasar di bawah kanvas.' }]
          : []),
      ],
    },
    {
      title: 'Tiang, Gardu & Bangunan',
      items: [
        { id: 'add-tiang-tm', label: 'Tiang TM', hint: 'Klik di kanvas untuk menempatkan Tiang TM.' },
        { id: 'add-tiang-tr', label: 'Tiang TR', hint: 'Klik di kanvas untuk menempatkan Tiang TR.' },
        { id: 'add-gardu-cantol', label: 'Gardu Cantol', hint: 'Klik di kanvas untuk menempatkan Gardu Cantol.' },
        { id: 'add-gardu-portal', label: 'Gardu Portal', hint: 'Klik di kanvas untuk menempatkan Gardu Portal.' },
        { id: 'add-power-house', label: 'Power House', hint: 'Klik di kanvas untuk menempatkan bangunan Power House.' },
        { id: 'add-bangunan', label: 'Bangunan', hint: 'Klik di kanvas untuk menempatkan denah Bangunan.' },
      ],
    },
    {
      title: 'Cubicle & Proteksi',
      items: [
        { id: 'add-cubicle-incoming', label: 'Cubicle Incoming', hint: 'Klik di kanvas untuk menempatkan Cubicle Incoming.' },
        { id: 'add-cubicle-outgoing', label: 'Cubicle Outgoing', hint: 'Klik di kanvas untuk menempatkan Cubicle Outgoing.' },
        { id: 'add-pmcb', label: 'PMCB', hint: 'Klik di kanvas untuk menempatkan Pole Mounted Circuit Breaker (PMCB).' },
        { id: 'add-lbs', label: 'LBS', hint: 'Klik di kanvas untuk menempatkan Load Break Switch (LBS).' },
        { id: 'add-fco', label: 'FCO', hint: 'Klik di kanvas untuk menempatkan Fuse Cut Out (FCO).' },
        { id: 'add-arrester', label: 'Arrester', hint: 'Klik di kanvas untuk menempatkan Lightning Arrester (LA).' },
        { id: 'add-recloser', label: 'Recloser', hint: 'Klik di kanvas untuk menempatkan Automatic Circuit Recloser.' },
        { id: 'add-ds', label: 'DS', hint: 'Klik di kanvas untuk menempatkan Disconnecting Switch (DS).' },
      ],
    },
    {
      title: 'Kabel & Topang',
      items: [
        { id: 'add-sutm', label: 'Kabel SUTM', hint: 'Klik tiang awal lalu klik tiang tujuan.' },
        { id: 'add-sutr', label: 'Kabel SUTR', hint: 'Klik tiang awal lalu klik tiang tujuan.' },
        { id: 'add-topang-tarik', label: 'Topang Tarik', hint: 'Klik pada tiang atau kanvas untuk pasang Topang Tarik.' },
        { id: 'add-topang-tekan', label: 'Topang Tekan', hint: 'Klik pada tiang atau kanvas untuk pasang Topang Tekan.' },
        { id: 'add-kontramast', label: 'Kontramast', hint: 'Klik pada tiang atau kanvas untuk pasang tiang penahan Kontramast.' },
      ],
    },
    {
      title: 'Jalan & Anotasi',
      items: [
        { id: 'add-road', label: 'Garis Jalan', hint: 'Klik beberapa titik jalur jalan lalu tekan Selesai.' },
        { id: 'add-annotation', label: 'Teks Label', hint: 'Klik posisi kanvas untuk menambahkan label teks.' },
      ],
    },
  ];

  const activeStencilHint =
    stencilGroups.flatMap((g) => g.items).find((item) => item.id === toolMode)?.hint || '';

  return (
    <div className="space-y-3">
      {kmlFileInput}
      {kmlImportError && (
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300">
          <span>{kmlImportError}</span>
          <button
            type="button"
            onClick={() => setKmlImportError(null)}
            className="p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TOP HEADER & CLASSIC CAD TOOLBAR */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
        {/* Row 1: Mode Switcher + Sheet Picker + File Actions */}
        <div className="px-3 py-2 bg-slate-50/80 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-200/75 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0">
              <button
                type="button"
                onClick={() => setWorkspaceMode('canvas')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  workspaceMode === 'canvas'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <PenTool className="w-3.5 h-3.5 text-sky-600" />
                <span>Kanvas Gambar</span>
              </button>
              <button
                type="button"
                onClick={() => setWorkspaceMode('directory')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  workspaceMode === 'directory'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <FolderKanban className="w-3.5 h-3.5 text-emerald-600" />
                <span>Daftar Pekerjaan &amp; Tagging ({spbjList.length})</span>
              </button>
            </div>

            {workspaceMode === 'canvas' && activeSheet && (
              <>
                <div className="hidden sm:block w-px h-5 bg-slate-200 dark:bg-slate-700" />
                <select
                  value={activeSheet.id}
                  onChange={(e) => {
                    setSelectedSheetId(e.target.value);
                    setSelectedEntity(null);
                    setPendingLineStart(null);
                    setPendingRoadPoints([]);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white max-w-[240px] sm:max-w-xs truncate"
                  aria-label="Pilih Sheet As-Built Drawing"
                >
                  {drawings.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.sheetTitle} ({d.locationName || 'Tanpa Lokasi'})
                    </option>
                  ))}
                </select>
                {activeSheet.spbjNumber && (
                  <span className="hidden xl:inline-block font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                    SPBJ {activeSheet.spbjNumber}
                  </span>
                )}
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handleImportKmlForSpbj(undefined)}
              disabled={isParsingKml}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {isParsingKml ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5 text-sky-600" />
              )}
              <span>{isParsingKml ? 'Membaca KML...' : 'Impor KML/KMZ'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleCreateForSpbj(undefined)}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Sheet Baru</span>
            </button>

            {workspaceMode === 'canvas' && activeSheet && (
              <>
                <button
                  type="button"
                  onClick={handleDuplicateSheet}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Duplikat</span>
                </button>

                {confirmDeleteSheetId === activeSheet.id ? (
                  <div className="inline-flex items-center gap-1 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg px-2 py-1">
                    <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                      Hapus?
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteCurrentSheet(activeSheet.id)}
                      className="p-0.5 text-rose-600 hover:bg-rose-100 rounded cursor-pointer"
                      title="Konfirmasi Hapus Sheet"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteSheetId(null)}
                      className="p-0.5 text-slate-500 hover:bg-slate-200 rounded cursor-pointer"
                      title="Batal"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteSheetId(activeSheet.id)}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                    title="Hapus Sheet Aktif"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">Hapus</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleDownloadPdf()}
                  disabled={isExportingPdf}
                  className="app-accent-btn px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  {isExportingPdf ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>{isExportingPdf ? 'Mengekspor...' : 'Download PDF'}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Row 2 & 3: Classic Horizontal CAD Drawing Tools + Controls (above full-width canvas) */}
        {workspaceMode === 'canvas' && activeSheet && (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900">
            {/* Horizontal Alat Gambar Toolbar */}
            <div className="px-3 py-2 space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {stencilGroups.flatMap((g) => g.items).map((tool) => {
                  const active = toolMode === tool.id;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => {
                        setToolMode(tool.id);
                        setPendingLineStart(null);
                        if (tool.id !== 'add-road') {
                          setPendingRoadPoints([]);
                        }
                      }}
                      title={tool.hint}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-sky-50 dark:bg-sky-950/50 border-sky-500 text-sky-900 dark:text-sky-100 ring-1 ring-sky-500/40'
                          : 'bg-slate-50/70 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="inline-flex items-center justify-center shrink-0">
                        {renderToolStencilSvg(tool.id)}
                      </span>
                      <span>{tool.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-bold text-slate-600 dark:text-slate-300">
                    Topang Otomatis Tiang:
                  </span>
                  {(
                    [
                      { id: 'none', label: 'Tanpa' },
                      { id: 'topang-tarik', label: 'Topang Tarik' },
                      { id: 'topang-tekan', label: 'Topang Tekan' },
                      { id: 'kontramast', label: 'Kontramast' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDefaultPoleStay(opt.id)}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border cursor-pointer ${
                        defaultPoleStay === opt.id
                          ? 'bg-sky-600 border-sky-600 text-white'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                  {defaultPoleStay !== 'none' && (
                    <div className="inline-flex items-center gap-1 pl-1.5 ml-0.5 border-l border-slate-200 dark:border-slate-700">
                      <span className="text-[10px] text-slate-500 font-semibold">Arah:</span>
                      {[
                        { label: '↑', deg: -90, title: 'Atas (-90°)' },
                        { label: '↓', deg: 90, title: 'Bawah (90°)' },
                        { label: '←', deg: 180, title: 'Kiri (180°)' },
                        { label: '→', deg: 0, title: 'Kanan (0°)' },
                      ].map((dir) => (
                        <button
                          key={dir.deg}
                          type="button"
                          title={dir.title}
                          onClick={() => setDefaultPoleStayAngle(dir.deg)}
                          className={`w-5 h-5 rounded text-[10px] font-bold border cursor-pointer ${
                            defaultPoleStayAngle === dir.deg
                              ? 'bg-slate-900 dark:bg-sky-500 text-white border-slate-900 dark:border-sky-500'
                              : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {dir.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {activeStencilHint && (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {activeStencilHint}
                  </span>
                )}
              </div>
            </div>

            {/* Secondary Controls: Map, Label, Status, Snap/Scale, View */}
            <div className="px-3 py-1.5 flex flex-wrap items-center gap-2 text-[11px] bg-slate-50/50 dark:bg-slate-950/30">
              {/* Group 1: Peta */}
              <div className="flex items-center gap-1.5">
                {!isMapConnected ? (
                  <button
                    type="button"
                    onClick={handleConnectMap}
                    className="px-2.5 py-1 rounded-md font-semibold border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <MapIcon className="w-3.5 h-3.5" />
                    <span>Hubungkan Peta</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleToggleShowMap(!isMapVisible)}
                      className={`px-2.5 py-1 rounded-md font-semibold border inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                        isMapVisible
                          ? 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                          : 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {isMapVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{isMapVisible ? 'Sembunyikan Peta' : 'Tampilkan Peta'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFitMapToContent(false)}
                      className="px-2.5 py-1 rounded-md font-semibold border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      title="Paskan tampilan peta dan zoom otomatis ke titik tiang & jalur KML (Shortcut: F)"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                      <span>Paskan Peta</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowMapDrawer((s) => !s)}
                      className={`px-2.5 py-1 rounded-md font-semibold border inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                        showMapDrawer
                          ? 'bg-sky-50 dark:bg-sky-950/50 border-sky-300 dark:border-sky-700 text-sky-700 dark:text-sky-300'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                      title="Buka Pengaturan Peta, Cari Lokasi & Lompat ke Tagging"
                    >
                      <SlidersHorizontal className="w-3 h-3" />
                      <span>Atur Peta</span>
                      <ChevronDown
                        className={`w-3 h-3 transition-transform ${showMapDrawer ? 'rotate-180' : ''}`}
                      />
                    </button>
                  </>
                )}
              </div>

              <div className="hidden sm:block w-px h-5 bg-slate-200 dark:bg-slate-700" />

              {/* Group 2: Gaya Label & Status Pekerjaan */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-0.5 p-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <span className="px-1.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                    Label:
                  </span>
                  {(['kotak', 'balon'] as AsbuiltCalloutStyle[]).map((style) => {
                    const isActive = (activeSheet.defaultCalloutStyle || 'kotak') === style;
                    return (
                      <button
                        key={style}
                        type="button"
                        onClick={() => applyCalloutStyleToAllNodes(style)}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold capitalize cursor-pointer ${
                          isActive
                            ? 'bg-white dark:bg-slate-900 shadow-xs text-slate-900 dark:text-white'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900'
                        }`}
                      >
                        {style}
                      </button>
                    );
                  })}
                  {(activeSheet.defaultCalloutStyle || 'kotak') === 'balon' && (
                    <div className="inline-flex items-center gap-0.5 pl-1 ml-0.5 border-l border-slate-300 dark:border-slate-600">
                      <button
                        type="button"
                        onClick={() => applyCalloutStyleToAllNodes('balon', 'top')}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                          defaultBalloonSide === 'top'
                            ? 'bg-sky-600 text-white'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                        }`}
                        title="Tempatkan semua titik balon di bagian Atas tiang"
                      >
                        ↑ Atas
                      </button>
                      <button
                        type="button"
                        onClick={() => applyCalloutStyleToAllNodes('balon', 'bottom')}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                          defaultBalloonSide === 'bottom'
                            ? 'bg-sky-600 text-white'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                        }`}
                        title="Tempatkan semua titik balon di bagian Bawah tiang"
                      >
                        ↓ Bawah
                      </button>
                    </div>
                  )}
                </div>

                <div className="inline-flex items-center gap-0.5 p-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <span className="px-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                    Uk:
                  </span>
                  {[
                    { val: 1, label: '100%' },
                    { val: 0.8, label: '80%' },
                    { val: 0.65, label: '65%' },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => handleSetCalloutScale(opt.val)}
                      title={`Atur ukuran balon/label menjadi ${opt.label}`}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                        Math.abs(activeCalloutScale - opt.val) < 0.05
                          ? 'bg-white dark:bg-slate-900 shadow-xs text-slate-900 dark:text-white'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => handleSpreadBalloons()}
                    disabled={activeSheet.nodes.length < 2}
                    title="Sebarkan otomatis balon/label yang saling bertumpuk"
                    className="ml-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-sky-600 hover:bg-sky-700 text-white disabled:opacity-40 cursor-pointer whitespace-nowrap"
                  >
                    Rapikan Balon
                  </button>
                </div>

                <div className="inline-flex items-center gap-0.5 p-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <span className="px-1.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                    Status:
                  </span>
                  {(['baru', 'rehab', 'bongkar', 'existing'] as AsbuiltWorkStatus[]).map((st) => {
                    const active = activeWorkStatus === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setActiveWorkStatus(st)}
                        title={WORK_STATUS_LABELS[st]}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold inline-flex items-center gap-1 capitalize cursor-pointer ${
                          active
                            ? 'bg-white dark:bg-slate-900 shadow-xs text-slate-900 dark:text-white'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900'
                        }`}
                      >
                        <span
                          className="w-2 h-2 rounded-xs border border-black/30 shrink-0"
                          style={{ backgroundColor: WORK_STATUS_COLORS[st] }}
                        />
                        <span>{st}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="hidden md:block w-px h-5 bg-slate-200 dark:bg-slate-700" />

              {/* Group 3: Penyelarasan & Kalkulasi CAD */}
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setAutoSnapToRoad((v) => !v);
                    flashNotice(
                      !autoSnapToRoad
                        ? 'Auto-Snap Jalan aktif: tiang otomatis menempel ke garis jalan'
                        : 'Auto-Snap Jalan dimatikan'
                    );
                  }}
                  className={`px-2 py-1 rounded-md text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer border ${
                    autoSnapToRoad
                      ? 'bg-sky-600 border-sky-600 text-white'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Magnet className="w-3 h-3" />
                  <span>Snap: {autoSnapToRoad ? 'On' : 'Off'}</span>
                </button>
                <select
                  value={snapOffsetPx}
                  onChange={(e) => setSnapOffsetPx(Number(e.target.value))}
                  title="Posisi penyelarasan tiang terhadap garis jalan"
                  className="px-1.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[10px] font-semibold cursor-pointer"
                >
                  <option value={0}>Tepat Garis</option>
                  <option value={-10}>Bahu Kiri</option>
                  <option value={10}>Bahu Kanan</option>
                </select>
                <button
                  type="button"
                  onClick={handleSnapAllPolesToRoads}
                  className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-[10px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                  title="Selaraskan semua koordinat tiang ke garis jalan terdekat"
                >
                  Selaraskan Tiang
                </button>
                {isMapConnected && (
                  <button
                    type="button"
                    onClick={() => void handleComputeRoadFromPolesRoute()}
                    disabled={isComputingRoadRoute}
                    className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-[10px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-60"
                    title="Tarik garis jalan abu-abu otomatis mengikuti jalan peta"
                  >
                    {isComputingRoadRoute ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Route className="w-3 h-3 text-slate-500" />
                    )}
                    <span>Jalan Peta</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRecalculateAllLineSpans}
                  className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-[10px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  title="Hitung otomatis jarak antar tiang (meter)"
                >
                  <Ruler className="w-3 h-3 text-emerald-600" />
                  <span>Jarak (m)</span>
                </button>
                <button
                  type="button"
                  onClick={handleSplitSheetIntoTwoParts}
                  disabled={activeSheet.nodes.length < 4}
                  className="px-2 py-1 rounded-md border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 text-[10px] font-bold text-amber-800 dark:text-amber-200 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-45"
                  title="Bagi gambar jalur panjang menjadi 2 lembar (Bagian 1 & Bagian 2) dengan zoom dan balon rapi"
                >
                  <Scissors className="w-3 h-3" />
                  <span>Bagi 2 Bagian</span>
                </button>
                {scaleInfo && (
                  <button
                    type="button"
                    onClick={() => {
                      setInspectorTab('etiket');
                      inspectorPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                    }}
                    title="Klik untuk ubah Skala Gambar pada Etiket"
                    className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[10px] font-mono font-bold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                  >
                    Skala {scaleInfo.label}
                  </button>
                )}
              </div>

              {/* Group 4: View, Koordinat & Undo */}
              <div className="flex items-center gap-1 ml-auto">
                <button
                  type="button"
                  onClick={() => setShowCoordsOnCanvas((s) => !s)}
                  className={`px-2 py-1 rounded-md border text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                    showCoordsOnCanvas
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                  title="Tampilkan / Sembunyikan Label Koordinat GPS pada Gambar Kanvas"
                >
                  <MapPin className="w-3 h-3" />
                  <span>Koordinat</span>
                </button>
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={undoStack.length === 0}
                  className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-40 cursor-pointer"
                  title="Undo Perubahan Terakhir"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                {confirmClearCanvas ? (
                  <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800">
                    <span className="text-[10px] font-bold text-rose-700 dark:text-rose-300">
                      Kosongkan?
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        commitSheet({
                          ...activeSheet,
                          nodes: [],
                          lines: [],
                          roads: [],
                          stays: [],
                          annotations: [],
                        });
                        setSelectedEntity(null);
                        setConfirmClearCanvas(false);
                        flashNotice('Semua item gambar di kanvas dikosongkan');
                      }}
                      className="p-0.5 text-rose-600 cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearCanvas(false)}
                      className="p-0.5 text-slate-500 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClearCanvas(true)}
                    className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 cursor-pointer"
                    title="Kosongkan Kanvas"
                  >
                    <Eraser className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Collapsible Map Settings Tray (Only opens when user clicks "Atur Peta") */}
        {workspaceMode === 'canvas' && activeSheet && isMapConnected && showMapDrawer && effectiveAnchor && (
          <div className="px-3 py-2.5 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono tabular-nums text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  Koordinat Peta: {effectiveAnchor.centerLat.toFixed(5)}, {effectiveAnchor.centerLng.toFixed(5)} · Zoom{' '}
                  {effectiveAnchor.zoom.toFixed(1)}
                </span>
                {!HAS_ASBUILT_GOOGLE_MAPS_KEY && (
                  <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                    Kunci Google Maps belum aktif di environment.
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(['satellite', 'hybrid', 'roadmap'] as const).map((mt) => {
                  const isMt =
                    (activeSheet.mapAnchor?.mapTypeId || 'satellite') === mt &&
                    !(mt === 'roadmap' && roadOnlyStyle);
                  return (
                    <button
                      key={mt}
                      type="button"
                      onClick={() => {
                        setRoadOnlyStyle(false);
                        handleUpdateMapProps({ mapTypeId: mt, showMap: true });
                      }}
                      className={`px-2 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                        isMt
                          ? 'app-accent-btn border-transparent'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {mt === 'satellite' ? 'Satelit' : mt === 'hybrid' ? 'Hybrid' : 'Peta Jalan'}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setRoadOnlyStyle(true);
                    handleUpdateMapProps({ mapTypeId: 'roadmap', showMap: true });
                  }}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                    activeSheet.mapAnchor?.mapTypeId === 'roadmap' && roadOnlyStyle
                      ? 'app-accent-btn border-transparent'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Jalan Polos
                </button>
                <div className="flex items-center gap-1.5 pl-2">
                  <span className="text-[11px] text-slate-500">Opasitas:</span>
                  <input
                    type="range"
                    min={25}
                    max={100}
                    step={5}
                    value={Math.round((activeSheet.mapAnchor?.mapOpacity ?? 0.85) * 100)}
                    onChange={(e) =>
                      handleUpdateMapProps({ mapOpacity: Number(e.target.value) / 100 })
                    }
                    className="w-20 cursor-pointer"
                  />
                  <span className="font-mono text-[11px] w-8 tabular-nums">
                    {Math.round((activeSheet.mapAnchor?.mapOpacity ?? 0.85) * 100)}%
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 flex-1">
                <form onSubmit={handleMapSearch} className="flex items-center gap-1 flex-1 min-w-[200px] max-w-xs">
                  <input
                    type="text"
                    value={mapSearchQuery}
                    onChange={(e) => setMapSearchQuery(e.target.value)}
                    placeholder="Cari desa, jalan, atau lat, lng..."
                    className="w-full px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={isSearchingMap}
                    className="px-2.5 py-1 rounded-md bg-slate-800 dark:bg-slate-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-60"
                  >
                    {isSearchingMap ? <Loader2 className="w-3 h-3 animate-spin" /> : <Search className="w-3 h-3" />}
                    Cari
                  </button>
                </form>

                {locationTags.length > 0 && (
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const tag = locationTags.find((t) => t.id === e.target.value);
                      if (tag) {
                        handleUpdateMapProps({ centerLat: tag.lat, centerLng: tag.lng, zoom: 17, showMap: true });
                        flashNotice(`Peta melompat ke titik tagging ${tag.name}`);
                      }
                      e.target.value = '';
                    }}
                    className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold max-w-[190px]"
                  >
                    <option value="">Lompat ke Titik Tagging...</option>
                    {locationTags.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.type})
                      </option>
                    ))}
                  </select>
                )}

                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    value={mapCoordInput}
                    onChange={(e) => setMapCoordInput(e.target.value)}
                    placeholder="Lat, Lng manual"
                    className="w-32 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={handleJumpCoordInput}
                    className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold cursor-pointer"
                  >
                    Lompat
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleUseMyGps}
                  className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <LocateFixed className="w-3 h-3 text-sky-600" />
                  GPS Saya
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleAnchorCanvasToMap}
                  className="px-2.5 py-1 rounded-md border border-sky-300 dark:border-sky-700 bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300 text-[11px] font-semibold cursor-pointer"
                >
                  Tancapkan Gambar ke Peta
                </button>
                <button
                  type="button"
                  onClick={handleDisconnectMap}
                  className="px-2.5 py-1 rounded-md border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-[11px] font-semibold cursor-pointer"
                >
                  Putus Peta
                </button>
              </div>
            </div>

            {mapSearchResults.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-200 dark:border-slate-700">
                <span className="text-[11px] font-semibold text-slate-500">Pilih hasil:</span>
                {mapSearchResults.map((res, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      handleUpdateMapProps({
                        centerLat: res.lat,
                        centerLng: res.lng,
                        zoom: Math.max(activeSheet.mapAnchor?.zoom || 16, 17),
                        showMap: true,
                      });
                      setMapSearchResults([]);
                      flashNotice(`Peta diarahkan ke ${res.name}`);
                    }}
                    className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-sky-200 dark:border-sky-800 text-[11px] font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-50 cursor-pointer"
                  >
                    {res.name}
                    {res.address ? ` — ${res.address.slice(0, 32)}` : ''}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* DIRECTORY MODE: Daftar Pekerjaan As-Built Drawing & Tagging */}
      {workspaceMode === 'directory' && (
        <>
          <AsbuiltJobsDirectory
            spbjList={spbjList}
            drawings={drawings}
            locationTags={locationTags}
            onOpenDrawing={handleOpenDrawingFromDirectory}
            onCreateDrawingForSpbj={handleCreateForSpbj}
            onImportKmlForSpbj={handleImportKmlForSpbj}
            onLinkDrawingToSpbj={handleLinkDrawingToSpbj}
            onDownloadPdf={(sheet) => void handleDownloadPdf(sheet)}
            onUpsertLocationTag={handleUpsertTagSafe}
            onDeleteLocationTag={handleDeleteTagSafe}
          />
          {newSheetModal}
          {kmlImportModal}
        </>
      )}

      {/* CANVAS MODE: Empty State when no drawings */}
      {workspaceMode === 'canvas' && !activeSheet && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-8 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl app-accent-soft flex items-center justify-center">
            <Compass className="w-7 h-7" />
          </div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
            Belum Ada Gambar As-Built Drawing
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Buat lembar As-Built Drawing jaringan distribusi baru atau impor langsung dari file koordinat KML / KMZ.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => handleCreateForSpbj(undefined)}
              className="app-accent-btn px-5 py-2.5 rounded-lg text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Buat Sheet As-Built Baru
            </button>
            <button
              type="button"
              onClick={() => handleImportKmlForSpbj(undefined)}
              disabled={isParsingKml}
              className="px-5 py-2.5 rounded-lg text-sm font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Upload className="w-4 h-4" />
              Impor File KML / KMZ
            </button>
          </div>
          {newSheetModal}
          {kmlImportModal}
        </div>
      )}

      {/* CANVAS MODE: Professional Visio 3-Pane Studio */}
      {workspaceMode === 'canvas' && activeSheet && sheetView && (
        <>
          {(pendingLineStart || toolMode === 'add-road' || pendingRoadPoints.length > 0 || statusMessage) && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg app-accent-soft text-xs font-semibold">
              <span>
                {pendingLineStart
                  ? `Titik awal kabel dipilih (${pendingLineStart.label || `${pendingLineStart.x},${pendingLineStart.y}`}) — klik titik/tiang tujuan untuk menyambung.`
                  : toolMode === 'add-road' || pendingRoadPoints.length > 0
                    ? `Mode Gambar Garis Jalan (${pendingRoadPoints.length} titik). Klik jalur jalan pada kanvas lalu tekan "Selesai Garis Jalan" atau double-klik.`
                    : statusMessage}
              </span>
              <div className="flex items-center gap-2">
                {pendingLineStart && (
                  <button
                    type="button"
                    onClick={() => setPendingLineStart(null)}
                    className="underline text-xs cursor-pointer"
                  >
                    Batal Sambung
                  </button>
                )}
                {(toolMode === 'add-road' || pendingRoadPoints.length > 0) && (
                  <>
                    {pendingRoadPoints.length >= 2 && (
                      <button
                        type="button"
                        onClick={handleFinishRoadPath}
                        className="px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Selesai Garis Jalan ({pendingRoadPoints.length} titik)
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setPendingRoadPoints([]);
                        setToolMode('select');
                      }}
                      className="underline text-xs cursor-pointer"
                    >
                      Batal Jalan
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Full-Width CAD Drawing Sheet Frame */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
            <div className="w-full flex flex-col bg-slate-200/75 dark:bg-slate-950">
                {/* Floating Quick Edit & Delete Bar for Selected Canvas Item */}
                {(selectedEntity || toolMode === 'delete-item') && (
                  <div className="px-3 py-1.5 bg-white/95 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    {toolMode === 'delete-item' ? (
                      <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300 font-semibold">
                        <Trash2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Mode Hapus Aktif — klik item gambar mana saja (Tiang, Kabel, Garis Jalan, Topang, atau Label) untuk menghapusnya.</span>
                      </div>
                    ) : (
                      selectedEntity && (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-bold text-slate-800 dark:text-slate-100">
                            {selectedNode && `${NODE_KIND_LABELS[selectedNode.kind]} (${selectedNode.code || selectedNode.id})`}
                            {selectedLine && `Kabel ${selectedLine.kind.toUpperCase()}`}
                            {selectedRoad && `Garis Jalan: ${selectedRoad.name || selectedRoad.id}`}
                            {selectedStay && STAY_KIND_LABELS[selectedStay.kind]}
                            {selectedAnn && `Teks Label`}
                          </span>

                          {selectedRoad && (
                            <div className="flex flex-wrap items-center gap-1">
                              <button
                                type="button"
                                onClick={() => appendRoadEndPoint(selectedRoad.id)}
                                className="px-2 py-0.5 rounded border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 font-semibold cursor-pointer"
                                title="Tambah titik sambungan di ujung garis jalan"
                              >
                                + Titik Ujung
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateRoad(selectedRoad.id, {
                                    smoothCurve: !(selectedRoad.smoothCurve !== false),
                                  })
                                }
                                className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
                              >
                                {selectedRoad.smoothCurve !== false ? 'Kurva Halus' : 'Garis Lurus'}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateRoad(selectedRoad.id, {
                                    borderColor: selectedRoad.borderColor === 'none' ? '#94A3B8' : 'none',
                                  })
                                }
                                className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
                              >
                                {selectedRoad.borderColor === 'none' ? 'Polos' : 'Bertopi Tepi'}
                              </button>
                              <div className="inline-flex items-center border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-800">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateRoad(selectedRoad.id, {
                                      width: Math.max(6, (selectedRoad.width || 24) - 4),
                                    })
                                  }
                                  className="px-1.5 py-0.5 font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 cursor-pointer"
                                  title="Perkecil Lebar Jalan"
                                >
                                  −
                                </button>
                                <span className="px-1.5 font-mono text-[10px] text-slate-600 dark:text-slate-300">
                                  {selectedRoad.width || 24}px
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateRoad(selectedRoad.id, {
                                      width: Math.min(80, (selectedRoad.width || 24) + 4),
                                    })
                                  }
                                  className="px-1.5 py-0.5 font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 cursor-pointer"
                                  title="Perbesar Lebar Jalan"
                                >
                                  +
                                </button>
                              </div>
                            </div>
                          )}

                          {selectedLine && (
                            <button
                              type="button"
                              onClick={() =>
                                updateLine(selectedLine.id, {
                                  kind: selectedLine.kind === 'sutm' ? 'sutr' : 'sutm',
                                })
                              }
                              className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold cursor-pointer"
                            >
                              Ubah ke {selectedLine.kind === 'sutm' ? 'SUTR' : 'SUTM'}
                            </button>
                          )}

                          {selectedStay && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  updateStay(selectedStay.id, {
                                    angleDeg: (selectedStay.angleDeg + 45) % 360,
                                  })
                                }
                                className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold cursor-pointer"
                              >
                                Putar +45°
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const nextKind: AsbuiltStayKind =
                                    selectedStay.kind === 'topang-tarik'
                                      ? 'topang-tekan'
                                      : selectedStay.kind === 'topang-tekan'
                                        ? 'kontramast'
                                        : 'topang-tarik';
                                  updateStay(selectedStay.id, { kind: nextKind });
                                }}
                                className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold cursor-pointer"
                              >
                                {selectedStay.kind === 'topang-tarik'
                                  ? 'Ubah Tekan'
                                  : selectedStay.kind === 'topang-tekan'
                                    ? 'Ubah Kontramast'
                                    : 'Ubah Tarik'}
                              </button>
                            </div>
                          )}

                          {selectedNode && (
                            <div className="flex flex-wrap items-center gap-1">
                              <div className="inline-flex items-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-hidden">
                                <span className="px-1.5 text-[10px] font-semibold text-slate-500">
                                  Balon:
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateNode(selectedNode.id, {
                                      calloutStyle: 'balon',
                                      poleTotal: selectedNode.poleTotal || '12',
                                      calloutDx: 0,
                                      calloutDy: -34,
                                    })
                                  }
                                  className={`px-1.5 py-0.5 font-semibold cursor-pointer ${
                                    (selectedNode.calloutStyle || activeSheet.defaultCalloutStyle) === 'balon' &&
                                    (selectedNode.calloutDy ?? -34) < 0 &&
                                    Math.abs(selectedNode.calloutDx ?? 0) <= 4
                                      ? 'bg-sky-600 text-white'
                                      : 'hover:bg-slate-100 dark:hover:bg-slate-700'
                                  }`}
                                  title="Taruh titik balon tepat di Atas tiang"
                                >
                                  ↑ Atas
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateNode(selectedNode.id, {
                                      calloutStyle: 'balon',
                                      poleTotal: selectedNode.poleTotal || '12',
                                      calloutDx: 0,
                                      calloutDy: 34,
                                    })
                                  }
                                  className={`px-1.5 py-0.5 font-semibold cursor-pointer ${
                                    (selectedNode.calloutStyle || activeSheet.defaultCalloutStyle) === 'balon' &&
                                    (selectedNode.calloutDy ?? 0) > 0 &&
                                    Math.abs(selectedNode.calloutDx ?? 0) <= 4
                                      ? 'bg-sky-600 text-white'
                                      : 'hover:bg-slate-100 dark:hover:bg-slate-700'
                                  }`}
                                  title="Taruh titik balon tepat di Bawah tiang"
                                >
                                  ↓ Bawah
                                </button>
                              </div>

                              {(selectedNode.kind === 'tiang-tm' || selectedNode.kind === 'tiang-tr') && (
                                <div className="inline-flex items-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-hidden">
                                  <button
                                    type="button"
                                    onClick={() => attachStayToNode(selectedNode, 'topang-tarik')}
                                    className="px-1.5 py-0.5 font-semibold hover:bg-sky-50 dark:hover:bg-slate-700 cursor-pointer border-r border-slate-200 dark:border-slate-700"
                                    title="Pasang Topang Tarik di tiang ini"
                                  >
                                    + Tarik
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => attachStayToNode(selectedNode, 'topang-tekan')}
                                    className="px-1.5 py-0.5 font-semibold hover:bg-sky-50 dark:hover:bg-slate-700 cursor-pointer border-r border-slate-200 dark:border-slate-700"
                                    title="Pasang Topang Tekan di tiang ini"
                                  >
                                    + Tekan
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => attachStayToNode(selectedNode, 'kontramast')}
                                    className="px-1.5 py-0.5 font-semibold hover:bg-sky-50 dark:hover:bg-slate-700 cursor-pointer"
                                    title="Pasang Kontramast di tiang ini"
                                  >
                                    + Kontramast
                                  </button>
                                </div>
                              )}

                              <button
                                type="button"
                                onClick={() =>
                                  updateNode(selectedNode.id, { hasGrounding: !selectedNode.hasGrounding })
                                }
                                className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold cursor-pointer"
                              >
                                {selectedNode.hasGrounding ? 'Hapus Arde' : '+ Arde'}
                              </button>
                            </div>
                          )}
                        </div>
                      )
                    )}

                    <div className="flex items-center gap-1.5 ml-auto">
                      {toolMode === 'delete-item' ? (
                        <button
                          type="button"
                          onClick={() => setToolMode('select')}
                          className="px-2.5 py-0.5 rounded bg-slate-900 text-white font-semibold cursor-pointer"
                        >
                          Selesai Hapus
                        </button>
                      ) : (
                        selectedEntity && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setInspectorTab('selected');
                                inspectorPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                              }}
                              className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
                            >
                              Edit Properti
                            </button>
                            {selectedEntity.type !== 'line' && (
                              <button
                                type="button"
                                onClick={() => handleDuplicateEntity(selectedEntity)}
                                className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Copy className="w-3 h-3" />
                                Duplikat
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteEntity(selectedEntity)}
                              className="px-2.5 py-0.5 rounded bg-rose-600 hover:bg-rose-700 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              Hapus Item
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedEntity(null)}
                              className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                              title="Batalkan Pilihan"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )
                      )}
                    </div>
                  </div>
                )}

                {crowdedMetrics.needsAttention && (
                  <div className="px-3 py-1.5 bg-amber-50/95 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-1.5 text-amber-900 dark:text-amber-200 font-semibold">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>
                        Jalur panjang / balon berdekatan ({sheetView?.nodes.length || 0} titik
                        {crowdedMetrics.overlappingBalloons > 0
                          ? `, ${crowdedMetrics.overlappingBalloons} pasang balon bertumpuk`
                          : ''}
                        ). Rapikan balon atau bagi menjadi 2 bagian agar skala lebih lega.
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSpreadBalloons(activeCalloutScale > 0.8 ? 0.75 : activeCalloutScale)}
                        className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-100 font-bold cursor-pointer"
                      >
                        Rapikan &amp; Kecilkan Balon
                      </button>
                      <button
                        type="button"
                        onClick={handleSplitSheetIntoTwoParts}
                        className="px-2.5 py-0.5 rounded bg-amber-600 hover:bg-amber-700 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Scissors className="w-3 h-3" />
                        <span>Bagi Menjadi 2 Bagian</span>
                      </button>
                    </div>
                  </div>
                )}

                <div
                  className="w-full p-2 sm:p-4 overflow-auto relative"
                  onClick={() => setContextMenu(null)}
                >
                  <div
                    className="mx-auto bg-white text-black border-[3px] border-black shadow-xl select-none transition-transform origin-top-left"
                    style={{
                      width: `${Math.max(880, Math.round((1180 * zoomPercent) / 100))}px`,
                      minHeight: `${Math.round((720 * zoomPercent) / 100)}px`,
                    }}
                  >
                    <div className="grid grid-cols-12 h-full">
                      {/* LEFT (~79%): Drawing Canvas + North Compass + Connected Google Maps Layer */}
                      <div
                        ref={canvasBoxRef}
                        className="col-span-9 lg:col-span-10 relative border-r-[1.5px] border-black bg-white overflow-hidden"
                        style={{
                          aspectRatio: `${activeSheet.canvasWidth} / ${activeSheet.canvasHeight}`,
                        }}
                      >
                        {/* Floating Canvas Quick-HUD for effortless panning, fitting & zooming */}
                        <div
                          data-export-ignore="true"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => e.stopPropagation()}
                          className="absolute top-2.5 left-2.5 z-20 flex flex-wrap items-center gap-1 px-1.5 py-1 rounded-xl bg-white/92 dark:bg-slate-900/92 backdrop-blur-md border border-slate-200/90 dark:border-slate-700 shadow-lg text-[11px]"
                        >
                          <button
                            type="button"
                            onClick={() => setToolMode('select')}
                            className={`px-2 py-1 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                              toolMode === 'select' && !isSpacePanning
                                ? 'bg-sky-600 text-white shadow-xs'
                                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                            title="Pilih & geser tiang/balon/kabel (Shortcut: V · Dobel-klik tiang untuk edit)"
                          >
                            <MousePointer2 className="w-3 h-3" />
                            <span>Pilih</span>
                          </button>

                          {isMapVisible && (
                            <button
                              type="button"
                              onClick={() =>
                                setToolMode((prev) => (prev === 'pan-map' ? 'select' : 'pan-map'))
                              }
                              className={`px-2 py-1 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                                toolMode === 'pan-map' || isSpacePanning
                                  ? 'bg-emerald-600 text-white shadow-xs'
                                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                              }`}
                              title="Geser & zoom peta di belakang gambar (Shortcut: H atau tahan Spasi + Seret)"
                            >
                              <Hand className="w-3 h-3" />
                              <span>{isSpacePanning ? 'Spasi: Geser' : 'Geser Peta'}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              setToolMode((prev) =>
                                prev === 'delete-item' ? 'select' : 'delete-item'
                              )
                            }
                            className={`px-2 py-1 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                              toolMode === 'delete-item'
                                ? 'bg-rose-600 text-white shadow-xs'
                                : 'text-slate-600 dark:text-slate-300 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                            }`}
                            title="Klik elemen untuk menghapus (atau tekan tombol Delete)"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>

                          {isMapConnected && (
                            <>
                              <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5" />
                              <button
                                type="button"
                                onClick={() => handleFitMapToContent(false)}
                                className="px-2 py-1 rounded-lg font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 inline-flex items-center gap-1 cursor-pointer"
                                title="Paskan peta otomatis ke seluruh titik KML / tiang (Shortcut: F)"
                              >
                                <Maximize2 className="w-3 h-3" />
                                <span>Paskan</span>
                              </button>

                              {isMapVisible && (
                                <>
                                  <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 overflow-hidden">
                                    <button
                                      type="button"
                                      onClick={() => handleZoomMapStep(-0.5)}
                                      className="px-1.5 py-1 hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer font-bold"
                                      title="Perkecil zoom peta"
                                    >
                                      −
                                    </button>
                                    <span className="px-1.5 text-[10px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                                      Z{(liveCamera?.zoom ?? activeSheet.mapAnchor?.zoom ?? 17).toFixed(1)}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleZoomMapStep(0.5)}
                                      className="px-1.5 py-1 hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer font-bold"
                                      title="Perbesar zoom peta"
                                    >
                                      +
                                    </button>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdateMapProps({
                                        mapTypeId:
                                          (activeSheet.mapAnchor?.mapTypeId || 'satellite') === 'roadmap'
                                            ? 'satellite'
                                            : 'roadmap',
                                        showMap: true,
                                      })
                                    }
                                    className="px-2 py-1 rounded-lg font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                    title="Ganti tampilan peta Satelit / Peta Jalan"
                                  >
                                    {(activeSheet.mapAnchor?.mapTypeId || 'satellite') === 'roadmap'
                                      ? 'Satelit'
                                      : 'Peta Jalan'}
                                  </button>
                                </>
                              )}

                              <button
                                type="button"
                                onClick={() => handleToggleShowMap(!isMapVisible)}
                                className="p-1 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                title={isMapVisible ? 'Sembunyikan Peta' : 'Tampilkan Peta'}
                              >
                                {isMapVisible ? (
                                  <EyeOff className="w-3.5 h-3.5" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </>
                          )}

                          <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5" />
                          <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 overflow-hidden">
                            <button
                              type="button"
                              onClick={() => setZoomPercent((z) => Math.max(60, z - 15))}
                              className="px-1.5 py-1 hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer font-bold"
                              title="Perkecil kertas gambar"
                            >
                              −
                            </button>
                            <span className="px-1.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                              {zoomPercent}%
                            </span>
                            <button
                              type="button"
                              onClick={() => setZoomPercent((z) => Math.min(180, z + 15))}
                              className="px-1.5 py-1 hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer font-bold"
                              title="Perbesar kertas gambar"
                            >
                              +
                            </button>
                          </div>
                        </div>

                        {/* Layer 0: Google Maps Underlay (Only rendered when connected & showMap is ON) */}
                        {isMapVisible && effectiveAnchor && (
                          <div
                            className={`absolute inset-0 z-0 ${
                              toolMode === 'pan-map' || isSpacePanning
                                ? 'pointer-events-auto cursor-grab active:cursor-grabbing'
                                : 'pointer-events-none'
                            }`}
                          >
                            <AsbuiltMapCanvasBridge
                              sheetId={activeSheet.id}
                              cameraJumpToken={cameraJumpToken}
                              center={{
                                lat: effectiveAnchor.centerLat,
                                lng: effectiveAnchor.centerLng,
                              }}
                              zoom={effectiveAnchor.zoom}
                              mapTypeId={activeSheet.mapAnchor?.mapTypeId || 'satellite'}
                              roadOnlyStyle={roadOnlyStyle}
                              interactive={toolMode === 'pan-map' || isSpacePanning}
                              opacity={activeSheet.mapAnchor?.mapOpacity ?? 0.85}
                              onCameraChange={handleCameraChange}
                              onCameraIdle={handleCameraIdle}
                              onQuotaOrError={flashNotice}
                              bridgeRef={mapBridgeRef}
                            />
                          </div>
                        )}

              {/* Layer 1: Vector CAD SVG Canvas (Transparent over map, Crisp white when map hidden) */}
              <svg
                ref={svgRef}
                viewBox={`0 0 ${activeSheet.canvasWidth} ${activeSheet.canvasHeight}`}
                onClick={(e) => {
                  setContextMenu(null);
                  if (toolMode === 'select') {
                    setSelectedEntity(null);
                    return;
                  }
                  handleSvgClick(e);
                }}
                onDoubleClick={() => {
                  if (toolMode === 'add-road' && pendingRoadPoints.length >= 2) {
                    handleFinishRoadPath();
                  }
                }}
                onPointerMove={handleSvgPointerMove}
                onPointerUp={handleSvgPointerUp}
                onPointerLeave={handleSvgPointerUp}
                className={`relative z-10 w-full h-full block touch-none ${
                  isMapVisible ? 'bg-transparent' : 'bg-white'
                } ${
                  toolMode === 'pan-map' || isSpacePanning
                    ? 'pointer-events-none'
                    : toolMode === 'select'
                      ? 'cursor-default'
                      : 'cursor-crosshair'
                }`}
              >
                {showGrid && (
                  <defs>
                    <pattern
                      id="asbuiltGrid"
                      width="40"
                      height="40"
                      patternUnits="userSpaceOnUse"
                    >
                      <path
                        d="M 40 0 L 0 0 0 40"
                        fill="none"
                        stroke={isMapVisible ? 'rgba(255,255,255,0.28)' : '#E2E8F0'}
                        strokeWidth="0.6"
                      />
                    </pattern>
                  </defs>
                )}
                {showGrid && (
                  <rect
                    width={activeSheet.canvasWidth}
                    height={activeSheet.canvasHeight}
                    fill="url(#asbuiltGrid)"
                  />
                )}

                {/* North Compass in Top-Right */}
                <g
                  transform={`translate(${activeSheet.canvasWidth - 46}, 54)`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setInspectorTab('etiket');
                  }}
                  className="cursor-pointer"
                >
                  {isMapVisible && (
                    <circle cx="0" cy="-2" r="24" fill="#FFFFFF" fillOpacity="0.82" />
                  )}
                  <text
                    x="0"
                    y="-24"
                    textAnchor="middle"
                    fontSize="14"
                    fontWeight="600"
                    fill="#0F172A"
                  >
                    {activeSheet.northLabel || 'U'}
                  </text>
                  <g transform={`rotate(${activeSheet.northAngle || 0})`}>
                    <polygon points="0,-18 -4,-4 0,0" fill="#0F172A" />
                    <polygon points="0,18 4,4 0,0" fill="#0F172A" />
                    <polygon
                      points="0,-18 4,-4 14,0 4,4 0,18 -4,4 -14,0 -4,-4"
                      fill="none"
                      stroke="#0F172A"
                      strokeWidth="1.2"
                    />
                  </g>
                </g>

                {/* 0. Clean Solid Road Corridors (Bentangan Garis Jalan Tanpa Garis Putus-Putus) */}
                {(sheetView.roads || []).map((rawRoad) => {
                  const road =
                    draggingRoadDraft && draggingRoadDraft.roadId === rawRoad.id
                      ? { ...rawRoad, points: draggingRoadDraft.points }
                      : rawRoad;
                  if (!road.points || road.points.length < 2) return null;
                  const useSmooth = road.smoothCurve !== false && road.points.length >= 3;
                  const ptsAttr = road.points.map((p) => `${p.x},${p.y}`).join(' ');
                  const smoothD = useSmooth ? buildSmoothSvgPath(road.points) : '';
                  const rW = road.width || 24;
                  const roadOpacity = road.opacity ?? (isMapVisible ? 0.74 : 0.92);
                  const fillColor = road.color || '#CBD5E1';
                  const hasBorder = road.borderColor !== 'none';
                  const borderColor =
                    road.borderColor && road.borderColor !== '#64748B'
                      ? road.borderColor
                      : '#94A3B8';
                  const isSel =
                    selectedEntity?.type === 'road' && selectedEntity.id === road.id;
                  const midIdx = Math.floor((road.points.length - 1) / 2);
                  const mp1 = road.points[midIdx];
                  const mp2 = road.points[midIdx + 1] || mp1;
                  const rMidX = (mp1.x + mp2.x) / 2;
                  const rMidY = (mp1.y + mp2.y) / 2;

                  const renderRoadStroke = (
                    stroke: string,
                    strokeWidth: number,
                    strokeOpacity?: number
                  ) =>
                    useSmooth ? (
                      <path
                        d={smoothD}
                        fill="none"
                        stroke={stroke}
                        strokeWidth={strokeWidth}
                        strokeOpacity={strokeOpacity}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    ) : (
                      <polyline
                        points={ptsAttr}
                        fill="none"
                        stroke={stroke}
                        strokeWidth={strokeWidth}
                        strokeOpacity={strokeOpacity}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    );

                  return (
                    <g
                      key={road.id}
                      onClick={(e) => {
                        if (toolMode === 'delete-item') {
                          e.stopPropagation();
                          deleteRoad(road.id);
                          return;
                        }
                        if (toolMode !== 'select') return;
                        e.stopPropagation();
                        setContextMenu(null);
                        setSelectedEntity({ type: 'road', id: road.id });
                        setInspectorTab('selected');
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setSelectedEntity({ type: 'road', id: road.id });
                        setContextMenu({
                          x: e.clientX,
                          y: e.clientY,
                          entity: { type: 'road', id: road.id },
                        });
                      }}
                      onPointerDown={(e) => {
                        if (toolMode !== 'select' || e.button !== 0) return;
                        e.stopPropagation();
                        const svgPt = getSvgCoords(
                          e as unknown as React.PointerEvent<SVGSVGElement>
                        );
                        draggingRef.current = {
                          type: 'road-body',
                          id: road.id,
                          offsetX: 0,
                          offsetY: 0,
                          startX: svgPt.x,
                          startY: svgPt.y,
                          basePoints: road.points.map((p) => ({ ...p })),
                          moved: false,
                          hasSnapshot: false,
                        };
                      }}
                      className={
                        toolMode === 'delete-item'
                          ? 'cursor-pointer hover:opacity-70'
                          : toolMode === 'select'
                            ? 'cursor-grab active:cursor-grabbing'
                            : ''
                      }
                    >
                      {renderRoadStroke('transparent', rW + 12)}
                      {isSel && renderRoadStroke('#F97316', rW + 5.5, 0.38)}
                      {hasBorder && renderRoadStroke(borderColor, rW + 1.6, roadOpacity)}
                      {renderRoadStroke(fillColor, rW, roadOpacity)}
                      {road.name && (
                        <text
                          x={rMidX}
                          y={rMidY + 3}
                          textAnchor="middle"
                          fontSize="8.5"
                          fontWeight="600"
                          fill="#334155"
                          stroke="#FFFFFF"
                          strokeWidth="2.4"
                          strokeOpacity="0.85"
                          paintOrder="stroke"
                        >
                          {road.name}
                        </text>
                      )}

                      {/* Interactive Flexible Vertex & Midpoint Handles when Road is Selected */}
                      {isSel && toolMode === 'select' && (
                        <g>
                          {road.points.slice(0, -1).map((pt, idx) => {
                            const nextPt = road.points[idx + 1];
                            if (Math.hypot(nextPt.x - pt.x, nextPt.y - pt.y) < 22) return null;
                            const mx = (pt.x + nextPt.x) / 2;
                            const my = (pt.y + nextPt.y) / 2;
                            return (
                              <g
                                key={`mid-${idx}`}
                                transform={`translate(${mx}, ${my})`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  insertRoadPointAfter(road.id, idx);
                                }}
                                onPointerDown={(e) => e.stopPropagation()}
                                className="cursor-pointer"
                              >
                                <circle
                                  cx="0"
                                  cy="0"
                                  r="5"
                                  fill="#FFFFFF"
                                  stroke="#0284C7"
                                  strokeWidth="1.2"
                                />
                                <line x1="-2.5" y1="0" x2="2.5" y2="0" stroke="#0284C7" strokeWidth="1.3" />
                                <line x1="0" y1="-2.5" x2="0" y2="2.5" stroke="#0284C7" strokeWidth="1.3" />
                              </g>
                            );
                          })}
                          {road.points.map((pt, idx) => (
                            <circle
                              key={`vx-${idx}`}
                              cx={pt.x}
                              cy={pt.y}
                              r="5.5"
                              fill="#FFFFFF"
                              stroke="#F97316"
                              strokeWidth="2"
                              onDoubleClick={(e) => {
                                e.stopPropagation();
                                deleteRoadPointAt(road.id, idx);
                              }}
                              onContextMenu={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setContextMenu({
                                  x: e.clientX,
                                  y: e.clientY,
                                  entity: { type: 'road', id: road.id },
                                  roadVertexIndex: idx,
                                });
                              }}
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                const svgPt = getSvgCoords(
                                  e as unknown as React.PointerEvent<SVGSVGElement>
                                );
                                const draftPts = road.points.map((p) => ({ ...p }));
                                draggingRoadDraftRef.current = {
                                  roadId: road.id,
                                  points: draftPts,
                                };
                                setDraggingRoadDraft({
                                  roadId: road.id,
                                  points: draftPts,
                                });
                                draggingRef.current = {
                                  type: 'road-vertex',
                                  id: road.id,
                                  vertexIndex: idx,
                                  offsetX: svgPt.x - pt.x,
                                  offsetY: svgPt.y - pt.y,
                                  hasSnapshot: false,
                                };
                              }}
                              className="cursor-grab active:cursor-grabbing"
                            />
                          ))}
                        </g>
                      )}
                    </g>
                  );
                })}

                {/* Magnetic Auto-Snap Indicator while dragging a pole near a road */}
                {snapPreviewPt && (
                  <g transform={`translate(${snapPreviewPt.x}, ${snapPreviewPt.y})`} className="pointer-events-none">
                    <circle
                      cx="0"
                      cy="0"
                      r="14"
                      fill="#0284C7"
                      fillOpacity="0.18"
                      stroke="#0284C7"
                      strokeWidth="1.6"
                      strokeDasharray="3,2"
                    />
                  </g>
                )}

                {/* Pending Road Path Preview (Clean solid guide) */}
                {pendingRoadPoints.length > 0 && (
                  <g>
                    {pendingRoadPoints.length >= 2 && (
                      <polyline
                        points={pendingRoadPoints.map((p) => `${p.x},${p.y}`).join(' ')}
                        fill="none"
                        stroke="#0284C7"
                        strokeWidth="18"
                        strokeOpacity="0.22"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}
                    {pendingRoadPoints.length >= 2 && (
                      <polyline
                        points={pendingRoadPoints.map((p) => `${p.x},${p.y}`).join(' ')}
                        fill="none"
                        stroke="#0284C7"
                        strokeWidth="1.5"
                        strokeOpacity="0.65"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}
                    {pendingRoadPoints.map((p, i) => (
                      <circle
                        key={i}
                        cx={p.x}
                        cy={p.y}
                        r="4.5"
                        fill="#0284C7"
                        stroke="#FFFFFF"
                        strokeWidth="1.5"
                      />
                    ))}
                  </g>
                )}

                {/* Pending line start indicator */}
                {pendingLineStart && (
                  <circle
                    cx={pendingLineStart.x}
                    cy={pendingLineStart.y}
                    r="11"
                    fill="none"
                    stroke="#0284C7"
                    strokeWidth="2"
                    strokeDasharray="3,2"
                  />
                )}

                {/* 1. Cables / Lines */}
                {sheetView.lines.map((line) => {
                  const color = WORK_STATUS_COLORS[line.workStatus];
                  const isSel =
                    selectedEntity?.type === 'line' && selectedEntity.id === line.id;
                  const dx = line.x2 - line.x1;
                  const dy = line.y2 - line.y1;
                  const dist = Math.hypot(dx, dy) || 1;
                  const nx = -dy / dist;
                  const ny = dx / dist;
                  const midX = (line.x1 + line.x2) / 2 + nx * 10;
                  const midY = (line.y1 + line.y2) / 2 + ny * 10;
                  const spanLabel = [
                    line.label,
                    line.lengthMeters ? `${line.lengthMeters} m` : '',
                  ]
                    .filter(Boolean)
                    .join(' ');
                  return (
                    <g
                      key={line.id}
                      onClick={(e) => {
                        if (toolMode === 'delete-item') {
                          e.stopPropagation();
                          deleteLine(line.id);
                          return;
                        }
                        if (toolMode !== 'select') return;
                        e.stopPropagation();
                        setContextMenu(null);
                        setSelectedEntity({ type: 'line', id: line.id });
                        setInspectorTab('selected');
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setSelectedEntity({ type: 'line', id: line.id });
                        setContextMenu({
                          x: e.clientX,
                          y: e.clientY,
                          entity: { type: 'line', id: line.id },
                        });
                      }}
                      className={`cursor-pointer ${toolMode === 'delete-item' ? 'hover:opacity-70' : ''}`}
                    >
                      {/* Invisible wide hit-target */}
                      <line
                        x1={line.x1}
                        y1={line.y1}
                        x2={line.x2}
                        y2={line.y2}
                        stroke="transparent"
                        strokeWidth="14"
                      />
                      {isSel && (
                        <line
                          x1={line.x1}
                          y1={line.y1}
                          x2={line.x2}
                          y2={line.y2}
                          stroke="#F97316"
                          strokeWidth="6"
                          strokeOpacity="0.35"
                        />
                      )}
                      <line
                        x1={line.x1}
                        y1={line.y1}
                        x2={line.x2}
                        y2={line.y2}
                        stroke={color}
                        strokeWidth="2"
                        strokeDasharray={line.kind === 'sutm' ? '12,4,2.5,4' : undefined}
                      />
                      {spanLabel && (
                        <g transform={`translate(${midX}, ${midY})`}>
                          <rect
                            x={-(spanLabel.length * 3.3 + 4)}
                            y="-7.5"
                            width={spanLabel.length * 6.6 + 8}
                            height="12"
                            rx="3"
                            fill="#FFFFFF"
                            fillOpacity="0.88"
                          />
                          <text
                            textAnchor="middle"
                            y="1.5"
                            fontSize="9.5"
                            fontWeight="700"
                            fill="#0F172A"
                          >
                            {spanLabel}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}

                {/* 2. Stays (Topang Tarik, Topang Tekan & Kontramast) */}
                {sheetView.stays.map((stay) => {
                  const color = WORK_STATUS_COLORS[stay.workStatus];
                  const isSel =
                    selectedEntity?.type === 'stay' && selectedEntity.id === stay.id;
                  const rad = (stay.angleDeg * Math.PI) / 180;
                  const len = stay.length || 32;
                  const ex = stay.x + Math.cos(rad) * len;
                  const ey = stay.y + Math.sin(rad) * len;
                  const isKontramast = stay.kind === 'kontramast';
                  const isTekan = stay.kind === 'topang-tekan';
                  const px = -Math.sin(rad);
                  const py = Math.cos(rad);
                  const headLen = 8.5;
                  const tipOffset = isTekan ? (stay.nodeId ? 8 : 5) : 0;
                  const tipX = isTekan ? stay.x + Math.cos(rad) * tipOffset : ex;
                  const tipY = isTekan ? stay.y + Math.sin(rad) * tipOffset : ey;
                  const tarikStartOffset = stay.nodeId ? 7 : 4.5;
                  const shaftStartX = isTekan
                    ? stay.x + Math.cos(rad) * (tipOffset + 6)
                    : stay.x + Math.cos(rad) * tarikStartOffset;
                  const shaftStartY = isTekan
                    ? stay.y + Math.sin(rad) * (tipOffset + 6)
                    : stay.y + Math.sin(rad) * tarikStartOffset;
                  const shaftEndX = isTekan ? ex : stay.x + Math.cos(rad) * Math.max(tarikStartOffset + 4, len - 5.5);
                  const shaftEndY = isTekan ? ey : stay.y + Math.sin(rad) * Math.max(tarikStartOffset + 4, len - 5.5);
                  const headAngle = isTekan ? rad + Math.PI : rad;
                  const a1 = headAngle + Math.PI * 0.82;
                  const a2 = headAngle - Math.PI * 0.82;
                  const p1x = tipX + Math.cos(a1) * headLen;
                  const p1y = tipY + Math.sin(a1) * headLen;
                  const p2x = tipX + Math.cos(a2) * headLen;
                  const p2y = tipY + Math.sin(a2) * headLen;
                  const kmLineEx = stay.x + Math.cos(rad) * Math.max(4, len - 5);
                  const kmLineEy = stay.y + Math.sin(rad) * Math.max(4, len - 5);
                  const kmMidX = (stay.x + kmLineEx) / 2;
                  const kmMidY = (stay.y + kmLineEy) / 2;
                  const kmBarX = ex + Math.cos(rad) * 6;
                  const kmBarY = ey + Math.sin(rad) * 6;
                  return (
                    <g
                      key={stay.id}
                      onClick={(e) => {
                        if (toolMode === 'delete-item') {
                          e.stopPropagation();
                          deleteStay(stay.id);
                          return;
                        }
                        if (toolMode !== 'select') return;
                        e.stopPropagation();
                        setContextMenu(null);
                        setSelectedEntity({ type: 'stay', id: stay.id });
                        setInspectorTab('selected');
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setSelectedEntity({ type: 'stay', id: stay.id });
                        setContextMenu({
                          x: e.clientX,
                          y: e.clientY,
                          entity: { type: 'stay', id: stay.id },
                        });
                      }}
                      onPointerDown={(e) => {
                        if (toolMode !== 'select' || stay.nodeId) return;
                        e.stopPropagation();
                        const pt = getSvgCoords(e as unknown as React.PointerEvent<SVGSVGElement>);
                        draggingRef.current = {
                          type: 'stay',
                          id: stay.id,
                          offsetX: pt.x - stay.x,
                          offsetY: pt.y - stay.y,
                          hasSnapshot: false,
                        };
                      }}
                      className={`cursor-pointer ${toolMode === 'delete-item' ? 'hover:opacity-70' : ''}`}
                    >
                      <line
                        x1={stay.x}
                        y1={stay.y}
                        x2={ex}
                        y2={ey}
                        stroke="transparent"
                        strokeWidth="14"
                      />
                      {isSel && (
                        <line
                          x1={stay.x}
                          y1={stay.y}
                          x2={ex}
                          y2={ey}
                          stroke="#F97316"
                          strokeWidth="7"
                          strokeOpacity="0.4"
                        />
                      )}
                      {isKontramast ? (
                        <g>
                          <line
                            x1={stay.x}
                            y1={stay.y}
                            x2={kmLineEx}
                            y2={kmLineEy}
                            stroke={color}
                            strokeWidth="1.6"
                          />
                          <line
                            x1={kmMidX - px * 3.5}
                            y1={kmMidY - py * 3.5}
                            x2={kmMidX + px * 3.5}
                            y2={kmMidY + py * 3.5}
                            stroke={color}
                            strokeWidth="1.3"
                          />
                          <circle
                            cx={ex}
                            cy={ey}
                            r="4.5"
                            fill="#FFFFFF"
                            stroke={color}
                            strokeWidth="1.5"
                          />
                          <circle cx={ex} cy={ey} r="1.4" fill={color} />
                          <line
                            x1={kmBarX - px * 6.5}
                            y1={kmBarY - py * 6.5}
                            x2={kmBarX + px * 6.5}
                            y2={kmBarY + py * 6.5}
                            stroke={color}
                            strokeWidth="1.8"
                          />
                        </g>
                      ) : (
                        <>
                          {!stay.nodeId && (
                            <circle
                              cx={stay.x}
                              cy={stay.y}
                              r="4.5"
                              fill="#FFFFFF"
                              stroke={color}
                              strokeWidth="1.5"
                            />
                          )}
                          <line
                            x1={shaftStartX}
                            y1={shaftStartY}
                            x2={shaftEndX}
                            y2={shaftEndY}
                            stroke={color}
                            strokeWidth="1.6"
                          />
                          <polygon
                            points={`${tipX},${tipY} ${p1x},${p1y} ${p2x},${p2y}`}
                            fill={color}
                            stroke="#FFFFFF"
                            strokeWidth="0.9"
                            paintOrder="stroke"
                          />
                        </>
                      )}
                      {isSel && toolMode === 'select' && (
                        <circle
                          cx={ex}
                          cy={ey}
                          r="4.5"
                          fill="#FFFFFF"
                          stroke="#F97316"
                          strokeWidth="1.6"
                          className="cursor-grab active:cursor-grabbing"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            draggingRef.current = {
                              type: 'stay-tip',
                              id: stay.id,
                              offsetX: 0,
                              offsetY: 0,
                              hasSnapshot: false,
                            };
                          }}
                        />
                      )}
                    </g>
                  );
                })}

                {/* 3. Nodes (Tiang, Gardu, Bangunan, Power House, Cubicle, Proteksi, Grounding, Callout) */}
                {sheetView.nodes.map((node) => {
                  const color = WORK_STATUS_COLORS[node.workStatus];
                  const isSel =
                    selectedEntity?.type === 'node' && selectedEntity.id === node.id;
                  const r = 7;
                  const isBuilding = node.kind === 'bangunan' || node.kind === 'power-house';
                  const bWidth = node.width || (node.kind === 'power-house' ? 62 : 56);
                  const bHeight = node.height || (node.kind === 'power-house' ? 40 : 36);
                  const rotDeg = node.rotationDeg || 0;

                  // Grounding geometry
                  const dir = node.groundingDir || 'bottom';
                  let ux = 0;
                  let uy = 1;
                  if (dir === 'left') {
                    ux = -1;
                    uy = 0;
                  } else if (dir === 'right') {
                    ux = 1;
                    uy = 0;
                  } else if (dir === 'top') {
                    ux = 0;
                    uy = -1;
                  }
                  const px = -uy;
                  const py = ux;
                  const gsX = node.x + ux * (r + 1);
                  const gsY = node.y + uy * (r + 1);
                  const geX = node.x + ux * (r + 12);
                  const geY = node.y + uy * (r + 12);

                  // Callout box / balloon dimensions
                  const effectiveStyle: AsbuiltCalloutStyle =
                    node.calloutStyle || activeSheet.defaultCalloutStyle || 'kotak';
                  const hasParts = Boolean(node.poleIndex || node.poleTotal);
                  const pillW = hasParts ? 44 : 26;
                  const pillH = 16;
                  const boxCx =
                    node.x + (node.calloutDx ?? (effectiveStyle === 'balon' ? 0 : 28));
                  const boxCy =
                    node.y + (node.calloutDy ?? (effectiveStyle === 'balon' ? -34 : 0));
                  const balloonStroke = isSel ? '#F97316' : node.balloonColor || '#B91C1C';
                  const calloutDist = Math.hypot(boxCx - node.x, boxCy - node.y);
                  const showExternalCallout = isBuilding
                    ? Boolean(node.poleIndex || node.poleTotal || node.balloonBottomText)
                    : Boolean(node.code || node.poleIndex || node.poleTotal);

                  return (
                    <g
                      key={node.id}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setSelectedEntity({ type: 'node', id: node.id });
                        setInspectorTab('selected');
                        inspectorPanelRef.current?.scrollIntoView({
                          behavior: 'smooth',
                          block: 'nearest',
                        });
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setContextMenu(null);
                        if (toolMode === 'delete-item') {
                          deleteNode(node.id);
                          return;
                        }
                        if (toolMode === 'add-sutm' || toolMode === 'add-sutr') {
                          if (!pendingLineStart) {
                            setPendingLineStart({
                              x: node.x,
                              y: node.y,
                              nodeId: node.id,
                              label: node.code,
                            });
                            flashNotice(
                              `Titik awal: ${node.code || node.id}. Klik tiang/titik tujuan berikutnya.`
                            );
                          } else if (pendingLineStart.nodeId !== node.id) {
                            const lineKind: AsbuiltLineKind =
                              toolMode === 'add-sutm' ? 'sutm' : 'sutr';
                            const newLine: AsbuiltLine = {
                              id: `L-${Date.now().toString().slice(-5)}`,
                              kind: lineKind,
                              workStatus: activeWorkStatus,
                              fromNodeId: pendingLineStart.nodeId,
                              toNodeId: node.id,
                              x1: pendingLineStart.x,
                              y1: pendingLineStart.y,
                              x2: node.x,
                              y2: node.y,
                              label: '',
                            };
                            commitSheet({
                              ...activeSheet,
                              lines: [...activeSheet.lines, newLine],
                            });
                            setPendingLineStart(null);
                            setSelectedEntity({ type: 'line', id: newLine.id });
                            setInspectorTab('selected');
                            flashNotice(
                              `${lineKind === 'sutm' ? 'Kabel SUTM' : 'Kabel SUTR'} terhubung`
                            );
                          }
                          return;
                        }
                        if (
                          toolMode === 'add-topang-tarik' ||
                          toolMode === 'add-topang-tekan' ||
                          toolMode === 'add-kontramast'
                        ) {
                          const stayKind: AsbuiltStayKind =
                            toolMode === 'add-topang-tarik'
                              ? 'topang-tarik'
                              : toolMode === 'add-topang-tekan'
                                ? 'topang-tekan'
                                : 'kontramast';
                          const newStay: AsbuiltStay = {
                            id: `S-${Date.now().toString().slice(-5)}`,
                            kind: stayKind,
                            workStatus: activeWorkStatus,
                            nodeId: node.id,
                            x: node.x,
                            y: node.y,
                            angleDeg: defaultPoleStayAngle,
                            length: stayKind === 'kontramast' ? 40 : 36,
                          };
                          commitSheet({
                            ...activeSheet,
                            stays: [...activeSheet.stays, newStay],
                            legendItems: mergeMissingLegendSymbol(activeSheet.legendItems, stayKind),
                          });
                          setSelectedEntity({ type: 'stay', id: newStay.id });
                          setInspectorTab('selected');
                          flashNotice(`${STAY_KIND_LABELS[stayKind]} terpasang pada tiang`);
                          return;
                        }
                        if (
                          effectiveStyle === 'balon' &&
                          node.calloutDx === 28 &&
                          (node.calloutDy === -10 || node.calloutDy === undefined)
                        ) {
                          updateNode(node.id, {
                            calloutDx: 0,
                            calloutDy: defaultBalloonSide === 'bottom' ? 34 : -34,
                          });
                        }
                        setSelectedEntity({ type: 'node', id: node.id });
                        setInspectorTab('selected');
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setSelectedEntity({ type: 'node', id: node.id });
                        setContextMenu({
                          x: e.clientX,
                          y: e.clientY,
                          entity: { type: 'node', id: node.id },
                        });
                      }}
                      onPointerDown={(e) => {
                        if (toolMode !== 'select') return;
                        e.stopPropagation();
                        setSelectedEntity({ type: 'node', id: node.id });
                        setInspectorTab('selected');
                        const pt = getSvgCoords(
                          e as unknown as React.PointerEvent<SVGSVGElement>
                        );
                        draggingRef.current = {
                          type: 'node',
                          id: node.id,
                          offsetX: pt.x - node.x,
                          offsetY: pt.y - node.y,
                          hasSnapshot: false,
                        };
                      }}
                      className={`cursor-pointer ${toolMode === 'delete-item' ? 'hover:opacity-70' : ''}`}
                    >
                      {/* Selection halo */}
                      {isSel && (
                        isBuilding ? (
                          <rect
                            x={node.x - bWidth / 2 - 5}
                            y={node.y - bHeight / 2 - 5}
                            width={bWidth + 10}
                            height={bHeight + 10}
                            rx="3"
                            transform={rotDeg ? `rotate(${rotDeg} ${node.x} ${node.y})` : undefined}
                            fill="none"
                            stroke="#F97316"
                            strokeWidth="2.4"
                            strokeDasharray="4,2"
                          />
                        ) : (
                          <circle
                            cx={node.x}
                            cy={node.y}
                            r={node.kind === 'tiang-tm' || node.kind === 'tiang-tr' ? r + 6 : 16}
                            fill="none"
                            stroke="#F97316"
                            strokeWidth="2.5"
                            strokeDasharray="3,2"
                          />
                        )
                      )}

                      {/* Grounding Symbol */}
                      {node.hasGrounding && (
                        <g stroke={color} strokeWidth="1.2">
                          <line x1={gsX} y1={gsY} x2={geX} y2={geY} />
                          {[6.5, 4.5, 2.5].map((bw, idx) => {
                            const bx = geX + ux * (idx * 3.2);
                            const by = geY + uy * (idx * 3.2);
                            return (
                              <line
                                key={idx}
                                x1={bx - px * bw}
                                y1={by - py * bw}
                                x2={bx + px * bw}
                                y2={by + py * bw}
                              />
                            );
                          })}
                        </g>
                      )}

                      {/* Node Symbol */}
                      {node.kind === 'tiang-tm' && (
                        <circle
                          cx={node.x}
                          cy={node.y}
                          r={r}
                          fill={color}
                          stroke={color}
                          strokeWidth="1.5"
                        />
                      )}

                      {node.kind === 'tiang-tr' && (
                        <g>
                          <circle
                            cx={node.x}
                            cy={node.y}
                            r={r}
                            fill="#FFFFFF"
                            stroke={color}
                            strokeWidth="1.6"
                          />
                          <path
                            d={`M ${node.x} ${node.y - r} A ${r} ${r} 0 0 0 ${node.x} ${
                              node.y + r
                            } Z`}
                            fill={color}
                          />
                          <line
                            x1={node.x}
                            y1={node.y - r}
                            x2={node.x}
                            y2={node.y + r}
                            stroke={color}
                            strokeWidth="1.3"
                          />
                        </g>
                      )}

                      {node.kind === 'gardu-cantol' && (
                        <g>
                          <polygon
                            points={`${node.x},${node.y - 10} ${node.x - 6},${node.y - 2} ${
                              node.x + 6
                            },${node.y - 2}`}
                            fill="#FFFFFF"
                            stroke={color}
                            strokeWidth="1.5"
                          />
                          <line
                            x1={node.x - 5.2}
                            y1={node.y - 2}
                            x2={node.x - 5.2}
                            y2={node.y + 9}
                            stroke={color}
                            strokeWidth="1.5"
                          />
                          <line
                            x1={node.x + 5.2}
                            y1={node.y - 2}
                            x2={node.x + 5.2}
                            y2={node.y + 9}
                            stroke={color}
                            strokeWidth="1.5"
                          />
                          <circle
                            cx={node.x}
                            cy={node.y + 3.5}
                            r={4.5}
                            fill="#FFFFFF"
                            stroke={color}
                            strokeWidth="1.5"
                          />
                        </g>
                      )}

                      {node.kind === 'gardu-portal' && (
                        <g>
                          <line
                            x1={node.x - 12.5}
                            y1={node.y - 6.5}
                            x2={node.x - 12.5}
                            y2={node.y + 6.5}
                            stroke={color}
                            strokeWidth="1.5"
                          />
                          <circle
                            cx={node.x - 9}
                            cy={node.y}
                            r="2.8"
                            fill="#FFFFFF"
                            stroke={color}
                            strokeWidth="1.4"
                          />
                          <rect
                            x={node.x - 5}
                            y={node.y - 5}
                            width="10"
                            height="10"
                            fill="#FFFFFF"
                            stroke={color}
                            strokeWidth="1.5"
                          />
                          <circle
                            cx={node.x + 9}
                            cy={node.y}
                            r="2.8"
                            fill="#FFFFFF"
                            stroke={color}
                            strokeWidth="1.4"
                          />
                          <line
                            x1={node.x + 12.5}
                            y1={node.y - 6.5}
                            x2={node.x + 12.5}
                            y2={node.y + 6.5}
                            stroke={color}
                            strokeWidth="1.5"
                          />
                        </g>
                      )}

                      {node.kind === 'bangunan' && (
                        <g transform={rotDeg ? `rotate(${rotDeg} ${node.x} ${node.y})` : undefined}>
                          <rect
                            x={node.x - bWidth / 2}
                            y={node.y - bHeight / 2}
                            width={bWidth}
                            height={bHeight}
                            fill="#F8FAFC"
                            fillOpacity="0.92"
                            stroke={color}
                            strokeWidth="1.7"
                          />
                          <line
                            x1={node.x - bWidth / 2}
                            y1={node.y - bHeight / 2 + bHeight * 0.35}
                            x2={node.x - bWidth / 2 + bWidth * 0.25}
                            y2={node.y - bHeight / 2}
                            stroke="#94A3B8"
                            strokeWidth="1"
                          />
                          <line
                            x1={node.x + bWidth / 2 - bWidth * 0.25}
                            y1={node.y + bHeight / 2}
                            x2={node.x + bWidth / 2}
                            y2={node.y + bHeight / 2 - bHeight * 0.35}
                            stroke="#94A3B8"
                            strokeWidth="1"
                          />
                          {node.code && (
                            <text
                              x={node.x}
                              y={node.y + 3.5}
                              textAnchor="middle"
                              fontSize="9.5"
                              fontWeight="700"
                              fill={color}
                            >
                              {node.code}
                            </text>
                          )}
                        </g>
                      )}

                      {node.kind === 'power-house' && (
                        <g transform={rotDeg ? `rotate(${rotDeg} ${node.x} ${node.y})` : undefined}>
                          <rect
                            x={node.x - bWidth / 2}
                            y={node.y - bHeight / 2}
                            width={bWidth}
                            height={bHeight}
                            fill="#F1F5F9"
                            fillOpacity="0.95"
                            stroke={color}
                            strokeWidth="1.9"
                          />
                          <rect
                            x={node.x - bWidth / 2 + 3.5}
                            y={node.y - bHeight / 2 + 3.5}
                            width={Math.max(8, bWidth - 7)}
                            height={Math.max(8, bHeight - 7)}
                            fill="none"
                            stroke={color}
                            strokeWidth="0.9"
                          />
                          <text
                            x={node.x}
                            y={node.y + 4}
                            textAnchor="middle"
                            fontSize="10.5"
                            fontWeight="800"
                            fill={color}
                          >
                            {node.code || 'PH'}
                          </text>
                        </g>
                      )}

                      {(node.kind === 'cubicle-incoming' || node.kind === 'cubicle-outgoing') && (
                        <g transform={rotDeg ? `rotate(${rotDeg} ${node.x} ${node.y})` : undefined}>
                          <rect
                            x={node.x - 9}
                            y={node.y - 9}
                            width="18"
                            height="18"
                            fill="#FFFFFF"
                            stroke={color}
                            strokeWidth="1.5"
                          />
                          <line
                            x1={node.x - 14}
                            y1={node.y}
                            x2={node.x - 4.5}
                            y2={node.y}
                            stroke={color}
                            strokeWidth="1.5"
                          />
                          <line
                            x1={node.x + 4.5}
                            y1={node.y}
                            x2={node.x + 14}
                            y2={node.y}
                            stroke={color}
                            strokeWidth="1.5"
                          />
                          <line
                            x1={node.x - 4.5}
                            y1={node.y}
                            x2={node.x + 4.2}
                            y2={node.y - 4.5}
                            stroke={color}
                            strokeWidth="1.4"
                          />
                          {node.kind === 'cubicle-incoming' ? (
                            <polygon
                              points={`${node.x - 5.2},${node.y} ${node.x - 10.5},${node.y - 3.2} ${node.x - 10.5},${node.y + 3.2}`}
                              fill={color}
                            />
                          ) : (
                            <polygon
                              points={`${node.x + 14.5},${node.y} ${node.x + 9.2},${node.y - 3.2} ${node.x + 9.2},${node.y + 3.2}`}
                              fill={color}
                            />
                          )}
                        </g>
                      )}

                      {node.kind === 'pmcb' && (
                        <g transform={rotDeg ? `rotate(${rotDeg} ${node.x} ${node.y})` : undefined}>
                          <line
                            x1={node.x - 14}
                            y1={node.y}
                            x2={node.x - 9}
                            y2={node.y}
                            stroke={color}
                            strokeWidth="1.5"
                          />
                          <rect
                            x={node.x - 9}
                            y={node.y - 9}
                            width="18"
                            height="18"
                            fill="#FFFFFF"
                            stroke={color}
                            strokeWidth="1.5"
                          />
                          <rect
                            x={node.x - 4.5}
                            y={node.y - 4.5}
                            width="9"
                            height="9"
                            fill={color}
                          />
                          <line
                            x1={node.x + 9}
                            y1={node.y}
                            x2={node.x + 14}
                            y2={node.y}
                            stroke={color}
                            strokeWidth="1.5"
                          />
                        </g>
                      )}

                      {node.kind === 'lbs' && (
                        <g transform={rotDeg ? `rotate(${rotDeg} ${node.x} ${node.y})` : undefined}>
                          <line
                            x1={node.x - 14}
                            y1={node.y}
                            x2={node.x - 5.5}
                            y2={node.y}
                            stroke={color}
                            strokeWidth="1.6"
                          />
                          <line
                            x1={node.x + 5.5}
                            y1={node.y}
                            x2={node.x + 14}
                            y2={node.y}
                            stroke={color}
                            strokeWidth="1.6"
                          />
                          <line
                            x1={node.x - 5}
                            y1={node.y}
                            x2={node.x + 5.2}
                            y2={node.y - 6}
                            stroke={color}
                            strokeWidth="1.6"
                          />
                          <circle
                            cx={node.x - 5.5}
                            cy={node.y}
                            r="2"
                            fill="#FFFFFF"
                            stroke={color}
                            strokeWidth="1.3"
                          />
                          <circle cx={node.x + 5.5} cy={node.y} r="2.7" fill={color} />
                        </g>
                      )}

                      {node.kind === 'fco' && (
                        <g transform={rotDeg ? `rotate(${rotDeg} ${node.x} ${node.y})` : undefined}>
                          <line
                            x1={node.x - 14}
                            y1={node.y}
                            x2={node.x - 5.5}
                            y2={node.y}
                            stroke={color}
                            strokeWidth="1.6"
                          />
                          <line
                            x1={node.x + 5.5}
                            y1={node.y}
                            x2={node.x + 14}
                            y2={node.y}
                            stroke={color}
                            strokeWidth="1.6"
                          />
                          <line
                            x1={node.x - 5.5}
                            y1={node.y + 1.5}
                            x2={node.x + 5.5}
                            y2={node.y - 5.5}
                            stroke={color}
                            strokeWidth="1.6"
                          />
                          <rect
                            x={node.x - 3.5}
                            y={node.y - 4.2}
                            width="7"
                            height="4"
                            fill="#FFFFFF"
                            stroke={color}
                            strokeWidth="1.3"
                          />
                          <circle
                            cx={node.x - 5.5}
                            cy={node.y}
                            r="1.8"
                            fill="#FFFFFF"
                            stroke={color}
                            strokeWidth="1.2"
                          />
                          <circle
                            cx={node.x + 5.5}
                            cy={node.y}
                            r="1.8"
                            fill="#FFFFFF"
                            stroke={color}
                            strokeWidth="1.2"
                          />
                        </g>
                      )}

                      {node.kind === 'arrester' && (
                        <g transform={rotDeg ? `rotate(${rotDeg} ${node.x} ${node.y})` : undefined}>
                          <line
                            x1={node.x}
                            y1={node.y - 13}
                            x2={node.x}
                            y2={node.y - 6.5}
                            stroke={color}
                            strokeWidth="1.6"
                          />
                          <rect
                            x={node.x - 4.5}
                            y={node.y - 6.5}
                            width="9"
                            height="10.5"
                            fill="#FFFFFF"
                            stroke={color}
                            strokeWidth="1.5"
                          />
                          <polyline
                            points={`${node.x - 2.2},${node.y - 4} ${node.x + 2.2},${node.y - 2} ${node.x - 2.2},${node.y} ${node.x + 2.2},${node.y + 2}`}
                            fill="none"
                            stroke={color}
                            strokeWidth="1.3"
                          />
                          <line
                            x1={node.x}
                            y1={node.y + 4}
                            x2={node.x}
                            y2={node.y + 8.5}
                            stroke={color}
                            strokeWidth="1.6"
                          />
                          <line
                            x1={node.x - 4.5}
                            y1={node.y + 8.5}
                            x2={node.x + 4.5}
                            y2={node.y + 8.5}
                            stroke={color}
                            strokeWidth="1.5"
                          />
                          <line
                            x1={node.x - 2.5}
                            y1={node.y + 11}
                            x2={node.x + 2.5}
                            y2={node.y + 11}
                            stroke={color}
                            strokeWidth="1.3"
                          />
                        </g>
                      )}

                      {node.kind === 'recloser' && (
                        <g transform={rotDeg ? `rotate(${rotDeg} ${node.x} ${node.y})` : undefined}>
                          <line
                            x1={node.x - 14}
                            y1={node.y}
                            x2={node.x - 9}
                            y2={node.y}
                            stroke={color}
                            strokeWidth="1.5"
                          />
                          <rect
                            x={node.x - 9}
                            y={node.y - 9}
                            width="18"
                            height="18"
                            fill="#FFFFFF"
                            stroke={color}
                            strokeWidth="1.5"
                          />
                          <circle
                            cx={node.x}
                            cy={node.y}
                            r="6.2"
                            fill="#FFFFFF"
                            stroke={color}
                            strokeWidth="1.2"
                          />
                          <text
                            x={node.x}
                            y={node.y + 3.2}
                            textAnchor="middle"
                            fontSize="9"
                            fontWeight="800"
                            fill={color}
                          >
                            R
                          </text>
                          <line
                            x1={node.x + 9}
                            y1={node.y}
                            x2={node.x + 14}
                            y2={node.y}
                            stroke={color}
                            strokeWidth="1.5"
                          />
                        </g>
                      )}

                      {node.kind === 'ds' && (
                        <g transform={rotDeg ? `rotate(${rotDeg} ${node.x} ${node.y})` : undefined}>
                          <line
                            x1={node.x - 14}
                            y1={node.y}
                            x2={node.x - 5.5}
                            y2={node.y}
                            stroke={color}
                            strokeWidth="1.6"
                          />
                          <line
                            x1={node.x + 5.5}
                            y1={node.y}
                            x2={node.x + 14}
                            y2={node.y}
                            stroke={color}
                            strokeWidth="1.6"
                          />
                          <line
                            x1={node.x + 5.5}
                            y1={node.y - 4}
                            x2={node.x + 5.5}
                            y2={node.y + 4}
                            stroke={color}
                            strokeWidth="1.6"
                          />
                          <line
                            x1={node.x - 5.5}
                            y1={node.y}
                            x2={node.x + 4.8}
                            y2={node.y - 6.8}
                            stroke={color}
                            strokeWidth="1.6"
                          />
                          <circle
                            cx={node.x - 5.5}
                            cy={node.y}
                            r="1.9"
                            fill="#FFFFFF"
                            stroke={color}
                            strokeWidth="1.2"
                          />
                        </g>
                      )}

                      {/* PLN Callout Box / Circular Balon Tiang (Draggable) */}
                      {showExternalCallout && (
                        <>
                          {calloutDist > 17 * activeCalloutScale + 1 && (
                            <line
                              x1={node.x}
                              y1={node.y}
                              x2={boxCx}
                              y2={boxCy}
                              stroke={effectiveStyle === 'balon' ? balloonStroke : '#64748B'}
                              strokeOpacity="0.65"
                              strokeWidth="0.9"
                            />
                          )}
                          {effectiveStyle === 'balon' ? (
                            <g
                              transform={`translate(${boxCx}, ${boxCy}) scale(${activeCalloutScale})`}
                              onPointerDown={(e) => {
                                if (toolMode !== 'select') return;
                                e.stopPropagation();
                                setSelectedEntity({ type: 'node', id: node.id });
                                setInspectorTab('selected');
                                const pt = getSvgCoords(
                                  e as unknown as React.PointerEvent<SVGSVGElement>
                                );
                                draggingRef.current = {
                                  type: 'callout',
                                  id: node.id,
                                  offsetX: pt.x - boxCx,
                                  offsetY: pt.y - boxCy,
                                  hasSnapshot: false,
                                };
                              }}
                              className="cursor-grab active:cursor-grabbing"
                            >
                              <circle
                                cx="0"
                                cy="0"
                                r="17"
                                fill="#FFFFFF"
                                stroke={balloonStroke}
                                strokeWidth={isSel ? '2' : '1.5'}
                              />
                              <line
                                x1="-17"
                                y1="0"
                                x2="17"
                                y2="0"
                                stroke={balloonStroke}
                                strokeWidth="1"
                              />
                              <line
                                x1="0"
                                y1="-17"
                                x2="0"
                                y2="0"
                                stroke={balloonStroke}
                                strokeWidth="1"
                              />
                              <text
                                x="-7.5"
                                y="-4.5"
                                textAnchor="middle"
                                fontSize="9"
                                fontWeight="700"
                                fill="#0F172A"
                              >
                                {node.poleIndex || node.code}
                              </text>
                              <text
                                x="7.5"
                                y="-4.5"
                                textAnchor="middle"
                                fontSize="9"
                                fontWeight="600"
                                fill="#0F172A"
                              >
                                {node.poleTotal || '12'}
                              </text>
                              {node.balloonBottomText && (
                                <text
                                  x="0"
                                  y="10.5"
                                  textAnchor="middle"
                                  fontSize="7.5"
                                  fontWeight="600"
                                  fill="#0F172A"
                                >
                                  {node.balloonBottomText}
                                </text>
                              )}
                            </g>
                          ) : (
                            <g
                              transform={`translate(${boxCx}, ${boxCy}) scale(${activeCalloutScale}) translate(${-pillW / 2}, ${-pillH / 2})`}
                              onPointerDown={(e) => {
                                if (toolMode !== 'select') return;
                                e.stopPropagation();
                                setSelectedEntity({ type: 'node', id: node.id });
                                setInspectorTab('selected');
                                const pt = getSvgCoords(
                                  e as unknown as React.PointerEvent<SVGSVGElement>
                                );
                                draggingRef.current = {
                                  type: 'callout',
                                  id: node.id,
                                  offsetX: pt.x - boxCx,
                                  offsetY: pt.y - boxCy,
                                  hasSnapshot: false,
                                };
                              }}
                              className="cursor-grab active:cursor-grabbing"
                            >
                              <rect
                                x="0"
                                y="0"
                                width={pillW}
                                height={pillH}
                                rx="5"
                                fill="#FFFFFF"
                                stroke={isSel ? '#F97316' : '#0F172A'}
                                strokeWidth={isSel ? '1.5' : '0.9'}
                              />
                              {hasParts ? (
                                <>
                                  <line
                                    x1="21"
                                    y1="0"
                                    x2="21"
                                    y2={pillH}
                                    stroke="#0F172A"
                                    strokeWidth="0.8"
                                  />
                                  <line
                                    x1="32"
                                    y1="0"
                                    x2="32"
                                    y2={pillH}
                                    stroke="#0F172A"
                                    strokeWidth="0.8"
                                  />
                                  <text
                                    x="10.5"
                                    y="11"
                                    textAnchor="middle"
                                    fontSize="8.5"
                                    fontWeight="600"
                                    fill="#0F172A"
                                  >
                                    {node.code}
                                  </text>
                                  <text
                                    x="26.5"
                                    y="11"
                                    textAnchor="middle"
                                    fontSize="8.5"
                                    fontWeight="600"
                                    fill="#0F172A"
                                  >
                                    {node.poleIndex}
                                  </text>
                                  <text
                                    x="38"
                                    y="11"
                                    textAnchor="middle"
                                    fontSize="8.5"
                                    fontWeight="600"
                                    fill="#0F172A"
                                  >
                                    {node.poleTotal}
                                  </text>
                                </>
                              ) : (
                                <text
                                  x={pillW / 2}
                                  y="11"
                                  textAnchor="middle"
                                  fontSize="8.5"
                                  fontWeight="600"
                                  fill="#0F172A"
                                >
                                  {node.code}
                                </text>
                              )}
                            </g>
                          )}
                        </>
                      )}

                      {/* Attached Pole Accessories (FCO, Arrester, Material Notes) & Optional GPS Coords */}
                      {(() => {
                        const accList = node.accessories || [];
                        const hasFcoAcc = accList.includes('FCO') && node.kind !== 'fco';
                        const hasLaAcc = accList.includes('Arrester') && node.kind !== 'arrester';
                        const accSummary = [
                          ...accList.map((a) =>
                            a === 'Arrester'
                              ? 'LA'
                              : a === 'Isolator Tumpu'
                                ? 'Iso.Tumpu'
                                : a === 'Isolator Tarik'
                                  ? 'Iso.Tarik'
                                  : a === 'Travers / Cross Arm'
                                    ? 'Travers'
                                    : a
                          ),
                          ...(node.materialNotes?.trim() ? [node.materialNotes.trim()] : []),
                        ]
                          .join(' • ')
                          .slice(0, 32);
                        const calloutDyVal =
                          node.calloutDy ?? (effectiveStyle === 'balon' ? -34 : 0);
                        const tagOffsetY = calloutDyVal >= 0 ? -20 : 21;
                        const tagW = Math.max(28, Math.min(118, accSummary.length * 4.8 + 12));
                        const showCoordTag =
                          showCoordsOnCanvas && node.lat !== undefined && node.lng !== undefined;

                        return (
                          <g className="pointer-events-none">
                            {hasFcoAcc && (
                              <g transform={`translate(${node.x + 11}, ${node.y - 4})`}>
                                <line x1="-4" y1="2" x2="0" y2="2" stroke={color} strokeWidth="1.2" />
                                <line x1="0" y1="3" x2="7.5" y2="-2.5" stroke={color} strokeWidth="1.3" />
                                <rect
                                  x="1.5"
                                  y="-1.5"
                                  width="4.5"
                                  height="2.8"
                                  fill="#FFFFFF"
                                  stroke={color}
                                  strokeWidth="1"
                                />
                              </g>
                            )}
                            {hasLaAcc && (
                              <g transform={`translate(${node.x - 13}, ${node.y - 3})`}>
                                <line x1="0" y1="-6" x2="0" y2="-3" stroke={color} strokeWidth="1.2" />
                                <rect
                                  x="-2.8"
                                  y="-3"
                                  width="5.6"
                                  height="6.2"
                                  fill="#FFFFFF"
                                  stroke={color}
                                  strokeWidth="1"
                                />
                                <polyline
                                  points="-1.4,-1.4 1.4,-0.2 -1.4,1.0 1.4,2.2"
                                  fill="none"
                                  stroke={color}
                                  strokeWidth="0.9"
                                />
                                <line x1="0" y1="3.2" x2="0" y2="5.5" stroke={color} strokeWidth="1.2" />
                                <line x1="-2.8" y1="5.5" x2="2.8" y2="5.5" stroke={color} strokeWidth="1.1" />
                              </g>
                            )}
                            {accSummary && (
                              <g transform={`translate(${node.x}, ${node.y + tagOffsetY})`}>
                                <rect
                                  x={-tagW / 2}
                                  y="-6.5"
                                  width={tagW}
                                  height="12"
                                  rx="3"
                                  fill="#ECFDF5"
                                  stroke="#10B981"
                                  strokeWidth="0.8"
                                />
                                <text
                                  x="0"
                                  y="2"
                                  textAnchor="middle"
                                  fontSize="7.2"
                                  fontWeight="700"
                                  fill="#065F46"
                                >
                                  {accSummary}
                                </text>
                              </g>
                            )}
                            {showCoordTag && (
                              <g
                                transform={`translate(${node.x}, ${
                                  node.y + (accSummary ? tagOffsetY + 12 : tagOffsetY + 1)
                                })`}
                              >
                                <rect
                                  x="-44"
                                  y="-5.5"
                                  width="88"
                                  height="10.5"
                                  rx="2.5"
                                  fill="#FFFFFF"
                                  fillOpacity="0.92"
                                  stroke="#CBD5E1"
                                  strokeWidth="0.6"
                                />
                                <text
                                  x="0"
                                  y="2"
                                  textAnchor="middle"
                                  fontSize="6.6"
                                  fontWeight="600"
                                  fontFamily="monospace"
                                  fill="#334155"
                                >
                                  {node.lat!.toFixed(5)}, {node.lng!.toFixed(5)}
                                </text>
                              </g>
                            )}
                          </g>
                        );
                      })()}
                    </g>
                  );
                })}

                {/* 4. Text Annotations */}
                {activeSheet.annotations.map((ann) => {
                  const isSel =
                    selectedEntity?.type === 'annotation' && selectedEntity.id === ann.id;
                  const lines = (ann.text || '').split('\n');
                  return (
                    <g
                      key={ann.id}
                      transform={`translate(${ann.x}, ${ann.y})`}
                      onClick={(e) => {
                        if (toolMode === 'delete-item') {
                          e.stopPropagation();
                          deleteAnnotation(ann.id);
                          return;
                        }
                        if (toolMode !== 'select') return;
                        e.stopPropagation();
                        setContextMenu(null);
                        setSelectedEntity({ type: 'annotation', id: ann.id });
                        setInspectorTab('selected');
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setSelectedEntity({ type: 'annotation', id: ann.id });
                        setContextMenu({
                          x: e.clientX,
                          y: e.clientY,
                          entity: { type: 'annotation', id: ann.id },
                        });
                      }}
                      onPointerDown={(e) => {
                        if (toolMode !== 'select') return;
                        e.stopPropagation();
                        setSelectedEntity({ type: 'annotation', id: ann.id });
                        setInspectorTab('selected');
                        const pt = getSvgCoords(
                          e as unknown as React.PointerEvent<SVGSVGElement>
                        );
                        draggingRef.current = {
                          type: 'annotation',
                          id: ann.id,
                          offsetX: pt.x - ann.x,
                          offsetY: pt.y - ann.y,
                          hasSnapshot: false,
                        };
                      }}
                      className={toolMode === 'delete-item' ? 'cursor-pointer hover:opacity-70' : 'cursor-move'}
                    >
                      {isSel && (
                        <rect
                          x="-6"
                          y={-(ann.fontSize || 14) - 2}
                          width={Math.max(80, Math.max(...lines.map((l) => l.length)) * 9)}
                          height={lines.length * ((ann.fontSize || 14) + 5) + 6}
                          fill="#FEF3C7"
                          fillOpacity="0.45"
                          stroke="#F97316"
                          strokeDasharray="3,2"
                          rx="4"
                        />
                      )}
                      {lines.map((line, idx) => (
                        <text
                          key={idx}
                          x="0"
                          y={idx * ((ann.fontSize || 14) + 4)}
                          fontSize={ann.fontSize || 15}
                          fontWeight={ann.bold !== false ? '700' : '400'}
                          fill={ann.color || '#0F172A'}
                        >
                          {line}
                        </text>
                      ))}
                    </g>
                  );
                })}

                {/* 5. CAD Graphic Scale Bar in Bottom-Left */}
                {scaleInfo && (
                  <g
                    transform={`translate(20, ${activeSheet.canvasHeight - 40})`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setInspectorTab('etiket');
                      inspectorPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                    }}
                    className="cursor-pointer"
                  >
                    <rect
                      x="-8"
                      y="-16"
                      width={Math.max(96, scaleInfo.barSvgPx + 26)}
                      height="36"
                      rx="4"
                      fill="#FFFFFF"
                      fillOpacity={isMapVisible ? '0.92' : '0.95'}
                      stroke="#CBD5E1"
                      strokeWidth="0.9"
                    />
                    <text
                      x="0"
                      y="-4"
                      fontSize="9.5"
                      fontWeight="700"
                      fill="#0F172A"
                    >
                      SKALA {scaleInfo.label}
                    </text>
                    {[0, 1, 2, 3].map((segIdx) => {
                      const segW = scaleInfo.barSvgPx / 4;
                      return (
                        <rect
                          key={segIdx}
                          x={segIdx * segW}
                          y="1"
                          width={segW}
                          height="5.5"
                          fill={segIdx % 2 === 0 ? '#0F172A' : '#FFFFFF'}
                          stroke="#0F172A"
                          strokeWidth="0.8"
                        />
                      );
                    })}
                    <text x="0" y="15.5" fontSize="8" fontWeight="600" textAnchor="middle" fill="#334155">
                      0
                    </text>
                    <text
                      x={scaleInfo.barSvgPx / 2}
                      y="15.5"
                      fontSize="8"
                      fontWeight="600"
                      textAnchor="middle"
                      fill="#334155"
                    >
                      {Math.round(scaleInfo.barMeters / 2)}m
                    </text>
                    <text
                      x={scaleInfo.barSvgPx}
                      y="15.5"
                      fontSize="8"
                      fontWeight="700"
                      textAnchor="middle"
                      fill="#0F172A"
                    >
                      {scaleInfo.barMeters} m
                    </text>
                  </g>
                )}
              </svg>
            </div>

            {/* RIGHT (~21%): Formal Etiket / Title Block + Keterangan Gambar */}
            <div className="col-span-3 lg:col-span-2 flex flex-col bg-white text-black text-[10px] leading-tight">
              {/* Company Logo & Address Block */}
              <div
                onClick={() => setInspectorTab('etiket')}
                className="border-b-[1.5px] border-black p-2.5 text-center space-y-1 cursor-pointer hover:bg-slate-50 transition-colors"
                title="Klik untuk edit Kop Perusahaan"
              >
                {activeSheet.showLogo !== false && (
                  <img
                    src={companyLogoPng}
                    alt={activeSheet.companyName}
                    className="h-14 mx-auto object-contain"
                    referrerPolicy="no-referrer"
                  />
                )}
                <div className="font-bold text-[10px] tracking-tight text-black">
                  {activeSheet.companyName}
                </div>
                <div className="text-[9px] text-slate-800">{activeSheet.companyAddress}</div>
                <div className="font-bold text-[10px] tracking-wide text-black">
                  {activeSheet.companyCity}
                </div>
              </div>

              {/* Etiket Fields */}
              {[
                { label: 'JUDUL GAMBAR', value: activeSheet.drawingTitle },
                { label: 'LOKASI', value: activeSheet.locationName },
                { label: 'DIGAMBAR OLEH', value: activeSheet.drawnBy },
                { label: 'DIPERIKSA OLEH', value: activeSheet.checkedBy },
                { label: 'DISETUJUI OLEH', value: activeSheet.approvedBy },
                { label: 'TANGGAL', value: activeSheet.drawingDate },
                { label: 'SKALA', value: scaleInfo?.label || '1 : 1000' },
              ].map((field) => (
                <div
                  key={field.label}
                  onClick={() => setInspectorTab('etiket')}
                  className="border-b-[1.5px] border-black px-2 py-1 min-h-[38px] flex flex-col justify-between cursor-pointer hover:bg-slate-50 transition-colors"
                  title={`Klik untuk edit ${field.label}`}
                >
                  <span className="text-[8px] font-semibold text-slate-700">{field.label}</span>
                  <span className="text-[10px] font-bold text-center text-black break-words py-0.5">
                    {field.value || ' '}
                  </span>
                </div>
              ))}

              {/* KETERANGAN GAMBAR (Legend) */}
              <div
                onClick={() => setInspectorTab('legend')}
                className="flex-1 p-2 flex flex-col cursor-pointer hover:bg-slate-50/70 transition-colors"
                title="Klik untuk edit, tambah, atau hapus Keterangan Gambar"
              >
                <div className="text-center font-bold text-[9.5px] underline underline-offset-2 mb-2 text-black">
                  KETERANGAN GAMBAR
                </div>
                <div className="space-y-1 flex-1">
                  {sortedLegend.map((leg) => (
                    <div key={leg.id} className="flex items-center gap-1.5 min-h-[16px]">
                      {renderLegendSymbolSvg(leg)}
                      <span className="text-[9px] font-medium text-black truncate">
                        {leg.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
                      </div>
                    </div>
                    {contextMenu && (
                      <div
                        className="fixed z-50 min-w-[190px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-1.5 text-xs space-y-0.5"
                        style={{
                          left: `${Math.min(window.innerWidth - 210, contextMenu.x)}px`,
                          top: `${Math.min(window.innerHeight - 240, contextMenu.y)}px`,
                        }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedEntity(contextMenu.entity);
                            setInspectorTab('selected');
                            setContextMenu(null);
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2 cursor-pointer"
                        >
                          <PenTool className="w-3.5 h-3.5 text-sky-600" />
                          Edit Properti Item
                        </button>
                        {contextMenu.entity.type === 'road' && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                appendRoadEndPoint(contextMenu.entity.id);
                                setContextMenu(null);
                              }}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-2 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5 text-sky-600" />
                              Tambah Titik Ujung Jalan
                            </button>
                            {contextMenu.roadVertexIndex !== undefined && (
                              <button
                                type="button"
                                onClick={() => {
                                  deleteRoadPointAt(contextMenu.entity.id, contextMenu.roadVertexIndex!);
                                  setContextMenu(null);
                                }}
                                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-950/40 font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-2 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                                Hapus Titik Belok #{contextMenu.roadVertexIndex + 1}
                              </button>
                            )}
                          </>
                        )}
                        {contextMenu.entity.type !== 'line' && (
                          <button
                            type="button"
                            onClick={() => handleDuplicateEntity(contextMenu.entity)}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-2 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5 text-slate-500" />
                            Duplikat Item
                          </button>
                        )}
                        <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                        <button
                          type="button"
                          onClick={() => handleDeleteEntity(contextMenu.entity)}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-2 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Hapus Item Ini
                        </button>
                      </div>
                    )}
                  </div>

                {/* Bottom Canvas Status & Zoom Bar */}
                <div className="px-3 py-1.5 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono tabular-nums">
                      {activeSheet.nodes.length} Tiang · {activeSheet.lines.length} Kabel ·{' '}
                      {(activeSheet.roads || []).length} Jalan · {activeSheet.stays.length} Topang ·{' '}
                      {activeSheet.annotations.length} Label
                    </span>
                    {isMapConnected && effectiveAnchor && (
                      <span className="hidden sm:inline-flex items-center gap-1 font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        <MapPin className="w-3 h-3" />
                        {effectiveAnchor.centerLat.toFixed(5)}, {effectiveAnchor.centerLng.toFixed(5)} · Z{effectiveAnchor.zoom.toFixed(1)}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowGrid((g) => !g)}
                      className={`px-2 py-1 rounded border text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                        showGrid
                          ? 'app-accent-soft'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                      title="Tampilkan/Sembunyikan Grid Kanvas"
                    >
                      <Grid3X3 className="w-3 h-3" />
                      Grid
                    </button>

                    <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-800">
                      <button
                        type="button"
                        onClick={() => setZoomPercent((z) => Math.max(60, z - 10))}
                        className="p-1 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 cursor-pointer"
                        title="Perkecil"
                      >
                        <ZoomOut className="w-3 h-3" />
                      </button>
                      <span className="px-1.5 font-mono text-[11px] font-bold tabular-nums">
                        {zoomPercent}%
                      </span>
                      <button
                        type="button"
                        onClick={() => setZoomPercent((z) => Math.min(180, z + 10))}
                        className="p-1 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 cursor-pointer"
                        title="Perbesar"
                      >
                        <ZoomIn className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setZoomPercent(100)}
                        className="p-1 border-l border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                        title="Reset Zoom 100%"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
          </div>

          {/* UNIFIED BOTTOM INSPECTOR & DATA TABLES PANEL */}
          <div
            ref={inspectorPanelRef}
            className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs"
          >
            <div className="flex flex-wrap items-center gap-1 px-3 py-2 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800">
              {(
                [
                  { id: 'selected', label: 'Terpilih', icon: <MousePointer2 className="w-3.5 h-3.5" /> },
                  { id: 'nodes', label: `Tiang & Gardu (${activeSheet.nodes.length})`, icon: <CircleDot className="w-3.5 h-3.5" /> },
                  { id: 'lines', label: `Kabel SUTM/SUTR (${activeSheet.lines.length})`, icon: <GitCommitHorizontal className="w-3.5 h-3.5" /> },
                  { id: 'roads', label: `Garis Jalan (${(activeSheet.roads || []).length})`, icon: <Route className="w-3.5 h-3.5" /> },
                  { id: 'stays-text', label: `Topang & Teks (${activeSheet.stays.length + activeSheet.annotations.length})`, icon: <Type className="w-3.5 h-3.5" /> },
                  { id: 'etiket', label: 'Etiket', icon: <FileText className="w-3.5 h-3.5" /> },
                  { id: 'legend', label: 'Legenda', icon: <ListChecks className="w-3.5 h-3.5" /> },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setInspectorTab(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                    inspectorTab === tab.id
                      ? 'app-accent-btn'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>

            <div className="p-4 space-y-3">
              {/* TAB 1: Selected Element Inspector */}
              {inspectorTab === 'selected' && (
                      <div>
                        {!selectedEntity && (
                          <div className="py-6 px-3 text-center space-y-3 rounded-lg border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/40">
                            <MousePointer2 className="w-6 h-6 mx-auto text-slate-400" />
                            <div className="space-y-1">
                              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                                Belum Ada Elemen Terpilih
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                                Klik tiang, kabel, jalan, topang, teks label, etiket, atau legenda di lembar gambar untuk mengubah propertinya di sini.
                              </p>
                            </div>
                            <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                              <button
                                type="button"
                                onClick={() => setInspectorTab('nodes')}
                                className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold cursor-pointer"
                              >
                                Lihat Tabel Tiang &amp; Gardu
                              </button>
                              <button
                                type="button"
                                onClick={() => setInspectorTab('etiket')}
                                className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold cursor-pointer"
                              >
                                Edit Etiket
                              </button>
                              <button
                                type="button"
                                onClick={() => setInspectorTab('legend')}
                                className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold cursor-pointer"
                              >
                                Edit Legenda
                              </button>
                            </div>
                          </div>
                        )}

                        {selectedNode && (
                          <div className="space-y-3">
                            <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-slate-800">
                              <div>
                                <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                                  {NODE_KIND_LABELS[selectedNode.kind]} ({selectedNode.code || selectedNode.id})
                                </h4>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  Properti tiang / gardu terpilih
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => deleteNode(selectedNode.id)}
                                className="px-2 py-1 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3 h-3" />
                                Hapus
                              </button>
                            </div>

                            <div className="grid grid-cols-2 gap-2.5">
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  Jenis Simbol
                                </label>
                                <select
                                  value={selectedNode.kind}
                                  onChange={(e) =>
                                    updateNode(selectedNode.id, { kind: e.target.value as AsbuiltNodeKind })
                                  }
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                                >
                                  {Object.entries(NODE_KIND_LABELS).map(([k, lbl]) => (
                                    <option key={k} value={k}>
                                      {lbl}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  Status Pekerjaan
                                </label>
                                <select
                                  value={selectedNode.workStatus}
                                  onChange={(e) =>
                                    updateNode(selectedNode.id, {
                                      workStatus: e.target.value as AsbuiltWorkStatus,
                                    })
                                  }
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                                >
                                  <option value="baru">Baru (Biru)</option>
                                  <option value="rehab">Rehab (Kuning)</option>
                                  <option value="bongkar">Bongkar (Merah)</option>
                                  <option value="existing">Existing (Hitam)</option>
                                </select>
                              </div>
                              <div className="col-span-2">
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  {selectedNode.kind === 'bangunan' || selectedNode.kind === 'power-house'
                                    ? 'Nama / Label Bangunan'
                                    : 'Kode Tiang / Peralatan (TM1 / LBS / PMCB)'}
                                </label>
                                <input
                                  type="text"
                                  value={selectedNode.code}
                                  onChange={(e) => updateNode(selectedNode.id, { code: e.target.value })}
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                                />
                              </div>
                              {(selectedNode.kind === 'bangunan' || selectedNode.kind === 'power-house') && (
                                <>
                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                      Lebar (px)
                                    </label>
                                    <input
                                      type="number"
                                      min={20}
                                      max={300}
                                      value={selectedNode.width || (selectedNode.kind === 'power-house' ? 62 : 56)}
                                      onChange={(e) =>
                                        updateNode(selectedNode.id, {
                                          width: Math.max(20, Math.min(300, Number(e.target.value) || 56)),
                                        })
                                      }
                                      className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono tabular-nums"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                      Tinggi (px)
                                    </label>
                                    <input
                                      type="number"
                                      min={20}
                                      max={300}
                                      value={selectedNode.height || (selectedNode.kind === 'power-house' ? 40 : 36)}
                                      onChange={(e) =>
                                        updateNode(selectedNode.id, {
                                          height: Math.max(20, Math.min(300, Number(e.target.value) || 36)),
                                        })
                                      }
                                      className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono tabular-nums"
                                    />
                                  </div>
                                </>
                              )}
                              {selectedNode.kind !== 'tiang-tm' &&
                                selectedNode.kind !== 'tiang-tr' &&
                                selectedNode.kind !== 'gardu-cantol' &&
                                selectedNode.kind !== 'gardu-portal' && (
                                  <div className="col-span-2">
                                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                      Rotasi Simbol ({selectedNode.rotationDeg || 0}°)
                                    </label>
                                    <div className="flex items-center gap-1.5">
                                      <input
                                        type="range"
                                        min={0}
                                        max={360}
                                        step={15}
                                        value={selectedNode.rotationDeg || 0}
                                        onChange={(e) =>
                                          updateNode(selectedNode.id, {
                                            rotationDeg: Number(e.target.value) || 0,
                                          })
                                        }
                                        className="flex-1 cursor-pointer"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateNode(selectedNode.id, {
                                            rotationDeg: ((selectedNode.rotationDeg || 0) + 45) % 360,
                                          })
                                        }
                                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold cursor-pointer"
                                      >
                                        +45°
                                      </button>
                                    </div>
                                  </div>
                                )}
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  No. Urut Tiang
                                </label>
                                <input
                                  type="text"
                                  value={selectedNode.poleIndex || ''}
                                  onChange={(e) =>
                                    updateNode(selectedNode.id, { poleIndex: e.target.value })
                                  }
                                  placeholder="1"
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono tabular-nums"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  Total / Segmen
                                </label>
                                <input
                                  type="text"
                                  value={selectedNode.poleTotal || ''}
                                  onChange={(e) =>
                                    updateNode(selectedNode.id, { poleTotal: e.target.value })
                                  }
                                  placeholder="9"
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono tabular-nums"
                                />
                              </div>
                              <div className="col-span-2">
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  Grounding / Arde
                                </label>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateNode(selectedNode.id, {
                                        hasGrounding: !selectedNode.hasGrounding,
                                      })
                                    }
                                    className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                                      selectedNode.hasGrounding
                                        ? 'app-accent-soft'
                                        : 'border-slate-200 dark:border-slate-700 text-slate-500'
                                    }`}
                                  >
                                    {selectedNode.hasGrounding ? 'Aktif' : 'Nonaktif'}
                                  </button>
                                  {selectedNode.hasGrounding && (
                                    <select
                                      value={selectedNode.groundingDir || 'bottom'}
                                      onChange={(e) =>
                                        updateNode(selectedNode.id, {
                                          groundingDir: e.target.value as 'left' | 'right' | 'top' | 'bottom',
                                        })
                                      }
                                      className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                                    >
                                      <option value="bottom">Bawah</option>
                                      <option value="top">Atas</option>
                                      <option value="left">Kiri</option>
                                      <option value="right">Kanan</option>
                                    </select>
                                  )}
                                </div>
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  Posisi X Kanvas
                                </label>
                                <input
                                  type="number"
                                  value={selectedNode.x}
                                  onChange={(e) =>
                                    updateNode(selectedNode.id, { x: Number(e.target.value) || 0 })
                                  }
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono tabular-nums"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  Posisi Y Kanvas
                                </label>
                                <input
                                  type="number"
                                  value={selectedNode.y}
                                  onChange={(e) =>
                                    updateNode(selectedNode.id, { y: Number(e.target.value) || 0 })
                                  }
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono tabular-nums"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  Geser Label X
                                </label>
                                <input
                                  type="number"
                                  value={selectedNode.calloutDx ?? 28}
                                  onChange={(e) =>
                                    updateNode(selectedNode.id, { calloutDx: Number(e.target.value) || 0 })
                                  }
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono tabular-nums"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  Geser Label Y
                                </label>
                                <input
                                  type="number"
                                  value={selectedNode.calloutDy ?? 0}
                                  onChange={(e) =>
                                    updateNode(selectedNode.id, { calloutDy: Number(e.target.value) || 0 })
                                  }
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono tabular-nums"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  Model Label
                                </label>
                                <select
                                  value={
                                    selectedNode.calloutStyle ||
                                    activeSheet.defaultCalloutStyle ||
                                    'kotak'
                                  }
                                  onChange={(e) => {
                                    const nextStyle = e.target.value as AsbuiltCalloutStyle;
                                    if (nextStyle === 'balon') {
                                      updateNode(selectedNode.id, {
                                        calloutStyle: 'balon',
                                        poleTotal: selectedNode.poleTotal || '12',
                                        calloutDx: 0,
                                        calloutDy: defaultBalloonSide === 'bottom' ? 34 : -34,
                                      });
                                    } else {
                                      updateNode(selectedNode.id, {
                                        calloutStyle: 'kotak',
                                        calloutDx: 28,
                                        calloutDy: 0,
                                      });
                                    }
                                  }}
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                                >
                                  <option value="kotak">Kotak Pil</option>
                                  <option value="balon">Balon Bulat</option>
                                </select>
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  Posisi Balon (Atas / Bawah)
                                </label>
                                <div className="grid grid-cols-2 gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateNode(selectedNode.id, {
                                        calloutStyle: 'balon',
                                        poleTotal: selectedNode.poleTotal || '12',
                                        calloutDx: 0,
                                        calloutDy: -34,
                                      })
                                    }
                                    className={`py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                                      (selectedNode.calloutStyle || activeSheet.defaultCalloutStyle) === 'balon' &&
                                      (selectedNode.calloutDy ?? -34) < 0 &&
                                      Math.abs(selectedNode.calloutDx ?? 0) <= 4
                                        ? 'bg-sky-600 border-sky-600 text-white'
                                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                                    }`}
                                  >
                                    ↑ Atas
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateNode(selectedNode.id, {
                                        calloutStyle: 'balon',
                                        poleTotal: selectedNode.poleTotal || '12',
                                        calloutDx: 0,
                                        calloutDy: 34,
                                      })
                                    }
                                    className={`py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                                      (selectedNode.calloutStyle || activeSheet.defaultCalloutStyle) === 'balon' &&
                                      (selectedNode.calloutDy ?? 0) > 0 &&
                                      Math.abs(selectedNode.calloutDx ?? 0) <= 4
                                        ? 'bg-sky-600 border-sky-600 text-white'
                                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                                    }`}
                                  >
                                    ↓ Bawah
                                  </button>
                                </div>
                              </div>
                              <div className="col-span-2">
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  Warna &amp; Ket. Balon
                                </label>
                                <div className="flex items-center gap-1">
                                  <input
                                    type="color"
                                    value={selectedNode.balloonColor || '#B91C1C'}
                                    onChange={(e) =>
                                      updateNode(selectedNode.id, { balloonColor: e.target.value })
                                    }
                                    title="Warna Garis Balon"
                                    className="h-8 w-8 rounded border border-slate-200 cursor-pointer shrink-0"
                                  />
                                  <input
                                    type="text"
                                    value={selectedNode.balloonBottomText || ''}
                                    onChange={(e) =>
                                      updateNode(selectedNode.id, { balloonBottomText: e.target.value })
                                    }
                                    placeholder="Ket."
                                    className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                                  />
                                </div>
                              </div>
                              <div className="col-span-2 pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                    Titik Koordinat GPS (Lat / Lng)
                                  </label>
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const fallback = inferInitialCoords(activeSheet, locationTags);
                                        const anchorToUse =
                                          effectiveAnchor && effectiveAnchor.enabled
                                            ? effectiveAnchor
                                            : {
                                                centerLat: fallback.lat,
                                                centerLng: fallback.lng,
                                                zoom: fallback.zoom,
                                              };
                                        const geo = svgToLatLng(
                                          selectedNode.x,
                                          selectedNode.y,
                                          anchorToUse,
                                          canvasBoxSize.w,
                                          canvasBoxSize.h,
                                          activeSheet.canvasWidth,
                                          activeSheet.canvasHeight
                                        );
                                        updateNode(selectedNode.id, {
                                          lat: Number(geo.lat.toFixed(6)),
                                          lng: Number(geo.lng.toFixed(6)),
                                        });
                                        flashNotice('Koordinat GPS diperbarui dari posisi kanvas');
                                      }}
                                      className="px-1.5 py-0.5 rounded border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 text-[10px] font-semibold cursor-pointer"
                                    >
                                      Hitung dari Kanvas
                                    </button>
                                    {selectedNode.lat !== undefined && selectedNode.lng !== undefined && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          navigator.clipboard?.writeText(
                                            `${selectedNode.lat!.toFixed(6)}, ${selectedNode.lng!.toFixed(6)}`
                                          );
                                          flashNotice('Koordinat disalin ke clipboard');
                                        }}
                                        className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[10px] font-semibold cursor-pointer"
                                        title="Salin Lat, Lng"
                                      >
                                        Salin
                                      </button>
                                    )}
                                  </div>
                                </div>
                                <div className="grid grid-cols-2 gap-1.5">
                                  <div>
                                    <span className="block text-[10px] text-slate-400 mb-0.5">Latitude</span>
                                    <input
                                      type="number"
                                      step="0.000001"
                                      value={selectedNode.lat ?? ''}
                                      onChange={(e) => {
                                        const val = e.target.value.trim();
                                        updateNodeCoordinates(
                                          selectedNode,
                                          val === '' ? undefined : Number(val),
                                          selectedNode.lng
                                        );
                                      }}
                                      placeholder="-3.695400"
                                      className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono tabular-nums"
                                    />
                                  </div>
                                  <div>
                                    <span className="block text-[10px] text-slate-400 mb-0.5">Longitude</span>
                                    <input
                                      type="number"
                                      step="0.000001"
                                      value={selectedNode.lng ?? ''}
                                      onChange={(e) => {
                                        const val = e.target.value.trim();
                                        updateNodeCoordinates(
                                          selectedNode,
                                          selectedNode.lat,
                                          val === '' ? undefined : Number(val)
                                        );
                                      }}
                                      placeholder="128.181400"
                                      className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono tabular-nums"
                                    />
                                  </div>
                                </div>
                              </div>

                              {(selectedNode.kind === 'tiang-tm' ||
                                selectedNode.kind === 'tiang-tr' ||
                                selectedNode.kind === 'gardu-cantol' ||
                                selectedNode.kind === 'gardu-portal') && (
                                <div className="col-span-2 pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                    Topang / Penahan Tiang
                                  </label>
                                  <div className="grid grid-cols-3 gap-1">
                                    {(
                                      [
                                        { kind: 'topang-tarik', label: 'Topang Tarik' },
                                        { kind: 'topang-tekan', label: 'Topang Tekan' },
                                        { kind: 'kontramast', label: 'Kontramast' },
                                      ] as const
                                    ).map((opt) => {
                                      const count = activeSheet.stays.filter(
                                        (s) => s.nodeId === selectedNode.id && s.kind === opt.kind
                                      ).length;
                                      return (
                                        <button
                                          key={opt.kind}
                                          type="button"
                                          onClick={() => attachStayToNode(selectedNode, opt.kind)}
                                          className={`px-1.5 py-1.5 rounded-lg border text-[10px] font-bold cursor-pointer transition-colors ${
                                            count > 0
                                              ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300'
                                              : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-sky-50 text-slate-700 dark:text-slate-200'
                                          }`}
                                        >
                                          + {opt.label}
                                          {count > 0 ? ` (${count})` : ''}
                                        </button>
                                      );
                                    })}
                                  </div>
                                  {activeSheet.stays.filter((s) => s.nodeId === selectedNode.id).length > 0 && (
                                    <div className="space-y-1 pt-1">
                                      {activeSheet.stays
                                        .filter((s) => s.nodeId === selectedNode.id)
                                        .map((st) => (
                                          <div
                                            key={st.id}
                                            className="flex items-center justify-between gap-1 px-2 py-1 rounded bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-[10px]"
                                          >
                                            <span className="font-semibold truncate">
                                              {STAY_KIND_LABELS[st.kind]} ({st.angleDeg}°)
                                            </span>
                                            <div className="flex items-center gap-1 shrink-0">
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  updateStay(st.id, { angleDeg: (st.angleDeg + 45) % 360 })
                                                }
                                                className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold cursor-pointer"
                                              >
                                                +45°
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => deleteStay(st.id)}
                                                className="p-0.5 text-rose-600 cursor-pointer"
                                                title="Hapus topang ini"
                                              >
                                                <Trash2 className="w-3 h-3" />
                                              </button>
                                            </div>
                                          </div>
                                        ))}
                                    </div>
                                  )}
                                </div>
                              )}

                              <div className="col-span-2 pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                  Material Lain (FCO, Arrester, Isolator, dll.)
                                </label>
                                <div className="flex flex-wrap gap-1">
                                  {POLE_ACCESSORY_OPTIONS.map((mat) => {
                                    const active = (selectedNode.accessories || []).includes(mat);
                                    return (
                                      <button
                                        key={mat}
                                        type="button"
                                        onClick={() => toggleNodeAccessory(selectedNode, mat)}
                                        className={`px-2 py-1 rounded-md border text-[10px] font-semibold cursor-pointer transition-colors ${
                                          active
                                            ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                                            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                                        }`}
                                      >
                                        {active ? '✓ ' : '+ '}
                                        {mat}
                                      </button>
                                    );
                                  })}
                                </div>
                                <input
                                  type="text"
                                  value={selectedNode.materialNotes || ''}
                                  onChange={(e) =>
                                    updateNode(selectedNode.id, { materialNotes: e.target.value })
                                  }
                                  placeholder="Ket. material tambahan (mis: FCO 20kV, LA 24kV, Travers UNP...)"
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                                />
                              </div>
                            </div>
                          </div>
                        )}

                        {selectedLine && (
                          <div className="space-y-3">
                            <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-slate-800">
                              <div>
                                <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                                  Jalur Kabel ({selectedLine.kind.toUpperCase()})
                                </h4>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  Ubah jenis kabel, status &amp; jarak bentang
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => deleteLine(selectedLine.id)}
                                className="px-2 py-1 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3 h-3" />
                                Hapus
                              </button>
                            </div>
                            <div className="grid grid-cols-2 gap-2.5">
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  Jenis Kabel
                                </label>
                                <select
                                  value={selectedLine.kind}
                                  onChange={(e) =>
                                    updateLine(selectedLine.id, { kind: e.target.value as AsbuiltLineKind })
                                  }
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                                >
                                  <option value="sutm">Kabel SUTM (Putus-Titik)</option>
                                  <option value="sutr">Kabel SUTR (Garis Penuh)</option>
                                </select>
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  Status Warna
                                </label>
                                <select
                                  value={selectedLine.workStatus}
                                  onChange={(e) =>
                                    updateLine(selectedLine.id, {
                                      workStatus: e.target.value as AsbuiltWorkStatus,
                                    })
                                  }
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                                >
                                  <option value="baru">Baru (Biru)</option>
                                  <option value="rehab">Rehab (Kuning)</option>
                                  <option value="bongkar">Bongkar (Merah)</option>
                                  <option value="existing">Existing (Hitam)</option>
                                </select>
                              </div>
                              <div className="col-span-2">
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  Label Konduktor (Opsional)
                                </label>
                                <input
                                  type="text"
                                  value={selectedLine.label || ''}
                                  onChange={(e) => updateLine(selectedLine.id, { label: e.target.value })}
                                  placeholder="A3CS 70mm² / LVTC"
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                                />
                              </div>
                              <div className="col-span-2">
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  Jarak Bentangan (meter)
                                </label>
                                <input
                                  type="number"
                                  value={selectedLine.lengthMeters ?? ''}
                                  onChange={(e) =>
                                    updateLine(selectedLine.id, {
                                      lengthMeters: e.target.value ? Number(e.target.value) : undefined,
                                    })
                                  }
                                  placeholder="45"
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono tabular-nums"
                                />
                              </div>
                            </div>
                          </div>
                        )}

                        {selectedRoad && (
                          <div className="space-y-3">
                            <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-slate-800">
                              <div>
                                <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                                  Garis Jalan ({selectedRoad.name || selectedRoad.id})
                                </h4>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  Seret badan jalan atau titik oranye, double-klik titik untuk hapus, klik (+) biru untuk belokan baru.
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => deleteRoad(selectedRoad.id)}
                                className="px-2 py-1 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3 h-3" />
                                Hapus
                              </button>
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => appendRoadEndPoint(selectedRoad.id)}
                                className="flex-1 px-2.5 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                Tambah Titik Ujung
                              </button>
                              {isMapConnected && (
                                <button
                                  type="button"
                                  onClick={() => void handleComputeRoadFromPolesRoute(selectedRoad.id)}
                                  disabled={isComputingRoadRoute}
                                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                                >
                                  {isComputingRoadRoute ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Route className="w-3.5 h-3.5" />
                                  )}
                                  Ikuti Jalan Peta
                                </button>
                              )}
                            </div>

                            <div className="grid grid-cols-2 gap-2.5">
                              <div className="col-span-2">
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  Nama Ruas Jalan (kosongkan agar bersih)
                                </label>
                                <input
                                  type="text"
                                  value={selectedRoad.name || ''}
                                  onChange={(e) => updateRoad(selectedRoad.id, { name: e.target.value })}
                                  placeholder="Kosong / Jl. Akses Utama"
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  Lebar (px)
                                </label>
                                <input
                                  type="number"
                                  min={6}
                                  max={80}
                                  value={selectedRoad.width || 24}
                                  onChange={(e) =>
                                    updateRoad(selectedRoad.id, {
                                      width: Math.max(6, Math.min(80, Number(e.target.value) || 24)),
                                    })
                                  }
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono tabular-nums"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  Kelenturan
                                </label>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateRoad(selectedRoad.id, {
                                      smoothCurve: !(selectedRoad.smoothCurve !== false),
                                    })
                                  }
                                  className={`w-full py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                                    selectedRoad.smoothCurve !== false
                                      ? 'app-accent-soft'
                                      : 'border-slate-200 dark:border-slate-700 text-slate-500'
                                  }`}
                                >
                                  {selectedRoad.smoothCurve !== false ? 'Kurva Halus' : 'Garis Lurus'}
                                </button>
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  Opasitas ({Math.round((selectedRoad.opacity ?? 0.9) * 100)}%)
                                </label>
                                <input
                                  type="range"
                                  min={25}
                                  max={100}
                                  step={5}
                                  value={Math.round((selectedRoad.opacity ?? 0.9) * 100)}
                                  onChange={(e) =>
                                    updateRoad(selectedRoad.id, { opacity: Number(e.target.value) / 100 })
                                  }
                                  className="w-full mt-1.5 cursor-pointer"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  Garis Tepi Jalan
                                </label>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateRoad(selectedRoad.id, {
                                      borderColor:
                                        selectedRoad.borderColor === 'none' ? '#94A3B8' : 'none',
                                    })
                                  }
                                  className={`w-full py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                                    selectedRoad.borderColor !== 'none'
                                      ? 'app-accent-soft'
                                      : 'border-slate-200 dark:border-slate-700 text-slate-500'
                                  }`}
                                >
                                  {selectedRoad.borderColor !== 'none' ? 'Bertopi Tepi' : 'Polos Bersih'}
                                </button>
                              </div>
                              <div className="col-span-2">
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  Warna Abu-Abu Jalan
                                </label>
                                <div className="flex items-center gap-1">
                                  {['#E2E8F0', '#CBD5E1', '#94A3B8', '#64748B'].map((shade) => (
                                    <button
                                      key={shade}
                                      type="button"
                                      onClick={() => updateRoad(selectedRoad.id, { color: shade })}
                                      className={`h-7 flex-1 rounded-md border cursor-pointer ${
                                        (selectedRoad.color || '#CBD5E1').toUpperCase() === shade
                                          ? 'ring-2 ring-sky-500 border-white'
                                          : 'border-slate-300'
                                      }`}
                                      style={{ backgroundColor: shade }}
                                      title={`Pilih warna ${shade}`}
                                    />
                                  ))}
                                  <input
                                    type="color"
                                    value={selectedRoad.color || '#CBD5E1'}
                                    onChange={(e) => updateRoad(selectedRoad.id, { color: e.target.value })}
                                    className="h-7 w-8 rounded border border-slate-200 cursor-pointer shrink-0"
                                  />
                                </div>
                              </div>
                            </div>

                            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
                              <div className="text-[11px] font-semibold text-slate-500">
                                Titik Belok ({selectedRoad.points.length}) — klik X untuk hapus titik
                              </div>
                              <div className="flex flex-wrap gap-1 max-h-28 overflow-y-auto">
                                {selectedRoad.points.map((pt, idx) => (
                                  <span
                                    key={idx}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono text-slate-700 dark:text-slate-300"
                                  >
                                    #{idx + 1} ({pt.x},{pt.y})
                                    {selectedRoad.points.length > 2 && (
                                      <button
                                        type="button"
                                        onClick={() => deleteRoadPointAt(selectedRoad.id, idx)}
                                        className="text-rose-500 hover:text-rose-700 cursor-pointer"
                                        title="Hapus titik ini"
                                      >
                                        <X className="w-2.5 h-2.5" />
                                      </button>
                                    )}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </div>
                        )}

                        {selectedStay && (
                          <div className="space-y-3">
                            <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-slate-800">
                              <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                                {STAY_KIND_LABELS[selectedStay.kind]}
                              </h4>
                              <button
                                type="button"
                                onClick={() => deleteStay(selectedStay.id)}
                                className="px-2 py-1 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3 h-3" />
                                Hapus
                              </button>
                            </div>
                            <div className="grid grid-cols-2 gap-2.5">
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  Jenis Topang
                                </label>
                                <select
                                  value={selectedStay.kind}
                                  onChange={(e) =>
                                    updateStay(selectedStay.id, { kind: e.target.value as AsbuiltStayKind })
                                  }
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                                >
                                  <option value="topang-tarik">Topang Tarik</option>
                                  <option value="topang-tekan">Topang Tekan</option>
                                  <option value="kontramast">Kontramast</option>
                                </select>
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  Status Warna
                                </label>
                                <select
                                  value={selectedStay.workStatus}
                                  onChange={(e) =>
                                    updateStay(selectedStay.id, {
                                      workStatus: e.target.value as AsbuiltWorkStatus,
                                    })
                                  }
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                                >
                                  <option value="baru">Baru (Biru)</option>
                                  <option value="rehab">Rehab (Kuning)</option>
                                  <option value="bongkar">Bongkar (Merah)</option>
                                  <option value="existing">Existing (Hitam)</option>
                                </select>
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  Sudut Arah (°)
                                </label>
                                <input
                                  type="number"
                                  value={selectedStay.angleDeg}
                                  onChange={(e) =>
                                    updateStay(selectedStay.id, { angleDeg: Number(e.target.value) || 0 })
                                  }
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono tabular-nums"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  Panjang Garis
                                </label>
                                <input
                                  type="number"
                                  value={selectedStay.length}
                                  onChange={(e) =>
                                    updateStay(selectedStay.id, { length: Number(e.target.value) || 28 })
                                  }
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono tabular-nums"
                                />
                              </div>
                            </div>
                          </div>
                        )}

                        {selectedAnn && (
                          <div className="space-y-3">
                            <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-slate-800">
                              <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                                Teks Keterangan
                              </h4>
                              <button
                                type="button"
                                onClick={() => deleteAnnotation(selectedAnn.id)}
                                className="px-2 py-1 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3 h-3" />
                                Hapus
                              </button>
                            </div>
                            <div className="grid grid-cols-2 gap-2.5">
                              <div className="col-span-2">
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  Isi Teks (Enter = baris baru)
                                </label>
                                <textarea
                                  rows={3}
                                  value={selectedAnn.text}
                                  onChange={(e) => updateAnnotation(selectedAnn.id, { text: e.target.value })}
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  Ukuran Font
                                </label>
                                <input
                                  type="number"
                                  min={9}
                                  max={36}
                                  value={selectedAnn.fontSize}
                                  onChange={(e) =>
                                    updateAnnotation(selectedAnn.id, {
                                      fontSize: Number(e.target.value) || 14,
                                    })
                                  }
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono tabular-nums"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  Warna &amp; Tebal
                                </label>
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="color"
                                    value={selectedAnn.color || '#0F172A'}
                                    onChange={(e) =>
                                      updateAnnotation(selectedAnn.id, { color: e.target.value })
                                    }
                                    className="h-8 w-9 rounded border border-slate-200 cursor-pointer shrink-0"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateAnnotation(selectedAnn.id, { bold: !(selectedAnn.bold !== false) })
                                    }
                                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                                      selectedAnn.bold !== false
                                        ? 'app-accent-soft'
                                        : 'border-slate-200 text-slate-500'
                                    }`}
                                  >
                                    Bold
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* TAB: Etiket & Kop Perusahaan */}
                    {inspectorTab === 'etiket' && (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            Nama Sheet (Menu Pilihan)
                          </label>
                          <input
                            type="text"
                            value={activeSheet.sheetTitle}
                            onChange={(e) =>
                              commitSheet({ ...activeSheet, sheetTitle: e.target.value }, false)
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            Hubungkan Nomor SPBJ
                          </label>
                          <select
                            value={activeSheet.spbjId || ''}
                            onChange={(e) => {
                              const sp = spbjList.find((s) => s.id === e.target.value);
                              commitSheet({
                                ...activeSheet,
                                spbjId: sp?.id,
                                spbjNumber: sp?.spbjNumber,
                              });
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                          >
                            <option value="">-- Tidak terhubung SPBJ --</option>
                            {spbjList.map((spbj) => (
                              <option key={spbj.id} value={spbj.id}>
                                {spbj.spbjNumber} — {spbj.up3Name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            Nama Perusahaan (Kop Etiket)
                          </label>
                          <input
                            type="text"
                            value={activeSheet.companyName}
                            onChange={(e) =>
                              commitSheet({ ...activeSheet, companyName: e.target.value }, false)
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            Alamat Perusahaan
                          </label>
                          <input
                            type="text"
                            value={activeSheet.companyAddress}
                            onChange={(e) =>
                              commitSheet({ ...activeSheet, companyAddress: e.target.value }, false)
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                              Kota
                            </label>
                            <input
                              type="text"
                              value={activeSheet.companyCity}
                              onChange={(e) =>
                                commitSheet({ ...activeSheet, companyCity: e.target.value }, false)
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                            />
                          </div>
                          <div className="flex items-end">
                            <button
                              type="button"
                              onClick={() =>
                                commitSheet({ ...activeSheet, showLogo: !(activeSheet.showLogo !== false) })
                              }
                              className={`w-full px-2 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                                activeSheet.showLogo !== false
                                  ? 'app-accent-soft'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-500'
                              }`}
                            >
                              {activeSheet.showLogo !== false ? 'Logo: Tampil' : 'Logo: Sembunyi'}
                            </button>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            JUDUL GAMBAR
                          </label>
                          <input
                            type="text"
                            value={activeSheet.drawingTitle}
                            onChange={(e) =>
                              commitSheet({ ...activeSheet, drawingTitle: e.target.value }, false)
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            LOKASI
                          </label>
                          <input
                            type="text"
                            value={activeSheet.locationName}
                            onChange={(e) =>
                              commitSheet({ ...activeSheet, locationName: e.target.value }, false)
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            DIGAMBAR OLEH
                          </label>
                          <input
                            type="text"
                            value={activeSheet.drawnBy}
                            onChange={(e) =>
                              commitSheet({ ...activeSheet, drawnBy: e.target.value }, false)
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                              DIPERIKSA OLEH
                            </label>
                            <input
                              type="text"
                              value={activeSheet.checkedBy}
                              onChange={(e) =>
                                commitSheet({ ...activeSheet, checkedBy: e.target.value }, false)
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                              DISETUJUI OLEH
                            </label>
                            <input
                              type="text"
                              value={activeSheet.approvedBy}
                              onChange={(e) =>
                                commitSheet({ ...activeSheet, approvedBy: e.target.value }, false)
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                              TANGGAL
                            </label>
                            <input
                              type="text"
                              value={activeSheet.drawingDate}
                              onChange={(e) =>
                                commitSheet({ ...activeSheet, drawingDate: e.target.value }, false)
                              }
                              placeholder="01 Des 2026"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                              Arah Utara (°)
                            </label>
                            <input
                              type="number"
                              min={-360}
                              max={360}
                              value={activeSheet.northAngle}
                              onChange={(e) =>
                                commitSheet(
                                  { ...activeSheet, northAngle: Number(e.target.value) || 0 },
                                  false
                                )
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono tabular-nums"
                            />
                          </div>
                        </div>

                        <div className="pt-1 border-t border-slate-200 dark:border-slate-800 space-y-2">
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                SKALA GAMBAR
                              </label>
                              {scaleInfo && (
                                <span className="text-[10px] font-mono font-bold text-sky-600 dark:text-sky-400">
                                  Aktif: {scaleInfo.label}
                                </span>
                              )}
                            </div>
                            <input
                              type="text"
                              value={activeSheet.drawingScale || 'Auto'}
                              onChange={(e) =>
                                commitSheet({ ...activeSheet, drawingScale: e.target.value }, false)
                              }
                              placeholder="Auto atau 1 : 1000"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono font-semibold text-xs"
                            />
                            <div className="flex flex-wrap gap-1 mt-1.5">
                              {['Auto', '1 : 500', '1 : 1000', '1 : 2000', '1 : 5000', 'NTS'].map(
                                (preset) => (
                                  <button
                                    key={preset}
                                    type="button"
                                    onClick={() =>
                                      commitSheet({ ...activeSheet, drawingScale: preset })
                                    }
                                    className={`px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer ${
                                      (activeSheet.drawingScale || 'Auto') === preset
                                        ? 'bg-sky-600 border-sky-600 text-white'
                                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                    }`}
                                  >
                                    {preset}
                                  </button>
                                )
                              )}
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                              Ukuran Balon / Label Tiang
                            </label>
                            <div className="grid grid-cols-4 gap-1">
                              {[
                                { v: 1, l: '100%' },
                                { v: 0.85, l: '85%' },
                                { v: 0.75, l: '75%' },
                                { v: 0.65, l: '65%' },
                              ].map((opt) => (
                                <button
                                  key={opt.v}
                                  type="button"
                                  onClick={() => handleSetCalloutScale(opt.v)}
                                  className={`px-2 py-1 rounded border text-[10px] font-bold cursor-pointer ${
                                    Math.abs(activeCalloutScale - opt.v) < 0.05
                                      ? 'bg-sky-600 border-sky-600 text-white'
                                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                                  }`}
                                >
                                  {opt.l}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* TAB: Legend / Keterangan Gambar */}
                    {inspectorTab === 'legend' && (
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                            Keterangan Gambar ({sortedLegend.length})
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={syncLegendFromDrawing}
                              className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-semibold cursor-pointer shrink-0"
                              title="Lengkapi Keterangan Gambar otomatis dari elemen yang ada di kanvas"
                            >
                              Sinkron
                            </button>
                            <button
                              type="button"
                              onClick={addLegendItem}
                              className="app-accent-btn px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                            >
                              <Plus className="w-3 h-3" />
                              Tambah
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                          {sortedLegend.map((leg) => (
                            <div
                              key={leg.id}
                              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-1.5 text-xs"
                            >
                              <div className="flex items-center gap-1.5">
                                <div className="p-1 bg-white rounded border border-slate-200 shrink-0">
                                  {renderLegendSymbolSvg(leg)}
                                </div>
                                <select
                                  value={leg.symbolType}
                                  onChange={(e) =>
                                    updateLegendItem(leg.id, {
                                      symbolType: e.target.value as AsbuiltLegendSymbol,
                                    })
                                  }
                                  className="flex-1 min-w-0 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px]"
                                >
                                  {Object.entries(LEGEND_SYMBOL_LABELS).map(([k, lbl]) => (
                                    <option key={k} value={k}>
                                      {lbl}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="color"
                                  value={leg.color || '#000000'}
                                  onChange={(e) => updateLegendItem(leg.id, { color: e.target.value })}
                                  className="h-7 w-7 rounded border border-slate-200 cursor-pointer shrink-0"
                                />
                                <button
                                  type="button"
                                  onClick={() => deleteLegendItem(leg.id)}
                                  className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer shrink-0"
                                  title="Hapus Item Legenda"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <input
                                type="text"
                                value={leg.label}
                                onChange={(e) => updateLegendItem(leg.id, { label: e.target.value })}
                                className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                {/* TAB: Full Nodes Table */}
                {inspectorTab === 'nodes' && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-1">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                          Daftar Seluruh Tiang, Gardu, Topang, Koordinat &amp; Material ({activeSheet.nodes.length} item)
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 font-semibold">
                            Topang Tarik: {activeSheet.stays.filter((s) => s.kind === 'topang-tarik').length}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-semibold">
                            Topang Tekan: {activeSheet.stays.filter((s) => s.kind === 'topang-tekan').length}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 font-semibold">
                            Kontramast: {activeSheet.stays.filter((s) => s.kind === 'kontramast').length}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-semibold">
                            Grounding: {activeSheet.nodes.filter((n) => n.hasGrounding).length}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 font-semibold">
                            FCO:{' '}
                            {
                              activeSheet.nodes.filter(
                                (n) => n.kind === 'fco' || (n.accessories || []).includes('FCO')
                              ).length
                            }
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 font-semibold">
                            Arrester:{' '}
                            {
                              activeSheet.nodes.filter(
                                (n) =>
                                  n.kind === 'arrester' || (n.accessories || []).includes('Arrester')
                              ).length
                            }
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {activeSheet.nodes.length > 0 && (
                          <>
                            <button
                              type="button"
                              onClick={() => setShowCoordsOnCanvas((s) => !s)}
                              className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                                showCoordsOnCanvas
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                              }`}
                              title="Tampilkan / Sembunyikan Koordinat GPS pada Gambar As-Built"
                            >
                              <MapPin className="w-3.5 h-3.5" />
                              {showCoordsOnCanvas ? 'Koordinat Tampil di Gambar' : 'Tampilkan Koordinat di Gambar'}
                            </button>
                            <button
                              type="button"
                              onClick={syncAllNodeCoordinatesFromMap}
                              className="px-2.5 py-1.5 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/30 text-sky-700 dark:text-sky-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                              title="Hitung koordinat Lat/Lng seluruh titik dari peta / kanvas"
                            >
                              <LocateFixed className="w-3.5 h-3.5" />
                              Sync Koordinat GPS
                            </button>
                          </>
                        )}
                        {activeSheet.nodes.length > 0 && (
                          confirmClearCategory === 'nodes' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                              Hapus semua tiang?
                              <button
                                type="button"
                                onClick={() => {
                                  commitSheet({ ...activeSheet, nodes: [], lines: [], stays: [] });
                                  setSelectedEntity(null);
                                  setConfirmClearCategory(null);
                                  flashNotice('Semua tiang, kabel & topang dihapus');
                                }}
                                className="p-0.5 text-rose-600 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmClearCategory(null)}
                                className="p-0.5 text-slate-500 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmClearCategory('nodes')}
                              className="px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Hapus Semua Tiang
                            </button>
                          )
                        )}
                        <button
                          type="button"
                          onClick={() => applyCalloutStyleToAllNodes('balon')}
                          className="px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 text-red-700 dark:text-red-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Circle className="w-3.5 h-3.5" />
                          Semua Jadi Balon
                        </button>
                        <button
                          type="button"
                          onClick={() => applyCalloutStyleToAllNodes('kotak')}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          Semua Jadi Kotak
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const nextNum = activeSheet.nodes.length + 1;
                            const defaultCallout = activeSheet.defaultCalloutStyle || 'kotak';
                            const fallbackInit = inferInitialCoords(activeSheet, locationTags);
                            const anchorToUse =
                              effectiveAnchor && effectiveAnchor.enabled
                                ? effectiveAnchor
                                : {
                                    centerLat: fallbackInit.lat,
                                    centerLng: fallbackInit.lng,
                                    zoom: fallbackInit.zoom,
                                  };
                            const geo = svgToLatLng(
                              480,
                              360,
                              anchorToUse,
                              canvasBoxSize.w,
                              canvasBoxSize.h,
                              activeSheet.canvasWidth,
                              activeSheet.canvasHeight
                            );
                            const newNode: AsbuiltNode = {
                              id: `N-${Date.now().toString().slice(-5)}`,
                              kind: 'tiang-tr',
                              workStatus: activeWorkStatus,
                              x: 480,
                              y: 360,
                              lat: Number(geo.lat.toFixed(6)),
                              lng: Number(geo.lng.toFixed(6)),
                              code: 'TR1',
                              poleIndex: String(nextNum),
                              poleTotal: defaultCallout === 'balon' ? '12' : String(nextNum),
                              hasGrounding: false,
                              groundingDir: 'bottom',
                              calloutDx: defaultCallout === 'balon' ? 0 : 28,
                              calloutDy:
                                defaultCallout === 'balon'
                                  ? defaultBalloonSide === 'bottom'
                                    ? 34
                                    : -34
                                  : 0,
                              calloutStyle: defaultCallout,
                              balloonColor: '#B91C1C',
                            };
                            commitSheet({ ...activeSheet, nodes: [...activeSheet.nodes, newNode] });
                            setSelectedEntity({ type: 'node', id: newNode.id });
                            setInspectorTab('selected');
                          }}
                          className="app-accent-btn px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Tambah Tiang / Gardu
                        </button>
                      </div>
                    </div>
                    <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                      <table className="w-full text-xs text-left min-w-[1260px]">
                        <thead className="app-table-head text-[11px]">
                          <tr>
                            <th className="px-2.5 py-2.5">Kode</th>
                            <th className="px-2 py-2.5">No</th>
                            <th className="px-2 py-2.5">Total</th>
                            <th className="px-2.5 py-2.5">Jenis Simbol</th>
                            <th className="px-2.5 py-2.5">Status</th>
                            <th className="px-2.5 py-2.5">Topang (Tarik / Tekan / Kontramast)</th>
                            <th className="px-2.5 py-2.5">Titik Koordinat Lengkap (Lat, Lng &amp; X/Y)</th>
                            <th className="px-2.5 py-2.5">Grounding</th>
                            <th className="px-2.5 py-2.5">Material Lain (FCO, Arrester, dll.)</th>
                            <th className="px-2.5 py-2.5 text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {activeSheet.nodes.map((node) => {
                            const nodeStays = activeSheet.stays.filter((s) => s.nodeId === node.id);
                            const tarikCount = nodeStays.filter((s) => s.kind === 'topang-tarik').length;
                            const tekanCount = nodeStays.filter((s) => s.kind === 'topang-tekan').length;
                            const kontramastCount = nodeStays.filter((s) => s.kind === 'kontramast').length;
                            const accessories = node.accessories || [];

                            return (
                              <tr key={node.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 align-top">
                                <td className="px-2 py-2">
                                  <input
                                    type="text"
                                    value={node.code}
                                    onChange={(e) => updateNode(node.id, { code: e.target.value })}
                                    className="w-16 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
                                  />
                                </td>
                                <td className="px-1.5 py-2">
                                  <input
                                    type="text"
                                    value={node.poleIndex || ''}
                                    onChange={(e) => updateNode(node.id, { poleIndex: e.target.value })}
                                    className="w-11 px-1.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums"
                                  />
                                </td>
                                <td className="px-1.5 py-2">
                                  <input
                                    type="text"
                                    value={node.poleTotal || ''}
                                    onChange={(e) => updateNode(node.id, { poleTotal: e.target.value })}
                                    className="w-11 px-1.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums"
                                  />
                                </td>
                                <td className="px-2 py-2">
                                  <select
                                    value={node.kind}
                                    onChange={(e) =>
                                      updateNode(node.id, { kind: e.target.value as AsbuiltNodeKind })
                                    }
                                    className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                                  >
                                    {Object.entries(NODE_KIND_LABELS).map(([k, lbl]) => (
                                      <option key={k} value={k}>
                                        {lbl}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                                <td className="px-2 py-2">
                                  <select
                                    value={node.workStatus}
                                    onChange={(e) =>
                                      updateNode(node.id, {
                                        workStatus: e.target.value as AsbuiltWorkStatus,
                                      })
                                    }
                                    className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                                  >
                                    <option value="baru">Baru</option>
                                    <option value="rehab">Rehab</option>
                                    <option value="bongkar">Bongkar</option>
                                    <option value="existing">Existing</option>
                                  </select>
                                </td>
                                <td className="px-2 py-2">
                                  <div className="flex flex-wrap items-center gap-1 min-w-[205px]">
                                    <button
                                      type="button"
                                      onClick={() => toggleNodeStay(node, 'topang-tarik')}
                                      className={`px-2 py-1 rounded-md text-[10px] font-bold border cursor-pointer transition-colors ${
                                        tarikCount > 0
                                          ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
                                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 hover:bg-slate-100'
                                      }`}
                                      title="Klik untuk pasang / lepas Topang Tarik"
                                    >
                                      Tarik{tarikCount > 1 ? ` (${tarikCount})` : tarikCount === 1 ? ' ✓' : ''}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => toggleNodeStay(node, 'topang-tekan')}
                                      className={`px-2 py-1 rounded-md text-[10px] font-bold border cursor-pointer transition-colors ${
                                        tekanCount > 0
                                          ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 hover:bg-slate-100'
                                      }`}
                                      title="Klik untuk pasang / lepas Topang Tekan"
                                    >
                                      Tekan{tekanCount > 1 ? ` (${tekanCount})` : tekanCount === 1 ? ' ✓' : ''}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => toggleNodeStay(node, 'kontramast')}
                                      className={`px-2 py-1 rounded-md text-[10px] font-bold border cursor-pointer transition-colors ${
                                        kontramastCount > 0
                                          ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 hover:bg-slate-100'
                                      }`}
                                      title="Klik untuk pasang / lepas Kontramast"
                                    >
                                      Kontramast
                                      {kontramastCount > 1
                                        ? ` (${kontramastCount})`
                                        : kontramastCount === 1
                                          ? ' ✓'
                                          : ''}
                                    </button>
                                  </div>
                                </td>
                                <td className="px-2 py-2 font-mono tabular-nums">
                                  <div className="space-y-1 min-w-[235px]">
                                    <div className="flex items-center gap-1">
                                      <input
                                        type="number"
                                        step="0.000001"
                                        value={node.lat ?? ''}
                                        onChange={(e) => {
                                          const val = e.target.value.trim();
                                          updateNodeCoordinates(
                                            node,
                                            val === '' ? undefined : Number(val),
                                            node.lng
                                          );
                                        }}
                                        placeholder="Lat (-3.6954)"
                                        title="Latitude GPS"
                                        className="w-28 px-1.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px]"
                                      />
                                      <input
                                        type="number"
                                        step="0.000001"
                                        value={node.lng ?? ''}
                                        onChange={(e) => {
                                          const val = e.target.value.trim();
                                          updateNodeCoordinates(
                                            node,
                                            node.lat,
                                            val === '' ? undefined : Number(val)
                                          );
                                        }}
                                        placeholder="Lng (128.1814)"
                                        title="Longitude GPS"
                                        className="w-28 px-1.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px]"
                                      />
                                      {node.lat !== undefined && node.lng !== undefined && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            navigator.clipboard?.writeText(
                                              `${node.lat!.toFixed(6)}, ${node.lng!.toFixed(6)}`
                                            );
                                            flashNotice('Koordinat GPS disalin');
                                          }}
                                          className="p-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 hover:text-sky-600 cursor-pointer"
                                          title="Salin Lat, Lng"
                                        >
                                          <Copy className="w-3 h-3" />
                                        </button>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-1 text-[10px] text-slate-400">
                                      <span>X:</span>
                                      <input
                                        type="number"
                                        value={node.x}
                                        onChange={(e) =>
                                          updateNode(node.id, { x: Number(e.target.value) || 0 })
                                        }
                                        className="w-14 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                                      />
                                      <span>Y:</span>
                                      <input
                                        type="number"
                                        value={node.y}
                                        onChange={(e) =>
                                          updateNode(node.id, { y: Number(e.target.value) || 0 })
                                        }
                                        className="w-14 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                                      />
                                    </div>
                                  </div>
                                </td>
                                <td className="px-2 py-2">
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateNode(node.id, { hasGrounding: !node.hasGrounding })
                                      }
                                      className={`px-2 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                                        node.hasGrounding
                                          ? 'app-accent-soft'
                                          : 'border-slate-200 dark:border-slate-700 text-slate-400'
                                      }`}
                                    >
                                      {node.hasGrounding ? 'Ya' : 'Tidak'}
                                    </button>
                                    {node.hasGrounding && (
                                      <select
                                        value={node.groundingDir || 'bottom'}
                                        onChange={(e) =>
                                          updateNode(node.id, {
                                            groundingDir: e.target.value as 'left' | 'right' | 'top' | 'bottom',
                                          })
                                        }
                                        className="px-1.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px]"
                                      >
                                        <option value="bottom">Bawah</option>
                                        <option value="top">Atas</option>
                                        <option value="left">Kiri</option>
                                        <option value="right">Kanan</option>
                                      </select>
                                    )}
                                  </div>
                                </td>
                                <td className="px-2 py-2">
                                  <div className="space-y-1 min-w-[235px]">
                                    <div className="flex flex-wrap items-center gap-1">
                                      {(['FCO', 'Arrester'] as const).map((quickMat) => {
                                        const hasIt = accessories.includes(quickMat);
                                        return (
                                          <button
                                            key={quickMat}
                                            type="button"
                                            onClick={() => toggleNodeAccessory(node, quickMat)}
                                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                                              hasIt
                                                ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 hover:bg-slate-100'
                                            }`}
                                          >
                                            {hasIt ? '✓ ' : '+ '}
                                            {quickMat}
                                          </button>
                                        );
                                      })}
                                      {accessories
                                        .filter((m) => m !== 'FCO' && m !== 'Arrester')
                                        .map((mat) => (
                                          <button
                                            key={mat}
                                            type="button"
                                            onClick={() => toggleNodeAccessory(node, mat)}
                                            className="px-1.5 py-0.5 rounded text-[10px] font-semibold border border-emerald-300 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 cursor-pointer"
                                            title="Klik untuk hapus material ini"
                                          >
                                            {mat} ×
                                          </button>
                                        ))}
                                      <select
                                        value=""
                                        onChange={(e) => {
                                          if (e.target.value) {
                                            toggleNodeAccessory(node, e.target.value);
                                          }
                                        }}
                                        className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                                      >
                                        <option value="">+ Lainnya...</option>
                                        {POLE_ACCESSORY_OPTIONS.map((opt) => (
                                          <option key={opt} value={opt}>
                                            {accessories.includes(opt) ? `✓ ${opt}` : `+ ${opt}`}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                    <input
                                      type="text"
                                      value={node.materialNotes || ''}
                                      onChange={(e) =>
                                        updateNode(node.id, { materialNotes: e.target.value })
                                      }
                                      placeholder="Ket. material lain (Travers, Isolator, dll.)"
                                      className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px]"
                                    />
                                  </div>
                                </td>
                                <td className="px-2 py-2 text-right whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedEntity({ type: 'node', id: node.id });
                                      setInspectorTab('selected');
                                    }}
                                    className="p-1.5 text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950/40 rounded-lg cursor-pointer mr-0.5"
                                    title="Pilih di Kanvas"
                                  >
                                    <LocateFixed className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => deleteNode(node.id)}
                                    className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg cursor-pointer"
                                    title="Hapus Tiang"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* TAB: Full Lines Table */}
                {inspectorTab === 'lines' && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        Daftar Seluruh Jalur Kabel SUTM / SUTR ({activeSheet.lines.length} segmen · Total{' '}
                        {activeSheet.lines
                          .reduce((acc, l) => acc + (l.lengthMeters || 0), 0)
                          .toLocaleString('id-ID')}{' '}
                        m)
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        {activeSheet.lines.length > 0 && (
                          confirmClearCategory === 'lines' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                              Hapus semua kabel?
                              <button
                                type="button"
                                onClick={() => {
                                  commitSheet({ ...activeSheet, lines: [] });
                                  if (selectedEntity?.type === 'line') setSelectedEntity(null);
                                  setConfirmClearCategory(null);
                                  flashNotice('Semua jalur kabel dihapus');
                                }}
                                className="p-0.5 text-rose-600 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmClearCategory(null)}
                                className="p-0.5 text-slate-500 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmClearCategory('lines')}
                              className="px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Hapus Semua Kabel
                            </button>
                          )
                        )}
                        <button
                          type="button"
                          onClick={handleRecalculateAllLineSpans}
                          className="px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Ruler className="w-3.5 h-3.5" />
                          Hitung Jarak Antar Tiang Otomatis
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const n1 = activeSheet.nodes[0];
                            const n2 = activeSheet.nodes[1];
                            const autoM = computeLineSpanMeters(
                              { x: n1 ? n1.x : 300, y: n1 ? n1.y : 300 },
                              { x: n2 ? n2.x : 450, y: n2 ? n2.y : 300 },
                              n1,
                              n2,
                              effectiveAnchor,
                              activeSheet.canvasWidth,
                              activeSheet.canvasHeight
                            );
                            const newLine: AsbuiltLine = {
                              id: `L-${Date.now().toString().slice(-5)}`,
                              kind: 'sutm',
                              workStatus: activeWorkStatus,
                              fromNodeId: n1?.id,
                              toNodeId: n2?.id,
                              x1: n1 ? n1.x : 300,
                              y1: n1 ? n1.y : 300,
                              x2: n2 ? n2.x : 450,
                              y2: n2 ? n2.y : 300,
                              label: '',
                              ...(autoM ? { lengthMeters: autoM } : {}),
                            };
                            commitSheet({ ...activeSheet, lines: [...activeSheet.lines, newLine] });
                          }}
                          className="app-accent-btn px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Tambah Kabel
                        </button>
                      </div>
                    </div>
                    <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                      <table className="w-full text-xs text-left">
                        <thead className="app-table-head text-[11px]">
                          <tr>
                            <th className="px-3 py-2.5">Jenis Kabel</th>
                            <th className="px-3 py-2.5">Status</th>
                            <th className="px-3 py-2.5">Dari Tiang</th>
                            <th className="px-3 py-2.5">Ke Tiang</th>
                            <th className="px-3 py-2.5">Label</th>
                            <th className="px-3 py-2.5">Panjang (m)</th>
                            <th className="px-3 py-2.5 text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {activeSheet.lines.map((line) => (
                            <tr key={line.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                              <td className="px-2 py-1.5">
                                <select
                                  value={line.kind}
                                  onChange={(e) =>
                                    updateLine(line.id, { kind: e.target.value as AsbuiltLineKind })
                                  }
                                  className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
                                >
                                  <option value="sutm">Kabel SUTM</option>
                                  <option value="sutr">Kabel SUTR</option>
                                </select>
                              </td>
                              <td className="px-2 py-1.5">
                                <select
                                  value={line.workStatus}
                                  onChange={(e) =>
                                    updateLine(line.id, {
                                      workStatus: e.target.value as AsbuiltWorkStatus,
                                    })
                                  }
                                  className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                                >
                                  <option value="baru">Baru</option>
                                  <option value="rehab">Rehab</option>
                                  <option value="bongkar">Bongkar</option>
                                  <option value="existing">Existing</option>
                                </select>
                              </td>
                              <td className="px-2 py-1.5">
                                <select
                                  value={line.fromNodeId || ''}
                                  onChange={(e) =>
                                    updateLine(line.id, { fromNodeId: e.target.value || undefined })
                                  }
                                  className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                                >
                                  <option value="">(Koordinat Bebas)</option>
                                  {activeSheet.nodes.map((n) => (
                                    <option key={n.id} value={n.id}>
                                      {n.code || n.id} {n.poleIndex ? `(${n.poleIndex}/${n.poleTotal})` : ''}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="px-2 py-1.5">
                                <select
                                  value={line.toNodeId || ''}
                                  onChange={(e) =>
                                    updateLine(line.id, { toNodeId: e.target.value || undefined })
                                  }
                                  className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                                >
                                  <option value="">(Koordinat Bebas)</option>
                                  {activeSheet.nodes.map((n) => (
                                    <option key={n.id} value={n.id}>
                                      {n.code || n.id} {n.poleIndex ? `(${n.poleIndex}/${n.poleTotal})` : ''}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="px-2 py-1.5">
                                <input
                                  type="text"
                                  value={line.label || ''}
                                  onChange={(e) => updateLine(line.id, { label: e.target.value })}
                                  placeholder="Label..."
                                  className="w-28 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                                />
                              </td>
                              <td className="px-2 py-1.5">
                                <input
                                  type="number"
                                  value={line.lengthMeters ?? ''}
                                  onChange={(e) =>
                                    updateLine(line.id, {
                                      lengthMeters: e.target.value ? Number(e.target.value) : undefined,
                                    })
                                  }
                                  className="w-16 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums"
                                />
                              </td>
                              <td className="px-2 py-1.5 text-right">
                                <button
                                  type="button"
                                  onClick={() => deleteLine(line.id)}
                                  className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg cursor-pointer"
                                  title="Hapus Kabel"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* TAB: Bentangan Garis Jalan Abu-Abu Fleksibel */}
                {inspectorTab === 'roads' && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        Daftar Garis Jalan Abu-Abu Fleksibel ({(activeSheet.roads || []).length} ruas)
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        {(activeSheet.roads || []).length > 0 && (
                          confirmClearCategory === 'roads' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                              Hapus semua jalan?
                              <button
                                type="button"
                                onClick={() => {
                                  commitSheet({ ...activeSheet, roads: [] });
                                  if (selectedEntity?.type === 'road') setSelectedEntity(null);
                                  setConfirmClearCategory(null);
                                  flashNotice('Semua garis jalan dihapus');
                                }}
                                className="p-0.5 text-rose-600 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmClearCategory(null)}
                                className="p-0.5 text-slate-500 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmClearCategory('roads')}
                              className="px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Hapus Semua Jalan
                            </button>
                          )
                        )}
                        {isMapConnected && (
                          <button
                            type="button"
                            onClick={() => void handleComputeRoadFromPolesRoute()}
                            disabled={isComputingRoadRoute}
                            className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                          >
                            {isComputingRoadRoute ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Route className="w-3.5 h-3.5" />
                            )}
                            Garis Abu-Abu Ikuti Jalan Peta
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleGenerateRoadFromNodes}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-slate-50"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                          Buat Garis Abu-Abu dari Jalur Tiang
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setToolMode('add-road');
                            setPendingRoadPoints([]);
                            flashNotice('Klik titik jalur jalan di kanvas di atas, lalu tekan Selesai Garis Jalan.');
                          }}
                          className="app-accent-btn px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Gambar Garis Jalan di Kanvas
                        </button>
                      </div>
                    </div>

                    {(activeSheet.roads || []).length === 0 ? (
                      <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400">
                        Belum ada bentangan garis jalan abu-abu. Pilih shape <strong>Garis Jalan</strong> di panel kiri, gunakan tombol <strong>Garis Abu-Abu Ikuti Jalan Peta</strong>, atau impor file <strong>KML / KMZ</strong>.
                      </div>
                    ) : (
                      <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                        <table className="w-full text-xs text-left">
                          <thead className="app-table-head text-[11px]">
                            <tr>
                              <th className="px-3 py-2.5">Nama Ruas Jalan</th>
                              <th className="px-3 py-2.5">Titik Belok</th>
                              <th className="px-3 py-2.5">Kurva Halus</th>
                              <th className="px-3 py-2.5">Lebar (px)</th>
                              <th className="px-3 py-2.5">Warna</th>
                              <th className="px-3 py-2.5">Garis Tepi</th>
                              <th className="px-3 py-2.5 text-right">Aksi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {(activeSheet.roads || []).map((road) => (
                              <tr key={road.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                <td className="px-2 py-1.5">
                                  <input
                                    type="text"
                                    value={road.name || ''}
                                    onChange={(e) => updateRoad(road.id, { name: e.target.value })}
                                    placeholder="Nama Jalan"
                                    className="w-40 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
                                  />
                                </td>
                                <td className="px-3 py-1.5 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                  {road.points.length} titik
                                </td>
                                <td className="px-2 py-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateRoad(road.id, {
                                        smoothCurve: !(road.smoothCurve !== false),
                                      })
                                    }
                                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                                      road.smoothCurve !== false
                                        ? 'app-accent-soft'
                                        : 'border-slate-200 dark:border-slate-700 text-slate-400'
                                    }`}
                                  >
                                    {road.smoothCurve !== false ? 'Fleksibel' : 'Lurus'}
                                  </button>
                                </td>
                                <td className="px-2 py-1.5">
                                  <input
                                    type="number"
                                    min={6}
                                    max={80}
                                    value={road.width || 24}
                                    onChange={(e) =>
                                      updateRoad(road.id, {
                                        width: Math.max(6, Math.min(80, Number(e.target.value) || 24)),
                                      })
                                    }
                                    className="w-16 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums"
                                  />
                                </td>
                                <td className="px-2 py-1.5">
                                  <input
                                    type="color"
                                    value={road.color || '#CBD5E1'}
                                    onChange={(e) => updateRoad(road.id, { color: e.target.value })}
                                    className="h-7 w-10 rounded border border-slate-200 cursor-pointer"
                                  />
                                </td>
                                <td className="px-2 py-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateRoad(road.id, {
                                        borderColor: road.borderColor === 'none' ? '#94A3B8' : 'none',
                                      })
                                    }
                                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                                      road.borderColor !== 'none'
                                        ? 'app-accent-soft'
                                        : 'border-slate-200 dark:border-slate-700 text-slate-400'
                                    }`}
                                  >
                                    {road.borderColor !== 'none' ? 'Ya' : 'Polos'}
                                  </button>
                                </td>
                                <td className="px-2 py-1.5 text-right whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedEntity({ type: 'road', id: road.id });
                                      setInspectorTab('selected');
                                      setToolMode('select');
                                    }}
                                    className="px-2 py-1 text-[11px] font-semibold text-sky-600 hover:bg-sky-50 rounded-lg cursor-pointer mr-1"
                                    title="Edit titik belok garis di kanvas"
                                  >
                                    Edit Titik
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => deleteRoad(road.id)}
                                    className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg cursor-pointer"
                                    title="Hapus Garis Jalan"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {/* TAB: Stays & Text Annotations */}
                {inspectorTab === 'stays-text' && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Topang List */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200">
                          Topang Tarik &amp; Topang Tekan ({activeSheet.stays.length})
                        </h4>
                        <div className="flex items-center gap-1.5">
                          {activeSheet.stays.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                commitSheet({ ...activeSheet, stays: [] });
                                if (selectedEntity?.type === 'stay') setSelectedEntity(null);
                                flashNotice('Semua topang dihapus');
                              }}
                              className="px-2 py-1 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50/70 text-rose-600 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              Hapus Semua
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              const firstNode = activeSheet.nodes[0];
                              const newStay: AsbuiltStay = {
                                id: `S-${Date.now().toString().slice(-5)}`,
                                kind: 'topang-tarik',
                                workStatus: activeWorkStatus,
                                nodeId: firstNode?.id,
                                x: firstNode ? firstNode.x : 400,
                                y: firstNode ? firstNode.y : 300,
                                angleDeg: -90,
                                length: 34,
                              };
                              commitSheet({ ...activeSheet, stays: [...activeSheet.stays, newStay] });
                            }}
                            className="app-accent-btn px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Tambah Topang
                          </button>
                        </div>
                      </div>
                      <div className="space-y-2">
                        {activeSheet.stays.map((stay) => (
                          <div
                            key={stay.id}
                            className="flex flex-wrap items-center gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs"
                          >
                            <select
                              value={stay.kind}
                              onChange={(e) =>
                                updateStay(stay.id, { kind: e.target.value as AsbuiltStayKind })
                              }
                              className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
                            >
                              <option value="topang-tarik">Topang Tarik</option>
                              <option value="topang-tekan">Topang Tekan</option>
                              <option value="kontramast">Kontramast</option>
                            </select>
                            <select
                              value={stay.nodeId || ''}
                              onChange={(e) =>
                                updateStay(stay.id, { nodeId: e.target.value || undefined })
                              }
                              className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                            >
                              <option value="">Posisi Bebas</option>
                              {activeSheet.nodes.map((n) => (
                                <option key={n.id} value={n.id}>
                                  {n.code || n.id}
                                  {n.poleIndex ? ` (#${n.poleIndex})` : ''}
                                </option>
                              ))}
                            </select>
                            <label className="flex items-center gap-1 text-[11px] text-slate-500">
                              Sudut:
                              <input
                                type="number"
                                value={stay.angleDeg}
                                onChange={(e) =>
                                  updateStay(stay.id, { angleDeg: Number(e.target.value) || 0 })
                                }
                                className="w-14 px-1.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums"
                              />
                              °
                            </label>
                            <button
                              type="button"
                              onClick={() => deleteStay(stay.id)}
                              className="ml-auto p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                              title="Hapus Topang"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Annotations List */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200">
                          Teks Keterangan Gambar ({activeSheet.annotations.length})
                        </h4>
                        <div className="flex items-center gap-1.5">
                          {activeSheet.annotations.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                commitSheet({ ...activeSheet, annotations: [] });
                                if (selectedEntity?.type === 'annotation') setSelectedEntity(null);
                                flashNotice('Semua teks keterangan dihapus');
                              }}
                              className="px-2 py-1 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50/70 text-rose-600 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              Hapus Semua
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              const newAnn: AsbuiltAnnotation = {
                                id: `A-${Date.now().toString().slice(-5)}`,
                                x: 620,
                                y: 260,
                                text: 'TRAFO / KETERANGAN BARU',
                                fontSize: 15,
                                color: '#0F172A',
                                bold: true,
                              };
                              commitSheet({
                                ...activeSheet,
                                annotations: [...activeSheet.annotations, newAnn],
                              });
                            }}
                            className="app-accent-btn px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Tambah Teks
                          </button>
                        </div>
                      </div>
                      <div className="space-y-2">
                        {activeSheet.annotations.map((ann) => (
                          <div
                            key={ann.id}
                            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2 text-xs"
                          >
                            <div className="flex items-start gap-2">
                              <textarea
                                rows={2}
                                value={ann.text}
                                onChange={(e) => updateAnnotation(ann.id, { text: e.target.value })}
                                className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
                              />
                              <button
                                type="button"
                                onClick={() => deleteAnnotation(ann.id)}
                                className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                                title="Hapus Teks"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-[11px]">
                              <span>X:</span>
                              <input
                                type="number"
                                value={ann.x}
                                onChange={(e) =>
                                  updateAnnotation(ann.id, { x: Number(e.target.value) || 0 })
                                }
                                className="w-16 px-1.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums"
                              />
                              <span>Y:</span>
                              <input
                                type="number"
                                value={ann.y}
                                onChange={(e) =>
                                  updateAnnotation(ann.id, { y: Number(e.target.value) || 0 })
                                }
                                className="w-16 px-1.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums"
                              />
                              <span>Size:</span>
                              <input
                                type="number"
                                value={ann.fontSize}
                                onChange={(e) =>
                                  updateAnnotation(ann.id, { fontSize: Number(e.target.value) || 14 })
                                }
                                className="w-14 px-1.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
          </div>

          {newSheetModal}
          {kmlImportModal}
        </>
      )}
    </div>
  );
};
