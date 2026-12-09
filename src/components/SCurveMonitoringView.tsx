import React, { useEffect, useMemo, useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  TrendingUp,
  Plus,
  Search,
  Download,
  Pencil,
  Trash2,
  X,
  Check,
  Calendar,
  FileSpreadsheet,
  SlidersHorizontal,
  Sparkles,
  Scale,
  ClipboardCheck,
  MessageSquareText,
  ChevronLeft,
  ChevronRight,
  BarChart3,
  AlertTriangle,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import {
  BoqItem,
  SCurveProject,
  SCurveWeeklyNote,
  SCurveWorkItem,
  SpbjContract,
  UserAccount,
} from '../types';
import { exportPdfCrossPlatform } from '../utils/pdfDownload';

interface SCurveMonitoringViewProps {
  projects: SCurveProject[];
  spbjList: SpbjContract[];
  boqItems: BoqItem[];
  initialSpbjId?: string;
  currentUser?: UserAccount | null;
  onUpsertProject: (project: SCurveProject) => void;
  onDeleteProject: (id: string) => void;
}

const WORK_CATEGORIES = [
  'Persiapan & Sipil',
  'Pekerjaan JTM',
  'Pekerjaan JTR',
  'Pekerjaan Gardu',
  'Penarikan Kabel & Aksesoris',
  'Pengujian & K3',
  'Lainnya',
];

const UNIT_OPTIONS = ['ls', 'btg', 'set', 'unit', 'kms', 'mtr', 'bh', 'ttk', 'lot'];

const formatRupiah = (val: number) => {
  const abs = Math.abs(Math.round(val || 0));
  return `${val < 0 ? '-' : ''}Rp${abs.toLocaleString('id-ID')}`;
};

const parseCurrencyNumber = (raw?: string): number => {
  if (!raw) return 0;
  const digits = raw.replace(/[^0-9]/g, '');
  return digits ? Number(digits) : 0;
};

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

const formatWeekDateRange = (startDateStr: string, weekNumber: number): string => {
  if (!startDateStr) return `Minggu ${weekNumber}`;
  const base = new Date(`${startDateStr}T00:00:00`);
  if (Number.isNaN(base.getTime())) return `Minggu ${weekNumber}`;
  const wStart = new Date(base);
  wStart.setDate(base.getDate() + (weekNumber - 1) * 7);
  const wEnd = new Date(wStart);
  wEnd.setDate(wStart.getDate() + 6);
  const fmt = (d: Date) =>
    d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
  return `${fmt(wStart)} - ${fmt(wEnd)}`;
};

// Distribute a total weight smoothly using bell-curve weights across [startIdx..endIdx] (0-based)
const distributeBellWeights = (
  totalWeight: number,
  totalWeeks: number,
  startIdx: number,
  endIdx: number
): number[] => {
  const safeStart = Math.max(0, Math.min(totalWeeks - 1, startIdx));
  const safeEnd = Math.max(safeStart, Math.min(totalWeeks - 1, endIdx));
  const span = safeEnd - safeStart + 1;
  const arr = Array.from({ length: totalWeeks }, () => 0);
  if (totalWeight <= 0) return arr;

  const rawWeights: number[] = [];
  for (let i = 0; i < span; i++) {
    const t = span === 1 ? 0.5 : i / (span - 1);
    // Raised cosine bell curve so mid-span carries highest productivity
    const bell = 0.35 + 0.65 * Math.sin(Math.PI * t);
    rawWeights.push(bell);
  }
  const sumBell = rawWeights.reduce((a, b) => a + b, 0) || 1;
  let running = 0;
  for (let i = 0; i < span; i++) {
    const idx = safeStart + i;
    if (i === span - 1) {
      arr[idx] = Math.max(0, round2(totalWeight - running));
    } else {
      const part = round2((totalWeight * rawWeights[i]) / sumBell);
      arr[idx] = part;
      running = round2(running + part);
    }
  }
  return arr;
};

// Auto-stagger multiple work items across totalWeeks into a classic S-Curve
const autoDistributeItemsPlan = (
  items: SCurveWorkItem[],
  totalWeeks: number
): SCurveWorkItem[] => {
  const count = items.length;
  if (count === 0) return items;
  return items.map((item, idx) => {
    const startRatio = idx / Math.max(1, count);
    const endRatio = Math.min(1, (idx + 1.8) / Math.max(1.8, count));
    const startIdx = Math.min(
      totalWeeks - 1,
      Math.max(0, Math.floor(startRatio * Math.max(1, totalWeeks - 2)))
    );
    const endIdx = Math.min(
      totalWeeks - 1,
      Math.max(startIdx, Math.ceil(endRatio * (totalWeeks - 1)))
    );
    return {
      ...item,
      plannedWeekly: distributeBellWeights(item.weightPercent, totalWeeks, startIdx, endIdx),
      actualWeekly: Array.from({ length: totalWeeks }, (_, w) =>
        round2((item.actualWeekly || [])[w] || 0)
      ),
    };
  });
};

export const SCurveMonitoringView: React.FC<SCurveMonitoringViewProps> = ({
  projects,
  spbjList,
  boqItems,
  initialSpbjId,
  currentUser,
  onUpsertProject,
  onDeleteProject,
}) => {
  const [selectedId, setSelectedId] = useState<string>(() => {
    if (initialSpbjId) {
      const matched = projects.find((p) => p.spbjId === initialSpbjId);
      if (matched) return matched.id;
    }
    return projects[0]?.id || '';
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [spbjFilter, setSpbjFilter] = useState<string>('all');
  const [cellEditMode, setCellEditMode] = useState<'both' | 'planned' | 'actual'>('both');
  const [showWeeklyBars, setShowWeeklyBars] = useState<boolean>(true);
  const [inspectedWeek, setInspectedWeek] = useState<number | null>(null);
  const [confirmDeleteProjectId, setConfirmDeleteProjectId] = useState<string | null>(null);
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);

  // Project create/edit modal state
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formSpbjId, setFormSpbjId] = useState('');
  const [formSpbjNumber, setFormSpbjNumber] = useState('');
  const [formUp3Name, setFormUp3Name] = useState('UP3 TUAL');
  const [formLocation, setFormLocation] = useState('');
  const [formContractValue, setFormContractValue] = useState<number>(0);
  const [formStartDate, setFormStartDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [formTotalWeeks, setFormTotalWeeks] = useState<number>(12);
  const [formCurrentWeek, setFormCurrentWeek] = useState<number>(1);
  const [formNotes, setFormNotes] = useState('');
  const [autoPullBoqOnCreate, setAutoPullBoqOnCreate] = useState<boolean>(true);

  // Work Item modal state
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemFormName, setItemFormName] = useState('');
  const [itemFormCategory, setItemFormCategory] = useState('Pekerjaan JTM');
  const [itemFormUnit, setItemFormUnit] = useState('ls');
  const [itemFormVolume, setItemFormVolume] = useState<number>(1);
  const [itemFormWeight, setItemFormWeight] = useState<number>(10);
  const [itemFormStartWeek, setItemFormStartWeek] = useState<number>(1);
  const [itemFormEndWeek, setItemFormEndWeek] = useState<number>(4);

  // Weekly input modal state
  const [weeklyModalOpen, setWeeklyModalOpen] = useState(false);
  const [weeklyModalWeek, setWeeklyModalWeek] = useState<number>(1);
  const [weeklyActualDraft, setWeeklyActualDraft] = useState<Record<string, number>>({});
  const [weeklyPlannedDraft, setWeeklyPlannedDraft] = useState<Record<string, number>>({});
  const [weeklyNoteDraft, setWeeklyNoteDraft] = useState('');

  // Inline note draft for inspected week
  const [quickNoteText, setQuickNoteText] = useState('');

  const showToast = (msg: string) => {
    setFeedbackToast(msg);
    setTimeout(() => setFeedbackToast((prev) => (prev === msg ? null : prev)), 3200);
  };

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      if (spbjFilter !== 'all' && p.spbjId !== spbjFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const hay = `${p.title} ${p.spbjNumber || ''} ${p.locationName || ''} ${p.up3Name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [projects, spbjFilter, searchTerm]);

  useEffect(() => {
    if (initialSpbjId) {
      const matched = projects.find((p) => p.spbjId === initialSpbjId);
      if (matched) {
        setSelectedId(matched.id);
        setInspectedWeek(null);
      }
    }
  }, [initialSpbjId, projects]);

  useEffect(() => {
    if (filteredProjects.length > 0 && !filteredProjects.some((p) => p.id === selectedId)) {
      setSelectedId(filteredProjects[0].id);
    }
  }, [filteredProjects, selectedId]);

  const activeProject = useMemo(
    () =>
      projects.find((p) => p.id === selectedId) ||
      filteredProjects[0] ||
      projects[0] ||
      null,
    [projects, filteredProjects, selectedId]
  );

  const activeWeekFocus = useMemo(() => {
    if (!activeProject) return 1;
    const raw = inspectedWeek ?? activeProject.currentWeek;
    return Math.max(1, Math.min(activeProject.totalWeeks, raw));
  }, [activeProject, inspectedWeek]);

  useEffect(() => {
    if (!activeProject) {
      setQuickNoteText('');
      return;
    }
    const existing = activeProject.weeklyNotes?.find((n) => n.weekIndex === activeWeekFocus);
    setQuickNoteText(existing?.note || '');
  }, [activeProject, activeWeekFocus]);

  // Core S-Curve weekly series calculation
  const curveAnalytics = useMemo(() => {
    if (!activeProject) {
      return {
        weeks: [] as {
          week: number;
          dateRange: string;
          plannedWeekly: number;
          actualWeekly: number;
          cumPlanned: number;
          cumActual: number;
          deviation: number;
          note: string;
        }[],
        totalWeight: 0,
        totalPlanned: 0,
        totalActual: 0,
        currentCumPlanned: 0,
        currentCumActual: 0,
        currentDeviation: 0,
        currentWeeklyPlanned: 0,
        currentWeeklyActual: 0,
      };
    }

    const totalWeeks = Math.max(1, activeProject.totalWeeks || 12);
    const curWeek = Math.max(1, Math.min(totalWeeks, activeProject.currentWeek || 1));
    const notesMap = new Map<number, string>();
    (activeProject.weeklyNotes || []).forEach((n) => {
      if (n.note?.trim()) notesMap.set(n.weekIndex, n.note);
    });

    let cumP = 0;
    let cumA = 0;
    const weeks = Array.from({ length: totalWeeks }, (_, idx) => {
      const weekNum = idx + 1;
      const wP = round2(
        activeProject.items.reduce(
          (acc, item) => acc + (Number(item.plannedWeekly?.[idx]) || 0),
          0
        )
      );
      const wA = round2(
        activeProject.items.reduce(
          (acc, item) => acc + (Number(item.actualWeekly?.[idx]) || 0),
          0
        )
      );
      cumP = round2(Math.min(100, cumP + wP));
      cumA = round2(Math.min(100, cumA + wA));
      return {
        week: weekNum,
        dateRange: formatWeekDateRange(activeProject.startDate, weekNum),
        plannedWeekly: wP,
        actualWeekly: wA,
        cumPlanned: cumP,
        cumActual: cumA,
        deviation: round2(cumA - cumP),
        note: notesMap.get(weekNum) || '',
      };
    });

    const totalWeight = round2(
      activeProject.items.reduce((acc, item) => acc + (Number(item.weightPercent) || 0), 0)
    );
    const curStats = weeks[curWeek - 1] || weeks[weeks.length - 1];

    return {
      weeks,
      totalWeight,
      totalPlanned: weeks[weeks.length - 1]?.cumPlanned || 0,
      totalActual: weeks[weeks.length - 1]?.cumActual || 0,
      currentCumPlanned: curStats?.cumPlanned || 0,
      currentCumActual: curStats?.cumActual || 0,
      currentDeviation: curStats?.deviation || 0,
      currentWeeklyPlanned: curStats?.plannedWeekly || 0,
      currentWeeklyActual: curStats?.actualWeekly || 0,
    };
  }, [activeProject]);

  const focusedWeekData = useMemo(() => {
    return (
      curveAnalytics.weeks.find((w) => w.week === activeWeekFocus) ||
      curveAnalytics.weeks[0] ||
      null
    );
  }, [curveAnalytics.weeks, activeWeekFocus]);

  // Save helper with timestamp
  const saveProjectUpdate = (updated: SCurveProject) => {
    const stamped: SCurveProject = {
      ...updated,
      updatedAt: new Date().toISOString().split('T')[0],
    };
    onUpsertProject(stamped);
  };

  const handleStepCurrentWeek = (delta: number) => {
    if (!activeProject) return;
    const nextWeek = Math.max(
      1,
      Math.min(activeProject.totalWeeks, (activeProject.currentWeek || 1) + delta)
    );
    if (nextWeek === activeProject.currentWeek) return;
    saveProjectUpdate({ ...activeProject, currentWeek: nextWeek });
    setInspectedWeek(nextWeek);
  };

  // Inline weekly cell edit
  const handleCellChange = (
    itemId: string,
    weekIdx: number,
    kind: 'planned' | 'actual',
    rawValue: string
  ) => {
    if (!activeProject) return;
    const parsed = Math.max(0, Math.min(100, Number(rawValue) || 0));
    const updatedItems = activeProject.items.map((item) => {
      if (item.id !== itemId) return item;
      const arr = Array.from({ length: activeProject.totalWeeks }, (_, idx) =>
        kind === 'planned'
          ? Number(item.plannedWeekly?.[idx]) || 0
          : Number(item.actualWeekly?.[idx]) || 0
      );
      arr[weekIdx] = round2(parsed);
      return kind === 'planned'
        ? { ...item, plannedWeekly: arr }
        : { ...item, actualWeekly: arr };
    });
    saveProjectUpdate({ ...activeProject, items: updatedItems });
  };

  // Pull items from BOQ linked to spbjId
  const handleImportFromBoq = () => {
    if (!activeProject) return;
    const matchedBoq = activeProject.spbjId
      ? boqItems.filter((b) => b.spbjId === activeProject.spbjId)
      : boqItems;

    if (matchedBoq.length === 0) {
      showToast('Tidak ada item BOQ yang cocok untuk SPBJ proyek ini.');
      return;
    }

    const totalContractBoq = matchedBoq.reduce(
      (acc, b) => acc + (Number(b.totalPrice) || 0),
      0
    );
    const totalWeeks = activeProject.totalWeeks || 12;

    const importedItems: SCurveWorkItem[] = matchedBoq.map((b, idx) => {
      const weight =
        totalContractBoq > 0
          ? round2(((Number(b.totalPrice) || 0) / totalContractBoq) * 100)
          : round2(100 / matchedBoq.length);
      const realizedRatio =
        (Number(b.contractVolume) || 0) > 0
          ? Math.min(1, (Number(b.realizedVolume) || 0) / Number(b.contractVolume))
          : 0;
      const actualWeight = round2(weight * realizedRatio);
      const activeSpan = Math.max(1, activeProject.currentWeek || 1);
      const actualWeekly = Array.from({ length: totalWeeks }, () => 0);
      if (actualWeight > 0) {
        const distributedActual = distributeBellWeights(
          actualWeight,
          totalWeeks,
          0,
          activeSpan - 1
        );
        for (let w = 0; w < totalWeeks; w++) {
          actualWeekly[w] = distributedActual[w];
        }
      }
      return {
        id: `SCW-BOQ-${b.id}-${idx}`,
        itemName: b.materialOrWork,
        category: b.category || 'BOQ Pekerjaan',
        unit: b.unit || 'ls',
        contractVolume: Number(b.contractVolume) || 0,
        weightPercent: weight,
        plannedWeekly: Array.from({ length: totalWeeks }, () => 0),
        actualWeekly,
      };
    });

    // Fix rounding drift on weightPercent so sum is 100.00
    const weightSum = importedItems.reduce((a, b) => a + b.weightPercent, 0);
    if (importedItems.length > 0 && Math.abs(100 - weightSum) > 0.01) {
      importedItems[0].weightPercent = Math.max(
        0,
        round2(importedItems[0].weightPercent + (100 - weightSum))
      );
    }

    const staggered = autoDistributeItemsPlan(importedItems, totalWeeks);
    saveProjectUpdate({
      ...activeProject,
      contractValue:
        totalContractBoq > 0 ? Math.round(totalContractBoq) : activeProject.contractValue,
      items: staggered,
    });
    showToast(`Berhasil menarik ${staggered.length} item BOQ ke Kurva S.`);
  };

  const handleAutoDistributePlan = () => {
    if (!activeProject || activeProject.items.length === 0) return;
    const distributed = autoDistributeItemsPlan(
      activeProject.items,
      activeProject.totalWeeks
    );
    saveProjectUpdate({ ...activeProject, items: distributed });
    showToast('Jadwal Rencana mingguan berhasil didistribusikan membentuk Kurva S.');
  };

  const handleNormalizeWeights = () => {
    if (!activeProject || activeProject.items.length === 0) return;
    const rawSum = activeProject.items.reduce((a, b) => a + (b.weightPercent || 0), 0);
    if (rawSum <= 0) {
      const equal = round2(100 / activeProject.items.length);
      const updated = activeProject.items.map((item, idx) => ({
        ...item,
        weightPercent:
          idx === 0
            ? round2(100 - equal * (activeProject.items.length - 1))
            : equal,
      }));
      saveProjectUpdate({ ...activeProject, items: updated });
      showToast('Bobot disetarakan menjadi total 100%.');
      return;
    }

    const factor = 100 / rawSum;
    let running = 0;
    const updated = activeProject.items.map((item, idx) => {
      const nextWeight =
        idx === activeProject.items.length - 1
          ? Math.max(0, round2(100 - running))
          : round2(item.weightPercent * factor);
      running = round2(running + nextWeight);
      const nextPlanned = item.plannedWeekly.map((val) => round2((val || 0) * factor));
      return {
        ...item,
        weightPercent: nextWeight,
        plannedWeekly: nextPlanned,
      };
    });
    saveProjectUpdate({ ...activeProject, items: updated });
    showToast('Total bobot proyek berhasil dinormalisasi ke 100.00%.');
  };

  // Open Create/Edit Project Modal
  const openCreateProjectModal = () => {
    const defaultSpbj = spbjList[0];
    setEditingProjectId(null);
    setFormSpbjId(defaultSpbj?.id || '');
    setFormSpbjNumber(defaultSpbj?.spbjNumber || '');
    setFormTitle(
      defaultSpbj ? `Kurva S — ${defaultSpbj.projectName}` : 'Proyek Kurva S Baru'
    );
    setFormUp3Name(defaultSpbj?.up3Name || 'UP3 TUAL');
    setFormLocation(defaultSpbj?.scopeOfWork || '');
    setFormContractValue(parseCurrencyNumber(defaultSpbj?.contractValue));
    setFormStartDate(defaultSpbj?.startDate || new Date().toISOString().split('T')[0]);
    setFormTotalWeeks(12);
    setFormCurrentWeek(1);
    setFormNotes('');
    setAutoPullBoqOnCreate(true);
    setProjectModalOpen(true);
  };

  const openEditProjectModal = (proj: SCurveProject) => {
    setEditingProjectId(proj.id);
    setFormSpbjId(proj.spbjId || '');
    setFormSpbjNumber(proj.spbjNumber || '');
    setFormTitle(proj.title);
    setFormUp3Name(proj.up3Name || '');
    setFormLocation(proj.locationName || '');
    setFormContractValue(proj.contractValue || 0);
    setFormStartDate(proj.startDate || new Date().toISOString().split('T')[0]);
    setFormTotalWeeks(proj.totalWeeks || 12);
    setFormCurrentWeek(proj.currentWeek || 1);
    setFormNotes(proj.notes || '');
    setProjectModalOpen(true);
  };

  const handleSaveProjectForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) return;
    const safeWeeks = Math.max(2, Math.min(52, Math.round(formTotalWeeks) || 12));
    const safeCurWeek = Math.max(1, Math.min(safeWeeks, Math.round(formCurrentWeek) || 1));
    const today = new Date().toISOString().split('T')[0];

    if (editingProjectId && activeProject && activeProject.id === editingProjectId) {
      const resizedItems = activeProject.items.map((item) => ({
        ...item,
        plannedWeekly: Array.from(
          { length: safeWeeks },
          (_, i) => Number(item.plannedWeekly?.[i]) || 0
        ),
        actualWeekly: Array.from(
          { length: safeWeeks },
          (_, i) => Number(item.actualWeekly?.[i]) || 0
        ),
      }));
      saveProjectUpdate({
        ...activeProject,
        title: formTitle.trim(),
        spbjId: formSpbjId || undefined,
        spbjNumber: formSpbjNumber.trim() || undefined,
        up3Name: formUp3Name.trim() || undefined,
        locationName: formLocation.trim() || undefined,
        contractValue: Math.max(0, Number(formContractValue) || 0),
        startDate: formStartDate || today,
        totalWeeks: safeWeeks,
        currentWeek: safeCurWeek,
        items: resizedItems,
        notes: formNotes.trim() || undefined,
      });
      showToast('Data proyek Kurva S diperbarui.');
    } else {
      const newId = `SCURVE-${Date.now().toString().slice(-6)}`;
      let seedItems: SCurveWorkItem[] = [];
      const matchedBoq = formSpbjId
        ? boqItems.filter((b) => b.spbjId === formSpbjId)
        : [];

      if (autoPullBoqOnCreate && matchedBoq.length > 0) {
        const totalBoqVal = matchedBoq.reduce((a, b) => a + (b.totalPrice || 0), 0);
        const mapped: SCurveWorkItem[] = matchedBoq.map((b, idx) => {
          const weight =
            totalBoqVal > 0
              ? round2(((b.totalPrice || 0) / totalBoqVal) * 100)
              : round2(100 / matchedBoq.length);
          return {
            id: `SCW-${Date.now()}-${idx}`,
            itemName: b.materialOrWork,
            category: b.category || 'BOQ Pekerjaan',
            unit: b.unit || 'ls',
            contractVolume: Number(b.contractVolume) || 0,
            weightPercent: weight,
            plannedWeekly: Array.from({ length: safeWeeks }, () => 0),
            actualWeekly: Array.from({ length: safeWeeks }, () => 0),
          };
        });
        const wSum = mapped.reduce((a, b) => a + b.weightPercent, 0);
        if (mapped.length > 0 && Math.abs(100 - wSum) > 0.01) {
          mapped[0].weightPercent = Math.max(
            0,
            round2(mapped[0].weightPercent + (100 - wSum))
          );
        }
        seedItems = autoDistributeItemsPlan(mapped, safeWeeks);
      } else {
        seedItems = autoDistributeItemsPlan(
          [
            {
              id: `SCW-${Date.now()}-1`,
              itemName: 'Persiapan, Survey Jalur & Mobilisasi',
              category: 'Persiapan & Sipil',
              unit: 'ls',
              contractVolume: 1,
              weightPercent: 15,
              plannedWeekly: [],
              actualWeekly: [],
            },
            {
              id: `SCW-${Date.now()}-2`,
              itemName: 'Pekerjaan Utama Konstruksi & Pemasangan Tiang/Jaringan',
              category: 'Pekerjaan JTM',
              unit: 'set',
              contractVolume: 1,
              weightPercent: 60,
              plannedWeekly: [],
              actualWeekly: [],
            },
            {
              id: `SCW-${Date.now()}-3`,
              itemName: 'Penyelesaian, Pengujian Megger & BAST',
              category: 'Pengujian & K3',
              unit: 'ls',
              contractVolume: 1,
              weightPercent: 25,
              plannedWeekly: [],
              actualWeekly: [],
            },
          ],
          safeWeeks
        );
      }

      const newProject: SCurveProject = {
        id: newId,
        title: formTitle.trim(),
        spbjId: formSpbjId || undefined,
        spbjNumber: formSpbjNumber.trim() || undefined,
        up3Name: formUp3Name.trim() || undefined,
        locationName: formLocation.trim() || undefined,
        contractValue: Math.max(0, Number(formContractValue) || 0),
        startDate: formStartDate || today,
        totalWeeks: safeWeeks,
        currentWeek: safeCurWeek,
        items: seedItems,
        weeklyNotes: [],
        notes: formNotes.trim() || undefined,
        updatedAt: today,
        createdBy: currentUser?.name || 'Admin',
      };
      onUpsertProject(newProject);
      setSelectedId(newId);
      setInspectedWeek(safeCurWeek);
      showToast('Proyek Kurva S baru berhasil dibuat.');
    }
    setProjectModalOpen(false);
  };

  // Work Item Create/Edit Modal
  const openAddItemModal = () => {
    if (!activeProject) return;
    setEditingItemId(null);
    setItemFormName('');
    setItemFormCategory('Pekerjaan JTM');
    setItemFormUnit('set');
    setItemFormVolume(1);
    const remainingWeight = Math.max(0, round2(100 - curveAnalytics.totalWeight));
    setItemFormWeight(remainingWeight > 0 ? remainingWeight : 10);
    setItemFormStartWeek(1);
    setItemFormEndWeek(Math.min(activeProject.totalWeeks, 4));
    setItemModalOpen(true);
  };

  const openEditItemModal = (item: SCurveWorkItem) => {
    if (!activeProject) return;
    setEditingItemId(item.id);
    setItemFormName(item.itemName);
    setItemFormCategory(item.category || 'Pekerjaan JTM');
    setItemFormUnit(item.unit || 'ls');
    setItemFormVolume(item.contractVolume || 1);
    setItemFormWeight(item.weightPercent || 0);
    const activeIndices = item.plannedWeekly
      .map((v, i) => (v > 0 ? i + 1 : -1))
      .filter((i) => i > 0);
    setItemFormStartWeek(activeIndices[0] || 1);
    setItemFormEndWeek(activeIndices[activeIndices.length - 1] || activeProject.totalWeeks);
    setItemModalOpen(true);
  };

  const handleSaveItemForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !itemFormName.trim()) return;
    const totalWeeks = activeProject.totalWeeks || 12;
    const weight = Math.max(0, Math.min(100, round2(itemFormWeight)));
    const sIdx = Math.max(0, Math.min(totalWeeks - 1, (itemFormStartWeek || 1) - 1));
    const eIdx = Math.max(sIdx, Math.min(totalWeeks - 1, (itemFormEndWeek || totalWeeks) - 1));
    const generatedPlan = distributeBellWeights(weight, totalWeeks, sIdx, eIdx);

    if (editingItemId) {
      const updatedItems = activeProject.items.map((item) => {
        if (item.id !== editingItemId) return item;
        return {
          ...item,
          itemName: itemFormName.trim(),
          category: itemFormCategory,
          unit: itemFormUnit,
          contractVolume: Math.max(0, Number(itemFormVolume) || 0),
          weightPercent: weight,
          plannedWeekly: generatedPlan,
        };
      });
      saveProjectUpdate({ ...activeProject, items: updatedItems });
      showToast('Item pekerjaan diperbarui.');
    } else {
      const newItem: SCurveWorkItem = {
        id: `SCW-${Date.now().toString().slice(-6)}`,
        itemName: itemFormName.trim(),
        category: itemFormCategory,
        unit: itemFormUnit,
        contractVolume: Math.max(0, Number(itemFormVolume) || 0),
        weightPercent: weight,
        plannedWeekly: generatedPlan,
        actualWeekly: Array.from({ length: totalWeeks }, () => 0),
      };
      saveProjectUpdate({
        ...activeProject,
        items: [...activeProject.items, newItem],
      });
      showToast('Item pekerjaan baru ditambahkan ke Kurva S.');
    }
    setItemModalOpen(false);
  };

  const handleDeleteItem = (itemId: string) => {
    if (!activeProject) return;
    const updatedItems = activeProject.items.filter((i) => i.id !== itemId);
    saveProjectUpdate({ ...activeProject, items: updatedItems });
    showToast('Item pekerjaan dihapus.');
  };

  // Weekly Progress Input Modal
  const openWeeklyInputModal = (weekNum: number) => {
    if (!activeProject) return;
    const safeWeek = Math.max(1, Math.min(activeProject.totalWeeks, weekNum));
    const idx = safeWeek - 1;
    const actMap: Record<string, number> = {};
    const planMap: Record<string, number> = {};
    activeProject.items.forEach((item) => {
      actMap[item.id] = Number(item.actualWeekly?.[idx]) || 0;
      planMap[item.id] = Number(item.plannedWeekly?.[idx]) || 0;
    });
    const noteObj = activeProject.weeklyNotes?.find((n) => n.weekIndex === safeWeek);
    setWeeklyModalWeek(safeWeek);
    setWeeklyActualDraft(actMap);
    setWeeklyPlannedDraft(planMap);
    setWeeklyNoteDraft(noteObj?.note || '');
    setWeeklyModalOpen(true);
  };

  const handleWeeklyModalWeekSwitch = (nextWeek: number) => {
    if (!activeProject) return;
    const safeWeek = Math.max(1, Math.min(activeProject.totalWeeks, nextWeek));
    const idx = safeWeek - 1;
    const actMap: Record<string, number> = {};
    const planMap: Record<string, number> = {};
    activeProject.items.forEach((item) => {
      actMap[item.id] = Number(item.actualWeekly?.[idx]) || 0;
      planMap[item.id] = Number(item.plannedWeekly?.[idx]) || 0;
    });
    const noteObj = activeProject.weeklyNotes?.find((n) => n.weekIndex === safeWeek);
    setWeeklyModalWeek(safeWeek);
    setWeeklyActualDraft(actMap);
    setWeeklyPlannedDraft(planMap);
    setWeeklyNoteDraft(noteObj?.note || '');
  };

  const handleSaveWeeklyProgress = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject) return;
    const idx = weeklyModalWeek - 1;
    const updatedItems = activeProject.items.map((item) => {
      const nextActual = Array.from(
        { length: activeProject.totalWeeks },
        (_, w) => Number(item.actualWeekly?.[w]) || 0
      );
      const nextPlan = Array.from(
        { length: activeProject.totalWeeks },
        (_, w) => Number(item.plannedWeekly?.[w]) || 0
      );
      nextActual[idx] = Math.max(0, Math.min(100, round2(weeklyActualDraft[item.id] ?? 0)));
      nextPlan[idx] = Math.max(0, Math.min(100, round2(weeklyPlannedDraft[item.id] ?? 0)));
      return {
        ...item,
        actualWeekly: nextActual,
        plannedWeekly: nextPlan,
      };
    });

    const filteredNotes = (activeProject.weeklyNotes || []).filter(
      (n) => n.weekIndex !== weeklyModalWeek
    );
    const updatedNotes: SCurveWeeklyNote[] = weeklyNoteDraft.trim()
      ? [
          ...filteredNotes,
          {
            weekIndex: weeklyModalWeek,
            note: weeklyNoteDraft.trim(),
            updatedBy: currentUser?.name || 'Admin',
            updatedAt: new Date().toISOString().split('T')[0],
          },
        ].sort((a, b) => a.weekIndex - b.weekIndex)
      : filteredNotes;

    saveProjectUpdate({
      ...activeProject,
      currentWeek: Math.max(activeProject.currentWeek || 1, weeklyModalWeek),
      items: updatedItems,
      weeklyNotes: updatedNotes,
    });
    setInspectedWeek(weeklyModalWeek);
    setWeeklyModalOpen(false);
    showToast(`Progres Minggu ke-${weeklyModalWeek} berhasil disimpan.`);
  };

  const handleSaveQuickWeeklyNote = () => {
    if (!activeProject) return;
    const others = (activeProject.weeklyNotes || []).filter(
      (n) => n.weekIndex !== activeWeekFocus
    );
    const updatedNotes: SCurveWeeklyNote[] = quickNoteText.trim()
      ? [
          ...others,
          {
            weekIndex: activeWeekFocus,
            note: quickNoteText.trim(),
            updatedBy: currentUser?.name || 'Admin',
            updatedAt: new Date().toISOString().split('T')[0],
          },
        ].sort((a, b) => a.weekIndex - b.weekIndex)
      : others;
    saveProjectUpdate({ ...activeProject, weeklyNotes: updatedNotes });
    showToast(`Catatan Minggu ke-${activeWeekFocus} disimpan.`);
  };

  // Vector PDF Export using jsPDF + autoTable + exportPdfCrossPlatform
  const handleExportPdf = async () => {
    if (!activeProject) return;
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 12;

    // Header Banner
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, pageW, 24, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text('MONITORING KURVA S — PROGRES MINGGUAN PEKERJAAN', margin, 10);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(
      `PT. SAPTA MANUNGGAL KARYA  |  ${activeProject.title}`,
      margin,
      16
    );
    doc.text(
      `SPBJ: ${activeProject.spbjNumber || '-'}  |  UP3: ${activeProject.up3Name || '-'}  |  Lokasi: ${activeProject.locationName || '-'}`,
      margin,
      20.5
    );
    doc.setFont('helvetica', 'bold');
    doc.text(
      `Nilai Kontrak: ${formatRupiah(activeProject.contractValue)}`,
      pageW - margin,
      10,
      { align: 'right' }
    );
    doc.setFont('helvetica', 'normal');
    doc.text(
      `Periode: ${activeProject.startDate} (${activeProject.totalWeeks} Minggu) | Status: M-${activeProject.currentWeek}`,
      pageW - margin,
      16,
      { align: 'right' }
    );

    // KPI Strip inside PDF
    const kpiY = 28;
    const boxW = (pageW - margin * 2 - 9) / 4;
    const kpis = [
      {
        label: `RENCANA s/d M-${activeProject.currentWeek}`,
        val: `${curveAnalytics.currentCumPlanned.toFixed(2)}%`,
        sub: `Minggu ini: +${curveAnalytics.currentWeeklyPlanned.toFixed(2)}%`,
      },
      {
        label: `REALISASI s/d M-${activeProject.currentWeek}`,
        val: `${curveAnalytics.currentCumActual.toFixed(2)}%`,
        sub: formatRupiah((activeProject.contractValue * curveAnalytics.currentCumActual) / 100),
      },
      {
        label: 'DEVIASI PROGRES',
        val: `${curveAnalytics.currentDeviation >= 0 ? '+' : ''}${curveAnalytics.currentDeviation.toFixed(2)}%`,
        sub:
          curveAnalytics.currentDeviation >= 0
            ? 'Ahead / Tepat Jadwal'
            : 'Terlambat (Perlu Percepatan)',
      },
      {
        label: 'SISA TARGET (s/d 100%)',
        val: `${Math.max(0, 100 - curveAnalytics.currentCumActual).toFixed(2)}%`,
        sub: `${Math.max(0, activeProject.totalWeeks - activeProject.currentWeek)} minggu tersisa`,
      },
    ];

    kpis.forEach((k, idx) => {
      const bx = margin + idx * (boxW + 3);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(bx, kpiY, boxW, 17, 1.5, 1.5, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text(k.label, bx + 3, kpiY + 5);
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text(k.val, bx + 3, kpiY + 11.2);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(71, 85, 105);
      doc.text(k.sub, bx + 3, kpiY + 15.2);
    });

    // Vector Kurva S Chart
    const chartX = margin + 10;
    const chartY = 51;
    const chartW = pageW - margin * 2 - 14;
    const chartH = 72;

    doc.setDrawColor(226, 232, 240);
    doc.setFillColor(255, 255, 255);
    doc.rect(chartX, chartY, chartW, chartH, 'FD');

    // Horizontal grid 0..100%
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    for (let pct = 0; pct <= 100; pct += 20) {
      const gy = chartY + chartH - (pct / 100) * chartH;
      doc.setDrawColor(pct === 0 ? 148 : 226, pct === 0 ? 163 : 232, pct === 0 ? 184 : 240);
      doc.line(chartX, gy, chartX + chartW, gy);
      doc.text(`${pct}%`, chartX - 2, gy + 1, { align: 'right' });
    }

    const wks = curveAnalytics.weeks;
    const nW = Math.max(1, wks.length);
    const getPointX = (idxZeroBased: number) =>
      chartX + ((idxZeroBased + 1) / nW) * chartW;
    const getPointY = (pct: number) =>
      chartY + chartH - (Math.min(100, Math.max(0, pct)) / 100) * chartH;

    // Week grid & X labels
    wks.forEach((w, idx) => {
      const wx = getPointX(idx);
      doc.setDrawColor(241, 245, 249);
      doc.line(wx, chartY, wx, chartY + chartH);
      doc.setTextColor(71, 85, 105);
      doc.setFontSize(7);
      doc.text(`M${w.week}`, wx, chartY + chartH + 4, { align: 'center' });
    });

    // Draw Planned Curve (Blue dashed-like solid thick segments)
    doc.setDrawColor(37, 99, 235);
    doc.setLineWidth(0.8);
    let prevX = chartX;
    let prevY = chartY + chartH;
    wks.forEach((w, idx) => {
      const nx = getPointX(idx);
      const ny = getPointY(w.cumPlanned);
      doc.line(prevX, prevY, nx, ny);
      doc.setFillColor(37, 99, 235);
      doc.circle(nx, ny, 1.1, 'F');
      prevX = nx;
      prevY = ny;
    });

    // Draw Actual Curve up to currentWeek (Emerald)
    doc.setDrawColor(5, 150, 105);
    doc.setLineWidth(1.0);
    prevX = chartX;
    prevY = chartY + chartH;
    wks
      .filter((w) => w.week <= activeProject.currentWeek)
      .forEach((w, idx) => {
        const nx = getPointX(idx);
        const ny = getPointY(w.cumActual);
        doc.line(prevX, prevY, nx, ny);
        doc.setFillColor(5, 150, 105);
        doc.circle(nx, ny, 1.25, 'F');
        prevX = nx;
        prevY = ny;
      });

    // Legend top-left inside chart
    doc.setFontSize(7.5);
    doc.setFillColor(37, 99, 235);
    doc.rect(chartX + 4, chartY + 3, 5, 2, 'F');
    doc.setTextColor(30, 41, 59);
    doc.text('Kumulatif Rencana (%)', chartX + 11, chartY + 4.8);
    doc.setFillColor(5, 150, 105);
    doc.rect(chartX + 46, chartY + 3, 5, 2, 'F');
    doc.text('Kumulatif Realisasi (%)', chartX + 53, chartY + 4.8);

    // Weekly Recap Table right below chart
    autoTable(doc, {
      startY: chartY + chartH + 8,
      margin: { left: margin, right: margin },
      styles: { fontSize: 7, cellPadding: 1.5 },
      headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold' },
      head: [
        [
          'Minggu',
          'Periode Tanggal',
          'Renc. Mingguan',
          'Kum. Rencana',
          'Real. Mingguan',
          'Kum. Realisasi',
          'Deviasi',
          'Catatan Lapangan',
        ],
      ],
      body: wks.map((w) => [
        `Minggu ${w.week}`,
        w.dateRange,
        `${w.plannedWeekly.toFixed(2)}%`,
        `${w.cumPlanned.toFixed(2)}%`,
        w.week <= activeProject.currentWeek ? `${w.actualWeekly.toFixed(2)}%` : '-',
        w.week <= activeProject.currentWeek ? `${w.cumActual.toFixed(2)}%` : '-',
        w.week <= activeProject.currentWeek
          ? `${w.deviation >= 0 ? '+' : ''}${w.deviation.toFixed(2)}%`
          : '-',
        w.note || '-',
      ]),
    });

    // Page 2: Detailed Item x Week Matrix
    doc.addPage('a4', 'landscape');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `MATRIKS BOBOT MINGGUAN PER ITEM PEKERJAAN — ${activeProject.title}`,
      margin,
      14
    );

    const weekHeaders = wks.map((w) => `M${w.week}`);
    autoTable(doc, {
      startY: 19,
      margin: { left: margin, right: margin },
      styles: { fontSize: 6.5, cellPadding: 1.4, halign: 'center' },
      columnStyles: {
        0: { halign: 'center', cellWidth: 8 },
        1: { halign: 'left', cellWidth: 62 },
        2: { halign: 'center', cellWidth: 11 },
        3: { halign: 'right', cellWidth: 13 },
      },
      headStyles: { fillColor: [30, 64, 175], textColor: 255 },
      head: [['No', 'Uraian Pekerjaan', 'Sat', 'Bobot', ...weekHeaders, 'Total Real']],
      body: activeProject.items.map((item, idx) => {
        const sumActual = round2(
          item.actualWeekly.reduce((a, b) => a + (Number(b) || 0), 0)
        );
        return [
          String(idx + 1),
          item.itemName,
          item.unit,
          `${item.weightPercent.toFixed(2)}%`,
          ...wks.map((_, wIdx) => {
            const pVal = Number(item.plannedWeekly?.[wIdx]) || 0;
            const aVal = Number(item.actualWeekly?.[wIdx]) || 0;
            if (pVal === 0 && aVal === 0) return '-';
            return `R:${pVal.toFixed(1)}\nA:${aVal.toFixed(1)}`;
          }),
          `${sumActual.toFixed(2)}%`,
        ];
      }),
      didDrawPage: () => {
        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        doc.text(
          `Dicetak dari Sistem Monitoring Pekerjaan PT Sapta Manunggal Karya (${new Date().toLocaleDateString('id-ID')})`,
          margin,
          pageH - 6
        );
      },
    });

    const slug = activeProject.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .slice(0, 40);
    await exportPdfCrossPlatform(doc, `kurva_s_${slug}.pdf`);
  };

  // Interactive SVG geometry constants
  const SVG_W = 920;
  const SVG_H = 330;
  const PAD_L = 52;
  const PAD_R = 26;
  const PAD_T = 26;
  const PAD_B = 46;
  const PLOT_W = SVG_W - PAD_L - PAD_R;
  const PLOT_H = SVG_H - PAD_T - PAD_B;

  const chartGeometry = useMemo(() => {
    const wks = curveAnalytics.weeks;
    const count = Math.max(1, wks.length);
    const xForIndex = (idxZero: number) => PAD_L + ((idxZero + 1) / count) * PLOT_W;
    const yForPct = (pct: number) =>
      PAD_T + PLOT_H - (Math.min(100, Math.max(0, pct)) / 100) * PLOT_H;

    const plannedPoints = [
      `${PAD_L},${PAD_T + PLOT_H}`,
      ...wks.map((w, i) => `${xForIndex(i).toFixed(1)},${yForPct(w.cumPlanned).toFixed(1)}`),
    ].join(' ');

    const plannedArea = `${plannedPoints} ${xForIndex(count - 1).toFixed(1)},${(PAD_T + PLOT_H).toFixed(1)} ${PAD_L},${(PAD_T + PLOT_H).toFixed(1)}`;

    const curWeek = activeProject?.currentWeek || 1;
    const actualVisibleWeeks = wks.filter((w) => w.week <= curWeek);
    const actualPoints =
      actualVisibleWeeks.length > 0
        ? [
            `${PAD_L},${PAD_T + PLOT_H}`,
            ...actualVisibleWeeks.map(
              (w, i) => `${xForIndex(i).toFixed(1)},${yForPct(w.cumActual).toFixed(1)}`
            ),
          ].join(' ')
        : '';

    const lastActIdx = Math.max(0, actualVisibleWeeks.length - 1);
    const actualArea =
      actualVisibleWeeks.length > 0
        ? `${actualPoints} ${xForIndex(lastActIdx).toFixed(1)},${(PAD_T + PLOT_H).toFixed(1)} ${PAD_L},${(PAD_T + PLOT_H).toFixed(1)}`
        : '';

    const maxWeeklyPct = Math.max(
      10,
      ...wks.map((w) => Math.max(w.plannedWeekly, w.actualWeekly))
    );

    return {
      wks,
      count,
      xForIndex,
      yForPct,
      plannedPoints,
      plannedArea,
      actualPoints,
      actualArea,
      actualVisibleWeeks,
      maxWeeklyPct,
    };
  }, [curveAnalytics.weeks, activeProject?.currentWeek]);

  const deviationTone =
    curveAnalytics.currentDeviation > 0.5
      ? 'emerald'
      : curveAnalytics.currentDeviation < -0.5
      ? 'rose'
      : 'sky';

  return (
    <div className="space-y-5">
      {/* Inline Notification Banner */}
      {feedbackToast && (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-semibold">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{feedbackToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackToast(null)}
            className="p-1 hover:bg-emerald-200/50 dark:hover:bg-emerald-800/50 rounded-md cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top Project Selector & Action Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--app-accent)',
                color: 'var(--app-accent-fg)',
              }}
            >
              <TrendingUp className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                Monitoring Kurva S Pekerjaan (Progres Mingguan)
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Perbandingan bobot rencana vs realisasi kumulatif mingguan &amp; deviasi jadwal kontrak
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openCreateProjectModal}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Proyek Baru</span>
            </button>

            {activeProject && (
              <>
                <button
                  type="button"
                  onClick={() => openWeeklyInputModal(activeProject.currentWeek)}
                  className="app-accent-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold shadow-xs cursor-pointer"
                >
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  <span>Input Progres M-{activeProject.currentWeek}</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportPdf}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Project Filter & Sheet Switcher Row */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="md:col-span-5">
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              Pilih Proyek Kurva S
            </label>
            <select
              value={activeProject?.id || ''}
              onChange={(e) => {
                setSelectedId(e.target.value);
                setInspectedWeek(null);
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            >
              {filteredProjects.length === 0 ? (
                <option value="">Tidak ada proyek cocok</option>
              ) : (
                filteredProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} ({p.totalWeeks} Minggu · M-{p.currentWeek})
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="md:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              Filter SPBJ
            </label>
            <select
              value={spbjFilter}
              onChange={(e) => setSpbjFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            >
              <option value="all">Semua SPBJ ({projects.length})</option>
              {spbjList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.spbjNumber}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4">
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              Cari Lokasi / Nama Pekerjaan
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari desa, UP3, atau nomor SPBJ..."
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              />
            </div>
          </div>
        </div>
      </div>

      {!activeProject ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-3">
          <TrendingUp className="w-10 h-10 text-slate-400 mx-auto" />
          <div className="text-sm font-bold text-slate-800 dark:text-white">
            Belum ada data Monitoring Kurva S
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Buat lembar Kurva S baru dan tarik item pekerjaan langsung dari BOQ SPBJ untuk memulai pemantauan progres mingguan.
          </p>
          <button
            type="button"
            onClick={openCreateProjectModal}
            className="app-accent-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Buat Proyek Kurva S Pertama</span>
          </button>
        </div>
      ) : (
        <>
          {/* Active Project Info Header + Week Stepper + Edit/Delete */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    {activeProject.title}
                  </h2>
                  {activeProject.up3Name && (
                    <span className="text-[11px] font-mono font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 px-2 py-0.5 rounded-md">
                      {activeProject.up3Name}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                  <span>
                    No. SPBJ:{' '}
                    <strong className="font-mono text-slate-800 dark:text-slate-200">
                      {activeProject.spbjNumber || '-'}
                    </strong>
                  </span>
                  <span>
                    Lokasi:{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {activeProject.locationName || '-'}
                    </strong>
                  </span>
                  <span>
                    Nilai Kontrak:{' '}
                    <strong className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                      {formatRupiah(activeProject.contractValue)}
                    </strong>
                  </span>
                  <span>
                    Mulai:{' '}
                    <strong className="font-mono text-slate-800 dark:text-slate-200">
                      {activeProject.startDate}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {/* Week Current Stepper */}
                <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-1">
                  <button
                    type="button"
                    onClick={() => handleStepCurrentWeek(-1)}
                    disabled={activeProject.currentWeek <= 1}
                    className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-40 cursor-pointer"
                    title="Mundurkan Minggu Berjalan"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <div className="px-2 text-xs font-bold font-mono tabular-nums text-slate-800 dark:text-slate-100">
                    Minggu ke-{activeProject.currentWeek} / {activeProject.totalWeeks}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleStepCurrentWeek(1)}
                    disabled={activeProject.currentWeek >= activeProject.totalWeeks}
                    className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-40 cursor-pointer"
                    title="Majukan Minggu Berjalan"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => openEditProjectModal(activeProject)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit Info</span>
                </button>

                {confirmDeleteProjectId === activeProject.id ? (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800">
                    <span className="text-[11px] font-bold text-rose-700 dark:text-rose-300">
                      Hapus proyek?
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteProject(activeProject.id);
                        setConfirmDeleteProjectId(null);
                        showToast('Proyek Kurva S dihapus.');
                      }}
                      className="px-2 py-0.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Ya
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteProjectId(null)}
                      className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteProjectId(activeProject.id)}
                    className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                    title="Hapus Proyek Kurva S"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 4 KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>Rencana Kumulatif (M-{activeProject.currentWeek})</span>
                <Calendar className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              </div>
              <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {curveAnalytics.currentCumPlanned.toFixed(2)}%
              </div>
              <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                Target M-{activeProject.currentWeek}: +{curveAnalytics.currentWeeklyPlanned.toFixed(2)}%
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>Realisasi Kumulatif (M-{activeProject.currentWeek})</span>
                <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                {curveAnalytics.currentCumActual.toFixed(2)}%
              </div>
              <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                Nilai fisik:{' '}
                {formatRupiah(
                  (activeProject.contractValue * curveAnalytics.currentCumActual) / 100
                )}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>Deviasi Progres</span>
                {deviationTone === 'rose' ? (
                  <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                )}
              </div>
              <div
                className={`mt-2 text-2xl font-bold font-mono tabular-nums ${
                  deviationTone === 'emerald'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : deviationTone === 'rose'
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-blue-600 dark:text-blue-400'
                }`}
              >
                {curveAnalytics.currentDeviation >= 0 ? '+' : ''}
                {curveAnalytics.currentDeviation.toFixed(2)}%
              </div>
              <div className="mt-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                {curveAnalytics.currentDeviation > 0.5
                  ? 'Lebih cepat dari jadwal rencana'
                  : curveAnalytics.currentDeviation < -0.5
                  ? 'Terlambat — perlu percepatan tim'
                  : 'Sesuai target jadwal mingguan'}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>Sisa Target &amp; Total Bobot</span>
                <Clock className="w-4 h-4 text-amber-500" />
              </div>
              <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {Math.max(0, 100 - curveAnalytics.currentCumActual).toFixed(2)}%
              </div>
              <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {Math.max(0, activeProject.totalWeeks - activeProject.currentWeek)} minggu tersisa
                </span>
                <span
                  className={`font-mono font-bold ${
                    Math.abs(100 - curveAnalytics.totalWeight) <= 0.1
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  Bobot: {curveAnalytics.totalWeight.toFixed(1)}%
                </span>
              </div>
            </div>
          </div>

          {/* Interactive Kurva S Chart + Selected Week Inspector */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-9 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Grafik Kurva S Kumulatif (Minggu ke-1 s/d Minggu ke-{activeProject.totalWeeks})
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Klik titik minggu pada grafik untuk melihat rincian rencana, realisasi, dan catatan lapangan minggu tersebut
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                    <span className="w-5 h-0.5 border-t-2 border-dashed border-blue-600 inline-block" />
                    <span className="font-semibold">Rencana (Plan)</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                    <span className="w-5 h-0.5 bg-emerald-600 inline-block" />
                    <span className="font-semibold">Realisasi (Actual)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowWeeklyBars((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                      showWeeklyBars
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <BarChart3 className="w-3 h-3" />
                    <span>Batang Mingguan</span>
                  </button>
                </div>
              </div>

              <div className="w-full overflow-x-auto">
                <svg
                  viewBox={`0 0 ${SVG_W} ${SVG_H}`}
                  width={SVG_W}
                  height={SVG_H}
                  style={{ width: '100%', minWidth: 600, height: 'auto', minHeight: 260 }}
                  className="select-none block"
                  role="img"
                  aria-label="Grafik Kurva S Progres Mingguan"
                >
                  <defs>
                    <linearGradient id="scurvePlanGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#2563EB" stopOpacity="0.16" />
                      <stop offset="100%" stopColor="#2563EB" stopOpacity="0.01" />
                    </linearGradient>
                    <linearGradient id="scurveActualGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#059669" stopOpacity="0.24" />
                      <stop offset="100%" stopColor="#059669" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal Grid Lines (0%..100%) */}
                  {[0, 20, 40, 60, 80, 100].map((pct) => {
                    const gy = chartGeometry.yForPct(pct);
                    return (
                      <g key={pct}>
                        <line
                          x1={PAD_L}
                          y1={gy}
                          x2={SVG_W - PAD_R}
                          y2={gy}
                          stroke={pct === 0 ? '#94A3B8' : '#CBD5E1'}
                          strokeOpacity={pct === 0 ? 0.85 : 0.45}
                          strokeWidth={pct === 0 ? 1.5 : 1}
                        />
                        <text
                          x={PAD_L - 8}
                          y={gy + 4}
                          textAnchor="end"
                          fill="#64748B"
                          fontSize="10"
                          fontFamily="monospace"
                        >
                          {pct}%
                        </text>
                      </g>
                    );
                  })}

                  {/* Vertical Week Gridlines & Optional Weekly Incremental Bars */}
                  {chartGeometry.wks.map((w, idx) => {
                    const wx = chartGeometry.xForIndex(idx);
                    const slotW = PLOT_W / chartGeometry.count;
                    const barW = Math.min(11, Math.max(4, slotW * 0.24));
                    const isCurrent = w.week === activeProject.currentWeek;
                    const isFocused = w.week === activeWeekFocus;
                    const maxBarH = PLOT_H * 0.45;
                    const pBarH = (w.plannedWeekly / chartGeometry.maxWeeklyPct) * maxBarH;
                    const aBarH = (w.actualWeekly / chartGeometry.maxWeeklyPct) * maxBarH;

                    return (
                      <g key={w.week}>
                        {isFocused && (
                          <rect
                            x={wx - slotW * 0.42}
                            y={PAD_T}
                            width={slotW * 0.84}
                            height={PLOT_H}
                            rx={6}
                            fill="#3B82F6"
                            fillOpacity="0.08"
                          />
                        )}
                        <line
                          x1={wx}
                          y1={PAD_T}
                          x2={wx}
                          y2={PAD_T + PLOT_H}
                          stroke={isCurrent ? '#D97706' : '#CBD5E1'}
                          strokeOpacity={isCurrent ? 0.9 : 0.4}
                          strokeWidth={isCurrent ? 1.5 : 1}
                          strokeDasharray={isCurrent ? '4 3' : undefined}
                        />

                        {showWeeklyBars && (
                          <>
                            <rect
                              x={wx - barW - 1}
                              y={PAD_T + PLOT_H - pBarH}
                              width={barW}
                              height={Math.max(0, pBarH)}
                              rx={2}
                              fill="#60A5FA"
                              fillOpacity="0.35"
                            />
                            {w.week <= activeProject.currentWeek && (
                              <rect
                                x={wx + 1}
                                y={PAD_T + PLOT_H - aBarH}
                                width={barW}
                                height={Math.max(0, aBarH)}
                                rx={2}
                                fill="#10B981"
                                fillOpacity="0.45"
                              />
                            )}
                          </>
                        )}

                        <text
                          x={wx}
                          y={PAD_T + PLOT_H + 18}
                          textAnchor="middle"
                          fill={isCurrent || isFocused ? '#2563EB' : '#64748B'}
                          fontWeight={isCurrent || isFocused ? 'bold' : 'normal'}
                          fontSize="10.5"
                          fontFamily="monospace"
                        >
                          M{w.week}
                        </text>
                        {isCurrent && (
                          <text
                            x={wx}
                            y={PAD_T - 7}
                            textAnchor="middle"
                            fill="#D97706"
                            fontWeight="bold"
                            fontSize="9.5"
                          >
                            Minggu Aktif
                          </text>
                        )}
                      </g>
                    );
                  })}

                  {/* Planned Area & Dashed S-Curve */}
                  <polygon points={chartGeometry.plannedArea} fill="url(#scurvePlanGrad)" />
                  <polyline
                    fill="none"
                    stroke="#2563EB"
                    strokeWidth="2.5"
                    strokeDasharray="6 4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={chartGeometry.plannedPoints}
                  />

                  {/* Actual Area & Solid S-Curve */}
                  {chartGeometry.actualPoints && (
                    <>
                      <polygon points={chartGeometry.actualArea} fill="url(#scurveActualGrad)" />
                      <polyline
                        fill="none"
                        stroke="#059669"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={chartGeometry.actualPoints}
                      />
                    </>
                  )}

                  {/* Interactive Data Dots per Week */}
                  {chartGeometry.wks.map((w, idx) => {
                    const wx = chartGeometry.xForIndex(idx);
                    const py = chartGeometry.yForPct(w.cumPlanned);
                    const ay = chartGeometry.yForPct(w.cumActual);
                    const hasActual = w.week <= activeProject.currentWeek;
                    const isFocused = w.week === activeWeekFocus;
                    const slotW = PLOT_W / chartGeometry.count;

                    return (
                      <g
                        key={`pt-${w.week}`}
                        onClick={() => setInspectedWeek(w.week)}
                        className="cursor-pointer"
                      >
                        {/* Invisible wide hit column */}
                        <rect
                          x={wx - slotW / 2}
                          y={PAD_T}
                          width={slotW}
                          height={PLOT_H + 24}
                          fill="transparent"
                        />

                        {/* Planned point */}
                        <circle
                          cx={wx}
                          cy={py}
                          r={isFocused ? 5 : 3.5}
                          fill="#FFFFFF"
                          stroke="#2563EB"
                          strokeWidth={2}
                        />

                        {/* Actual point */}
                        {hasActual && (
                          <circle
                            cx={wx}
                            cy={ay}
                            r={isFocused ? 5.5 : 4}
                            fill="#059669"
                            stroke="#FFFFFF"
                            strokeWidth={2}
                          />
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>

            {/* Selected Week Detail & Weekly Field Note Card */}
            <div className="xl:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      Detail Minggu ke-{activeWeekFocus}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {focusedWeekData?.dateRange || '-'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openWeeklyInputModal(activeWeekFocus)}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Isi M-{activeWeekFocus}
                  </button>
                </div>

                {focusedWeekData && (
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between py-1">
                      <span className="text-slate-500 dark:text-slate-400">Rencana Mingguan</span>
                      <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                        +{focusedWeekData.plannedWeekly.toFixed(2)}%
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1">
                      <span className="text-slate-500 dark:text-slate-400">Kumulatif Rencana</span>
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {focusedWeekData.cumPlanned.toFixed(2)}%
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1 border-t border-slate-100 dark:border-slate-800 pt-2">
                      <span className="text-slate-500 dark:text-slate-400">Realisasi Mingguan</span>
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {activeWeekFocus <= activeProject.currentWeek
                          ? `+${focusedWeekData.actualWeekly.toFixed(2)}%`
                          : 'Belum berjalan'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1">
                      <span className="text-slate-500 dark:text-slate-400">Kumulatif Realisasi</span>
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {activeWeekFocus <= activeProject.currentWeek
                          ? `${focusedWeekData.cumActual.toFixed(2)}%`
                          : '-'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1 border-t border-slate-100 dark:border-slate-800 pt-2">
                      <span className="text-slate-500 dark:text-slate-400">Deviasi</span>
                      <span
                        className={`font-mono font-bold ${
                          focusedWeekData.deviation >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {activeWeekFocus <= activeProject.currentWeek
                          ? `${focusedWeekData.deviation >= 0 ? '+' : ''}${focusedWeekData.deviation.toFixed(2)}%`
                          : '-'}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
                <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  <MessageSquareText className="w-3.5 h-3.5 text-slate-400" />
                  <span>Catatan Evaluasi Minggu ke-{activeWeekFocus}</span>
                </label>
                <textarea
                  rows={3}
                  value={quickNoteText}
                  onChange={(e) => setQuickNoteText(e.target.value)}
                  placeholder="Tulis kendala lapangan, pengiriman MDU, atau percepatan minggu ini..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 resize-none"
                />
                <button
                  type="button"
                  onClick={handleSaveQuickWeeklyNote}
                  className="w-full py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 text-xs font-bold transition-opacity cursor-pointer"
                >
                  Simpan Catatan M-{activeWeekFocus}
                </button>
              </div>
            </div>
          </div>

          {/* Weekly Matrix Table & Item Editor */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Matriks Progres Mingguan per Item Pekerjaan (%)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Isi angka bobot mingguan (%) langsung di sel atau klik tombol &ldquo;Input Progres M-{activeProject.currentWeek}&rdquo;
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Cell Mode Toggle */}
                <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5 text-[11px] font-semibold">
                  {(
                    [
                      { id: 'both', label: 'Renc & Real' },
                      { id: 'actual', label: 'Input Realisasi' },
                      { id: 'planned', label: 'Input Rencana' },
                    ] as const
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setCellEditMode(mode.id)}
                      className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                        cellEditMode === mode.id
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs font-bold'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleImportFromBoq}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Tarik dari BOQ</span>
                </button>

                <button
                  type="button"
                  onClick={handleAutoDistributePlan}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  <span>Auto Kurva S</span>
                </button>

                {Math.abs(100 - curveAnalytics.totalWeight) > 0.1 && (
                  <button
                    type="button"
                    onClick={handleNormalizeWeights}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-bold cursor-pointer"
                  >
                    <Scale className="w-3.5 h-3.5" />
                    <span>Normalisasi 100%</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={openAddItemModal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold cursor-pointer hover:opacity-90"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Item</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                    <th className="py-2.5 px-3 text-left font-bold w-10 sticky left-0 z-10 bg-slate-50 dark:bg-slate-800">
                      No
                    </th>
                    <th className="py-2.5 px-3 text-left font-bold min-w-[230px] sticky left-10 z-10 bg-slate-50 dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700">
                      Uraian Pekerjaan
                    </th>
                    <th className="py-2.5 px-2.5 text-right font-bold whitespace-nowrap">
                      Bobot (%)
                    </th>
                    {curveAnalytics.weeks.map((w) => {
                      const isCur = w.week === activeProject.currentWeek;
                      return (
                        <th
                          key={w.week}
                          onClick={() => setInspectedWeek(w.week)}
                          className={`py-2 px-1.5 text-center font-bold min-w-[68px] cursor-pointer transition-colors ${
                            isCur
                              ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300'
                              : 'hover:bg-slate-100 dark:hover:bg-slate-700/60'
                          }`}
                          title={`${w.dateRange} — Klik untuk inspeksi`}
                        >
                          <div className="font-mono">M{w.week}</div>
                          <div className="text-[9.5px] font-normal opacity-75 truncate max-w-[64px]">
                            {w.dateRange.split(' - ')[0]}
                          </div>
                        </th>
                      );
                    })}
                    <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap border-l border-slate-200 dark:border-slate-700">
                      Capaian Real
                    </th>
                    <th className="py-2.5 px-2.5 text-center font-bold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {activeProject.items.length === 0 ? (
                    <tr>
                      <td
                        colSpan={curveAnalytics.weeks.length + 5}
                        className="py-8 text-center text-xs text-slate-500 dark:text-slate-400"
                      >
                        Belum ada uraian item pekerjaan. Klik &ldquo;Tarik dari BOQ&rdquo; atau &ldquo;Tambah Item&rdquo;.
                      </td>
                    </tr>
                  ) : (
                    activeProject.items.map((item, idx) => {
                      const itemPlannedSum = round2(
                        item.plannedWeekly.reduce((a, b) => a + (Number(b) || 0), 0)
                      );
                      const itemActualSum = round2(
                        item.actualWeekly.reduce((a, b) => a + (Number(b) || 0), 0)
                      );
                      return (
                        <tr
                          key={item.id}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-2.5 px-3 font-mono text-slate-500 dark:text-slate-400 sticky left-0 z-10 bg-white dark:bg-slate-900">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-3 sticky left-10 z-10 bg-white dark:bg-slate-900 border-r border-slate-100 dark:border-slate-800">
                            <div className="font-semibold text-slate-900 dark:text-white leading-snug">
                              {item.itemName}
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-0.5">
                              <span>{item.category || 'Umum'}</span>
                              <span>·</span>
                              <span className="font-mono">
                                {item.contractVolume} {item.unit}
                              </span>
                              <span>·</span>
                              <span className="font-mono">Renc: {itemPlannedSum.toFixed(1)}%</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-mono font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                            {item.weightPercent.toFixed(2)}%
                          </td>

                          {curveAnalytics.weeks.map((w, wIdx) => {
                            const pVal = Number(item.plannedWeekly?.[wIdx]) || 0;
                            const aVal = Number(item.actualWeekly?.[wIdx]) || 0;
                            const isCur = w.week === activeProject.currentWeek;
                            return (
                              <td
                                key={w.week}
                                className={`py-1.5 px-1 text-center align-middle ${
                                  isCur ? 'bg-amber-50/40 dark:bg-amber-950/20' : ''
                                }`}
                              >
                                {cellEditMode === 'both' ? (
                                  <div className="space-y-1">
                                    <div className="text-[10px] font-mono tabular-nums text-blue-600 dark:text-blue-400 leading-none">
                                      R:{pVal > 0 ? pVal.toFixed(1) : '-'}
                                    </div>
                                    <input
                                      type="number"
                                      step="0.5"
                                      min="0"
                                      max="100"
                                      value={aVal === 0 ? '' : aVal}
                                      placeholder="-"
                                      onChange={(e) =>
                                        handleCellChange(
                                          item.id,
                                          wIdx,
                                          'actual',
                                          e.target.value
                                        )
                                      }
                                      className="w-14 px-1 py-0.5 text-center font-mono tabular-nums text-[11px] font-bold rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                    />
                                  </div>
                                ) : (
                                  <input
                                    type="number"
                                    step="0.5"
                                    min="0"
                                    max="100"
                                    value={
                                      (cellEditMode === 'planned' ? pVal : aVal) === 0
                                        ? ''
                                        : cellEditMode === 'planned'
                                        ? pVal
                                        : aVal
                                    }
                                    placeholder="-"
                                    onChange={(e) =>
                                      handleCellChange(
                                        item.id,
                                        wIdx,
                                        cellEditMode,
                                        e.target.value
                                      )
                                    }
                                    className={`w-14 px-1 py-1 text-center font-mono tabular-nums text-[11px] font-bold rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-1 ${
                                      cellEditMode === 'planned'
                                        ? 'text-blue-700 dark:text-blue-300 focus:ring-blue-500'
                                        : 'text-emerald-700 dark:text-emerald-300 focus:ring-emerald-500'
                                    }`}
                                  />
                                )}
                              </td>
                            );
                          })}

                          <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums border-l border-slate-100 dark:border-slate-800">
                            <span className="text-emerald-600 dark:text-emerald-400">
                              {itemActualSum.toFixed(2)}%
                            </span>
                            <div className="text-[10px] text-slate-400 font-normal">
                              / {item.weightPercent.toFixed(1)}%
                            </div>
                          </td>
                          <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditItemModal(item)}
                                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 cursor-pointer"
                                title="Edit Item"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteItem(item.id)}
                                className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50 text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 cursor-pointer"
                                title="Hapus Item"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>

                {/* Cumulative & Weekly S-Curve Totals Footer */}
                {activeProject.items.length > 0 && (
                  <tfoot className="border-t-2 border-slate-200 dark:border-slate-700 text-[11px] font-mono tabular-nums">
                    <tr className="bg-blue-50/50 dark:bg-blue-950/20 text-blue-800 dark:text-blue-300">
                      <td
                        colSpan={2}
                        className="py-2 px-3 font-sans font-bold sticky left-0 z-10 bg-blue-50 dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700"
                      >
                        Rencana Mingguan (%)
                      </td>
                      <td className="py-2 px-2.5 text-right font-bold">
                        {curveAnalytics.totalWeight.toFixed(1)}%
                      </td>
                      {curveAnalytics.weeks.map((w) => (
                        <td key={w.week} className="py-2 px-1 text-center font-semibold">
                          {w.plannedWeekly.toFixed(1)}
                        </td>
                      ))}
                      <td className="py-2 px-3 text-right font-bold border-l border-slate-200 dark:border-slate-700">
                        {curveAnalytics.totalPlanned.toFixed(1)}%
                      </td>
                      <td />
                    </tr>

                    <tr className="bg-blue-100/50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200 font-bold">
                      <td
                        colSpan={2}
                        className="py-2 px-3 font-sans font-bold sticky left-0 z-10 bg-blue-100/80 dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700"
                      >
                        Kumulatif Rencana (%)
                      </td>
                      <td className="py-2 px-2.5 text-right">100.0%</td>
                      {curveAnalytics.weeks.map((w) => (
                        <td key={w.week} className="py-2 px-1 text-center">
                          {w.cumPlanned.toFixed(1)}
                        </td>
                      ))}
                      <td className="py-2 px-3 text-right border-l border-slate-200 dark:border-slate-700">
                        {curveAnalytics.totalPlanned.toFixed(1)}%
                      </td>
                      <td />
                    </tr>

                    <tr className="bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-300">
                      <td
                        colSpan={2}
                        className="py-2 px-3 font-sans font-bold sticky left-0 z-10 bg-emerald-50 dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700"
                      >
                        Realisasi Mingguan (%)
                      </td>
                      <td className="py-2 px-2.5 text-right">-</td>
                      {curveAnalytics.weeks.map((w) => (
                        <td key={w.week} className="py-2 px-1 text-center font-semibold">
                          {w.week <= activeProject.currentWeek
                            ? w.actualWeekly.toFixed(1)
                            : '-'}
                        </td>
                      ))}
                      <td className="py-2 px-3 text-right font-bold border-l border-slate-200 dark:border-slate-700">
                        {curveAnalytics.totalActual.toFixed(1)}%
                      </td>
                      <td />
                    </tr>

                    <tr className="bg-emerald-100/50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 font-bold">
                      <td
                        colSpan={2}
                        className="py-2 px-3 font-sans font-bold sticky left-0 z-10 bg-emerald-100/80 dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700"
                      >
                        Kumulatif Realisasi (%)
                      </td>
                      <td className="py-2 px-2.5 text-right">-</td>
                      {curveAnalytics.weeks.map((w) => (
                        <td key={w.week} className="py-2 px-1 text-center">
                          {w.week <= activeProject.currentWeek
                            ? w.cumActual.toFixed(1)
                            : '-'}
                        </td>
                      ))}
                      <td className="py-2 px-3 text-right border-l border-slate-200 dark:border-slate-700">
                        {curveAnalytics.currentCumActual.toFixed(1)}%
                      </td>
                      <td />
                    </tr>

                    <tr className="bg-slate-100 dark:bg-slate-800 font-bold">
                      <td
                        colSpan={2}
                        className="py-2 px-3 font-sans font-bold sticky left-0 z-10 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 border-r border-slate-200 dark:border-slate-700"
                      >
                        Deviasi (Realisasi - Rencana)
                      </td>
                      <td className="py-2 px-2.5 text-right">-</td>
                      {curveAnalytics.weeks.map((w) => (
                        <td
                          key={w.week}
                          className={`py-2 px-1 text-center ${
                            w.week > activeProject.currentWeek
                              ? 'text-slate-400'
                              : w.deviation >= 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {w.week <= activeProject.currentWeek
                            ? `${w.deviation >= 0 ? '+' : ''}${w.deviation.toFixed(1)}`
                            : '-'}
                        </td>
                      ))}
                      <td
                        className={`py-2 px-3 text-right border-l border-slate-200 dark:border-slate-700 ${
                          curveAnalytics.currentDeviation >= 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {curveAnalytics.currentDeviation >= 0 ? '+' : ''}
                        {curveAnalytics.currentDeviation.toFixed(1)}%
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>

          {/* Weekly History & Field Notes Log */}
          {activeProject.weeklyNotes && activeProject.weeklyNotes.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Riwayat Catatan &amp; Evaluasi Progres Mingguan
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {activeProject.weeklyNotes.map((entry) => (
                  <div
                    key={entry.weekIndex}
                    onClick={() => setInspectedWeek(entry.weekIndex)}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 hover:border-blue-300 dark:hover:border-blue-700 transition-colors cursor-pointer space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-mono font-bold text-blue-700 dark:text-blue-300">
                        Minggu ke-{entry.weekIndex}
                      </span>
                      <span className="text-slate-400 font-mono">
                        {entry.updatedAt || '-'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                      {entry.note}
                    </p>
                    {entry.updatedBy && (
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                        Oleh: {entry.updatedBy}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Modal 1: Create / Edit S-Curve Project */}
      {projectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {editingProjectId ? 'Edit Info Proyek Kurva S' : 'Buat Proyek Kurva S Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setProjectModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProjectForm} className="p-5 space-y-3.5 max-h-[80vh] overflow-y-auto">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Hubungkan dengan Kontrak SPBJ (Opsional)
                </label>
                <select
                  value={formSpbjId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setFormSpbjId(id);
                    const found = spbjList.find((s) => s.id === id);
                    if (found) {
                      setFormSpbjNumber(found.spbjNumber);
                      setFormUp3Name(found.up3Name || 'UP3 TUAL');
                      setFormContractValue(parseCurrencyNumber(found.contractValue));
                      if (found.startDate) setFormStartDate(found.startDate);
                      if (!editingProjectId) {
                        setFormTitle(`Kurva S — ${found.projectName}`);
                        setFormLocation(found.scopeOfWork || '');
                      }
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                >
                  <option value="">-- Input Manual Tanpa Tautan SPBJ --</option>
                  {spbjList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.spbjNumber} — {s.projectName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Judul Pekerjaan Kurva S *
                </label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  placeholder="Contoh: Kurva S Pembangunan JTM Desa Tamangil"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nomor SPBJ
                  </label>
                  <input
                    type="text"
                    value={formSpbjNumber}
                    onChange={(e) => setFormSpbjNumber(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nama UP3 (Manual)
                  </label>
                  <input
                    type="text"
                    value={formUp3Name}
                    onChange={(e) => setFormUp3Name(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    placeholder="Contoh: UP3 TUAL"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Lokasi Pekerjaan
                  </label>
                  <input
                    type="text"
                    value={formLocation}
                    onChange={(e) => setFormLocation(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nilai Kontrak (Rp)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={formContractValue}
                    onChange={(e) => setFormContractValue(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Tanggal Mulai
                  </label>
                  <input
                    type="date"
                    required
                    value={formStartDate}
                    onChange={(e) => setFormStartDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Durasi (Minggu)
                  </label>
                  <input
                    type="number"
                    min="2"
                    max="52"
                    required
                    value={formTotalWeeks}
                    onChange={(e) => setFormTotalWeeks(Number(e.target.value) || 12)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Minggu Berjalan
                  </label>
                  <input
                    type="number"
                    min="1"
                    max={formTotalWeeks || 52}
                    required
                    value={formCurrentWeek}
                    onChange={(e) => setFormCurrentWeek(Number(e.target.value) || 1)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {!editingProjectId && (
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoPullBoqOnCreate}
                    onChange={(e) => setAutoPullBoqOnCreate(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>
                    Otomatis tarik item &amp; bobot pekerjaan dari BOQ SPBJ yang dipilih (jika tersedia)
                  </span>
                </label>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Catatan Proyek
                </label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setProjectModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="app-accent-btn px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Simpan Proyek Kurva S
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Add / Edit Work Item */}
      {itemModalOpen && activeProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {editingItemId ? 'Edit Item Pekerjaan Kurva S' : 'Tambah Item Pekerjaan'}
              </h3>
              <button
                type="button"
                onClick={() => setItemModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveItemForm} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Uraian Pekerjaan *
                </label>
                <input
                  type="text"
                  required
                  value={itemFormName}
                  onChange={(e) => setItemFormName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  placeholder="Contoh: Pemasangan Tiang Besi 12 Mtr 200 daN"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Kategori
                  </label>
                  <select
                    value={itemFormCategory}
                    onChange={(e) => setItemFormCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  >
                    {WORK_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Satuan
                  </label>
                  <select
                    value={itemFormUnit}
                    onChange={(e) => setItemFormUnit(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  >
                    {UNIT_OPTIONS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Volume Kontrak
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={itemFormVolume}
                    onChange={(e) => setItemFormVolume(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Bobot Kontrak (%)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={itemFormWeight}
                    onChange={(e) => setItemFormWeight(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Rencana Mulai (Minggu ke-)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max={activeProject.totalWeeks}
                    value={itemFormStartWeek}
                    onChange={(e) => setItemFormStartWeek(Number(e.target.value) || 1)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Rencana Selesai (Minggu ke-)
                  </label>
                  <input
                    type="number"
                    min={itemFormStartWeek}
                    max={activeProject.totalWeeks}
                    value={itemFormEndWeek}
                    onChange={(e) => setItemFormEndWeek(Number(e.target.value) || 1)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <p className="col-span-2 text-[10.5px] text-slate-500 dark:text-slate-400">
                  Bobot rencana ({itemFormWeight}%) akan dibagi otomatis membentuk distribusi Kurva S dari Minggu ke-{itemFormStartWeek} sampai Minggu ke-{itemFormEndWeek}.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setItemModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="app-accent-btn px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                >
                  {editingItemId ? 'Simpan Perubahan' : 'Tambahkan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 3: Weekly Progress Input */}
      {weeklyModalOpen && activeProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <SlidersHorizontal className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Input Progres Mingguan (Kurva S)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {formatWeekDateRange(activeProject.startDate, weeklyModalWeek)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWeeklyModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveWeeklyProgress} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="flex items-center justify-between gap-3 bg-slate-50 dark:bg-slate-800/70 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Pilih Minggu Laporan
                </span>
                <select
                  value={weeklyModalWeek}
                  onChange={(e) => handleWeeklyModalWeekSwitch(Number(e.target.value))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold text-slate-900 dark:text-white"
                >
                  {curveAnalytics.weeks.map((w) => (
                    <option key={w.week} value={w.week}>
                      Minggu ke-{w.week} ({w.dateRange})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2.5">
                {activeProject.items.map((item) => {
                  const otherWeeksActual = item.actualWeekly.reduce(
                    (acc, v, i) => (i === weeklyModalWeek - 1 ? acc : acc + (Number(v) || 0)),
                    0
                  );
                  const maxAllowedThisWeek = Math.max(
                    0,
                    round2(item.weightPercent - otherWeeksActual)
                  );
                  const curActual = weeklyActualDraft[item.id] ?? 0;
                  const curPlan = weeklyPlannedDraft[item.id] ?? 0;

                  return (
                    <div
                      key={item.id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-slate-900 dark:text-white">
                            {item.itemName}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                            Bobot item: {item.weightPercent.toFixed(2)}% · Sisa bobot belum terealisasi: {maxAllowedThisWeek.toFixed(2)}%
                          </div>
                        </div>
                        {maxAllowedThisWeek > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setWeeklyActualDraft((prev) => ({
                                ...prev,
                                [item.id]: curPlan > 0 ? curPlan : maxAllowedThisWeek,
                              }))
                            }
                            className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[10.5px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
                          >
                            Samakan Rencana
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[10.5px] font-semibold text-blue-600 dark:text-blue-400 mb-1">
                            Rencana Minggu ke-{weeklyModalWeek} (%)
                          </label>
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            max="100"
                            value={curPlan}
                            onChange={(e) =>
                              setWeeklyPlannedDraft((prev) => ({
                                ...prev,
                                [item.id]: Number(e.target.value) || 0,
                              }))
                            }
                            className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono font-bold text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400 mb-1">
                            Realisasi Minggu ke-{weeklyModalWeek} (%)
                          </label>
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            max="100"
                            value={curActual}
                            onChange={(e) =>
                              setWeeklyActualDraft((prev) => ({
                                ...prev,
                                [item.id]: Number(e.target.value) || 0,
                              }))
                            }
                            className="w-full px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/30 text-xs font-mono font-bold text-emerald-800 dark:text-emerald-300"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Catatan Evaluasi Minggu ke-{weeklyModalWeek}
                </label>
                <textarea
                  rows={2}
                  value={weeklyNoteDraft}
                  onChange={(e) => setWeeklyNoteDraft(e.target.value)}
                  placeholder="Contoh: Penambahan 1 tim galian untuk mengejar deviasi pekerjaan JTM."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white resize-none"
                />
              </div>

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="text-xs font-mono text-slate-600 dark:text-slate-300">
                  Total Realisasi Minggu Ini:{' '}
                  <strong className="text-emerald-600 dark:text-emerald-400">
                    +
                    {Object.values(weeklyActualDraft)
                      .reduce((a, b) => a + (Number(b) || 0), 0)
                      .toFixed(2)}
                    %
                  </strong>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setWeeklyModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="app-accent-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Simpan Progres M-{weeklyModalWeek}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
