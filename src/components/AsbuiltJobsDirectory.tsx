import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Upload,
  MapPin,
  PenTool,
  Download,
  Compass,
  CheckCircle2,
  Clock,
  Trash2,
  Check,
  X,
  LocateFixed,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Link2,
} from 'lucide-react';
import { AsbuiltDrawingSheet, LocationTag, SpbjContract } from '../types';

interface GeoTagPreviewItem {
  id: string;
  source: 'locationTag' | 'asbuiltNode';
  name: string;
  sublabel: string;
  lat: number;
  lng: number;
  status?: 'Verified' | 'Pending';
  rawTag?: LocationTag;
  sheetId?: string;
}

interface AsbuiltJobsDirectoryProps {
  spbjList: SpbjContract[];
  drawings: AsbuiltDrawingSheet[];
  locationTags: LocationTag[];
  onOpenDrawing: (sheetId: string, focusCoord?: { lat: number; lng: number; label?: string }) => void;
  onCreateDrawingForSpbj: (spbj?: SpbjContract) => void;
  onImportKmlForSpbj: (spbj?: SpbjContract) => void;
  onLinkDrawingToSpbj: (sheetId: string, spbjId: string) => void;
  onDownloadPdf: (sheet: AsbuiltDrawingSheet) => void;
  onUpsertLocationTag: (tag: LocationTag) => void;
  onDeleteLocationTag: (tagId: string) => void;
}

type DirectoryFilter = 'all' | 'complete' | 'has-drawing' | 'missing-drawing';

