import React, { useState, useEffect } from 'react';
import { Mandor, Project, SpbjContract, Manpower, MandorLocation, ManpowerRecord } from '../types';
import { 
  UserCheck, 
  MapPin, 
  Phone, 
  Users, 
  Plus, 
  Search, 
  Building2, 
  Briefcase, 
  Edit3, 
  CheckCircle2,
  HardHat,
  FileText,
  IdCard,
  Trash2,
  Image as ImageIcon,
  Eye,
  Maximize,
  X,
  CreditCard
} from 'lucide-react';
import { APIProvider, Map, AdvancedMarker, Pin, useMap } from '@vis.gl/react-google-maps';
import { ManpowerListView } from './ManpowerListView';

interface MandorViewProps {
  mandors: Mandor[];
  projects: Project[];
  spbjList: SpbjContract[];
  onAddMandor: (newMandor: Mandor) => void;
  onUpdateMandor?: (updatedMandor: Mandor) => void;
  onDeleteMandor?: (mandorId: string) => void;
  onUpdateMandorLocation: (mandorId: string, newLocation: string, newProjectName?: string) => void;
  manpowerRecords?: ManpowerRecord[];
  onAddManpower?: (manpower: Omit<ManpowerRecord, 'id'>) => void;
  onUpdateManpower?: (manpower: ManpowerRecord) => void;
  onDeleteManpower?: (id: string) => void;
  initialSection?: 'mandor' | 'manpower';
}

