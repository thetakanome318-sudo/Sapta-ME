import React from 'react';
import {
  AsbuiltDrawingSheet,
  AttendanceRecord,
  BoqItem,
  BopItem,
  EmergencyWork,
  Equipment,
  LocationTag,
  LogisticsLaborCost,
  Mandor,
  ManpowerRecord,
  ManualJobCalculation,
  MapPoint,
  MapTrack,
  MaterialAllocationSheet,
  MaterialBongkarItem,
  MaterialFileRecord,
  MaterialPickupRecord,
  MaterialSummaryItem,
  OperationalPmItem,
  PlanItem,
  Project,
  SCurveProject,
  SpbjContract,
  TaskAssignment,
  VehicleCompany,
  VehicleLease,
  WageAdvance,
  WorkPreparationItem,
  WorkRealizationSheet,
  Worker,
} from '../../types';
import {
  CustomSlideItem,
  PRESENTATION_MENUS,
  PresentationSlideId,
} from '../../utils/pptExport';
import { formatDistance } from '../../utils/geoUtils';
import {
  SvgAsbuiltPreview,
  SvgComparisonBars,
  SvgDonutChart,
  SvgMapMiniPlot,
  SvgSCurveChart,
} from './PresentationSvgCharts';

export interface SlideRenderData {
  spbjList: SpbjContract[];
  workPreparations: WorkPreparationItem[];
  tasks: TaskAssignment[];
  boqItems: BoqItem[];
  manualJobCalculations: ManualJobCalculation[];
  materialAllocations: MaterialAllocationSheet[];
  materialPickups: MaterialPickupRecord[];
  materialFiles: MaterialFileRecord[];
  mandors: Mandor[];
  mduMaterials: MaterialSummaryItem[];
  nonMduMaterials: MaterialSummaryItem[];
  bongkarMaterials: MaterialBongkarItem[];
  manpowerList: ManpowerRecord[];
  bopItems: BopItem[];
  logisticsLaborCosts: LogisticsLaborCost[];
  wageAdvances: WageAdvance[];
  operationalPmItems: OperationalPmItem[];
  companyVehicles: VehicleCompany[];
  leaseVehicles: VehicleLease[];
  emergencyWorks: EmergencyWork[];
  equipment: Equipment[];
  workers: Worker[];
  attendanceLog: AttendanceRecord[];
  locationTags: LocationTag[];
  projects: Project[];
  workRealizations: WorkRealizationSheet[];
  sCurveProjects: SCurveProject[];
  planItems: PlanItem[];
  asbuiltDrawings: AsbuiltDrawingSheet[];
  mapPoints: MapPoint[];
  mapTracks: MapTrack[];
  scopeLabel: string;
  companyName: string;
  divisionName: string;
  effectiveLogoDataUrl?: string;
}

export interface SlideInteractiveState {
  selectedAsbuiltId: string;
  onSelectAsbuiltId: (id: string) => void;
  selectedSCurveId: string;
  onSelectSCurveId: (id: string) => void;
  selectedManualCalcId: string;
  onSelectManualCalcId: (id: string) => void;
  selectedAllocId: string;
  onSelectAllocId: (id: string) => void;
  selectedRealizationId: string;
  onSelectRealizationId: (id: string) => void;
  onJumpToSlide?: (slideId: PresentationSlideId) => void;
}