export const AsbuiltJobsDirectory: React.FC<AsbuiltJobsDirectoryProps> = ({
  spbjList,
  drawings,
  locationTags,
  onOpenDrawing,
  onCreateDrawingForSpbj,
  onImportKmlForSpbj,
  onLinkDrawingToSpbj,
  onDownloadPdf,
  onUpsertLocationTag,
  onDeleteLocationTag,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<DirectoryFilter>('all');
  const [expandedRowIds, setExpandedRowIds] = useState<Record<string, boolean>>({});
  const [confirmDeleteTagId, setConfirmDeleteTagId] = useState<string | null>(null);

  // Add Location Tag modal state
  const [showAddTagModal, setShowAddTagModal] = useState(false);
  const [tagSpbjId, setTagSpbjId] = useState<string>('');
  const [tagName, setTagName] = useState<string>('');
  const [tagType, setTagType] = useState<LocationTag['type']>('Pole');
  const [tagCoordInput, setTagCoordInput] = useState<string>('');
  const [tagStatus, setTagStatus] = useState<LocationTag['status']>('Verified');
  const [tagError, setTagError] = useState<string | null>(null);

  const toggleExpand = (id: string) => {
    setExpandedRowIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Match drawings & tags per SPBJ
  const jobRows = useMemo(() => {
    return spbjList.map((spbj) => {
      const linkedDrawings = drawings.filter(
        (d) => d.spbjId === spbj.id || (spbj.spbjNumber && d.spbjNumber === spbj.spbjNumber)
      );
      const linkedTags = locationTags.filter((t) => t.spbjId === spbj.id);

      const geoNodesFromDrawings: GeoTagPreviewItem[] = [];
      for (const sheet of linkedDrawings) {
        for (const n of sheet.nodes) {
          if (n.lat !== undefined && n.lng !== undefined && Number.isFinite(n.lat) && Number.isFinite(n.lng)) {
            geoNodesFromDrawings.push({
              id: `${sheet.id}-${n.id}`,
              source: 'asbuiltNode',
              name: `${n.code || 'Tiang'}${n.poleIndex ? ` #${n.poleIndex}` : ''}`,
              sublabel: `${sheet.sheetTitle} (${n.kind.toUpperCase()})`,
              lat: n.lat,
              lng: n.lng,
              sheetId: sheet.id,
            });
          }
        }
      }

      const tagItems: GeoTagPreviewItem[] = linkedTags.map((t) => ({
        id: t.id,
        source: 'locationTag',
        name: t.name,
        sublabel: t.type,
        lat: t.lat,
        lng: t.lng,
        status: t.status,
        rawTag: t,
        sheetId: linkedDrawings[0]?.id,
      }));

      const allGeoPoints = [...tagItems, ...geoNodesFromDrawings];
      const verifiedCount = linkedTags.filter((t) => t.status === 'Verified').length;
      const totalMeters = linkedDrawings.reduce(
        (sum, s) => sum + s.lines.reduce((ls, l) => ls + (l.lengthMeters || 0), 0),
        0
      );
      const totalNodes = linkedDrawings.reduce((sum, s) => sum + s.nodes.length, 0);

      return {
        spbj,
        linkedDrawings,
        linkedTags,
        geoNodesFromDrawings,
        allGeoPoints,
        verifiedCount,
        totalMeters,
        totalNodes,
      };
    });
  }, [spbjList, drawings, locationTags]);

  // Drawings not attached to any SPBJ in spbjList
  const standaloneDrawings = useMemo(() => {
    const spbjIdSet = new Set(spbjList.map((s) => s.id));
    const spbjNumSet = new Set(spbjList.map((s) => s.spbjNumber).filter(Boolean));
    return drawings.filter(
      (d) => (!d.spbjId || !spbjIdSet.has(d.spbjId)) && (!d.spbjNumber || !spbjNumSet.has(d.spbjNumber))
    );
  }, [drawings, spbjList]);

  // Unlinked LocationTags (not matching any SPBJ)
  const standaloneTags = useMemo(() => {
    const spbjIdSet = new Set(spbjList.map((s) => s.id));
    return locationTags.filter((t) => !t.spbjId || !spbjIdSet.has(t.spbjId));
  }, [locationTags, spbjList]);

  // Summary KPIs
  const metrics = useMemo(() => {
    const jobsWithDrawing = jobRows.filter((r) => r.linkedDrawings.length > 0).length;
    const jobsMissingDrawing = jobRows.length - jobsWithDrawing;
    const totalGeoNodes = drawings.reduce(
      (sum, d) => sum + d.nodes.filter((n) => n.lat !== undefined && n.lng !== undefined).length,
      0
    );
    const totalMetersAll = drawings.reduce(
      (sum, d) => sum + d.lines.reduce((ls, l) => ls + (l.lengthMeters || 0), 0),
      0
    );
    const totalNodesAll = drawings.reduce((sum, d) => sum + d.nodes.length, 0);
    return {
      totalJobs: spbjList.length,
      jobsWithDrawing,
      jobsMissingDrawing,
      totalDrawings: drawings.length,
      totalTags: locationTags.length + totalGeoNodes,
      locationTagsCount: locationTags.length,
      geoNodesCount: totalGeoNodes,
      totalNodesAll,
      totalMetersAll,
    };
  }, [spbjList.length, jobRows, drawings, locationTags.length]);

  const filteredJobRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return jobRows.filter((row) => {
      if (filterMode === 'complete' && (row.linkedDrawings.length === 0 || row.allGeoPoints.length === 0)) {
        return false;
      }
      if (filterMode === 'has-drawing' && row.linkedDrawings.length === 0) {
        return false;
      }
      if (filterMode === 'missing-drawing' && row.linkedDrawings.length > 0) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        row.spbj.spbjNumber,
        row.spbj.projectName,
        row.spbj.up3Name,
        row.spbj.scopeOfWork,
        ...row.linkedDrawings.map((d) => `${d.sheetTitle} ${d.locationName} ${d.drawingTitle}`),
        ...row.allGeoPoints.map((g) => `${g.name} ${g.sublabel}`),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [jobRows, searchQuery, filterMode]);

  const filteredStandaloneDrawings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return standaloneDrawings;
    return standaloneDrawings.filter((d) =>
      `${d.sheetTitle} ${d.locationName} ${d.drawingTitle}`.toLowerCase().includes(q)
    );
  }, [standaloneDrawings, searchQuery]);

  const openAddTagModalFor = (spbjId?: string) => {
    setTagSpbjId(spbjId || spbjList[0]?.id || '');
    setTagName('');
    setTagType('Pole');
    setTagCoordInput('');
    setTagStatus('Verified');
    setTagError(null);
    setShowAddTagModal(true);
  };

  const handleUseCurrentGpsForTag = () => {
    if (!navigator.geolocation) {
      setTagError('Browser tidak mendukung GPS.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setTagCoordInput(`${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}`);
        setTagError(null);
      },
      () => {
        setTagError('Gagal membaca GPS. Masukkan koordinat manual (lat, lng).');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSubmitNewTag = (e: React.FormEvent) => {
    e.preventDefault();
    const match = /^\s*(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(tagCoordInput);
    if (!match) {
      setTagError('Format koordinat harus: latitude, longitude (contoh: -5.75910, 134.22860)');
      return;
    }
    const lat = Number(match[1]);
    const lng = Number(match[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      setTagError('Koordinat latitude/longitude tidak valid.');
      return;
    }
    if (!tagName.trim()) {
      setTagError('Nama titik tagging wajib diisi.');
      return;
    }

    const newTag: LocationTag = {
      id: `TAG-${Date.now()}`,
      spbjId: tagSpbjId || 'UNASSIGNED',
      name: tagName.trim(),
      type: tagType,
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      status: tagStatus,
      lastChecked: new Date().toISOString().split('T')[0],
    };
    onUpsertLocationTag(newTag);
    setShowAddTagModal(false);
    if (tagSpbjId) {
      setExpandedRowIds((prev) => ({ ...prev, [tagSpbjId]: true }));
    }
  };

  return (
    <div className="space-y-4">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Total Pekerjaan (SPBJ)
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {metrics.totalJobs}
            </span>
            <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 tabular-nums">
              {metrics.jobsWithDrawing} ada gambar
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Lembar As-Built Drawing
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {metrics.totalDrawings}
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
              {metrics.totalNodesAll} tiang · {metrics.totalMetersAll.toLocaleString('id-ID')} m
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Titik Tagging GPS Terdata
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {metrics.totalTags}
            </span>
            <span className="text-xs font-medium text-sky-700 dark:text-sky-400 tabular-nums">
              {metrics.locationTagsCount} tag · {metrics.geoNodesCount} koordinat tiang
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            SPBJ Belum Ada As-Built
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {metrics.jobsMissingDrawing}
            </span>
            <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
              {metrics.jobsMissingDrawing === 0 ? 'Semua lengkap' : 'Siap digambar / impor'}
            </span>
          </div>
        </div>
      </div>

      {/* Filter & Actions Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari SPBJ, nama pekerjaan, UP3, gambar, atau tagging..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            {(
              [
                { id: 'all', label: `Semua (${jobRows.length})` },
                {
                  id: 'has-drawing',
                  label: `Ada As-Built (${jobRows.filter((r) => r.linkedDrawings.length > 0).length})`,
                },
                {
                  id: 'complete',
                  label: `Lengkap Tagging (${jobRows.filter((r) => r.linkedDrawings.length > 0 && r.allGeoPoints.length > 0).length})`,
                },
                {
                  id: 'missing-drawing',
                  label: `Belum Ada Gambar (${metrics.jobsMissingDrawing})`,
                },
              ] as Array<{ id: DirectoryFilter; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  filterMode === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openAddTagModalFor()}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <MapPin className="w-3.5 h-3.5 text-sky-600" />
            Tambah Tagging GPS
          </button>
          <button
            type="button"
            onClick={() => onImportKmlForSpbj(undefined)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5 text-sky-600" />
            Impor KML / KMZ
          </button>
          <button
            type="button"
            onClick={() => onCreateDrawingForSpbj(undefined)}
            className="app-accent-btn px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Buat As-Built Baru
          </button>
        </div>
      </div>

      {/* Main Directory Table: Pekerjaan SPBJ + As-Built Drawing + Tagging */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Daftar Pekerjaan, As-Built Drawing &amp; Tagging GPS
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Setiap baris SPBJ menghubungkan lembar gambar Visio As-Built beserta daftar titik koordinat tagging lapangan.
            </p>
          </div>
        </div>

        {filteredJobRows.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              Tidak ada data pekerjaan yang sesuai filter atau pencarian.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ubah kata kunci pencarian atau pilih filter &ldquo;Semua&rdquo; untuk melihat seluruh SPBJ.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-semibold">Pekerjaan &amp; Nomor SPBJ</th>
                  <th className="px-4 py-3 font-semibold">As-Built Drawing Terkait</th>
                  <th className="px-4 py-3 font-semibold">Tagging Lokasi GPS</th>
                  <th className="px-4 py-3 font-semibold text-right">Aksi Cepat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredJobRows.map((row) => {
                  const isExpanded = Boolean(expandedRowIds[row.spbj.id]);
                  return (
                    <React.Fragment key={row.spbj.id}>
                      <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 align-top">
                        {/* Column 1: SPBJ & Project */}
                        <td className="px-4 py-3.5 min-w-[260px] max-w-sm">
                          <div className="flex items-start gap-2">
                            <button
                              type="button"
                              onClick={() => toggleExpand(row.spbj.id)}
                              className="mt-0.5 p-1 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-500 cursor-pointer shrink-0"
                              title={isExpanded ? 'Tutup detail tagging' : 'Lihat detail titik tagging'}
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <div className="min-w-0 space-y-1">
                              <div className="font-mono text-[11px] font-bold text-sky-700 dark:text-sky-400">
                                {row.spbj.spbjNumber}
                              </div>
                              <div className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                                {row.spbj.projectName}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {row.spbj.up3Name} ·{' '}
                                <span
                                  className={
                                    row.spbj.status === 'Aktif'
                                      ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                      : row.spbj.status === 'Mendekati Expired'
                                        ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                        : 'text-rose-600 dark:text-rose-400 font-semibold'
                                  }
                                >
                                  {row.spbj.status}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Column 2: Linked As-Built Drawings */}
                        <td className="px-4 py-3.5 min-w-[260px]">
                          {row.linkedDrawings.length === 0 ? (
                            <div className="space-y-1.5">
                              <div className="text-[11px] text-slate-400 dark:text-slate-500">
                                Belum ada lembar As-Built Drawing
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => onCreateDrawingForSpbj(row.spbj)}
                                  className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                >
                                  <Plus className="w-3 h-3" />
                                  Buat Sheet
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onImportKmlForSpbj(row.spbj)}
                                  className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-[11px] font-semibold text-sky-700 dark:text-sky-300 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                >
                                  <Upload className="w-3 h-3" />
                                  Impor KML
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-2">
                              {row.linkedDrawings.map((sheet) => {
                                const sheetMeters = sheet.lines.reduce(
                                  (sum, l) => sum + (l.lengthMeters || 0),
                                  0
                                );
                                return (
                                  <div
                                    key={sheet.id}
                                    className="flex items-center justify-between gap-3 py-1 border-b border-slate-100 dark:border-slate-800/80 last:border-b-0"
                                  >
                                    <div className="min-w-0">
                                      <button
                                        type="button"
                                        onClick={() => onOpenDrawing(sheet.id)}
                                        className="font-semibold text-slate-900 dark:text-white hover:text-sky-600 dark:hover:text-sky-400 truncate block text-left cursor-pointer"
                                      >
                                        {sheet.sheetTitle}
                                      </button>
                                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                        {sheet.nodes.length} Tiang · {sheet.lines.length} Kabel
                                        {sheetMeters > 0 ? ` (${sheetMeters.toLocaleString('id-ID')} m)` : ''} ·{' '}
                                        {(sheet.roads || []).length} Jalan · Upd {sheet.updatedAt}
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => onOpenDrawing(sheet.id)}
                                        className="px-2 py-1 rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                      >
                                        <PenTool className="w-3 h-3" />
                                        Kanvas
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onDownloadPdf(sheet)}
                                        className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                        title="Download PDF"
                                      >
                                        <Download className="w-3 h-3" />
                                        PDF
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </td>

                        {/* Column 3: Tagging GPS */}
                        <td className="px-4 py-3.5 min-w-[210px]">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                              <MapPin className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                              <span>{row.allGeoPoints.length} Titik Koordinat</span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {row.linkedTags.length > 0 ? (
                                <span>
                                  {row.verifiedCount}/{row.linkedTags.length} Tag Terverifikasi
                                </span>
                              ) : (
                                <span>0 Tag Lapangan</span>
                              )}
                              {row.geoNodesFromDrawings.length > 0 && (
                                <span> · {row.geoNodesFromDrawings.length} Titik KML/Tiang</span>
                              )}
                            </div>
                            {row.allGeoPoints.length > 0 && (
                              <button
                                type="button"
                                onClick={() => toggleExpand(row.spbj.id)}
                                className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                              >
                                {isExpanded ? 'Sembunyikan daftar koordinat' : 'Lihat daftar koordinat'}
                              </button>
                            )}
                          </div>
                        </td>

                        {/* Column 4: Quick Actions */}
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openAddTagModalFor(row.spbj.id)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              title="Tambah Titik Tagging GPS untuk SPBJ ini"
                            >
                              <Plus className="w-3 h-3" />
                              Tag
                            </button>
                            <button
                              type="button"
                              onClick={() => onImportKmlForSpbj(row.spbj)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              title="Impor file KML / KMZ ke pekerjaan ini"
                            >
                              <Upload className="w-3 h-3" />
                              KML
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* Expanded GPS Tagging Drawer Row */}
                      {isExpanded && (
                        <tr className="bg-slate-50/70 dark:bg-slate-950/50">
                          <td colSpan={4} className="px-6 py-3 border-t border-slate-200/70 dark:border-slate-800">
                            <div className="flex items-center justify-between gap-2 mb-2">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                Daftar Titik Tagging &amp; Koordinat ({row.allGeoPoints.length})
                              </span>
                              <button
                                type="button"
                                onClick={() => openAddTagModalFor(row.spbj.id)}
                                className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                              >
                                + Tambah Titik Tagging Baru
                              </button>
                            </div>

                            {row.allGeoPoints.length === 0 ? (
                              <div className="text-xs text-slate-500 dark:text-slate-400 py-2">
                                Belum ada titik tagging GPS tercatat pada pekerjaan ini.
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
                                {row.allGeoPoints.map((pt) => (
                                  <div
                                    key={pt.id}
                                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                                  >
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5">
                                        {pt.source === 'locationTag' ? (
                                          pt.status === 'Verified' ? (
                                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                          ) : (
                                            <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                          )
                                        ) : (
                                          <Compass className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                                        )}
                                        <span className="font-semibold text-slate-900 dark:text-white truncate">
                                          {pt.name}
                                        </span>
                                      </div>
                                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                        {pt.sublabel}
                                      </div>
                                      <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                                        {pt.lat.toFixed(5)}, {pt.lng.toFixed(5)}
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-1 shrink-0">
                                      {pt.sheetId && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onOpenDrawing(pt.sheetId!, {
                                              lat: pt.lat,
                                              lng: pt.lng,
                                              label: pt.name,
                                            })
                                          }
                                          className="px-2 py-1 rounded bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 hover:bg-sky-100 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                          title="Buka di kanvas As-Built dan arahkan peta ke koordinat ini"
                                        >
                                          <ExternalLink className="w-3 h-3" />
                                          Peta
                                        </button>
                                      )}

                                      {pt.rawTag && (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              onUpsertLocationTag({
                                                ...pt.rawTag!,
                                                status:
                                                  pt.rawTag!.status === 'Verified' ? 'Pending' : 'Verified',
                                                lastChecked: new Date().toISOString().split('T')[0],
                                              })
                                            }
                                            className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                                            title="Ubah status verifikasi tagging"
                                          >
                                            {pt.rawTag.status === 'Verified' ? 'Verified' : 'Verify'}
                                          </button>

                                          {confirmDeleteTagId === pt.rawTag.id ? (
                                            <div className="inline-flex items-center gap-0.5">
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  onDeleteLocationTag(pt.rawTag!.id);
                                                  setConfirmDeleteTagId(null);
                                                }}
                                                className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                                                title="Konfirmasi Hapus Tag"
                                              >
                                                <Check className="w-3.5 h-3.5" />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => setConfirmDeleteTagId(null)}
                                                className="p-1 text-slate-400 hover:bg-slate-100 rounded cursor-pointer"
                                                title="Batal"
                                              >
                                                <X className="w-3.5 h-3.5" />
                                              </button>
                                            </div>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={() => setConfirmDeleteTagId(pt.rawTag!.id)}
                                              className="p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded cursor-pointer"
                                              title="Hapus Titik Tagging"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                          )}
                                        </>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Standalone / Non-SPBJ As-Built Sheets & Unlinked Tagging */}
      {(filteredStandaloneDrawings.length > 0 || standaloneTags.length > 0) && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Lembar As-Built Mandiri &amp; Tagging Belum Terhubung SPBJ ({filteredStandaloneDrawings.length} Sheet · {standaloneTags.length} Tag)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Gambar hasil impor KML/KMZ atau sheet manual yang belum ditautkan ke kontrak SPBJ tertentu.
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {filteredStandaloneDrawings.map((sheet) => {
              const sheetMeters = sheet.lines.reduce((s, l) => s + (l.lengthMeters || 0), 0);
              const geoCount = sheet.nodes.filter((n) => n.lat !== undefined && n.lng !== undefined).length;
              return (
                <div
                  key={sheet.id}
                  className="px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {sheet.sheetTitle}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      Lokasi: {sheet.locationName || '-'} · {sheet.nodes.length} Tiang ({geoCount} GPS) ·{' '}
                      {sheet.lines.length} Kabel{sheetMeters > 0 ? ` (${sheetMeters} m)` : ''} ·{' '}
                      {(sheet.roads || []).length} Jalan · Upd {sheet.updatedAt}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {spbjList.length > 0 && (
                      <div className="inline-flex items-center gap-1">
                        <Link2 className="w-3.5 h-3.5 text-slate-400" />
                        <select
                          defaultValue=""
                          onChange={(e) => {
                            if (e.target.value) {
                              onLinkDrawingToSpbj(sheet.id, e.target.value);
                              e.target.value = '';
                            }
                          }}
                          className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-semibold max-w-[200px]"
                          title="Tautkan lembar gambar ini ke SPBJ"
                        >
                          <option value="">Tautkan ke SPBJ...</option>
                          {spbjList.map((sp) => (
                            <option key={sp.id} value={sp.id}>
                              {sp.spbjNumber} — {sp.up3Name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenDrawing(sheet.id)}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <PenTool className="w-3.5 h-3.5" />
                      Buka Kanvas
                    </button>
                    <button
                      type="button"
                      onClick={() => onDownloadPdf(sheet)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      PDF
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal Tambah Titik Tagging GPS */}
      {showAddTagModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitNewTag}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <MapPin className="w-4 h-4 text-sky-600" />
                Tambah Titik Tagging Lokasi GPS
              </h4>
              <button
                type="button"
                onClick={() => setShowAddTagModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {tagError && (
              <div className="px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300">
                {tagError}
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Pekerjaan (SPBJ)
                </label>
                <select
                  value={tagSpbjId}
                  onChange={(e) => setTagSpbjId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                >
                  <option value="">-- Tanpa SPBJ --</option>
                  {spbjList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.spbjNumber} — {s.projectName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Nama / Kode Titik
                  </label>
                  <input
                    type="text"
                    required
                    value={tagName}
                    onChange={(e) => setTagName(e.target.value)}
                    placeholder="Contoh: Tiang TM-01 / Gardu"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Kategori Titik
                  </label>
                  <select
                    value={tagType}
                    onChange={(e) => setTagType(e.target.value as LocationTag['type'])}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                  >
                    <option value="Pole">Tiang (Pole)</option>
                    <option value="Transformer">Trafo / Gardu</option>
                    <option value="Substation">Gardu Induk</option>
                    <option value="Other">Lainnya</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Koordinat GPS (Latitude, Longitude)
                  </label>
                  <button
                    type="button"
                    onClick={handleUseCurrentGpsForTag}
                    className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 inline-flex items-center gap-1 hover:underline cursor-pointer"
                  >
                    <LocateFixed className="w-3 h-3" />
                    Ambil GPS Saat Ini
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={tagCoordInput}
                  onChange={(e) => setTagCoordInput(e.target.value)}
                  placeholder="-5.759100, 134.228600"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Status Verifikasi
                </label>
                <select
                  value={tagStatus}
                  onChange={(e) => setTagStatus(e.target.value as LocationTag['status'])}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                >
                  <option value="Verified">Verified (Terverifikasi)</option>
                  <option value="Pending">Pending (Menunggu Cek)</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddTagModal(false)}
                className="px-4 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="app-accent-btn px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Simpan Titik Tagging
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
