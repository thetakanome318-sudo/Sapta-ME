import React, { useState, useRef, useMemo } from 'react';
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
  Layers,
  ListChecks,
  Building2,
  Bookmark,
  CircleDot,
  Sparkles,
  Loader2,
  Eraser,
  Upload,
  Route,
  Circle,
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
  AsbuiltCalloutStyle,
  AsbuiltWorkStatus,
  AsbuiltNodeKind,
  AsbuiltLineKind,
  AsbuiltStayKind,
  AsbuiltLegendSymbol,
  SpbjContract,
  UserAccount,
} from '../types';
import { exportPdfCrossPlatform } from '../utils/pdfDownload';
import {
  parseAsbuiltKmlOrKmzFile,
  convertKmlPreviewToAsbuilt,
  ParsedKmlPreview,
} from '../utils/asbuiltKmlImporter';
import companyLogoPng from '../assets/images/logo_pt_sapta_manunggal_karya.png';

interface AsbuiltDrawingViewProps {
  drawings: AsbuiltDrawingSheet[];
  spbjList: SpbjContract[];
  currentUser?: UserAccount | null;
  onUpsertDrawing: (sheet: AsbuiltDrawingSheet) => void;
  onDeleteDrawing: (id: string) => void;
}

type ToolMode =
  | 'select'
  | 'add-tiang-tm'
  | 'add-tiang-tr'
  | 'add-gardu-cantol'
  | 'add-gardu-portal'
  | 'add-sutm'
  | 'add-sutr'
  | 'add-topang-tarik'
  | 'add-topang-tekan'
  | 'add-road'
  | 'add-annotation';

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
};

const LEGEND_SYMBOL_LABELS: Record<AsbuiltLegendSymbol, string> = {
  'color-box': 'Kotak Warna Pekerjaan',
  'tiang-tm': 'Tiang TM (Bulat Penuh)',
  'tiang-tr': 'Tiang TR (Setengah Penuh)',
  'kabel-sutm': 'Kabel SUTM (Garis Putus-Titik)',
  'kabel-sutr': 'Kabel SUTR (Garis Penuh)',
  'gardu-cantol': 'Gardu Distribusi Cantol',
  'gardu-portal': 'Gardu Distribusi Portal',
  'topang-tarik': 'Topang Tarik',
  'topang-tekan': 'Topang Tekan',
  grounding: 'Grounding / Arde',
};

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

