import React, { useState } from 'react';
import { 
  FileSpreadsheet, 
  Plus, 
  Download, 
  Search, 
  Filter, 
  DollarSign, 
  TrendingUp, 
  CheckCircle2, 
  PieChart, 
  Trash2, 
  Edit3,
  X,
  Building,
  Layers
} from 'lucide-react';
import { BoqItem, SpbjContract } from '../types';
import { exportBoqPDF } from '../utils/pdfExport';

interface BoqViewProps {
  boqItems: BoqItem[];
  spbjList: SpbjContract[];
  onAddBoqItem: (newItem: BoqItem) => void;
  onUpdateBoqItem: (updatedItem: BoqItem) => void;
  onDeleteBoqItem: (id: string) => void;
}

export const BoqView: React.FC<BoqViewProps> = ({
  boqItems,
  spbjList,
  onAddBoqItem,
  onUpdateBoqItem,
  onDeleteBoqItem,
}) => {
  const [selectedSpbjId, setSelectedSpbjId] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'table' | 'live-paper'>('table');

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [editingItem, setEditingItem] = useState<BoqItem | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const notify = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 3000);
  };

  // Form State for Add
  const [formItemCode, setFormItemCode] = useState('');
  const [formSpbjId, setFormSpbjId] = useState(spbjList[0]?.id || 'SPBJ-001');
  const [formCategory, setFormCategory] = useState('Pekerjaan JTM (Jaringan Tegangan Menengah)');
  const [formMaterialOrWork, setFormMaterialOrWork] = useState('');
  const [formUnit, setFormUnit] = useState('btg');
  const [formContractVolume, setFormContractVolume] = useState<number>(0);
  const [formRealizedVolume, setFormRealizedVolume] = useState<number>(0);
  const [formUnitPrice, setFormUnitPrice] = useState<number>(0);

  // Form State for Edit Realization
  const [editRealizedVolume, setEditRealizedVolume] = useState<number>(0);

  // Filter Items
  const filteredItems = boqItems.filter((item) => {
    const matchesSpbj = selectedSpbjId === 'all' || item.spbjId === selectedSpbjId;
    const matchesCategory = selectedCategory === 'all' || item.category === selectedCategory;
    const matchesSearch = 
      item.materialOrWork.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.itemCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.category.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesSpbj && matchesCategory && matchesSearch;
  });

  // Calculate Summary Metrics
  const totalContractValue = filteredItems.reduce((acc, item) => acc + item.totalPrice, 0);
  const totalRealizedValue = filteredItems.reduce((acc, item) => acc + item.realizedPrice, 0);
  const remainingValue = totalContractValue - totalRealizedValue;
  const overallProgressPercentage = totalContractValue > 0 
    ? (totalRealizedValue / totalContractValue) * 100 
    : 0;

  // Categories list
  const categoriesList = Array.from(new Set(boqItems.map(i => i.category)));

  // Format IDR Helper
  const formatRupiah = (val: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(val);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formMaterialOrWork.trim() || formContractVolume <= 0) return;

    const totalPrice = formContractVolume * formUnitPrice;
    const realizedPrice = formRealizedVolume * formUnitPrice;

    const newItem: BoqItem = {
      id: `BOQ-${Date.now().toString().slice(-4)}`,
      itemCode: formItemCode.trim() || `BOQ-${Math.floor(100 + Math.random() * 900)}`,
      spbjId: formSpbjId,
      category: formCategory,
      materialOrWork: formMaterialOrWork.trim(),
      unit: formUnit,
      contractVolume: Number(formContractVolume),
      realizedVolume: Number(formRealizedVolume),
      unitPrice: Number(formUnitPrice),
      totalPrice,
      realizedPrice,
    };

    onAddBoqItem(newItem);
    setIsAddModalOpen(false);

    // Reset Form
    setFormItemCode('');
    setFormMaterialOrWork('');
    setFormContractVolume(0);
    setFormRealizedVolume(0);
    setFormUnitPrice(0);
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;

    const newRealizedVol = Number(editRealizedVolume);
    const newRealizedPrice = newRealizedVol * editingItem.unitPrice;

    const updatedItem: BoqItem = {
      ...editingItem,
      realizedVolume: newRealizedVol,
      realizedPrice: newRealizedPrice,
    };

    onUpdateBoqItem(updatedItem);
    setEditingItem(null);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Toast Notice */}
      {statusMessage && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-3 bg-emerald-600 text-white px-4 py-2.5 rounded-xl shadow-xl text-xs font-bold">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Header Title Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <FileSpreadsheet className="w-6 h-6 text-blue-900 dark:text-blue-400" />
            <span>Bill of Quantities (BOQ) & RAB Pekerjaan</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Kelola rincian volume kontrak, harga satuan, realisasi progres fisik, dan total nilai SPBJ PLN / Client.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-slate-200/80 dark:bg-slate-800 p-1 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700/80">
            <button
              onClick={() => setViewMode('table')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                viewMode === 'table'
                  ? 'app-accent-btn font-bold'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Tabel Standar
            </button>
            <button
              onClick={() => setViewMode('live-paper')}
              className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                viewMode === 'live-paper'
                  ? 'app-accent-btn font-bold'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Live Paper Kertas Kerja</span>
            </button>
          </div>

          {boqItems.length > 0 && (
            <button
              onClick={() => {
                boqItems.forEach((i) => onDeleteBoqItem(i.id));
                notify('Seluruh daftar item BOQ berhasil dihapus.');
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-rose-600/10 hover:bg-rose-600 text-rose-600 hover:text-white font-bold rounded-xl text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 border border-rose-600/20"
              title="Hapus Semua Item BOQ"
            >
              <Trash2 className="w-4 h-4" />
              <span>Hapus Semua</span>
            </button>
          )}

          <button
            onClick={() => exportBoqPDF(boqItems, spbjList, selectedSpbjId)}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs transition-colors shadow-sm cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>Export PDF</span>
          </button>

          <button
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2 app-accent-btn font-bold rounded-xl text-xs cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>+ Item BOQ</span>
          </button>
        </div>
      </div>

      {viewMode === 'live-paper' ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 shadow-xl space-y-6">
          {/* Formal Letterhead */}
          <div className="border-b-2 border-blue-900 pb-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <span className="text-[10px] font-bold text-blue-900 dark:text-blue-400 tracking-widest uppercase block mb-1">
                PT SAPTA MANUNGGAL KARYA · DIVISI ME
              </span>
              <h1 className="text-xl font-extrabold text-slate-900 dark:text-white uppercase tracking-tight">
                Live Working Paper — Kertas Kerja BOQ & RAB Proyek PLN
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Dokumen Kertas Kerja Keuangan & Progres Fisik Real-Time per SPBJ Kontrak
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => window.print()}
                className="px-4 py-2 bg-blue-900 text-white text-xs font-bold rounded-xl hover:bg-blue-800 shadow-sm flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Cetak / Print Live Paper</span>
              </button>
              <button
                onClick={() => setViewMode('table')}
                className="px-4 py-2 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-xl hover:bg-slate-300"
              >
                Kembali ke Tabel
              </button>
            </div>
          </div>

          {/* SPBJ Filter Bar in Live Paper */}
          <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-xs font-bold">
              <span className="text-slate-500">Filter SPBJ Kontrak:</span>
              <select
                value={selectedSpbjId}
                onChange={(e) => setSelectedSpbjId(e.target.value)}
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-bold rounded-lg px-3 py-1.5"
              >
                <option value="all">Semua Kontrak SPBJ ({spbjList.length})</option>
                {spbjList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.spbjNumber} ({s.up3Name})
                  </option>
                ))}
              </select>
            </div>
            <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400 font-bold">
              Status: Live Calculation Active ({filteredItems.length} Item)
            </span>
          </div>

          {/* Executive Summary Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
              <span className="text-slate-500 block">Total Nilai Kontrak BOQ</span>
              <strong className="text-sm font-bold text-slate-900 dark:text-white font-mono mt-0.5 block">{formatRupiah(totalContractValue)}</strong>
            </div>
            <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
              <span className="text-slate-500 block">Realisasi Biaya Lapangan</span>
              <strong className="text-sm font-bold text-emerald-600 dark:text-emerald-400 font-mono mt-0.5 block">{formatRupiah(totalRealizedValue)}</strong>
            </div>
            <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
              <span className="text-slate-500 block">Sisa Anggaran Alokasi</span>
              <strong className="text-sm font-bold text-amber-600 dark:text-amber-400 font-mono mt-0.5 block">{formatRupiah(remainingValue)}</strong>
            </div>
            <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
              <span className="text-slate-500 block">Rata-Rata Progres Fisik</span>
              <strong className="text-sm font-bold text-blue-600 dark:text-blue-400 font-mono mt-0.5 block">{overallProgressPercentage.toFixed(1)}%</strong>
            </div>
          </div>

          {/* Live Working Paper Table */}
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#002060] text-white uppercase font-bold text-[10px] tracking-wider">
                <tr>
                  <th className="py-3 px-3">No</th>
                  <th className="py-3 px-3">Kategori & Uraian Pekerjaan</th>
                  <th className="py-3 px-3">Sat</th>
                  <th className="py-3 px-3 text-right">Vol Kontrak</th>
                  <th className="py-3 px-3 text-right">Vol Realisasi</th>
                  <th className="py-3 px-3 text-center">Progres (%)</th>
                  <th className="py-3 px-3 text-right">Harga Satuan</th>
                  <th className="py-3 px-3 text-right">Total Kontrak (Rp)</th>
                  <th className="py-3 px-3 text-right">Realisasi (Rp)</th>
                  <th className="py-3 px-3 text-right">Deviasi (Rp)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-medium">
                {filteredItems.map((item, idx) => {
                  const progress = item.contractVolume > 0 ? (item.realizedVolume / item.contractVolume) * 100 : 0;
                  const deviasi = (item.realizedPrice || 0) - item.totalPrice;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-3 font-mono text-slate-500">{idx + 1}</td>
                      <td className="py-3 px-3">
                        <strong className="text-slate-900 dark:text-white block">{item.materialOrWork}</strong>
                        <span className="text-[10px] text-slate-500">{item.category}</span>
                      </td>
                      <td className="py-3 px-3 text-slate-600 dark:text-slate-400">{item.unit}</td>
                      <td className="py-3 px-3 text-right font-mono">{item.contractVolume}</td>
                      <td className="py-3 px-3 text-right font-mono text-emerald-600 dark:text-emerald-400 font-bold">{item.realizedVolume}</td>
                      <td className="py-3 px-3 text-center">
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400">
                          {progress.toFixed(1)}%
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono">{formatRupiah(item.unitPrice)}</td>
                      <td className="py-3 px-3 text-right font-mono font-bold">{formatRupiah(item.totalPrice)}</td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">{formatRupiah(item.realizedPrice || 0)}</td>
                      <td className={`py-3 px-3 text-right font-mono font-bold ${deviasi > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                        {formatRupiah(deviasi)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Signature & Verification Block */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-8 border-t border-slate-200 dark:border-slate-800 text-center text-xs">
            <div className="space-y-12">
              <p className="font-semibold text-slate-600 dark:text-slate-400">Disusun Oleh,</p>
              <div className="border-b border-slate-400 w-3/4 mx-auto" />
              <p className="font-bold text-slate-900 dark:text-white">Estimator & Cost Control</p>
            </div>
            <div className="space-y-12">
              <p className="font-semibold text-slate-600 dark:text-slate-400">Disetujui Oleh,</p>
              <div className="border-b border-slate-400 w-3/4 mx-auto" />
              <p className="font-bold text-slate-900 dark:text-white">Project Manager PLN / SMK</p>
            </div>
            <div className="space-y-12">
              <p className="font-semibold text-slate-600 dark:text-slate-400">Diketahui Oleh,</p>
              <div className="border-b border-slate-400 w-3/4 mx-auto" />
              <p className="font-bold text-slate-900 dark:text-white">Direktur Operasional PT Sapta Manunggal Karya</p>
            </div>
          </div>
        </div>
      ) : (
        <>

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold">
            <span>Total Anggaran Kontrak BOQ</span>
            <div className="p-2 bg-blue-500/10 text-blue-600 dark:text-blue-400 rounded-xl">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl font-bold text-slate-900 dark:text-white">
            {formatRupiah(totalContractValue)}
          </p>
          <p className="text-[11px] text-slate-500 font-mono">
            {filteredItems.length} Item Pekerjaan Terdaftar
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold">
            <span>Realisasi Biaya Lapangan</span>
            <div className="p-2 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-xl">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
            {formatRupiah(totalRealizedValue)}
          </p>
          <p className="text-[11px] text-slate-500 font-mono">
            {overallProgressPercentage.toFixed(1)}% dari Total Kontrak
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold">
            <span>Sisa Anggaran Belum Terpakai</span>
            <div className="p-2 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-xl">
              <PieChart className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl font-bold text-amber-600 dark:text-amber-400">
            {formatRupiah(remainingValue)}
          </p>
          <p className="text-[11px] text-slate-500 font-mono">
            {(100 - overallProgressPercentage).toFixed(1)}% Sisa Alokasi Biaya
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold">
            <span>Rata-Rata Progres Fisik BOQ</span>
            <div className="p-2 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-xl">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-900 dark:text-white">
              {overallProgressPercentage.toFixed(1)}%
            </span>
          </div>
          {/* Progres Bar */}
          <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden mt-1">
            <div 
              className="bg-blue-600 h-full rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, overallProgressPercentage)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Filter and Search Toolbar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          {/* SPBJ Filter Dropdown */}
          <div className="flex items-center gap-2">
            <Building className="w-4 h-4 text-slate-400 shrink-0" />
            <select
              value={selectedSpbjId}
              onChange={(e) => setSelectedSpbjId(e.target.value)}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-900"
            >
              <option value="all">Semua Kontrak SPBJ</option>
              {spbjList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id} · {s.spbjNumber} ({s.up3Name} - {s.projectName})
                </option>
              ))}
            </select>
          </div>

          {/* Category Filter Dropdown */}
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-slate-400 shrink-0" />
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-900"
            >
              <option value="all">Semua Kategori Pekerjaan</option>
              {categoriesList.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Search Bar */}
        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Cari kode/uraian pekerjaan..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 pl-9 pr-4 py-2 rounded-xl text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-900"
          />
        </div>
      </div>

      {/* BOQ Items Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="app-table-head text-white uppercase text-[11px] font-bold">
                <th className="p-3.5 text-center">NO</th>
                <th className="p-3.5">KATEGORI & URAIAN PEKERJAAN</th>
                <th className="p-3.5 text-center">SATUAN</th>
                <th className="p-3.5 text-right">VOL KONTRAK</th>
                <th className="p-3.5 text-right">VOL REALISASI</th>
                <th className="p-3.5 text-center">PROGRES (%)</th>
                <th className="p-3.5 text-right">HARGA SATUAN (RP)</th>
                <th className="p-3.5 text-right">TOTAL KONTRAK (RP)</th>
                <th className="p-3.5 text-right">REALISASI (RP)</th>
                <th className="p-3.5 text-center">AKSI</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-slate-500 dark:text-slate-400">
                    Tidak ada data item BOQ yang cocok dengan filter.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item, idx) => {
                  const progressPct = item.contractVolume > 0 
                    ? Math.min(100, (item.realizedVolume / item.contractVolume) * 100) 
                    : 0;

                  const spbj = spbjList.find(s => s.id === item.spbjId);

                  return (
                    <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="p-3.5 text-center font-mono font-bold text-slate-500">{idx + 1}</td>
                      <td className="p-3.5">
                        <span className="text-[10px] font-mono uppercase text-blue-600 dark:text-blue-400 block font-semibold">
                          {item.category} {spbj ? `· ${spbj.up3Name}` : ''}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white block mt-0.5">
                          {item.materialOrWork}
                        </span>
                      </td>
                      <td className="p-3.5 text-center font-mono text-slate-600 dark:text-slate-300">
                        {item.unit}
                      </td>
                      <td className="p-3.5 text-right font-mono font-semibold">
                        {item.contractVolume.toLocaleString('id-ID')}
                      </td>
                      <td className="p-3.5 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {item.realizedVolume.toLocaleString('id-ID')}
                      </td>
                      <td className="p-3.5 text-center">
                        <div className="flex flex-col items-center">
                          <span className="font-bold text-xs font-mono">{progressPct.toFixed(1)}%</span>
                          <div className="w-16 bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full overflow-hidden mt-1">
                            <div 
                              className={`h-full rounded-full ${progressPct >= 100 ? 'bg-emerald-500' : 'bg-blue-600'}`}
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="p-3.5 text-right font-mono">
                        {formatRupiah(item.unitPrice)}
                      </td>
                      <td className="p-3.5 text-right font-mono font-bold text-slate-900 dark:text-white">
                        {formatRupiah(item.totalPrice)}
                      </td>
                      <td className="p-3.5 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {formatRupiah(item.realizedPrice)}
                      </td>
                      <td className="p-3.5 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => {
                              setEditingItem(item);
                              setEditRealizedVolume(item.realizedVolume);
                            }}
                            className="p-1.5 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-lg transition-colors"
                            title="Update Realisasi Volume"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>

                          <button
                            onClick={() => {
                              onDeleteBoqItem(item.id);
                              notify(`Item BOQ "${item.materialOrWork}" dihapus.`);
                            }}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/30 rounded-lg transition-colors cursor-pointer"
                            title="Hapus Item"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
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

      {/* Modal: Tambah Item BOQ Baru */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="bg-[#002060] p-4 text-white flex items-center justify-between">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-amber-400" />
                <span>Tambah Item BOQ & RAB Baru</span>
              </h3>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1 text-slate-300 hover:text-white rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Kode Item BOQ
                  </label>
                  <input
                    type="text"
                    placeholder="misal: BOQ-JTM-04"
                    value={formItemCode}
                    onChange={(e) => setFormItemCode(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2.5 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-900"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Kontrak SPBJ PLN / UP3
                  </label>
                  <select
                    value={formSpbjId}
                    onChange={(e) => setFormSpbjId(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2.5 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-900"
                  >
                    {spbjList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.id} · {s.spbjNumber} ({s.up3Name} - {s.projectName})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                  Kategori Pekerjaan
                </label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2.5 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-900"
                >
                  <option value="Pekerjaan JTM (Jaringan Tegangan Menengah)">Pekerjaan JTM (Jaringan Tegangan Menengah)</option>
                  <option value="Pekerjaan JTR (Jaringan Tegangan Rendah)">Pekerjaan JTR (Jaringan Tegangan Rendah)</option>
                  <option value="Pekerjaan Gardu Distribusi">Pekerjaan Gardu Distribusi</option>
                  <option value="Pekerjaan Sipil / Pondasi">Pekerjaan Sipil / Pondasi</option>
                  <option value="Pekerjaan Penyambungan / SR">Pekerjaan Penyambungan / SR</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                  Uraian Pekerjaan / Material <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={2}
                  placeholder="Deskripsi pekerjaan atau material..."
                  value={formMaterialOrWork}
                  onChange={(e) => setFormMaterialOrWork(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2.5 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Satuan
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="btg, mtr, set..."
                    value={formUnit}
                    onChange={(e) => setFormUnit(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2.5 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-900"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Volume Kontrak <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="any"
                    value={formContractVolume}
                    onChange={(e) => setFormContractVolume(Number(e.target.value))}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2.5 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-900"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Realisasi Volume Initial
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={formRealizedVolume}
                    onChange={(e) => setFormRealizedVolume(Number(e.target.value))}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2.5 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                  Harga Satuan Kontrak (Rp)
                </label>
                <input
                  type="number"
                  min="0"
                  placeholder="0"
                  value={formUnitPrice}
                  onChange={(e) => setFormUnitPrice(Number(e.target.value))}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2.5 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-900 font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold rounded-xl shadow-sm"
                >
                  Simpan Item BOQ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Realisasi Volume */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="bg-[#002060] p-4 text-white flex items-center justify-between">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-amber-400" />
                <span>Update Realisasi Volume Lapangan</span>
              </h3>
              <button
                onClick={() => setEditingItem(null)}
                className="p-1 text-slate-300 hover:text-white rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="p-6 space-y-4">
              <div className="bg-slate-50 dark:bg-slate-800/50 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1">
                <span className="text-[10px] font-mono text-amber-600 dark:text-amber-400 font-bold block">
                  {editingItem.itemCode} · {editingItem.category}
                </span>
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  {editingItem.materialOrWork}
                </p>
                <div className="text-[11px] text-slate-500 flex justify-between pt-1">
                  <span>Volume Kontrak: <strong>{editingItem.contractVolume} {editingItem.unit}</strong></span>
                  <span>Harga Satuan: <strong>{formatRupiah(editingItem.unitPrice)}</strong></span>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                  Volume Realisasi Terkini ({editingItem.unit}) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  step="any"
                  value={editRealizedVolume}
                  onChange={(e) => setEditRealizedVolume(Number(e.target.value))}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2.5 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-900 font-bold font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl shadow-sm"
                >
                  Simpan Realisasi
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
