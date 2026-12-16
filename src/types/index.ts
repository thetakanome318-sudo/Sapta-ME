export type WorkerRole = 
  | 'Ahli K3 Elektrikal' 
  | 'Teknisi Utama ME' 
  | 'Teknisi Panel & Wiring' 
  | 'Teknisi High Voltage 20kV'
  | 'Drafter & Estimator ME' 
  | 'Welder & Pipe Fitter' 
  | 'Helper Elektrikal';

export type AttendanceStatus = 'Hadir' | 'Shift Pagi' | 'Shift Malam' | 'Overtime' | 'Izin' | 'Sakit' | 'Belum Presensi';

export interface Worker {
  id: string;
  nip: string;
  name: string;
  role: WorkerRole;
  certification: string; // e.g. "K3 Listrik Kemnaker Class A", "SKK ME Ahli Madya"
  status: AttendanceStatus;
  projectId: string;
  projectName: string;
  photoUrl: string;
  phone: string;
  emergencyContact: string;
  k3CertExpiry: string;
  checkInTime?: string;
  ppeVerified: boolean;
  latitude: number;
  longitude: number;
  skills: string[];
}

export interface Project {
  id: string;
  code: string;
  name: string;
  client: string;
  location: string;
  manager: string;
  progress: number; // 0-100
  status: 'Aktif' | 'Tahap Pengujian' | 'Selesai';
  totalWorkers: number;
  image: string;
  targetDate: string;
  voltageCategory: 'Tegangan Tinggi 20kV' | 'Tegangan Menengah 1kV-20kV' | 'Tegangan Rendah 380V';
  description: string;
  contractValue: string;
}

export interface TaskAssignment {
  id: string;
  projectId: string;
  projectName: string;
  taskTitle: string;
  assignedWorkerIds: string[];
  assignedWorkerNames: string[];
  priority: 'Kritis' | 'Tinggi' | 'Sedang' | 'Normal';
  status: 'Belum Mulai' | 'Dalam Proses' | 'Selesai' | 'Menunggu Inspeksi K3';
  voltageLevel: string;
  jsaStatus: 'Disetujui K3' | 'Perlu Analisis JSA' | 'Ditolak';
  dueDate: string;
  locationDetails: string;
}

export interface Equipment {
  id: string;
  code: string;
  name: string;
  category: 'Pengukur Tahanan Isolasi (Megger)' | 'Kamera Termograf FLIR' | 'Tester Grounding (Tahanan Tanah)' | 'Alat Crimping Hidrolik' | 'APD Khusus Tegangan Tinggi';
  status: 'Siap Pakai' | 'Sedang Digunakan' | 'Jadwal Kalibrasi' | 'Perbaikan';
  lastCalibrated: string;
  nextCalibration: string;
  currentProjectId?: string;
  assignedWorkerName?: string;
  serialNumber: string;
}

export interface JsaResult {
  riskLevel: 'Rendah' | 'Sedang' | 'Tinggi' | 'Kritis';
  summary: string;
  potentialHazards: string[];
  requiredPpe: string[];
  safetySteps: string[];
  puilReference: string;
}

export interface AttendanceRecord {
  id: string;
  workerId: string;
  workerName: string;
  role: WorkerRole;
  projectId: string;
  projectName: string;
  checkInTime: string;
  checkOutTime?: string;
  shiftType: 'Shift Pagi (08.00 - 17.00)' | 'Shift Malam (20.00 - 05.00)' | 'Lembur / Overtime';
  ppeChecked: {
    helmet: boolean;
    vdeGloves: boolean;
    safetyShoes10kV: boolean;
    harness: boolean;
    eyeProtection: boolean;
  };
  gpsCoords: string;
  status: AttendanceStatus;
  note?: string;
}

export interface Manpower {
  name: string;
  ktpNumber: string;
}