const formatRupiah = (val: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(val);

const formatShortRp = (val: number) => {
  if (Math.abs(val) >= 1_000_000_000) return `Rp ${(val / 1_000_000_000).toFixed(2)} M`;
  if (Math.abs(val) >= 1_000_000) return `Rp ${(val / 1_000_000).toFixed(1)} Jt`;
  return formatRupiah(val);
};

const WAREHOUSE_AMBON_STOCK = [
  { code: 'WH-AMB-001', name: 'Tiang Beton 12M 200dAN', category: 'MDU JTM', stock: '42 Batang', status: 'Aman' },
  { code: 'WH-AMB-002', name: 'Kabel AAACS 150 mm²', category: 'MDU JTM', stock: '4.500 Meter', status: 'Aman' },
  { code: 'WH-AMB-003', name: 'Trafo Distribusi 100 kVA', category: 'Gardu', stock: '3 Unit', status: 'Terbatas' },
  { code: 'WH-AMB-004', name: 'Isolator Tumpu 20 kV', category: 'Material Bantu', stock: '185 Bh', status: 'Aman' },
];

const WAREHOUSE_TUAL_STOCK = [
  { code: 'WH-TUAL-001', name: 'Tiang Besi 9M 200dAN', category: 'MDU JTR', stock: '28 Batang', status: 'Aman' },
  { code: 'WH-TUAL-002', name: 'Kabel SR Twisted 3x70+50', category: 'MDU JTR', stock: '3.200 Meter', status: 'Aman' },
  { code: 'WH-TUAL-003', name: 'PHB-TR 4 Jurusan', category: 'Gardu', stock: '4 Set', status: 'Aman' },
  { code: 'WH-TUAL-004', name: 'FCO 20 kV + Fuse Link', category: 'Proteksi', stock: '18 Set', status: 'Siap Kirim' },
];

export const PresentationSlideBody: React.FC<{
  slideId: PresentationSlideId;
  customSlide?: CustomSlideItem;
  displayTitle: string;
  displaySubtitle: string;
  bodyNotes: string;
  hideDataVisuals: boolean;
  imageDataUrl?: string;
  isLight: boolean;
  accentColor: string;
  secondaryColor: string;
  data: SlideRenderData;
  selectedSlides: PresentationSlideId[];
  interactive: SlideInteractiveState;
}> = ({
  slideId,
  customSlide,
  displayTitle,
  displaySubtitle,
  bodyNotes,
  hideDataVisuals,
  imageDataUrl,
  isLight,
  accentColor,
  secondaryColor,
  data,
  selectedSlides,
  interactive,
}) => {
  const cardBg = isLight
    ? 'bg-white border-slate-200/90 shadow-xs'
    : 'bg-slate-800/65 border-slate-700/80';
  const subCardBg = isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/65 border-slate-700';
  const mutedText = isLight ? 'text-slate-500' : 'text-slate-400';
  const bodyText = isLight ? 'text-slate-700' : 'text-slate-200';
  const titleText = isLight ? 'text-slate-900' : 'text-white';
  const tableHeadBg = isLight ? 'bg-slate-100 text-slate-600' : 'bg-slate-800 text-slate-300';
  const tableDivide = isLight ? 'divide-slate-100' : 'divide-slate-700/70';

  const noteLines = bodyNotes
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const renderNotesAndPhotoBlock = (compact = false) => {
    if (noteLines.length === 0 && !imageDataUrl) return null;
    return (
      <div
        className={`rounded-xl border p-3.5 ${cardBg} grid gap-3 ${
          imageDataUrl && noteLines.length > 0 ? 'grid-cols-12' : 'grid-cols-1'
        }`}
      >
        {noteLines.length > 0 && (
          <div className={imageDataUrl ? 'col-span-8 space-y-1.5' : 'space-y-1.5'}>
            <p className={`text-[10px] font-bold uppercase tracking-wider ${mutedText}`}>
              Catatan & Sorotan Presentasi
            </p>
            <ul className={`space-y-1 ${compact ? 'text-[11px]' : 'text-xs'} ${bodyText}`}>
              {noteLines.slice(0, compact ? 4 : 7).map((line, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span
                    className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0"
                    style={{ backgroundColor: accentColor }}
                  />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {imageDataUrl && (
          <div className={noteLines.length > 0 ? 'col-span-4 flex items-center justify-end' : 'flex items-center justify-center'}>
            <img
              src={imageDataUrl}
              alt="Lampiran Slide"
              className={`rounded-lg border object-contain ${
                isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-700 bg-slate-900'
              } ${compact ? 'max-h-24 w-full' : 'max-h-44 w-full'}`}
            />
          </div>
        )}
      </div>
    );
  };

  if (customSlide || slideId.startsWith('custom_')) {
    return (
      <div className="space-y-4">
        {noteLines.length > 0 || imageDataUrl ? (
          renderNotesAndPhotoBlock(false)
        ) : (
          <div className={`rounded-xl border border-dashed p-8 text-center text-xs ${mutedText}`}>
            Gunakan Editor Slide di bawah untuk menambahkan poin catatan atau foto dokumentasi lapangan pada slide kustom ini.
          </div>
        )}
      </div>
    );
  }

  if (hideDataVisuals) {
    return (
      <div className="space-y-3">
        {renderNotesAndPhotoBlock(false) || (
          <div className={`rounded-xl border border-dashed p-8 text-center text-xs ${mutedText}`}>
            Grafik & tabel otomatis disembunyikan untuk slide ini. Tambahkan catatan narasi atau foto melalui editor slide.
          </div>
        )}
      </div>
    );
  }

  // Computed shared KPIs
  const totalContract = data.boqItems.reduce((a, b) => a + b.totalPrice, 0);
  const totalRealized = data.boqItems.reduce((a, b) => a + b.realizedPrice, 0);
  const boqPct = totalContract > 0 ? (totalRealized / totalContract) * 100 : 0;
  const completedTasks = data.tasks.filter((t) => t.status === 'Selesai').length;
  const taskPct = data.tasks.length > 0 ? Math.round((completedTasks / data.tasks.length) * 100) : 0;

  switch (slideId) {
    case 'cover': {
      const totalOp =
        data.bopItems.reduce((a, b) => a + b.amount, 0) +
        data.logisticsLaborCosts.reduce((a, b) => a + b.amount, 0) +
        data.wageAdvances.reduce((a, b) => a + b.amount, 0);
      const directorySlides = selectedSlides.filter((id) => id !== 'cover');

      return (
        <div className="space-y-4">
          <div className="text-center py-2 space-y-1.5">
            {data.effectiveLogoDataUrl && (
              <div className="inline-flex items-center gap-2.5 bg-white border border-slate-200 rounded-xl px-3.5 py-1.5 shadow-xs mb-1">
                <img
                  src={data.effectiveLogoDataUrl}
                  alt={data.companyName}
                  className="h-8 w-auto object-contain"
                />
                <div className="text-left leading-tight">
                  <p className="text-[11px] font-extrabold tracking-tight text-slate-900">
                    {data.companyName}
                  </p>
                  <p className="text-[9px] font-medium text-slate-500">
                    {data.divisionName} · {data.scopeLabel}
                  </p>
                </div>
              </div>
            )}
            <h2 className={`text-xl lg:text-2xl font-extrabold tracking-tight ${titleText}`}>
              {displayTitle}
            </h2>
            <p className={`text-xs max-w-2xl mx-auto ${mutedText}`}>{displaySubtitle}</p>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              {
                label: 'Kontrak SPBJ',
                val: `${data.spbjList.length} SPBJ`,
                sub: `${data.spbjList.filter((s) => s.status === 'Aktif').length} Aktif · ${data.workPreparations.length} Persiapan`,
                color: accentColor,
              },
              {
                label: 'Nilai BOQ vs Realisasi',
                val: formatShortRp(totalContract),
                sub: `Realisasi ${formatShortRp(totalRealized)} (${boqPct.toFixed(1)}%)`,
                color: secondaryColor,
              },
              {
                label: 'BOP & Operasional',
                val: formatShortRp(totalOp),
                sub: `${data.operationalPmItems.length} Kas PM · ${data.bopItems.length} Voucher BOP`,
                color: '#059669',
              },
              {
                label: 'Peta, As-Built & Tim',
                val: `${data.mapPoints.length} Titik · ${data.asbuiltDrawings.length} Sheet`,
                sub: `${data.mandors.length} Mandor · ${data.manpowerList.length} Personel`,
                color: '#475569',
              },
            ].map((k, idx) => (
              <div key={idx} className={`rounded-xl border p-3 ${cardBg}`}>
                <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: k.color }}>
                  {k.label}
                </p>
                <p className={`text-base font-extrabold mt-0.5 tabular-nums ${titleText}`}>{k.val}</p>
                <p className={`text-[10px] mt-0.5 truncate ${mutedText}`}>{k.sub}</p>
              </div>
            ))}
          </div>

          <div className={`rounded-xl border p-3 ${subCardBg}`}>
            <div className="flex items-center justify-between mb-2">
              <p className={`text-[10px] font-bold uppercase tracking-wider ${mutedText}`}>
                Navigasi Cepat Menu Slide ({directorySlides.length} Slide Aktif — Klik untuk buka)
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {directorySlides.map((id, i) => {
                const meta = PRESENTATION_MENUS.find((m) => m.id === id);
                const label = meta ? meta.label : id.replace('custom_', 'Kustom ');
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => interactive.onJumpToSlide?.(id)}
                    className={`px-2 py-1 rounded-md border text-[10px] font-medium transition-colors cursor-pointer ${
                      isLight
                        ? 'bg-white border-slate-200 text-slate-700 hover:border-teal-500 hover:text-teal-700'
                        : 'bg-slate-800 border-slate-700 text-slate-200 hover:border-teal-400 hover:text-teal-300'
                    }`}
                  >
                    {i + 2}. {label}
                  </button>
                );
              })}
            </div>
          </div>

          {renderNotesAndPhotoBlock(true)}
        </div>
      );
    }

    case 'spbj': {
      const aktif = data.spbjList.filter((s) => s.status === 'Aktif').length;
      const mendekati = data.spbjList.filter((s) => s.status === 'Mendekati Expired').length;
      const expired = data.spbjList.filter((s) => s.status === 'Expired / Addendum').length;
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className={`lg:col-span-5 rounded-xl border p-3.5 ${cardBg}`}>
              <p className={`text-[11px] font-bold mb-2 ${titleText}`}>Status Kontrak SPBJ</p>
              <SvgDonutChart
                isLight={isLight}
                centerLabel="Total SPBJ"
                centerValue={`${data.spbjList.length}`}
                segments={[
                  { label: 'Aktif', value: aktif, color: '#059669' },
                  { label: 'Mendekati Expired', value: mendekati, color: '#D97706' },
                  { label: 'Expired / Addendum', value: expired, color: '#DC2626' },
                ]}
              />
            </div>
            <div className={`lg:col-span-7 rounded-xl border overflow-hidden ${cardBg}`}>
              <table className="w-full text-[11px]">
                <thead className={tableHeadBg}>
                  <tr>
                    <th className="text-left px-2.5 py-2 font-semibold">No. SPBJ / UP3</th>
                    <th className="text-left px-2.5 py-2 font-semibold">Nama Pekerjaan</th>
                    <th className="text-right px-2.5 py-2 font-semibold">Nilai</th>
                    <th className="text-center px-2.5 py-2 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${tableDivide}`}>
                  {data.spbjList.slice(0, 5).map((s) => (
                    <tr key={s.id}>
                      <td className={`px-2.5 py-1.5 font-semibold ${bodyText}`}>
                        <div>{s.spbjNumber}</div>
                        <div className={`text-[9px] font-normal ${mutedText}`}>{s.up3Name}</div>
                      </td>
                      <td className={`px-2.5 py-1.5 truncate max-w-[170px] ${bodyText}`}>{s.projectName}</td>
                      <td className={`px-2.5 py-1.5 text-right font-semibold tabular-nums ${titleText}`}>{s.contractValue}</td>
                      <td className="px-2.5 py-1.5 text-center">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                            s.status === 'Aktif'
                              ? 'bg-emerald-500/15 text-emerald-600'
                              : 'bg-amber-500/15 text-amber-600'
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {data.spbjList.length === 0 && (
                    <tr>
                      <td colSpan={4} className={`py-6 text-center ${mutedText}`}>Belum ada data SPBJ</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          {renderNotesAndPhotoBlock(true)}
        </div>
      );
    }

    case 'persiapan': {
      const ready = data.workPreparations.filter((w) => w.readinessStatus === 'Siap Mobilisasi' || w.readinessStatus === 'Sudah Berjalan').length;
      const prep = data.workPreparations.filter((w) => w.readinessStatus === 'Persiapan').length;
      const issue = data.workPreparations.filter((w) => w.readinessStatus === 'Terkendala MDU').length;
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className={`lg:col-span-5 rounded-xl border p-3.5 ${cardBg}`}>
              <p className={`text-[11px] font-bold mb-2 ${titleText}`}>Kesiapan Pekerjaan & MDU</p>
              <SvgDonutChart
                isLight={isLight}
                centerLabel="Paket Kerja"
                centerValue={`${data.workPreparations.length}`}
                segments={[
                  { label: 'Siap / Berjalan', value: ready, color: '#059669' },
                  { label: 'Tahap Persiapan', value: prep, color: '#0284C7' },
                  { label: 'Terkendala MDU', value: issue, color: '#DC2626' },
                ]}
              />
            </div>
            <div className={`lg:col-span-7 rounded-xl border overflow-hidden ${cardBg}`}>
              <table className="w-full text-[11px]">
                <thead className={tableHeadBg}>
                  <tr>
                    <th className="text-left px-2.5 py-2 font-semibold">Pekerjaan & Lokasi</th>
                    <th className="text-left px-2.5 py-2 font-semibold">Mandor</th>
                    <th className="text-left px-2.5 py-2 font-semibold">MDU</th>
                    <th className="text-center px-2.5 py-2 font-semibold">Kesiapan</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${tableDivide}`}>
                  {data.workPreparations.slice(0, 5).map((w) => (
                    <tr key={w.id}>
                      <td className={`px-2.5 py-1.5 ${bodyText}`}>
                        <div className="font-semibold truncate max-w-[175px]">{w.jobName}</div>
                        <div className={`text-[9px] ${mutedText}`}>{w.workLocation}</div>
                      </td>
                      <td className={`px-2.5 py-1.5 ${bodyText}`}>{w.mandorName || '-'}</td>
                      <td className={`px-2.5 py-1.5 text-[10px] ${mutedText}`}>{w.mduAvailability}</td>
                      <td className="px-2.5 py-1.5 text-center">
                        <span className="px-1.5 py-0.5 rounded bg-teal-500/15 text-teal-600 text-[9px] font-bold">
                          {w.readinessStatus}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {data.workPreparations.length === 0 && (
                    <tr>
                      <td colSpan={4} className={`py-6 text-center ${mutedText}`}>Belum ada daftar persiapan pekerjaan</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          {renderNotesAndPhotoBlock(true)}
        </div>
      );
    }

    case 'boq': {
      const byCat = new Map<string, { c: number; r: number }>();
      data.boqItems.forEach((b) => {
        const cur = byCat.get(b.category) || { c: 0, r: 0 };
        cur.c += b.totalPrice;
        cur.r += b.realizedPrice;
        byCat.set(b.category, cur);
      });
      const bars = Array.from(byCat.entries())
        .slice(0, 5)
        .map(([label, v]) => ({
          label,
          planned: v.c,
          actual: v.r,
          hint: `${v.c > 0 ? Math.round((v.r / v.c) * 100) : 0}% (${formatShortRp(v.r)})`,
        }));
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2.5">
            <div className={`rounded-xl border p-2.5 ${cardBg}`}>
              <p className={`text-[10px] font-bold uppercase ${mutedText}`}>Nilai Kontrak BOQ</p>
              <p className={`text-sm font-extrabold tabular-nums ${titleText}`}>{formatShortRp(totalContract)}</p>
            </div>
            <div className={`rounded-xl border p-2.5 ${cardBg}`}>
              <p className={`text-[10px] font-bold uppercase ${mutedText}`}>Nilai Realisasi</p>
              <p className="text-sm font-extrabold tabular-nums text-emerald-600">{formatShortRp(totalRealized)}</p>
            </div>
            <div className={`rounded-xl border p-2.5 ${cardBg}`}>
              <p className={`text-[10px] font-bold uppercase ${mutedText}`}>Serapan Anggaran</p>
              <p className="text-sm font-extrabold tabular-nums" style={{ color: accentColor }}>{boqPct.toFixed(1)}%</p>
            </div>
          </div>
          <div className={`rounded-xl border p-3.5 ${cardBg}`}>
            <SvgComparisonBars
              items={bars}
              isLight={isLight}
              plannedColor={secondaryColor}
              actualColor={accentColor}
              plannedLabel="Kontrak BOQ"
              actualLabel="Realisasi Lapangan"
            />
          </div>
          {renderNotesAndPhotoBlock(true)}
        </div>
      );
    }

    case 'perhitungan_manual': {
      const calc =
        data.manualJobCalculations.find((m) => m.id === interactive.selectedManualCalcId) ||
        data.manualJobCalculations[0];
      const itemContract = calc ? calc.items.reduce((a, b) => a + b.contractQty * b.unitPrice, 0) : 0;
      const contractVal = calc
        ? calc.contractMode === 'manual_override' && calc.manualContractValue > 0
          ? calc.manualContractValue
          : itemContract
        : 0;
      const installedVal = calc ? calc.items.reduce((a, b) => a + b.installedQty * b.unitPrice, 0) : 0;
      const dev = contractVal - installedVal;

      return (
        <div className="space-y-3">
          {data.manualJobCalculations.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {data.manualJobCalculations.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => interactive.onSelectManualCalcId(m.id)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold border transition-colors ${
                    calc?.id === m.id
                      ? 'bg-teal-600 text-white border-teal-600'
                      : isLight
                      ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      : 'bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                >
                  {m.jobName}
                </button>
              ))}
            </div>
          )}
          <div className="grid grid-cols-3 gap-2.5">
            <div className={`rounded-xl border p-2.5 ${cardBg}`}>
              <p className={`text-[10px] font-bold uppercase ${mutedText}`}>Nilai Kontrak</p>
              <p className={`text-sm font-extrabold tabular-nums ${titleText}`}>{formatShortRp(contractVal)}</p>
            </div>
            <div className={`rounded-xl border p-2.5 ${cardBg}`}>
              <p className={`text-[10px] font-bold uppercase ${mutedText}`}>Nilai Terpasang</p>
              <p className="text-sm font-extrabold tabular-nums text-sky-600">{formatShortRp(installedVal)}</p>
            </div>
            <div className={`rounded-xl border p-2.5 ${cardBg}`}>
              <p className={`text-[10px] font-bold uppercase ${mutedText}`}>Sisa / Surplus</p>
              <p className={`text-sm font-extrabold tabular-nums ${dev >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                {formatShortRp(dev)}
              </p>
            </div>
          </div>
          <div className={`rounded-xl border overflow-hidden ${cardBg}`}>
            <table className="w-full text-[11px]">
              <thead className={tableHeadBg}>
                <tr>
                  <th className="text-left px-2.5 py-2 font-semibold">Material / Item</th>
                  <th className="text-right px-2.5 py-2 font-semibold">Kontrak</th>
                  <th className="text-right px-2.5 py-2 font-semibold">Terpasang</th>
                  <th className="text-right px-2.5 py-2 font-semibold">Selisih</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${tableDivide}`}>
                {(calc?.items || []).slice(0, 6).map((it) => {
                  const s = it.contractQty - it.installedQty;
                  return (
                    <tr key={it.id}>
                      <td className={`px-2.5 py-1.5 font-medium ${bodyText}`}>{it.materialName}</td>
                      <td className={`px-2.5 py-1.5 text-right tabular-nums ${mutedText}`}>
                        {it.contractQty} {it.unit}
                      </td>
                      <td className={`px-2.5 py-1.5 text-right font-semibold tabular-nums ${titleText}`}>
                        {it.installedQty} {it.unit}
                      </td>
                      <td className={`px-2.5 py-1.5 text-right font-bold tabular-nums ${s >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {s >= 0 ? `+${s}` : s}
                      </td>
                    </tr>
                  );
                })}
                {(!calc || calc.items.length === 0) && (
                  <tr>
                    <td colSpan={4} className={`py-6 text-center ${mutedText}`}>Belum ada data perhitungan manual</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {renderNotesAndPhotoBlock(true)}
        </div>
      );
    }

    case 'alokasi_material': {
      const sheet =
        data.materialAllocations.find((s) => s.id === interactive.selectedAllocId) ||
        data.materialAllocations[0];
      return (
        <div className="space-y-3">
          {data.materialAllocations.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {data.materialAllocations.map((sh) => (
                <button
                  key={sh.id}
                  type="button"
                  onClick={() => interactive.onSelectAllocId(sh.id)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold border transition-colors ${
                    sheet?.id === sh.id
                      ? 'bg-teal-600 text-white border-teal-600'
                      : isLight
                      ? 'bg-white border-slate-200 text-slate-700'
                      : 'bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                >
                  {sh.title}
                </button>
              ))}
            </div>
          )}
          <div className={`rounded-xl border overflow-hidden ${cardBg}`}>
            <table className="w-full text-[11px]">
              <thead className={tableHeadBg}>
                <tr>
                  <th className="text-left px-2.5 py-2 font-semibold">Kategori</th>
                  <th className="text-left px-2.5 py-2 font-semibold">Material</th>
                  <th className="text-center px-2.5 py-2 font-semibold">Sat</th>
                  <th className="text-right px-2.5 py-2 font-semibold">Total Alokasi</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${tableDivide}`}>
                {(sheet?.rows || []).slice(0, 6).map((row) => {
                  const siteSum = Object.values(row.rabValues || {}).reduce((a, b) => a + Number(b || 0), 0);
                  const total = row.manualGrandTotal ?? siteSum;
                  return (
                    <tr key={row.id}>
                      <td className="px-2.5 py-1.5 font-semibold text-teal-600">{row.category}</td>
                      <td className={`px-2.5 py-1.5 ${bodyText}`}>{row.materialName}</td>
                      <td className={`px-2.5 py-1.5 text-center ${mutedText}`}>{row.unit}</td>
                      <td className={`px-2.5 py-1.5 text-right font-bold tabular-nums ${titleText}`}>
                        {total.toLocaleString('id-ID')}
                      </td>
                    </tr>
                  );
                })}
                {(!sheet || sheet.rows.length === 0) && (
                  <tr>
                    <td colSpan={4} className={`py-6 text-center ${mutedText}`}>Belum ada matriks alokasi material</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {renderNotesAndPhotoBlock(true)}
        </div>
      );
    }

    case 'pengambilan_material': {
      const kCount = data.materialPickups.filter((p) => p.docCategory === 'KODE 1-7').length;
      const tCount = data.materialPickups.filter((p) => p.docCategory === 'TUG 1-10').length;
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className={`lg:col-span-5 rounded-xl border p-3.5 ${cardBg}`}>
              <p className={`text-[11px] font-bold mb-2 ${titleText}`}>Kategori Bon Gudang</p>
              <SvgDonutChart
                isLight={isLight}
                centerLabel="Dokumen"
                centerValue={`${data.materialPickups.length}`}
                segments={[
                  { label: 'KODE 1-7', value: kCount, color: '#0284C7' },
                  { label: 'TUG 1-10', value: tCount, color: '#0F766E' },
                ]}
              />
            </div>
            <div className={`lg:col-span-7 rounded-xl border overflow-hidden ${cardBg}`}>
              <table className="w-full text-[11px]">
                <thead className={tableHeadBg}>
                  <tr>
                    <th className="text-left px-2.5 py-2 font-semibold">No. Dokumen</th>
                    <th className="text-left px-2.5 py-2 font-semibold">Gudang & Lokasi</th>
                    <th className="text-left px-2.5 py-2 font-semibold">Penerima</th>
                    <th className="text-right px-2.5 py-2 font-semibold">Item</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${tableDivide}`}>
                  {data.materialPickups.slice(0, 5).map((p) => (
                    <tr key={p.id}>
                      <td className={`px-2.5 py-1.5 font-semibold ${bodyText}`}>
                        <div>{p.docCode} · {p.documentNumber}</div>
                        <div className={`text-[9px] font-normal ${mutedText}`}>{p.pickupDate}</div>
                      </td>
                      <td className={`px-2.5 py-1.5 ${bodyText}`}>
                        <div>{p.warehouseName}</div>
                        <div className={`text-[9px] ${mutedText}`}>{p.locationName}</div>
                      </td>
                      <td className={`px-2.5 py-1.5 ${bodyText}`}>{p.receiverName}</td>
                      <td className={`px-2.5 py-1.5 text-right font-bold tabular-nums ${titleText}`}>{p.items.length}</td>
                    </tr>
                  ))}
                  {data.materialPickups.length === 0 && (
                    <tr>
                      <td colSpan={4} className={`py-6 text-center ${mutedText}`}>Belum ada catatan pengambilan material</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          {renderNotesAndPhotoBlock(true)}
        </div>
      );
    }

    case 'file_material': {
      const pdfs = data.materialFiles.filter((f) => f.fileType === 'pdf').length;
      const imgs = data.materialFiles.filter((f) => f.fileType === 'jpg').length;
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className={`lg:col-span-5 rounded-xl border p-3.5 ${cardBg}`}>
              <p className={`text-[11px] font-bold mb-2 ${titleText}`}>Format Arsip Material</p>
              <SvgDonutChart
                isLight={isLight}
                centerLabel="Total File"
                centerValue={`${data.materialFiles.length}`}
                segments={[
                  { label: 'Dokumen PDF', value: pdfs, color: '#DC2626' },
                  { label: 'Foto / JPG', value: imgs, color: '#0284C7' },
                ]}
              />
            </div>
            <div className={`lg:col-span-7 rounded-xl border overflow-hidden ${cardBg}`}>
              <table className="w-full text-[11px]">
                <thead className={tableHeadBg}>
                  <tr>
                    <th className="text-left px-2.5 py-2 font-semibold">Judul Dokumen</th>
                    <th className="text-left px-2.5 py-2 font-semibold">Kategori</th>
                    <th className="text-center px-2.5 py-2 font-semibold">Tipe</th>
                    <th className="text-right px-2.5 py-2 font-semibold">Tanggal</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${tableDivide}`}>
                  {data.materialFiles.slice(0, 5).map((f) => (
                    <tr key={f.id}>
                      <td className={`px-2.5 py-1.5 font-medium truncate max-w-[160px] ${bodyText}`}>{f.title}</td>
                      <td className={`px-2.5 py-1.5 text-[10px] ${mutedText}`}>{f.category}</td>
                      <td className="px-2.5 py-1.5 text-center uppercase font-bold text-[9px] text-teal-600">{f.fileType}</td>
                      <td className={`px-2.5 py-1.5 text-right tabular-nums ${mutedText}`}>{f.uploadedDate}</td>
                    </tr>
                  ))}
                  {data.materialFiles.length === 0 && (
                    <tr>
                      <td colSpan={4} className={`py-6 text-center ${mutedText}`}>Belum ada arsip file material</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          {renderNotesAndPhotoBlock(true)}
        </div>
      );
    }

    case 'alat_kerja': {
      const ready = data.equipment.filter((e) => e.status === 'Siap Pakai').length;
      const inUse = data.equipment.filter((e) => e.status === 'Sedang Digunakan').length;
      const maint = data.equipment.filter((e) => e.status === 'Jadwal Kalibrasi' || e.status === 'Perbaikan').length;
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className={`lg:col-span-5 rounded-xl border p-3.5 ${cardBg}`}>
              <p className={`text-[11px] font-bold mb-2 ${titleText}`}>Status Inventaris Alat Kerja</p>
              <SvgDonutChart
                isLight={isLight}
                centerLabel="Total Alat"
                centerValue={`${data.equipment.length}`}
                segments={[
                  { label: 'Siap Pakai', value: ready, color: '#059669' },
                  { label: 'Sedang Digunakan', value: inUse, color: '#0284C7' },
                  { label: 'Kalibrasi / Servis', value: maint, color: '#D97706' },
                ]}
              />
            </div>
            <div className={`lg:col-span-7 rounded-xl border overflow-hidden ${cardBg}`}>
              <table className="w-full text-[11px]">
                <thead className={tableHeadBg}>
                  <tr>
                    <th className="text-left px-2.5 py-2 font-semibold">Kode / Nama Alat</th>
                    <th className="text-left px-2.5 py-2 font-semibold">Kalibrasi Berikut</th>
                    <th className="text-center px-2.5 py-2 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${tableDivide}`}>
                  {data.equipment.slice(0, 5).map((eq) => (
                    <tr key={eq.id}>
                      <td className={`px-2.5 py-1.5 ${bodyText}`}>
                        <div className="font-semibold">{eq.name}</div>
                        <div className={`text-[9px] ${mutedText}`}>{eq.code} · {eq.category}</div>
                      </td>
                      <td className={`px-2.5 py-1.5 tabular-nums ${mutedText}`}>{eq.nextCalibration}</td>
                      <td className="px-2.5 py-1.5 text-center">
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 text-[9px] font-bold">
                          {eq.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          {renderNotesAndPhotoBlock(true)}
        </div>
      );
    }

    case 'monitoring_apd': {
      const verified = data.workers.filter((w) => w.ppeVerified).length;
      const unverified = Math.max(0, data.workers.length - verified);
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className={`lg:col-span-5 rounded-xl border p-3.5 ${cardBg}`}>
              <p className={`text-[11px] font-bold mb-2 ${titleText}`}>Verifikasi Kepatuhan APD</p>
              <SvgDonutChart
                isLight={isLight}
                centerLabel="Personel"
                centerValue={`${data.workers.length}`}
                segments={[
                  { label: 'APD Terverifikasi', value: verified, color: '#059669' },
                  { label: 'Belum Terverifikasi', value: unverified, color: '#D97706' },
                ]}
              />
            </div>
            <div className={`lg:col-span-7 rounded-xl border overflow-hidden ${cardBg}`}>
              <table className="w-full text-[11px]">
                <thead className={tableHeadBg}>
                  <tr>
                    <th className="text-left px-2.5 py-2 font-semibold">Teknisi</th>
                    <th className="text-left px-2.5 py-2 font-semibold">Keahlian / Shift</th>
                    <th className="text-center px-2.5 py-2 font-semibold">APD</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${tableDivide}`}>
                  {data.attendanceLog.length > 0
                    ? data.attendanceLog.slice(0, 5).map((att) => (
                        <tr key={att.id}>
                          <td className={`px-2.5 py-1.5 font-medium ${bodyText}`}>{att.workerName}</td>
                          <td className={`px-2.5 py-1.5 text-[10px] ${mutedText}`}>{att.shiftType}</td>
                          <td className="px-2.5 py-1.5 text-center font-bold text-emerald-600">
                            {Object.values(att.ppeChecked).filter(Boolean).length}/5 Item
                          </td>
                        </tr>
                      ))
                    : data.workers.slice(0, 5).map((w) => (
                        <tr key={w.id}>
                          <td className={`px-2.5 py-1.5 font-medium ${bodyText}`}>{w.name}</td>
                          <td className={`px-2.5 py-1.5 text-[10px] ${mutedText}`}>{w.role}</td>
                          <td className="px-2.5 py-1.5 text-center font-bold text-[10px]">
                            <span className={w.ppeVerified ? 'text-emerald-600' : 'text-amber-600'}>
                              {w.ppeVerified ? 'Lengkap' : 'Perlu Cek'}
                            </span>
                          </td>
                        </tr>
                      ))}
                </tbody>
              </table>
            </div>
          </div>
          {renderNotesAndPhotoBlock(true)}
        </div>
      );
    }

    case 'material_mdu':
    case 'material_nonmdu': {
      const list = slideId === 'material_mdu' ? data.mduMaterials : data.nonMduMaterials;
      const catCounts = new Map<string, number>();
      list.forEach((m) => catCounts.set(m.category, (catCounts.get(m.category) || 0) + 1));
      const palette = ['#0284C7', '#0F766E', '#059669', '#D97706', '#4F46E5'];
      const segs = Array.from(catCounts.entries())
        .slice(0, 5)
        .map(([label, value], i) => ({ label, value, color: palette[i % palette.length] }));

      return (
        <div className="space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className={`lg:col-span-5 rounded-xl border p-3.5 ${cardBg}`}>
              <p className={`text-[11px] font-bold mb-2 ${titleText}`}>
                Komposisi Kategori ({list.length} Item)
              </p>
              <SvgDonutChart
                isLight={isLight}
                centerLabel="Total SKU"
                centerValue={`${list.length}`}
                segments={segs.length ? segs : [{ label: 'Kosong', value: 1, color: '#94A3B8' }]}
              />
            </div>
            <div className={`lg:col-span-7 rounded-xl border overflow-hidden ${cardBg}`}>
              <table className="w-full text-[11px]">
                <thead className={tableHeadBg}>
                  <tr>
                    <th className="text-left px-2.5 py-2 font-semibold">Kategori</th>
                    <th className="text-left px-2.5 py-2 font-semibold">Uraian Material</th>
                    <th className="text-right px-2.5 py-2 font-semibold">Volume</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${tableDivide}`}>
                  {list.slice(0, 6).map((m) => (
                    <tr key={m.id}>
                      <td className="px-2.5 py-1.5 font-semibold text-teal-600">{m.category}</td>
                      <td className={`px-2.5 py-1.5 ${bodyText}`}>{m.material}</td>
                      <td className={`px-2.5 py-1.5 text-right font-bold tabular-nums ${titleText}`}>
                        {m.quantity} {m.unit}
                      </td>
                    </tr>
                  ))}
                  {list.length === 0 && (
                    <tr>
                      <td colSpan={3} className={`py-6 text-center ${mutedText}`}>Belum ada item material</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          {renderNotesAndPhotoBlock(true)}
        </div>
      );
    }

    case 'material_bongkar': {
      const baik = data.bongkarMaterials.filter((b) => b.condition === 'Baik / Layak Pakai').length;
      const perbaikan = data.bongkarMaterials.filter((b) => b.condition === 'Perlu Perbaikan').length;
      const scrap = data.bongkarMaterials.filter((b) => b.condition === 'Rusak / Scrap').length;
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className={`lg:col-span-5 rounded-xl border p-3.5 ${cardBg}`}>
              <p className={`text-[11px] font-bold mb-2 ${titleText}`}>Kelayakan Material Bongkaran</p>
              <SvgDonutChart
                isLight={isLight}
                centerLabel="Total Item"
                centerValue={`${data.bongkarMaterials.length}`}
                segments={[
                  { label: 'Layak Pakai', value: baik, color: '#059669' },
                  { label: 'Perlu Perbaikan', value: perbaikan, color: '#D97706' },
                  { label: 'Rusak / Scrap', value: scrap, color: '#DC2626' },
                ]}
              />
            </div>
            <div className={`lg:col-span-7 rounded-xl border overflow-hidden ${cardBg}`}>
              <table className="w-full text-[11px]">
                <thead className={tableHeadBg}>
                  <tr>
                    <th className="text-left px-2.5 py-2 font-semibold">Material Bongkar</th>
                    <th className="text-left px-2.5 py-2 font-semibold">Gudang</th>
                    <th className="text-right px-2.5 py-2 font-semibold">Qty</th>
                    <th className="text-center px-2.5 py-2 font-semibold">Kondisi</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${tableDivide}`}>
                  {data.bongkarMaterials.slice(0, 5).map((b) => (
                    <tr key={b.id}>
                      <td className={`px-2.5 py-1.5 font-medium ${bodyText}`}>{b.materialName}</td>
                      <td className={`px-2.5 py-1.5 text-[10px] ${mutedText}`}>{b.warehouseLocation}</td>
                      <td className={`px-2.5 py-1.5 text-right font-bold tabular-nums ${titleText}`}>
                        {b.volumeBongkar} {b.unit}
                      </td>
                      <td className="px-2.5 py-1.5 text-center text-[9px] font-bold text-teal-600">{b.condition}</td>
                    </tr>
                  ))}
                  {data.bongkarMaterials.length === 0 && (
                    <tr>
                      <td colSpan={4} className={`py-6 text-center ${mutedText}`}>Belum ada data material bongkar</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          {renderNotesAndPhotoBlock(true)}
        </div>
      );
    }

    case 'mandor': {
      const onSite = data.mandors.filter((m) => m.status === 'Aktif On-Site').length;
      const standby = data.mandors.filter((m) => m.status !== 'Aktif On-Site').length;
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className={`lg:col-span-5 rounded-xl border p-3.5 ${cardBg}`}>
              <p className={`text-[11px] font-bold mb-2 ${titleText}`}>
                Mandor ({data.mandors.length}) & Man Power ({data.manpowerList.length})
              </p>
              <SvgDonutChart
                isLight={isLight}
                centerLabel="Mandor"
                centerValue={`${data.mandors.length}`}
                segments={[
                  { label: 'Aktif On-Site', value: onSite, color: '#059669' },
                  { label: 'Standby / Pindah', value: standby, color: '#D97706' },
                ]}
              />
            </div>
            <div className={`lg:col-span-7 rounded-xl border overflow-hidden ${cardBg}`}>
              <table className="w-full text-[11px]">
                <thead className={tableHeadBg}>
                  <tr>
                    <th className="text-left px-2.5 py-2 font-semibold">Nama Mandor / Vendor</th>
                    <th className="text-left px-2.5 py-2 font-semibold">Lokasi Kerja</th>
                    <th className="text-right px-2.5 py-2 font-semibold">Anggota</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${tableDivide}`}>
                  {data.mandors.slice(0, 5).map((m) => (
                    <tr key={m.id}>
                      <td className={`px-2.5 py-1.5 ${bodyText}`}>
                        <div className="font-semibold">{m.name}</div>
                        <div className={`text-[9px] ${mutedText}`}>{m.subcontractorTeam}</div>
                      </td>
                      <td className={`px-2.5 py-1.5 text-[10px] ${mutedText}`}>{m.workLocation}</td>
                      <td className={`px-2.5 py-1.5 text-right font-bold tabular-nums ${titleText}`}>{m.workerCount} Org</td>
                    </tr>
                  ))}
                  {data.mandors.length === 0 && (
                    <tr>
                      <td colSpan={3} className={`py-6 text-center ${mutedText}`}>Belum ada data mandor</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          {renderNotesAndPhotoBlock(true)}
        </div>
      );
    }

    case 'bop_angkutan':
    case 'bop_buruh': {
      const targetType = slideId === 'bop_angkutan' ? 'Angkutan' : 'Buruh';
      const rows = data.logisticsLaborCosts.filter((c) => c.type === targetType);
      const total = rows.reduce((a, b) => a + b.amount, 0);
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className={`rounded-xl border p-3 ${cardBg}`}>
              <p className={`text-[10px] font-bold uppercase ${mutedText}`}>Total Biaya {targetType}</p>
              <p className="text-base font-extrabold tabular-nums text-teal-600">{formatRupiah(total)}</p>
            </div>
            <div className={`rounded-xl border p-3 ${cardBg}`}>
              <p className={`text-[10px] font-bold uppercase ${mutedText}`}>Jumlah Transaksi</p>
              <p className={`text-base font-extrabold tabular-nums ${titleText}`}>{rows.length} Record</p>
            </div>
          </div>
          <div className={`rounded-xl border overflow-hidden ${cardBg}`}>
            <table className="w-full text-[11px]">
              <thead className={tableHeadBg}>
                <tr>
                  <th className="text-left px-2.5 py-2 font-semibold">Tanggal</th>
                  <th className="text-left px-2.5 py-2 font-semibold">Kategori & Uraian</th>
                  <th className="text-right px-2.5 py-2 font-semibold">Biaya</th>
                  <th className="text-center px-2.5 py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${tableDivide}`}>
                {rows.slice(0, 6).map((c) => (
                  <tr key={c.id}>
                    <td className={`px-2.5 py-1.5 tabular-nums ${mutedText}`}>{c.date}</td>
                    <td className={`px-2.5 py-1.5 ${bodyText}`}>
                      <div className="font-semibold">{c.category}</div>
                      <div className={`text-[9px] truncate max-w-[220px] ${mutedText}`}>{c.description}</div>
                    </td>
                    <td className={`px-2.5 py-1.5 text-right font-bold tabular-nums ${titleText}`}>{formatRupiah(c.amount)}</td>
                    <td className="px-2.5 py-1.5 text-center text-[9px] font-bold text-emerald-600">{c.status}</td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={4} className={`py-6 text-center ${mutedText}`}>Belum ada data biaya {targetType.toLowerCase()}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {renderNotesAndPhotoBlock(true)}
        </div>
      );
    }

    case 'bop_panjar': {
      const total = data.wageAdvances.reduce((a, b) => a + b.amount, 0);
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className={`rounded-xl border p-3 ${cardBg}`}>
              <p className={`text-[10px] font-bold uppercase ${mutedText}`}>Total Panjar Mandor</p>
              <p className="text-base font-extrabold tabular-nums text-sky-600">{formatRupiah(total)}</p>
            </div>
            <div className={`rounded-xl border p-3 ${cardBg}`}>
              <p className={`text-[10px] font-bold uppercase ${mutedText}`}>Pengajuan Terdaftar</p>
              <p className={`text-base font-extrabold tabular-nums ${titleText}`}>{data.wageAdvances.length} Panjar</p>
            </div>
          </div>
          <div className={`rounded-xl border overflow-hidden ${cardBg}`}>
            <table className="w-full text-[11px]">
              <thead className={tableHeadBg}>
                <tr>
                  <th className="text-left px-2.5 py-2 font-semibold">Tanggal</th>
                  <th className="text-left px-2.5 py-2 font-semibold">Mandor & Keterangan</th>
                  <th className="text-right px-2.5 py-2 font-semibold">Nominal</th>
                  <th className="text-center px-2.5 py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${tableDivide}`}>
                {data.wageAdvances.slice(0, 6).map((w) => (
                  <tr key={w.id}>
                    <td className={`px-2.5 py-1.5 tabular-nums ${mutedText}`}>{w.date}</td>
                    <td className={`px-2.5 py-1.5 ${bodyText}`}>
                      <div className="font-semibold">{w.mandorName}</div>
                      <div className={`text-[9px] truncate max-w-[210px] ${mutedText}`}>{w.description}</div>
                    </td>
                    <td className={`px-2.5 py-1.5 text-right font-bold tabular-nums ${titleText}`}>{formatRupiah(w.amount)}</td>
                    <td className="px-2.5 py-1.5 text-center text-[9px] font-bold text-teal-600">{w.status}</td>
                  </tr>
                ))}
                {data.wageAdvances.length === 0 && (
                  <tr>
                    <td colSpan={4} className={`py-6 text-center ${mutedText}`}>Belum ada data panjar mandor</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {renderNotesAndPhotoBlock(true)}
        </div>
      );
    }

    case 'bop_operasional': {
      const total = data.bopItems.reduce((a, b) => a + b.amount, 0);
      const byCat = new Map<string, number>();
      data.bopItems.forEach((b) => byCat.set(b.category, (byCat.get(b.category) || 0) + b.amount));
      const cols = ['#0284C7', '#0F766E', '#059669', '#D97706', '#64748B'];
      const segs = Array.from(byCat.entries())
        .slice(0, 5)
        .map(([label, value], i) => ({ label, value, color: cols[i % cols.length] }));

      return (
        <div className="space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className={`lg:col-span-5 rounded-xl border p-3.5 ${cardBg}`}>
              <p className={`text-[11px] font-bold mb-2 ${titleText}`}>Komposisi BOP ({formatShortRp(total)})</p>
              <SvgDonutChart
                isLight={isLight}
                centerLabel="Voucher"
                centerValue={`${data.bopItems.length}`}
                segments={segs.length ? segs : [{ label: 'Belum ada', value: 1, color: '#94A3B8' }]}
              />
            </div>
            <div className={`lg:col-span-7 rounded-xl border overflow-hidden ${cardBg}`}>
              <table className="w-full text-[11px]">
                <thead className={tableHeadBg}>
                  <tr>
                    <th className="text-left px-2.5 py-2 font-semibold">Voucher / Tanggal</th>
                    <th className="text-left px-2.5 py-2 font-semibold">Uraian Biaya</th>
                    <th className="text-right px-2.5 py-2 font-semibold">Nominal</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${tableDivide}`}>
                  {data.bopItems.slice(0, 5).map((b) => (
                    <tr key={b.id}>
                      <td className={`px-2.5 py-1.5 ${bodyText}`}>
                        <div className="font-semibold">{b.voucherNumber}</div>
                        <div className={`text-[9px] ${mutedText}`}>{b.date}</div>
                      </td>
                      <td className={`px-2.5 py-1.5 truncate max-w-[180px] ${bodyText}`}>{b.description}</td>
                      <td className={`px-2.5 py-1.5 text-right font-bold tabular-nums ${titleText}`}>{formatRupiah(b.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          {renderNotesAndPhotoBlock(true)}
        </div>
      );
    }

    case 'bop_sewa_mobil': {
      const monthlyTotal = data.leaseVehicles.reduce((a, b) => a + b.monthlyRate, 0);
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className={`rounded-xl border p-3 ${cardBg}`}>
              <p className={`text-[10px] font-bold uppercase ${mutedText}`}>Total Tarif Sewa / Bulan</p>
              <p className="text-base font-extrabold tabular-nums text-teal-600">{formatRupiah(monthlyTotal)}</p>
            </div>
            <div className={`rounded-xl border p-3 ${cardBg}`}>
              <p className={`text-[10px] font-bold uppercase ${mutedText}`}>Unit Sewa Terdaftar</p>
              <p className={`text-base font-extrabold tabular-nums ${titleText}`}>{data.leaseVehicles.length} Unit</p>
            </div>
          </div>
          <div className={`rounded-xl border overflow-hidden ${cardBg}`}>
            <table className="w-full text-[11px]">
              <thead className={tableHeadBg}>
                <tr>
                  <th className="text-left px-2.5 py-2 font-semibold">Plat / Jenis Unit</th>
                  <th className="text-left px-2.5 py-2 font-semibold">Vendor & Site</th>
                  <th className="text-right px-2.5 py-2 font-semibold">Tarif/Bulan</th>
                  <th className="text-center px-2.5 py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${tableDivide}`}>
                {data.leaseVehicles.slice(0, 5).map((v) => (
                  <tr key={v.id}>
                    <td className={`px-2.5 py-1.5 ${bodyText}`}>
                      <div className="font-bold">{v.plateNumber}</div>
                      <div className={`text-[9px] ${mutedText}`}>{v.vehicleType}</div>
                    </td>
                    <td className={`px-2.5 py-1.5 ${bodyText}`}>
                      <div>{v.vendorName}</div>
                      <div className={`text-[9px] ${mutedText}`}>{v.assignedSite}</div>
                    </td>
                    <td className={`px-2.5 py-1.5 text-right font-bold tabular-nums ${titleText}`}>{formatRupiah(v.monthlyRate)}</td>
                    <td className="px-2.5 py-1.5 text-center text-[9px] font-bold text-emerald-600">{v.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {renderNotesAndPhotoBlock(true)}
        </div>
      );
    }

    case 'operasional_pm': {
      const totalDebet = data.operationalPmItems.filter((i) => i.type === 'Debet').reduce((a, b) => a + b.amount, 0);
      const totalKredit = data.operationalPmItems.filter((i) => i.type === 'Kredit').reduce((a, b) => a + b.amount, 0);
      const saldo = totalDebet - totalKredit;

      const byMonth = new Map<string, { d: number; k: number }>();
      data.operationalPmItems.forEach((it) => {
        const key = (it.date || '').slice(0, 7) || 'Lainnya';
        const cur = byMonth.get(key) || { d: 0, k: 0 };
        if (it.type === 'Debet') cur.d += it.amount;
        else cur.k += it.amount;
        byMonth.set(key, cur);
      });
      const bars = Array.from(byMonth.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-5)
        .map(([m, v]) => ({
          label: m,
          planned: v.d,
          actual: v.k,
          hint: `Masuk ${formatShortRp(v.d)} · Keluar ${formatShortRp(v.k)}`,
        }));

      return (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2.5">
            <div className={`rounded-xl border p-2.5 ${cardBg}`}>
              <p className={`text-[10px] font-bold uppercase ${mutedText}`}>Total Debet (Masuk)</p>
              <p className="text-sm font-extrabold tabular-nums text-sky-600">{formatRupiah(totalDebet)}</p>
            </div>
            <div className={`rounded-xl border p-2.5 ${cardBg}`}>
              <p className={`text-[10px] font-bold uppercase ${mutedText}`}>Total Kredit (Keluar)</p>
              <p className="text-sm font-extrabold tabular-nums text-rose-600">{formatRupiah(totalKredit)}</p>
            </div>
            <div className={`rounded-xl border p-2.5 ${cardBg}`}>
              <p className={`text-[10px] font-bold uppercase ${mutedText}`}>Saldo Kas PM</p>
              <p className={`text-sm font-extrabold tabular-nums ${saldo >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                {formatRupiah(saldo)}
              </p>
            </div>
          </div>
          {bars.length > 0 && (
            <div className={`rounded-xl border p-3.5 ${cardBg}`}>
              <p className={`text-[11px] font-bold mb-2 ${titleText}`}>Grafik Operasional Bulanan (Debet vs Kredit)</p>
              <SvgComparisonBars
                items={bars}
                isLight={isLight}
                plannedColor="#0284C7"
                actualColor="#0F766E"
                plannedLabel="Kas Masuk (Debet)"
                actualLabel="Pengeluaran (Kredit)"
              />
            </div>
          )}
          {renderNotesAndPhotoBlock(true)}
        </div>
      );
    }

    case 'monitoring_realisasi': {
      const activeSheet =
        data.workRealizations.find((r) => r.id === interactive.selectedRealizationId) ||
        data.workRealizations[0];
      const inProgress = data.tasks.filter((t) => t.status === 'Dalam Proses').length;
      const waiting = data.tasks.filter((t) => t.status === 'Menunggu Inspeksi K3' || t.status === 'Belum Mulai').length;
      return (
        <div className="space-y-3">
          {data.workRealizations.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {data.workRealizations.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => interactive.onSelectRealizationId(r.id)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold border transition-colors ${
                    activeSheet?.id === r.id
                      ? 'bg-teal-600 text-white border-teal-600'
                      : isLight
                      ? 'bg-white border-slate-200 text-slate-700'
                      : 'bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                >
                  {r.title}
                </button>
              ))}
            </div>
          )}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className={`lg:col-span-5 rounded-xl border p-3.5 ${cardBg}`}>
              <p className={`text-[11px] font-bold mb-2 ${titleText}`}>Status Tugas Lapangan ({taskPct}%)</p>
              <SvgDonutChart
                isLight={isLight}
                centerLabel="Tugas"
                centerValue={`${data.tasks.length}`}
                segments={[
                  { label: 'Selesai', value: completedTasks, color: '#059669' },
                  { label: 'Dalam Proses', value: inProgress, color: '#0284C7' },
                  { label: 'Belum / Inspeksi K3', value: waiting, color: '#D97706' },
                ]}
              />
            </div>
            <div className={`lg:col-span-7 rounded-xl border overflow-hidden ${cardBg}`}>
              <table className="w-full text-[11px]">
                <thead className={tableHeadBg}>
                  <tr>
                    <th className="text-left px-2.5 py-2 font-semibold">Uraian Realisasi</th>
                    <th className="text-right px-2.5 py-2 font-semibold">Rencana</th>
                    <th className="text-right px-2.5 py-2 font-semibold">Realisasi</th>
                    <th className="text-right px-2.5 py-2 font-semibold">%</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${tableDivide}`}>
                  {(activeSheet?.rows || []).slice(0, 5).map((row) => {
                    const pct = row.plannedVolume > 0 ? (row.realizedVolume / row.plannedVolume) * 100 : 0;
                    return (
                      <tr key={row.id}>
                        <td className={`px-2.5 py-1.5 font-medium ${bodyText}`}>{row.description}</td>
                        <td className={`px-2.5 py-1.5 text-right tabular-nums ${mutedText}`}>
                          {row.plannedVolume} {row.unit}
                        </td>
                        <td className={`px-2.5 py-1.5 text-right font-bold tabular-nums ${titleText}`}>
                          {row.realizedVolume} {row.unit}
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-bold text-teal-600 tabular-nums">
                          {pct.toFixed(1)}%
                        </td>
                      </tr>
                    );
                  })}
                  {(!activeSheet || activeSheet.rows.length === 0) && (
                    <tr>
                      <td colSpan={4} className={`py-6 text-center ${mutedText}`}>Belum ada lembar realisasi fisik</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          {renderNotesAndPhotoBlock(true)}
        </div>
      );
    }

    case 'monitoring_kurva_s': {
      const proj =
        data.sCurveProjects.find((s) => s.id === interactive.selectedSCurveId) ||
        data.sCurveProjects[0];
      return (
        <div className="space-y-3">
          {data.sCurveProjects.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {data.sCurveProjects.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => interactive.onSelectSCurveId(p.id)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold border transition-colors ${
                    proj?.id === p.id
                      ? 'bg-teal-600 text-white border-teal-600'
                      : isLight
                      ? 'bg-white border-slate-200 text-slate-700'
                      : 'bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                >
                  {p.title}
                </button>
              ))}
            </div>
          )}
          <div className={`rounded-xl border p-3.5 ${cardBg}`}>
            {proj ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div>
                    <p className={`text-xs font-bold ${titleText}`}>{proj.title}</p>
                    <p className={`text-[10px] ${mutedText}`}>
                      {proj.spbjNumber || '-'} · {proj.locationName || proj.up3Name || '-'} · Minggu ke-{proj.currentWeek} / {proj.totalWeeks}
                    </p>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${isLight ? 'bg-slate-100 text-slate-700' : 'bg-slate-800 text-slate-200'}`}>
                    {proj.items.length} Item Pekerjaan
                  </span>
                </div>
                <SvgSCurveChart
                  project={proj}
                  isLight={isLight}
                  plannedColor={secondaryColor}
                  actualColor={accentColor}
                />
              </>
            ) : (
              <div className={`py-8 text-center text-xs ${mutedText}`}>Belum ada proyek Kurva S tersimpan</div>
            )}
          </div>
          {renderNotesAndPhotoBlock(true)}
        </div>
      );
    }

    case 'monitoring_timeline': {
      const done = data.planItems.filter((p) => p.status === 'Selesai').length;
      const pending = data.planItems.filter((p) => p.status === 'Rencana').length;
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className={`lg:col-span-5 rounded-xl border p-3.5 ${cardBg}`}>
              <p className={`text-[11px] font-bold mb-2 ${titleText}`}>Progres Agenda Timeline</p>
              <SvgDonutChart
                isLight={isLight}
                centerLabel="Agenda"
                centerValue={`${data.planItems.length}`}
                segments={[
                  { label: 'Selesai', value: done, color: '#059669' },
                  { label: 'Terjadwal', value: pending, color: '#0284C7' },
                ]}
              />
            </div>
            <div className={`lg:col-span-7 rounded-xl border overflow-hidden ${cardBg}`}>
              <table className="w-full text-[11px]">
                <thead className={tableHeadBg}>
                  <tr>
                    <th className="text-left px-2.5 py-2 font-semibold">Tanggal</th>
                    <th className="text-left px-2.5 py-2 font-semibold">Proyek & Kegiatan</th>
                    <th className="text-center px-2.5 py-2 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${tableDivide}`}>
                  {data.planItems.slice(0, 6).map((pl) => (
                    <tr key={pl.id}>
                      <td className={`px-2.5 py-1.5 tabular-nums ${mutedText}`}>{pl.date}</td>
                      <td className={`px-2.5 py-1.5 ${bodyText}`}>
                        <div className="font-semibold truncate max-w-[200px]">{pl.description}</div>
                        <div className={`text-[9px] ${mutedText}`}>{pl.projectName}</div>
                      </td>
                      <td className="px-2.5 py-1.5 text-center">
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${pl.status === 'Selesai' ? 'bg-emerald-500/15 text-emerald-600' : 'bg-sky-500/15 text-sky-600'}`}>
                          {pl.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {data.planItems.length === 0 && (
                    <tr>
                      <td colSpan={3} className={`py-6 text-center ${mutedText}`}>Belum ada jadwal timeline pekerjaan</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          {renderNotesAndPhotoBlock(true)}
        </div>
      );
    }

    case 'map_maker': {
      const totalDist = data.mapTracks.reduce((a, b) => a + b.distanceMeters, 0);
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className={`lg:col-span-6 rounded-xl border p-3 ${cardBg}`}>
              <p className={`text-[11px] font-bold mb-2 ${titleText}`}>
                Plot Titik & Jalur Sirkuit ({formatDistance(totalDist)})
              </p>
              <SvgMapMiniPlot points={data.mapPoints} tracks={data.mapTracks} isLight={isLight} />
            </div>
            <div className={`lg:col-span-6 rounded-xl border overflow-hidden ${cardBg}`}>
              <table className="w-full text-[11px]">
                <thead className={tableHeadBg}>
                  <tr>
                    <th className="text-left px-2.5 py-2 font-semibold">Kategori</th>
                    <th className="text-left px-2.5 py-2 font-semibold">Titik / Track</th>
                    <th className="text-right px-2.5 py-2 font-semibold">Koordinat / Jarak</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${tableDivide}`}>
                  {data.mapPoints.slice(0, 4).map((pt) => (
                    <tr key={pt.id}>
                      <td className="px-2.5 py-1.5 font-semibold text-teal-600">{pt.category || 'Waypoint'}</td>
                      <td className={`px-2.5 py-1.5 truncate max-w-[130px] ${bodyText}`}>{pt.name}</td>
                      <td className={`px-2.5 py-1.5 text-right tabular-nums text-[10px] ${mutedText}`}>
                        {pt.lat.toFixed(4)}, {pt.lng.toFixed(4)}
                      </td>
                    </tr>
                  ))}
                  {data.mapTracks.slice(0, 2).map((tr) => (
                    <tr key={tr.id}>
                      <td className="px-2.5 py-1.5 font-semibold text-emerald-600">{tr.type}</td>
                      <td className={`px-2.5 py-1.5 truncate max-w-[130px] ${bodyText}`}>{tr.name}</td>
                      <td className={`px-2.5 py-1.5 text-right tabular-nums font-bold ${titleText}`}>
                        {formatDistance(tr.distanceMeters)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          {renderNotesAndPhotoBlock(true)}
        </div>
      );
    }

    case 'tagging_lokasi': {
      const verified = data.locationTags.filter((t) => t.status === 'Verified').length;
      const pending = data.locationTags.filter((t) => t.status !== 'Verified').length;
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className={`lg:col-span-5 rounded-xl border p-3.5 ${cardBg}`}>
              <p className={`text-[11px] font-bold mb-2 ${titleText}`}>Verifikasi Tagging Lokasi</p>
              <SvgDonutChart
                isLight={isLight}
                centerLabel="Total Tag"
                centerValue={`${data.locationTags.length}`}
                segments={[
                  { label: 'Verified', value: verified, color: '#059669' },
                  { label: 'Pending', value: pending, color: '#D97706' },
                ]}
              />
            </div>
            <div className={`lg:col-span-7 rounded-xl border overflow-hidden ${cardBg}`}>
              <table className="w-full text-[11px]">
                <thead className={tableHeadBg}>
                  <tr>
                    <th className="text-left px-2.5 py-2 font-semibold">Nama Lokasi</th>
                    <th className="text-left px-2.5 py-2 font-semibold">Tipe</th>
                    <th className="text-right px-2.5 py-2 font-semibold">Koordinat</th>
                    <th className="text-center px-2.5 py-2 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${tableDivide}`}>
                  {data.locationTags.slice(0, 5).map((t) => (
                    <tr key={t.id}>
                      <td className={`px-2.5 py-1.5 font-medium ${bodyText}`}>{t.name}</td>
                      <td className={`px-2.5 py-1.5 text-[10px] ${mutedText}`}>{t.type}</td>
                      <td className={`px-2.5 py-1.5 text-right tabular-nums text-[10px] ${mutedText}`}>
                        {t.lat.toFixed(4)}, {t.lng.toFixed(4)}
                      </td>
                      <td className="px-2.5 py-1.5 text-center">
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${t.status === 'Verified' ? 'bg-emerald-500/15 text-emerald-600' : 'bg-amber-500/15 text-amber-600'}`}>
                          {t.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {data.locationTags.length === 0 && (
                    <tr>
                      <td colSpan={4} className={`py-6 text-center ${mutedText}`}>Belum ada tagging lokasi</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          {renderNotesAndPhotoBlock(true)}
        </div>
      );
    }

    case 'asbuilt_drawing': {
      const sheet =
        data.asbuiltDrawings.find((d) => d.id === interactive.selectedAsbuiltId) ||
        data.asbuiltDrawings[0];
      return (
        <div className="space-y-3">
          {data.asbuiltDrawings.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {data.asbuiltDrawings.map((sh) => (
                <button
                  key={sh.id}
                  type="button"
                  onClick={() => interactive.onSelectAsbuiltId(sh.id)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold border transition-colors ${
                    sheet?.id === sh.id
                      ? 'bg-teal-600 text-white border-teal-600'
                      : isLight
                      ? 'bg-white border-slate-200 text-slate-700'
                      : 'bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                >
                  {sh.drawingTitle || sh.sheetTitle}
                </button>
              ))}
            </div>
          )}
          {sheet ? (
            <>
              <SvgAsbuiltPreview sheet={sheet} isLight={isLight} />
              <div className="grid grid-cols-4 gap-2 text-center">
                {[
                  { k: 'Tiang & Gardu', v: sheet.nodes.length },
                  { k: 'Segmen Kabel', v: sheet.lines.length },
                  { k: 'Topang / Stay', v: sheet.stays.length },
                  { k: 'Garis Jalan', v: (sheet.roads || []).length },
                ].map((stat) => (
                  <div key={stat.k} className={`rounded-lg border py-1.5 px-2 ${cardBg}`}>
                    <p className={`text-[9px] uppercase font-bold ${mutedText}`}>{stat.k}</p>
                    <p className={`text-sm font-extrabold tabular-nums ${titleText}`}>{stat.v}</p>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className={`rounded-xl border border-dashed p-8 text-center text-xs ${mutedText}`}>
              Belum ada gambar As-Built Drawing tersimpan. Buat gambar di menu As-Built Drawing untuk menampilkannya di sini.
            </div>
          )}
          {renderNotesAndPhotoBlock(true)}
        </div>
      );
    }

    case 'warehouse_ambon':
    case 'warehouse_tual': {
      const isAmbon = slideId === 'warehouse_ambon';
      const stock = isAmbon ? WAREHOUSE_AMBON_STOCK : WAREHOUSE_TUAL_STOCK;
      const bongkarCount = data.bongkarMaterials.filter((b) =>
        b.warehouseLocation.toLowerCase().includes(isAmbon ? 'ambon' : 'tual')
      ).length;
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className={`rounded-xl border p-3 ${cardBg}`}>
              <p className={`text-[10px] font-bold uppercase ${mutedText}`}>SKU Utama {isAmbon ? 'Gudang Ambon' : 'Gudang Tual'}</p>
              <p className={`text-base font-extrabold tabular-nums ${titleText}`}>{stock.length} Kategori SKU</p>
            </div>
            <div className={`rounded-xl border p-3 ${cardBg}`}>
              <p className={`text-[10px] font-bold uppercase ${mutedText}`}>Material Bongkaran Masuk</p>
              <p className="text-base font-extrabold tabular-nums text-teal-600">{bongkarCount} Item Terdata</p>
            </div>
          </div>
          <div className={`rounded-xl border overflow-hidden ${cardBg}`}>
            <table className="w-full text-[11px]">
              <thead className={tableHeadBg}>
                <tr>
                  <th className="text-left px-2.5 py-2 font-semibold">Kode SKU</th>
                  <th className="text-left px-2.5 py-2 font-semibold">Nama Material</th>
                  <th className="text-right px-2.5 py-2 font-semibold">Stok</th>
                  <th className="text-center px-2.5 py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${tableDivide}`}>
                {stock.map((st) => (
                  <tr key={st.code}>
                    <td className="px-2.5 py-1.5 font-semibold text-sky-600">{st.code}</td>
                    <td className={`px-2.5 py-1.5 ${bodyText}`}>{st.name}</td>
                    <td className={`px-2.5 py-1.5 text-right font-bold tabular-nums ${titleText}`}>{st.stock}</td>
                    <td className="px-2.5 py-1.5 text-center text-[9px] font-bold text-emerald-600">{st.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {renderNotesAndPhotoBlock(true)}
        </div>
      );
    }

    case 'kendaraan': {
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className={`lg:col-span-5 rounded-xl border p-3.5 ${cardBg}`}>
              <p className={`text-[11px] font-bold mb-2 ${titleText}`}>Komposisi Armada Lapangan</p>
              <SvgDonutChart
                isLight={isLight}
                centerLabel="Total Unit"
                centerValue={`${data.companyVehicles.length + data.leaseVehicles.length}`}
                segments={[
                  { label: 'Milik Perusahaan', value: data.companyVehicles.length, color: '#0284C7' },
                  { label: 'Kendaraan Sewa', value: data.leaseVehicles.length, color: '#0F766E' },
                ]}
              />
            </div>
            <div className={`lg:col-span-7 rounded-xl border overflow-hidden ${cardBg}`}>
              <table className="w-full text-[11px]">
                <thead className={tableHeadBg}>
                  <tr>
                    <th className="text-left px-2.5 py-2 font-semibold">No. Polisi</th>
                    <th className="text-left px-2.5 py-2 font-semibold">Kendaraan / Driver</th>
                    <th className="text-center px-2.5 py-2 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${tableDivide}`}>
                  {data.companyVehicles.slice(0, 5).map((v) => (
                    <tr key={v.id}>
                      <td className={`px-2.5 py-1.5 font-bold ${titleText}`}>{v.plateNumber}</td>
                      <td className={`px-2.5 py-1.5 ${bodyText}`}>
                        <div>{v.vehicleName}</div>
                        <div className={`text-[9px] ${mutedText}`}>{v.driverName}</div>
                      </td>
                      <td className="px-2.5 py-1.5 text-center text-[9px] font-bold text-emerald-600">{v.status}</td>
                    </tr>
                  ))}
                  {data.companyVehicles.length === 0 && (
                    <tr>
                      <td colSpan={3} className={`py-6 text-center ${mutedText}`}>Belum ada kendaraan operasional terdaftar</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          {renderNotesAndPhotoBlock(true)}
        </div>
      );
    }

    case 'emergency': {
      const done = data.emergencyWorks.filter((e) => e.status === 'Selesai / Normal').length;
      const active = Math.max(0, data.emergencyWorks.length - done);
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className={`lg:col-span-5 rounded-xl border p-3.5 ${cardBg}`}>
              <p className={`text-[11px] font-bold mb-2 ${titleText}`}>Status Tiket Gangguan</p>
              <SvgDonutChart
                isLight={isLight}
                centerLabel="Tiket"
                centerValue={`${data.emergencyWorks.length}`}
                segments={[
                  { label: 'Dalam Penanganan', value: active, color: '#DC2626' },
                  { label: 'Selesai / Normal', value: done, color: '#059669' },
                ]}
              />
            </div>
            <div className={`lg:col-span-7 rounded-xl border overflow-hidden ${cardBg}`}>
              <table className="w-full text-[11px]">
                <thead className={tableHeadBg}>
                  <tr>
                    <th className="text-left px-2.5 py-2 font-semibold">Tiket / Lokasi</th>
                    <th className="text-left px-2.5 py-2 font-semibold">Mandor & Tindakan</th>
                    <th className="text-center px-2.5 py-2 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${tableDivide}`}>
                  {data.emergencyWorks.slice(0, 5).map((e) => (
                    <tr key={e.id}>
                      <td className={`px-2.5 py-1.5 ${bodyText}`}>
                        <div className="font-bold">{e.ticketNumber}</div>
                        <div className={`text-[9px] ${mutedText}`}>{e.locationName}</div>
                      </td>
                      <td className={`px-2.5 py-1.5 ${bodyText}`}>
                        <div>{e.mandorName}</div>
                        <div className={`text-[9px] truncate max-w-[175px] ${mutedText}`}>{e.description}</div>
                      </td>
                      <td className="px-2.5 py-1.5 text-center text-[9px] font-bold text-teal-600">{e.status}</td>
                    </tr>
                  ))}
                  {data.emergencyWorks.length === 0 && (
                    <tr>
                      <td colSpan={3} className={`py-6 text-center ${mutedText}`}>Tidak ada tiket gangguan tercatat</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          {renderNotesAndPhotoBlock(true)}
        </div>
      );
    }

    default:
      return null;
  }
};
