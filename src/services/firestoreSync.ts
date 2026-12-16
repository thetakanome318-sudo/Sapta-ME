import { 
  collection, 
  doc, 
  setDoc, 
  deleteDoc, 
  onSnapshot, 
  getDocs, 
  writeBatch 
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { 
  SpbjContract, 
  BoqItem, 
  Mandor, 
  VehicleCompany, 
  VehicleLease, 
  EmergencyWork, 
  BopItem, 
  MaterialBongkarItem, 
  UserAccount,
  PlanItem,
  LocationTag,
  WageAdvance,
  LogisticsLaborCost,
  ManpowerRecord,
  MapPoint,
  MapTrack,
  OperationalPmItem,
  ManualJobCalculation,
  MaterialAllocationSheet,
  MaterialPickupRecord,
  AsbuiltDrawingSheet,
  WorkPreparationItem,
  SCurveProject,
  WorkRealizationSheet,
  MaterialFileRecord,
  MandorPaymentSheet,
  DataHitRow
} from '../types';
import { 
  INITIAL_SPBJ_CONTRACTS, 
  INITIAL_BOQ_ITEMS, 
  INITIAL_MANDORS, 
  INITIAL_VEHICLE_COMPANY, 
  INITIAL_VEHICLE_LEASE, 
  INITIAL_EMERGENCY_WORKS, 
  INITIAL_BOP_ITEMS, 
  INITIAL_MATERIAL_BONGKAR, 
  INITIAL_USERS,
  INITIAL_LOGISTICS_LABOR_COSTS,
  INITIAL_MANPOWER_RECORDS,
  INITIAL_OPERATIONAL_PM_ITEMS,
  INITIAL_MANUAL_JOB_CALCULATIONS,
  INITIAL_MATERIAL_ALLOCATIONS,
  INITIAL_ASBUILT_DRAWINGS,
  INITIAL_WORK_PREPARATIONS,
  INITIAL_SCURVE_PROJECTS,
  INITIAL_WORK_REALIZATION_SHEETS,
  INITIAL_MANDOR_PAYMENTS
} from '../data/mockData';
import { INITIAL_DATA_HIT_ROWS, INITIAL_DATA_HIT_EMERGENCY_ROWS } from '../data/dataHitData';

// Helper to sanitize Firestore document data (remove undefined)
function cleanData<T extends Record<string, any>>(obj: T): T {
  const result: any = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      if (Array.isArray(value)) {
        result[key] = value.map(v => (typeof v === 'object' && v !== null ? cleanData(v) : v));
      } else if (typeof value === 'object' && value !== null) {
        result[key] = cleanData(value);
      } else {
        result[key] = value;
      }
    }
  }
  return result;
}

// ... existing sync functions ...