export interface ManpowerRecord {
  id: string;
  name: string; // Nama Man Power / Pekerja
  ktpNumber?: string; // No KTP / NIK
  ktpPhotoUrl?: string; // File KTP / Foto KTP yang di-upload
  mandorId?: string; // Mandor Penanggung Jawab
  mandorName?: string;
  spbjId?: string; // SPBJ Penempatan
  projectName?: string;
  role: string; // Posisi / Keahlian
  phone?: string;
  address?: string;
  status: 'Aktif On-Site' | 'Standby' | 'Non-Aktif';
  joinDate?: string;
  notes?: string;
}

export interface MandorLocation {
  id: string;
  locationName: string;
  projectName?: string;
  status: 'Aktif' | 'Selesai';
  date: string;
}

export interface Mandor {
  id: string;
  name: string;
  phone: string;
  projectId: string;
  projectName: string;
  workLocation: string; // Lokasi pekerjaan spesifik utama
  subcontractorTeam: string; // Tim / Vendor
  workerCount: number; // Jumlah teknisi/anggota
  status: 'Aktif On-Site' | 'Off / Standby' | 'Pindah Lokasi';
  specialization: string;
  notes?: string;
  manpowerList?: Manpower[];
  ktpPhotoUrl?: string; // Foto KTP Mandor
  locations?: MandorLocation[]; // Multi-lokasi pekerjaan mandor
}

export interface SpbjContract {
  id: string;
  spbjNumber: string; // NO SPBJ
  up3Name: string; // UP3 PLN / Pengelola Unit
  contractEndDate: string; // Tanggal Akhir Kontrak
  startDate?: string;
  projectName: string;
  contractValue: string;
  vendorCompany: string;
  status: 'Aktif' | 'Mendekati Expired' | 'Expired / Addendum';
  scopeOfWork: string;
  notes?: string;
}
export interface MaterialSummaryItem {
  id: string;
  no: number;
  category: string; // e.g. "MDU JTM", "NON MDU JTR"
  material: string;
  unit: string;
  quantity: string;
  spbjId: string; // Connection to SPBJ
}

export interface MaterialBongkarItem {
  id: string;
  itemCode: string;
  spbjId: string;
  category: string; // e.g. "Bongkaran JTM", "Bongkaran JTR", "Bongkaran Trafo / Gardu"
  materialName: string;
  unit: string;
  volumeBongkar: number;
  condition: 'Baik / Layak Pakai' | 'Rusak / Scrap' | 'Perlu Perbaikan';
  warehouseLocation: string; // e.g. "Gudang Ambon", "Gudang Tual", "Site Proyek"
  dateBongkar: string;
  notes?: string;
}

export interface UserAccount {
  id: string;
  name: string;
  username: string;
  password?: string;
  role: string;
  phone?: string;
  email?: string;
  department?: string;
  status?: 'Aktif' | 'Non-Aktif';
  allowedMenus?: string[];
}

export interface BoqItem {
  id: string;
  itemCode: string;
  spbjId: string;
  category: string; // e.g. "Pekerjaan JTM", "Pekerjaan JTR", "Pekerjaan Gardu Distribusi", "Pekerjaan Sipil"
  materialOrWork: string; // Uraian Pekerjaan / Material
  unit: string; // btg, mtr, set, unit, ls, bh
  contractVolume: number;
  realizedVolume: number;
  unitPrice: number; // Harga Satuan (Rp)
  totalPrice: number; // Total Nilai Kontrak (Rp)
  realizedPrice: number; // Total Nilai Realisasi (Rp)
}

export interface VehicleCompany {
  id: string;
  plateNumber: string;
  vehicleName: string;
  type: string; // e.g. "Pick-up 4x4", "Truk Crane 6T", "Mobil Operasional Site"
  driverName: string;
  status: 'Aktif Operasional' | 'Servis / Bengkel' | 'Standby / Pool';
  lastServiceDate: string;
  nextTaxDate: string;
  spbjId?: string;
  notes?: string;
}

export interface VehicleLease {
  id: string;
  contractNumber: string;
  vendorName: string;
  plateNumber: string;
  vehicleType: string;
  monthlyRate: number; // Biaya Sewa Per Bulan (Rp)
  startDate: string;
  endDate: string;
  status: 'Aktif' | 'Mendekati Expired' | 'Selesai Kontrak';
  assignedSite: string;
  spbjId: string;
  notes?: string;
}