export const AsbuiltDrawingView: React.FC<AsbuiltDrawingViewProps> = ({
  drawings,
  spbjList,
  currentUser,
  onUpsertDrawing,
  onDeleteDrawing,
}) => {
  const [selectedSheetId, setSelectedSheetId] = useState<string>(() => drawings[0]?.id || '');
  const activeSheet = useMemo(() => {
    return drawings.find((d) => d.id === selectedSheetId) || drawings[0] || null;
  }, [drawings, selectedSheetId]);

  const [toolMode, setToolMode] = useState<ToolMode>('select');
  const [activeWorkStatus, setActiveWorkStatus] = useState<AsbuiltWorkStatus>('baru');
  const [selectedEntity, setSelectedEntity] = useState<SelectedEntity>(null);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('selected');
  const [zoomPercent, setZoomPercent] = useState<number>(100);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [pendingLineStart, setPendingLineStart] = useState<{
    x: number;
    y: number;
    nodeId?: string;
    label?: string;
  } | null>(null);
  const [pendingRoadPoints, setPendingRoadPoints] = useState<Array<{ x: number; y: number }>>([]);
  const [undoStack, setUndoStack] = useState<AsbuiltDrawingSheet[]>([]);
  const [confirmDeleteSheetId, setConfirmDeleteSheetId] = useState<string | null>(null);
  const [confirmClearCanvas, setConfirmClearCanvas] = useState<boolean>(false);
  const [showNewSheetModal, setShowNewSheetModal] = useState<boolean>(false);
  const [newSheetTitle, setNewSheetTitle] = useState<string>('');
  const [newSheetLocation, setNewSheetLocation] = useState<string>('');
  const [newSheetSpbjId, setNewSheetSpbjId] = useState<string>('');
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // KML / KMZ Import Modal State
  const kmlInputRef = useRef<HTMLInputElement | null>(null);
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
  const [kmlPolesFromLines, setKmlPolesFromLines] = useState<boolean>(true);
  const [kmlConnectSeq, setKmlConnectSeq] = useState<boolean>(true);

  // Dragging state on SVG canvas
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef<{
    type: 'node' | 'annotation' | 'stay' | 'callout';
    id: string;
    offsetX: number;
    offsetY: number;
    hasSnapshot: boolean;
  } | null>(null);

  const flashNotice = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => {
      setStatusMessage((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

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

  // Find closest node within radius
  const findClosestNode = (x: number, y: number, maxDist = 24): AsbuiltNode | undefined => {
    if (!activeSheet) return undefined;
    let best: AsbuiltNode | undefined;
    let bestDist = maxDist;
    for (const node of activeSheet.nodes) {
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
    if (toolMode === 'select') return;

    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const x = Math.round(
      Math.max(24, Math.min(activeSheet.canvasWidth - 24, ((e.clientX - rect.left) / rect.width) * activeSheet.canvasWidth))
    );
    const y = Math.round(
      Math.max(24, Math.min(activeSheet.canvasHeight - 24, ((e.clientY - rect.top) / rect.height) * activeSheet.canvasHeight))
    );

    if (
      toolMode === 'add-tiang-tm' ||
      toolMode === 'add-tiang-tr' ||
      toolMode === 'add-gardu-cantol' ||
      toolMode === 'add-gardu-portal'
    ) {
      const kindMap: Record<string, AsbuiltNodeKind> = {
        'add-tiang-tm': 'tiang-tm',
        'add-tiang-tr': 'tiang-tr',
        'add-gardu-cantol': 'gardu-cantol',
        'add-gardu-portal': 'gardu-portal',
      };
      const kind = kindMap[toolMode];
      const nextIndex = String(activeSheet.nodes.length + 1);
      const defaultCode =
        kind === 'tiang-tm' || kind === 'gardu-cantol' || kind === 'gardu-portal'
          ? 'TM1'
          : 'TR1';
      const defaultCallout = activeSheet.defaultCalloutStyle || 'kotak';
      const newNode: AsbuiltNode = {
        id: `N-${Date.now().toString().slice(-5)}`,
        kind,
        workStatus: activeWorkStatus,
        x,
        y,
        code: defaultCode,
        poleIndex: nextIndex,
        poleTotal: defaultCallout === 'balon' ? '12' : nextIndex,
        hasGrounding: false,
        groundingDir: 'bottom',
        calloutDx: defaultCallout === 'balon' ? 0 : 28,
        calloutDy: defaultCallout === 'balon' ? -34 : -10,
        calloutStyle: defaultCallout,
        balloonColor: '#B91C1C',
      };
      commitSheet({
        ...activeSheet,
        nodes: [...activeSheet.nodes, newNode],
      });
      setSelectedEntity({ type: 'node', id: newNode.id });
      setInspectorTab('selected');
      flashNotice(`${NODE_KIND_LABELS[kind]} ditambahkan`);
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
        };
        commitSheet({
          ...activeSheet,
          lines: [...activeSheet.lines, newLine],
        });
        setPendingLineStart(null);
        setSelectedEntity({ type: 'line', id: newLine.id });
        setInspectorTab('selected');
        flashNotice(`${lineKind === 'sutm' ? 'Kabel SUTM' : 'Kabel SUTR'} ditambahkan`);
      }
      return;
    }

    if (toolMode === 'add-road') {
      setPendingRoadPoints((prev) => [...prev, { x, y }]);
      flashNotice(`Titik jalan ke-${pendingRoadPoints.length + 1} ditambahkan. Klik titik lanjut atau tekan "Selesai Garis Jalan".`);
      return;
    }

    if (toolMode === 'add-topang-tarik' || toolMode === 'add-topang-tekan') {
      const snappedNode = findClosestNode(x, y, 26);
      const stayKind: AsbuiltStayKind =
        toolMode === 'add-topang-tarik' ? 'topang-tarik' : 'topang-tekan';
      const newStay: AsbuiltStay = {
        id: `S-${Date.now().toString().slice(-5)}`,
        kind: stayKind,
        workStatus: activeWorkStatus,
        nodeId: snappedNode?.id,
        x: snappedNode ? snappedNode.x : x,
        y: snappedNode ? snappedNode.y : y,
        angleDeg: -90,
        length: 34,
      };
      commitSheet({
        ...activeSheet,
        stays: [...activeSheet.stays, newStay],
      });
      setSelectedEntity({ type: 'stay', id: newStay.id });
      setInspectorTab('selected');
      flashNotice(`${stayKind === 'topang-tarik' ? 'Topang Tarik' : 'Topang Tekan'} ditambahkan`);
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
      showCenterline: true,
      color: '#E2E8F0',
    };
    commitSheet({
      ...activeSheet,
      roads: [...existingRoads, newRoad],
    });
    setPendingRoadPoints([]);
    setToolMode('select');
    setSelectedEntity({ type: 'road', id: newRoad.id });
    setInspectorTab('selected');
    flashNotice('Bentangan garis jalan ditambahkan');
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingRef.current || !activeSheet) return;
    const { x, y } = getSvgCoords(e);
    const drag = draggingRef.current;

    const shouldPushUndo = !drag.hasSnapshot;
    if (shouldPushUndo) {
      drag.hasSnapshot = true;
    }

    if (drag.type === 'callout') {
      const targetNode = activeSheet.nodes.find((n) => n.id === drag.id);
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

    const nx = Math.round(Math.max(20, Math.min(activeSheet.canvasWidth - 20, x - drag.offsetX)));
    const ny = Math.round(Math.max(20, Math.min(activeSheet.canvasHeight - 20, y - drag.offsetY)));

    if (drag.type === 'node') {
      const nextNodes = activeSheet.nodes.map((n) =>
        n.id === drag.id ? { ...n, x: nx, y: ny } : n
      );
      const nextLines = activeSheet.lines.map((l) => ({
        ...l,
        x1: l.fromNodeId === drag.id ? nx : l.x1,
        y1: l.fromNodeId === drag.id ? ny : l.y1,
        x2: l.toNodeId === drag.id ? nx : l.x2,
        y2: l.toNodeId === drag.id ? ny : l.y2,
      }));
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
    }
  };

  const handleSvgPointerUp = () => {
    draggingRef.current = null;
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
    const nextStays =
      updatedTarget && (patch.x !== undefined || patch.y !== undefined)
        ? activeSheet.stays.map((s) =>
            s.nodeId === id ? { ...s, x: updatedTarget.x, y: updatedTarget.y } : s
          )
        : activeSheet.stays;
    commitSheet({
      ...activeSheet,
      nodes: nextNodes,
      lines: nextLines,
      stays: nextStays,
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
    const existingRoads = activeSheet.roads || [];
    const newRoad: AsbuiltRoadPath = {
      id: `RD-${Date.now().toString().slice(-5)}`,
      name: `Jalan Jalur ${existingRoads.length + 1}`,
      points: activeSheet.nodes.map((n) => ({ x: n.x, y: n.y })),
      width: 24,
      showCenterline: true,
      color: '#E2E8F0',
    };
    commitSheet({
      ...activeSheet,
      roads: [...existingRoads, newRoad],
    });
    setSelectedEntity({ type: 'road', id: newRoad.id });
    flashNotice('Bentangan garis jalan otomatis dibuat mengikuti jalur tiang');
  };

  const applyCalloutStyleToAllNodes = (style: AsbuiltCalloutStyle) => {
    if (!activeSheet) return;
    const nextNodes = activeSheet.nodes.map((n, idx) => {
      const side = idx % 2 === 0 ? -1 : 1;
      return {
        ...n,
        calloutStyle: style,
        poleTotal: style === 'balon' && !n.poleTotal ? '12' : n.poleTotal,
        balloonColor: n.balloonColor || '#B91C1C',
        calloutDx: style === 'balon' ? n.calloutDx ?? 0 : n.calloutDx ?? 28,
        calloutDy: style === 'balon' ? (n.calloutDy === undefined || n.calloutDy === 0 ? side * 35 : n.calloutDy) : n.calloutDy ?? 0,
      };
    });
    commitSheet({
      ...activeSheet,
      defaultCalloutStyle: style,
      nodes: nextNodes,
    });
    flashNotice(
      style === 'balon'
        ? 'Seluruh label tiang diubah menjadi Balon Bulat'
        : 'Seluruh label tiang diubah menjadi Kotak Pil'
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

    const canvasW = activeSheet?.canvasWidth || 1000;
    const canvasH = activeSheet?.canvasHeight || 760;

    const converted = convertKmlPreviewToAsbuilt(kmlPreview, {
      canvasWidth: canvasW,
      canvasHeight: canvasH,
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
    });

    const todayStr = new Date().toISOString().split('T')[0];

    if (kmlImportTargetMode === 'new-sheet' || !activeSheet) {
      const id = `ABD-${Date.now()}`;
      const title = kmlNewSheetTitle.trim() || 'As-Built Drawing KML';
      const newSheet: AsbuiltDrawingSheet = {
        id,
        sheetTitle: title,
        spbjId: activeSheet?.spbjId || spbjList[0]?.id,
        spbjNumber: activeSheet?.spbjNumber || spbjList[0]?.spbjNumber,
        companyName: activeSheet?.companyName || 'PT. SAPTA MANUNGGAL KARYA',
        companyAddress: activeSheet?.companyAddress || 'Jl.Passo Indah Blok C1/15',
        companyCity: activeSheet?.companyCity || 'AMBON',
        showLogo: true,
        drawingTitle: title.toUpperCase(),
        locationName: (activeSheet?.locationName || title).toUpperCase(),
        drawnBy: (currentUser?.name || 'TEKNISI LAPANGAN').toUpperCase(),
        checkedBy: '',
        approvedBy: '',
        drawingDate: todayStr,
        northAngle: 0,
        northLabel: 'U',
        canvasWidth: canvasW,
        canvasHeight: canvasH,
        defaultCalloutStyle: kmlCalloutStyle,
        roads: converted.roads,
        nodes: converted.nodes,
        lines: converted.lines,
        stays: [],
        annotations: [],
        legendItems: DEFAULT_LEGEND_ITEMS.map((item) => ({ ...item })),
        updatedAt: todayStr,
        createdBy: currentUser?.name || 'User',
        notes: `Diimpor dari ${kmlPreview.fileName}`,
      };
      onUpsertDrawing(newSheet);
      setSelectedSheetId(id);
      setSelectedEntity(null);
      setKmlPreview(null);
      flashNotice(
        `Berhasil impor ${converted.nodes.length} tiang, ${converted.lines.length} bentangan (${converted.totalMeters} m), dan ${converted.roads.length} garis jalan`
      );
      return;
    }

    if (kmlImportTargetMode === 'replace') {
      commitSheet({
        ...activeSheet,
        defaultCalloutStyle: kmlCalloutStyle,
        roads: converted.roads,
        nodes: converted.nodes,
        lines: converted.lines,
        stays: [],
      });
    } else {
      commitSheet({
        ...activeSheet,
        defaultCalloutStyle: kmlCalloutStyle,
        roads: [...(activeSheet.roads || []), ...converted.roads],
        nodes: [...activeSheet.nodes, ...converted.nodes],
        lines: [...activeSheet.lines, ...converted.lines],
      });
    }
    setSelectedEntity(null);
    setKmlPreview(null);
    flashNotice(
      `Berhasil impor ${converted.nodes.length} tiang, ${converted.lines.length} bentangan, dan ${converted.roads.length} garis jalan`
    );
  };

  // Export High-Fidelity CAD Landscape PDF
  const handleDownloadPdf = async () => {
    if (!activeSheet) return;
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
      const scaleX = drawW / activeSheet.canvasWidth;
      const scaleY = drawH / activeSheet.canvasHeight;
      const uniformScale = Math.min(scaleX, scaleY);
      const offsetX = drawX0 + (drawW - activeSheet.canvasWidth * uniformScale) / 2;
      const offsetY = drawY0 + (drawH - activeSheet.canvasHeight * uniformScale) / 2;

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
      const northRad = ((activeSheet.northAngle || 0) * Math.PI) / 180;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(0, 0, 0);
      doc.text(activeSheet.northLabel || 'U', compX, compY - 5.5, { align: 'center' });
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

      // 1b. Road Corridors (Bentangan Garis Jalan)
      for (const road of activeSheet.roads || []) {
        if (!road.points || road.points.length < 2) continue;
        const rWidthMm = Math.max(2.2, mapLen(road.width || 24));
        const edgeRgb = hexToRgb('#94A3B8');
        const fillRgb = hexToRgb('#F1F5F9');

        // Outer road edge stroke
        doc.setDrawColor(edgeRgb[0], edgeRgb[1], edgeRgb[2]);
        doc.setLineWidth(rWidthMm + 0.55);
        doc.setLineCap('round');
        doc.setLineJoin('round');
        for (let i = 1; i < road.points.length; i++) {
          doc.line(
            mapX(road.points[i - 1].x),
            mapY(road.points[i - 1].y),
            mapX(road.points[i].x),
            mapY(road.points[i].y)
          );
        }

        // Inner road fill stroke
        doc.setDrawColor(fillRgb[0], fillRgb[1], fillRgb[2]);
        doc.setLineWidth(rWidthMm);
        for (let i = 1; i < road.points.length; i++) {
          doc.line(
            mapX(road.points[i - 1].x),
            mapY(road.points[i - 1].y),
            mapX(road.points[i].x),
            mapY(road.points[i].y)
          );
        }

        // Optional road centerline dash
        if (road.showCenterline !== false) {
          doc.setDrawColor(203, 213, 225);
          doc.setLineWidth(0.25);
          for (let i = 1; i < road.points.length; i++) {
            const x1 = mapX(road.points[i - 1].x);
            const y1 = mapY(road.points[i - 1].y);
            const x2 = mapX(road.points[i].x);
            const y2 = mapY(road.points[i].y);
            const dx = x2 - x1;
            const dy = y2 - y1;
            const dist = Math.hypot(dx, dy);
            if (dist > 0.2) {
              const ux = dx / dist;
              const uy = dy / dist;
              let pos = 0;
              while (pos < dist) {
                const seg = Math.min(2.2, dist - pos);
                doc.line(x1 + ux * pos, y1 + uy * pos, x1 + ux * (pos + seg), y1 + uy * (pos + seg));
                pos += 3.8;
              }
            }
          }
        }
        doc.setLineCap('butt');
      }

      // 2. Lines (Cables SUTM & SUTR)
      for (const line of activeSheet.lines) {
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

      // 3. Stays (Topang Tarik & Topang Tekan)
      for (const stay of activeSheet.stays) {
        const rgb = hexToRgb(WORK_STATUS_COLORS[stay.workStatus]);
        const sx = mapX(stay.x);
        const sy = mapY(stay.y);
        const rad = (stay.angleDeg * Math.PI) / 180;
        const len = mapLen(stay.length || 32);
        const ex = sx + Math.cos(rad) * len;
        const ey = sy + Math.sin(rad) * len;

        doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
        doc.setFillColor(rgb[0], rgb[1], rgb[2]);
        doc.setLineWidth(stay.kind === 'topang-tekan' ? 0.55 : 0.28);
        doc.line(sx, sy, ex, ey);

        // Arrowhead at end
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

      // 4. Nodes (Poles, Gardu, Grounding, Callouts / Balloons)
      for (const node of activeSheet.nodes) {
        const rgb = hexToRgb(WORK_STATUS_COLORS[node.workStatus]);
        const cx = mapX(node.x);
        const cy = mapY(node.y);
        const r = 1.9;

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

        // Pole/Gardu Symbol
        if (node.kind === 'tiang-tm') {
          doc.setFillColor(rgb[0], rgb[1], rgb[2]);
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.circle(cx, cy, r, 'FD');
        } else if (node.kind === 'tiang-tr') {
          drawHalfFilledCirclePdf(cx, cy, r, rgb);
        } else if (node.kind === 'gardu-cantol') {
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setFillColor(rgb[0], rgb[1], rgb[2]);
          doc.setLineWidth(0.28);
          doc.circle(cx, cy - 0.8, 1.5, 'FD');
          doc.triangle(cx, cy + 0.3, cx - 2.0, cy + 2.7, cx + 2.0, cy + 2.7, 'S');
        } else if (node.kind === 'gardu-portal') {
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setFillColor(255, 255, 255);
          doc.setLineWidth(0.28);
          doc.rect(cx - 2.2, cy - 2.2, 4.4, 4.4, 'FD');
          doc.circle(cx, cy, 1.1, 'S');
        }

        // Callout (Circular Balon OR Rectangular Pill)
        if (node.code || node.poleIndex || node.poleTotal || node.balloonBottomText) {
          const effectiveStyle = node.calloutStyle || activeSheet.defaultCalloutStyle || 'kotak';
          const boxCx = mapX(node.x + (node.calloutDx ?? (effectiveStyle === 'balon' ? 0 : 28)));
          const boxCy = mapY(node.y + (node.calloutDy ?? (effectiveStyle === 'balon' ? -35 : 0)));

          if (effectiveStyle === 'balon') {
            const br = 4.0;
            const bRgb = hexToRgb(node.balloonColor || '#B91C1C');
            // Subtle leader line
            doc.setDrawColor(bRgb[0], bRgb[1], bRgb[2]);
            doc.setLineWidth(0.2);
            doc.line(cx, cy, boxCx, boxCy);

            // Balloon Circle
            doc.setFillColor(255, 255, 255);
            doc.setDrawColor(bRgb[0], bRgb[1], bRgb[2]);
            doc.setLineWidth(0.32);
            doc.circle(boxCx, boxCy, br, 'FD');

            // Horizontal middle divider & Top vertical divider
            doc.setLineWidth(0.25);
            doc.line(boxCx - br, boxCy, boxCx + br, boxCy);
            doc.line(boxCx, boxCy - br, boxCx, boxCy);

            doc.setFont('helvetica', 'bold');
            doc.setFontSize(5.4);
            doc.setTextColor(15, 23, 42);
            const leftVal = (node.poleIndex || node.code || '').slice(0, 4);
            const rightVal = (node.poleTotal || '12').slice(0, 4);
            doc.text(leftVal, boxCx - br * 0.45, boxCy - 0.9, { align: 'center' });
            doc.setFont('helvetica', 'normal');
            doc.text(rightVal, boxCx + br * 0.45, boxCy - 0.9, { align: 'center' });

            if (node.balloonBottomText) {
              doc.setFontSize(4.4);
              doc.text(node.balloonBottomText.slice(0, 8), boxCx, boxCy + 2.4, { align: 'center' });
            }
          } else {
            const hasParts = Boolean(node.poleIndex || node.poleTotal);
            const pillW = hasParts ? 11.4 : 6.6;
            const pillH = 4.0;
            const rx = boxCx - pillW / 2;
            const ry = boxCy - pillH / 2;

            doc.setFillColor(255, 255, 255);
            doc.setDrawColor(0, 0, 0);
            doc.setLineWidth(0.22);
            doc.roundedRect(rx, ry, pillW, pillH, 1.3, 1.3, 'FD');

            doc.setFont('helvetica', 'normal');
            doc.setFontSize(5.2);
            doc.setTextColor(0, 0, 0);

            if (hasParts) {
              const c1 = rx + 5.2;
              const c2 = rx + 8.1;
              doc.line(c1, ry, c1, ry + pillH);
              doc.line(c2, ry, c2, ry + pillH);
              doc.text((node.code || '').slice(0, 6), rx + 2.6, boxCy + 0.7, { align: 'center' });
              doc.text((node.poleIndex || '').slice(0, 3), rx + 6.65, boxCy + 0.7, { align: 'center' });
              doc.text((node.poleTotal || '').slice(0, 3), rx + 9.75, boxCy + 0.7, { align: 'center' });
            } else {
              doc.text((node.code || '').slice(0, 8), boxCx, boxCy + 0.7, { align: 'center' });
            }
          }
        }
      }

      // 5. Text Annotations
      for (const ann of activeSheet.annotations) {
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

      // 6. Right Side Etiket / Title Block
      let ey = m;
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.32);

      // Company Header Box (34mm tall)
      const compBoxH = 34;
      doc.rect(etiketX, ey, etiketW, compBoxH, 'S');
      if (activeSheet.showLogo !== false) {
        const logoDataUrl = await loadImageDataUrl(companyLogoPng);
        if (logoDataUrl) {
          doc.addImage(logoDataUrl, 'PNG', etiketX + (etiketW - 22) / 2, ey + 2.5, 22, 16);
        }
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(0, 0, 0);
      doc.text(activeSheet.companyName || 'PT. SAPTA MANUNGGAL KARYA', etiketX + etiketW / 2, ey + 24.5, {
        align: 'center',
        maxWidth: etiketW - 4,
      });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.2);
      doc.text(activeSheet.companyAddress || '', etiketX + etiketW / 2, ey + 28.5, {
        align: 'center',
        maxWidth: etiketW - 4,
      });
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.text(activeSheet.companyCity || '', etiketX + etiketW / 2, ey + 32.2, {
        align: 'center',
      });
      ey += compBoxH;

      // Etiket Rows (JUDUL GAMBAR, LOKASI, DIGAMBAR OLEH, DIPERIKSA OLEH, DISETUJUI OLEH, TANGGAL)
      const fields: Array<{ label: string; value: string; h: number }> = [
        { label: 'JUDUL GAMBAR', value: activeSheet.drawingTitle || '', h: 16 },
        { label: 'LOKASI', value: activeSheet.locationName || '', h: 16 },
        { label: 'DIGAMBAR OLEH', value: activeSheet.drawnBy || '', h: 16 },
        { label: 'DIPERIKSA OLEH', value: activeSheet.checkedBy || '', h: 16 },
        { label: 'DISETUJUI OLEH', value: activeSheet.approvedBy || '', h: 16 },
        { label: 'TANGGAL', value: activeSheet.drawingDate || '', h: 12 },
      ];

      for (const f of fields) {
        doc.rect(etiketX, ey, etiketW, f.h, 'S');
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(5.5);
        doc.setTextColor(40, 40, 40);
        doc.text(f.label, etiketX + 1.5, ey + 3.2);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7);
        doc.setTextColor(0, 0, 0);
        if (f.value) {
          doc.text(f.value, etiketX + etiketW / 2, ey + f.h - 3.2, {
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

      const sortedLegend = [...activeSheet.legendItems].sort((a, b) => a.order - b.order);
      const legTop = ey + 7.5;
      const legAvailH = Math.max(20, remH - 9);
      const rowStep = Math.min(5.2, legAvailH / Math.max(1, sortedLegend.length));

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
          doc.setLineWidth(0.25);
          doc.circle(iconCx, ry - 1.2, 0.9, 'S');
          doc.triangle(iconCx, ry - 0.3, iconCx - 1.4, ry + 1.3, iconCx + 1.4, ry + 1.3, 'S');
        } else if (leg.symbolType === 'gardu-portal') {
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setLineWidth(0.25);
          doc.rect(iconCx - 1.4, ry - 1.5, 2.8, 2.4, 'S');
          doc.circle(iconCx - 2.1, ry - 0.3, 0.5, 'S');
          doc.circle(iconCx + 2.1, ry - 0.3, 0.5, 'S');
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
          doc.setLineWidth(0.5);
          doc.circle(iconCx - 2.1, ry - 0.3, 0.9, 'S');
          doc.line(iconCx - 1.2, ry - 0.3, iconCx + 2.4, ry - 0.3);
          doc.triangle(iconCx + 3.0, ry - 0.3, iconCx + 1.5, ry - 1.0, iconCx + 1.5, ry + 0.4, 'F');
        } else {
          doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
          doc.setLineWidth(0.25);
          doc.line(iconCx, ry - 1.5, iconCx, ry + 0.2);
          doc.line(iconCx - 1.5, ry + 0.2, iconCx + 1.5, ry + 0.2);
          doc.line(iconCx - 1.0, ry + 0.8, iconCx + 1.0, ry + 0.8);
        }

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(5.8);
        doc.setTextColor(0, 0, 0);
        doc.text(leg.label, etiketX + 10.5, ry + 0.4, { maxWidth: etiketW - 12 });
      });

      const cleanSlug = (activeSheet.sheetTitle || 'asbuilt_drawing')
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
              <option value="tiang-tm">Tiang TM</option>
              <option value="tiang-tr">Tiang TR</option>
              <option value="gardu-cantol">Gardu Cantol</option>
              <option value="gardu-portal">Gardu Portal</option>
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
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={kmlAutoRoad}
              onChange={(e) => setKmlAutoRoad(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              Buat bentangan garis jalan otomatis mengikuti rute KML
            </span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={kmlAutoSpan}
              onChange={(e) => setKmlAutoSpan(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              Hitung otomatis jarak bentangan antar tiang (m)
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
              Sambungkan kabel berurutan antar tiang bila jalur garis KML belum ada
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
            <circle cx="13" cy="4.5" r="2.8" fill="none" stroke={color} strokeWidth="1.1" />
            <polygon points="13,6.8 8.5,14 17.5,14" fill="none" stroke={color} strokeWidth="1.1" />
          </svg>
        );
      case 'gardu-portal':
        return (
          <svg width="26" height="16" viewBox="0 0 26 16" className="shrink-0">
            <line x1="6" y1="3" x2="6" y2="13" stroke={color} strokeWidth="1.1" />
            <line x1="20" y1="3" x2="20" y2="13" stroke={color} strokeWidth="1.1" />
            <rect x="8.5" y="4" width="9" height="8" fill="none" stroke={color} strokeWidth="1.1" />
            <circle cx="4.5" cy="8" r="1.5" fill="none" stroke={color} strokeWidth="1" />
            <circle cx="21.5" cy="8" r="1.5" fill="none" stroke={color} strokeWidth="1" />
          </svg>
        );
      case 'topang-tarik':
        return (
          <svg width="26" height="16" viewBox="0 0 26 16" className="shrink-0">
            <circle cx="5" cy="8" r="2.8" fill="none" stroke={color} strokeWidth="1.1" />
            <line x1="8" y1="8" x2="19" y2="8" stroke={color} strokeWidth="1.2" />
            <polygon points="24,8 18,4.8 18,11.2" fill={color} />
          </svg>
        );
      case 'topang-tekan':
        return (
          <svg width="26" height="16" viewBox="0 0 26 16" className="shrink-0">
            <circle cx="5" cy="8" r="2.8" fill="none" stroke={color} strokeWidth="1.1" />
            <line x1="8" y1="8" x2="19" y2="8" stroke={color} strokeWidth="2.4" />
            <polygon points="24,8 17.5,4.2 17.5,11.8" fill={color} />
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

  if (!activeSheet) {
    return (
      <div className="space-y-6">
        {kmlFileInput}
        {kmlImportError && (
          <div className="flex items-center justify-between gap-2 px-4 py-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300">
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
        <div className="app-interactive-card bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl app-accent-soft flex items-center justify-center">
            <Compass className="w-7 h-7" />
          </div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
            Belum Ada Gambar As-Built Drawing
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Buat lembar As-Built Drawing jaringan distribusi baru atau impor langsung dari file koordinat KML / KMZ lengkap dengan bentangan garis jalan dan balon tiang.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowNewSheetModal(true)}
              className="app-accent-btn px-5 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Buat Sheet As-Built Baru
            </button>
            <button
              type="button"
              onClick={() => kmlInputRef.current?.click()}
              disabled={isParsingKml}
              className="px-5 py-2.5 rounded-xl text-sm font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {isParsingKml ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              {isParsingKml ? 'Membaca File...' : 'Impor File KML / KMZ'}
            </button>
          </div>
        </div>

        {showNewSheetModal && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
            <form
              onSubmit={handleCreateNewSheet}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-base font-bold text-slate-900 dark:text-white">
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
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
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
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Hubungkan SPBJ (Opsional)
                  </label>
                  <select
                    value={newSheetSpbjId}
                    onChange={(e) => setNewSheetSpbjId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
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
                  className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="app-accent-btn px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Buat Sheet
                </button>
              </div>
            </form>
          </div>
        )}
        {kmlImportModal}
      </div>
    );
  }

  const sortedLegend = [...activeSheet.legendItems].sort((a, b) => a.order - b.order);

  const toolButtons: Array<{ id: ToolMode; label: string; icon: React.ReactNode }> = [
    { id: 'select', label: 'Pilih / Geser', icon: <MousePointer2 className="w-3.5 h-3.5" /> },
    { id: 'add-tiang-tm', label: '+ Tiang TM', icon: <CircleDot className="w-3.5 h-3.5" /> },
    { id: 'add-tiang-tr', label: '+ Tiang TR', icon: <CircleDot className="w-3.5 h-3.5" /> },
    { id: 'add-gardu-cantol', label: '+ Gardu Cantol', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: 'add-gardu-portal', label: '+ Gardu Portal', icon: <Building2 className="w-3.5 h-3.5" /> },
    { id: 'add-sutm', label: '+ Kabel SUTM', icon: <GitCommitHorizontal className="w-3.5 h-3.5" /> },
    { id: 'add-sutr', label: '+ Kabel SUTR', icon: <GitCommitHorizontal className="w-3.5 h-3.5" /> },
    { id: 'add-topang-tarik', label: '+ Topang Tarik', icon: <Move className="w-3.5 h-3.5" /> },
    { id: 'add-topang-tekan', label: '+ Topang Tekan', icon: <Move className="w-3.5 h-3.5" /> },
    { id: 'add-road', label: '+ Garis Jalan', icon: <Route className="w-3.5 h-3.5" /> },
    { id: 'add-annotation', label: '+ Teks Label', icon: <Type className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="space-y-4">
      {kmlFileInput}
      {kmlImportError && (
        <div className="flex items-center justify-between gap-2 px-4 py-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300">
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
      {/* Top Sheet Header & Action Bar */}
      <div className="app-interactive-card bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <select
              value={activeSheet.id}
              onChange={(e) => {
                setSelectedSheetId(e.target.value);
                setSelectedEntity(null);
                setPendingLineStart(null);
                setPendingRoadPoints([]);
              }}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm font-bold text-slate-900 dark:text-white max-w-xs sm:max-w-md truncate"
              aria-label="Pilih Sheet As-Built Drawing"
            >
              {drawings.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.sheetTitle} ({d.locationName || 'Tanpa Lokasi'})
                </option>
              ))}
            </select>

            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {activeSheet.nodes.length} Tiang · {activeSheet.lines.length} Kabel ·{' '}
              {(activeSheet.roads || []).length} Jalan · {activeSheet.stays.length} Topang ·{' '}
              {activeSheet.annotations.length} Label
              {activeSheet.spbjNumber ? ` · SPBJ ${activeSheet.spbjNumber}` : ''}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => kmlInputRef.current?.click()}
              disabled={isParsingKml}
              className="px-3 py-2 rounded-xl text-xs font-semibold border border-sky-200 dark:border-sky-800/70 bg-sky-50/70 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/50 flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              {isParsingKml ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              {isParsingKml ? 'Membaca KML/KMZ...' : 'Impor KML / KMZ'}
            </button>

            <button
              type="button"
              onClick={() => setShowNewSheetModal(true)}
              className="px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Sheet Baru
            </button>

            <button
              type="button"
              onClick={handleDuplicateSheet}
              className="px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" />
              Duplikat
            </button>

            {confirmDeleteSheetId === activeSheet.id ? (
              <div className="flex items-center gap-1 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-xl px-2 py-1">
                <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                  Hapus sheet?
                </span>
                <button
                  type="button"
                  onClick={() => handleDeleteCurrentSheet(activeSheet.id)}
                  className="p-1 text-rose-600 hover:bg-rose-100 rounded-lg cursor-pointer"
                  title="Konfirmasi Hapus Sheet"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteSheetId(null)}
                  className="p-1 text-slate-500 hover:bg-slate-200 rounded-lg cursor-pointer"
                  title="Batal"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteSheetId(activeSheet.id)}
                className="px-3 py-2 rounded-xl text-xs font-semibold border border-rose-200 dark:border-rose-800/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Hapus Sheet
              </button>
            )}

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isExportingPdf}
              className="app-accent-btn px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              {isExportingPdf ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              {isExportingPdf ? 'Membuat PDF...' : 'Download PDF'}
            </button>
          </div>
        </div>

        {/* Interactive CAD Tool Palette & Work Status Brush */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {toolButtons.map((tool) => {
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
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap border ${
                    active
                      ? 'app-accent-btn border-transparent'
                      : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  {tool.icon}
                  <span>{tool.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Callout Style Quick Toggle (Kotak / Balon) */}
            <div className="flex items-center gap-1 px-2 py-1 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-0.5">
                Label:
              </span>
              {(['kotak', 'balon'] as AsbuiltCalloutStyle[]).map((style) => {
                const isActive = (activeSheet.defaultCalloutStyle || 'kotak') === style;
                return (
                  <button
                    key={style}
                    type="button"
                    onClick={() => applyCalloutStyleToAllNodes(style)}
                    title={
                      style === 'balon'
                        ? 'Ubah seluruh tiang ke model Balon Bulat'
                        : 'Ubah seluruh tiang ke model Kotak Pil'
                    }
                    className={`px-2 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-all ${
                      isActive
                        ? 'bg-white dark:bg-slate-900 shadow-xs ring-1 ring-slate-300 dark:ring-slate-600 text-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    <Circle
                      className={`w-2.5 h-2.5 ${style === 'balon' ? 'text-red-700' : 'text-slate-500'}`}
                    />
                    <span className="capitalize">{style}</span>
                  </button>
                );
              })}
            </div>

            {/* Work Status Color Brush */}
            <div className="flex items-center gap-1 px-2 py-1 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-1">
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
                    className={`px-2 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-all ${
                      active
                        ? 'bg-white dark:bg-slate-900 shadow-xs ring-1 ring-slate-300 dark:ring-slate-600 text-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-xs border border-black/30 shrink-0"
                      style={{ backgroundColor: WORK_STATUS_COLORS[st] }}
                    />
                    <span className="capitalize">{st}</span>
                  </button>
                );
              })}
            </div>

            {/* Canvas Utilities: Grid, Zoom, Undo, Clear */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setShowGrid((g) => !g)}
                className={`p-1.5 rounded-lg border text-xs cursor-pointer ${
                  showGrid
                    ? 'app-accent-soft'
                    : 'border-slate-200 dark:border-slate-700 text-slate-500'
                }`}
                title="Tampilkan / Sembunyikan Grid Kanvas"
              >
                <Grid3X3 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoomPercent((z) => Math.max(70, z - 15))}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                title="Perkecil"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="text-[11px] font-mono font-bold tabular-nums px-1.5 text-slate-700 dark:text-slate-300">
                {zoomPercent}%
              </span>
              <button
                type="button"
                onClick={() => setZoomPercent((z) => Math.min(190, z + 15))}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                title="Perbesar"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoomPercent(100)}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                title="Reset Zoom"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-40 cursor-pointer"
                title="Undo Perubahan Terakhir"
              >
                <Undo2 className="w-4 h-4" />
              </button>

              {confirmClearCanvas ? (
                <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800">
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
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearCanvas(false)}
                    className="p-0.5 text-slate-500 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearCanvas(true)}
                  className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-800/60 text-rose-600 dark:text-rose-400 cursor-pointer"
                  title="Hapus Semua Item di Kanvas"
                >
                  <Eraser className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {(pendingLineStart || toolMode === 'add-road' || pendingRoadPoints.length > 0 || statusMessage) && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl app-accent-soft text-xs font-semibold">
            <span>
              {pendingLineStart
                ? `Titik awal kabel dipilih (${pendingLineStart.label || `${pendingLineStart.x},${pendingLineStart.y}`}) — klik titik/tiang tujuan untuk menyambung.`
                : toolMode === 'add-road' || pendingRoadPoints.length > 0
                  ? `Mode Gambar Garis Jalan (${pendingRoadPoints.length} titik). Klik jalur jalan pada kanvas lalu klik "Selesai Garis Jalan" atau double-klik.`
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
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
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
      </div>

      {/* Main Formal CAD Sheet Canvas (Matches Uploaded As-Built Drawing PDF Format) */}
      <div className="bg-slate-200/75 dark:bg-slate-950/90 rounded-2xl border border-slate-300 dark:border-slate-800 p-2 sm:p-4 overflow-auto">
        <div
          className="mx-auto bg-white text-black border-[3px] border-black shadow-xl select-none transition-transform origin-top-left"
          style={{
            width: `${Math.max(880, Math.round((1120 * zoomPercent) / 100))}px`,
            minHeight: `${Math.round((740 * zoomPercent) / 100)}px`,
          }}
        >
          <div className="grid grid-cols-12 h-full">
            {/* LEFT (~79%): Drawing Canvas + North Compass */}
            <div className="col-span-9 lg:col-span-10 relative border-r-[1.5px] border-black bg-white overflow-hidden">
              <svg
                ref={svgRef}
                viewBox={`0 0 ${activeSheet.canvasWidth} ${activeSheet.canvasHeight}`}
                onClick={handleSvgClick}
                onDoubleClick={() => {
                  if (toolMode === 'add-road' && pendingRoadPoints.length >= 2) {
                    handleFinishRoadPath();
                  }
                }}
                onPointerMove={handleSvgPointerMove}
                onPointerUp={handleSvgPointerUp}
                onPointerLeave={handleSvgPointerUp}
                className={`w-full h-full block touch-none ${
                  toolMode === 'select' ? 'cursor-default' : 'cursor-crosshair'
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
                        stroke="#E2E8F0"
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

                {/* 0. Road Corridors (Bentangan Garis Jalan) */}
                {(activeSheet.roads || []).map((road) => {
                  if (!road.points || road.points.length < 2) return null;
                  const ptsAttr = road.points.map((p) => `${p.x},${p.y}`).join(' ');
                  const rW = road.width || 24;
                  const isSel =
                    selectedEntity?.type === 'road' && selectedEntity.id === road.id;
                  const midIdx = Math.floor((road.points.length - 1) / 2);
                  const mp1 = road.points[midIdx];
                  const mp2 = road.points[midIdx + 1] || mp1;
                  const rMidX = (mp1.x + mp2.x) / 2;
                  const rMidY = (mp1.y + mp2.y) / 2;
                  return (
                    <g
                      key={road.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedEntity({ type: 'road', id: road.id });
                        setInspectorTab('selected');
                      }}
                      className="cursor-pointer"
                    >
                      <polyline
                        points={ptsAttr}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={rW + 10}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      {isSel && (
                        <polyline
                          points={ptsAttr}
                          fill="none"
                          stroke="#F97316"
                          strokeWidth={rW + 7}
                          strokeOpacity="0.45"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      )}
                      <polyline
                        points={ptsAttr}
                        fill="none"
                        stroke="#94A3B8"
                        strokeWidth={rW + 3}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <polyline
                        points={ptsAttr}
                        fill="none"
                        stroke={road.color || '#F1F5F9'}
                        strokeWidth={rW}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      {road.showCenterline !== false && (
                        <polyline
                          points={ptsAttr}
                          fill="none"
                          stroke="#CBD5E1"
                          strokeWidth="1.2"
                          strokeDasharray="9,7"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      )}
                      {road.name && (
                        <text
                          x={rMidX}
                          y={rMidY + 3}
                          textAnchor="middle"
                          fontSize="8.5"
                          fontWeight="600"
                          fill="#64748B"
                        >
                          {road.name}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Pending Road Path Preview */}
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
                        strokeWidth="2"
                        strokeDasharray="6,4"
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
                {activeSheet.lines.map((line) => {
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
                        e.stopPropagation();
                        setSelectedEntity({ type: 'line', id: line.id });
                        setInspectorTab('selected');
                      }}
                      className="cursor-pointer"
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

                {/* 2. Stays (Topang Tarik & Topang Tekan) */}
                {activeSheet.stays.map((stay) => {
                  const color = WORK_STATUS_COLORS[stay.workStatus];
                  const isSel =
                    selectedEntity?.type === 'stay' && selectedEntity.id === stay.id;
                  const rad = (stay.angleDeg * Math.PI) / 180;
                  const len = stay.length || 32;
                  const ex = stay.x + Math.cos(rad) * len;
                  const ey = stay.y + Math.sin(rad) * len;
                  const headLen = 8;
                  const a1 = rad + Math.PI * 0.82;
                  const a2 = rad - Math.PI * 0.82;
                  const p1x = ex + Math.cos(a1) * headLen;
                  const p1y = ey + Math.sin(a1) * headLen;
                  const p2x = ex + Math.cos(a2) * headLen;
                  const p2y = ey + Math.sin(a2) * headLen;
                  return (
                    <g
                      key={stay.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedEntity({ type: 'stay', id: stay.id });
                        setInspectorTab('selected');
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
                      className="cursor-pointer"
                    >
                      <line
                        x1={stay.x}
                        y1={stay.y}
                        x2={ex}
                        y2={ey}
                        stroke="transparent"
                        strokeWidth="12"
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
                      <line
                        x1={stay.x}
                        y1={stay.y}
                        x2={ex}
                        y2={ey}
                        stroke={color}
                        strokeWidth={stay.kind === 'topang-tekan' ? '3.4' : '1.6'}
                      />
                      <polygon points={`${ex},${ey} ${p1x},${p1y} ${p2x},${p2y}`} fill={color} />
                    </g>
                  );
                })}

                {/* 3. Nodes (Tiang TM, Tiang TR, Gardu Cantol, Gardu Portal, Grounding, Callout) */}
                {activeSheet.nodes.map((node) => {
                  const color = WORK_STATUS_COLORS[node.workStatus];
                  const isSel =
                    selectedEntity?.type === 'node' && selectedEntity.id === node.id;
                  const r = 7;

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

                  return (
                    <g
                      key={node.id}
                      onClick={(e) => {
                        e.stopPropagation();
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
                        if (toolMode === 'add-topang-tarik' || toolMode === 'add-topang-tekan') {
                          const stayKind: AsbuiltStayKind =
                            toolMode === 'add-topang-tarik' ? 'topang-tarik' : 'topang-tekan';
                          const newStay: AsbuiltStay = {
                            id: `S-${Date.now().toString().slice(-5)}`,
                            kind: stayKind,
                            workStatus: activeWorkStatus,
                            nodeId: node.id,
                            x: node.x,
                            y: node.y,
                            angleDeg: -90,
                            length: 34,
                          };
                          commitSheet({
                            ...activeSheet,
                            stays: [...activeSheet.stays, newStay],
                          });
                          setSelectedEntity({ type: 'stay', id: newStay.id });
                          setInspectorTab('selected');
                          flashNotice('Topang terpasang pada tiang');
                          return;
                        }
                        setSelectedEntity({ type: 'node', id: node.id });
                        setInspectorTab('selected');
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
                      className="cursor-pointer"
                    >
                      {/* Selection halo */}
                      {isSel && (
                        <circle
                          cx={node.x}
                          cy={node.y}
                          r={r + 6}
                          fill="none"
                          stroke="#F97316"
                          strokeWidth="2.5"
                          strokeDasharray="3,2"
                        />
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
                          <circle
                            cx={node.x}
                            cy={node.y - 2}
                            r={r - 1}
                            fill={color}
                            stroke={color}
                            strokeWidth="1.5"
                          />
                          <polygon
                            points={`${node.x},${node.y + 3} ${node.x - 8},${node.y + 12} ${
                              node.x + 8
                            },${node.y + 12}`}
                            fill="#FFFFFF"
                            stroke={color}
                            strokeWidth="1.5"
                          />
                        </g>
                      )}

                      {node.kind === 'gardu-portal' && (
                        <g>
                          <rect
                            x={node.x - 8}
                            y={node.y - 8}
                            width="16"
                            height="16"
                            fill="#FFFFFF"
                            stroke={color}
                            strokeWidth="1.6"
                          />
                          <circle
                            cx={node.x}
                            cy={node.y}
                            r="4"
                            fill={color}
                            stroke={color}
                            strokeWidth="1"
                          />
                        </g>
                      )}

                      {/* PLN Callout Box / Circular Balon Tiang (Draggable) */}
                      {(node.code || node.poleIndex || node.poleTotal) && (
                        <>
                          {calloutDist > 18 && (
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
                              transform={`translate(${boxCx}, ${boxCy})`}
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
                              transform={`translate(${boxCx - pillW / 2}, ${boxCy - pillH / 2})`}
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
                        e.stopPropagation();
                        setSelectedEntity({ type: 'annotation', id: ann.id });
                        setInspectorTab('selected');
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
                      className="cursor-move"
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
              ].map((field) => (
                <div
                  key={field.label}
                  onClick={() => setInspectorTab('etiket')}
                  className="border-b-[1.5px] border-black px-2 py-1.5 min-h-[44px] flex flex-col justify-between cursor-pointer hover:bg-slate-50 transition-colors"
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
      </div>

      {/* FULL CRUD DATA & PROPERTY EDITOR PANEL */}
      <div className="app-interactive-card bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        {/* Inspector Tabs */}
        <div className="flex flex-wrap items-center gap-1 p-2 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800">
          {(
            [
              { id: 'selected', label: 'Item Terpilih', icon: <MousePointer2 className="w-3.5 h-3.5" /> },
              { id: 'nodes', label: `Tiang & Gardu (${activeSheet.nodes.length})`, icon: <CircleDot className="w-3.5 h-3.5" /> },
              { id: 'lines', label: `Kabel SUTM/SUTR (${activeSheet.lines.length})`, icon: <GitCommitHorizontal className="w-3.5 h-3.5" /> },
              { id: 'roads', label: `Garis Jalan (${(activeSheet.roads || []).length})`, icon: <Route className="w-3.5 h-3.5" /> },
              { id: 'stays-text', label: `Topang & Teks (${activeSheet.stays.length + activeSheet.annotations.length})`, icon: <Type className="w-3.5 h-3.5" /> },
              { id: 'etiket', label: 'Etiket & Kop Gambar', icon: <FileText className="w-3.5 h-3.5" /> },
              { id: 'legend', label: `Keterangan Gambar (${activeSheet.legendItems.length})`, icon: <ListChecks className="w-3.5 h-3.5" /> },
            ] as Array<{ id: InspectorTab; label: string; icon: React.ReactNode }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setInspectorTab(tab.id)}
              className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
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

        <div className="p-4 sm:p-5">
          {/* TAB 1: Selected Element Inspector */}
          {inspectorTab === 'selected' && (
            <div>
              {!selectedEntity && (
                <div className="text-center py-6 space-y-2">
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Klik tiang, kabel, topang, teks label, etiket, atau legenda di lembar gambar di atas untuk mengedit.
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Anda juga dapat menyeret tiang/label langsung di kanvas atau menambah/edit/hapus seluruh item melalui tab tabel di samping.
                  </p>
                </div>
              )}

              {selectedNode && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                        Edit {NODE_KIND_LABELS[selectedNode.kind]} ({selectedNode.code || selectedNode.id})
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Ubah kode tiang, nomor urut, jumlah tiang, status warna, grounding, atau hapus tiang.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteNode(selectedNode.id)}
                      className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Hapus Tiang/Gardu
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Jenis Simbol
                      </label>
                      <select
                        value={selectedNode.kind}
                        onChange={(e) =>
                          updateNode(selectedNode.id, { kind: e.target.value as AsbuiltNodeKind })
                        }
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                      >
                        <option value="tiang-tm">Tiang TM</option>
                        <option value="tiang-tr">Tiang TR</option>
                        <option value="gardu-cantol">Gardu Cantol</option>
                        <option value="gardu-portal">Gardu Portal</option>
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
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                      >
                        <option value="baru">Baru (Biru)</option>
                        <option value="rehab">Rehab (Kuning)</option>
                        <option value="bongkar">Bongkar (Merah)</option>
                        <option value="existing">Existing (Hitam)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Kode Tiang (TR3/TM1)
                      </label>
                      <input
                        type="text"
                        value={selectedNode.code}
                        onChange={(e) => updateNode(selectedNode.id, { code: e.target.value })}
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                      />
                    </div>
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
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono tabular-nums"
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
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono tabular-nums"
                      />
                    </div>
                    <div>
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
                          className={`flex-1 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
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
                            className="px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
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
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono tabular-nums"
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
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Geser Kotak Label X
                      </label>
                      <input
                        type="number"
                        value={selectedNode.calloutDx ?? 28}
                        onChange={(e) =>
                          updateNode(selectedNode.id, { calloutDx: Number(e.target.value) || 0 })
                        }
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono tabular-nums"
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
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono tabular-nums"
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
                        onChange={(e) =>
                          updateNode(selectedNode.id, {
                            calloutStyle: e.target.value as AsbuiltCalloutStyle,
                          })
                        }
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                      >
                        <option value="kotak">Kotak Pil</option>
                        <option value="balon">Balon Bulat</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Warna &amp; Isi Bawah Balon
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={selectedNode.balloonColor || '#B91C1C'}
                          onChange={(e) =>
                            updateNode(selectedNode.id, { balloonColor: e.target.value })
                          }
                          title="Warna Garis Balon"
                          className="h-9 w-10 rounded-lg border border-slate-200 cursor-pointer shrink-0"
                        />
                        <input
                          type="text"
                          value={selectedNode.balloonBottomText || ''}
                          onChange={(e) =>
                            updateNode(selectedNode.id, { balloonBottomText: e.target.value })
                          }
                          placeholder="Ket. Bawah"
                          className="w-full px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {selectedLine && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                        Edit Jalur Kabel ({selectedLine.kind.toUpperCase()})
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Ubah jenis kabel SUTM/SUTR, status warna pekerjaan, panjang bentangan, atau hapus jalur.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteLine(selectedLine.id)}
                      className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Hapus Kabel
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Jenis Kabel
                      </label>
                      <select
                        value={selectedLine.kind}
                        onChange={(e) =>
                          updateLine(selectedLine.id, { kind: e.target.value as AsbuiltLineKind })
                        }
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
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
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                      >
                        <option value="baru">Baru (Biru)</option>
                        <option value="rehab">Rehab (Kuning)</option>
                        <option value="bongkar">Bongkar (Merah)</option>
                        <option value="existing">Existing (Hitam)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Label Konduktor (Opsional)
                      </label>
                      <input
                        type="text"
                        value={selectedLine.label || ''}
                        onChange={(e) => updateLine(selectedLine.id, { label: e.target.value })}
                        placeholder="A3CS 70mm² / LVTC"
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                      />
                    </div>
                    <div>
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
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              )}

              {selectedRoad && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                        Edit Bentangan Garis Jalan ({selectedRoad.name || selectedRoad.id})
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Atur nama ruas jalan, lebar bentangan koridor, warna aspal, atau garis tengah.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteRoad(selectedRoad.id)}
                      className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Hapus Jalan
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Nama Ruas Jalan
                      </label>
                      <input
                        type="text"
                        value={selectedRoad.name || ''}
                        onChange={(e) => updateRoad(selectedRoad.id, { name: e.target.value })}
                        placeholder="Jl. Akses Utama"
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Lebar Bentangan (px)
                      </label>
                      <input
                        type="number"
                        min={8}
                        max={80}
                        value={selectedRoad.width || 24}
                        onChange={(e) =>
                          updateRoad(selectedRoad.id, {
                            width: Math.max(8, Math.min(80, Number(e.target.value) || 24)),
                          })
                        }
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Warna Badan Jalan
                      </label>
                      <input
                        type="color"
                        value={selectedRoad.color || '#F1F5F9'}
                        onChange={(e) => updateRoad(selectedRoad.id, { color: e.target.value })}
                        className="h-9 w-full rounded-xl border border-slate-200 cursor-pointer"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Garis Putus Tengah
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          updateRoad(selectedRoad.id, {
                            showCenterline: !(selectedRoad.showCenterline !== false),
                          })
                        }
                        className={`w-full py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                          selectedRoad.showCenterline !== false
                            ? 'app-accent-soft'
                            : 'border-slate-200 dark:border-slate-700 text-slate-500'
                        }`}
                      >
                        {selectedRoad.showCenterline !== false ? 'Tampil' : 'Sembunyikan'}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {selectedStay && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                        Edit {selectedStay.kind === 'topang-tarik' ? 'Topang Tarik' : 'Topang Tekan'}
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteStay(selectedStay.id)}
                      className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Hapus Topang
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Jenis Topang
                      </label>
                      <select
                        value={selectedStay.kind}
                        onChange={(e) =>
                          updateStay(selectedStay.id, { kind: e.target.value as AsbuiltStayKind })
                        }
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                      >
                        <option value="topang-tarik">Topang Tarik</option>
                        <option value="topang-tekan">Topang Tekan</option>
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
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                      >
                        <option value="baru">Baru (Biru)</option>
                        <option value="rehab">Rehab (Kuning)</option>
                        <option value="bongkar">Bongkar (Merah)</option>
                        <option value="existing">Existing (Hitam)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Sudut Arah (Derajat)
                      </label>
                      <input
                        type="number"
                        value={selectedStay.angleDeg}
                        onChange={(e) =>
                          updateStay(selectedStay.id, { angleDeg: Number(e.target.value) || 0 })
                        }
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono tabular-nums"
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
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              )}

              {selectedAnn && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                        Edit Teks Keterangan Gambar
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteAnnotation(selectedAnn.id)}
                      className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Hapus Teks
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Isi Teks (Tekan Enter untuk baris baru)
                      </label>
                      <textarea
                        rows={2}
                        value={selectedAnn.text}
                        onChange={(e) => updateAnnotation(selectedAnn.id, { text: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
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
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Warna &amp; Tebal
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={selectedAnn.color || '#0F172A'}
                          onChange={(e) =>
                            updateAnnotation(selectedAnn.id, { color: e.target.value })
                          }
                          className="h-9 w-12 rounded-lg border border-slate-200 cursor-pointer"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateAnnotation(selectedAnn.id, { bold: !(selectedAnn.bold !== false) })
                          }
                          className={`px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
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

          {/* TAB 2: Full Nodes Table (Add / Edit / Delete all poles & gardu) */}
          {inspectorTab === 'nodes' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Daftar Seluruh Tiang &amp; Gardu ({activeSheet.nodes.length} item)
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => applyCalloutStyleToAllNodes('balon')}
                    className="px-3 py-1.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 text-red-700 dark:text-red-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Circle className="w-3.5 h-3.5" />
                    Semua Jadi Balon
                  </button>
                  <button
                    type="button"
                    onClick={() => applyCalloutStyleToAllNodes('kotak')}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    Semua Jadi Kotak
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextNum = activeSheet.nodes.length + 1;
                      const defaultCallout = activeSheet.defaultCalloutStyle || 'kotak';
                      const newNode: AsbuiltNode = {
                        id: `N-${Date.now().toString().slice(-5)}`,
                        kind: 'tiang-tr',
                        workStatus: activeWorkStatus,
                        x: 480,
                        y: 360,
                        code: 'TR1',
                        poleIndex: String(nextNum),
                        poleTotal: defaultCallout === 'balon' ? '12' : String(nextNum),
                        hasGrounding: false,
                        groundingDir: 'bottom',
                        calloutDx: defaultCallout === 'balon' ? 0 : 28,
                        calloutDy: defaultCallout === 'balon' ? -34 : 0,
                        calloutStyle: defaultCallout,
                        balloonColor: '#B91C1C',
                      };
                      commitSheet({ ...activeSheet, nodes: [...activeSheet.nodes, newNode] });
                      setSelectedEntity({ type: 'node', id: newNode.id });
                    }}
                    className="app-accent-btn px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Tiang / Gardu
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                <table className="w-full text-xs text-left">
                  <thead className="app-table-head text-[11px]">
                    <tr>
                      <th className="px-3 py-2.5">Kode</th>
                      <th className="px-3 py-2.5">No</th>
                      <th className="px-3 py-2.5">Total</th>
                      <th className="px-3 py-2.5">Jenis Simbol</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5">X / Y</th>
                      <th className="px-3 py-2.5">Grounding</th>
                      <th className="px-3 py-2.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {activeSheet.nodes.map((node) => (
                      <tr key={node.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="px-2 py-1.5">
                          <input
                            type="text"
                            value={node.code}
                            onChange={(e) => updateNode(node.id, { code: e.target.value })}
                            className="w-20 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="text"
                            value={node.poleIndex || ''}
                            onChange={(e) => updateNode(node.id, { poleIndex: e.target.value })}
                            className="w-12 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="text"
                            value={node.poleTotal || ''}
                            onChange={(e) => updateNode(node.id, { poleTotal: e.target.value })}
                            className="w-12 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <select
                            value={node.kind}
                            onChange={(e) =>
                              updateNode(node.id, { kind: e.target.value as AsbuiltNodeKind })
                            }
                            className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                          >
                            <option value="tiang-tm">Tiang TM</option>
                            <option value="tiang-tr">Tiang TR</option>
                            <option value="gardu-cantol">Gardu Cantol</option>
                            <option value="gardu-portal">Gardu Portal</option>
                          </select>
                        </td>
                        <td className="px-2 py-1.5">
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
                        <td className="px-2 py-1.5 font-mono tabular-nums">
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              value={node.x}
                              onChange={(e) =>
                                updateNode(node.id, { x: Number(e.target.value) || 0 })
                              }
                              className="w-14 px-1.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                            />
                            <input
                              type="number"
                              value={node.y}
                              onChange={(e) =>
                                updateNode(node.id, { y: Number(e.target.value) || 0 })
                              }
                              className="w-14 px-1.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                            />
                          </div>
                        </td>
                        <td className="px-2 py-1.5">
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
                        </td>
                        <td className="px-2 py-1.5 text-right">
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
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: Full Lines Table */}
          {inspectorTab === 'lines' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Daftar Seluruh Jalur Kabel SUTM / SUTR ({activeSheet.lines.length} segmen)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const n1 = activeSheet.nodes[0];
                    const n2 = activeSheet.nodes[1];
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
                    };
                    commitSheet({ ...activeSheet, lines: [...activeSheet.lines, newLine] });
                  }}
                  className="app-accent-btn px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Kabel
                </button>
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

          {/* TAB 3b: Bentangan Garis Jalan */}
          {inspectorTab === 'roads' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Daftar Bentangan Garis Jalan ({(activeSheet.roads || []).length} ruas)
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleGenerateRoadFromNodes}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-slate-50"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    Buat Jalan dari Jalur Tiang
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setToolMode('add-road');
                      setPendingRoadPoints([]);
                      flashNotice('Klik titik jalur jalan di kanvas di atas, lalu tekan Selesai Garis Jalan.');
                    }}
                    className="app-accent-btn px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Gambar Garis Jalan di Kanvas
                  </button>
                </div>
              </div>

              {(activeSheet.roads || []).length === 0 ? (
                <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400">
                  Belum ada bentangan garis jalan. Klik <strong>+ Garis Jalan</strong> di toolbar, gunakan tombol <strong>Buat Jalan dari Jalur Tiang</strong>, atau impor file <strong>KML / KMZ</strong>.
                </div>
              ) : (
                <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                  <table className="w-full text-xs text-left">
                    <thead className="app-table-head text-[11px]">
                      <tr>
                        <th className="px-3 py-2.5">Nama Ruas Jalan</th>
                        <th className="px-3 py-2.5">Titik Belok</th>
                        <th className="px-3 py-2.5">Lebar (px)</th>
                        <th className="px-3 py-2.5">Warna</th>
                        <th className="px-3 py-2.5">Garis Tengah</th>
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
                              className="w-44 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
                            />
                          </td>
                          <td className="px-3 py-1.5 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {road.points.length} titik
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="number"
                              min={8}
                              max={80}
                              value={road.width || 24}
                              onChange={(e) =>
                                updateRoad(road.id, {
                                  width: Math.max(8, Math.min(80, Number(e.target.value) || 24)),
                                })
                              }
                              className="w-16 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums"
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="color"
                              value={road.color || '#F1F5F9'}
                              onChange={(e) => updateRoad(road.id, { color: e.target.value })}
                              className="h-7 w-10 rounded border border-slate-200 cursor-pointer"
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                updateRoad(road.id, {
                                  showCenterline: !(road.showCenterline !== false),
                                })
                              }
                              className={`px-2 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                                road.showCenterline !== false
                                  ? 'app-accent-soft'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-400'
                              }`}
                            >
                              {road.showCenterline !== false ? 'Ya' : 'Tidak'}
                            </button>
                          </td>
                          <td className="px-2 py-1.5 text-right">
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

          {/* TAB 4: Stays & Text Annotations */}
          {inspectorTab === 'stays-text' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Topang List */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Topang Tarik &amp; Topang Tekan ({activeSheet.stays.length})
                  </h4>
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
                    className="app-accent-btn px-2.5 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Topang
                  </button>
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
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Teks Keterangan Gambar ({activeSheet.annotations.length})
                  </h4>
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
                    className="app-accent-btn px-2.5 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Teks
                  </button>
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

          {/* TAB 5: Etiket & Kop Perusahaan */}
          {inspectorTab === 'etiket' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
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
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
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
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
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
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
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
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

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
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                />
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() =>
                    commitSheet({ ...activeSheet, showLogo: !(activeSheet.showLogo !== false) })
                  }
                  className={`w-full px-3 py-2 rounded-xl border font-semibold cursor-pointer ${
                    activeSheet.showLogo !== false
                      ? 'app-accent-soft'
                      : 'border-slate-200 dark:border-slate-700 text-slate-500'
                  }`}
                >
                  {activeSheet.showLogo !== false
                    ? 'Logo Perusahaan: Tampil'
                    : 'Logo Perusahaan: Tersembunyi'}
                </button>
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
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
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
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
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
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                />
              </div>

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
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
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
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                />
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
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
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
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono tabular-nums"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: Legend / Keterangan Gambar (Add / Edit / Delete all legend items) */}
          {inspectorTab === 'legend' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Daftar Item Keterangan Gambar / Legenda ({sortedLegend.length})
                </span>
                <button
                  type="button"
                  onClick={addLegendItem}
                  className="app-accent-btn px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Keterangan Gambar
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {sortedLegend.map((leg) => (
                  <div
                    key={leg.id}
                    className="flex flex-wrap sm:flex-nowrap items-center gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs"
                  >
                    <div className="p-1 bg-white rounded-md border border-slate-200">
                      {renderLegendSymbolSvg(leg)}
                    </div>
                    <select
                      value={leg.symbolType}
                      onChange={(e) =>
                        updateLegendItem(leg.id, {
                          symbolType: e.target.value as AsbuiltLegendSymbol,
                        })
                      }
                      className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] max-w-[140px]"
                    >
                      {Object.entries(LEGEND_SYMBOL_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={leg.label}
                      onChange={(e) => updateLegendItem(leg.id, { label: e.target.value })}
                      className="flex-1 min-w-[110px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
                    />
                    <input
                      type="color"
                      value={leg.color || '#000000'}
                      onChange={(e) => updateLegendItem(leg.id, { color: e.target.value })}
                      className="h-8 w-9 rounded-md border border-slate-200 cursor-pointer shrink-0"
                    />
                    <button
                      type="button"
                      onClick={() => deleteLegendItem(leg.id)}
                      className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer shrink-0"
                      title="Hapus Item Legenda"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal Tambah Sheet Baru */}
      {showNewSheetModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateNewSheet}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-base font-bold text-slate-900 dark:text-white">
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
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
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
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Hubungkan SPBJ (Opsional)
                </label>
                <select
                  value={newSheetSpbjId}
                  onChange={(e) => setNewSheetSpbjId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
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
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="app-accent-btn px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Buat Sheet
              </button>
            </div>
          </form>
        </div>
      )}
      {kmlImportModal}
    </div>
  );
};
