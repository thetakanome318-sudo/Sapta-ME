import React, { useState } from 'react';
import { 
  Users, 
  FileText, 
  FileSpreadsheet,
  HardHat, 
  Presentation,
  MessageSquare,
  CheckSquare, 
  Wrench, 
  Sun, 
  Moon, 
  UserCheck, 
  ShieldCheck,
  Menu,
  X,
  Database,
  Activity,
  TrendingUp,
  MapPin,
  Calendar,
  ChevronDown,
  ChevronUp,
  Package,
  Box,
  Coins,
  Building2,
  Truck,
  Car,
  LogOut,
  Receipt,
  Wallet,
  Layers,
  Calculator,
  ClipboardCheck,
  PenTool,
  ClipboardList,
  BarChart3,
  FolderOpen,
  CreditCard,
  Table2,
  AlertTriangle
} from 'lucide-react';
import { UserAccount } from '../types';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { APP_THEME_PRESETS, AppColorTheme } from '../utils/themePresets';
import { EtockSidebarIcon } from './EtockAvatar';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  darkMode: boolean;
  setDarkMode: (val: boolean) => void;
  colorTheme?: AppColorTheme;
  setColorTheme?: (theme: AppColorTheme) => void;
  totalWorkersOnSite: number;
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  currentUser?: UserAccount | null;
  onLogout?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  darkMode,
  setDarkMode,
  colorTheme = 'cobalt',
  setColorTheme,
  totalWorkersOnSite,
  sidebarOpen,
  setSidebarOpen,
  currentUser,
  onLogout,
}) => {
  const [expandedMenus, setExpandedMenus] = useState<Record<string, boolean>>({});
  const isOnline = useOnlineStatus();

  const toggleMenu = (menuId: string) => {
    setExpandedMenus(prev => ({
      ...prev,
      [menuId]: !prev[menuId]
    }));
  };

  const navItems = [
    { id: 'spbj-list', label: 'Daftar Pekerjaan', icon: FileText },
    { id: 'persiapan-pekerjaan', label: 'Persiapan Pekerjaan', icon: ClipboardList },
    {
      id: 'boq',
      label: 'Bill of Quantities (BOQ)',
      icon: FileSpreadsheet,
      subItems: [
        { id: 'boq', label: 'RAB & BOQ Pekerjaan', icon: FileSpreadsheet },
        { id: 'perhitungan-manual', label: 'Perhitungan Manual', icon: Calculator }
      ]
    },
    {
      id: 'alokasi-material',
      label: 'Alokasi Material',
      icon: Layers,
      subItems: [
        { id: 'alokasi-material', label: 'Matriks Alokasi Material', icon: Layers },
        { id: 'pengambilan-material', label: 'Pengambilan Material', icon: ClipboardCheck },
        { id: 'file-material', label: 'FILE MATERIAL', icon: FolderOpen },
        { id: 'monitoring-alat', label: 'Alat Kerja', icon: Wrench },
        { id: 'monitoring-apd', label: 'Monitoring APD', icon: ShieldCheck },
        { id: 'monitoring-mdu', label: 'Material MDU', icon: Package },
        { id: 'monitoring-nonmdu', label: 'Material NON MDU', icon: Box },
        { id: 'monitoring-bongkar', label: 'Material Bongkar', icon: Package }
      ]
    },
    {
      id: 'data-hit',
      label: 'Data Hit',
      icon: Table2,
      subItems: [
        { id: 'data-hit', label: 'Data Hit SPBJ', icon: Table2 },
        { id: 'data-hit-emergency', label: 'Pekerjaan Emergency', icon: AlertTriangle }
      ]
    },
    { id: 'mandor', label: 'Database Mandor & Man Power', icon: Users },
    { id: 'pembayaran-mandor', label: 'Pembayaran Mandor', icon: CreditCard },
    { 
      id: 'bop', 
      label: 'BOP (Biaya Operasional)', 
      icon: Receipt,
      subItems: [
        { id: 'bop-angkutan', label: 'Angkutan', icon: Truck },
        { id: 'bop-buruh', label: 'Buruh', icon: Users },
        { id: 'wage-advance', label: 'Panjar Mandor', icon: Wallet },
        { id: 'bop-operasional', label: 'Operasional', icon: Coins },
        { id: 'bop-sewa-mobil', label: 'Sewa Mobil', icon: Car }
      ]
    },
    { id: 'operasional-pm-laporan', label: 'Laporan Operasional PM', icon: FileSpreadsheet },
    { 
      id: 'monitoring-pekerjaan',  
      label: 'Monitoring Pekerjaan', 
      icon: Activity,
      subItems: [
        { id: 'monitoring-realisasi', label: 'Realisasi Pekerjaan', icon: TrendingUp },
        { id: 'monitoring-kurva-s', label: 'Monitoring Kurva S', icon: BarChart3 },
        { id: 'monitoring-timeline', label: 'Timeline Pekerjaan', icon: Calendar }
      ]
    },
    {
      id: 'map-maker',
      label: 'Map Maker (Offline)',
      icon: MapPin,
      subItems: [
        { id: 'map-maker', label: 'Peta & Rute GPS (Map Maker)', icon: MapPin },
        { id: 'monitoring-tagging', label: 'Tagging Lokasi', icon: MapPin }
      ]
    },
    { id: 'asbuilt-drawing', label: 'As-Built Drawing', icon: PenTool },
    { 
      id: 'warehouse', 
      label: 'Gudang / Stock', 
      icon: Building2,
      subItems: [
        { id: 'warehouse-ambon', label: 'Gudang Ambon', icon: MapPin },
        { id: 'warehouse-tual', label: 'Gudang Tual', icon: MapPin }
      ]
    },
    { id: 'presentation', label: 'Presentasi Deck', icon: Presentation },
    { id: 'whatsapp-report', label: 'Pelaporan WhatsApp', icon: MessageSquare },
    { id: 'master-data', label: 'Master Data', icon: Database },
    { id: 'ai-bot', label: 'ETOCK', icon: EtockSidebarIcon },
  ];

  // Robust permission check helper supporting backward compatibility
  const isMenuAllowed = (id: string): boolean => {
    if (!currentUser || currentUser.role === 'Admin') return true;
    const allowed = currentUser.allowedMenus;
    if (!allowed || allowed.length === 0) return true;

    // Direct match
    if (allowed.includes(id)) return true;

    // SPBJ family: any SPBJ permission allows spbj, spbj-list, spbj-summary
    const spbjFamily = ['spbj', 'spbj-list', 'spbj-summary'];
    if (spbjFamily.includes(id)) {
      if (allowed.some(a => spbjFamily.includes(a))) return true;
    }

    // BOP family: any BOP permission allows bop and its submenus
    const bopFamily = ['bop', 'bop-management', 'logistics-labor', 'bop-angkutan', 'bop-buruh', 'wage-advance', 'bop-operasional', 'bop-sewa-mobil', 'vehicle-lease'];
    if (bopFamily.includes(id)) {
      if (allowed.some(a => bopFamily.includes(a))) return true;
    }

    // Operasional PM family
    const operasionalPmFamily = ['operasional-pm', 'operasional-pm-input', 'operasional-pm-laporan'];
    if (operasionalPmFamily.includes(id)) {
      if (allowed.some(a => operasionalPmFamily.includes(a))) return true;
    }

    // Monitoring family
    if (id === 'monitoring-pekerjaan' || id.startsWith('monitoring-')) {
      if (allowed.includes('monitoring-pekerjaan') || allowed.includes(id)) return true;
    }

    // Vehicle family
    const vehicleFamily = ['monitoring-kendaraan', 'vehicle-company', 'vehicle-lease'];
    if (vehicleFamily.includes(id)) {
      if (allowed.some(a => vehicleFamily.includes(a))) return true;
    }

    // Warehouse family
    const warehouseFamily = ['warehouse', 'warehouse-ambon', 'warehouse-tual'];
    if (warehouseFamily.includes(id)) {
      if (allowed.some(a => warehouseFamily.includes(a))) return true;
    }

    if (id === 'mandor' && allowed.includes('monitoring-manpower')) return true;

    if (id === 'map-maker' || id === 'monitoring-tagging') {
      return true;
    }

    if (
      id === 'operasional-pm' ||
      id === 'operasional-pm-input' ||
      id === 'operasional-pm-laporan' ||
      id === 'pembayaran-mandor' ||
      id === 'data-hit' ||
      id === 'data-hit-emergency' ||
      id === 'perhitungan-manual' ||
      id === 'alokasi-material' ||
      id === 'monitoring-alat' ||
      id === 'monitoring-apd' ||
      id === 'monitoring-mdu' ||
      id === 'monitoring-nonmdu' ||
      id === 'monitoring-bongkar' ||
      id === 'pengambilan-material' ||
      id === 'file-material' ||
      id === 'asbuilt-drawing' ||
      id === 'persiapan-pekerjaan' ||
      id === 'monitoring-kurva-s' ||
      id === 'monitoring-realisasi' ||
      id === 'ai-bot'
    ) {
      return true;
    }

    return false;
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {sidebarOpen && (
        <div 
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Sidebar Container */}
      <aside className={`fixed inset-y-0 left-0 z-50 w-72 app-sidebar-surface text-slate-100 flex flex-col border-r transition-transform duration-300 ease-in-out lg:translate-x-0 ${
        sidebarOpen ? 'translate-x-0' : '-translate-x-full'
      }`}>
        {/* User Profile & Logout Header */}
        <div className="p-4 border-b border-white/10 flex items-center justify-between">
          {currentUser ? (
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-9 h-9 rounded-xl font-bold flex items-center justify-center text-sm shrink-0 shadow-md"
                style={{
                  backgroundColor: 'var(--app-accent)',
                  color: 'var(--app-accent-fg)',
                  boxShadow: '0 6px 16px -4px var(--app-accent-shadow)',
                }}
              >
                {currentUser.name.charAt(0)}
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-sm font-bold text-white truncate leading-tight">
                  {currentUser.name}
                </span>
                <span
                  className="text-[11px] font-mono font-semibold truncate"
                  style={{ color: 'var(--app-sidebar-icon)' }}
                >
                  {currentUser.role}
                </span>
              </div>
            </div>
          ) : (
            <div className="text-sm font-bold text-white">Akun Pengguna</div>
          )}

          <div className="flex items-center gap-1">
            {onLogout && (
              <button
                onClick={onLogout}
                className="p-2 text-slate-400 hover:text-rose-400 hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
                title="Keluar / Logout"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden p-2 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              aria-label="Tutup Menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Links (Filtered by User Role & Allowed Menus) */}
        <nav className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto">
          {navItems
            .filter((item) => {
              if (!currentUser || currentUser.role === 'Admin') return true;
              if (isMenuAllowed(item.id)) return true;
              if (item.subItems && item.subItems.some(sub => isMenuAllowed(sub.id))) {
                return true;
              }
              return false;
            })
            .map((item) => {
              const IconComponent = item.icon;
              const allowedSubItems = item.subItems?.filter((sub) => isMenuAllowed(sub.id));
              const hasSubItems = allowedSubItems && allowedSubItems.length > 0;
              
              const isSpbjFamily = item.id === 'spbj' && ['spbj', 'spbj-list', 'spbj-summary'].includes(activeTab);
              const isBoqFamily = item.id === 'boq' && ['boq', 'perhitungan-manual'].includes(activeTab);
              const isBopFamily = item.id === 'bop' && ['bop', 'bop-management', 'bop-angkutan', 'bop-buruh', 'wage-advance', 'bop-operasional', 'bop-sewa-mobil', 'vehicle-lease', 'logistics-labor'].includes(activeTab);
              const isAlokasiFamily = item.id === 'alokasi-material' && ['alokasi-material', 'pengambilan-material', 'file-material', 'monitoring-alat', 'monitoring-apd', 'monitoring-mdu', 'monitoring-nonmdu', 'monitoring-bongkar'].includes(activeTab);
              const isDataHitFamily = item.id === 'data-hit' && ['data-hit', 'data-hit-emergency'].includes(activeTab);
              const isMapMakerFamily = item.id === 'map-maker' && ['map-maker', 'monitoring-tagging'].includes(activeTab);
              const isParentActive = activeTab === item.id || isSpbjFamily || isBoqFamily || isBopFamily || isAlokasiFamily || isDataHitFamily || isMapMakerFamily || (hasSubItems && allowedSubItems?.some(sub => activeTab === sub.id));
              const isExpanded = expandedMenus[item.id] !== undefined ? expandedMenus[item.id] : isParentActive;

              return (
                <div key={item.id} className="space-y-1">
                  <button
                    onClick={() => {
                      if (hasSubItems) {
                        toggleMenu(item.id);
                        if (!isParentActive && allowedSubItems && allowedSubItems.length > 0) {
                          setActiveTab(allowedSubItems[0].id);
                        }
                      } else {
                        setActiveTab(item.id);
                        setSidebarOpen(false);
                      }
                    }}
                    className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                      isParentActive
                        ? 'app-accent-btn font-bold'
                        : 'text-slate-300 hover:bg-white/8 hover:text-white hover:translate-x-0.5'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <IconComponent
                        className="w-4 h-4 shrink-0"
                        style={!isParentActive ? { color: 'var(--app-sidebar-icon)' } : undefined}
                      />
                      <span className="truncate">{item.label}</span>
                    </div>
                    {hasSubItems && (
                      isExpanded ? <ChevronUp className="w-3.5 h-3.5 shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                    )}
                  </button>

                  {hasSubItems && isExpanded && (
                    <div className="pl-8 space-y-1">
                      {allowedSubItems.map((sub) => {
                        const SubIcon = sub.icon;
                        const isSubActive = activeTab === sub.id;
                        return (
                          <button
                            key={sub.id}
                            onClick={() => {
                              setActiveTab(sub.id);
                              setSidebarOpen(false);
                            }}
                            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[11px] font-medium transition-all cursor-pointer ${
                              isSubActive
                                ? 'bg-white/12 font-bold text-white'
                                : 'text-slate-400 hover:text-slate-100 hover:bg-white/6'
                            }`}
                            style={isSubActive ? { color: 'var(--app-sidebar-icon)' } : undefined}
                          >
                            <SubIcon className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{sub.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
        </nav>

        {/* Bottom Interactive Theme Palette & Sync Bar */}
        <div className="p-3.5 border-t border-white/10 bg-black/20 space-y-3">
          {setColorTheme && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-300">Tema Warna</span>
              <div className="flex items-center gap-1.5">
                {APP_THEME_PRESETS.map((preset) => {
                  const selected = colorTheme === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setColorTheme(preset.id)}
                      title={`${preset.name} — ${preset.subtitle}`}
                      aria-label={`Pilih tema ${preset.name}`}
                      className={`w-5 h-5 rounded-full transition-transform cursor-pointer border ${
                        selected
                          ? 'scale-115 ring-2 ring-white border-white shadow-md'
                          : 'border-white/30 opacity-80 hover:opacity-100 hover:scale-110'
                      }`}
                      style={{
                        background: `linear-gradient(135deg, ${preset.swatchPrimary} 0%, ${preset.swatchGlow} 100%)`,
                      }}
                    />
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold ${
                isOnline
                  ? 'bg-emerald-500/12 border-emerald-400/25 text-emerald-300'
                  : 'bg-amber-500/15 border-amber-400/30 text-amber-200'
              }`}
            >
              <span>{isOnline ? 'Online Sync Cloud' : 'Offline Mode (Lokal)'}</span>
            </div>

            <button
              onClick={() => setDarkMode(!darkMode)}
              className="px-2.5 py-1.5 text-slate-200 hover:text-white bg-white/10 hover:bg-white/15 rounded-lg transition-colors flex items-center gap-1.5 text-xs font-medium cursor-pointer shrink-0 whitespace-nowrap"
              title="Ubah Mode Terang / Gelap"
            >
              {darkMode ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-300" />
                  <span>Terang</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-sky-300" />
                  <span>Gelap</span>
                </>
              )}
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