export interface EmergencyWork {
  id: string;
  ticketNumber: string;
  locationName: string;
  spbjId?: string;
  severity: 'Kritis / Blackout' | 'Tinggi / Trip Breaker' | 'Sedang';
  description: string;
  mandorName: string;
  teamCount: number;
  reportedTime: string;
  targetResponseTime: string;
  actionTaken: string;
  status: 'Dalam Penanganan (On-Site)' | 'Menunggu Sparepart' | 'Selesai / Normal';
  reportedBy: string;
  workType: 'Emergency' | 'Rehap' | 'Pohon Tumbang' | 'Lain-lain';
  notes?: string;
}

export interface BopItem {
  id: string;
  voucherNumber: string;
  category: 'Konsumsi & Makan Tim' | 'BBM & Tol Kendaraan' | 'Sewa Mess & Akomodasi' | 'Perizinan & Koordinasi Lokal' | 'ATK & Operasional Gudang' | 'Kas Kecil / Lainnya';
  spbjId: string;
  projectName: string;
  description: string;
  amount: number; // Biaya (Rp)
  date: string;
  submittedBy: string;
  approvedBy: string;
  status: 'Disetujui' | 'Menunggu Persetujuan' | 'Ditolak';
  receiptPhotoUrl?: string;
  receiptPhotoUrls?: string[];
  notes?: string;
}

export interface OperationalPmItem {
  id: string;
  reportId?: string; // ID of the operational report (e.g. rep-1, rep-2)
  date: string; // YYYY-MM-DD
  description: string; // Uraian
  type: 'Debet' | 'Kredit';
  amount: number;
  pekerjaan: string; // e.g. Operasional, PLTS Elat, Kampung Nelayan, Lisdes Tamangil hoko
  keterangan: string; // Ket: NOTA, Kuitansi, Bukti tf, Foto, Tiket, dll.
  photoUrls?: string[];
  spbjId?: string;
  createdBy?: string;
  ownerUserId?: string;
  ownerUsername?: string;
}

export interface PlanItem {
  id: string;
  projectId: string;
  projectName: string;
  date: string;
  description: string;
  status: 'Rencana' | 'Selesai';
}

export interface LocationTag {
  id: string;
  spbjId: string;
  name: string;
  type: 'Substation' | 'Pole' | 'Transformer' | 'Other';
  lat: number;
  lng: number;
  status: 'Verified' | 'Pending';
  lastChecked: string;
}

export interface WageAdvance {
  id: string;
  spbjId: string;
  projectName: string;
  mandorName: string;
  description: string;
  amount: number;
  date: string;
  submittedBy: string;
  approvedBy?: string;
  status: 'Pending' | 'Approved' | 'Paid' | 'Rejected';
  receiptPhotoUrl?: string;
  notes?: string;
}

export interface LogisticsLaborCost {
  id: string;
  type: 'Angkutan' | 'Buruh';
  category: string;
  description: string;
  projectName: string;
  spbjId?: string;
  amount: number;
  date: string;
  submittedBy?: string;
  status: 'Approved' | 'Pending' | 'Paid';
  receiptPhotoUrl?: string;
  notes?: string;
}

export type MapPointCategory = 'Waypoint' | 'Tiang' | 'Gardu' | 'Trafo' | 'Kendala';

export interface MapPoint {
  id: string;
  spbjId?: string;
  name: string;
  lat: number;
  lng: number;
  timestamp: string;
  type: 'Waypoint' | 'TrackPoint';
  category?: MapPointCategory;
  altitude?: number;
  accuracy?: number;
  description?: string;
}

export interface MapTrackPoint {
  lat: number;
  lng: number;
  timestamp?: string;
  altitude?: number;
}

export interface MapTrack {
  id: string;
  spbjId?: string;
  name: string;
  points: MapTrackPoint[];
  distanceMeters: number;
  timestamp: string;
  type: 'Measurement' | 'Tracklog';
  description?: string;
}

