export type BikeStatus = 'Guardada' | 'Retirada';
export type PaymentStatus = 'Pago' | 'Pendente';
export type UserRole = 'admin' | 'gerente' | 'operador';
export type SessionScope = 'operator' | 'manager' | 'owner';

export type ManagerBillingStatus =
  | 'Pago'
  | 'A Vencer'
  | 'Vencendo em 7 dias'
  | 'Vencendo Hoje'
  | 'Vencido'
  | 'Bloqueado';

export type PaymentMethod = 'Pix' | 'Dinheiro' | 'Cartão' | 'Transferência';

export interface UserPermissions {
  editRecords: boolean;
  deleteRecords: boolean;
  editPricing: boolean;
  manageUsers: boolean;
  backupRestore: boolean;
  viewReports: boolean;
}

export interface UserAccount {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  permissions: UserPermissions;
  active: boolean;
  createdAt: string;
  managerId?: string | null;
  stationName?: string;  // Nome do bicicletário
  address?: string;      // Endereço do bicicletário
  whatsapp?: string;
  email?: string;
  googleEmail?: string;  // E-mail da Conta Google cadastrada para a 2ª etapa
  totpEnabled?: boolean;
  totpVerifiedAt?: string | null;
}

export interface ManagerPaymentRecord {
  id: string;
  managerId: string;
  managerName: string;
  stationName: string;
  referenceMonth: string; // YYYY-MM
  amount: number;
  paymentMethod: PaymentMethod;
  paidAt: string;
  paidDate: string; // YYYY-MM-DD
  dueDateSnapshot: string; // YYYY-MM-DD
  notes: string;
  recordedBy: string;
  createdAt: string;
}

export interface ManagerBillingSummary {
  managerId: string;
  stationName: string;
  address: string;
  managerName: string;
  whatsapp: string;
  email: string;
  plan: string;
  monthlyFee: number;
  dueDay: number;
  nextDueDate: string; // YYYY-MM-DD
  status: ManagerBillingStatus;
  daysUntilDue: number;
  overdueDays: number;
  isBlocked: boolean;
  isSuspended: boolean;
  lastPaymentDate: string | null;
  lastReminderAt: string | null;
  payments: ManagerPaymentRecord[];
}

export interface ManagerAccountRecord extends ManagerBillingSummary {
  id: string;
  createdAt: string;
  notes: string;
  operatorUser: UserAccount | null;
  managerUser: UserAccount | null;
  parkedBikesCount: number;
  totalBikesCount: number;
  totalRevenueBikes: number;
}

export interface OwnerSaasOverview {
  activeManagersCount: number;
  mrr: number;
  receivedToday: number;
  receivableThisMonth: number;
  delinquentManagersCount: number;
  dueTodayCount: number;
  dueIn7DaysCount: number;
  totalParkedBikesAllStations: number;
  revenueLast30Days: { date: string; amount: number; count: number }[];
  occupancyByStation: {
    managerId: string;
    stationName: string;
    parked: number;
    totalBikes: number;
    monthlyRevenueBikes: number;
    status: ManagerBillingStatus;
  }[];
  newManagersByMonth: { month: string; count: number }[];
}

export interface ActiveSessionInfo {
  id: string;
  userId: string;
  username: string;
  fullName: string;
  role: UserRole;
  scope: SessionScope;
  twoFactorVerified: boolean;
  ip: string;
  userAgent: string;
  createdAt: string;
  expiresAt: string;
  isCurrent?: boolean;
}

export interface BikeRecord {
  id: string;
  serialNumber: string;
  clientId: string;
  clientName: string;
  clientPhone: string;
  bikeModel: string;
  bikeColor: string;
  notes: string;
  photoData: string | null;
  status: BikeStatus;
  entryDate: string; // YYYY-MM-DD
  entryTime: string; // HH:mm:ss
  entryIso: string;
  exitDate: string | null;
  exitTime: string | null;
  exitIso: string | null;
  feeCharged: number;
  paymentStatus: PaymentStatus;
  createdBy: string;
  managerId?: string | null;
  stationName?: string;
  updatedAt: string;
  pendingSync?: boolean;
}

export interface ClientRecord {
  id: string;
  name: string;
  phone: string;
  createdAt: string;
  updatedAt: string;
}

export interface PricingSettings {
  baseRate: number;
  baseYear: number;
  annualIncrement: number;
  adjustmentIntervalYears: number;
  autoAdjustEnabled: boolean;
  manualOverrideRate: number | null;
  maxCapacity: number;
  pendingAlertHours: number;
  currentRate: number;
  nextAdjustmentYear: number;
  nextAdjustmentRate: number;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: number;
  timestamp: string;
  username: string;
  action: string;
  entityType: string;
  entityId: string | null;
  details: string;
}

export interface AdminStats {
  totalParked: number;
  totalExited: number;
  totalAllTime: number;
  maxCapacity: number;
  occupancyRate: number;
  pendingPaymentsCount: number;
  pendingPaymentsAmount: number;
  dailyRevenue: number;
  monthlyRevenue: number;
  annualRevenue: number;
  hourlyOccupancy: { hour: string; entries: number; exits: number }[];
  dailyRevenueSeries: { date: string; revenue: number; count: number }[];
}

export interface AuthSession {
  token: string;
  user: UserAccount;
  scope?: SessionScope;
  twoFactorVerified?: boolean;
  expiresAt?: string;
  billing?: ManagerBillingSummary | null;
}