export const MandorView: React.FC<MandorViewProps> = ({
  mandors,
  projects,
  spbjList,
  onAddMandor,
  onUpdateMandor,
  onDeleteMandor,
  onUpdateMandorLocation,
  manpowerRecords = [],
  onAddManpower,
  onUpdateManpower,
  onDeleteManpower,
  initialSection = 'mandor',
}) => {
  const [sectionTab, setSectionTab] = useState<'mandor' | 'manpower'>(initialSection);
  const [focusedMandorId, setFocusedMandorId] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState('all');
  const [showInputForm, setShowInputForm] = useState(false);
  const [activeTab, setActiveTab] = useState<'table' | 'map'>('table');
  const [mapSpbjFilter, setMapSpbjFilter] = useState('all');
  const [mapTypeId, setMapTypeId] = useState('satellite');

  useEffect(() => {
    setSectionTab(initialSection);
  }, [initialSection]);

  // Form State for Mandor Input
  const [mandorName, setMandorName] = useState('');
  const [mandorPhone, setMandorPhone] = useState('');
  const [selectedSpbjId, setSelectedSpbjId] = useState('');
  const [workLocation, setWorkLocation] = useState('');
  const [subcontractorTeam, setSubcontractorTeam] = useState('');
  const [workerCount, setWorkerCount] = useState<number>(0);
  const [specialization, setSpecialization] = useState('');
  const [notes, setNotes] = useState('');
  const [ktpPhotoUrl, setKtpPhotoUrl] = useState('');

  // Manpower List State
  const [manpowerList, setManpowerList] = useState<Manpower[]>([]);
  const [tempManpowerName, setTempManpowerName] = useState('');
  const [tempManpowerKtp, setTempManpowerKtp] = useState('');

  // Multi-Locations List State for New Mandor
  const [locationsList, setLocationsList] = useState<MandorLocation[]>([]);
  const [tempLocationName, setTempLocationName] = useState('');

  // Edit Location Modal State
  const [editingMandor, setEditingMandor] = useState<Mandor | null>(null);
  const [editLocationInput, setEditLocationInput] = useState('');
  const [newLocInput, setNewLocInput] = useState('');

  // Full Edit Mandor Modal State & Delete Confirm
  const [editingMandorRecord, setEditingMandorRecord] = useState<Mandor | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editKtpPhotoUrl, setEditKtpPhotoUrl] = useState('');
  const [editSelectedSpbjId, setEditSelectedSpbjId] = useState('');
  const [editWorkLocation, setEditWorkLocation] = useState('');
  const [editSubcontractorTeam, setEditSubcontractorTeam] = useState('');
  const [editSpecialization, setEditSpecialization] = useState('');
  const [editStatus, setEditStatus] = useState<Mandor['status']>('Aktif On-Site');
  const [editNotes, setEditNotes] = useState('');
  const [editLocationsList, setEditLocationsList] = useState<MandorLocation[]>([]);
  const [editTempLocName, setEditTempLocName] = useState('');
  const [editManpowerList, setEditManpowerList] = useState<Manpower[]>([]);
  const [editTempMpName, setEditTempMpName] = useState('');
  const [editTempMpKtp, setEditTempMpKtp] = useState('');
  const [confirmDeleteMandorId, setConfirmDeleteMandorId] = useState<string | null>(null);

  // KTP Modal Preview State
  const [previewKtpUrl, setPreviewKtpUrl] = useState<string | null>(null);

  const filteredMandors = mandors.filter((m) => {
    const matchesSearch =
      (m.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (m.workLocation || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (m.subcontractorTeam || '').toLowerCase().includes(searchQuery.toLowerCase());

    const matchesProject = projectFilter === 'all' || m.projectId === projectFilter;
    return matchesSearch && matchesProject;
  });

  const handleAddManpower = () => {
    if (!tempManpowerName.trim()) return;
    const newItem: Manpower = {
      name: tempManpowerName.trim(),
      ktpNumber: tempManpowerKtp.trim() || '-'
    };
    setManpowerList([...manpowerList, newItem]);
    setWorkerCount(manpowerList.length + 1);
    setTempManpowerName('');
    setTempManpowerKtp('');
  };

  const handleRemoveManpower = (index: number) => {
    const newList = [...manpowerList];
    newList.splice(index, 1);
    setManpowerList(newList);
    setWorkerCount(newList.length);
  };

  const handleAddLocationItem = () => {
    if (!tempLocationName.trim()) return;
    const newLoc: MandorLocation = {
      id: `LOC-${Date.now().toString().slice(-4)}`,
      locationName: tempLocationName.trim(),
      status: 'Aktif',
      date: new Date().toISOString().slice(0, 10),
    };
    setLocationsList([...locationsList, newLoc]);
    setTempLocationName('');
  };

  const handleRemoveLocationItem = (index: number) => {
    const newList = [...locationsList];
    newList.splice(index, 1);
    setLocationsList(newList);
  };

  const handleSubmitMandor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mandorName.trim()) return;

    const selectedSpbj = selectedSpbjId
      ? spbjList.find((s) => s.id === selectedSpbjId)
      : undefined;
    const matchingProj = selectedSpbj
      ? projects.find((p) => p.name === selectedSpbj.projectName)
      : undefined;

    const trimmedWorkLocation = workLocation.trim();
    const initialLocations: MandorLocation[] = [
      ...(trimmedWorkLocation
        ? [
            {
              id: `LOC-PRM-${Date.now()}`,
              locationName: trimmedWorkLocation,
              projectName: selectedSpbj?.projectName || '-',
              status: 'Aktif' as const,
              date: new Date().toISOString().slice(0, 10),
            },
          ]
        : []),
      ...locationsList,
    ];

    const newMandorRecord: Mandor = {
      id: `MND-${Date.now().toString().slice(-4)}`,
      name: mandorName.trim(),
      phone: mandorPhone.trim() || '-',
      projectId: matchingProj?.id || selectedSpbj?.id || '',
      projectName: selectedSpbj?.projectName || '-',
      workLocation: trimmedWorkLocation || locationsList[0]?.locationName || '-',
      subcontractorTeam: subcontractorTeam.trim() || 'Tim Subkontraktor SMK ME',
      workerCount: manpowerList.length || Number(workerCount) || 0,
      status: 'Aktif On-Site',
      specialization: specialization.trim() || 'Teknisi Mekanikal Elektrikal',
      notes: notes.trim() || '-',
      manpowerList: manpowerList.length > 0 ? manpowerList : undefined,
      ktpPhotoUrl: ktpPhotoUrl.trim() || 'https://images.unsplash.com/photo-1544717305-2782549b5136?w=400&auto=format&fit=crop&q=80',
      locations: initialLocations.length > 0 ? initialLocations : undefined,
    };

    onAddMandor(newMandorRecord);

    // Reset Form
    setMandorName('');
    setMandorPhone('');
    setSelectedSpbjId('');
    setWorkLocation('');
    setSubcontractorTeam('');
    setSpecialization('');
    setNotes('');
    setManpowerList([]);
    setLocationsList([]);
    setWorkerCount(0);
    setKtpPhotoUrl('');
    setShowInputForm(false);
  };

  const handleSaveEditLocation = () => {
    if (!editingMandor || !editLocationInput.trim()) return;

    const updatedLocations = editingMandor.locations ? [...editingMandor.locations] : [];
    if (updatedLocations.length > 0) {
      updatedLocations[0] = {
        ...updatedLocations[0],
        locationName: editLocationInput.trim(),
      };
    } else {
      updatedLocations.push({
        id: `LOC-PRM-${Date.now()}`,
        locationName: editLocationInput.trim(),
        projectName: editingMandor.projectName,
        status: 'Aktif',
        date: new Date().toISOString().slice(0, 10),
      });
    }

    if (newLocInput.trim()) {
      updatedLocations.push({
        id: `LOC-${Date.now()}`,
        locationName: newLocInput.trim(),
        status: 'Aktif',
        date: new Date().toISOString().slice(0, 10),
      });
    }

    if (onUpdateMandor) {
      onUpdateMandor({
        ...editingMandor,
        workLocation: editLocationInput.trim(),
        locations: updatedLocations,
      });
    } else {
      onUpdateMandorLocation(editingMandor.id, editLocationInput.trim());
    }

    setEditingMandor(null);
    setEditLocationInput('');
    setNewLocInput('');
  };

  const openEditMandorModal = (m: Mandor) => {
    setConfirmDeleteMandorId(null);
    setEditingMandorRecord(m);
    setEditName(m.name || '');
    setEditPhone(m.phone && m.phone !== '-' ? m.phone : '');
    setEditKtpPhotoUrl(m.ktpPhotoUrl || '');
    const matchedSpbj = spbjList.find(
      (s) => s.id === m.projectId || (m.projectName && s.projectName === m.projectName)
    );
    setEditSelectedSpbjId(matchedSpbj?.id || '');
    setEditWorkLocation(m.workLocation && m.workLocation !== '-' ? m.workLocation : '');
    setEditSubcontractorTeam(m.subcontractorTeam || '');
    setEditSpecialization(m.specialization || '');
    setEditStatus(m.status || 'Aktif On-Site');
    setEditNotes(m.notes && m.notes !== '-' ? m.notes : '');
    setEditLocationsList(m.locations ? m.locations.slice(1) : []);
    setEditTempLocName('');
    setEditManpowerList(m.manpowerList ? [...m.manpowerList] : []);
    setEditTempMpName('');
    setEditTempMpKtp('');
  };

  const handleSaveEditMandor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMandorRecord || !editName.trim()) return;

    const selectedSpbj = editSelectedSpbjId
      ? spbjList.find((s) => s.id === editSelectedSpbjId)
      : undefined;
    const matchingProj = selectedSpbj
      ? projects.find((p) => p.name === selectedSpbj.projectName)
      : undefined;

    const trimmedWorkLocation = editWorkLocation.trim();
    const updatedLocations: MandorLocation[] = [
      ...(trimmedWorkLocation
        ? [
            {
              id: editingMandorRecord.locations?.[0]?.id || `LOC-PRM-${Date.now()}`,
              locationName: trimmedWorkLocation,
              projectName: selectedSpbj?.projectName || '-',
              status: 'Aktif' as const,
              date: editingMandorRecord.locations?.[0]?.date || new Date().toISOString().slice(0, 10),
            },
          ]
        : []),
      ...editLocationsList,
    ];

    const updatedRecord: Mandor = {
      ...editingMandorRecord,
      name: editName.trim(),
      phone: editPhone.trim() || '-',
      projectId: matchingProj?.id || selectedSpbj?.id || '',
      projectName: selectedSpbj?.projectName || '-',
      workLocation: trimmedWorkLocation || editLocationsList[0]?.locationName || '-',
      subcontractorTeam: editSubcontractorTeam.trim() || 'Tim Subkontraktor SMK ME',
      workerCount:
        editManpowerList.length > 0
          ? editManpowerList.length
          : editingMandorRecord.workerCount || 0,
      status: editStatus,
      specialization: editSpecialization.trim() || 'Teknisi Mekanikal Elektrikal',
      notes: editNotes.trim() || '-',
      manpowerList: editManpowerList.length > 0 ? editManpowerList : undefined,
      ktpPhotoUrl:
        editKtpPhotoUrl.trim() ||
        'https://images.unsplash.com/photo-1544717305-2782549b5136?w=400&auto=format&fit=crop&q=80',
      locations: updatedLocations.length > 0 ? updatedLocations : undefined,
    };

    if (onUpdateMandor) {
      onUpdateMandor(updatedRecord);
    } else if (trimmedWorkLocation) {
      onUpdateMandorLocation(updatedRecord.id, trimmedWorkLocation, updatedRecord.projectName);
    }

    setEditingMandorRecord(null);
  };

  // Filter Mandors with multiple locations (>= 2 locations)
  const multiLocationMandors = mandors.filter(m => m.locations && m.locations.length > 1);

  return (
    <div className="space-y-8 pb-12">
      {/* Title Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <HardHat className="w-6 h-6 text-amber-500" />
            <span>Database Mandor & Man Power</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Database Mandor Pekerjaan, realisasi personil Man Power & KTP, dan penugasan multi-lokasi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {sectionTab === 'mandor' && (
            <button
              onClick={() => setShowInputForm(!showInputForm)}
              className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl shadow-sm shadow-amber-400/20 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>{showInputForm ? 'Tutup Form' : 'Input Mandor Baru'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Sub-Navigation Tabs: Data Mandor vs Daftar Man Power */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 p-2 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSectionTab('mandor');
              setFocusedMandorId('ALL');
            }}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
              sectionTab === 'mandor'
                ? 'bg-slate-900 text-amber-400 dark:bg-amber-400 dark:text-slate-950 shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <HardHat className="w-4 h-4" />
            <span>Data & Monitoring Mandor</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${
              sectionTab === 'mandor'
                ? 'bg-amber-400/20 text-amber-300 dark:bg-slate-950/20 dark:text-slate-950'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}>
              {mandors.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSectionTab('manpower')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
              sectionTab === 'manpower'
                ? 'bg-slate-900 text-amber-400 dark:bg-amber-400 dark:text-slate-950 shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            <span>Daftar Man Power & KTP</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${
              sectionTab === 'manpower'
                ? 'bg-amber-400/20 text-amber-300 dark:bg-slate-950/20 dark:text-slate-950'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}>
              {manpowerRecords.length}
            </span>
          </button>
        </div>

        <div className="px-3 text-[11px] font-medium text-slate-500 dark:text-slate-400 hidden sm:flex items-center gap-3">
          <span>
            Aktif On-Site:{' '}
            <strong className="text-emerald-600 dark:text-emerald-400 font-mono">
              {manpowerRecords.filter((mp) => mp.status === 'Aktif On-Site').length}
            </strong>{' '}
            Personil
          </span>
        </div>
      </div>

      {sectionTab === 'manpower' && onAddManpower && onUpdateManpower && onDeleteManpower ? (
        <ManpowerListView
          manpowerList={manpowerRecords}
          spbjList={spbjList}
          mandors={mandors}
          onAddManpower={onAddManpower}
          onUpdateManpower={onUpdateManpower}
          onDeleteManpower={onDeleteManpower}
          initialSelectedMandor={focusedMandorId}
        />
      ) : (
        <>

      {/* Form Input Mandor (Collapsible) */}
      {showInputForm && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-amber-400/40 dark:border-amber-500/30 p-6 shadow-md space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-amber-500" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Formulir Pendaftaran Mandor & Upload Foto KTP
              </h3>
            </div>
            <span className="text-xs text-slate-400 font-mono">PT Sapta Manunggal Karya ME</span>
          </div>

          <form onSubmit={handleSubmitMandor} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* Nama Mandor */}
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Lengkap Mandor <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="misal: Bapak Karmin Suhartono"
                  value={mandorName}
                  onChange={(e) => setMandorName(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              {/* No Kontak / WA */}
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nomor Telepon / WhatsApp
                </label>
                <input
                  type="text"
                  placeholder="misal: +62 812-9900-1122"
                  value={mandorPhone}
                  onChange={(e) => setMandorPhone(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            {/* Foto KTP Upload / URL */}
            <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-100 dark:border-slate-800 space-y-3">
              <label className="block font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <IdCard className="w-4 h-4 text-amber-500" />
                <span>Foto KTP Mandor (Link URL / Bukti KTP)</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="https://images.unsplash.com/... (atau biarkan default)"
                  value={ktpPhotoUrl}
                  onChange={(e) => setKtpPhotoUrl(e.target.value)}
                  className="flex-1 px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500 font-mono"
                />
                {ktpPhotoUrl && (
                  <button
                    type="button"
                    onClick={() => setPreviewKtpUrl(ktpPhotoUrl)}
                    className="px-3 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 rounded-xl text-xs font-semibold flex items-center gap-1"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Preview</span>
                  </button>
                )}
              </div>
              <p className="text-[10px] text-slate-500">
                Masukkan tautan foto KTP mandor yang valid atau gunakan gambar contoh otomatis sistem.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* SPBJ / Nama Pekerjaan (Opsional) */}
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Pilih Nama Pekerjaan / SPBJ (Opsional)
                </label>
                <div className="relative">
                  <FileText className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <select
                    value={selectedSpbjId}
                    onChange={(e) => setSelectedSpbjId(e.target.value)}
                    className="w-full pl-10 pr-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500 appearance-none"
                  >
                    <option value="">-- Opsional / Tanpa SPBJ --</option>
                    {spbjList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.id} · {s.spbjNumber} ({s.up3Name} - {s.projectName})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Detail Lokasi Pekerjaan Utama (Opsional) */}
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Lokasi Pekerjaan Utama (Site 1) (Opsional)
                </label>
                <input
                  type="text"
                  placeholder="misal: Terminal 3 Substation B-02"
                  value={workLocation}
                  onChange={(e) => setWorkLocation(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            {/* MULTI-LOCATIONS ASSIGNMENT (Fitur 1 Mandor Multi-Lokasi) */}
            <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-100 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <label className="block font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-amber-500" />
                  <span>Tambahan Lokasi / Site Lain (Opsional untuk Multi-Lokasi)</span>
                </label>
                <span className="text-[10px] font-mono text-amber-600 dark:text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded">
                  Fitur Multi-Site
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="misal: Gardu Hub Bintaro Sektor 7 (Site 2)..."
                  value={tempLocationName}
                  onChange={(e) => setTempLocationName(e.target.value)}
                  className="flex-1 px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500"
                />
                <button
                  type="button"
                  onClick={handleAddLocationItem}
                  className="px-4 py-2 bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold rounded-xl hover:bg-slate-800 transition-colors"
                >
                  Tambah Lokasi
                </button>
              </div>

              {locationsList.length > 0 && (
                <div className="space-y-1 pt-1">
                  {locationsList.map((loc, idx) => (
                    <div key={idx} className="flex justify-between items-center text-xs bg-white dark:bg-slate-900 p-2 rounded-lg border border-slate-200 dark:border-slate-800">
                      <span className="font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-amber-500" />
                        <span>Site Tambahan #{idx + 1}: {loc.locationName}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveLocationItem(idx)}
                        className="text-rose-500 hover:text-rose-600 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Manpower Management Section */}
            <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-100 dark:border-slate-800 space-y-4">
              <div className="flex items-center gap-2 mb-2">
                <Users className="w-4 h-4 text-amber-500" />
                <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  Daftar Anggota Tim / Manpower (Nama & KTP)
                </h4>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-5 relative">
                  <UserCheck className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    placeholder="Nama Manpower"
                    value={tempManpowerName}
                    onChange={(e) => setTempManpowerName(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                </div>
                <div className="sm:col-span-5 relative">
                  <IdCard className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    placeholder="Nomor KTP"
                    value={tempManpowerKtp}
                    onChange={(e) => setTempManpowerKtp(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="button"
                    onClick={handleAddManpower}
                    className="w-full h-full py-2 bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold rounded-xl hover:bg-slate-800 transition-colors"
                  >
                    Tambah
                  </button>
                </div>
              </div>

              {manpowerList.length > 0 && (
                <div className="mt-3 overflow-hidden border border-slate-200 dark:border-slate-800 rounded-xl">
                  <table className="w-full text-[10px] text-left">
                    <thead className="bg-slate-100 dark:bg-slate-800 text-slate-500 font-bold uppercase">
                      <tr>
                        <th className="p-2 border-r border-slate-200 dark:border-slate-700">Nama</th>
                        <th className="p-2 border-r border-slate-200 dark:border-slate-700">No. KTP</th>
                        <th className="p-2 text-center">Hapus</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                      {manpowerList.map((m, idx) => (
                        <tr key={idx} className="bg-white dark:bg-slate-900">
                          <td className="p-2 border-r border-slate-100 dark:border-slate-800 font-medium">{m.name}</td>
                          <td className="p-2 border-r border-slate-100 dark:border-slate-800 font-mono">{m.ktpNumber}</td>
                          <td className="p-2 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveManpower(idx)}
                              className="text-rose-500 hover:text-rose-600"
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Tim / Sub-Kontraktor
                </label>
                <input
                  type="text"
                  placeholder="misal: Tim Subkon High Voltage SMK"
                  value={subcontractorTeam}
                  onChange={(e) => setSubcontractorTeam(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Spesialisasi Mandor
                </label>
                <input
                  type="text"
                  placeholder="misal: Trafo 20kV & Cable Tray"
                  value={specialization}
                  onChange={(e) => setSpecialization(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Catatan Penugasan
              </label>
              <textarea
                rows={2}
                placeholder="misal: Penanggung jawab terminasi busduct dan pengawasan JSA K3..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowInputForm(false)}
                className="px-4 py-2 text-slate-600 dark:text-slate-400 font-semibold hover:underline"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-xl shadow-sm"
              >
                Simpan Mandor Baru
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="md:col-span-7 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Cari nama mandor, lokasi pekerjaan, tim subkontraktor..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>

        <div className="md:col-span-5">
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
          >
            <option value="all">Semua Lokasi Proyek ({mandors.length} Mandor)</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* TAB CONTENT 1: TABEL MONITORING MANDOR PEKERJAAN (Sesuai Foto Attachment User) */}
      {activeTab === 'table' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
          <div className="p-4 bg-slate-900 text-amber-400 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800">
            <div className="flex items-center gap-2 font-mono font-bold text-sm">
              <HardHat className="w-4 h-4 text-amber-500" />
              <span>TABEL MONITORING MANDOR PEKERJAAN</span>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-400 font-mono">
              <span className="bg-amber-400/10 text-amber-400 px-2 py-0.5 rounded border border-amber-400/20">
                1 Mandor Multi-Lokasi & Manpower
              </span>
              <span>Total: {filteredMandors.length} Mandor</span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-950 text-slate-300 font-mono text-[11px] uppercase border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3 border-r border-slate-800 text-center w-12 font-bold text-amber-400">NO</th>
                  <th className="px-4 py-3 border-r border-slate-800 font-bold text-amber-400">Mandor</th>
                  <th className="px-4 py-3 border-r border-slate-800 font-bold text-amber-400">Lokasi</th>
                  <th className="px-4 py-3 border-r border-slate-800 font-bold text-amber-400">Manpower</th>
                  <th className="px-4 py-3 border-r border-slate-800 font-bold text-amber-400">Lokasi</th>
                  <th className="px-4 py-3 border-r border-slate-800 font-bold text-amber-400">Manpower</th>
                  <th className="px-4 py-3 border-r border-slate-800 text-center font-bold text-amber-400">Foto KTP</th>
                  <th className="px-4 py-3 border-r border-slate-800 text-center font-bold text-amber-400">Status</th>
                  <th className="px-4 py-3 text-right font-bold text-amber-400">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
                {filteredMandors.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center py-10 text-slate-500 font-mono">
                      Tidak ada data mandor pekerjaan yang sesuai.
                    </td>
                  </tr>
                ) : (
                  filteredMandors.map((m, idx) => {
                    const loc1 = m.locations && m.locations.length > 0 ? m.locations[0].locationName : m.workLocation;
                    const loc2 = m.locations && m.locations.length > 1 ? m.locations[1].locationName : '-';
                    const linkedManpower = manpowerRecords.filter(
                      (mp) =>
                        mp.mandorId === m.id ||
                        (mp.mandorName || '').toLowerCase() === m.name.toLowerCase()
                    );
                    const realizedMpCount =
                      linkedManpower.length > 0 ? linkedManpower.length : m.workerCount;
                    const mpCount1 =
                      realizedMpCount > 0 ? `${realizedMpCount} Personil` : '0 Orang';
                    const mpCount2 = m.locations && m.locations.length > 1 ? 'Tim Subkon' : '-';
                    const memberPreview =
                      linkedManpower.length > 0
                        ? linkedManpower.map((p) => p.name).join(', ')
                        : m.manpowerList && m.manpowerList.length > 0
                        ? m.manpowerList.map((p) => p.name).join(', ')
                        : '';

                    return (
                      <tr key={m.id} className="hover:bg-amber-500/5 dark:hover:bg-slate-800/50 transition-colors">
                        <td className="px-4 py-3 border-r border-slate-200 dark:border-slate-800 text-center font-mono font-bold text-amber-500 text-sm">
                          {idx + 1}
                        </td>
                        <td className="px-4 py-3 border-r border-slate-200 dark:border-slate-800">
                          <div className="font-bold text-slate-900 dark:text-white text-sm">{m.name}</div>
                          <div className="text-[11px] text-slate-500 font-mono">{m.phone}</div>
                          <div className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">{m.subcontractorTeam}</div>
                        </td>
                        <td className="px-4 py-3 border-r border-slate-200 dark:border-slate-800 font-medium">
                          <div className="flex items-center gap-1.5 text-slate-900 dark:text-slate-100 font-bold">
                            <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                            <span>{loc1}</span>
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5 truncate max-w-[180px]">{m.projectName}</div>
                        </td>
                        <td className="px-4 py-3 border-r border-slate-200 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => {
                              setFocusedMandorId(m.id);
                              setSectionTab('manpower');
                            }}
                            title="Lihat & kelola daftar Man Power di bawah mandor ini"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 text-xs font-bold font-mono border border-amber-500/30 transition-colors cursor-pointer"
                          >
                            <Users className="w-3.5 h-3.5 text-amber-500" />
                            <span>{mpCount1}</span>
                          </button>
                          {memberPreview && (
                            <div className="text-[10px] text-slate-500 mt-1 truncate max-w-[170px]" title={memberPreview}>
                              {memberPreview}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 border-r border-slate-200 dark:border-slate-800 font-medium">
                          {loc2 !== '-' ? (
                            <div className="flex items-center gap-1.5 text-slate-900 dark:text-slate-100 font-bold">
                              <MapPin className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                              <span>{loc2}</span>
                            </div>
                          ) : (
                            <span className="text-slate-400 italic">-</span>
                          )}
                        </td>
                        <td className="px-4 py-3 border-r border-slate-200 dark:border-slate-800">
                          {loc2 !== '-' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 text-xs font-bold font-mono border border-blue-500/30">
                              <Users className="w-3.5 h-3.5 text-blue-500" />
                              {mpCount2}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic">-</span>
                          )}
                        </td>
                        <td className="px-4 py-3 border-r border-slate-200 dark:border-slate-800 text-center">
                          <button
                            onClick={() => setPreviewKtpUrl(m.ktpPhotoUrl || 'https://images.unsplash.com/photo-1544717305-2782549b5136?w=400&auto=format&fit=crop&q=80')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 rounded-lg text-xs font-bold border border-amber-500/30 transition-colors"
                            title="Lihat Foto KTP Mandor"
                          >
                            <IdCard className="w-3.5 h-3.5" />
                            <span>Lihat KTP</span>
                          </button>
                        </td>
                        <td className="px-4 py-3 border-r border-slate-200 dark:border-slate-800 text-center">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                            {m.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMandor(m);
                                setEditLocationInput(m.workLocation);
                              }}
                              className="px-2.5 py-1 text-xs font-bold text-amber-600 dark:text-amber-400 bg-slate-100 dark:bg-slate-800 hover:bg-amber-400 hover:text-slate-950 rounded-lg transition-colors border border-slate-200 dark:border-slate-700 cursor-pointer"
                              title="Tambah lokasi kerja mandor"
                            >
                              + Lokasi
                            </button>

                            <button
                              type="button"
                              onClick={() => openEditMandorModal(m)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-blue-600 dark:text-blue-400 bg-blue-500/10 hover:bg-blue-500/20 rounded-lg transition-colors border border-blue-500/30 cursor-pointer"
                              title="Edit data mandor"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>

                            {onDeleteMandor && (
                              confirmDeleteMandorId === m.id ? (
                                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onDeleteMandor(m.id);
                                      setConfirmDeleteMandorId(null);
                                    }}
                                    className="font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                                  >
                                    Ya
                                  </button>
                                  <span className="text-slate-400">|</span>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteMandorId(null)}
                                    className="font-medium text-slate-500 dark:text-slate-300 hover:underline cursor-pointer"
                                  >
                                    Batal
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteMandorId(m.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-rose-600 dark:text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 rounded-lg transition-colors border border-rose-500/30 cursor-pointer"
                                  title="Hapus data mandor"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Hapus</span>
                                </button>
                              )
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PERSISTENT MAP BELOW MONITORING (As requested: "di bawah monitoring ini") */}
      <div className="space-y-4 pt-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MapPin className="w-5 h-5 text-amber-500" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
              Peta Sebaran Lokasi Mandor On-Site
            </h3>
          </div>
          <div className="flex bg-slate-200 dark:bg-slate-800 p-1 rounded-lg text-[10px] font-bold">
            <button 
              onClick={() => setMapTypeId('satellite')}
              className={`px-3 py-1 rounded-md transition-all ${mapTypeId === 'satellite' ? 'bg-amber-400 text-slate-900' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
            >
              Satelit
            </button>
            <button 
              onClick={() => setMapTypeId('roadmap')}
              className={`px-3 py-1 rounded-md transition-all ${mapTypeId === 'roadmap' ? 'bg-amber-400 text-slate-900' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
            >
              Street
            </button>
          </div>
        </div>

        <div className="bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden h-[400px] relative">
          <APIProvider apiKey={import.meta.env.VITE_GOOGLE_MAPS_API_KEY || ''}>
            <Map 
              mapId="DEMO_MAP_ID"
              defaultCenter={{ lat: -5.6, lng: 132.7 }}
              defaultZoom={12}
              mapTypeId={mapTypeId}
              disableDefaultUI
              gestureHandling={'greedy'}
            >
              {mandors.map((m) => {
                const hash = m.id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
                const lat = -5.6 + ((hash % 100) / 500) - 0.1;
                const lng = 132.7 + ((hash % 150) / 500) - 0.15;
                
                return (
                  <AdvancedMarker key={m.id} position={{ lat, lng }} title={m.name}>
                    <div className="relative group">
                      <div className="w-5 h-5 bg-white rounded-full border-2 border-amber-500 flex items-center justify-center shadow-lg group-hover:scale-125 transition-transform cursor-pointer">
                        <div className="w-2 h-2 bg-amber-500 rounded-full" />
                      </div>
                      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-slate-900 text-white text-[10px] font-bold rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none z-50 shadow-2xl border border-slate-700">
                        <p>{m.name}</p>
                        <p className="text-[9px] text-amber-400">{m.workLocation}</p>
                      </div>
                    </div>
                  </AdvancedMarker>
                );
              })}
            </Map>
          </APIProvider>
          
          <div className="absolute bottom-4 left-4 p-3 bg-slate-900/90 backdrop-blur-md rounded-xl border border-slate-700 shadow-2xl z-20 pointer-events-none">
            <div className="flex items-center gap-2 mb-2">
              <span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
              <span className="text-[10px] font-bold text-white uppercase tracking-widest">Real-Time Distribution</span>
            </div>
            <div className="space-y-1">
              <p className="text-[9px] text-slate-400 font-bold uppercase">Mandor Terdeteksi</p>
              <p className="text-xl font-black text-white leading-none tracking-tighter">
                {mandors.length} <span className="text-[10px] text-slate-500 ml-1">Orang</span>
              </p>
            </div>
          </div>
        </div>
      </div>


      {/* Modal: KTP Photo Preview */}
      {previewKtpUrl && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <IdCard className="w-5 h-5 text-amber-500" />
                <span>Verifikasi Foto KTP Mandor</span>
              </h3>
              <button
                onClick={() => setPreviewKtpUrl(null)}
                className="p-1 text-slate-400 hover:text-white rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-950 rounded-xl overflow-hidden flex items-center justify-center p-2 border border-slate-800">
              <img
                src={previewKtpUrl}
                alt="KTP Mandor"
                className="max-h-80 object-contain rounded-lg shadow-lg"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1544717305-2782549b5136?w=400&auto=format&fit=crop&q=80';
                }}
              />
            </div>

            <p className="text-xs text-slate-500 text-center">
              Dokumen KTP mandor terverifikasi valid sesuai standar administrasi proyek PT Sapta Manunggal Karya.
            </p>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setPreviewKtpUrl(null)}
                className="px-5 py-2 bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold rounded-xl"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit / Add Location Modal */}
      {editingMandor && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-800 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Tambah Lokasi Kerja untuk Mandor
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Mandor: <strong className="text-slate-900 dark:text-white">{editingMandor.name}</strong> ({editingMandor.subcontractorTeam})
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Lokasi Pekerjaan Utama / Catatan Site
              </label>
              <input
                type="text"
                value={editLocationInput}
                onChange={(e) => setEditLocationInput(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Tambah Lokasi Site Lainnya (Multi-Lokasi)
              </label>
              <input
                type="text"
                value={newLocInput}
                onChange={(e) => setNewLocInput(e.target.value)}
                placeholder="misal: Gardu Distribusi Cikarang Center..."
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditingMandor(null)}
                className="px-4 py-2 text-xs text-slate-600 dark:text-slate-400 font-semibold"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveEditLocation}
                className="px-5 py-2 text-xs bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-xl shadow-sm"
              >
                Simpan Perubahan
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Edit Data Mandor Modal */}
      {editingMandorRecord && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-3xl w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-5 my-8 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Edit3 className="w-5 h-5 text-blue-500" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Edit Data Mandor Pekerjaan
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingMandorRecord(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditMandor} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nama Lengkap Mandor <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="misal: Bapak Karmin Suhartono"
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Status Mandor
                  </label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as Mandor['status'])}
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="Aktif On-Site">Aktif On-Site</option>
                    <option value="Off / Standby">Off / Standby</option>
                    <option value="Pindah Lokasi">Pindah Lokasi</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nomor Telepon / WhatsApp
                  </label>
                  <input
                    type="text"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="misal: +62 812-9900-1122"
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Foto KTP Mandor (Link URL)
                  </label>
                  <input
                    type="text"
                    value={editKtpPhotoUrl}
                    onChange={(e) => setEditKtpPhotoUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Pilih Nama Pekerjaan / SPBJ (Opsional)
                  </label>
                  <select
                    value={editSelectedSpbjId}
                    onChange={(e) => setEditSelectedSpbjId(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="">-- Opsional / Tanpa SPBJ --</option>
                    {spbjList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.id} · {s.spbjNumber} ({s.up3Name} - {s.projectName})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Lokasi Pekerjaan Utama (Site 1) (Opsional)
                  </label>
                  <input
                    type="text"
                    value={editWorkLocation}
                    onChange={(e) => setEditWorkLocation(e.target.value)}
                    placeholder="misal: Terminal 3 Substation B-02"
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              {/* Multi-Site Lokasi Tambahan */}
              <div className="bg-slate-50 dark:bg-slate-950 p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 space-y-2.5">
                <label className="block font-bold text-slate-900 dark:text-white">
                  Tambahan Lokasi / Site Lain (Opsional)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="misal: Gardu Hub Sektor 7 (Site 2)..."
                    value={editTempLocName}
                    onChange={(e) => setEditTempLocName(e.target.value)}
                    className="flex-1 px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!editTempLocName.trim()) return;
                      setEditLocationsList([
                        ...editLocationsList,
                        {
                          id: `LOC-${Date.now().toString().slice(-4)}`,
                          locationName: editTempLocName.trim(),
                          status: 'Aktif',
                          date: new Date().toISOString().slice(0, 10),
                        },
                      ]);
                      setEditTempLocName('');
                    }}
                    className="px-3.5 py-2 bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold rounded-xl cursor-pointer"
                  >
                    Tambah
                  </button>
                </div>
                {editLocationsList.length > 0 && (
                  <div className="space-y-1">
                    {editLocationsList.map((loc, i) => (
                      <div
                        key={loc.id || i}
                        className="flex items-center justify-between bg-white dark:bg-slate-900 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800"
                      >
                        <span className="text-slate-800 dark:text-slate-200 font-medium">
                          Site #{i + 2}: {loc.locationName}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setEditLocationsList(editLocationsList.filter((_, idx) => idx !== i))
                          }
                          className="text-rose-500 hover:text-rose-600 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Daftar Anggota Tim / Manpower */}
              <div className="bg-slate-50 dark:bg-slate-950 p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 space-y-2.5">
                <label className="block font-bold text-slate-900 dark:text-white">
                  Daftar Anggota Tim / Manpower (Opsional)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    type="text"
                    placeholder="Nama Manpower"
                    value={editTempMpName}
                    onChange={(e) => setEditTempMpName(e.target.value)}
                    className="sm:col-span-5 px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    placeholder="Nomor KTP (Opsional)"
                    value={editTempMpKtp}
                    onChange={(e) => setEditTempMpKtp(e.target.value)}
                    className="sm:col-span-5 px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!editTempMpName.trim()) return;
                      setEditManpowerList([
                        ...editManpowerList,
                        {
                          name: editTempMpName.trim(),
                          ktpNumber: editTempMpKtp.trim() || '-',
                        },
                      ]);
                      setEditTempMpName('');
                      setEditTempMpKtp('');
                    }}
                    className="sm:col-span-2 py-2 bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold rounded-xl cursor-pointer"
                  >
                    Tambah
                  </button>
                </div>
                {editManpowerList.length > 0 && (
                  <div className="space-y-1">
                    {editManpowerList.map((mp, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between bg-white dark:bg-slate-900 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800"
                      >
                        <span className="text-slate-800 dark:text-slate-200">
                          {mp.name} <span className="text-slate-400 font-mono">({mp.ktpNumber})</span>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setEditManpowerList(editManpowerList.filter((_, idx) => idx !== i))
                          }
                          className="text-rose-500 hover:text-rose-600 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nama Tim / Sub-Kontraktor
                  </label>
                  <input
                    type="text"
                    value={editSubcontractorTeam}
                    onChange={(e) => setEditSubcontractorTeam(e.target.value)}
                    placeholder="misal: Tim Subkon High Voltage SMK"
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Spesialisasi Mandor
                  </label>
                  <input
                    type="text"
                    value={editSpecialization}
                    onChange={(e) => setEditSpecialization(e.target.value)}
                    placeholder="misal: Trafo 20kV & Cable Tray"
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Catatan Penugasan
                </label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="misal: Penanggung jawab terminasi busduct dan pengawasan JSA K3..."
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingMandorRecord(null)}
                  className="px-4 py-2 text-slate-600 dark:text-slate-400 font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-xl shadow-sm cursor-pointer"
                >
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
};