export interface ManualCalcMaterialItem {
  id: string;
  itemCode?: string;
  category: string;
  materialName: string;
  unit: string;
  unitPrice: number;
  contractQty: number;
  installedQty: number;
  notes?: string;
}

export interface ManualJobCalculation {
  id: string;
  jobName: string;
  spbjId?: string;
  spbjNumber?: string;
  location?: string;
  contractMode: 'auto_items' | 'manual_override';
  manualContractValue: number;
  updatedAt: string;
  createdBy?: string;
  notes?: string;
  items: ManualCalcMaterialItem[];
}

export interface MaterialAllocationSite {
  id: string;
  groupId: string;
  groupName: string;
  name: string;
  hasRevision?: boolean;
  rabLabel?: string;
  revisiLabel?: string;
  spbjId?: string;
}

export interface MaterialAllocationRow {
  id: string;
  category: string;
  materialName: string;
  unit: string;
  rabValues: Record<string, number>;
  revisiValues?: Record<string, number>;
  manualGroupTotals?: Record<string, number>;
  manualGrandTotal?: number;
  notes?: string;
}

export interface MaterialAllocationCustomHeaders {
  no?: string;
  material?: string;
  sat?: string;
  totalAll?: string;
  groupJumlah?: Record<string, string>;
}

export interface MaterialAllocationSheet {
  id: string;
  title: string;
  spbjId?: string;
  spbjNumber?: string;
  updatedAt: string;
  createdBy?: string;
  notes?: string;
  customHeaders?: MaterialAllocationCustomHeaders;
  sites: MaterialAllocationSite[];
  rows: MaterialAllocationRow[];
}

export interface MaterialPickupItem {
  id: string;
  materialName: string;
  unit: string;
  targetQty: number;
  takenQty: number;
  notes?: string;
}

export interface MaterialPickupRecord {
  id: string;
  docCategory: 'KODE 1-7' | 'TUG 1-10';
  docCode: string;
  documentNumber: string;
  pickupDate: string;
  spbjId?: string;
  spbjNumber?: string;
  warehouseName: string;
  locationName: string;
  receiverName: string;
  pdfFileName?: string;
  pdfDataUrl?: string;
  pdfExternalUrl?: string;
  pdfStorageMode?: 'cloud' | 'local' | 'url';
  pdfSizeBytes?: number;
  photoUrls: string[];
  notes?: string;
  createdBy?: string;
  updatedAt: string;
  items: MaterialPickupItem[];
}

export type MaterialFileType = 'pdf' | 'jpg';

export type MaterialFileCategory =
  | 'Surat Jalan / Pengantar'
  | 'Bon Material (KODE / TUG)'
  | 'Daftar Material / BOQ'
  | 'Foto Material Lapangan'
  | 'Berita Acara / BAST'
  | 'Lainnya';

export interface MaterialFileRecord {
  id: string;
  spbjId: string;
  spbjNumber?: string;
  projectName?: string;
  up3Name?: string;
  title: string;
  category: MaterialFileCategory;
  fileName: string;
  fileType: MaterialFileType;
  mimeType: string;
  fileSizeBytes?: number;
  fileDataUrl?: string;
  externalUrl?: string;
  storageMode: 'cloud' | 'local' | 'url';
  uploadedDate: string;
  uploadedBy?: string;
  notes?: string;
  updatedAt: string;
}

export type AsbuiltWorkStatus = 'baru' | 'rehab' | 'bongkar' | 'existing';

export type AsbuiltNodeKind =
  | 'tiang-tm'
  | 'tiang-tr'
  | 'gardu-cantol'
  | 'gardu-portal'
  | 'bangunan'
  | 'power-house'
  | 'cubicle-incoming'
  | 'cubicle-outgoing'
  | 'pmcb'
  | 'lbs'
  | 'fco'
  | 'arrester'
  | 'recloser'
  | 'ds';

export type AsbuiltLineKind = 'sutm' | 'sutr';