// 12. Wage Advances
export function subscribeWageAdvances(callback: (data: WageAdvance[]) => void) {
  const path = 'wageAdvances';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const items: WageAdvance[] = [];
      snapshot.forEach((docSnap) => items.push(docSnap.data() as WageAdvance));
      callback(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function upsertWageAdvance(item: WageAdvance) {
  const path = 'wageAdvances';
  try {
    await setDoc(doc(db, path, item.id), cleanData(item));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${item.id}`);
  }
}

export async function deleteWageAdvance(id: string) {
  const path = 'wageAdvances';
  try {
    await deleteDoc(doc(db, path, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${path}/${id}`);
  }
}

// 1. SPBJ Contracts
const SPBJ_SEEDED_KEY = 'sm_spbj_seeded_v1';

export function subscribeSpbjContracts(callback: (data: SpbjContract[]) => void) {
  const path = 'spbjContracts';
  return onSnapshot(
    collection(db, path),
    async (snapshot) => {
      if (snapshot.empty) {
        let alreadySeeded = false;
        try {
          alreadySeeded = localStorage.getItem(SPBJ_SEEDED_KEY) === '1';
        } catch {
          alreadySeeded = false;
        }

        if (!alreadySeeded) {
          try {
            localStorage.setItem(SPBJ_SEEDED_KEY, '1');
            const batch = writeBatch(db);
            INITIAL_SPBJ_CONTRACTS.forEach((item) => {
              batch.set(doc(db, path, item.id), cleanData(item));
            });
            await batch.commit();
            callback(INITIAL_SPBJ_CONTRACTS);
            return;
          } catch (err) {
            console.error('Seed SPBJ failed:', err);
          }
        }

        callback([]);
        return;
      }

      try {
        localStorage.setItem(SPBJ_SEEDED_KEY, '1');
      } catch {
        // Ignore storage error
      }
      const items: SpbjContract[] = [];
      snapshot.forEach((docSnap) => items.push(docSnap.data() as SpbjContract));
      callback(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function upsertSpbjContract(item: SpbjContract) {
  const path = 'spbjContracts';
  try {
    await setDoc(doc(db, path, item.id), cleanData(item));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${item.id}`);
  }
}

export async function deleteSpbjContract(id: string) {
  const path = 'spbjContracts';
  try {
    await deleteDoc(doc(db, path, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${path}/${id}`);
  }
}

// 2. BOQ Items
export function subscribeBoqItems(callback: (data: BoqItem[]) => void) {
  const path = 'boqItems';
  return onSnapshot(
    collection(db, path),
    async (snapshot) => {
      if (snapshot.empty) {
        try {
          const batch = writeBatch(db);
          INITIAL_BOQ_ITEMS.forEach((item) => {
            batch.set(doc(db, path, item.id), cleanData(item));
          });
          await batch.commit();
        } catch (err) {
          console.error('Seed BOQ failed:', err);
        }
      } else {
        const items: BoqItem[] = [];
        snapshot.forEach((docSnap) => items.push(docSnap.data() as BoqItem));
        callback(items);
      }
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function upsertBoqItem(item: BoqItem) {
  const path = 'boqItems';
  try {
    await setDoc(doc(db, path, item.id), cleanData(item));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${item.id}`);
  }
}

export async function deleteBoqItem(id: string) {
  const path = 'boqItems';
  try {
    await deleteDoc(doc(db, path, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${path}/${id}`);
  }
}

// 3. Mandors
const MANDORS_SEEDED_KEY = 'sm_mandors_seeded_v1';

export function subscribeMandors(callback: (data: Mandor[]) => void) {
  const path = 'mandors';
  return onSnapshot(
    collection(db, path),
    async (snapshot) => {
      if (snapshot.empty) {
        let alreadySeeded = false;
        try {
          alreadySeeded = localStorage.getItem(MANDORS_SEEDED_KEY) === '1';
        } catch {
          alreadySeeded = false;
        }

        if (!alreadySeeded) {
          try {
            localStorage.setItem(MANDORS_SEEDED_KEY, '1');
            const batch = writeBatch(db);
            INITIAL_MANDORS.forEach((item) => {
              batch.set(doc(db, path, item.id), cleanData(item));
            });
            await batch.commit();
            callback(INITIAL_MANDORS);
            return;
          } catch (err) {
            console.error('Seed Mandor failed:', err);
          }
        }

        callback([]);
        return;
      }

      try {
        localStorage.setItem(MANDORS_SEEDED_KEY, '1');
      } catch {
        // Ignore storage error
      }
      const items: Mandor[] = [];
      snapshot.forEach((docSnap) => items.push(docSnap.data() as Mandor));
      callback(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function upsertMandor(item: Mandor) {
  const path = 'mandors';
  try {
    await setDoc(doc(db, path, item.id), cleanData(item));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${item.id}`);
  }
}

export async function deleteMandor(id: string) {
  const path = 'mandors';
  try {
    await deleteDoc(doc(db, path, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${path}/${id}`);
  }
}

// 4. Company Vehicles
export function subscribeCompanyVehicles(callback: (data: VehicleCompany[]) => void) {
  const path = 'companyVehicles';
  return onSnapshot(
    collection(db, path),
    async (snapshot) => {
      if (snapshot.empty) {
        try {
          const batch = writeBatch(db);
          INITIAL_VEHICLE_COMPANY.forEach((item) => {
            batch.set(doc(db, path, item.id), cleanData(item));
          });
          await batch.commit();
        } catch (err) {
          console.error('Seed Company Vehicles failed:', err);
        }
      } else {
        const items: VehicleCompany[] = [];
        snapshot.forEach((docSnap) => items.push(docSnap.data() as VehicleCompany));
        callback(items);
      }
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function upsertCompanyVehicle(item: VehicleCompany) {
  const path = 'companyVehicles';
  try {
    await setDoc(doc(db, path, item.id), cleanData(item));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${item.id}`);
  }
}

// 5. Leased Vehicles
export function subscribeLeaseVehicles(callback: (data: VehicleLease[]) => void) {
  const path = 'leaseVehicles';
  return onSnapshot(
    collection(db, path),
    async (snapshot) => {
      if (snapshot.empty) {
        try {
          const batch = writeBatch(db);
          INITIAL_VEHICLE_LEASE.forEach((item) => {
            batch.set(doc(db, path, item.id), cleanData(item));
          });
          await batch.commit();
        } catch (err) {
          console.error('Seed Lease Vehicles failed:', err);
        }
      } else {
        const items: VehicleLease[] = [];
        snapshot.forEach((docSnap) => items.push(docSnap.data() as VehicleLease));
        callback(items);
      }
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function upsertLeaseVehicle(item: VehicleLease) {
  const path = 'leaseVehicles';
  try {
    await setDoc(doc(db, path, item.id), cleanData(item));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${item.id}`);
  }
}

// 6. Emergency Works
export function subscribeEmergencyWorks(callback: (data: EmergencyWork[]) => void) {
  const path = 'emergencyWorks';
  return onSnapshot(
    collection(db, path),
    async (snapshot) => {
      if (snapshot.empty) {
        try {
          const batch = writeBatch(db);
          INITIAL_EMERGENCY_WORKS.forEach((item) => {
            batch.set(doc(db, path, item.id), cleanData(item));
          });
          await batch.commit();
        } catch (err) {
          console.error('Seed Emergency Works failed:', err);
        }
      } else {
        const items: EmergencyWork[] = [];
        snapshot.forEach((docSnap) => items.push(docSnap.data() as EmergencyWork));
        callback(items);
      }
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function upsertEmergencyWork(item: EmergencyWork) {
  const path = 'emergencyWorks';
  try {
    await setDoc(doc(db, path, item.id), cleanData(item));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${item.id}`);
  }
}

// 7. BOP Items
export function subscribeBopItems(callback: (data: BopItem[]) => void) {
  const path = 'bopItems';
  return onSnapshot(
    collection(db, path),
    async (snapshot) => {
      if (snapshot.empty) {
        try {
          const batch = writeBatch(db);
          INITIAL_BOP_ITEMS.forEach((item) => {
            batch.set(doc(db, path, item.id), cleanData(item));
          });
          await batch.commit();
        } catch (err) {
          console.error('Seed BOP failed:', err);
        }
      } else {
        const items: BopItem[] = [];
        snapshot.forEach((docSnap) => items.push(docSnap.data() as BopItem));
        callback(items);
      }
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function upsertBopItem(item: BopItem) {
  const path = 'bopItems';
  try {
    await setDoc(doc(db, path, item.id), cleanData(item));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${item.id}`);
  }
}

// 8. Material Bongkar Items
export function subscribeMaterialBongkar(callback: (data: MaterialBongkarItem[]) => void) {
  const path = 'materialBongkar';
  return onSnapshot(
    collection(db, path),
    async (snapshot) => {
      if (snapshot.empty) {
        try {
          const batch = writeBatch(db);
          INITIAL_MATERIAL_BONGKAR.forEach((item) => {
            batch.set(doc(db, path, item.id), cleanData(item));
          });
          await batch.commit();
        } catch (err) {
          console.error('Seed Material Bongkar failed:', err);
        }
      } else {
        const items: MaterialBongkarItem[] = [];
        snapshot.forEach((docSnap) => items.push(docSnap.data() as MaterialBongkarItem));
        callback(items);
      }
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function upsertMaterialBongkar(item: MaterialBongkarItem) {
  const path = 'materialBongkar';
  try {
    await setDoc(doc(db, path, item.id), cleanData(item));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${item.id}`);
  }
}

export async function deleteMaterialBongkar(id: string) {
  const path = 'materialBongkar';
  try {
    await deleteDoc(doc(db, path, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${path}/${id}`);
  }
}

// 9. Users
export function subscribeUsers(callback: (data: UserAccount[]) => void) {
  const path = 'users';
  return onSnapshot(
    collection(db, path),
    async (snapshot) => {
      if (snapshot.empty) {
        try {
          const batch = writeBatch(db);
          INITIAL_USERS.forEach((item) => {
            batch.set(doc(db, path, item.id), cleanData(item));
          });
          await batch.commit();
        } catch (err) {
          console.error('Seed Users failed:', err);
        }
      } else {
        const items: UserAccount[] = [];
        snapshot.forEach((docSnap) => items.push(docSnap.data() as UserAccount));
        callback(items);
      }
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function upsertUser(item: UserAccount) {
  const path = 'users';
  try {
    await setDoc(doc(db, path, item.id), cleanData(item));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${item.id}`);
  }
}

export async function deleteUser(id: string) {
  const path = 'users';
  try {
    await deleteDoc(doc(db, path, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${path}/${id}`);
  }
}

// 10. Plan Items
export function subscribePlanItems(callback: (data: PlanItem[]) => void) {
  const path = 'planItems';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const items: PlanItem[] = [];
      snapshot.forEach((docSnap) => items.push(docSnap.data() as PlanItem));
      callback(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function upsertPlanItem(item: PlanItem) {
  const path = 'planItems';
  try {
    await setDoc(doc(db, path, item.id), cleanData(item));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${item.id}`);
  }
}

export async function deletePlanItem(id: string) {
  const path = 'planItems';
  try {
    await deleteDoc(doc(db, path, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${path}/${id}`);
  }
}

// 11. Location Tags
export function subscribeLocationTags(callback: (data: LocationTag[]) => void) {
  const path = 'locationTags';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const items: LocationTag[] = [];
      snapshot.forEach((docSnap) => items.push(docSnap.data() as LocationTag));
      callback(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function upsertLocationTag(item: LocationTag) {
  const path = 'locationTags';
  try {
    await setDoc(doc(db, path, item.id), cleanData(item));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${item.id}`);
  }
}

export async function deleteLocationTag(id: string) {
  const path = 'locationTags';
  try {
    await deleteDoc(doc(db, path, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${path}/${id}`);
  }
}

// 13. Logistics and Labor Costs
export function subscribeLogisticsLaborCosts(callback: (data: LogisticsLaborCost[]) => void) {
  const path = 'logisticsLaborCosts';
  return onSnapshot(
    collection(db, path),
    async (snapshot) => {
      if (snapshot.empty) {
        try {
          const batch = writeBatch(db);
          INITIAL_LOGISTICS_LABOR_COSTS.forEach((item) => {
            batch.set(doc(db, path, item.id), cleanData(item));
          });
          await batch.commit();
        } catch (e) {
          console.warn('Seeding initial logistics labor costs failed:', e);
        }
        callback(INITIAL_LOGISTICS_LABOR_COSTS);
        return;
      }
      const items: LogisticsLaborCost[] = [];
      snapshot.forEach((docSnap) => items.push(docSnap.data() as LogisticsLaborCost));
      callback(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function upsertLogisticsLaborCost(item: LogisticsLaborCost) {
  const path = 'logisticsLaborCosts';
  try {
    await setDoc(doc(db, path, item.id), cleanData(item));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${item.id}`);
  }
}

export async function deleteLogisticsLaborCost(id: string) {
  const path = 'logisticsLaborCosts';
  try {
    await deleteDoc(doc(db, path, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${path}/${id}`);
  }
}

// 14. Manpower Records
export function subscribeManpowerRecords(callback: (data: ManpowerRecord[]) => void) {
  const path = 'manpowerRecords';
  return onSnapshot(
    collection(db, path),
    async (snapshot) => {
      if (snapshot.empty) {
        try {
          const batch = writeBatch(db);
          INITIAL_MANPOWER_RECORDS.forEach((item) => {
            batch.set(doc(db, path, item.id), cleanData(item));
          });
          await batch.commit();
        } catch (e) {
          console.warn('Seeding initial manpower records failed:', e);
        }
        callback(INITIAL_MANPOWER_RECORDS);
        return;
      }
      const items: ManpowerRecord[] = [];
      snapshot.forEach((docSnap) => items.push(docSnap.data() as ManpowerRecord));
      callback(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function upsertManpowerRecord(item: ManpowerRecord) {
  const path = 'manpowerRecords';
  try {
    await setDoc(doc(db, path, item.id), cleanData(item));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${item.id}`);
  }
}

export async function deleteManpowerRecord(id: string) {
  const path = 'manpowerRecords';
  try {
    await deleteDoc(doc(db, path, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${path}/${id}`);
  }
}
// 15. Map Maker Points
export function subscribeMapPoints(callback: (data: MapPoint[]) => void) {
  const path = 'mapPoints';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const items: MapPoint[] = [];
      snapshot.forEach((docSnap) => items.push(docSnap.data() as MapPoint));
      callback(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function upsertMapPoint(item: MapPoint) {
  const path = 'mapPoints';
  try {
    await setDoc(doc(db, path, item.id), cleanData(item));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${item.id}`);
  }
}

export async function deleteMapPoint(id: string) {
  const path = 'mapPoints';
  try {
    await deleteDoc(doc(db, path, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${path}/${id}`);
  }
}

// 16. Map Maker Tracks & Measured Routes
export function subscribeMapTracks(callback: (data: MapTrack[]) => void) {
  const path = 'mapTracks';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const items: MapTrack[] = [];
      snapshot.forEach((docSnap) => items.push(docSnap.data() as MapTrack));
      callback(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function upsertMapTrack(item: MapTrack) {
  const path = 'mapTracks';
  try {
    await setDoc(doc(db, path, item.id), cleanData(item));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${item.id}`);
  }
}

export async function deleteMapTrack(id: string) {
  const path = 'mapTracks';
  try {
    await deleteDoc(doc(db, path, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${path}/${id}`);
  }
}

// 17. Operational PM Items
const OPM_SEEDED_KEY = 'sm_opm_seeded_v1';

export function subscribeOperationalPmItems(callback: (data: OperationalPmItem[]) => void) {
  const path = 'operationalPmItems';
  return onSnapshot(
    collection(db, path),
    async (snapshot) => {
      if (snapshot.empty) {
        let alreadySeeded = false;
        try {
          alreadySeeded = localStorage.getItem(OPM_SEEDED_KEY) === '1';
        } catch {
          alreadySeeded = false;
        }

        if (!alreadySeeded) {
          try {
            localStorage.setItem(OPM_SEEDED_KEY, '1');
            const batch = writeBatch(db);
            INITIAL_OPERATIONAL_PM_ITEMS.forEach((item) => {
              batch.set(doc(db, path, item.id), cleanData(item));
            });
            await batch.commit();
            callback(INITIAL_OPERATIONAL_PM_ITEMS);
            return;
          } catch (err) {
            console.warn('Seed Operational PM failed:', err);
          }
        }

        callback([]);
        return;
      }

      try {
        localStorage.setItem(OPM_SEEDED_KEY, '1');
      } catch {
        // Ignore storage error
      }
      const items: OperationalPmItem[] = [];
      snapshot.forEach((docSnap) => items.push(docSnap.data() as OperationalPmItem));
      callback(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function upsertOperationalPmItem(item: OperationalPmItem) {
  const path = 'operationalPmItems';
  try {
    await setDoc(doc(db, path, item.id), cleanData(item));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${item.id}`);
  }
}

export async function deleteOperationalPmItem(id: string) {
  const path = 'operationalPmItems';
  try {
    await deleteDoc(doc(db, path, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${path}/${id}`);
  }
}

export async function deleteOperationalPmItemsBatch(ids: string[]) {
  if (ids.length === 0) return;
  const path = 'operationalPmItems';
  try {
    const batch = writeBatch(db);
    ids.forEach((id) => {
      batch.delete(doc(db, path, id));
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${path}/batch`);
  }
}

// 18. Manual Job Calculations (Deviasi & Surplus Per Pekerjaan)
const MANUAL_CALC_SEEDED_KEY = 'sm_manual_calc_seeded_v1';

export function subscribeManualJobCalculations(callback: (data: ManualJobCalculation[]) => void) {
  const path = 'manualJobCalculations';
  return onSnapshot(
    collection(db, path),
    async (snapshot) => {
      if (snapshot.empty) {
        let alreadySeeded = false;
        try {
          alreadySeeded = localStorage.getItem(MANUAL_CALC_SEEDED_KEY) === '1';
        } catch {
          alreadySeeded = false;
        }

        if (!alreadySeeded) {
          try {
            localStorage.setItem(MANUAL_CALC_SEEDED_KEY, '1');
            const batch = writeBatch(db);
            INITIAL_MANUAL_JOB_CALCULATIONS.forEach((item) => {
              batch.set(doc(db, path, item.id), cleanData(item));
            });
            await batch.commit();
            callback(INITIAL_MANUAL_JOB_CALCULATIONS);
            return;
          } catch (err) {
            console.warn('Seed ManualJobCalculations failed:', err);
          }
        }

        callback([]);
        return;
      }

      try {
        localStorage.setItem(MANUAL_CALC_SEEDED_KEY, '1');
      } catch {
        // Ignore storage error
      }
      const items: ManualJobCalculation[] = [];
      snapshot.forEach((docSnap) => items.push(docSnap.data() as ManualJobCalculation));
      callback(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function upsertManualJobCalculation(item: ManualJobCalculation) {
  const path = 'manualJobCalculations';
  try {
    await setDoc(doc(db, path, item.id), cleanData(item));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${item.id}`);
  }
}

export async function deleteManualJobCalculation(id: string) {
  const path = 'manualJobCalculations';
  try {
    await deleteDoc(doc(db, path, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${path}/${id}`);
  }
}

// 19. Material Allocations (Alokasi Material Per Lokasi)
const MATERIAL_ALLOC_SEEDED_KEY = 'sm_material_alloc_seeded_v1';

function sanitizeAllocationSheet(sheet: MaterialAllocationSheet): MaterialAllocationSheet {
  return {
    ...sheet,
    id: sheet.id.slice(0, 128),
    title: (sheet.title || 'Alokasi Material').slice(0, 300),
    spbjId: sheet.spbjId ? sheet.spbjId.slice(0, 128) : undefined,
    spbjNumber: sheet.spbjNumber ? sheet.spbjNumber.slice(0, 128) : undefined,
    updatedAt: (sheet.updatedAt || new Date().toISOString().split('T')[0]).slice(0, 32),
    createdBy: sheet.createdBy ? sheet.createdBy.slice(0, 128) : undefined,
    notes: sheet.notes ? sheet.notes.slice(0, 1000) : undefined,
    customHeaders: sheet.customHeaders,
    sites: (sheet.sites || []).slice(0, 50),
    rows: (sheet.rows || []).slice(0, 300),
  };
}

export function subscribeMaterialAllocations(callback: (data: MaterialAllocationSheet[]) => void) {
  const path = 'materialAllocations';
  return onSnapshot(
    collection(db, path),
    async (snapshot) => {
      if (snapshot.empty) {
        let alreadySeeded = false;
        try {
          alreadySeeded = localStorage.getItem(MATERIAL_ALLOC_SEEDED_KEY) === '1';
        } catch {
          alreadySeeded = false;
        }

        if (!alreadySeeded) {
          try {
            localStorage.setItem(MATERIAL_ALLOC_SEEDED_KEY, '1');
            const batch = writeBatch(db);
            INITIAL_MATERIAL_ALLOCATIONS.forEach((item) => {
              batch.set(doc(db, path, item.id), cleanData(sanitizeAllocationSheet(item)));
            });
            await batch.commit();
            callback(INITIAL_MATERIAL_ALLOCATIONS);
            return;
          } catch (err) {
            console.warn('Seed MaterialAllocations failed:', err);
          }
        }

        callback([]);
        return;
      }

      try {
        localStorage.setItem(MATERIAL_ALLOC_SEEDED_KEY, '1');
      } catch {
        // Ignore storage error
      }
      const items: MaterialAllocationSheet[] = [];
      snapshot.forEach((docSnap) => items.push(docSnap.data() as MaterialAllocationSheet));
      callback(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function upsertMaterialAllocation(item: MaterialAllocationSheet) {
  const path = 'materialAllocations';
  const sanitized = sanitizeAllocationSheet(item);
  try {
    await setDoc(doc(db, path, sanitized.id), cleanData(sanitized));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${sanitized.id}`);
  }
}

export async function deleteMaterialAllocation(id: string) {
  const path = 'materialAllocations';
  try {
    await deleteDoc(doc(db, path, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${path}/${id}`);
  }
}

// 20. Material Pickups (Pengambilan Material PLN KODE 1-7 & TUG 1-10)
const MATERIAL_PICKUPS_SAMPLE_PURGED_KEY = 'sm_material_pickups_sample_purged_v1';
const SAMPLE_MATERIAL_PICKUP_IDS = new Set(['PKP-001', 'PKP-002']);

function sanitizePickupRecord(record: MaterialPickupRecord): MaterialPickupRecord {
  const safePdfData =
    record.pdfDataUrl && record.pdfDataUrl.length <= 580000
      ? record.pdfDataUrl
      : undefined;
  return {
    ...record,
    id: record.id.slice(0, 128),
    docCategory: record.docCategory === 'KODE 1-7' ? 'KODE 1-7' : 'TUG 1-10',
    docCode: (record.docCode || 'TUG 9').slice(0, 32),
    documentNumber: (record.documentNumber || 'DOK-PLN').slice(0, 200),
    pickupDate: (record.pickupDate || new Date().toISOString().split('T')[0]).slice(0, 32),
    spbjId: record.spbjId ? record.spbjId.slice(0, 128) : undefined,
    spbjNumber: record.spbjNumber ? record.spbjNumber.slice(0, 128) : undefined,
    warehouseName: (record.warehouseName || '').slice(0, 200),
    locationName: (record.locationName || '').slice(0, 200),
    receiverName: (record.receiverName || '').slice(0, 200),
    pdfFileName: record.pdfFileName ? record.pdfFileName.slice(0, 300) : undefined,
    pdfDataUrl: safePdfData,
    pdfExternalUrl: record.pdfExternalUrl ? record.pdfExternalUrl.slice(0, 1000) : undefined,
    pdfStorageMode:
      record.pdfDataUrl && !safePdfData
        ? 'local'
        : record.pdfStorageMode,
    pdfSizeBytes: record.pdfSizeBytes !== undefined ? Math.max(0, Number(record.pdfSizeBytes) || 0) : undefined,
    photoUrls: (record.photoUrls || []).slice(0, 6).filter((u) => typeof u === 'string' && u.length <= 250000),
    notes: record.notes ? record.notes.slice(0, 1000) : undefined,
    createdBy: record.createdBy ? record.createdBy.slice(0, 128) : undefined,
    updatedAt: (record.updatedAt || new Date().toISOString().split('T')[0]).slice(0, 32),
    items: (record.items || []).slice(0, 200),
  };
}

export function subscribeMaterialPickups(callback: (data: MaterialPickupRecord[]) => void) {
  const path = 'materialPickups';
  return onSnapshot(
    collection(db, path),
    async (snapshot) => {
      let alreadyPurged = false;
      try {
        alreadyPurged = localStorage.getItem(MATERIAL_PICKUPS_SAMPLE_PURGED_KEY) === '1';
      } catch {
        alreadyPurged = false;
      }

      if (snapshot.empty) {
        if (!alreadyPurged) {
          try {
            localStorage.setItem(MATERIAL_PICKUPS_SAMPLE_PURGED_KEY, '1');
          } catch {
            // Ignore storage error
          }
        }
        callback([]);
        return;
      }

      const items: MaterialPickupRecord[] = [];
      const sampleIdsToDelete: string[] = [];

      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as MaterialPickupRecord;
        if (!alreadyPurged && SAMPLE_MATERIAL_PICKUP_IDS.has(docSnap.id)) {
          sampleIdsToDelete.push(docSnap.id);
        } else {
          items.push(data);
        }
      });

      if (!alreadyPurged) {
        try {
          localStorage.setItem(MATERIAL_PICKUPS_SAMPLE_PURGED_KEY, '1');
          if (sampleIdsToDelete.length > 0) {
            const batch = writeBatch(db);
            sampleIdsToDelete.forEach((id) => {
              batch.delete(doc(db, path, id));
            });
            await batch.commit();
          }
        } catch (err) {
          console.warn('Purge sample MaterialPickups failed:', err);
        }
      }

      callback(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function upsertMaterialPickup(item: MaterialPickupRecord) {
  const path = 'materialPickups';
  const sanitized = sanitizePickupRecord(item);
  try {
    await setDoc(doc(db, path, sanitized.id), cleanData(sanitized));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${sanitized.id}`);
  }
}

export async function deleteMaterialPickup(id: string) {
  const path = 'materialPickups';
  try {
    await deleteDoc(doc(db, path, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${path}/${id}`);
  }
}

// 21. As-Built Drawings (Gambar Pelaksanaan CAD + Etiket + Legenda)
const ASBUILT_DRAWINGS_SEEDED_KEY = 'sm_asbuilt_drawings_seeded_v1';

function sanitizeAsbuiltDrawing(sheet: AsbuiltDrawingSheet): AsbuiltDrawingSheet {
  return {
    id: (sheet.id || `ABD-${Date.now()}`).slice(0, 128),
    sheetTitle: (sheet.sheetTitle || 'As-Built Drawing Baru').slice(0, 300),
    spbjId: sheet.spbjId ? sheet.spbjId.slice(0, 128) : undefined,
    spbjNumber: sheet.spbjNumber ? sheet.spbjNumber.slice(0, 128) : undefined,
    companyName: (sheet.companyName ?? 'PT. SAPTA MANUNGGAL KARYA').slice(0, 200),
    companyAddress: (sheet.companyAddress ?? 'Jl.Passo Indah Blok C1/15').slice(0, 300),
    companyCity: (sheet.companyCity ?? 'AMBON').slice(0, 120),
    showLogo: sheet.showLogo !== false,
    drawingTitle: (sheet.drawingTitle ?? '').slice(0, 300),
    locationName: (sheet.locationName ?? '').slice(0, 200),
    drawnBy: (sheet.drawnBy ?? '').slice(0, 150),
    checkedBy: (sheet.checkedBy ?? '').slice(0, 150),
    approvedBy: (sheet.approvedBy ?? '').slice(0, 150),
    drawingDate: (sheet.drawingDate ?? '').slice(0, 64),
    northAngle: Math.max(-360, Math.min(360, Number(sheet.northAngle) || 0)),
    northLabel: (sheet.northLabel ?? 'U').slice(0, 16),
    canvasWidth: Math.max(200, Math.min(5000, Number(sheet.canvasWidth) || 1000)),
    canvasHeight: Math.max(200, Math.min(5000, Number(sheet.canvasHeight) || 760)),
    defaultCalloutStyle: sheet.defaultCalloutStyle || 'kotak',
    mapAnchor: sheet.mapAnchor
      ? {
          enabled: Boolean(sheet.mapAnchor.enabled),
          showMap: Boolean(sheet.mapAnchor.showMap),
          centerLat: Math.max(-90, Math.min(90, Number(sheet.mapAnchor.centerLat) || -5.6)),
          centerLng: Math.max(-180, Math.min(180, Number(sheet.mapAnchor.centerLng) || 132.7)),
          zoom: Math.max(1, Math.min(22, Number(sheet.mapAnchor.zoom) || 17)),
          mapTypeId:
            sheet.mapAnchor.mapTypeId === 'roadmap' ||
            sheet.mapAnchor.mapTypeId === 'hybrid' ||
            sheet.mapAnchor.mapTypeId === 'satellite'
              ? sheet.mapAnchor.mapTypeId
              : 'satellite',
          mapOpacity: Math.max(
            0,
            Math.min(
              1,
              sheet.mapAnchor.mapOpacity !== undefined ? Number(sheet.mapAnchor.mapOpacity) : 0.85
            )
          ),
        }
      : undefined,
    roads: (sheet.roads || []).slice(0, 100).map((r) => ({
      id: (r.id || `RD-${Date.now()}`).slice(0, 128),
      name: r.name ? r.name.slice(0, 200) : undefined,
      points: (r.points || []).slice(0, 200).map((p) => ({
        x: Math.round(Number(p.x) || 0),
        y: Math.round(Number(p.y) || 0),
        ...(p.lat !== undefined && Number.isFinite(Number(p.lat))
          ? { lat: Number(Number(p.lat).toFixed(6)) }
          : {}),
        ...(p.lng !== undefined && Number.isFinite(Number(p.lng))
          ? { lng: Number(Number(p.lng).toFixed(6)) }
          : {}),
      })),
      width: Math.max(6, Math.min(100, Number(r.width) || 24)),
      showCenterline: r.showCenterline !== false,
      color: (r.color || '#CBD5E1').slice(0, 32),
      borderColor: r.borderColor ? r.borderColor.slice(0, 32) : undefined,
      smoothCurve: r.smoothCurve !== false,
      opacity:
        r.opacity !== undefined
          ? Math.max(0.15, Math.min(1, Number(r.opacity)))
          : undefined,
    })),
    nodes: (sheet.nodes || []).slice(0, 300),
    lines: (sheet.lines || []).slice(0, 400),
    stays: (sheet.stays || []).slice(0, 300),
    annotations: (sheet.annotations || []).slice(0, 200),
    legendItems: (sheet.legendItems || []).slice(0, 50),
    updatedAt: (sheet.updatedAt || new Date().toISOString().split('T')[0]).slice(0, 32),
    createdBy: sheet.createdBy ? sheet.createdBy.slice(0, 128) : undefined,
    notes: sheet.notes ? sheet.notes.slice(0, 1000) : undefined,
  };
}

export function subscribeAsbuiltDrawings(callback: (data: AsbuiltDrawingSheet[]) => void) {
  const path = 'asbuiltDrawings';
  return onSnapshot(
    collection(db, path),
    async (snapshot) => {
      if (snapshot.empty) {
        let alreadySeeded = false;
        try {
          alreadySeeded = localStorage.getItem(ASBUILT_DRAWINGS_SEEDED_KEY) === '1';
        } catch {
          alreadySeeded = false;
        }

        if (!alreadySeeded) {
          try {
            localStorage.setItem(ASBUILT_DRAWINGS_SEEDED_KEY, '1');
            const batch = writeBatch(db);
            INITIAL_ASBUILT_DRAWINGS.forEach((item) => {
              batch.set(doc(db, path, item.id), cleanData(sanitizeAsbuiltDrawing(item)));
            });
            await batch.commit();
            callback(INITIAL_ASBUILT_DRAWINGS);
            return;
          } catch (err) {
            console.warn('Seed AsbuiltDrawings failed:', err);
          }
        }

        callback([]);
        return;
      }

      try {
        localStorage.setItem(ASBUILT_DRAWINGS_SEEDED_KEY, '1');
      } catch {
        // Ignore storage error
      }
      const items: AsbuiltDrawingSheet[] = [];
      snapshot.forEach((docSnap) => items.push(docSnap.data() as AsbuiltDrawingSheet));
      callback(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function upsertAsbuiltDrawing(sheet: AsbuiltDrawingSheet) {
  const path = 'asbuiltDrawings';
  const sanitized = sanitizeAsbuiltDrawing(sheet);
  try {
    await setDoc(doc(db, path, sanitized.id), cleanData(sanitized));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${sanitized.id}`);
  }
}

export async function deleteAsbuiltDrawing(id: string) {
  const path = 'asbuiltDrawings';
  try {
    await deleteDoc(doc(db, path, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${path}/${id}`);
  }
}

// 22. Work Preparations (Persiapan Pekerjaan: NO SPBJ, Nilai, Lokasi, Ketersediaan MDU, Mandor Pelaksana)
const WORK_PREP_SEEDED_KEY = 'sm_work_prep_seeded_v1';

function sanitizeWorkPreparation(item: WorkPreparationItem): WorkPreparationItem {
  return {
    id: (item.id || `PREP-${Date.now()}`).slice(0, 128),
    spbjId: item.spbjId ? item.spbjId.slice(0, 128) : undefined,
    spbjNumber: (item.spbjNumber || '-').slice(0, 128),
    jobName: (item.jobName || 'Pekerjaan Baru').slice(0, 300),
    contractValue: Math.max(0, Number(item.contractValue) || 0),
    workLocation: (item.workLocation || '-').slice(0, 250),
    mduAvailability: item.mduAvailability || 'Sebagian Tersedia',
    mduNotes: item.mduNotes ? item.mduNotes.slice(0, 1000) : undefined,
    mduItems: (item.mduItems || []).slice(0, 200),
    mandorId: item.mandorId ? item.mandorId.slice(0, 128) : undefined,
    mandorName: (item.mandorName || '-').slice(0, 150),
    mandorPhone: item.mandorPhone ? item.mandorPhone.slice(0, 64) : undefined,
    workerCount: item.workerCount !== undefined ? Math.max(0, Number(item.workerCount) || 0) : undefined,
    readinessStatus: item.readinessStatus || 'Persiapan',
    plannedStartDate: item.plannedStartDate ? item.plannedStartDate.slice(0, 32) : undefined,
    notes: item.notes ? item.notes.slice(0, 1000) : undefined,
    updatedAt: (item.updatedAt || new Date().toISOString().split('T')[0]).slice(0, 32),
    createdBy: item.createdBy ? item.createdBy.slice(0, 128) : undefined,
  };
}

export function subscribeWorkPreparations(callback: (data: WorkPreparationItem[]) => void) {
  const path = 'workPreparations';
  return onSnapshot(
    collection(db, path),
    async (snapshot) => {
      if (snapshot.empty) {
        let alreadySeeded = false;
        try {
          alreadySeeded = localStorage.getItem(WORK_PREP_SEEDED_KEY) === '1';
        } catch {
          alreadySeeded = false;
        }

        if (!alreadySeeded) {
          try {
            localStorage.setItem(WORK_PREP_SEEDED_KEY, '1');
            const batch = writeBatch(db);
            INITIAL_WORK_PREPARATIONS.forEach((item) => {
              batch.set(doc(db, path, item.id), cleanData(sanitizeWorkPreparation(item)));
            });
            await batch.commit();
            callback(INITIAL_WORK_PREPARATIONS);
            return;
          } catch (err) {
            console.warn('Seed WorkPreparations failed:', err);
          }
        }

        callback([]);
        return;
      }

      try {
        localStorage.setItem(WORK_PREP_SEEDED_KEY, '1');
      } catch {
        // Ignore storage error
      }
      const items: WorkPreparationItem[] = [];
      snapshot.forEach((docSnap) => items.push(docSnap.data() as WorkPreparationItem));
      callback(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function upsertWorkPreparation(item: WorkPreparationItem) {
  const path = 'workPreparations';
  const sanitized = sanitizeWorkPreparation(item);
  try {
    await setDoc(doc(db, path, sanitized.id), cleanData(sanitized));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${sanitized.id}`);
  }
}

export async function deleteWorkPreparation(id: string) {
  const path = 'workPreparations';
  try {
    await deleteDoc(doc(db, path, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${path}/${id}`);
  }
}

// 23. Monitoring Kurva S (Progres Mingguan)
const SCURVE_SEEDED_KEY = 'sm_scurve_seeded_v1';

function sanitizeSCurveProject(project: SCurveProject): SCurveProject {
  const totalWeeks = Math.max(1, Math.min(104, Math.round(Number(project.totalWeeks) || 12)));
  const currentWeek = Math.max(1, Math.min(totalWeeks, Math.round(Number(project.currentWeek) || 1)));
  return {
    id: (project.id || `SCURVE-${Date.now()}`).slice(0, 128),
    title: (project.title || 'Proyek Kurva S Baru').slice(0, 300),
    spbjId: project.spbjId ? project.spbjId.slice(0, 128) : undefined,
    spbjNumber: project.spbjNumber ? project.spbjNumber.slice(0, 128) : undefined,
    up3Name: project.up3Name ? project.up3Name.slice(0, 150) : undefined,
    locationName: project.locationName ? project.locationName.slice(0, 250) : undefined,
    contractValue: Math.max(0, Number(project.contractValue) || 0),
    startDate: (project.startDate || new Date().toISOString().split('T')[0]).slice(0, 32),
    totalWeeks,
    currentWeek,
    items: (project.items || []).slice(0, 150).map((item, idx) => ({
      id: (item.id || `SCW-${Date.now()}-${idx}`).slice(0, 128),
      itemName: (item.itemName || `Item Pekerjaan ${idx + 1}`).slice(0, 300),
      category: item.category ? item.category.slice(0, 120) : undefined,
      unit: (item.unit || 'ls').slice(0, 32),
      contractVolume: Math.max(0, Number(item.contractVolume) || 0),
      weightPercent: Math.max(0, Math.min(100, Number(item.weightPercent) || 0)),
      plannedWeekly: Array.from({ length: totalWeeks }, (_, wIdx) =>
        Math.max(0, Math.min(100, Number((item.plannedWeekly || [])[wIdx]) || 0))
      ),
      actualWeekly: Array.from({ length: totalWeeks }, (_, wIdx) =>
        Math.max(0, Math.min(100, Number((item.actualWeekly || [])[wIdx]) || 0))
      ),
    })),
    weeklyNotes: (project.weeklyNotes || []).slice(0, 104).map((n) => ({
      weekIndex: Math.max(1, Math.min(totalWeeks, Math.round(Number(n.weekIndex) || 1))),
      note: (n.note || '').slice(0, 500),
      updatedBy: n.updatedBy ? n.updatedBy.slice(0, 128) : undefined,
      updatedAt: n.updatedAt ? n.updatedAt.slice(0, 32) : undefined,
    })),
    notes: project.notes ? project.notes.slice(0, 1000) : undefined,
    updatedAt: (project.updatedAt || new Date().toISOString().split('T')[0]).slice(0, 32),
    createdBy: project.createdBy ? project.createdBy.slice(0, 128) : undefined,
  };
}

export function subscribeSCurveProjects(callback: (data: SCurveProject[]) => void) {
  const path = 'sCurveProjects';
  return onSnapshot(
    collection(db, path),
    async (snapshot) => {
      if (snapshot.empty) {
        let alreadySeeded = false;
        try {
          alreadySeeded = localStorage.getItem(SCURVE_SEEDED_KEY) === '1';
        } catch {
          alreadySeeded = false;
        }

        if (!alreadySeeded) {
          try {
            const batch = writeBatch(db);
            INITIAL_SCURVE_PROJECTS.forEach((item) => {
              batch.set(doc(db, path, item.id), cleanData(sanitizeSCurveProject(item)));
            });
            await batch.commit();
            try {
              localStorage.setItem(SCURVE_SEEDED_KEY, '1');
            } catch {
              // Ignore storage error
            }
            callback(INITIAL_SCURVE_PROJECTS);
            return;
          } catch (err) {
            console.warn('Seed SCurveProjects failed:', err);
            callback(INITIAL_SCURVE_PROJECTS);
            return;
          }
        }

        callback([]);
        return;
      }

      try {
        localStorage.setItem(SCURVE_SEEDED_KEY, '1');
      } catch {
        // Ignore storage error
      }
      const items: SCurveProject[] = [];
      snapshot.forEach((docSnap) => items.push(docSnap.data() as SCurveProject));
      callback(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function upsertSCurveProject(item: SCurveProject) {
  const path = 'sCurveProjects';
  const sanitized = sanitizeSCurveProject(item);
  try {
    await setDoc(doc(db, path, sanitized.id), cleanData(sanitized));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${sanitized.id}`);
  }
}

export async function deleteSCurveProject(id: string) {
  const path = 'sCurveProjects';
  try {
    await deleteDoc(doc(db, path, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${path}/${id}`);
  }
}

// 24. Monitoring Realisasi Pekerjaan (TM/TR Breakdown + Visual Progres)
const WORK_REALIZATION_SEEDED_KEY = 'sm_work_realizations_seeded_v1';

function sanitizeWorkRealizationSheet(sheet: WorkRealizationSheet): WorkRealizationSheet {
  return {
    id: (sheet.id || `RLZS-${Date.now()}`).slice(0, 128),
    title: (sheet.title || 'Monitoring Realisasi Baru').slice(0, 300),
    spbjId: sheet.spbjId ? sheet.spbjId.slice(0, 128) : undefined,
    spbjNumber: sheet.spbjNumber ? sheet.spbjNumber.slice(0, 128) : undefined,
    up3Name: sheet.up3Name ? sheet.up3Name.slice(0, 150) : undefined,
    locationName: sheet.locationName ? sheet.locationName.slice(0, 250) : undefined,
    rows: (sheet.rows || []).slice(0, 200).map((row, idx) => ({
      id: (row.id || `RLZR-${Date.now()}-${idx}`).slice(0, 128),
      description: (row.description || `Item ${idx + 1}`).slice(0, 300),
      unit: (row.unit || 'btg').slice(0, 32),
      plannedVolume: Math.max(0, Number(row.plannedVolume) || 0),
      realizedVolume: Math.max(0, Number(row.realizedVolume) || 0),
      decimals:
        row.decimals !== undefined
          ? Math.max(0, Math.min(4, Math.round(Number(row.decimals) || 0)))
          : undefined,
      tmPlanned:
        row.tmPlanned !== undefined && row.tmPlanned !== null
          ? Math.max(0, Number(row.tmPlanned) || 0)
          : undefined,
      tmRealized:
        row.tmRealized !== undefined && row.tmRealized !== null
          ? Math.max(0, Number(row.tmRealized) || 0)
          : undefined,
      trPlanned:
        row.trPlanned !== undefined && row.trPlanned !== null
          ? Math.max(0, Number(row.trPlanned) || 0)
          : undefined,
      trRealized:
        row.trRealized !== undefined && row.trRealized !== null
          ? Math.max(0, Number(row.trRealized) || 0)
          : undefined,
      notes: row.notes ? row.notes.slice(0, 500) : undefined,
    })),
    notes: sheet.notes ? sheet.notes.slice(0, 1000) : undefined,
    updatedAt: (sheet.updatedAt || new Date().toISOString().split('T')[0]).slice(0, 32),
    createdBy: sheet.createdBy ? sheet.createdBy.slice(0, 128) : undefined,
  };
}

export function subscribeWorkRealizations(callback: (data: WorkRealizationSheet[]) => void) {
  const path = 'workRealizations';
  return onSnapshot(
    collection(db, path),
    async (snapshot) => {
      if (snapshot.empty) {
        let alreadySeeded = false;
        try {
          alreadySeeded = localStorage.getItem(WORK_REALIZATION_SEEDED_KEY) === '1';
        } catch {
          alreadySeeded = false;
        }

        if (!alreadySeeded) {
          try {
            const batch = writeBatch(db);
            INITIAL_WORK_REALIZATION_SHEETS.forEach((item) => {
              batch.set(doc(db, path, item.id), cleanData(sanitizeWorkRealizationSheet(item)));
            });
            await batch.commit();
            try {
              localStorage.setItem(WORK_REALIZATION_SEEDED_KEY, '1');
            } catch {
              // Ignore storage error
            }
            callback(INITIAL_WORK_REALIZATION_SHEETS);
            return;
          } catch (err) {
            console.warn('Seed WorkRealizations failed:', err);
            callback(INITIAL_WORK_REALIZATION_SHEETS);
            return;
          }
        }

        callback([]);
        return;
      }

      try {
        localStorage.setItem(WORK_REALIZATION_SEEDED_KEY, '1');
      } catch {
        // Ignore storage error
      }
      const items: WorkRealizationSheet[] = [];
      snapshot.forEach((docSnap) => items.push(docSnap.data() as WorkRealizationSheet));
      callback(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function upsertWorkRealization(item: WorkRealizationSheet) {
  const path = 'workRealizations';
  const sanitized = sanitizeWorkRealizationSheet(item);
  try {
    await setDoc(doc(db, path, sanitized.id), cleanData(sanitized));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${sanitized.id}`);
  }
}

export async function deleteWorkRealization(id: string) {
  const path = 'workRealizations';
  try {
    await deleteDoc(doc(db, path, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${path}/${id}`);
  }
}

// 25. File Material (Import PDF & JPG per SPBJ)
function sanitizeMaterialFileRecord(record: MaterialFileRecord): MaterialFileRecord {
  const allowedCategories: MaterialFileRecord['category'][] = [
    'Surat Jalan / Pengantar',
    'Bon Material (KODE / TUG)',
    'Daftar Material / BOQ',
    'Foto Material Lapangan',
    'Berita Acara / BAST',
    'Lainnya',
  ];
  const category = allowedCategories.includes(record.category)
    ? record.category
    : 'Lainnya';
  const safeDataUrl =
    record.fileDataUrl && record.fileDataUrl.length <= 720000
      ? record.fileDataUrl
      : undefined;
  const effectiveStorageMode: MaterialFileRecord['storageMode'] =
    record.fileDataUrl && !safeDataUrl
      ? 'local'
      : record.storageMode === 'local' || record.storageMode === 'url'
      ? record.storageMode
      : 'cloud';

  return {
    id: (record.id || `MFILE-${Date.now()}`).slice(0, 128),
    spbjId: (record.spbjId || 'UNASSIGNED').slice(0, 128),
    spbjNumber: record.spbjNumber ? record.spbjNumber.slice(0, 128) : undefined,
    projectName: record.projectName ? record.projectName.slice(0, 300) : undefined,
    up3Name: record.up3Name ? record.up3Name.slice(0, 150) : undefined,
    title: (record.title || record.fileName || 'File Material').slice(0, 300),
    category,
    fileName: (record.fileName || 'dokumen.pdf').slice(0, 300),
    fileType: record.fileType === 'jpg' ? 'jpg' : 'pdf',
    mimeType: (record.mimeType || (record.fileType === 'jpg' ? 'image/jpeg' : 'application/pdf')).slice(0, 100),
    fileSizeBytes:
      record.fileSizeBytes !== undefined
        ? Math.max(0, Math.round(Number(record.fileSizeBytes) || 0))
        : undefined,
    fileDataUrl: safeDataUrl,
    externalUrl: record.externalUrl ? record.externalUrl.slice(0, 1000) : undefined,
    storageMode: effectiveStorageMode,
    uploadedDate: (record.uploadedDate || new Date().toISOString().split('T')[0]).slice(0, 32),
    uploadedBy: record.uploadedBy ? record.uploadedBy.slice(0, 128) : undefined,
    notes: record.notes ? record.notes.slice(0, 1000) : undefined,
    updatedAt: (record.updatedAt || new Date().toISOString().split('T')[0]).slice(0, 32),
  };
}

export function subscribeMaterialFiles(callback: (data: MaterialFileRecord[]) => void) {
  const path = 'materialFiles';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const items: MaterialFileRecord[] = [];
      snapshot.forEach((docSnap) => items.push(docSnap.data() as MaterialFileRecord));
      callback(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function upsertMaterialFile(record: MaterialFileRecord) {
  const path = 'materialFiles';
  const sanitized = sanitizeMaterialFileRecord(record);
  try {
    await setDoc(doc(db, path, sanitized.id), cleanData(sanitized));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${sanitized.id}`);
  }
}

export async function deleteMaterialFile(id: string) {
  const path = 'materialFiles';
  try {
    await deleteDoc(doc(db, path, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${path}/${id}`);
  }
}

// 26. Pembayaran Mandor (Harga Satuan Borongan)
const MANDOR_PAYMENT_SEEDED_KEY = 'sm_mandor_payments_seeded_v1';

function sanitizeMandorPaymentSheet(sheet: MandorPaymentSheet): MandorPaymentSheet {
  const allowedStatus: MandorPaymentSheet['paymentStatus'][] = [
    'Draft',
    'Disepakati',
    'Panjar Dibayar',
    'Lunas',
  ];
  const paymentStatus = allowedStatus.includes(sheet.paymentStatus)
    ? sheet.paymentStatus
    : 'Draft';

  return {
    id: (sheet.id || `MPAY-${Date.now()}`).slice(0, 128),
    headerTitle: (sheet.headerTitle || 'HARGA SATUAN').slice(0, 200),
    clauseText: (sheet.clauseText || '1. Harga BORONGAN yang disepakati kedua belah pihak untuk :').slice(0, 400),
    jobDescription: (sheet.jobDescription || 'Pekerjaan Borongan Lapangan').slice(0, 600),
    mandorId: sheet.mandorId ? sheet.mandorId.slice(0, 128) : undefined,
    mandorName: (sheet.mandorName || '-').slice(0, 150),
    mandorPhone: sheet.mandorPhone ? sheet.mandorPhone.slice(0, 64) : undefined,
    spbjId: sheet.spbjId ? sheet.spbjId.slice(0, 128) : undefined,
    spbjNumber: sheet.spbjNumber ? sheet.spbjNumber.slice(0, 128) : undefined,
    paymentStatus,
    panjarAmount: Math.max(0, Math.round(Number(sheet.panjarAmount) || 0)),
    paymentDate: sheet.paymentDate ? sheet.paymentDate.slice(0, 32) : undefined,
    sections: (sheet.sections || []).slice(0, 30).map((sec, sIdx) => ({
      id: (sec.id || `SEC-${sIdx + 1}`).slice(0, 128),
      title: (sec.title || 'BAGIAN').slice(0, 200),
      items: (sec.items || []).slice(0, 150).map((item, iIdx) => ({
        id: (item.id || `MPI-${sIdx + 1}-${iIdx + 1}`).slice(0, 128),
        description: (item.description || '-').slice(0, 300),
        volume: Math.max(0, Number(item.volume) || 0),
        unit: (item.unit || 'bh').slice(0, 32),
        unitPrice: Math.max(0, Number(item.unitPrice) || 0),
        customTotalPrice:
          item.customTotalPrice !== undefined && item.customTotalPrice !== null
            ? Math.max(0, Math.round(Number(item.customTotalPrice) || 0))
            : undefined,
      })),
    })),
    notes: sheet.notes ? sheet.notes.slice(0, 1000) : undefined,
    updatedAt: (sheet.updatedAt || new Date().toISOString().split('T')[0]).slice(0, 32),
    createdBy: sheet.createdBy ? sheet.createdBy.slice(0, 128) : undefined,
  };
}

export function subscribeMandorPayments(callback: (data: MandorPaymentSheet[]) => void) {
  const path = 'mandorPayments';
  return onSnapshot(
    collection(db, path),
    async (snapshot) => {
      if (snapshot.empty) {
        let alreadySeeded = false;
        try {
          alreadySeeded = localStorage.getItem(MANDOR_PAYMENT_SEEDED_KEY) === '1';
        } catch {
          alreadySeeded = false;
        }

        if (!alreadySeeded) {
          try {
            const batch = writeBatch(db);
            INITIAL_MANDOR_PAYMENTS.forEach((item) => {
              batch.set(doc(db, path, item.id), cleanData(sanitizeMandorPaymentSheet(item)));
            });
            await batch.commit();
            try {
              localStorage.setItem(MANDOR_PAYMENT_SEEDED_KEY, '1');
            } catch {
              // Ignore storage error
            }
            callback(INITIAL_MANDOR_PAYMENTS);
            return;
          } catch (err) {
            console.warn('Seed MandorPayments failed:', err);
            callback(INITIAL_MANDOR_PAYMENTS);
            return;
          }
        }

        callback([]);
        return;
      }

      try {
        localStorage.setItem(MANDOR_PAYMENT_SEEDED_KEY, '1');
      } catch {
        // Ignore storage error
      }
      const items: MandorPaymentSheet[] = [];
      snapshot.forEach((docSnap) => items.push(docSnap.data() as MandorPaymentSheet));
      callback(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function upsertMandorPayment(sheet: MandorPaymentSheet) {
  const path = 'mandorPayments';
  const sanitized = sanitizeMandorPaymentSheet(sheet);
  try {
    await setDoc(doc(db, path, sanitized.id), cleanData(sanitized));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${sanitized.id}`);
  }
}

export async function deleteMandorPayment(id: string) {
  const path = 'mandorPayments';
  try {
    await deleteDoc(doc(db, path, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${path}/${id}`);
  }
}

// 27. Data Hit (Matriks Material Kontrak / Realisasi / Selisih per SPBJ & Emergency)
const DATA_HIT_SEEDED_KEY = 'sm_data_hit_seeded_v1';
const DATA_HIT_EMERGENCY_SEEDED_KEY = 'sm_data_hit_emergency_seeded_v1';
let dataHitEmergencySeedInFlight = false;

function sanitizeDataHitRow(row: DataHitRow): DataHitRow {
  const rowHighlight: DataHitRow['rowHighlight'] =
    row.rowHighlight === 'yellow' || row.rowHighlight === 'green' ? row.rowHighlight : 'none';
  const category: DataHitRow['category'] =
    row.category === 'emergency' ? 'emergency' : 'spbj';

  const sanitizedValues: DataHitRow['values'] = {};
  if (row.values && typeof row.values === 'object') {
    Object.entries(row.values)
      .slice(0, 80)
      .forEach(([matKey, cell]) => {
        if (!matKey || !cell || typeof cell !== 'object') return;
        const safeKey = String(matKey).slice(0, 64);
        const kon = Number(cell.kon) || 0;
        const rea = Number(cell.rea) || 0;
        const highlight =
          cell.highlight === 'yellow' || cell.highlight === 'green' ? cell.highlight : undefined;
        const note = cell.note ? String(cell.note).slice(0, 300) : undefined;
        if (kon !== 0 || rea !== 0 || highlight || note) {
          sanitizedValues[safeKey] = {
            kon,
            rea,
            ...(highlight ? { highlight } : {}),
            ...(note ? { note } : {}),
          };
        }
      });
  }

  return {
    id: (row.id || `DHIT-${Date.now()}`).slice(0, 128),
    category,
    rowNumber: Math.max(0, Math.min(10000, Math.round(Number(row.rowNumber) || 0))),
    jobTitle: (row.jobTitle || 'Pekerjaan').slice(0, 600),
    spbjId: row.spbjId ? String(row.spbjId).slice(0, 128) : undefined,
    spbjNumber: String(row.spbjNumber || '').slice(0, 128),
    mandorName: row.mandorName ? String(row.mandorName).slice(0, 150) : undefined,
    periodText: row.periodText ? String(row.periodText).slice(0, 120) : undefined,
    rowHighlight,
    values: sanitizedValues,
    notes: row.notes ? String(row.notes).slice(0, 1000) : undefined,
    updatedAt: (row.updatedAt || new Date().toISOString().split('T')[0]).slice(0, 32),
    createdBy: row.createdBy ? String(row.createdBy).slice(0, 128) : undefined,
  };
}

export function subscribeDataHitRows(callback: (data: DataHitRow[]) => void) {
  const path = 'dataHitRows';
  return onSnapshot(
    collection(db, path),
    async (snapshot) => {
      if (snapshot.empty) {
        let alreadySeeded = false;
        try {
          alreadySeeded = localStorage.getItem(DATA_HIT_SEEDED_KEY) === '1';
        } catch {
          alreadySeeded = false;
        }

        if (!alreadySeeded) {
          const allInitial = [...INITIAL_DATA_HIT_ROWS, ...INITIAL_DATA_HIT_EMERGENCY_ROWS];
          try {
            const batch = writeBatch(db);
            allInitial.forEach((item) => {
              batch.set(doc(db, path, item.id), cleanData(sanitizeDataHitRow(item)));
            });
            await batch.commit();
            try {
              localStorage.setItem(DATA_HIT_SEEDED_KEY, '1');
              localStorage.setItem(DATA_HIT_EMERGENCY_SEEDED_KEY, '1');
            } catch {
              // Ignore storage error
            }
            callback(allInitial);
            return;
          } catch (err) {
            console.warn('Seed DataHitRows failed:', err);
            callback(allInitial);
            return;
          }
        }

        callback([]);
        return;
      }

      try {
        localStorage.setItem(DATA_HIT_SEEDED_KEY, '1');
      } catch {
        // Ignore storage error
      }
      const items: DataHitRow[] = [];
      snapshot.forEach((docSnap) => items.push(docSnap.data() as DataHitRow));

      const hasEmergency = items.some((r) => r.category === 'emergency');
      let alreadySeededEmergency = false;
      try {
        alreadySeededEmergency = localStorage.getItem(DATA_HIT_EMERGENCY_SEEDED_KEY) === '1';
      } catch {
        alreadySeededEmergency = false;
      }

      if (!hasEmergency && !alreadySeededEmergency && !dataHitEmergencySeedInFlight) {
        dataHitEmergencySeedInFlight = true;
        try {
          localStorage.setItem(DATA_HIT_EMERGENCY_SEEDED_KEY, '1');
        } catch {
          // Ignore storage error
        }
        try {
          const batch = writeBatch(db);
          INITIAL_DATA_HIT_EMERGENCY_ROWS.forEach((item) => {
            batch.set(doc(db, path, item.id), cleanData(sanitizeDataHitRow(item)));
          });
          await batch.commit();
        } catch (err) {
          console.warn('Seed DataHit Emergency rows failed:', err);
        }
        const merged = [...items, ...INITIAL_DATA_HIT_EMERGENCY_ROWS];
        merged.sort((a, b) => (a.rowNumber || 0) - (b.rowNumber || 0));
        callback(merged);
        return;
      }

      if (hasEmergency && !alreadySeededEmergency) {
        try {
          localStorage.setItem(DATA_HIT_EMERGENCY_SEEDED_KEY, '1');
        } catch {
          // Ignore storage error
        }
      }

      items.sort((a, b) => (a.rowNumber || 0) - (b.rowNumber || 0));
      callback(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function upsertDataHitRow(row: DataHitRow) {
  const path = 'dataHitRows';
  const sanitized = sanitizeDataHitRow(row);
  try {
    await setDoc(doc(db, path, sanitized.id), cleanData(sanitized));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${sanitized.id}`);
  }
}

export async function deleteDataHitRow(id: string) {
  const path = 'dataHitRows';
  try {
    await deleteDoc(doc(db, path, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${path}/${id}`);
  }
}

