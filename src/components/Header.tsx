import React, { useState, useRef, useEffect } from 'react';
import { Menu, Wifi, WifiOff, Palette, Sun, Moon, Check } from 'lucide-react';
import { UserAccount } from '../types';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { PWAInstallButton } from './PWAInstallButton';
import { APP_THEME_PRESETS, AppColorTheme } from '../utils/themePresets';

interface HeaderProps {
  activeTab: string;
  totalWorkersOnSite: number;
  setSidebarOpen: (open: boolean) => void;
  currentUser?: UserAccount | null;
  onLogout?: () => void;
  darkMode?: boolean;
  setDarkMode?: (val: boolean) => void;
  colorTheme?: AppColorTheme;
  setColorTheme?: (theme: AppColorTheme) => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setSidebarOpen,
  darkMode = false,
  setDarkMode,
  colorTheme = 'cobalt',
  setColorTheme,
}) => {
  const isOnline = useOnlineStatus();
  const [themeOpen, setThemeOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setThemeOpen(false);
      }
    };
    if (themeOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [themeOpen]);

  const activePreset =
    APP_THEME_PRESETS.find((t) => t.id === colorTheme) || APP_THEME_PRESETS[0];

  const getTabTitle = (tab: string) => {
    switch (tab) {
      case 'dashboard': return 'Ringkasan Proyek & Peta Lapangan';
      case 'attendance': return 'Pekerja & Absensi';
      case 'spbj': return 'Daftar Pekerjaan & Rangkuman';
      case 'spbj-list': return 'Daftar Pekerjaan';
      case 'spbj-summary': return 'Rangkuman';
      case 'persiapan-pekerjaan': return 'Persiapan Pekerjaan & Kesiapan Lapangan';
      case 'boq': return 'Bill of Quantities (BOQ) & RAB Pekerjaan';
      case 'perhitungan-manual': return 'Perhitungan Manual Pekerjaan (Deviasi & Surplus)';
      case 'alokasi-material': return 'Alokasi Material Per Lokasi Pekerjaan';
      case 'data-hit': return 'Data Hit (Matriks Material KON / REA / SEL)';
      case 'data-hit-emergency': return 'Data Hit — Pekerjaan Emergency UP3 Ambon';
      case 'pembayaran-mandor': return 'Pembayaran Mandor (Harga Satuan Borongan)';
      case 'pengambilan-material': return 'Pengambilan Material PLN (KODE 1-7 / TUG 1-10)';
      case 'file-material': return 'FILE MATERIAL (Import PDF & JPG per SPBJ)';
      case 'presentation': return 'Mode Presentasi & Slide Eksekutif';
      case 'whatsapp-report': return 'Pelaporan Pekerjaan via WhatsApp';
      case 'mandor': return 'Database Mandor & Daftar Man Power';
      case 'monitoring-pekerjaan': return 'Monitoring Progres & Pekerjaan';
      case 'monitoring-manpower': return 'Database Mandor & Daftar Man Power';
      case 'monitoring-kurva-s': return 'Monitoring Kurva S (Progres Mingguan)';
      case 'monitoring-realisasi': return 'Realisasi Pekerjaan & Progres Fisik';
      case 'monitoring-tagging': return 'Tagging Lokasi Proyek & Aset';
      case 'monitoring-timeline': return 'Timeline & Jadwal Pelaksanaan';
      case 'monitoring-alat': return 'Monitoring Alat Kerja & Kalibrasi';
      case 'monitoring-apd': return 'Monitoring APD & Keselamatan';
      case 'monitoring-mdu': return 'Monitoring Material MDU';
      case 'monitoring-nonmdu': return 'Monitoring Material NON MDU';
      case 'monitoring-bongkar': return 'Monitoring Material Bongkar & Eksisting';
      case 'map-maker': return 'Map Maker GPS (Online & Offline)';
      case 'asbuilt-drawing': return 'As-Built Drawing (Gambar Pelaksanaan CAD)';
      case 'vehicle-company': return 'Kendaraan Operasional Perusahaan';
      case 'vehicle-lease': return 'Kontrak Sewa Kendaraan Operasional';
      case 'bop-angkutan': return 'Biaya Angkutan & Ekspedisi Lapangan';
      case 'bop-buruh': return 'Upah Buruh & Tenaga Kerja Lapangan';
      case 'wage-advance': return 'Panjar Mandor (Wage Advance)';
      case 'bop-operasional': return 'Biaya Operasional Proyek (BOP Lapangan)';
      case 'bop-sewa-mobil': return 'Sewa Mobil & Kendaraan Operasional';
      case 'operasional-pm': return 'Operasional PM (Buku Kas & Pengeluaran)';
      case 'operasional-pm-laporan': return 'Laporan Operasional PM & Download PDF';
      case 'logistics-labor': return 'Biaya Angkutan & Buruh Lapangan';
      case 'bop': return 'Biaya Operasional Proyek (BOP Lapangan)';
      case 'warehouse': return 'Manajemen Gudang & Stok Pusat';
      case 'warehouse-ambon': return 'Manajemen Gudang Ambon';
      case 'warehouse-tual': return 'Manajemen Gudang Tual';
      case 'master-data': return 'Master Data User & Akses';
      case 'ai-bot': return 'ETOCK — Asisten AI & Suara';
      case 'tasks': return 'Penugasan & Analisis JSA K3';
      case 'equipment': return 'Alat Pengujian & Kalibrasi';
      default: return 'Monitoring Proyek ME';
    }
  };

  return (
    <header className="sticky top-0 z-30 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 transition-colors">
      <div className="px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => setSidebarOpen(true)}
            className="lg:hidden p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            aria-label="Open Menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="min-w-0 flex items-center gap-2.5">
            <span
              className="hidden sm:inline-block w-1.5 h-5 rounded-full shrink-0"
              style={{ backgroundColor: 'var(--app-accent)' }}
              aria-hidden="true"
            />
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
              {getTabTitle(activeTab)}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <PWAInstallButton />

          {/* Interactive Theme & Mode Switcher */}
          {setColorTheme && (
            <div className="relative" ref={popoverRef}>
              <button
                type="button"
                onClick={() => setThemeOpen((prev) => !prev)}
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-800/90 hover:border-slate-300 dark:hover:border-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-xs transition-all cursor-pointer whitespace-nowrap shrink-0"
                title="Ganti Tema Warna & Tampilan"
              >
                <span
                  className="w-3 h-3 rounded-full shrink-0 ring-2 ring-white dark:ring-slate-900"
                  style={{
                    background: `linear-gradient(135deg, ${activePreset.swatchPrimary} 0%, ${activePreset.swatchGlow} 100%)`,
                  }}
                />
                <Palette className="w-3.5 h-3.5 hidden sm:inline" style={{ color: 'var(--app-accent)' }} />
                <span className="hidden md:inline">Tema</span>
              </button>

              {themeOpen && (
                <div className="absolute right-0 mt-2 w-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl p-3.5 z-50 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        Tema Warna Aplikasi
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Pilih palet warna &amp; mode layar
                      </div>
                    </div>
                    {setDarkMode && (
                      <button
                        type="button"
                        onClick={() => setDarkMode(!darkMode)}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                      >
                        {darkMode ? (
                          <>
                            <Sun className="w-3.5 h-3.5 text-amber-400" />
                            <span>Terang</span>
                          </>
                        ) : (
                          <>
                            <Moon className="w-3.5 h-3.5 text-sky-500" />
                            <span>Gelap</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    {APP_THEME_PRESETS.map((preset) => {
                      const isActive = colorTheme === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setColorTheme(preset.id);
                            setThemeOpen(false);
                          }}
                          className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-left transition-all cursor-pointer border ${
                            isActive
                              ? 'app-accent-soft font-bold'
                              : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-6 h-6 rounded-lg shrink-0 shadow-xs border border-black/10"
                              style={{
                                background: `linear-gradient(135deg, ${preset.swatchSidebar} 0%, ${preset.swatchPrimary} 55%, ${preset.swatchGlow} 100%)`,
                              }}
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-bold truncate">{preset.name}</div>
                              <div className="text-[10px] opacity-75 truncate">{preset.subtitle}</div>
                            </div>
                          </div>
                          {isActive && <Check className="w-4 h-4 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          <div
            className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold whitespace-nowrap shrink-0 ${
              isOnline
                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25'
                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
            }`}
          >
            {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            <span>{isOnline ? 'Online' : 'Offline Mode'}</span>
          </div>

          <span className="hidden lg:inline-block text-xs font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
            PT Sapta Manunggal Karya · Divisi ME
          </span>
        </div>
      </div>
    </header>
  );
};