export type AsbuiltStayKind = 'topang-tarik' | 'topang-tekan' | 'kontramast';

export type AsbuiltLegendSymbol =
  | 'color-box'
  | 'tiang-tm'
  | 'tiang-tr'
  | 'kabel-sutm'
  | 'kabel-sutr'
  | 'gardu-cantol'
  | 'gardu-portal'
  | 'bangunan'
  | 'power-house'
  | 'cubicle-incoming'
  | 'cubicle-outgoing'
  | 'pmcb'
  | 'lbs'
  | 'fco'
  | 'arrester'
  | 'recloser'
  | 'ds'
  | 'topang-tarik'
  | 'topang-tekan'
  | 'kontramast'
  | 'grounding';

export type AsbuiltCalloutStyle = 'kotak' | 'balon';

export interface AsbuiltRoadPoint {
  x: number;
  y: number;
  lat?: number;
  lng?: number;
}

export interface AsbuiltRoadPath {
  id: string;
  name?: string;
  points: AsbuiltRoadPoint[];
  width: number;
  showCenterline?: boolean;
  color?: string;
  borderColor?: string;
  smoothCurve?: boolean;
  opacity?: number;
}

export interface AsbuiltMapGeoAnchor {
  enabled: boolean;
  showMap: boolean;
  centerLat: number;
  centerLng: number;
  zoom: number;
  mapTypeId?: 'roadmap' | 'satellite' | 'hybrid';
  mapOpacity?: number;
}

export interface AsbuiltNode {
  id: string;
  kind: AsbuiltNodeKind;
  workStatus: AsbuiltWorkStatus;
  x: number;
  y: number;
  width?: number;
  height?: number;
  rotationDeg?: number;
  code: string;
  poleIndex?: string;
  poleTotal?: string;
  label?: string;
  hasGrounding?: boolean;
  groundingDir?: 'left' | 'right' | 'top' | 'bottom';
  calloutDx?: number;
  calloutDy?: number;
  calloutStyle?: AsbuiltCalloutStyle;
  balloonBottomText?: string;
  balloonColor?: string;
  lat?: number;
  lng?: number;
  accessories?: string[];
  materialNotes?: string;
}

export interface AsbuiltLine {
  id: string;
  kind: AsbuiltLineKind;
  workStatus: AsbuiltWorkStatus;
  fromNodeId?: string;
  toNodeId?: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label?: string;
  lengthMeters?: number;
}

export interface AsbuiltStay {
  id: string;
  kind: AsbuiltStayKind;
  workStatus: AsbuiltWorkStatus;
  nodeId?: string;
  x: number;
  y: number;
  angleDeg: number;
  length: number;
}

export interface AsbuiltAnnotation {
  id: string;
  x: number;
  y: number;
  text: string;
  fontSize: number;
  color: string;
  bold?: boolean;
}

export interface AsbuiltLegendItem {
  id: string;
  symbolType: AsbuiltLegendSymbol;
  label: string;
  color: string;
  order: number;
}

export interface AsbuiltDrawingSheet {
  id: string;
  sheetTitle: string;
  spbjId?: string;
  spbjNumber?: string;
  companyName: string;
  companyAddress: string;
  companyCity: string;
  showLogo?: boolean;
  drawingTitle: string;
  locationName: string;
  drawnBy: string;
  checkedBy: string;
  approvedBy: string;
  drawingDate: string;
  northAngle: number;
  northLabel?: string;
  drawingScale?: string;
  calloutScale?: number;
  canvasWidth: number;
  canvasHeight: number;
  defaultCalloutStyle?: AsbuiltCalloutStyle;
  mapAnchor?: AsbuiltMapGeoAnchor;
  roads?: AsbuiltRoadPath[];
  nodes: AsbuiltNode[];
  lines: AsbuiltLine[];
  stays: AsbuiltStay[];
  annotations: AsbuiltAnnotation[];
  legendItems: AsbuiltLegendItem[];
  updatedAt: string;
  createdBy?: string;
  notes?: string;
}

