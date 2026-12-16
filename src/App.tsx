import React, { useState, useEffect } from 'react';
import { 
  INITIAL_PROJECTS, 
  INITIAL_WORKERS, 
  INITIAL_TASKS, 
  INITIAL_EQUIPMENT, 
  INITIAL_ATTENDANCE,
  INITIAL_MANDORS,
  INITIAL_SPBJ_CONTRACTS,
  INITIAL_MDU_MATERIALS,
  INITIAL_NON_MDU_MATERIALS,
  INITIAL_USERS,
  INITIAL_BOQ_ITEMS,
  INITIAL_MATERIAL_BONGKAR,
  INITIAL_VEHICLE_COMPANY,
  INITIAL_VEHICLE_LEASE,
  INITIAL_EMERGENCY_WORKS,
  INITIAL_BOP_ITEMS,
  INITIAL_LOGISTICS_LABOR_COSTS,
  INITIAL_MANPOWER_RECORDS,
  INITIAL_OPERATIONAL_PM_ITEMS,
  INITIAL_MANUAL_JOB_CALCULATIONS,
  INITIAL_MATERIAL_ALLOCATIONS,
  INITIAL_MATERIAL_PICKUPS,
  INITIAL_ASBUILT_DRAWINGS,
  INITIAL_WORK_PREPARATIONS,
  INITIAL_SCURVE_PROJECTS,
  INITIAL_WORK_REALIZATION_SHEETS,
  INITIAL_WAGE_ADVANCES,
  INITIAL_MANDOR_PAYMENTS
} from './data/mockData';
import { INITIAL_DATA_HIT_ROWS, INITIAL_DATA_HIT_EMERGENCY_ROWS } from './data/dataHitData';
import { Project, Worker, TaskAssignment, Equipment, AttendanceRecord, Mandor, SpbjContract, MaterialSummaryItem, UserAccount, BoqItem, MaterialBongkarItem, VehicleCompany, VehicleLease, EmergencyWork, BopItem, LogisticsLaborCost, ManpowerRecord, LocationTag, OperationalPmItem, ManualJobCalculation, MaterialAllocationSheet, MaterialPickupRecord, AsbuiltDrawingSheet, WorkPreparationItem, SCurveProject, WorkRealizationSheet, MaterialFileRecord, WageAdvance, PlanItem, MandorPaymentSheet, DataHitRow } from './types';
import { testFirestoreConnection } from './firebase';
import {
  subscribeSpbjContracts,
  upsertSpbjContract,
  deleteSpbjContract,
  subscribeBoqItems,
  upsertBoqItem,
  deleteBoqItem,
  subscribeMandors,
  upsertMandor,
  deleteMandor,
  subscribeCompanyVehicles,
  upsertCompanyVehicle,
  subscribeLeaseVehicles,
  upsertLeaseVehicle,
  subscribeEmergencyWorks,
  upsertEmergencyWork,
  subscribeBopItems,
  upsertBopItem,
  subscribeMaterialBongkar,
  upsertMaterialBongkar,
  deleteMaterialBongkar,
  subscribeUsers,
  upsertUser,
  deleteUser,
  subscribeWageAdvances,
  subscribeLogisticsLaborCosts,
  upsertLogisticsLaborCost,
  deleteLogisticsLaborCost,
  subscribeManpowerRecords,
  upsertManpowerRecord,
  deleteManpowerRecord,
  subscribeLocationTags,
  upsertLocationTag,
  deleteLocationTag,
  subscribeOperationalPmItems,
  upsertOperationalPmItem,
  deleteOperationalPmItem,
  deleteOperationalPmItemsBatch,
  subscribeManualJobCalculations,
  upsertManualJobCalculation,
  deleteManualJobCalculation,
  subscribeMaterialAllocations,
  upsertMaterialAllocation,
  deleteMaterialAllocation,
  subscribeMaterialPickups,
  upsertMaterialPickup,
  deleteMaterialPickup,
  subscribeAsbuiltDrawings,
  upsertAsbuiltDrawing,
  deleteAsbuiltDrawing,
  subscribeWorkPreparations,
  upsertWorkPreparation,
  deleteWorkPreparation,
  subscribeSCurveProjects,
  upsertSCurveProject,
  deleteSCurveProject,
  subscribeWorkRealizations,
  upsertWorkRealization,
  deleteWorkRealization,
  subscribeMaterialFiles,
  upsertMaterialFile,
  deleteMaterialFile,
  subscribeMandorPayments,
  upsertMandorPayment,
  deleteMandorPayment,
  subscribeDataHitRows,
  upsertDataHitRow,
  deleteDataHitRow,
  subscribePlanItems
} from './services/firestoreSync';

import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { AttendanceView } from './components/AttendanceView';
import { TaskJsaView } from './components/TaskJsaView';
import { EquipmentView } from './components/EquipmentView';
import { MandorView } from './components/MandorView';
import { SpbjView } from './components/SpbjView';
import { BoqView } from './components/BoqView';
import { PresentationView } from './components/PresentationView';
import { WhatsAppReportView } from './components/WhatsAppReportView';
import { MasterDataView } from './components/MasterDataView';
import { WorkMonitoringView } from './components/WorkMonitoringView';
import { WorkRealizationView } from './components/WorkRealizationView';
import { LocationTaggingView } from './components/LocationTaggingView';
import { WorkTimelineView } from './components/WorkTimelineView';
import { EquipmentMonitoringView } from './components/EquipmentMonitoringView';
import { PpeMonitoringView } from './components/PpeMonitoringView';
import { MduMonitoringView } from './components/MduMonitoringView';
import { NonMduMonitoringView } from './components/NonMduMonitoringView';
import { MaterialBongkarView } from './components/MaterialBongkarView';
import { VehicleCompanyView } from './components/VehicleCompanyView';
import { VehicleLeaseView } from './components/VehicleLeaseView';
import { LogisticsLaborCostView } from './components/LogisticsLaborCostView';
import { BopView } from './components/BopView';
import { OperationalPmView } from './components/OperationalPmView';
import { MandorPaymentView } from './components/MandorPaymentView';
import { DataHitView } from './components/DataHitView';
import { WarehouseView } from './components/WarehouseView';
import { WarehouseAmbonView } from './components/WarehouseAmbonView';
import { WarehouseTualView } from './components/WarehouseTualView';
import { WorkerDetailModal } from './components/WorkerDetailModal';
import { CheckInModal } from './components/CheckInModal';
import { SpbjSummaryView } from './components/SpbjSummaryView';

import { LoginView } from './components/LoginView';
import { WageAdvanceView } from './components/WageAdvanceView';
import { MapMakerView } from './components/MapMakerView';
import { ManualCalculationView } from './components/ManualCalculationView';
import { MaterialAllocationView } from './components/MaterialAllocationView';
import { MaterialPickupView } from './components/MaterialPickupView';
import { MaterialFileView } from './components/MaterialFileView';
import { AsbuiltDrawingView } from './components/AsbuiltDrawingView';
import { WorkPreparationView } from './components/WorkPreparationView';
import { SCurveMonitoringView } from './components/SCurveMonitoringView';
import { AiBotView, AddAsbuiltElementsPayload } from './components/AiBotView';
import { EtockAvatar } from './components/EtockAvatar';
import { GlobalAndroidDownloadSheet } from './components/GlobalAndroidDownloadSheet';
import { Mic, Layers, Wrench, ShieldCheck, Package, Box, FileSpreadsheet, Calculator, MapPin, ClipboardCheck, FolderOpen } from 'lucide-react';
import {
  AppColorTheme,
  COLOR_THEME_STORAGE_KEY,
  getSavedColorTheme,
} from './utils/themePresets';

export default function App() {
  const [activeTab, setActiveTab] = useState<string>('spbj');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('sm_dark_mode_v1') === 'true';
    } catch {
      return false;
    }
  });
  const [colorTheme, setColorTheme] = useState<AppColorTheme>(getSavedColorTheme);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);
  const [autoStartEtockVoice, setAutoStartEtockVoice] = useState<boolean>(false);

  // User Authentication & Management State (persisted locally for offline field resumption)
  const [users, setUsers] = useState<UserAccount[]>(() => {
    try {
      const cached = localStorage.getItem('sm_users_cache_v1');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Ignore cache read error
    }
    return INITIAL_USERS;
  });
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() => {
    try {
      const saved = localStorage.getItem('sm_active_user_v1');
      if (saved) {
        return JSON.parse(saved) as UserAccount;
      }
    } catch {
      // Ignore session read error
    }
    return null;
  });

  const handleLoginSuccess = (user: UserAccount) => {
    setCurrentUser(user);
    try {
      localStorage.setItem('sm_active_user_v1', JSON.stringify(user));
    } catch {
      // Ignore storage error
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    try {
      localStorage.removeItem('sm_active_user_v1');
    } catch {
      // Ignore storage error
    }
  };

  // Core Datasets
  const [projects, setProjects] = useState<Project[]>(INITIAL_PROJECTS);
  const [workers, setWorkers] = useState<Worker[]>(INITIAL_WORKERS);
  const [tasks, setTasks] = useState<TaskAssignment[]>(INITIAL_TASKS);
  const [equipment, setEquipment] = useState<Equipment[]>(INITIAL_EQUIPMENT);
  const [attendanceLog, setAttendanceLog] = useState<AttendanceRecord[]>(INITIAL_ATTENDANCE);
  const [mandors, setMandors] = useState<Mandor[]>(INITIAL_MANDORS);
  const [spbjContracts, setSpbjContracts] = useState<SpbjContract[]>(() => {
    try {
      const cached = localStorage.getItem('sm_spbj_cache_v1');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore cache read error
    }
    return INITIAL_SPBJ_CONTRACTS;
  });
  const [mduMaterials, setMduMaterials] = useState<MaterialSummaryItem[]>(INITIAL_MDU_MATERIALS);
  const [nonMduMaterials, setNonMduMaterials] = useState<MaterialSummaryItem[]>(INITIAL_NON_MDU_MATERIALS);
  const [boqItems, setBoqItems] = useState<BoqItem[]>(INITIAL_BOQ_ITEMS);
  const [materialBongkarItems, setMaterialBongkarItems] = useState<MaterialBongkarItem[]>(INITIAL_MATERIAL_BONGKAR);
  const [companyVehicles, setCompanyVehicles] = useState<VehicleCompany[]>(INITIAL_VEHICLE_COMPANY);
  const [leaseVehicles, setLeaseVehicles] = useState<VehicleLease[]>(INITIAL_VEHICLE_LEASE);
  const [emergencyWorks, setEmergencyWorks] = useState<EmergencyWork[]>(INITIAL_EMERGENCY_WORKS);
  const [bopItems, setBopItems] = useState<BopItem[]>(INITIAL_BOP_ITEMS);
  const [logisticsLaborCosts, setLogisticsLaborCosts] = useState<LogisticsLaborCost[]>(INITIAL_LOGISTICS_LABOR_COSTS);
  const [wageAdvances, setWageAdvances] = useState<WageAdvance[]>(INITIAL_WAGE_ADVANCES);
  const [planItems, setPlanItems] = useState<PlanItem[]>([]);
  const [manpowerRecords, setManpowerRecords] = useState<ManpowerRecord[]>(INITIAL_MANPOWER_RECORDS);
  const [operationalPmItems, setOperationalPmItems] = useState<OperationalPmItem[]>(() => {
    try {
      const cached = localStorage.getItem('sm_opm_cache_v1');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore cache read error
    }
    return INITIAL_OPERATIONAL_PM_ITEMS;
  });
  const [manualJobCalculations, setManualJobCalculations] = useState<ManualJobCalculation[]>(() => {
    try {
      const cached = localStorage.getItem('sm_manual_calc_cache_v1');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore cache read error
    }
    return INITIAL_MANUAL_JOB_CALCULATIONS;
  });
  const [materialAllocations, setMaterialAllocations] = useState<MaterialAllocationSheet[]>(() => {
    try {
      const cached = localStorage.getItem('sm_material_alloc_cache_v1');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore cache read error
    }
    return INITIAL_MATERIAL_ALLOCATIONS;
  });
  const [materialPickups, setMaterialPickups] = useState<MaterialPickupRecord[]>(() => {
    try {
      const cached = localStorage.getItem('sm_material_pickups_cache_v1');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) {
          if (localStorage.getItem('sm_material_pickups_sample_purged_v1') !== '1') {
            const filtered = parsed.filter(
              (item: MaterialPickupRecord) => item?.id !== 'PKP-001' && item?.id !== 'PKP-002'
            );
            localStorage.setItem('sm_material_pickups_cache_v1', JSON.stringify(filtered));
            return filtered;
          }
          return parsed;
        }
      }
    } catch {
      // Ignore cache read error
    }
    return INITIAL_MATERIAL_PICKUPS;
  });
  const [asbuiltDrawings, setAsbuiltDrawings] = useState<AsbuiltDrawingSheet[]>(() => {
    try {
      const cached = localStorage.getItem('sm_asbuilt_drawings_cache_v1');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore cache read error
    }
    return INITIAL_ASBUILT_DRAWINGS;
  });
  const [workPreparations, setWorkPreparations] = useState<WorkPreparationItem[]>(() => {
    try {
      const cached = localStorage.getItem('sm_work_prep_cache_v1');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore cache read error
    }
    return INITIAL_WORK_PREPARATIONS;
  });
  const [sCurveProjects, setSCurveProjects] = useState<SCurveProject[]>(() => {
    try {
      const cached = localStorage.getItem('sm_scurve_cache_v1');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore cache read error
    }
    return INITIAL_SCURVE_PROJECTS;
  });
  const [workRealizations, setWorkRealizations] = useState<WorkRealizationSheet[]>(() => {
    try {
      const cached = localStorage.getItem('sm_work_realizations_cache_v1');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore cache read error
    }
    return INITIAL_WORK_REALIZATION_SHEETS;
  });
  const [materialFiles, setMaterialFiles] = useState<MaterialFileRecord[]>(() => {
    try {
      const cached = localStorage.getItem('sm_material_files_cache_v1');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore cache read error
    }
    return [];
  });
  const [mandorPayments, setMandorPayments] = useState<MandorPaymentSheet[]>(() => {
    try {
      const cached = localStorage.getItem('sm_mandor_payments_cache_v1');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore cache read error
    }
    return INITIAL_MANDOR_PAYMENTS;
  });
  const [dataHitRows, setDataHitRows] = useState<DataHitRow[]>(() => {
    try {
      const cached = localStorage.getItem('sm_data_hit_cache_v1');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) {
          const hasEmergency = parsed.some((r: DataHitRow) => r?.category === 'emergency');
          const emergencySeeded = localStorage.getItem('sm_data_hit_emergency_seeded_v1') === '1';
          if (!hasEmergency && !emergencySeeded) {
            return [...parsed, ...INITIAL_DATA_HIT_EMERGENCY_ROWS];
          }
          return parsed;
        }
      }
    } catch {
      // Ignore cache read error
    }
    return [...INITIAL_DATA_HIT_ROWS, ...INITIAL_DATA_HIT_EMERGENCY_ROWS];
  });
  const [locationTags, setLocationTags] = useState<LocationTag[]>([]);
  const [selectedSummarySpbjId, setSelectedSummarySpbjId] = useState<string>('');
  const [selectedSCurveSpbjId, setSelectedSCurveSpbjId] = useState<string>('');

  // Modals State
  const [selectedWorkerForModal, setSelectedWorkerForModal] = useState<Worker | null>(null);
  const [showCheckInModal, setShowCheckInModal] = useState<boolean>(false);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  // Google Maps Quota Listener
  useEffect(() => {
    const handleQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  // Dark Mode & Color Theme Sync
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    try {
      localStorage.setItem('sm_dark_mode_v1', String(darkMode));
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', colorTheme);
    try {
      localStorage.setItem(COLOR_THEME_STORAGE_KEY, colorTheme);
    } catch {
      // ignore storage errors
    }
  }, [colorTheme]);

  // Real-time Firestore Cloud Sync across all devices (Desktop, Mobile, etc.)
  useEffect(() => {
    // 1. Initial connection verification
    testFirestoreConnection();

    // 2. Real-time subscriptions
    const unsubSpbj = subscribeSpbjContracts((data) => {
      if (data) {
        setSpbjContracts(data);
        try {
          localStorage.setItem('sm_spbj_cache_v1', JSON.stringify(data));
        } catch {
          // Ignore storage error
        }
      }
    });

    const unsubBoq = subscribeBoqItems((data) => {
      if (data && data.length > 0) setBoqItems(data);
    });

    const unsubMandor = subscribeMandors((data) => {
      if (data && data.length > 0) setMandors(data);
    });

    const unsubCompanyVehicles = subscribeCompanyVehicles((data) => {
      if (data && data.length > 0) setCompanyVehicles(data);
    });

    const unsubLeaseVehicles = subscribeLeaseVehicles((data) => {
      if (data && data.length > 0) setLeaseVehicles(data);
    });

    const unsubEmergency = subscribeEmergencyWorks((data) => {
      if (data && data.length > 0) setEmergencyWorks(data);
    });

    const unsubBop = subscribeBopItems((data) => {
      if (data && data.length > 0) setBopItems(data);
    });

    const unsubBongkar = subscribeMaterialBongkar((data) => {
      if (data && data.length > 0) setMaterialBongkarItems(data);
    });

    const unsubUsers = subscribeUsers((data) => {
      if (data && data.length > 0) {
        setUsers(data);
        try {
          localStorage.setItem('sm_users_cache_v1', JSON.stringify(data));
        } catch {
          // Ignore storage error
        }
      }
    });

    const unsubWageAdvances = subscribeWageAdvances((data) => {
      if (data && data.length > 0) setWageAdvances(data);
    });

    const unsubCosts = subscribeLogisticsLaborCosts((data) => {
      if (data && data.length > 0) setLogisticsLaborCosts(data);
    });

    const unsubManpower = subscribeManpowerRecords((data) => {
      if (data && data.length > 0) setManpowerRecords(data);
    });

    const unsubTags = subscribeLocationTags((data) => {
      if (data && data.length > 0) setLocationTags(data);
    });

    const unsubOperationalPm = subscribeOperationalPmItems((data) => {
      if (data) {
        setOperationalPmItems(data);
        try {
          localStorage.setItem('sm_opm_cache_v1', JSON.stringify(data));
        } catch {
          // Ignore storage error
        }
      }
    });

    const unsubManualCalc = subscribeManualJobCalculations((data) => {
      if (data) {
        setManualJobCalculations(data);
        try {
          localStorage.setItem('sm_manual_calc_cache_v1', JSON.stringify(data));
        } catch {
          // Ignore storage error
        }
      }
    });

    const unsubMaterialAlloc = subscribeMaterialAllocations((data) => {
      if (data) {
        setMaterialAllocations(data);
        try {
          localStorage.setItem('sm_material_alloc_cache_v1', JSON.stringify(data));
        } catch {
          // Ignore storage error
        }
      }
    });

    const unsubMaterialPickups = subscribeMaterialPickups((data) => {
      if (data) {
        setMaterialPickups(data);
        try {
          localStorage.setItem('sm_material_pickups_cache_v1', JSON.stringify(data));
        } catch {
          // Ignore storage error
        }
      }
    });

    const unsubAsbuiltDrawings = subscribeAsbuiltDrawings((data) => {
      if (data) {
        setAsbuiltDrawings(data);
        try {
          localStorage.setItem('sm_asbuilt_drawings_cache_v1', JSON.stringify(data));
        } catch {
          // Ignore storage error
        }
      }
    });

    const unsubWorkPreparations = subscribeWorkPreparations((data) => {
      if (data) {
        setWorkPreparations(data);
        try {
          localStorage.setItem('sm_work_prep_cache_v1', JSON.stringify(data));
        } catch {
          // Ignore storage error
        }
      }
    });

    const unsubSCurveProjects = subscribeSCurveProjects((data) => {
      if (data) {
        setSCurveProjects(data);
        try {
          localStorage.setItem('sm_scurve_cache_v1', JSON.stringify(data));
        } catch {
          // Ignore storage error
        }
      }
    });

    const unsubWorkRealizations = subscribeWorkRealizations((data) => {
      if (data) {
        setWorkRealizations(data);
        try {
          localStorage.setItem('sm_work_realizations_cache_v1', JSON.stringify(data));
        } catch {
          // Ignore storage error
        }
      }
    });

    const unsubMaterialFiles = subscribeMaterialFiles((data) => {
      if (data) {
        setMaterialFiles(data);
        try {
          localStorage.setItem('sm_material_files_cache_v1', JSON.stringify(data));
        } catch {
          // Ignore storage error
        }
      }
    });

    const unsubMandorPayments = subscribeMandorPayments((data) => {
      if (data) {
        setMandorPayments(data);
        try {
          localStorage.setItem('sm_mandor_payments_cache_v1', JSON.stringify(data));
        } catch {
          // Ignore storage error
        }
      }
    });

    const unsubDataHitRows = subscribeDataHitRows((data) => {
      if (data) {
        setDataHitRows(data);
        try {
          localStorage.setItem('sm_data_hit_cache_v1', JSON.stringify(data));
        } catch {
          // Ignore storage error
        }
      }
    });

    const unsubPlanItems = subscribePlanItems((data) => {
      if (data) setPlanItems(data);
    });

    return () => {
      unsubSpbj();
      unsubBoq();
      unsubMandor();
      unsubCompanyVehicles();
      unsubLeaseVehicles();
      unsubEmergency();
      unsubBop();
      unsubBongkar();
      unsubUsers();
      unsubWageAdvances();
      unsubCosts();
      unsubManpower();
      unsubTags();
      unsubOperationalPm();
      unsubManualCalc();
      unsubMaterialAlloc();
      unsubMaterialPickups();
      unsubAsbuiltDrawings();
      unsubWorkPreparations();
      unsubSCurveProjects();
      unsubWorkRealizations();
      unsubMaterialFiles();
      unsubMandorPayments();
      unsubDataHitRows();
      unsubPlanItems();
    };
  }, []);

  // User Actions (Cloud Synchronized)
  const handleAddUser = (newUser: UserAccount) => {
    setUsers([newUser, ...users]);
    upsertUser(newUser);
  };

  const handleUpdateUser = (updatedUser: UserAccount) => {
    setUsers(users.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
    upsertUser(updatedUser);
    if (currentUser && currentUser.id === updatedUser.id) {
      setCurrentUser(updatedUser);
    }
  };

  const handleDeleteUser = (id: string) => {
    setUsers(users.filter((u) => u.id !== id));
    deleteUser(id);
  };

  // Enforce user menu permissions on activeTab
  useEffect(() => {
    if (currentUser && currentUser.role !== 'Admin' && currentUser.allowedMenus && currentUser.allowedMenus.length > 0) {
      // Map Maker, Operasional PM, Perhitungan Manual & Alokasi Material are universally available to logged-in users (matches Sidebar.tsx)
      if (
        activeTab === 'map-maker' ||
        activeTab === 'monitoring-tagging' ||
        activeTab === 'operasional-pm' ||
        activeTab === 'operasional-pm-laporan' ||
        activeTab === 'pembayaran-mandor' ||
        activeTab === 'data-hit' ||
        activeTab === 'data-hit-emergency' ||
        activeTab === 'perhitungan-manual' ||
        activeTab === 'alokasi-material' ||
        activeTab === 'monitoring-alat' ||
        activeTab === 'monitoring-apd' ||
        activeTab === 'monitoring-mdu' ||
        activeTab === 'monitoring-nonmdu' ||
        activeTab === 'monitoring-bongkar' ||
        activeTab === 'pengambilan-material' ||
        activeTab === 'file-material' ||
        activeTab === 'asbuilt-drawing' ||
        activeTab === 'persiapan-pekerjaan' ||
        activeTab === 'monitoring-kurva-s' ||
        activeTab === 'monitoring-realisasi' ||
        activeTab === 'mandor' ||
        activeTab === 'monitoring-manpower' ||
        activeTab === 'ai-bot'
      ) {
        return;
      }
      const allowed = currentUser.allowedMenus;
      const bopFamily = ['bop', 'bop-management', 'logistics-labor', 'bop-angkutan', 'bop-buruh', 'wage-advance', 'bop-operasional', 'bop-sewa-mobil', 'vehicle-lease'];
      const operasionalPmFamily = ['operasional-pm', 'operasional-pm-input', 'operasional-pm-laporan'];
      const isAllowed = allowed.some((menuId) => 
        menuId === activeTab || 
        (bopFamily.includes(menuId) && bopFamily.includes(activeTab)) ||
        (operasionalPmFamily.includes(menuId) && operasionalPmFamily.includes(activeTab)) ||
        (menuId === 'monitoring-pekerjaan' && activeTab.startsWith('monitoring-')) ||
        (menuId === 'monitoring-kendaraan' && (activeTab === 'vehicle-company' || activeTab === 'vehicle-lease')) ||
        (menuId === 'warehouse' && (activeTab === 'warehouse-ambon' || activeTab === 'warehouse-tual'))
      );
      if (!isAllowed) {
        // If allowed has any BOP permission and current activeTab is a BOP tab, don't kick out
        if (bopFamily.includes(activeTab) && allowed.some(m => bopFamily.includes(m))) {
          return;
        }
        setActiveTab(allowed[0]);
      }
    }
  }, [currentUser, activeTab]);

  // Logistics & Labor Cost Actions (Cloud Synchronized)
  const handleAddLogisticsLaborCost = (newCost: Omit<LogisticsLaborCost, 'id'>) => {
    const item: LogisticsLaborCost = {
      ...newCost,
      id: `EXP-${String(logisticsLaborCosts.length + 1).padStart(3, '0')}`,
    };
    setLogisticsLaborCosts([item, ...logisticsLaborCosts]);
    upsertLogisticsLaborCost(item);
  };

  const handleUpdateLogisticsLaborCostStatus = (id: string, status: LogisticsLaborCost['status']) => {
    const target = logisticsLaborCosts.find((c) => c.id === id);
    if (target) {
      const updated = { ...target, status };
      setLogisticsLaborCosts(logisticsLaborCosts.map((c) => (c.id === id ? updated : c)));
      upsertLogisticsLaborCost(updated);
    }
  };

  const handleDeleteLogisticsLaborCost = (id: string) => {
    setLogisticsLaborCosts(logisticsLaborCosts.filter((c) => c.id !== id));
    deleteLogisticsLaborCost(id);
  };

  // Manpower Actions (Cloud Synchronized)
  const handleAddManpower = (newRecord: Omit<ManpowerRecord, 'id'>) => {
    const item: ManpowerRecord = {
      ...newRecord,
      id: `MP-${String(manpowerRecords.length + 1).padStart(3, '0')}`,
    };
    setManpowerRecords([item, ...manpowerRecords]);
    upsertManpowerRecord(item);
  };

  const handleUpdateManpower = (updated: ManpowerRecord) => {
    setManpowerRecords(manpowerRecords.map((m) => (m.id === updated.id ? updated : m)));
    upsertManpowerRecord(updated);
  };

  const handleDeleteManpower = (id: string) => {
    setManpowerRecords(manpowerRecords.filter((m) => m.id !== id));
    deleteManpowerRecord(id);
  };

  // BOQ Actions (Cloud Synchronized)
  const handleAddBoqItem = (newItem: BoqItem) => {
    setBoqItems([newItem, ...boqItems]);
    upsertBoqItem(newItem);
  };

  const handleUpdateBoqItem = (updatedItem: BoqItem) => {
    setBoqItems(boqItems.map((i) => (i.id === updatedItem.id ? updatedItem : i)));
    upsertBoqItem(updatedItem);
  };

  const handleDeleteBoqItem = (id: string) => {
    setBoqItems(boqItems.filter((i) => i.id !== id));
    deleteBoqItem(id);
  };

  // Material Bongkar Actions (Cloud Synchronized)
  const handleAddMaterialBongkar = (newItem: MaterialBongkarItem) => {
    setMaterialBongkarItems([newItem, ...materialBongkarItems]);
    upsertMaterialBongkar(newItem);
  };

  const handleDeleteMaterialBongkar = (id: string) => {
    setMaterialBongkarItems(materialBongkarItems.filter((i) => i.id !== id));
    deleteMaterialBongkar(id);
  };

  // Vehicle Actions (Cloud Synchronized)
  const handleAddCompanyVehicle = (newVehicle: Omit<VehicleCompany, 'id'>) => {
    const item: VehicleCompany = {
      ...newVehicle,
      id: `VHC-${String(companyVehicles.length + 1).padStart(3, '0')}`,
    };
    setCompanyVehicles([item, ...companyVehicles]);
    upsertCompanyVehicle(item);
  };

  const handleUpdateCompanyVehicleStatus = (id: string, status: VehicleCompany['status']) => {
    const target = companyVehicles.find((v) => v.id === id);
    if (target) {
      const updated = { ...target, status };
      setCompanyVehicles(companyVehicles.map((v) => (v.id === id ? updated : v)));
      upsertCompanyVehicle(updated);
    }
  };

  const handleAddLeaseVehicle = (newLease: Omit<VehicleLease, 'id'>) => {
    const item: VehicleLease = {
      ...newLease,
      id: `LS-${String(leaseVehicles.length + 1).padStart(3, '0')}`,
    };
    setLeaseVehicles([item, ...leaseVehicles]);
    upsertLeaseVehicle(item);
  };

  const handleUpdateLeaseVehicleStatus = (id: string, status: VehicleLease['status']) => {
    const target = leaseVehicles.find((l) => l.id === id);
    if (target) {
      const updated = { ...target, status };
      setLeaseVehicles(leaseVehicles.map((l) => (l.id === id ? updated : l)));
      upsertLeaseVehicle(updated);
    }
  };

  // Emergency Work Actions (Cloud Synchronized)
  const handleAddEmergencyWork = (newWork: Omit<EmergencyWork, 'id'>) => {
    const item: EmergencyWork = {
      ...newWork,
      id: `EMG-${String(emergencyWorks.length + 1).padStart(3, '0')}`,
    };
    setEmergencyWorks([item, ...emergencyWorks]);
    upsertEmergencyWork(item);
  };

  const handleUpdateEmergencyWorkStatus = (id: string, status: EmergencyWork['status']) => {
    const target = emergencyWorks.find((e) => e.id === id);
    if (target) {
      const updated = { ...target, status };
      setEmergencyWorks(emergencyWorks.map((e) => (e.id === id ? updated : e)));
      upsertEmergencyWork(updated);
    }
  };

  // BOP Actions (Cloud Synchronized)
  const handleAddBopItem = (newItem: Omit<BopItem, 'id'>) => {
    const item: BopItem = {
      ...newItem,
      id: `BOP-${String(bopItems.length + 1).padStart(3, '0')}`,
    };
    setBopItems([item, ...bopItems]);
    upsertBopItem(item);
  };

  const handleUpdateBopStatus = (id: string, status: BopItem['status']) => {
    const target = bopItems.find((b) => b.id === id);
    if (target) {
      const updated = { ...target, status };
      setBopItems(bopItems.map((b) => (b.id === id ? updated : b)));
      upsertBopItem(updated);
    }
  };

  // Operational PM Actions (Cloud Synchronized & Strictly Per-User Private)
  const isOperationalPmItemOwnedByUser = (item: OperationalPmItem, user: UserAccount | null) => {
    if (!user) return true;
    if (item.ownerUserId) return item.ownerUserId === user.id;
    if (item.ownerUsername) {
      return item.ownerUsername.trim().toLowerCase() === (user.username || '').trim().toLowerCase();
    }
    const createdNorm = (item.createdBy || '').trim().toLowerCase();
    const userNameNorm = (user.name || '').trim().toLowerCase();
    const usernameNorm = (user.username || '').trim().toLowerCase();
    if (!createdNorm) return true;
    if (createdNorm === userNameNorm || createdNorm === usernameNorm) return true;
    if (userNameNorm && createdNorm.startsWith(`${userNameNorm} (`)) return true;
    return true;
  };

  const userScopedOperationalPmItems = React.useMemo(
    () => operationalPmItems.filter((item) => isOperationalPmItemOwnedByUser(item, currentUser)),
    [operationalPmItems, currentUser]
  );

  const syncOpmCache = (next: OperationalPmItem[]) => {
    try {
      localStorage.setItem('sm_opm_cache_v1', JSON.stringify(next));
      localStorage.setItem('sm_opm_seeded_v1', '1');
    } catch {
      // Ignore storage error
    }
  };

  const handleAddOperationalPmItem = (newItem: Omit<OperationalPmItem, 'id'>) => {
    const user = currentUser || { id: 'usr-default', name: 'Admin Operasional', username: 'admin', role: 'Admin' };
    const item: OperationalPmItem = {
      ...newItem,
      id: `OPM-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      createdBy: (newItem.createdBy || user.name || 'User').slice(0, 128),
      ownerUserId: user.id,
      ownerUsername: user.username,
    };
    setOperationalPmItems((prev) => {
      const next = [item, ...prev];
      syncOpmCache(next);
      return next;
    });
    upsertOperationalPmItem(item).catch((err) => console.error('Add OPM error:', err));
  };

  const handleUpdateOperationalPmItem = (updatedItem: OperationalPmItem) => {
    if (!currentUser) return;
    const existing = operationalPmItems.find((i) => i.id === updatedItem.id);
    if (existing && !isOperationalPmItemOwnedByUser(existing, currentUser)) return;
    const stampedItem: OperationalPmItem = {
      ...updatedItem,
      createdBy: (updatedItem.createdBy || existing?.createdBy || currentUser.name || 'User').slice(0, 128),
      ownerUserId: existing?.ownerUserId || updatedItem.ownerUserId || currentUser.id,
      ownerUsername: existing?.ownerUsername || updatedItem.ownerUsername || currentUser.username,
    };
    setOperationalPmItems((prev) => {
      const next = prev.map((item) => (item.id === stampedItem.id ? stampedItem : item));
      syncOpmCache(next);
      return next;
    });
    upsertOperationalPmItem(stampedItem).catch((err) => console.error('Update OPM error:', err));
  };

  const handleDeleteOperationalPmItem = (id: string) => {
    if (!currentUser) return;
    const existing = operationalPmItems.find((i) => i.id === id);
    if (existing && !isOperationalPmItemOwnedByUser(existing, currentUser)) return;
    setOperationalPmItems((prev) => {
      const next = prev.filter((item) => item.id !== id);
      syncOpmCache(next);
      return next;
    });
    deleteOperationalPmItem(id).catch((err) => console.error('Delete OPM error:', err));
  };

  const handleBulkDeleteOperationalPmItems = (ids: string[]) => {
    if (!currentUser) return;
    const allowedIds = ids.filter((id) => {
      const existing = operationalPmItems.find((i) => i.id === id);
      return existing ? isOperationalPmItemOwnedByUser(existing, currentUser) : false;
    });
    if (allowedIds.length === 0) return;
    const idSet = new Set(allowedIds);
    setOperationalPmItems((prev) => {
      const next = prev.filter((item) => !idSet.has(item.id));
      syncOpmCache(next);
      return next;
    });
    deleteOperationalPmItemsBatch(allowedIds).catch((err) => console.error('Bulk delete OPM error:', err));
  };

  // Manual Job Calculation Actions (Cloud Synchronized)
  const syncManualCalcCache = (next: ManualJobCalculation[]) => {
    try {
      localStorage.setItem('sm_manual_calc_cache_v1', JSON.stringify(next));
      localStorage.setItem('sm_manual_calc_seeded_v1', '1');
    } catch {
      // Ignore storage error
    }
  };

  const handleUpsertManualCalculation = (calc: ManualJobCalculation) => {
    setManualJobCalculations((prev) => {
      const exists = prev.some((c) => c.id === calc.id);
      const next = exists
        ? prev.map((c) => (c.id === calc.id ? calc : c))
        : [calc, ...prev];
      syncManualCalcCache(next);
      return next;
    });
    upsertManualJobCalculation(calc).catch((err) =>
      console.error('Upsert ManualJobCalculation error:', err)
    );
  };

  const handleDeleteManualCalculation = (id: string) => {
    setManualJobCalculations((prev) => {
      const next = prev.filter((c) => c.id !== id);
      syncManualCalcCache(next);
      return next;
    });
    deleteManualJobCalculation(id).catch((err) =>
      console.error('Delete ManualJobCalculation error:', err)
    );
  };

  // Material Allocation Actions (Cloud Synchronized)
  const syncMaterialAllocCache = (next: MaterialAllocationSheet[]) => {
    try {
      localStorage.setItem('sm_material_alloc_cache_v1', JSON.stringify(next));
      localStorage.setItem('sm_material_alloc_seeded_v1', '1');
    } catch {
      // Ignore storage error
    }
  };

  const handleUpsertMaterialAllocation = (sheet: MaterialAllocationSheet) => {
    setMaterialAllocations((prev) => {
      const exists = prev.some((s) => s.id === sheet.id);
      const next = exists
        ? prev.map((s) => (s.id === sheet.id ? sheet : s))
        : [sheet, ...prev];
      syncMaterialAllocCache(next);
      return next;
    });
    upsertMaterialAllocation(sheet).catch((err) =>
      console.error('Upsert MaterialAllocation error:', err)
    );
  };

  const handleDeleteMaterialAllocation = (id: string) => {
    setMaterialAllocations((prev) => {
      const next = prev.filter((s) => s.id !== id);
      syncMaterialAllocCache(next);
      return next;
    });
    deleteMaterialAllocation(id).catch((err) =>
      console.error('Delete MaterialAllocation error:', err)
    );
  };

  // Material Pickup (KODE 1-7 / TUG 1-10) Actions (Cloud Synchronized)
  const syncMaterialPickupsCache = (next: MaterialPickupRecord[]) => {
    try {
      localStorage.setItem('sm_material_pickups_cache_v1', JSON.stringify(next));
      localStorage.setItem('sm_material_pickups_seeded_v1', '1');
    } catch {
      // Ignore storage error
    }
  };

  const handleUpsertMaterialPickup = (record: MaterialPickupRecord) => {
    setMaterialPickups((prev) => {
      const exists = prev.some((r) => r.id === record.id);
      const next = exists
        ? prev.map((r) => (r.id === record.id ? record : r))
        : [record, ...prev];
      syncMaterialPickupsCache(next);
      return next;
    });
    upsertMaterialPickup(record).catch((err) =>
      console.error('Upsert MaterialPickup error:', err)
    );
  };

  const handleDeleteMaterialPickup = (id: string) => {
    setMaterialPickups((prev) => {
      const next = prev.filter((r) => r.id !== id);
      syncMaterialPickupsCache(next);
      return next;
    });
    deleteMaterialPickup(id).catch((err) =>
      console.error('Delete MaterialPickup error:', err)
    );
  };

  // As-Built Drawing Actions (Cloud Synchronized)
  const syncAsbuiltDrawingsCache = (next: AsbuiltDrawingSheet[]) => {
    try {
      localStorage.setItem('sm_asbuilt_drawings_cache_v1', JSON.stringify(next));
      localStorage.setItem('sm_asbuilt_drawings_seeded_v1', '1');
    } catch {
      // Ignore storage error
    }
  };

  const handleUpsertAsbuiltDrawing = (sheet: AsbuiltDrawingSheet) => {
    setAsbuiltDrawings((prev) => {
      const exists = prev.some((d) => d.id === sheet.id);
      const next = exists
        ? prev.map((d) => (d.id === sheet.id ? sheet : d))
        : [sheet, ...prev];
      syncAsbuiltDrawingsCache(next);
      return next;
    });
    upsertAsbuiltDrawing(sheet).catch((err) =>
      console.error('Upsert AsbuiltDrawing error:', err)
    );
  };

  const handleDeleteAsbuiltDrawing = (id: string) => {
    setAsbuiltDrawings((prev) => {
      const next = prev.filter((d) => d.id !== id);
      syncAsbuiltDrawingsCache(next);
      return next;
    });
    deleteAsbuiltDrawing(id).catch((err) =>
      console.error('Delete AsbuiltDrawing error:', err)
    );
  };

  const handleUpsertLocationTag = (tag: LocationTag) => {
    setLocationTags((prev) => {
      const exists = prev.some((t) => t.id === tag.id);
      return exists ? prev.map((t) => (t.id === tag.id ? tag : t)) : [tag, ...prev];
    });
    upsertLocationTag(tag).catch((err) =>
      console.error('Upsert LocationTag error:', err)
    );
  };

  const handleDeleteLocationTag = (id: string) => {
    setLocationTags((prev) => prev.filter((t) => t.id !== id));
    deleteLocationTag(id).catch((err) =>
      console.error('Delete LocationTag error:', err)
    );
  };

  // Work Preparation (Persiapan Pekerjaan) Actions (Cloud Synchronized)
  const syncWorkPrepCache = (next: WorkPreparationItem[]) => {
    try {
      localStorage.setItem('sm_work_prep_cache_v1', JSON.stringify(next));
      localStorage.setItem('sm_work_prep_seeded_v1', '1');
    } catch {
      // Ignore storage error
    }
  };

  const handleUpsertWorkPreparation = (item: WorkPreparationItem) => {
    setWorkPreparations((prev) => {
      const exists = prev.some((p) => p.id === item.id);
      const next = exists
        ? prev.map((p) => (p.id === item.id ? item : p))
        : [item, ...prev];
      syncWorkPrepCache(next);
      return next;
    });
    upsertWorkPreparation(item).catch((err) =>
      console.error('Upsert WorkPreparation error:', err)
    );
  };

  const handleDeleteWorkPreparation = (id: string) => {
    setWorkPreparations((prev) => {
      const next = prev.filter((p) => p.id !== id);
      syncWorkPrepCache(next);
      return next;
    });
    deleteWorkPreparation(id).catch((err) =>
      console.error('Delete WorkPreparation error:', err)
    );
  };

  // Pembayaran Mandor (Harga Satuan Borongan) Actions (Cloud Synchronized)
  const syncMandorPaymentsCache = (next: MandorPaymentSheet[]) => {
    try {
      localStorage.setItem('sm_mandor_payments_cache_v1', JSON.stringify(next));
      localStorage.setItem('sm_mandor_payments_seeded_v1', '1');
    } catch {
      // Ignore storage error
    }
  };

  const handleUpsertMandorPayment = (sheet: MandorPaymentSheet) => {
    setMandorPayments((prev) => {
      const exists = prev.some((p) => p.id === sheet.id);
      const next = exists
        ? prev.map((p) => (p.id === sheet.id ? sheet : p))
        : [sheet, ...prev];
      syncMandorPaymentsCache(next);
      return next;
    });
    upsertMandorPayment(sheet).catch((err) =>
      console.error('Upsert MandorPayment error:', err)
    );
  };

  const handleDeleteMandorPayment = (id: string) => {
    setMandorPayments((prev) => {
      const next = prev.filter((p) => p.id !== id);
      syncMandorPaymentsCache(next);
      return next;
    });
    deleteMandorPayment(id).catch((err) =>
      console.error('Delete MandorPayment error:', err)
    );
  };

  // Data Hit Actions (Cloud Synchronized)
  const syncDataHitCache = (next: DataHitRow[]) => {
    try {
      localStorage.setItem('sm_data_hit_cache_v1', JSON.stringify(next));
      localStorage.setItem('sm_data_hit_seeded_v1', '1');
    } catch {
      // Ignore storage error
    }
  };

  const handleUpsertDataHitRow = (row: DataHitRow) => {
    setDataHitRows((prev) => {
      const exists = prev.some((r) => r.id === row.id);
      const next = exists
        ? prev.map((r) => (r.id === row.id ? row : r))
        : [...prev, row];
      next.sort((a, b) => (a.rowNumber || 0) - (b.rowNumber || 0));
      syncDataHitCache(next);
      return next;
    });
    upsertDataHitRow(row).catch((err) =>
      console.error('Upsert DataHitRow error:', err)
    );
  };

  const handleDeleteDataHitRow = (id: string) => {
    setDataHitRows((prev) => {
      const next = prev.filter((r) => r.id !== id);
      syncDataHitCache(next);
      return next;
    });
    deleteDataHitRow(id).catch((err) =>
      console.error('Delete DataHitRow error:', err)
    );
  };

  // Monitoring Kurva S Actions (Cloud Synchronized)
  const syncSCurveCache = (next: SCurveProject[]) => {
    try {
      localStorage.setItem('sm_scurve_cache_v1', JSON.stringify(next));
      localStorage.setItem('sm_scurve_seeded_v1', '1');
    } catch {
      // Ignore storage error
    }
  };

  const handleUpsertSCurveProject = (project: SCurveProject) => {
    setSCurveProjects((prev) => {
      const exists = prev.some((p) => p.id === project.id);
      const next = exists
        ? prev.map((p) => (p.id === project.id ? project : p))
        : [project, ...prev];
      syncSCurveCache(next);
      return next;
    });
    upsertSCurveProject(project).catch((err) =>
      console.error('Upsert SCurveProject error:', err)
    );
  };

  const handleDeleteSCurveProject = (id: string) => {
    setSCurveProjects((prev) => {
      const next = prev.filter((p) => p.id !== id);
      syncSCurveCache(next);
      return next;
    });
    deleteSCurveProject(id).catch((err) =>
      console.error('Delete SCurveProject error:', err)
    );
  };

  // Monitoring Realisasi Actions (Cloud Synchronized)
  const syncWorkRealizationsCache = (next: WorkRealizationSheet[]) => {
    try {
      localStorage.setItem('sm_work_realizations_cache_v1', JSON.stringify(next));
      localStorage.setItem('sm_work_realizations_seeded_v1', '1');
    } catch {
      // Ignore storage error
    }
  };

  const handleUpsertWorkRealization = (sheet: WorkRealizationSheet) => {
    setWorkRealizations((prev) => {
      const exists = prev.some((s) => s.id === sheet.id);
      const next = exists
        ? prev.map((s) => (s.id === sheet.id ? sheet : s))
        : [sheet, ...prev];
      syncWorkRealizationsCache(next);
      return next;
    });
    upsertWorkRealization(sheet).catch((err) =>
      console.error('Upsert WorkRealization error:', err)
    );
  };

  const handleDeleteWorkRealization = (id: string) => {
    setWorkRealizations((prev) => {
      const next = prev.filter((s) => s.id !== id);
      syncWorkRealizationsCache(next);
      return next;
    });
    deleteWorkRealization(id).catch((err) =>
      console.error('Delete WorkRealization error:', err)
    );
  };

  // File Material (Import PDF & JPG per SPBJ) Actions (Cloud Synchronized)
  const syncMaterialFilesCache = (next: MaterialFileRecord[]) => {
    try {
      localStorage.setItem('sm_material_files_cache_v1', JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
  };

  const handleUpsertMaterialFile = (record: MaterialFileRecord) => {
    setMaterialFiles((prev) => {
      const exists = prev.some((f) => f.id === record.id);
      const next = exists
        ? prev.map((f) => (f.id === record.id ? record : f))
        : [record, ...prev];
      syncMaterialFilesCache(next);
      return next;
    });
    upsertMaterialFile(record).catch((err) =>
      console.error('Upsert MaterialFile error:', err)
    );
  };

  const handleDeleteMaterialFile = (id: string) => {
    setMaterialFiles((prev) => {
      const next = prev.filter((f) => f.id !== id);
      syncMaterialFilesCache(next);
      return next;
    });
    deleteMaterialFile(id).catch((err) =>
      console.error('Delete MaterialFile error:', err)
    );
  };

  const handleAddAsbuiltElements = (payload: AddAsbuiltElementsPayload) => {
    const incomingNodes = Array.isArray(payload.nodes) ? payload.nodes : [];
    const incomingAnnotations = Array.isArray(payload.annotations) ? payload.annotations : [];
    const nowDate = new Date().toISOString().slice(0, 10);

    const mappedNodes = incomingNodes.map((n, idx) => ({
      id: `N-AI-${Date.now()}-${idx}`,
      kind: n.kind || 'tiang-tr',
      workStatus: n.workStatus || 'baru',
      x: Math.max(40, Math.min(960, Number(n.x) || 240)),
      y: Math.max(40, Math.min(720, Number(n.y) || 240)),
      code: String(n.code || `N${idx + 1}`),
      poleIndex: n.poleIndex ? String(n.poleIndex) : undefined,
      poleTotal: n.poleTotal ? String(n.poleTotal) : undefined,
      hasGrounding: Boolean(n.hasGrounding),
      groundingDir: 'bottom' as const,
      calloutDx: 26,
      calloutDy: -14,
    }));

    const mappedAnnotations = incomingAnnotations.map((a, idx) => ({
      id: `A-AI-${Date.now()}-${idx}`,
      x: Math.max(40, Math.min(940, Number(a.x) || 200)),
      y: Math.max(40, Math.min(700, Number(a.y) || 200)),
      text: String(a.text || ''),
      fontSize: 14,
      color: '#0F172A',
      bold: true,
    }));

    const existing = asbuiltDrawings[0];
    if (payload.targetSheetTitle?.trim() || !existing) {
      const title = payload.targetSheetTitle?.trim() || 'As-Built Drawing AI';
      const defaultLegend =
        existing?.legendItems && existing.legendItems.length > 0
          ? existing.legendItems
          : INITIAL_ASBUILT_DRAWINGS[0]?.legendItems || [];
      const newSheet: AsbuiltDrawingSheet = {
        id: `ABD-${Date.now().toString().slice(-6)}`,
        sheetTitle: title,
        spbjId: spbjContracts[0]?.id,
        spbjNumber: spbjContracts[0]?.spbjNumber,
        companyName: 'PT. SAPTA MANUNGGAL KARYA',
        companyAddress: 'Jl.Passo Indah Blok C1/15',
        companyCity: 'AMBON',
        showLogo: true,
        drawingTitle: 'AS-BUILT DRAWING JARINGAN DISTRIBUSI',
        locationName: payload.locationName?.trim() || title.toUpperCase(),
        drawnBy: currentUser?.name || 'ETOCK',
        checkedBy: '',
        approvedBy: '',
        drawingDate: nowDate,
        northAngle: 0,
        northLabel: 'U',
        canvasWidth: 1000,
        canvasHeight: 760,
        nodes: mappedNodes,
        lines: [],
        stays: [],
        annotations: mappedAnnotations,
        legendItems: defaultLegend,
        updatedAt: nowDate,
        createdBy: currentUser?.name || 'ETOCK',
      };
      handleUpsertAsbuiltDrawing(newSheet);
      return {
        sheetTitle: newSheet.sheetTitle,
        addedNodes: mappedNodes.length,
        addedAnnotations: mappedAnnotations.length,
      };
    }

    const updatedSheet: AsbuiltDrawingSheet = {
      ...existing,
      nodes: [...existing.nodes, ...mappedNodes],
      annotations: [...existing.annotations, ...mappedAnnotations],
      updatedAt: nowDate,
    };
    handleUpsertAsbuiltDrawing(updatedSheet);
    return {
      sheetTitle: updatedSheet.sheetTitle,
      addedNodes: mappedNodes.length,
      addedAnnotations: mappedAnnotations.length,
    };
  };

  const aiBotContext = React.useMemo(() => {
    const opmDebet = userScopedOperationalPmItems
      .filter((i) => i.type === 'Debet')
      .reduce((acc, i) => acc + (i.amount || 0), 0);
    const opmKredit = userScopedOperationalPmItems
      .filter((i) => i.type === 'Kredit')
      .reduce((acc, i) => acc + (i.amount || 0), 0);
    const totalBoqContract = boqItems.reduce((acc, b) => acc + (b.totalPrice || 0), 0);
    const totalBoqRealized = boqItems.reduce((acc, b) => acc + (b.realizedPrice || 0), 0);

    return {
      currentUser: currentUser
        ? { id: currentUser.id, name: currentUser.name, role: currentUser.role }
        : null,
      activeTab,
      spbjContracts: spbjContracts.slice(0, 15).map((s) => ({
        id: s.id,
        spbjNumber: s.spbjNumber,
        projectName: s.projectName,
        up3Name: s.up3Name,
        contractValue: s.contractValue,
        contractEndDate: s.contractEndDate,
        status: s.status,
      })),
      boqSummary: {
        totalItems: boqItems.length,
        totalContractValueRp: totalBoqContract,
        totalRealizedValueRp: totalBoqRealized,
        sampleItems: boqItems.slice(0, 12).map((b) => ({
          id: b.id,
          spbjId: b.spbjId,
          category: b.category,
          materialOrWork: b.materialOrWork,
          unit: b.unit,
          contractVolume: b.contractVolume,
          realizedVolume: b.realizedVolume,
          unitPrice: b.unitPrice,
        })),
      },
      manualJobCalculations: manualJobCalculations.slice(0, 10).map((m) => ({
        id: m.id,
        jobName: m.jobName,
        spbjNumber: m.spbjNumber,
        location: m.location,
        itemCount: m.items.length,
      })),
      materialAllocations: materialAllocations.slice(0, 8).map((a) => ({
        id: a.id,
        title: a.title,
        spbjNumber: a.spbjNumber,
        siteCount: a.sites.length,
        rowCount: a.rows.length,
      })),
      materialPickupsCount: materialPickups.length,
      asbuiltDrawings: asbuiltDrawings.slice(0, 8).map((d) => ({
        id: d.id,
        sheetTitle: d.sheetTitle,
        locationName: d.locationName,
        nodeCount: d.nodes.length,
        lineCount: d.lines.length,
      })),
      operationalPmSummary: {
        totalEntries: userScopedOperationalPmItems.length,
        totalDebetRp: opmDebet,
        totalKreditRp: opmKredit,
        saldoRp: opmDebet - opmKredit,
      },
      mandorsCount: mandors.length,
      bopItemsCount: bopItems.length,
      manpowerCount: manpowerRecords.length,
      workPreparationsCount: workPreparations.length,
    };
  }, [
    currentUser,
    activeTab,
    spbjContracts,
    boqItems,
    manualJobCalculations,
    materialAllocations,
    materialPickups,
    asbuiltDrawings,
    userScopedOperationalPmItems,
    mandors,
    bopItems,
    manpowerRecords,
    workPreparations,
  ]);

  // Actions
  const handleSelectProject = (projectId: string) => {
    setActiveTab('monitoring-pekerjaan');
  };

  const handleAddProject = (newProj: Project) => {
    setProjects([newProj, ...projects]);
  };

  const syncSpbjCache = (next: SpbjContract[]) => {
    try {
      localStorage.setItem('sm_spbj_cache_v1', JSON.stringify(next));
      localStorage.setItem('sm_spbj_seeded_v1', '1');
    } catch {
      // Ignore storage error
    }
  };

  const handleAddSpbj = (newSpbj: SpbjContract) => {
    setSpbjContracts((prev) => {
      const next = [newSpbj, ...prev];
      syncSpbjCache(next);
      return next;
    });
    upsertSpbjContract(newSpbj);
  };

  const handleUpdateSpbjEndDate = (
    spbjId: string,
    newEndDate: string,
    newStatus?: SpbjContract['status']
  ) => {
    const target = spbjContracts.find((s) => s.id === spbjId);
    if (target) {
      const updated: SpbjContract = {
        ...target,
        contractEndDate: newEndDate,
        status: newStatus || target.status,
      };
      setSpbjContracts((prev) => {
        const next = prev.map((s) => (s.id === spbjId ? updated : s));
        syncSpbjCache(next);
        return next;
      });
      upsertSpbjContract(updated);
    }
  };

  const handleUpdateSpbj = (updatedSpbj: SpbjContract) => {
    setSpbjContracts((prev) => {
      const next = prev.map((s) => (s.id === updatedSpbj.id ? updatedSpbj : s));
      syncSpbjCache(next);
      return next;
    });
    upsertSpbjContract(updatedSpbj);
  };

  const handleDeleteSpbj = (spbjId: string) => {
    setSpbjContracts((prev) => {
      const next = prev.filter((s) => s.id !== spbjId);
      syncSpbjCache(next);
      return next;
    });
    deleteSpbjContract(spbjId);
  };

  const handleAddMandor = (newMandor: Mandor) => {
    setMandors([newMandor, ...mandors]);
    upsertMandor(newMandor);
  };

  const handleUpdateMandor = (updatedMandor: Mandor) => {
    setMandors((prev) => prev.map((m) => (m.id === updatedMandor.id ? updatedMandor : m)));
    upsertMandor(updatedMandor);
  };

  const handleDeleteMandor = (mandorId: string) => {
    setMandors((prev) => prev.filter((m) => m.id !== mandorId));
    deleteMandor(mandorId);
  };

  const handleUpdateMandorLocation = (mandorId: string, newLocation: string) => {
    const target = mandors.find((m) => m.id === mandorId);
    if (target) {
      const updated: Mandor = { ...target, workLocation: newLocation };
      setMandors(mandors.map((m) => (m.id === mandorId ? updated : m)));
      upsertMandor(updated);
    }
  };

  const handleAddTask = (newTask: TaskAssignment) => {
    setTasks([newTask, ...tasks]);
  };

  const handleUpdateTaskStatus = (taskId: string, status: TaskAssignment['status']) => {
    setTasks(
      tasks.map((t) => (t.id === taskId ? { ...t, status } : t))
    );
  };

  const handleUpdateEquipmentStatus = (
    id: string,
    status: Equipment['status'],
    assignedWorkerName?: string
  ) => {
    setEquipment(
      equipment.map((e) =>
        e.id === id ? { ...e, status, assignedWorkerName: assignedWorkerName || undefined } : e
      )
    );
  };

  const handleSubmitCheckIn = (newRecord: AttendanceRecord) => {
    setAttendanceLog([newRecord, ...attendanceLog]);
    setWorkers(
      workers.map((w) =>
        w.id === newRecord.workerId
          ? {
              ...w,
              status: newRecord.status,
              checkInTime: newRecord.checkInTime,
              ppeVerified: true,
            }
          : w
      )
    );
  };

  // Material Actions
  const handleUpdateMduMaterials = (updated: MaterialSummaryItem[]) => setMduMaterials(updated);
  const handleUpdateNonMduMaterials = (updated: MaterialSummaryItem[]) => setNonMduMaterials(updated);

  const totalWorkersOnSite = workers.filter((w) => w.status !== 'Belum Presensi').length;
  
  if (!currentUser) {
    return <LoginView users={users} onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <div className="min-h-screen app-canvas-bg text-slate-900 dark:text-slate-100 transition-colors font-sans flex relative">
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm w-full absolute left-0 right-0">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      {/* Background Wallpaper Watermark (Pekerjaan Jaringan Listrik & Trafo) */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <img
          src="/assets/aistudio/PZsH67UeSd8OhBsKh3il_1675658409_b5435da7.jpeg"
          alt=""
          className="w-full h-full object-cover object-top opacity-[0.025] dark:opacity-[0.04] filter grayscale"
        />
      </div>

      {/* Left Sidebar Menu */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        darkMode={darkMode}
        setDarkMode={setDarkMode}
        colorTheme={colorTheme}
        setColorTheme={setColorTheme}
        totalWorkersOnSite={totalWorkersOnSite}
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        currentUser={currentUser}
        onLogout={handleLogout}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col lg:pl-72 min-w-0 relative z-10">
        <Header
          activeTab={activeTab}
          totalWorkersOnSite={totalWorkersOnSite}
          setSidebarOpen={setSidebarOpen}
          currentUser={currentUser}
          onLogout={handleLogout}
          darkMode={darkMode}
          setDarkMode={setDarkMode}
          colorTheme={colorTheme}
          setColorTheme={setColorTheme}
        />

        <main className="flex-1 w-full px-4 sm:px-6 pt-6 pb-16">
          {activeTab === 'attendance' && (
            <AttendanceView
              workers={workers}
              attendanceLog={attendanceLog}
              projects={projects}
              onOpenCheckIn={() => setShowCheckInModal(true)}
              onOpenWorkerModal={(w) => setSelectedWorkerForModal(w)}
            />
          )}

          {(activeTab === 'spbj' || activeTab === 'spbj-list') && (
            <SpbjView
              spbjList={spbjContracts}
              projects={projects}
              onAddSpbj={handleAddSpbj}
              onUpdateSpbjEndDate={handleUpdateSpbjEndDate}
              onUpdateSpbj={handleUpdateSpbj}
              onDeleteSpbj={handleDeleteSpbj}
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              boqItems={boqItems}
              mandors={mandors}
              manpowerList={manpowerRecords}
              logisticsLaborCosts={logisticsLaborCosts}
              bopItems={bopItems}
              leaseVehicles={leaseVehicles}
              emergencyWorks={emergencyWorks}
              materialBongkarItems={materialBongkarItems}
              mduMaterials={mduMaterials}
              nonMduMaterials={nonMduMaterials}
              equipment={equipment}
              tasks={tasks}
              locationTags={locationTags}
              workers={workers}
              sCurveProjects={sCurveProjects}
              workRealizations={workRealizations}
              workPreparations={workPreparations}
              manualJobCalculations={manualJobCalculations}
              materialAllocations={materialAllocations}
              materialPickups={materialPickups}
              materialFiles={materialFiles}
              asbuiltDrawings={asbuiltDrawings}
              companyVehicles={companyVehicles}
              wageAdvances={wageAdvances}
              planItems={planItems}
              onOpenKurvaS={(spbjId) => {
                setSelectedSCurveSpbjId(spbjId || '');
                setActiveTab('monitoring-kurva-s');
              }}
              onOpenSummary={(spbjId) => {
                setSelectedSummarySpbjId(spbjId);
                setActiveTab('spbj-summary');
              }}
            />
          )}

          {activeTab === 'spbj-summary' && (
            <SpbjSummaryView
              spbjList={spbjContracts}
              initialSpbjId={selectedSummarySpbjId}
              boqItems={boqItems}
              mandors={mandors}
              manpowerList={manpowerRecords}
              logisticsLaborCosts={logisticsLaborCosts}
              bopItems={bopItems}
              leaseVehicles={leaseVehicles}
              emergencyWorks={emergencyWorks}
              materialBongkarItems={materialBongkarItems}
              mduMaterials={mduMaterials}
              nonMduMaterials={nonMduMaterials}
              equipment={equipment}
              tasks={tasks}
              locationTags={locationTags}
              workers={workers}
              setActiveTab={setActiveTab}
              sCurveProjects={sCurveProjects}
              workRealizations={workRealizations}
              workPreparations={workPreparations}
              manualJobCalculations={manualJobCalculations}
              materialAllocations={materialAllocations}
              materialPickups={materialPickups}
              materialFiles={materialFiles}
              asbuiltDrawings={asbuiltDrawings}
              companyVehicles={companyVehicles}
              wageAdvances={wageAdvances}
              planItems={planItems}
            />
          )}

          {['boq', 'perhitungan-manual'].includes(activeTab) && (
            <div className="mb-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-2 shadow-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'boq', label: 'RAB & BOQ Pekerjaan', icon: FileSpreadsheet },
                  { id: 'perhitungan-manual', label: 'Perhitungan Manual', icon: Calculator },
                ].map((tab) => {
                  const TabIcon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        isActive
                          ? 'bg-slate-900 text-amber-400 dark:bg-amber-400 dark:text-slate-950 shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <TabIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'boq' && (
            <BoqView
              boqItems={boqItems}
              spbjList={spbjContracts}
              onAddBoqItem={handleAddBoqItem}
              onUpdateBoqItem={handleUpdateBoqItem}
              onDeleteBoqItem={handleDeleteBoqItem}
            />
          )}

          {activeTab === 'perhitungan-manual' && (
            <ManualCalculationView
              calculations={manualJobCalculations}
              spbjList={spbjContracts}
              boqItems={boqItems}
              currentUser={currentUser}
              onUpsertCalculation={handleUpsertManualCalculation}
              onDeleteCalculation={handleDeleteManualCalculation}
            />
          )}

          {['alokasi-material', 'pengambilan-material', 'file-material', 'monitoring-alat', 'monitoring-apd', 'monitoring-mdu', 'monitoring-nonmdu', 'monitoring-bongkar'].includes(activeTab) && (
            <div className="mb-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-2 shadow-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'alokasi-material', label: 'Matriks Alokasi Material', icon: Layers },
                  { id: 'pengambilan-material', label: 'Pengambilan Material', icon: ClipboardCheck },
                  { id: 'file-material', label: 'FILE MATERIAL', icon: FolderOpen },
                  { id: 'monitoring-alat', label: 'Alat Kerja', icon: Wrench },
                  { id: 'monitoring-apd', label: 'Monitoring APD', icon: ShieldCheck },
                  { id: 'monitoring-mdu', label: 'Material MDU', icon: Package },
                  { id: 'monitoring-nonmdu', label: 'Material NON MDU', icon: Box },
                  { id: 'monitoring-bongkar', label: 'Material Bongkar', icon: Package },
                ].map((tab) => {
                  const TabIcon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        isActive
                          ? 'bg-slate-900 text-amber-400 dark:bg-amber-400 dark:text-slate-950 shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <TabIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'alokasi-material' && (
            <MaterialAllocationView
              allocations={materialAllocations}
              spbjList={spbjContracts}
              currentUser={currentUser}
              onUpsertAllocation={handleUpsertMaterialAllocation}
              onDeleteAllocation={handleDeleteMaterialAllocation}
            />
          )}

          {activeTab === 'pengambilan-material' && (
            <MaterialPickupView
              pickups={materialPickups}
              spbjList={spbjContracts}
              currentUser={currentUser}
              onUpsertPickup={handleUpsertMaterialPickup}
              onDeletePickup={handleDeleteMaterialPickup}
            />
          )}

          {activeTab === 'file-material' && (
            <MaterialFileView
              files={materialFiles}
              spbjList={spbjContracts}
              currentUser={currentUser}
              onUpsertFile={handleUpsertMaterialFile}
              onDeleteFile={handleDeleteMaterialFile}
            />
          )}

          {activeTab === 'presentation' && (
            <PresentationView
              spbjList={spbjContracts}
              workPreparations={workPreparations}
              tasks={tasks}
              boqItems={boqItems}
              manualJobCalculations={manualJobCalculations}
              materialAllocations={materialAllocations}
              materialPickups={materialPickups}
              materialFiles={materialFiles}
              mandors={mandors}
              mduMaterials={mduMaterials}
              nonMduMaterials={nonMduMaterials}
              bongkarMaterials={materialBongkarItems}
              manpowerList={manpowerRecords}
              bopItems={bopItems}
              logisticsLaborCosts={logisticsLaborCosts}
              wageAdvances={wageAdvances}
              operationalPmItems={userScopedOperationalPmItems}
              companyVehicles={companyVehicles}
              leaseVehicles={leaseVehicles}
              emergencyWorks={emergencyWorks}
              equipment={equipment}
              workers={workers}
              attendanceLog={attendanceLog}
              locationTags={locationTags}
              projects={projects}
              workRealizations={workRealizations}
              sCurveProjects={sCurveProjects}
              planItems={planItems}
              asbuiltDrawings={asbuiltDrawings}
            />
          )}

          {activeTab === 'whatsapp-report' && (
            <WhatsAppReportView
              spbjList={spbjContracts}
              tasks={tasks}
              mandors={mandors}
              workers={workers}
              boqItems={boqItems}
              mduMaterials={mduMaterials}
            />
          )}

          {(activeTab === 'mandor' || activeTab === 'monitoring-manpower') && (
            <MandorView
              mandors={mandors}
              projects={projects}
              spbjList={spbjContracts}
              onAddMandor={handleAddMandor}
              onUpdateMandor={handleUpdateMandor}
              onDeleteMandor={handleDeleteMandor}
              onUpdateMandorLocation={handleUpdateMandorLocation}
              manpowerRecords={manpowerRecords}
              onAddManpower={handleAddManpower}
              onUpdateManpower={handleUpdateManpower}
              onDeleteManpower={handleDeleteManpower}
              initialSection={activeTab === 'monitoring-manpower' ? 'manpower' : 'mandor'}
            />
          )}

          {activeTab === 'monitoring-pekerjaan' && (
            <WorkMonitoringView
              tasks={tasks}
              projects={projects}
              workers={workers}
              onUpdateTaskStatus={handleUpdateTaskStatus}
              sCurveProjects={sCurveProjects}
              onOpenKurvaS={(spbjId) => {
                setSelectedSCurveSpbjId(spbjId || '');
                setActiveTab('monitoring-kurva-s');
              }}
            />
          )}

          {activeTab === 'monitoring-kurva-s' && (
            <SCurveMonitoringView
              projects={sCurveProjects}
              spbjList={spbjContracts}
              boqItems={boqItems}
              initialSpbjId={selectedSCurveSpbjId}
              currentUser={currentUser}
              onUpsertProject={handleUpsertSCurveProject}
              onDeleteProject={handleDeleteSCurveProject}
            />
          )}

          {activeTab === 'monitoring-realisasi' && (
            <WorkRealizationView
              sheets={workRealizations}
              spbjList={spbjContracts}
              currentUser={currentUser}
              onUpsertSheet={handleUpsertWorkRealization}
              onDeleteSheet={handleDeleteWorkRealization}
            />
          )}

          {activeTab === 'monitoring-tagging' && (
            <>
              <div className="mb-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-2 shadow-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: 'map-maker', label: 'Peta & Rute GPS (Map Maker)', icon: MapPin },
                    { id: 'monitoring-tagging', label: 'Tagging Lokasi', icon: MapPin },
                  ].map((tab) => {
                    const TabIcon = tab.icon;
                    const isActive = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          isActive
                            ? 'bg-slate-900 text-amber-400 dark:bg-amber-400 dark:text-slate-950 shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <TabIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <LocationTaggingView />
            </>
          )}

          {activeTab === 'monitoring-timeline' && (
            <WorkTimelineView spbjList={spbjContracts} />
          )}

          {activeTab === 'monitoring-alat' && (
            <EquipmentMonitoringView spbjList={spbjContracts} workers={workers} />
          )}

          {activeTab === 'monitoring-apd' && (
            <PpeMonitoringView spbjList={spbjContracts} workers={workers} />
          )}

          {activeTab === 'monitoring-mdu' && (
            <MduMonitoringView 
              materials={mduMaterials} 
              onUpdateMaterials={handleUpdateMduMaterials}
              spbjList={spbjContracts}
            />
          )}

          {activeTab === 'monitoring-nonmdu' && (
            <NonMduMonitoringView 
              materials={nonMduMaterials} 
              onUpdateMaterials={handleUpdateNonMduMaterials}
              spbjList={spbjContracts}
            />
          )}

          {activeTab === 'monitoring-bongkar' && (
            <MaterialBongkarView
              items={materialBongkarItems}
              spbjList={spbjContracts}
              onAddItem={handleAddMaterialBongkar}
              onDeleteItem={handleDeleteMaterialBongkar}
            />
          )}

          {activeTab === 'vehicle-company' && (
            <VehicleCompanyView
              vehicles={companyVehicles}
              spbjContracts={spbjContracts}
              onAddVehicle={handleAddCompanyVehicle}
              onUpdateVehicleStatus={handleUpdateCompanyVehicleStatus}
            />
          )}

          {(activeTab === 'vehicle-lease' || activeTab === 'bop-sewa-mobil') && (
            <VehicleLeaseView
              leases={leaseVehicles}
              spbjContracts={spbjContracts}
              onAddLease={handleAddLeaseVehicle}
              onUpdateLeaseStatus={handleUpdateLeaseVehicleStatus}
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              isBopContext={activeTab === 'bop-sewa-mobil'}
            />
          )}

          {activeTab === 'bop-angkutan' && (
            <LogisticsLaborCostView
              mode="angkutan"
              spbjList={spbjContracts}
              costs={logisticsLaborCosts}
              onAddCost={handleAddLogisticsLaborCost}
              onUpdateStatus={handleUpdateLogisticsLaborCostStatus}
              onDeleteCost={handleDeleteLogisticsLaborCost}
              activeTab={activeTab}
              setActiveTab={setActiveTab}
            />
          )}

          {activeTab === 'bop-buruh' && (
            <LogisticsLaborCostView
              mode="buruh"
              spbjList={spbjContracts}
              costs={logisticsLaborCosts}
              onAddCost={handleAddLogisticsLaborCost}
              onUpdateStatus={handleUpdateLogisticsLaborCostStatus}
              onDeleteCost={handleDeleteLogisticsLaborCost}
              activeTab={activeTab}
              setActiveTab={setActiveTab}
            />
          )}

          {activeTab === 'wage-advance' && (
            <WageAdvanceView 
              spbjList={spbjContracts} 
              activeTab={activeTab}
              setActiveTab={setActiveTab}
            />
          )}

          {(activeTab === 'bop-operasional' || activeTab === 'bop' || activeTab === 'bop-management') && (
            <BopView
              bopItems={bopItems}
              spbjList={spbjContracts}
              onAddBopItem={handleAddBopItem}
              onUpdateBopStatus={handleUpdateBopStatus}
              activeTab={activeTab}
              setActiveTab={setActiveTab}
            />
          )}

          {(activeTab === 'operasional-pm' || activeTab === 'operasional-pm-laporan') && (
            <OperationalPmView
              items={userScopedOperationalPmItems}
              spbjList={spbjContracts}
              currentUser={currentUser}
              onAddItem={handleAddOperationalPmItem}
              onUpdateItem={handleUpdateOperationalPmItem}
              onDeleteItem={handleDeleteOperationalPmItem}
              onBulkDeleteItems={handleBulkDeleteOperationalPmItems}
            />
          )}

          {activeTab === 'pembayaran-mandor' && (
            <MandorPaymentView
              payments={mandorPayments}
              mandors={mandors}
              spbjList={spbjContracts}
              boqItems={boqItems}
              wageAdvances={wageAdvances}
              currentUser={currentUser}
              onUpsertPayment={handleUpsertMandorPayment}
              onDeletePayment={handleDeleteMandorPayment}
            />
          )}

          {(activeTab === 'data-hit' || activeTab === 'data-hit-emergency') && (
            <DataHitView
              mode={activeTab === 'data-hit-emergency' ? 'emergency' : 'spbj'}
              onChangeMode={(m) =>
                setActiveTab(m === 'emergency' ? 'data-hit-emergency' : 'data-hit')
              }
              rows={dataHitRows}
              spbjList={spbjContracts}
              mandors={mandors}
              currentUser={currentUser}
              onUpsertRow={handleUpsertDataHitRow}
              onDeleteRow={handleDeleteDataHitRow}
            />
          )}

          {activeTab === 'logistics-labor' && (
            <LogisticsLaborCostView
              mode="all"
              spbjList={spbjContracts}
              costs={logisticsLaborCosts}
              onAddCost={handleAddLogisticsLaborCost}
              onUpdateStatus={handleUpdateLogisticsLaborCostStatus}
              onDeleteCost={handleDeleteLogisticsLaborCost}
              activeTab={activeTab}
              setActiveTab={setActiveTab}
            />
          )}

          {activeTab === 'warehouse' && (
            <WarehouseView />
          )}

          {activeTab === 'warehouse-ambon' && (
            <WarehouseAmbonView />
          )}

          {activeTab === 'warehouse-tual' && (
            <WarehouseTualView spbjList={spbjContracts} />
          )}

          {activeTab === 'master-data' && (
            <MasterDataView
              users={users}
              onAddUser={handleAddUser}
              onUpdateUser={handleUpdateUser}
              onDeleteUser={handleDeleteUser}
              projects={projects}
              onAddProject={handleAddProject}
            />
          )}

          {activeTab === 'tasks' && (
            <TaskJsaView
              tasks={tasks}
              projects={projects}
              workers={workers}
              onAddTask={handleAddTask}
              onUpdateTaskStatus={handleUpdateTaskStatus}
            />
          )}

          {activeTab === 'map-maker' && (
            <>
              <div className="mb-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-2 shadow-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: 'map-maker', label: 'Peta & Rute GPS (Map Maker)', icon: MapPin },
                    { id: 'monitoring-tagging', label: 'Tagging Lokasi', icon: MapPin },
                  ].map((tab) => {
                    const TabIcon = tab.icon;
                    const isActive = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          isActive
                            ? 'bg-slate-900 text-amber-400 dark:bg-amber-400 dark:text-slate-950 shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <TabIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <MapMakerView spbjList={spbjContracts} locationTags={locationTags} />
            </>
          )}

          {activeTab === 'asbuilt-drawing' && (
            <AsbuiltDrawingView
              drawings={asbuiltDrawings}
              spbjList={spbjContracts}
              locationTags={locationTags}
              currentUser={currentUser}
              onUpsertDrawing={handleUpsertAsbuiltDrawing}
              onDeleteDrawing={handleDeleteAsbuiltDrawing}
              onUpsertLocationTag={handleUpsertLocationTag}
              onDeleteLocationTag={handleDeleteLocationTag}
            />
          )}

          {activeTab === 'persiapan-pekerjaan' && (
            <WorkPreparationView
              preparations={workPreparations}
              spbjList={spbjContracts}
              mandors={mandors}
              mduMaterials={mduMaterials}
              boqItems={boqItems}
              currentUser={currentUser}
              onUpsertPreparation={handleUpsertWorkPreparation}
              onDeletePreparation={handleDeleteWorkPreparation}
            />
          )}

          {activeTab === 'equipment' && (
            <EquipmentView
              equipment={equipment}
              workers={workers}
              projects={projects}
              onUpdateEquipmentStatus={handleUpdateEquipmentStatus}
            />
          )}

          {activeTab === 'ai-bot' && (
            <AiBotView
              currentUser={currentUser}
              appContext={aiBotContext}
              spbjList={spbjContracts}
              mandors={mandors}
              autoStartVoice={autoStartEtockVoice}
              onConsumedAutoStartVoice={() => setAutoStartEtockVoice(false)}
              onNavigateTab={(menuId) => setActiveTab(menuId)}
              onCreateSpbj={handleAddSpbj}
              onCreateBoqItem={handleAddBoqItem}
              onAddOperationalPmItem={handleAddOperationalPmItem}
              onUpsertManualCalculation={handleUpsertManualCalculation}
              onAddMandor={handleAddMandor}
              onAddManpower={handleAddManpower}
              onAddAsbuiltElements={handleAddAsbuiltElements}
            />
          )}
        </main>
      </div>

      {/* Bottom Quick-Launch ETOCK Shortcut (Kucing Hitam + Voice Command) */}
      {activeTab !== 'ai-bot' && (
        <div className="fixed bottom-5 right-5 z-40 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setAutoStartEtockVoice(true);
              setActiveTab('ai-bot');
            }}
            className="w-11 h-11 rounded-2xl bg-slate-900 hover:bg-slate-800 text-cyan-400 border border-cyan-500/40 shadow-xl inline-flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
            title="Perintah Suara Langsung ke ETOCK"
            aria-label="Perintah Suara Langsung ke ETOCK"
          >
            <Mic className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ai-bot')}
            className="app-accent-btn inline-flex items-center gap-2 pl-2 pr-4 py-1.5 rounded-2xl text-xs font-extrabold shadow-xl transition-transform hover:scale-105 cursor-pointer whitespace-nowrap border border-white/20"
            title="Buka ETOCK — Asisten AI & Suara"
          >
            <EtockAvatar sizeClass="w-8 h-8" />
            <span>ETOCK</span>
          </button>
        </div>
      )}

      {/* Modals */}
      <WorkerDetailModal
        worker={selectedWorkerForModal}
        onClose={() => setSelectedWorkerForModal(null)}
      />

      {showCheckInModal && (
        <CheckInModal
          workers={workers}
          projects={projects}
          onClose={() => setShowCheckInModal(false)}
          onSubmitCheckIn={handleSubmitCheckIn}
        />
      )}

      <GlobalAndroidDownloadSheet />
    </div>
  );
}