export type MduAvailabilityStatus =
  | 'Lengkap / Siap'
  | 'Sebagian Tersedia'
  | 'Menunggu Pengiriman'
  | 'Belum Tersedia';

export type WorkPreparationReadiness =
  | 'Siap Mobilisasi'
  | 'Persiapan'
  | 'Terkendala MDU'
  | 'Sudah Berjalan';

export interface WorkPreparationMduItem {
  id: string;
  materialName: string;
  unit: string;
  requiredQty: number;
  availableQty: number;
  notes?: string;
}

export interface WorkPreparationItem {
  id: string;
  spbjId?: string;
  spbjNumber: string;
  jobName: string;
  contractValue: number;
  workLocation: string;
  mduAvailability: MduAvailabilityStatus;
  mduNotes?: string;
  mduItems: WorkPreparationMduItem[];
  mandorId?: string;
  mandorName: string;
  mandorPhone?: string;
  workerCount?: number;
  readinessStatus: WorkPreparationReadiness;
  plannedStartDate?: string;
  notes?: string;
  updatedAt: string;
  createdBy?: string;
}

export interface SCurveWorkItem {
  id: string;
  itemName: string;
  category?: string;
  unit: string;
  contractVolume: number;
  weightPercent: number;
  plannedWeekly: number[];
  actualWeekly: number[];
}

export interface SCurveWeeklyNote {
  weekIndex: number;
  note: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface SCurveProject {
  id: string;
  title: string;
  spbjId?: string;
  spbjNumber?: string;
  up3Name?: string;
  locationName?: string;
  contractValue: number;
  startDate: string;
  totalWeeks: number;
  currentWeek: number;
  items: SCurveWorkItem[];
  weeklyNotes?: SCurveWeeklyNote[];
  notes?: string;
  updatedAt: string;
  createdBy?: string;
}

export interface WorkRealizationRow {
  id: string;
  description: string;
  unit: string;
  plannedVolume: number;
  realizedVolume: number;
  decimals?: number;
  tmPlanned?: number;
  tmRealized?: number;
  trPlanned?: number;
  trRealized?: number;
  notes?: string;
}

export interface WorkRealizationSheet {
  id: string;
  title: string;
  spbjId?: string;
  spbjNumber?: string;
  up3Name?: string;
  locationName?: string;
  rows: WorkRealizationRow[];
  notes?: string;
  updatedAt: string;
  createdBy?: string;
}

export interface MandorPaymentItem {
  id: string;
  description: string;
  volume: number;
  unit: string;
  unitPrice: number;
  customTotalPrice?: number;
}

export interface MandorPaymentSection {
  id: string;
  title: string;
  items: MandorPaymentItem[];
}

export interface MandorPaymentSheet {
  id: string;
  headerTitle: string;
  clauseText: string;
  jobDescription: string;
  mandorId?: string;
  mandorName: string;
  mandorPhone?: string;
  spbjId?: string;
  spbjNumber?: string;
  paymentStatus: 'Draft' | 'Disepakati' | 'Panjar Dibayar' | 'Lunas';
  panjarAmount: number;
  paymentDate?: string;
  sections: MandorPaymentSection[];
  notes?: string;
  updatedAt: string;
  createdBy?: string;
}

export type DataHitGroupId = 'JTM' | 'JTR' | 'GARDU';

export type DataHitHighlight = 'none' | 'yellow' | 'green';

export interface DataHitMaterialDef {
  key: string;
  label: string;
  group: DataHitGroupId;
  unit?: string;
}

export interface DataHitCellValue {
  kon: number;
  rea: number;
  highlight?: DataHitHighlight;
  note?: string;
}

export type DataHitCategory = 'spbj' | 'emergency';

export interface DataHitRow {
  id: string;
  category?: DataHitCategory;
  rowNumber: number;
  jobTitle: string;
  spbjId?: string;
  spbjNumber: string;
  mandorName?: string;
  periodText?: string;
  rowHighlight: DataHitHighlight;
  values: Record<string, DataHitCellValue>;
  notes?: string;
  updatedAt: string;
  createdBy?: string;
}


